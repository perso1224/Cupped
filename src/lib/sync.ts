/**
 * Hesap eşitlemesi (docs/GIRIS_PLANI.md). Telefon önceliklidir: her şey önce telefona yazılır, giriş yapılmışsa
 * arka planda hesaba gönderilir; yeniden kurulumda ve başka cihazda hesaptan geri gelir.
 * - Fincanlar: syncMerge.planMerge kararıyla (public.cups).
 * - Fotoğraflar: özel "photos" kovasında <kullanıcı>/<dosya>.jpg.
 * - Profil, ölçümler, ayarlar, sayaçlar: public.user_state (telefonda profil yoksa hesaptan alınır, varsa gönderilir; ilk
 *   eşitlemede hesaptaki profil daha eskiyse hesaptaki kalır).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import { ACCOUNT } from '../config/brand';
import { normalizeMetrics } from './metrics';
import { normalizeProfile } from './onboarding';
import {
  applyRemoteEntries,
  loadCounters,
  loadEntries,
  loadEntriesForSync,
  loadMetrics,
  loadProfile,
  loadSettings,
  photoBytesForUpload,
  photoFile,
  photoTarget,
  preparePhotoThumb,
  replaceMetrics,
  saveProfile,
  setCounters,
  subscribeEntries,
  updateMetrics,
  updateSettings,
  unreadableIds,
} from './storage';
import { deletedIds, pruneDeleted } from './store/deletedLog';
import { refreshReminder } from './reminders';
import { normalizeSettings } from './settings';
import { supabase } from './supabase';
import { entryHash, planMerge, type RemoteCup } from './syncMerge';
import { downloadRemotePhoto, removeAllRemotePhotosR2, removeRemotePhotos, uploadRemotePhoto } from './remotePhotos';
import { GRINDS, METHODS, NOTES, PHOTO_CHECKS, VENUES, type CupEntry } from './types';

const STATE_KEY = 'cupped.sync.v1';
/** lastPulled: hesaptan son çekilen an (sunucu saati); yoksa ilk eşitleme, hepsi çekilir. */
type SyncState = { uid: string; known: Record<string, string>; photos: string[]; /** Sunucunun kabul etmediği (açılıştaki yeniden deneme dışında photos içinde de durur) */ rejected?: string[]; lastPulled?: string; /** Son başarılı yedekleme (telefon saati, yalnız gösterim) */ lastAt?: number };

export type SyncResult = 'ok' | 'signedOut' | 'error';

const isLocalPhoto = (p: string | null | undefined): p is string => !!p && !p.includes('://');
const photoName = (p: string) => p.split('/').pop() ?? p;

/**
 * Bu sürümün okuyabildiği değerler. Eski sürüm, yeni sürümün yazdığı satırı okuyamayıp atlar ama çekim anı ilerler;
 * uygulama güncellenince (değerler değişince) hepsi bir kez yeniden çekilir, yoksa o fincan bu telefona hiç gelmezdi.
 */
const readable = () => [METHODS, VENUES, NOTES, GRINDS, PHOTO_CHECKS].map((v) => v.join()).join('|');

async function loadState(uid: string): Promise<SyncState> {
  try {
    const s = JSON.parse((await AsyncStorage.getItem(STATE_KEY)) ?? 'null');
    if (s && s.uid === uid)
      return { uid, known: s.known ?? {}, photos: Array.isArray(s.photos) ? s.photos : [], rejected: Array.isArray(s.rejected) ? s.rejected : [], lastPulled: typeof s.lastPulled === 'string' && s.readable === readable() ? s.lastPulled : undefined, lastAt: typeof s.lastAt === 'number' ? s.lastAt : undefined };
  } catch {
    // bozuksa baştan
  }
  return { uid, known: {}, photos: [] };
}
const saveState = (s: SyncState) => AsyncStorage.setItem(STATE_KEY, JSON.stringify({ ...s, readable: readable() }));

/** Hesaptaki fincanlar; since verilirse yalnız o andan (5 dk payla) sonra değişenler. */
async function fetchRemoteCups(since?: string): Promise<RemoteCup[]> {
  const out: RemoteCup[] = [];
  const from = since ? new Date(Date.parse(since) - 5 * 60000).toISOString() : null;
  for (let i = 0; ; i += 1000) {
    let q = supabase.from('cups').select('id,data,deleted');
    if (from) q = q.gt('updated_at', from);
    const { data, error } = await q.order('id').range(i, i + 999);
    if (error) throw error;
    out.push(...(data as RemoteCup[]));
    if (data.length < 1000) return out;
  }
}

/** Sunucu saati (0002 kurulmadıysa null: her seferinde hepsi çekilir). */
async function serverNow(): Promise<string | null> {
  const { data, error } = await supabase.rpc('server_now');
  return error || typeof data !== 'string' ? null : data;
}

/** Telefonda duran ama hesaba henüz gitmemiş fotoğraflar. */
function pendingPhotos(entries: CupEntry[], state: SyncState): string[] {
  const done = new Set(state.photos);
  const all = new Set(entries.map((e) => e.photoUri).filter(isLocalPhoto));
  return [...all].filter((p) => !done.has(p) && photoFile(p).exists);
}

/** Sunucunun kabul etmediği fotoğraf (boyutu ya da biçimi uygun değil): her eşitlemede değil, açılışta bir kez yeniden denenir. */
const PERMANENT_REJECT = [413, 415];
/** updates-server/photos.js NAME: adı uyan fotoğrafa gelen 400 geçici bir sunucu hatasıdır. */
const PHOTO_NAME = /^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,99}\.jpg$/;
let retriedRejected = false;
const MAX_PHOTO_FAILURES = 3;

/**
 * Gitmemiş fotoğrafları yükler. Fotoğraf hatası fincanların eşitlenmesini durdurmaz: yüklenemeyen sonraki
 * eşitlemede yeniden denenir (fincanı değişmese de). Art arda hata olursa (sunucu kapalı) kalanlar beklemez.
 */
async function uploadPhotos(entries: CupEntry[], state: SyncState, fail: { n: number }, checkpoint = false) {
  let ok = 0;
  if (fail.n >= MAX_PHOTO_FAILURES) return;
  for (const p of pendingPhotos(entries, state)) {
    let refused = false;
    try {
      // Kovanın 5 MB sınırını aşan fotoğraf küçültülerek gider; hiç sığmazsa atlanır
      const bytes = await photoBytesForUpload(p, ACCOUNT.photoMaxBytes);
      if (bytes) await uploadRemotePhoto(photoName(p), bytes); // R2 (kendi sunucumuz)
      else refused = true;
    } catch (e) {
      const status = (e as { status?: number })?.status ?? 0;
      if (!PERMANENT_REJECT.includes(status) && !(status === 400 && !PHOTO_NAME.test(photoName(p)))) {
        if (++fail.n >= MAX_PHOTO_FAILURES) return;
        continue;
      }
      refused = true;
    }
    state.rejected = (state.rejected ?? []).filter((x) => x !== p);
    if (refused) state.rejected.push(p);
    state.photos = [...state.photos, p];
    // Ara kayıt yalnız fincan satırı hesapta olan fotoğraflarda: satırı gitmemiş fotoğraf "gitti" sayılırsa
    // başka telefonun düzenlemesi onu eski fotoğrafla ezebilir
    if (checkpoint && ++ok % 10 === 0) await saveState(state);
  }
}

/** Telefondaki veriler silinirken hâlâ süren eşitleme: bundan sonra telefona hiçbir şey yazmaz. */
let abandoned = false;
export function abandonSync() {
  abandoned = true;
}
function checkAbandoned() {
  if (abandoned) throw new Error('eşitleme bırakıldı');
}

/** Telefonda olmayan fotoğrafları indirir (yeni indirilen fincanlar ya da önceki denemede inemeyenler). */
async function downloadMissingPhotos(entries: CupEntry[], state: SyncState) {
  const missing = entries.map((e) => e.photoUri).filter(isLocalPhoto).filter((p) => !photoFile(p).exists);
  // Altışar altışar: çok fotoğraflı günlükte tek tek inmek yeni telefonda "hesabına ulaşılamadı" uyarısına takılıyordu
  const next = missing.values();
  let got = 0;
  const worker = async () => {
    for (const p of next) {
      // R2'den (yoksa sunucu Supabase'deki eski kopyayı getirip R2'ye taşır). İnemezse yarım dosya kalmaz,
      // sonraki eşitlemede yeniden denenir.
      checkAbandoned();
      if (!(await downloadRemotePhoto(photoName(p), photoTarget(p)))) continue;
      if (abandoned) photoFile(p).delete();
      checkAbandoned();
      await preparePhotoThumb(p);
      changedLocally = true;
      if (!state.photos.includes(p)) state.photos.push(p);
      // Hesapta zaten var: arada kaydedilir ki uygulama kapanırsa sonraki eşitleme inenleri "gitmemiş" sanıp geri yüklemesin
      if (++got % 10 === 0) await saveState(state);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  if (got % 10) await saveState(state);
}

/** En çok 200 fincan ya da 20 bekleyen fotoğraf içeren parçalar. */
function uploadChunks(list: CupEntry[], state: SyncState): CupEntry[][] {
  const pending = new Set(pendingPhotos(list, state));
  const out: CupEntry[][] = [];
  let photos = 0;
  for (const e of list) {
    const last = out[out.length - 1];
    const has = !!e.photoUri && pending.has(e.photoUri);
    if (!last || last.length >= 200 || (has && photos >= 20)) {
      out.push([e]);
      photos = has ? 1 : 0;
    } else {
      last.push(e);
      if (has) photos++;
    }
  }
  return out;
}

async function syncCups(uid: string, state: SyncState) {
  const local = await loadEntriesForSync();
  // Güvenlik: telefonda hiç fincan yok ama hesapta çok var → büyük olasılıkla okuma sorunu ya da yeni kurulum;
  // hesaptakiler silinmez, yeniden indirilir ("Verilerimi sil" hesabı ayrıca temizler ve bu durumu sıfırlar).
  // Kullanıcının burada gerçekten sildikleri (deletedLog) bunun dışında: onlar hesaptan da silinir.
  if (!local.length && Object.keys(state.known).length >= 3) {
    const gone = await deletedIds();
    const kept = Object.entries(state.known).filter(([id]) => gone.has(id));
    if (kept.length < Object.keys(state.known).length) {
      state.known = Object.fromEntries(kept);
      state.lastPulled = undefined;
    }
  }
  if (!retriedRejected) {
    retriedRejected = true;
    const again = new Set(state.rejected);
    state.photos = state.photos.filter((p) => !again.has(p));
  }
  const pulledAt = await serverNow();
  const partial = !!state.lastPulled && !!pulledAt;
  const remote = await fetchRemoteCups(partial ? state.lastPulled : undefined);
  // Yeniden denenen reddedilmiş fotoğraf yeni değildir: başka telefonun sonradan koyduğu fotoğrafı ezmesin
  const sent = new Set([...state.photos, ...(state.rejected ?? [])]);
  const plan = planMerge(local, remote, state.known, partial, (p) => !isLocalPhoto(p) || photoFile(p).exists, (p) => sent.has(p));
  // Bu sürümün okuyamadığı kayıtlar listede yok ama silinmiş de değil: hesaptan silinmezler
  const hidden = unreadableIds();
  if (hidden.size) {
    for (const id of hidden) if (state.known[id]) plan.known[id] = state.known[id];
    plan.deleteRemote = plan.deleteRemote.filter((id) => !hidden.has(id));
  }

  // Önce fotoğraflar (fincan satırı fotoğrafı olmayan bir dosyayı göstermesin)
  // Gönderilecek fincanın hesaptaki satırı başka bir fotoğraf gösteriyorsa (ya da silinmişse) bu fotoğraf hesaptan
  // kaldırılmış olabilir (başka cihaz sildi/değiştirdi): "gitmiş" sayılmaz, yeniden yüklenir. Hemen kaydedilir ki
  // eşitleme yarıda kalırsa da unutulmasın.
  const remotePhoto = new Map(remote.map((r) => [r.id, r.deleted ? null : ((r.data as { photoUri?: string | null })?.photoUri ?? null)]));
  // Satır bu çekimde gelmediyse: daha önce eşitlenmiş sayılmayan fincan (ör. silme inerken burada düzenlenen) için de aynı.
  const resend = new Set(
    plan.upload.filter((e) => (remotePhoto.has(e.id) ? remotePhoto.get(e.id) !== e.photoUri : !state.known[e.id] || state.known[e.id].startsWith('?'))).map((e) => e.photoUri),
  );
  if (state.photos.some((p) => resend.has(p))) {
    state.photos = state.photos.filter((p) => !resend.has(p));
    state.rejected = state.rejected?.filter((p) => !resend.has(p));
    await saveState(state);
  }
  const dropped = new Set(plan.deleteLocal);
  const replacedHere = new Set(plan.download.map((e) => e.id));
  const fail = { n: 0 };
  const now = new Date().toISOString();
  // Düzenlemede fotoğrafı değişen fincanların hesaptaki eski fotoğrafı (yeni satır yazıldıktan sonra silinir)
  const replaced: string[] = [];
  // Biz çekerken/yüklerken başka telefonun değiştirdiği satırlar: üstüne yazılmaz, sonraki eşitlemede yeniden karşılaştırılır
  const conflict = new Set<string>();
  // Yanıtı kaybolan ekleme: satır hesaba yazılmış olabilir. '?' ile işaretlenir ki burada silinirse hesaptan da silinsin.
  const fresh = plan.upload.filter((e) => !(e.id in state.known) && !replacedHere.has(e.id));
  if (fresh.length) {
    for (const e of fresh) state.known[e.id] = '?';
    await saveState(state);
  }
  // Parça parça: önce fotoğraflar, sonra o fincanların satırları, sonra kayıt. Uygulama yarıda kapanırsa kaldığı yerden sürer.
  for (const chunk of uploadChunks(plan.upload, state)) {
    await uploadPhotos(chunk.filter((e) => !replacedHere.has(e.id)), state, fail);
    const { data: prev, error: prevError } = await supabase.from('cups').select('id,data,deleted,updated_at').in('id', chunk.map((e) => e.id));
    if (prevError) throw prevError;
    const next = new Map(chunk.map((e) => [e.id, e.photoUri]));
    for (const r of prev ?? []) {
      const id = r.id as string;
      const was = (r.data as { photoUri?: string | null })?.photoUri;
      const mine = next.get(id);
      const changed = !!pulledAt && Date.parse(r.updated_at as string) > Date.parse(pulledAt);
      const noPhoto = isLocalPhoto(was) && was !== mine && !remotePhoto.has(id) && (!mine || (isLocalPhoto(mine) && !photoFile(mine).exists));
      if (changed || noPhoto) {
        conflict.add(id);
        if (noPhoto) state.lastPulled = undefined;
      } else if (isLocalPhoto(was) && was !== mine) replaced.push(was);
    }
    // Satırı yazılmayan fincanın yeni yüklenen fotoğrafı "gitti" sayılmaz (sonraki eşitleme buradaki yeni fotoğrafı korusun)
    const unsettled = new Set(chunk.filter((e) => conflict.has(e.id)).map((e) => e.photoUri));
    if (unsettled.size) {
      state.photos = state.photos.filter((p) => sent.has(p) || !unsettled.has(p));
      state.rejected = state.rejected?.filter((p) => sent.has(p) || !unsettled.has(p));
    }
    const rows = chunk.filter((e) => !conflict.has(e.id)).map((e) => ({ user_id: uid, id: e.id, data: e, cup_at: e.createdAt, deleted: false, updated_at: now }));
    if (!rows.length) continue;
    // Satırı henüz hesapta olmayan eklemeler gönderilen özetle işaretlenir: yanıt kaybolur da satır sonra hesapta
    // silinmiş ya da değişmiş görünürse, bunu başka telefon bizim eklediğimizi görüp yapmıştır (planMerge)
    const existing = new Set((prev ?? []).map((r) => r.id as string));
    const added = rows.filter((r) => state.known[r.id]?.startsWith('?') && !existing.has(r.id));
    if (added.length) {
      for (const r of added) state.known[r.id] = `?${entryHash(r.data)}`;
      await saveState(state);
    }
    const { error } = await supabase.from('cups').upsert(rows);
    if (error) throw error;
    // Gönderilenler hemen "bilinen" kaydedilir: eşitleme aşağıda yarıda kalırsa, sonra telefonda silinen fincan
    // "hesapta yeni" sanılıp geri inmesin
    // Hem gönderilip hem indirilecek olan (hesaptaki fotoğrafı alan fincan) telefona yazılana kadar "bilinen" sayılmaz:
    // yoksa sonraki eşitleme telefondaki fotoğrafsız hali "yeni düzenleme" sanıp hesaptaki fotoğrafı silerdi
    for (const e of chunk) if (plan.known[e.id] && !conflict.has(e.id) && !replacedHere.has(e.id)) state.known[e.id] = plan.known[e.id];
    await saveState(state);
  }
  // Fincanı değişmediği halde fotoğrafı daha önce gidememiş olanlar
  await uploadPhotos(local.filter((e) => !dropped.has(e.id) && !replacedHere.has(e.id) && !conflict.has(e.id)), state, fail, true);
  if (replaced.length) {
    await removeRemotePhotos(replaced.map(photoName));
    state.photos = state.photos.filter((p) => !replaced.includes(p));
  }
  if (plan.deleteRemote.length) {
    // Silinecek fincanların fotoğraf yolları (kısmi çekimde satır gelmemiş olabilir)
    const { data: gone } = await supabase.from('cups').select('id,data').in('id', plan.deleteRemote);
    const old = (gone ?? []).map((r) => (r.data as { photoUri?: string | null })?.photoUri).filter(isLocalPhoto);
    const { error } = await supabase.from('cups').update({ deleted: true, data: {}, updated_at: now }).in('id', plan.deleteRemote);
    if (error) throw error;
    if (old.length) await removeRemotePhotos(old.map(photoName));
    state.photos = state.photos.filter((p) => !old.includes(p));
  }
  checkAbandoned();
  const skipped = await applyRemoteEntries(plan.download.filter((e) => !conflict.has(e.id)), plan.deleteLocal, local);
  const here = new Set((await loadEntriesForSync()).map((e) => e.id));
  if (plan.download.length || plan.deleteLocal.length) changedLocally = true;
  // Eşitleme sürerken burada değişen fincanlar uygulanmadı: "bilinen" hali eski kalır ve çekim anı ilerlemez ki
  // sonraki eşitleme hesaptaki satırı yeniden görüp doğru karşılaştırsın
  for (const id of [...skipped, ...conflict]) {
    if (!here.has(id) && !state.known[id]) continue; // bu arada burada silindi: 'bilinen' kalsın ki hesaptan da silinsin
    if (state.known[id]) plan.known[id] = state.known[id];
    else delete plan.known[id];
  }
  state.known = plan.known;
  if (pulledAt && !skipped.length && !conflict.size) state.lastPulled = pulledAt;
  await saveState(state);
  await pruneDeleted((id) => id in state.known && !here.has(id));
}

async function syncUserState(uid: string, first: boolean) {
  const { data: remote, error } = await supabase.from('user_state').select('*').eq('user_id', uid).maybeSingle();
  if (error) throw error;
  const profile = await loadProfile();
  if (remote && !profile) {
    // Yeniden kurulum / yeni cihaz: hesaptaki durum alınır
    checkAbandoned();
    if (remote.metrics) await replaceMetrics({ ...remote.metrics, trialStartedAt: remote.trial_started_at ?? remote.metrics.trialStartedAt ?? null });
    checkAbandoned();
    if (remote.settings) await updateSettings(normalizeSettings(remote.settings));
    checkAbandoned();
    if (remote.counters) await setCounters(remote.counters);
    const p = remote.profile ? normalizeProfile(remote.profile) : null;
    checkAbandoned();
    if (p) await saveProfile(p); // en son: profil gelince ana ekrana geçilir
    changedLocally = true;
    return;
  }
  const [metrics, settings, counters] = await Promise.all([loadMetrics(), loadSettings(), loadCounters()]);
  // Hesapsız başlayıp sonra eski hesabına giren kişi: bu telefonda yeni açılan boş profil, hesaptaki eski profilin
  // (takma ad, hedef, ayarlar) üstüne yazılmasın. Yalnızca bu telefonun ilk eşitlemesinde ve hesaptaki daha eskiyse.
  const old = first && remote?.profile ? normalizeProfile(remote.profile) : null;
  if (old && profile && Date.parse(old.onboardedAt) < Date.parse(profile.onboardedAt)) {
    checkAbandoned();
    if (remote.metrics) {
      const m = normalizeMetrics(remote.metrics);
      const both = (a: string[], b: string[]) => [...new Set([...a, ...b])];
      await replaceMetrics({
        ...m,
        activeDays: both(m.activeDays, metrics.activeDays),
        celebratedBadges: both(m.celebratedBadges, metrics.celebratedBadges),
        sharedCupIds: both(m.sharedCupIds, metrics.sharedCupIds),
        reminderEnabled: m.reminderEnabled ?? metrics.reminderEnabled, // hesapta hiç seçilmediyse buradaki seçim kalır
        trialStartedAt: remote.trial_started_at ?? m.trialStartedAt ?? metrics.trialStartedAt,
      });
    }
    checkAbandoned();
    if (remote.settings) await updateSettings(normalizeSettings(remote.settings));
    checkAbandoned();
    if (remote.counters) await setCounters(remote.counters);
    checkAbandoned();
    // En son: yarıda kalırsa sonraki eşitleme baştan alır. Hesapta ad yoksa burada yazılan ad kaybolmaz.
    await saveProfile({ ...old, nickname: old.nickname || profile.nickname });
    changedLocally = true;
    return;
  }
  const { data: saved, error: e2 } = await supabase
    .from('user_state')
    .upsert({ user_id: uid, profile, metrics, settings, counters, trial_started_at: metrics.trialStartedAt })
    .select('trial_started_at')
    .single();
  if (e2) throw e2;
  // Deneme başlangıcı hesapta ilk yazılan kalır (telefon değişse de deneme sıfırlanmaz)
  const serverStart = saved?.trial_started_at as string | null | undefined;
  checkAbandoned();
  if (serverStart && serverStart !== metrics.trialStartedAt) {
    await updateMetrics((m) => {
      m.trialStartedAt = serverStart;
    });
  }
}

/** Eşitleme telefondaki fincanları/ayarları değiştirdiyse widget ve hatırlatmalar yenilenir. */
let changedLocally = false;

let running: Promise<SyncResult> | null = null;
let again = false;

let paused = 0;

/**
 * Silme işlemleri (Verilerimi sil, hesabı sil) sırasında eşitlemeyi durdurur: sürmekte olan eşitleme bitene kadar bekler,
 * zamanlanmış olanı iptal eder. Yoksa arada çalışan bir eşitleme silinen fincanları/fotoğrafları hesaba geri yazabilir.
 * Dönen fonksiyon eşitlemeyi yeniden açar.
 */
export async function pauseSync(): Promise<() => void> {
  paused += 1;
  clearTimeout(timer);
  while (running) await running.catch(() => {});
  let done = false;
  return () => {
    if (done) return;
    done = true;
    paused = Math.max(0, paused - 1);
  };
}

/** Telefondaki eşitleme kaydını siler: sonraki eşitleme her şeyi (fotoğraflar dahil) baştan karşılaştırıp yükler. */
export async function resetSyncState(): Promise<void> {
  await AsyncStorage.removeItem(STATE_KEY).catch(() => {});
}

/** Eşitlemeyi şimdi çalıştırır (aynı anda bir tane; sürerken gelen istek bitince bir kez daha çalışır). */
export function syncNow(): Promise<SyncResult> {
  if (paused) return Promise.resolve('error');
  if (running) {
    again = true;
    return running;
  }
  abandoned = false;
  running = (async (): Promise<SyncResult> => {
    try {
      // Süresi dolmuş oturum internetsiz yenilenemezse Supabase session: null + error döner: bu "çıkılmış" değil hatadır
      const { data, error: authError } = await supabase.auth.getSession();
      const uid = data.session?.user.id;
      if (!uid) return authError ? 'error' : 'signedOut';
      const state = await loadState(uid);
      changedLocally = false;
      try {
        await syncCups(uid, state);
        await syncUserState(uid, !state.lastAt);
        // En son: yeni telefonda profil ve fincanlar, uzun süren fotoğraf indirmeyi beklemeden görünsün
        await downloadMissingPhotos(await loadEntries(), state);
        state.lastAt = Date.now();
        await saveState(state);
      } finally {
        if (changedLocally) void refreshReminder();
      }
      return 'ok';
    } catch (e) {
      if (__DEV__) console.warn('sync failed', e);
      return 'error';
    }
  })().finally(() => {
    running = null;
    if (again) {
      again = false;
      scheduleSync(1000);
    }
  });
  return running;
}

/**
 * Çıkış gibi "her şey hesapta olmalı" anları için: sürmekte olan eşitleme bittikten sonra baştan bir eşitleme
 * (sürmekte olan, sonradan eklenen fincanı kapsamaz).
 */
export async function syncFresh(): Promise<SyncResult> {
  clearTimeout(timer);
  while (running) await running.catch(() => {});
  return syncNow();
}

export type BackupStatus = { lastAt: number | null; cups: number; photos: number };
/** Ayarlar'daki yedekleme satırı: hesaba gitmeyi bekleyen fincan ve fotoğraf sayısı. Giriş yoksa ya da okunamazsa null. */
export async function backupStatus(): Promise<BackupStatus | null> {
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user.id;
  if (!uid) return null;
  const [state, local] = await Promise.all([loadState(uid), loadEntriesForSync()]);
  const ids = new Set(local.map((e) => e.id));
  const hidden = unreadableIds();
  const changed = local.filter((e) => state.known[e.id] !== entryHash(e)).length;
  const removed = Object.keys(state.known).filter((id) => !ids.has(id) && !hidden.has(id)).length;
  return { lastAt: state.lastAt ?? null, cups: changed + removed, photos: photosOnlyHere(local, state).length };
}

/** Hesapta kopyası olmayan fotoğraflar: gitmeyi bekleyenler ve sunucunun kabul etmedikleri ("yedekte" denmez). */
function photosOnlyHere(local: CupEntry[], state: SyncState): string[] {
  const uris = new Set(local.map((e) => e.photoUri));
  const refused = (state.rejected ?? []).filter((p) => state.photos.includes(p) && uris.has(p) && photoFile(p).exists);
  return [...new Set([...pendingPhotos(local, state), ...refused])];
}

/** Çıkışta kaybolacak (yalnız bu telefonda duran) fotoğraflar. İnternetsiz oturum okunamasa da son kayıttan bilinir. */
export async function phoneOnlyPhotos(): Promise<string[]> {
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user.id ?? (await savedUid());
  const [state, local] = await Promise.all([loadState(uid), loadEntriesForSync()]);
  return photosOnlyHere(local, state);
}

async function savedUid(): Promise<string> {
  try {
    return JSON.parse((await AsyncStorage.getItem(STATE_KEY)) ?? 'null')?.uid ?? '';
  } catch {
    return '';
  }
}

/** Telefonda hesaba henüz gitmemiş fincan (eklenen, değişen ya da silinen) ya da fotoğraf var mı? Okunamazsa "var" sayılır. */
export async function hasUnsyncedCups(): Promise<boolean> {
  try {
    const { data, error } = await supabase.auth.getSession();
    const uid = data.session?.user.id;
    if (!uid) return !!error; // oturum yenilenemediyse (internet yok) "gitmemiş olabilir" say
    const [state, local] = await Promise.all([loadState(uid), loadEntriesForSync()]);
    const ids = new Set(local.map((e) => e.id));
    const hidden = unreadableIds(); // bu sürümün okuyamadığı kayıtlar hesapta duruyor, çıkışı engellemez
    if (pendingPhotos(local, state).length) return true; // çıkışta telefondaki tek kopya silinmesin
    return local.some((e) => state.known[e.id] !== entryHash(e)) || Object.keys(state.known).some((id) => !ids.has(id) && !hidden.has(id));
  } catch {
    return true;
  }
}

let timer: ReturnType<typeof setTimeout> | undefined;
/** Kısa bir bekleme sonrası eşitler (art arda değişiklikler tek seferde gitsin). */
export function scheduleSync(ms = 3000) {
  clearTimeout(timer);
  if (paused) return;
  timer = setTimeout(() => void syncNow(), ms);
}

let started = false;
/** Açılışta bir kez: fincan değişince, uygulama öne/arkaya geçince ve giriş yapılınca eşitler. */
export function startAutoSync() {
  if (started) return;
  started = true;
  subscribeEntries(() => scheduleSync());
  if (Platform.OS !== 'web') {
    AppState.addEventListener('change', (s) => {
      if (s === 'active') scheduleSync(500);
      else if (s === 'background') void syncNow();
    });
  }
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_IN') scheduleSync(0);
  });
  scheduleSync(0);
}

/** Hesaptaki tüm fotoğrafları siler (hesap silme ve "Verilerimi sil" için). Silinemeyen kalırsa false. */
export async function removeAllRemotePhotos(_uid: string): Promise<boolean> {
  return removeAllRemotePhotosR2();
}

/** "Verilerimi sil": hesaptaki fincanlar ve fotoğraflar da silinir (hesap kalır). */
export async function wipeRemoteData(): Promise<boolean> {
  const { data, error: authError } = await supabase.auth.getSession();
  const uid = data.session?.user.id;
  if (!uid) return !authError; // oturum yenilenemediyse hesaptakiler silinemedi: başarı sayılmaz
  // Satırlar silinmez, "silindi" işaretlenir: diğer cihazlar eşitlemede bunu görüp kendi kopyalarını da siler
  // (satır tamamen silinseydi diğer cihaz hiçbir şey görmez, bir fincanı düzenleyince hepsini geri yüklerdi).
  const { error } = await supabase.from('cups').update({ deleted: true, data: {}, updated_at: new Date().toISOString() }).eq('user_id', uid);
  if (error) return false;
  // Satır silinmez, içi boşaltılır: deneme başlangıcı kalsın ("Verilerimi sil" denemeyi sıfırlamasın)
  const { error: stateError } = await supabase
    .from('user_state')
    .update({ profile: null, metrics: null, settings: null, counters: null })
    .eq('user_id', uid);
  // Profil/ayarlar silinemediyse "silindi" denmesin (yeniden kurulumda geri gelirdi)
  if (stateError) return false;
  if (!(await removeAllRemotePhotos(uid))) return false;
  await AsyncStorage.removeItem(STATE_KEY);
  return true;
}
