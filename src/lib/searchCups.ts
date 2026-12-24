import { tr } from '../i18n/tr';
import type { CupEntry } from './types';

const norm = (s: string) =>
  s
    .toLocaleLowerCase('tr-TR')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ı/g, 'i')
    // iPhone ’ yazar, Android ': "Walter’s", "walter's" ve "walters" aynı
    .replace(/['’‘ʼ`´]/g, '');

// Fincanın aranabilir metni bir kez hazırlanır (binlerce fincanda her harfte yeniden hesaplanmasın); düzenlenen fincan yeni nesnedir
const HAY = new WeakMap<CupEntry, string>();
function hayOf(e: CupEntry): string {
  let hay = HAY.get(e);
  if (hay === undefined) {
    const where = e.venueKind === 'home' ? tr.venue.home : e.venueKind === 'office' ? tr.venue.office : e.placeName;
    hay = norm([where, e.origin, e.note, tr.methods[e.method], ...(e.notes ?? []).map((n) => tr.notes[n])].filter(Boolean).join(' '));
    HAY.set(e, hay);
  }
  return hay;
}

/** Fincan araması: mekan, çekirdek, not, yöntem ve tat notlarında; aksan ve büyük harf önemsiz, her kelime geçmeli. */
export function searchCups(list: CupEntry[], query: string): CupEntry[] {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  return list.filter((e) => {
    const hay = hayOf(e);
    return words.every((w) => hay.includes(w));
  });
}
