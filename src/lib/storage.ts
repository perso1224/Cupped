// Fincan kayıtları ve tüm veriler üzerindeki işlemler (dışa/içe aktarma, silme).
// Veriler önce telefonda tutulur; giriş yapılmışsa hesapla eşitlenir (sync.ts).
// Fotoğraf, profil, ayar ve ölçüm kayıtları store/ altında; dışarıya hepsi bu dosyadan verilir.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { File, Paths } from 'expo-file-system';
import { CorruptDataError, parseEntries, parseEntriesDetailed } from './entries';
import { deleteAllRaw, keepCorruptRaw, readRaw, writeRaw } from './entryStore';
import { rescoreAfter } from './rescore';
import { createPalateTracker, newestFirst, palateStep, sortedByDate } from './palate';
import { PALATE_RULES } from '../config/scoring.config';
import { normalizeSettings } from './settings';
import { placeNameKey } from './scoring';
import { entryHash } from './syncMerge';
import type { CupEntry } from './types';
import { clearThemePref } from '../theme';
import { resetSurveyCache } from './survey';
import { deletedIds, forgetDeleted, noteDeleted } from './store/deletedLog';
import { enqueue } from './store/queue';
import { deleteAllPhotoFiles, discardPhoto, photoFile } from './store/photos';
import { loadProfile, setProfileCache } from './store/profile';
import { loadSettings, publishSettings, settingsAreDefault, writeSettings } from './store/settingsStore';
import { loadCounters, loadMetrics, loadMetricsStrict, writeMetrics } from './store/metrics';

export * from './store/photos';
export * from './store/profile';
export {
  cachedSettings,
  loadSettings,
  subscribeSettings,
  updateSettings,
} from './store/settingsStore';
export * from './store/metrics';

const RECOVERED_KEY = 'cupped.recovered';
/** sync.ts STATE_KEY */
const SYNC_STATE_KEY = 'cupped.sync.v1';

/**
 * Yedekten dönüldü: yedekte olmayan ve burada silinmemiş fincanlar eşitleme kaydından çıkar, hepsi yeniden çekilir.
 * Yedektekilerin "bilinen" hali kalır: silinseydi başka telefonun düzenlemesi ve silmesi eski yedekle ezilirdi.
 */
async function forgetMissing(have: Set<string>): Promise<void> {
  let s: { known?: Record<string, string>; lastPulled?: string } | null = null;
  try {
    s = JSON.parse((await AsyncStorage.getItem(SYNC_STATE_KEY)) ?? 'null');
  } catch {
    // okunamıyorsa tamamen silinir
  }
  if (!s?.known) return AsyncStorage.removeItem(SYNC_STATE_KEY);
  const gone = await deletedIds();
  s.known = Object.fromEntries(Object.entries(s.known).filter(([id]) => have.has(id) || gone.has(id)));
  delete s.lastPulled;
  await AsyncStorage.setItem(SYNC_STATE_KEY, JSON.stringify(s));
}

/** Ana liste hiçbir zaman boş metin olarak yazılmaz ("[]" yazılır): yazarken telefon kapanmıştır, bozuk sayılır (yedekten dönülür). */
function parseMain(raw: string | null) {
  if (raw === '') throw new CorruptDataError('entries boş');
  return parseEntriesDetailed(raw);
}

/**
 * Bu sürümün okuyamadığı kayıtlar (eski bir sürüm, yeni sürümün kaydını görürse): ekranda gösterilmez ama
 * her yazmada listeye geri eklenir, böylece güncelleme geri alınsa da veri silinmez.
 */
let carried: unknown[] = [];
/** Bu kayıtların kimlikleri: listede görünmezler ama silinmiş değildirler (eşitleme hesaptan silmesin). */
export function unreadableIds(): Set<string> {
  return new Set(carried.map((x) => (x as { id: string }).id));
}

/**
 * Yazmadan önce okuma: hata olursa FIRLATIR, böylece bozuk/okunamayan verinin üzerine yazılmaz.
 * Sadece yazma kuyruğunun (enqueue) içinden çağrılır; onarım da burada yapılır.
 * Okunamayan ham veri ayrı anahtarda saklanır (keepCorruptRaw, en yeni 3 kopya).
 */
/**
 * Ana dosyanın son okunan/yazılan metni (yalnız yazma kuyruğunun içinde kullanılır). writeEntries yedeği bundan
 * alır: binlerce fincanda her kayıtta aynı dosyayı ikinci kez okumak gerekmez. Ana dosyaya her yazma
 * writeEntries/readEntriesStrict/deleteAllData'dan geçtiği için güncel kalır; bilinmiyorsa undefined.
 */
let mainRaw: string | null | undefined;

async function readEntriesStrict(): Promise<CupEntry[]> {
  const raw = await readRaw('main');
  mainRaw = raw;
  try {
    const { entries, dropped, unreadable } = parseMain(raw);
    carried = unreadable;
    // Bazı kayıtlar okunamadıysa (ör. gelecekteki bir sürümün yeni alanı), üzerine yazmadan önce ham hali sakla.
    if (dropped > 0 && raw) await keepCorruptRaw(raw);
    return entries;
  } catch (err) {
    // Ana veri bozuksa: bozuk hali ayrı bir yere kaydet, yedekten devam et.
    // Bozuk ham veri HER ZAMAN önce ayrı anahtara saklanır (kaybolmaz).
    void err;
    if (raw) await keepCorruptRaw(raw);
    const backupRaw = await readRaw('backup');
    let backup: CupEntry[] = [];
    try {
      backup = backupRaw ? parseEntries(backupRaw) : [];
    } catch {
      // Yedek de bozuk: onu da sakla, boş listeyle devam et (yoksa hiç fincan eklenemez). Kullanıcıya bir kez söylenir.
      if (backupRaw) await keepCorruptRaw(backupRaw);
      await AsyncStorage.setItem(RECOVERED_KEY, String(Date.now()));
    }
    // Yedek bir kayıt geridedir: eksik fincan "burada silindi" sanılıp hesaptan silinmesin, geri insin
    await forgetMissing(new Set(backup.map((e) => e.id)));
    const text = JSON.stringify(backup);
    mainRaw = undefined; // yazma yarıda kalırsa dosyanın ne olduğu bilinmez
    await writeRaw('main', text);
    mainRaw = text;
    return backup;
  }
}

/** Veri bozulup boş listeyle devam edildiyse bir kez true döner (ekranda haber vermek için). */
export async function consumeRecoveryNotice(): Promise<boolean> {
  try {
    const v = await AsyncStorage.getItem(RECOVERED_KEY);
    if (!v) return false;
    await AsyncStorage.removeItem(RECOVERED_KEY);
    return true;
  } catch {
    return false;
  }
}

async function writeEntries(list: CupEntry[]): Promise<void> {
  const current = mainRaw !== undefined ? mainRaw : await readRaw('main');
  if (current) await writeRaw('backup', current); // son sağlam hali yedekle
  const ids = new Set(list.map((e) => e.id));
  const keep = carried.filter((x) => !ids.has((x as { id: string }).id));
  const text = JSON.stringify(keep.length ? [...list, ...keep] : list);
  mainRaw = undefined;
  await writeRaw('main', text);
  mainRaw = text;
  // Bellekteki liste de güncellenir (en yeni önce), ekranlar haberdar edilir
  setEntriesCache(newestFirst(list));
}

// Fincanlar bellekte de tutulur: her ekran açılışında tüm liste telefondan yeniden okunup çözülmesin.
// Yazmalar yalnızca bu dosyadan yapıldığı için bellekteki liste her zaman günceldir.
let entriesCache: CupEntry[] | null = null;
const entriesListeners = new Set<(list: CupEntry[]) => void>();
function setEntriesCache(list: CupEntry[] | null) {
  entriesCache = list;
  if (list) entriesListeners.forEach((fn) => fn(list));
}
export function cachedEntries(): CupEntry[] | null {
  return entriesCache;
}
export function subscribeEntries(fn: (list: CupEntry[]) => void): () => void {
  entriesListeners.add(fn);
  return () => {
    entriesListeners.delete(fn);
  };
}

/** Ekranlar için okuma: hata olursa yedekten dener, o da olmazsa boş liste (ama hiçbir şey silinmez). */
export async function loadEntries(): Promise<CupEntry[]> {
  if (entriesCache) return entriesCache;
  // Salt okunur: onarım yazmaları yalnızca kuyruktaki yazmalarda yapılır (yarış durumunda yeni kayıt ezilmesin).
  try {
    const { entries, unreadable } = parseMain(await readRaw('main'));
    if (!entriesCache) {
      entriesCache = entries;
      carried = unreadable;
    }
    return entriesCache;
  } catch {
    // Bozuk veri bellekte tutulmaz (bir sonraki yazma onarır)
    try {
      return parseEntries(await readRaw('backup'));
    } catch {
      return [];
    }
  }
}

/**
 * Eşitleme için okuma: okunamazsa ya da bazı kayıtlar okunamadıysa HATA verir. (Ekran okuması hata olunca boş
 * liste döner; eşitleme bunu "kullanıcı her şeyi sildi" sanıp hesaptakileri silmesin.)
 */
export async function loadEntriesForSync(): Promise<CupEntry[]> {
  if (entriesCache) return entriesCache;
  const { entries, dropped } = parseMain(await readRaw('main'));
  if (dropped > 0) throw new Error('unreadable entries');
  return entries;
}

export function saveEntry(entry: CupEntry): Promise<void> {
  return enqueue(async () => {
    const list = await readEntriesStrict();
    const next = [entry, ...list.filter((e) => e.id !== entry.id)];
    // Geçmişe eklenen fincan ("dün"): sonraki fincanların keşif puanı ve damak tipi buna göre yenilenir
    // (aynı mekana iki fincan birden "ilk ziyaret" puanı almasın).
    const later = list.some((e) => e.createdAt > entry.createdAt);
    await forgetDeleted(new Set([entry.id]));
    await writeEntries(later ? rescoreAfter(next, entry.createdAt) : next);
  });
}

/**
 * Var olan kaydı yerinde günceller (liste sırası korunur).
 * Fotoğraf değiştiyse eskisi silinir.
 */
export function updateEntry(entry: CupEntry): Promise<void> {
  return enqueue(async () => {
    const list = await readEntriesStrict();
    const old = list.find((e) => e.id === entry.id);
    if (!old) throw new Error('entry not found');
    let next = list.map((e) => (e.id === entry.id ? entry : e));
    // Yöntem/mekan/tat notu değiştiyse sonraki fincanların keşif puanı ve damak tipi güncellenir
    const scoringChanged =
      old.method !== entry.method ||
      old.placeName !== entry.placeName ||
      old.venueKind !== entry.venueKind ||
      old.notes.join(',') !== entry.notes.join(',') ||
      old.createdAt !== entry.createdAt;
    // Tarih değiştiyse eski ve yeni tarihin erkeninden sonrası yenilenir
    const from = old.createdAt < entry.createdAt ? old.createdAt : entry.createdAt;
    if (scoringChanged) next = rescoreAfter(next, new Date(Date.parse(from) - 1).toISOString());
    await writeEntries(next);
    if (old.photoUri && old.photoUri !== entry.photoUri) discardPhoto(old.photoUri);
  });
}

/** Yalnız yıldızı değiştirir (fincan sayfasından); kayıttaki diğer her şey, eşitlemenin az önce getirdiği de, olduğu gibi kalır. */
export function rateEntry(id: string, rating: number | null): Promise<CupEntry> {
  return enqueue(async () => {
    const list = await readEntriesStrict();
    const old = list.find((e) => e.id === id);
    if (!old) throw new Error('entry not found');
    const entry: CupEntry = { ...old, rating };
    await writeEntries(list.map((e) => (e.id === id ? entry : e)));
    return entry;
  });
}

export function deleteEntry(id: string): Promise<void> {
  return enqueue(async () => {
    const list = await readEntriesStrict();
    const target = list.find((e) => e.id === id);
    const rest = list.filter((e) => e.id !== id);
    // Silinen fincan bir mekanın/yöntemin ilk kaydıysa, sonraki fincan o keşif puanını alır
    await writeEntries(target ? rescoreAfter(rest, target.createdAt) : rest);
    if (target) await noteDeleted(id);
    if (target?.photoUri) discardPhoto(target.photoUri);
  });
}

/**
 * Hesaptan gelen değişiklikleri uygular (eşitleme): indirilen fincanlar eklenir/güncellenir, silinenler kaldırılır.
 * Skorlar kaynağında hesaplandığı için yeniden puanlanmaz.
 * `seen`: eşitleme kararının verildiği andaki fincanlar. O andan sonra burada düzenlenen, silinen ya da yeniden
 * eklenen fincana dokunulmaz (fotoğraf yüklemesi sürerken yapılan değişiklik ezilmesin). Dokunulmayanların kimlikleri
 * döner: eşitleme onları bir sonraki sefere baştan karşılaştırır.
 */
export function applyRemoteEntries(downloads: CupEntry[], deletes: string[], seen?: CupEntry[]): Promise<string[]> {
  if (!downloads.length && !deletes.length) return Promise.resolve([]);
  return enqueue(async () => {
    const list = await readEntriesStrict();
    let download = downloads;
    let deleteIds = deletes;
    let skipped: string[] = [];
    if (seen) {
      const then = new Map(seen.map((e) => [e.id, e]));
      const nowById = new Map(list.map((e) => [e.id, e]));
      const untouched = (id: string) => {
        const a = then.get(id);
        const b = nowById.get(id);
        return a === b || (!!a && !!b && entryHash(a) === entryHash(b));
      };
      download = downloads.filter((e) => untouched(e.id));
      deleteIds = deletes.filter(untouched);
      skipped = [...downloads.map((e) => e.id), ...deletes].filter((id) => !untouched(id));
      if (!download.length && !deleteIds.length) return skipped;
    }
    const drop = new Set([...deleteIds, ...download.map((e) => e.id)]);
    const removed = list.filter((e) => deleteIds.includes(e.id));
    const byId = new Map(list.map((e) => [e.id, e]));
    await writeEntries([...download, ...list.filter((e) => !drop.has(e.id))]);
    for (const e of removed) if (e.photoUri) discardPhoto(e.photoUri);
    // Değişen fotoğrafın eskisi silinir
    for (const e of download) {
      const old = byId.get(e.id);
      if (old?.photoUri && old.photoUri !== e.photoUri) discardPhoto(old.photoUri);
    }
    return skipped;
  });
}

const PALATE_MIGRATION_KEY = 'cupped.migrated.palateStable';

/**
 * Bir kerelik: eski fincanlardaki damak tipini yeni kararlı hesapla yeniler (Pasaport vizeleri ve eski kartlar
 * ekranda gösterilen tiple tutarlı olsun). Skorlara dokunulmaz. Uygulama açılışında çağrılır.
 */
export function migratePalateTypes(): Promise<void> {
  return enqueue(async () => {
    if (await AsyncStorage.getItem(PALATE_MIGRATION_KEY)) return;
    const list = await readEntriesStrict();
    const chrono = sortedByDate(list);
    const tracker = createPalateTracker();
    const changed = new Map<string, string>();
    chrono.forEach((e, i) => {
      const t = palateStep(tracker, chrono.slice(Math.max(0, i + 1 - PALATE_RULES.window), i + 1));
      if (t !== e.palateTypeId) changed.set(e.id, t);
    });
    if (changed.size) await writeEntries(list.map((e) => (changed.has(e.id) ? { ...e, palateTypeId: changed.get(e.id)! } : e)));
    await AsyncStorage.setItem(PALATE_MIGRATION_KEY, '1');
  });
}

export async function getEntry(id: string): Promise<CupEntry | undefined> {
  return (await loadEntries()).find((e) => e.id === id);
}

export function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** Daha önce girilen mekan adları (en sık kullanılan önce). */
export function knownPlaces(entries: CupEntry[]): string[] {
  // Aynı mekanın farklı yazımları ("starbucks" / "Starbucks ") tek çip olur; en son kullanılan yazım gösterilir.
  const groups = new Map<string, { name: string; count: number }>();
  for (const e of entries) {
    if (e.placeName && (e.venueKind === 'chain' || e.venueKind === 'independent')) {
      const key = placeNameKey(e.placeName);
      const g = groups.get(key);
      if (g) g.count++;
      else groups.set(key, { name: e.placeName.trim(), count: 1 }); // entries en yeni önce geldiği için ilk görülen = en son yazım
    }
  }
  return [...groups.values()].sort((a, b) => b.count - a.count).map((g) => g.name);
}

/** Tüm verileri tek bir JSON dosyasına yazar (yedek / kurucuya göndermek için). Dosya adresini döner. */
/**
 * Dışa aktarma dosyalarını önbellekten siler (tüm geçmişin düz metin kopyası telefonda kalmasın).
 * Paylaşımdan sonra ve açılışta çağrılır (uygulama paylaşım sırasında kapatılmış olabilir).
 */
export function clearExportFiles(): void {
  try {
    for (const item of Paths.cache.list()) if (item instanceof File && item.name.startsWith('cupped-yedek-')) item.delete();
  } catch {
    // önemli değil
  }
}

/** Tek bir dışa aktarma dosyasını siler (Android'de gecikmeli silmede sonraki yedeğe dokunulmasın). */
export function deleteExportFile(uri: string): void {
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // önemli değil
  }
}

export function exportAllData(): Promise<string> {
  return enqueue(async () => {
    // Bu sürümün okuyamadığı kayıtlar (carried) da dosyaya girer.
    // Okunamayan veri varsa boş "yedek" üretmek yerine hata ver (kullanıcı uyarılır)
    const entries = await readEntriesStrict();
    const [profile, metrics, counters, settings] = await Promise.all([loadProfile(), loadMetrics(), loadCounters(), loadSettings()]);
    const d = new Date();
    const p2 = (n: number) => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}`;
    clearExportFiles();
    const file = new File(Paths.cache, `cupped-yedek-${stamp}.json`);
    file.create({ overwrite: true });
    await file.write(
      JSON.stringify({ app: 'Cupped', format: 1, exportedAt: d.toISOString(), profile, settings, entries: [...entries, ...carried], metrics, counters }, null, 2),
    );
    return file.uri;
  });
}

// ---------- Yedekten geri yükleme ve silme ----------

/**
 * Dışa aktarılmış yedek dosyasını (JSON) okuyup fincanları birleştirir (aynı id'ler tekrar eklenmez).
 * Profil, ölçümler ve fotoğraflar yedekte taşınmaz (yalnızca fincanlar ve ayarlar). Eklenen fincan sayısını döner.
 */
export class InvalidBackupError extends Error {}

export function importBackup(json: string): Promise<number> {
  return enqueue(async () => {
    let data: { app?: unknown; format?: unknown; entries?: unknown; profile?: unknown; settings?: unknown; metrics?: unknown };
    try {
      data = JSON.parse(json.replace(/^\uFEFF/, '')); // bazı uygulamalar dosyanın başına görünmez BOM ekler
    } catch {
      throw new InvalidBackupError('json');
    }
    // Sadece Cupped yedekleri (başka uygulamanın JSON'u "0 eklendi" diye başarılı görünmesin)
    if (!data || data.app !== 'Cupped' || !Array.isArray(data.entries) || (data.format !== undefined && !(typeof data.format === 'number' && data.format <= 1))) {
      throw new InvalidBackupError('format');
    }
    if (data.entries.length > 20000) throw new InvalidBackupError('size');
    const incoming = parseEntries(JSON.stringify(data.entries));
    // Dosyada fincan var ama hiçbiri okunamadı: "hepsi zaten telefonunda" denmesin
    if (data.entries.length && !incoming.length) throw new InvalidBackupError('entries');
    const current = await readEntriesStrict();
    const ids = new Set(current.map((e) => e.id));
    // Yedekteki fotoğraflar bu telefonda yok: fotoğrafsız eklenir
    // (Kayıtlar bozulup boş listeyle devam edildiyse fotoğraf dosyası hâlâ buradadır: o zaman bağlı kalır.)
    const here = (p: string | null) => (p && /^cups\/[\w.-]+\.jpg$/.test(p) && photoFile(p).exists ? p : null);
    const added = incoming.filter((e) => !ids.has(e.id)).map((e) => ({ ...e, photoUri: here(e.photoUri) }));
    const merged = [...added, ...current];
    // Eklenen en eski fincandan sonrası yeniden puanlanır (aynı mekana iki "ilk ziyaret" puanı kalmasın)
    const oldest = added.reduce<string | null>((m, e) => (m === null || e.createdAt < m ? e.createdAt : m), null);
    // rescoreAfter "fromIso"dan SONRAKİLERİ yeniler; en eski eklenen fincanın kendisi de dahil olsun diye 1 ms önce
    const from = oldest ? new Date(Date.parse(oldest) - 1).toISOString() : null;
    const backupMetrics = (data as { metrics?: { reminderEnabled?: unknown; trialStartedAt?: unknown } }).metrics;
    // Ölçümler fincanlardan ÖNCE ve katı okunur: okunamazsa içe aktarma hiç başlamaz (kayıtlı ölçümler ezilmez,
    // yarım kalıp yeniden denemede "0 eklendi" denmez). Deneme başlangıcı fincanlardan önce yazılmış olur.
    const m = await loadMetricsStrict();
    let metricsChanged = false;
    // Hatırlatma açık/kapalı bilgisi ölçümlerde duruyor: bu telefonda henüz seçilmediyse yedektekini al
    if (typeof backupMetrics?.reminderEnabled === 'boolean' && m.reminderEnabled === null) {
      m.reminderEnabled = backupMetrics.reminderEnabled;
      metricsChanged = true;
    }
    // Deneme başlangıcı: yedekteki kayıtlı an, yoksa şimdi. Kayıtlı an hiç olmazsa en eski fincan sayılırdı;
    // eski fincanlı bir yedek yeni kurulumda denemeyi anında bitirmesin.
    if (added.length && !m.trialStartedAt) {
      const t = typeof backupMetrics?.trialStartedAt === 'string' ? Date.parse(backupMetrics.trialStartedAt) : NaN;
      m.trialStartedAt = Number.isNaN(t) ? new Date().toISOString() : new Date(t).toISOString();
      metricsChanged = true;
    }
    if (metricsChanged) await writeMetrics(m);
    await forgetDeleted(new Set(added.map((e) => e.id)));
    await writeEntries(from ? rescoreAfter(merged, from) : merged);
    // Ayarlar: bu telefonda hâlâ varsayılanlar kullanılıyorsa yedekteki ayarları al (hatırlatma saati, kafein…).
    // Fincanlar eklendi: ayar yazılamazsa içe aktarma başarısız sayılmaz.
    try {
      if (data.settings && (await settingsAreDefault())) await writeSettings(normalizeSettings(data.settings));
    } catch {
      // ayarlar bu telefondakiler olarak kalır
    }
    return added.length;
  });
}

/** Tüm verileri siler (fincanlar, fotoğraflar, profil, ölçümler, ayarlar). Geri alınamaz. */
export function deleteAllData(): Promise<void> {
  return enqueue(async () => {
    // Eşitleme kaydı fincanlardan önce gider: arada kapanırsa eksik fincanlar hesaptan da silinmesin
    await AsyncStorage.removeItem(SYNC_STATE_KEY);
    // Önce fincan dosyaları: silinemezse hata fırlar ve hiçbir şey değişmez (yarım silme olmaz)
    deleteAllRaw();
    mainRaw = undefined;
    carried = [];
    // Tüm Cupped anahtarları (yedek ve bozuk-kopya anahtarları dahil)
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('cupped.'));
    await AsyncStorage.multiRemove(keys);
    deleteAllPhotoFiles();
    clearThemePref(); // tema tercihi de ayardır
    setEntriesCache([]);
    publishSettings(normalizeSettings(null));
    resetSurveyCache();
    setProfileCache(null);
  });
}
