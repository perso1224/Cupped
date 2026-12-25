import type { TasteProfile } from './match';
import { computePalateTypeId } from './palate';
import { METHODS, NOTES, type Method, type TasteNote, type VenueKind } from './types';

export type CupsPerDay = 'one' | 'few' | 'many';
export type UsualPlace = 'home' | 'cafe' | 'office' | 'mixed';
export type PalateGoal = 'explore' | 'brew' | 'taste' | 'log';

export type OnboardingAnswers = {
  cupsPerDay: CupsPerDay;
  usualPlace: UsualPlace;
  favMethod: Method;
  notes: TasteNote[]; // en fazla 2
  goal: PalateGoal;
  nickname: string;
};

export type Profile = OnboardingAnswers & {
  onboardedAt: string;
  starterTypeId: string;
};

const PLACE_TO_VENUE: Record<UsualPlace, VenueKind> = {
  home: 'home',
  cafe: 'independent',
  office: 'office',
  mixed: 'independent',
};

/** Onboarding cevaplarından başlangıç damak tipi (henüz fincan yokken gösterilir). */
export function starterPalateTypeId(a: Pick<OnboardingAnswers, 'usualPlace' | 'favMethod' | 'notes'>): string {
  return computePalateTypeId([
    {
      method: a.favMethod,
      venueKind: PLACE_TO_VENUE[a.usualPlace],
      placeName: null,
      notes: a.notes.slice(0, 2),
      createdAt: new Date(0).toISOString(),
    },
  ]);
}

/** Henüz fincan yokken anket cevaplarından zevk özeti (Damak Uyumu'nda ve web sayfasında "ilk tahmin"). */
export function starterTasteProfile(a: Pick<OnboardingAnswers, 'usualPlace' | 'favMethod' | 'notes'>): TasteProfile {
  const methods = { espresso: 0, filter: 0, coldbrew: 0, milk: 0, turkish: 0, [a.favMethod]: 3 };
  const { home, cafe } = { home: { home: 3, cafe: 0 }, cafe: { home: 0, cafe: 3 }, office: { home: 0, cafe: 0 }, mixed: { home: 2, cafe: 2 } }[a.usualPlace];
  return { typeId: starterPalateTypeId(a), notes: a.notes.slice(0, 2), methods, home, cafe };
}

const CUPS: CupsPerDay[] = ['one', 'few', 'many'];
const PLACES: UsualPlace[] = ['home', 'cafe', 'office', 'mixed'];
const GOALS: PalateGoal[] = ['explore', 'brew', 'taste', 'log'];

/**
 * Saklanan profili doğrular, eksik/bozuk alanları varsayılanla doldurur (ör. metin olmayan takma ad
 * ekranı çökertmesin). Hiç okunamıyorsa null (tanıtım yeniden gösterilir). Bilinmeyen alanlar korunur.
 */
export function normalizeProfile(raw: unknown): Profile | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const pick = <T,>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
  const notes = Array.isArray(r.notes) ? [...new Set(r.notes.filter((n): n is TasteNote => NOTES.includes(n as TasteNote)))].slice(0, 2) : [];
  return {
    ...r,
    cupsPerDay: pick(r.cupsPerDay, CUPS, 'few'),
    usualPlace: pick(r.usualPlace, PLACES, 'mixed'),
    favMethod: pick(r.favMethod, METHODS, 'filter'),
    notes,
    goal: pick(r.goal, GOALS, 'explore'),
    nickname: typeof r.nickname === 'string' ? clipChars(r.nickname, 40) : '',
    onboardedAt: typeof r.onboardedAt === 'string' && !Number.isNaN(Date.parse(r.onboardedAt)) ? r.onboardedAt : new Date(0).toISOString(),
    starterTypeId: typeof r.starterTypeId === 'string' && r.starterTypeId ? r.starterTypeId : 'third_wave_nomad',
  };
}

/**
 * Metni karakter (kod noktası) olarak kırpar: emoji gibi iki birimlik karakterler ortadan bölünüp bozuk karakter
 * kalmasın ("😀Ali" → slice ile yarım emoji).
 */
export function clipChars(s: string, n: number): string {
  return Array.from(s).slice(0, n).join('');
}

/** Takma adın baş harfi (profil simgesi): emoji ile başlıyorsa emojinin tamamı. Ad yoksa "C". */
export function nickInitial(nickname: string | null | undefined, locale: string): string {
  const first = Array.from((nickname ?? '').trim())[0];
  return (first ?? 'C').toLocaleUpperCase(locale);
}
