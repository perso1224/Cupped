import AsyncStorage from '@react-native-async-storage/async-storage';
import { createCup, type CreateResult } from './cupSave';
import { refreshReminder } from './reminders';
import { deleteEntry, loadEntries, loadMetrics, updateMetrics } from './storage';
import { entryHash } from './syncMerge';
import type { CupEntry, Sugar } from './types';
import type { UsualGroup } from './usual';

/**
 * "Her zamanki" satırının kaydı ve geri alması. Kayıt formdaki createCup ile aynıdır (puan, damak tipi, rozet, seri,
 * hatırlatma, eşitleme); fotoğrafsız, yıldızsız ve notsuz. Ekrandan ayrı: try/catch bileşende olmasın (React Compiler).
 */

type Before = { lastEvolutionAt: string | null; trialStartedAt: string | null };
export type UsualSaved = {
  result: Extract<CreateResult, { ok: true }>;
  score: number;
  /** Kaydedilen fincanın özeti: sonradan değiştiyse (foto, yıldız) "Geri al" kalkar, o fincan artık kullanıcının emeği */
  hash: string;
  /** Kayıttan hemen sonraki fincan sayısı (bkz. canUndo) */
  count: number;
  at: number;
  before: Before;
  after: Before;
};

const marks = (m: Before): Before => ({ lastEvolutionAt: m.lastEvolutionAt, trialStartedAt: m.trialStartedAt });

/** `sugar`: satırda yazan şeker (formdaki gibi son Türk kahvesininki); boş kaydedilseydi form da sonraki sefer unuturdu. */
export async function saveUsual(u: Pick<UsualGroup, 'method' | 'where'>, sugar: Sugar | null = null): Promise<UsualSaved | null> {
  try {
    const at = Date.now();
    const before = marks(await loadMetrics());
    const result = await createCup({
      method: u.method,
      where: u.where,
      notes: [],
      origin: '',
      dose: '',
      water: '',
      grind: null,
      sugar,
      note: '',
      rating: null,
      when: 'now',
      photo: null,
      photoWidth: undefined,
      photoCheck: null,
      openedAt: at,
    });
    if (!result.ok) return null;
    // createCup sayaçları beklemeden kuyruğa koyar; bu yazma onlardan sonra çalışır, `after` son halidir.
    // Açılan form sayısı da artar: yoksa "yarıda bırakma" oranı olduğundan düşük görünürdü.
    const after = marks(
      await updateMetrics((m) => {
        m.newOpened += 1;
      }).catch(() => loadMetrics()),
    );
    const list = await loadEntries();
    const entry = list.find((e) => e.id === result.id);
    return entry ? { result, score: entry.score, hash: entryHash(entry), count: list.length, at, before, after } : null;
  } catch {
    return null;
  }
}

/**
 * "Geri al" yalnız kayıttan önceki hale tam dönülebiliyorsa önerilir: fincan değişmediyse ve ardından başka fincan
 * gelmediyse. Sonraki fincanın kutlanan rozetleri ve evrimi bu fincanı saymıştır; o durumda fincan sayfasından silinir.
 */
export function canUndo(s: UsualSaved, entries: readonly CupEntry[]): boolean {
  const cup = entries.length === s.count ? entries.find((e) => e.id === s.result.id) : undefined;
  return !!cup && entryHash(cup) === s.hash;
}

/** Fincanı siler (hesaba gittiyse eşitleme oradan da siler) ve kaydın değiştirdiği sayaçları eski haline getirir. */
export async function undoUsual(s: UsualSaved): Promise<boolean> {
  try {
    await deleteEntry(s.result.id);
  } catch {
    return false;
  }
  const badges = new Set(s.result.badges.split(','));
  await updateMetrics((m) => {
    m.newSaved = Math.max(0, m.newSaved - 1);
    m.newOpened = Math.max(0, m.newOpened - 1);
    m.celebratedBadges = m.celebratedBadges.filter((b) => !badges.has(b));
    // Arada eşitleme başka değer yazdıysa ona dokunulmaz
    if (m.lastEvolutionAt === s.after.lastEvolutionAt) m.lastEvolutionAt = s.before.lastEvolutionAt;
    if (m.trialStartedAt === s.after.trialStartedAt) m.trialStartedAt = s.before.trialStartedAt;
  }).catch(() => {});
  void refreshReminder();
  return true;
}

const HIDDEN_KEY = 'cupped.usualHidden';
/** Satırın kapatıldığı gün (YYYY-MM-DD) ya da null. */
export const loadUsualHidden = (): Promise<string | null> => AsyncStorage.getItem(HIDDEN_KEY).catch(() => null);
export const hideUsual = (day: string): Promise<void> => AsyncStorage.setItem(HIDDEN_KEY, day).catch(() => {});
