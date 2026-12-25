import { trialStart } from './access';
import { cupDate, utcOffsetAt } from './cupDay';
import { computePalateTypeId } from './palate';
import { earnedBadges } from './progress';
import { refreshReminder } from './reminders';
import { classifyPlace, scoreCup } from './scoring';
import { discardPhoto, loadEntries, loadMetrics, newId, persistPhoto, saveEntry, updateEntry, updateMetrics } from './storage';
import { sugarOf, withSugar } from './turkish';
import type { CupEntry, CupInput, Grind, Method, PhotoCheck, Sugar, TasteNote, VenueKind } from './types';
import { whenToDate, type When } from './when';

/**
 * Fincan ekleme/düzenleme formunun kaydı. Ekrandan ayrı tutulur: hata yakalama burada (ekran bileşeni
 * try/finally içermesin, React Compiler optimize edebilsin) ve mantık ekran olmadan test edilebilsin.
 */

export type Where = { kind: 'home' } | { kind: 'office' } | { kind: 'place'; name: string };

export type CupForm = {
  method: Method;
  where: Where;
  notes: TasteNote[];
  origin: string;
  dose: string;
  water: string;
  grind: Grind | null;
  note: string;
  /** Türk kahvesinin şekeri; verilmezse düzenlenen fincanınki olduğu gibi kalır. */
  sugar?: Sugar | null;
  rating: number | null;
  when: When;
  /** Geçici fotoğraf adresi (kamera/galeri) ya da null. */
  photo: string | null;
  photoWidth: number | undefined;
  /** Bu fotoğrafın kahve kontrolü sonucu; kontrol yapılamadıysa ya da bitmediyse null. */
  photoCheck: Exclude<PhotoCheck, 'skipped'> | null;
  /** Ekranın açıldığı an (kayıt süresi ölçümü). */
  openedAt: number;
};

/** "15,5" ya da "15.5" → 15.5; "1.000" / "1,000" → 1000 (binlik ayırıcı); boş/geçersiz → null */
export function parseNum(t: string): number | null {
  const s = t.trim();
  const thousands = /^\d{1,3}([.,]\d{3})+$/.test(s);
  const n = parseFloat(thousands ? s.replace(/[.,]/g, '') : s.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Formdaki seçimlerden skoru etkileyen girdi. */
export function cupInput(f: Pick<CupForm, 'method' | 'where' | 'notes' | 'origin'>): CupInput {
  const venueKind: VenueKind = f.where.kind === 'place' ? classifyPlace(f.where.name) : f.where.kind;
  const placeName = f.where.kind === 'place' ? f.where.name : null;
  return { method: f.method, placeName, venueKind, notes: f.notes, origin: f.origin.trim() || null };
}

function brewOf(f: Pick<CupForm, 'dose' | 'water' | 'grind'>) {
  const doseG = parseNum(f.dose);
  const waterMl = parseNum(f.water);
  return doseG || waterMl || f.grind ? { doseG, waterMl, grind: f.grind } : null;
}

/**
 * Fincanın gününü değiştirirken saati korunur (sabah 08:10'daki fincan "dün" yapılınca dün 08:10 olur).
 * Sonuç gelecekte kalırsa (ör. akşamki fincan bugüne alınırken) şimdiki ana çekilir.
 */
export function movedToDay(origIso: string, when: When, now: Date = new Date()): string {
  const d = whenToDate(when, now);
  const o = new Date(origIso);
  d.setHours(o.getHours(), o.getMinutes(), o.getSeconds(), o.getMilliseconds());
  return (d > now ? now : d).toISOString();
}

/** Damak Evrimi kutlaması en fazla haftada bir ve yeterli geçmişte (tip her fincanda "evrilmiş" görünmesin). */
export const EVOLUTION_RULES = { minHistory: 5, minDays: 7 };

export type CreateResult =
  | { ok: true; id: string; badges: string; evolvedFrom?: string; evolvedTo?: string; photoLost?: boolean }
  | { ok: false };

/** Teşhis: kaydın şu an hangi adımda olduğu (takılırsa ekranda gösterilir). */
export const saveStage = { current: 'başlamadı' };

/** Yeni fincanı kaydeder. Başarısızsa kopyalanan fotoğraf silinir ve { ok: false } döner (fırlatmaz). */
export async function createCup(f: CupForm): Promise<CreateResult> {
  let photoUri: string | null = null;
  let photoLost = false;
  let saved = false;
  let savedId = '';
  try {
    // Geçmişi kaydetme anında taze oku: ekran açılır açılmaz kaydedilirse yanlış "keşif" puanı verilmesin.
    saveStage.current = 'geçmiş okunuyor';
    const history = await loadEntries();
    const id = newId();
    const input = cupInput(f);
    const createdAt = whenToDate(f.when).toISOString();
    // Dün olarak eklenen fincan kendinden önceki fincanlara göre puanlanır; sonrakiler kayıtta yenilenir.
    const earlier = history.filter((e) => e.createdAt < createdAt);
    const { total, parts } = scoreCup(input, earlier, createdAt);
    const palateTypeId = computePalateTypeId([...earlier, { ...input, createdAt }]);
    if (f.photo) {
      saveStage.current = 'fotoğraf kaydediliyor';
      try {
        photoUri = await persistPhoto(f.photo, id, { width: f.photoWidth });
      } catch {
        photoUri = null; // geçici dosya iOS tarafından silinir; adresini saklamak boş fotoğraf demek
        photoLost = true; // fincan yine kaydedilir; kullanıcıya fotoğrafın kaydedilemediği söylenir
      }
    }
    const newEntry: CupEntry = withSugar({
      id,
      createdAt,
      utcOffset: utcOffsetAt(createdAt),
      photoUri,
      ...input,
      brew: brewOf(f),
      note: f.note.trim() || null,
      rating: f.rating,
      captureMs: Date.now() - f.openedAt,
      photoCheck: photoUri ? f.photoCheck : 'skipped',
      score: total,
      parts,
      palateTypeId,
    }, f.sugar ?? null);
    // Deneme başlangıcı fincandan ÖNCE yazılır: fincan listesi güncellenince deneme hesabı kayıtlı anı görsün
    // (yoksa geçmiş tarihli ilk fincanın tarihi deneme başlangıcı sanılabilir)
    // Kayıtsız ama fincanı olan eski kurulum: o ana kadar gösterilen başlangıç (en eski fincan) yazılır,
    // "şimdi" yazılsaydı yayından önce başlamış kullanıcı kurucu üyeliğini ilk yeni fincanda kaybederdi.
    if (!(await loadMetrics()).trialStartedAt) {
      const firstStart = (trialStart(null, history.map((e) => e.createdAt)) ?? new Date()).toISOString();
      await updateMetrics((m) => {
        if (!m.trialStartedAt) m.trialStartedAt = firstStart;
      }).catch(() => {});
    }
    saveStage.current = 'fincan yazılıyor';
    await saveEntry(newEntry);
    saved = true;
    savedId = id;
    saveStage.current = 'rozetler';

    const metrics = await loadMetrics();
    // Bu fincanla yeni kazanılan rozetler (sonuç ekranında kutlanır). Daha önce kutlananlar tekrar kutlanmaz.
    const before = new Set(earnedBadges(history).map((b) => b.id));
    const fresh = earnedBadges([...history, newEntry])
      .map((b) => b.id)
      .filter((b) => !before.has(b) && !metrics.celebratedBadges.includes(b));
    // Damak Evrimi: tip değiştiyse, yeterli geçmiş varsa ve son kutlamadan bu yana bir hafta geçtiyse
    const typeBefore = history.length >= EVOLUTION_RULES.minHistory ? computePalateTypeId(history) : null;
    const typeAfter = computePalateTypeId([...history, newEntry]);
    // İlk evrim de ilk fincandan en az bir hafta sonra (yeni kullanıcıda 6. fincanda "evrildin" denmesin)
    const firstCupAt = history.reduce((m, e) => Math.min(m, Date.parse(e.createdAt) || m), Date.now());
    const lastEvo = Math.max(metrics.lastEvolutionAt ? Date.parse(metrics.lastEvolutionAt) : 0, firstCupAt);
    // Geçmiş tarihli (dün/önceki günler) eklenen fincan zaman çizelgesinin ortasına girer: tip değişse de "son
    // fincanın seni evrimleştirdi" kutlaması yanıltıcı olur; yalnız "şimdi" kaydında kutlanır
    const isLatest = !history.some((e) => e.createdAt > createdAt);
    const evolved = isLatest && !!typeBefore && typeBefore !== typeAfter && Date.now() - lastEvo >= EVOLUTION_RULES.minDays * 86400000;
    updateMetrics((m) => {
      m.newSaved += 1;
      if (!m.trialStartedAt) m.trialStartedAt = new Date().toISOString();
      m.celebratedBadges = [...new Set([...m.celebratedBadges, ...fresh])];
      if (evolved) m.lastEvolutionAt = new Date().toISOString();
    }).catch(() => {});
    refreshReminder();
    return { ok: true, id, badges: fresh.join(','), ...(evolved ? { evolvedFrom: typeBefore!, evolvedTo: typeAfter } : {}), ...(photoLost ? { photoLost } : {}) };
  } catch {
    // Kayıt yazılamadıysa kopyalanan fotoğraf dosyası sahipsiz kalmasın
    if (photoUri && !saved) discardPhoto(photoUri);
    // Fincan yazıldıysa sonraki adımlar (rozet, istatistik) aksasa da kayıt başarılıdır; yoksa yeniden denemede çift fincan olur
    if (saved) {
      refreshReminder();
      return { ok: true, id: savedId, badges: '', ...(photoLost ? { photoLost } : {}) };
    }
    return { ok: false };
  }
}

/**
 * Düzenleme: skor, fincanın kendi tarihindeki geçmişe göre yeniden hesaplanır; kimlik korunur.
 * `when` verilirse fincanın günü de değişir (ör. yanlışlıkla "dün" eklenen fincan). Başarısızsa false.
 */
export async function editCup(orig: CupEntry, f: CupForm & { photoChanged: boolean; dateChanged: boolean }): Promise<'ok' | 'photoLost' | false> {
  let newPhoto: string | null = null;
  let photoLost = false;
  try {
    const all = await loadEntries();
    const createdAt = f.dateChanged ? movedToDay(cupDate(orig).toISOString(), f.when) : orig.createdAt;
    const before = all.filter((e) => e.id !== orig.id && e.createdAt < createdAt);
    const input = cupInput(f);
    // Skoru etkileyen bilgiler değişmediyse (ör. sadece yıldız, not ya da fotoğraf) skor olduğu gibi kalır.
    const scoringSame =
      !f.dateChanged &&
      input.method === orig.method &&
      input.placeName === orig.placeName &&
      input.venueKind === orig.venueKind &&
      input.notes.join() === (orig.notes ?? []).join() &&
      input.origin === orig.origin;
    const { total, parts } = scoringSame ? { total: orig.score, parts: orig.parts } : scoreCup(input, before, createdAt, f.dateChanged ? undefined : orig.utcOffset);
    const palateTypeId = scoringSame ? orig.palateTypeId : computePalateTypeId([...before, { ...input, createdAt }]);
    // Düzenleme ekranı açıkken eşitleme fotoğrafı değiştirmiş olabilir: ekrandaki eski kopya değil, kayıttaki hali korunur
    const kept = all.find((e) => e.id === orig.id) ?? orig;
    let photoUri = kept.photoUri;
    let photoCheck = kept.photoCheck ?? null;
    if (f.photoChanged && f.photo) {
      try {
        newPhoto = await persistPhoto(f.photo, orig.id, { version: Date.now().toString(36), width: f.photoWidth });
        photoUri = newPhoto;
        photoCheck = f.photoCheck;
      } catch {
        photoLost = true; // diğer değişiklikler kaydedilir; eski fotoğrafın kaldığı kullanıcıya söylenir
        photoUri = kept.photoUri;
      }
    }
    const edited: CupEntry = { ...orig, ...input, createdAt, ...(f.dateChanged ? { utcOffset: utcOffsetAt(createdAt) } : {}), photoUri, photoCheck, brew: brewOf(f), note: f.note.trim() || null, rating: f.rating, score: total, parts, palateTypeId };
    await updateEntry(withSugar(edited, f.sugar === undefined ? sugarOf(edited) : f.sugar));
    refreshReminder();
    return photoLost ? 'photoLost' : 'ok';
  } catch {
    if (newPhoto && newPhoto !== orig.photoUri) discardPhoto(newPhoto); // yarım kalan yeni fotoğraf dosyası kalmasın
    return false;
  }
}
