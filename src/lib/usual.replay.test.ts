import { describe, expect, it } from 'vitest';
import { utcOffsetAt } from './cupDay';
import type { CupEntry, Method, VenueKind } from './types';
import { clearUsual, USUAL_RULES, type UsualRules } from './usual';

/**
 * SANAL içicilerle geriye oynatma: gerçek kullanıcı verisi DEĞİL, yalnızca "son fincan" kuralıyla kıyas.
 * Kurallar 1-30 tohumlarıyla ayarlandı; aşağıdaki sonuçlar hiç bakılmamış 1001-1040 tohumlarından.
 * Tablo için: REPLAY=1 npx vitest run src/lib/usual.replay.test.ts
 */
type Kind = [Method, VenueKind, string | null];
type Slot = { hour: number; sd: number; p: [number, number]; picks: [Kind, number][] }; // p: hafta içi, hafta sonu olasılığı
const HOME: Kind = ['filter', 'home', null];
const OFFICE: Kind = ['espresso', 'office', null];
const CAFE: Kind = ['milk', 'independent', 'Köşe Kahve'];
const CHAIN: Kind = ['milk', 'chain', 'Starbucks'];
const TURKISH: Kind = ['turkish', 'home', null];
const COLD: Kind = ['coldbrew', 'independent', 'Moc'];
const random = (p: number): Slot => ({ hour: 14, sd: 3.5, p: [p, p], picks: [HOME, OFFICE, CAFE, CHAIN, TURKISH, COLD].map((k) => [k, 1]) });

export const TYPES: Record<string, (day: number) => Slot[]> = {
  'tek kahve': () => [{ hour: 8.5, sd: 0.7, p: [0.95, 0.9], picks: [[HOME, 0.93], [CAFE, 0.07]] }],
  'sabah ev, öğleden sonra kafe': () => [
    { hour: 8, sd: 0.7, p: [0.95, 0.9], picks: [[HOME, 0.9], [TURKISH, 0.1]] },
    { hour: 15, sd: 1.2, p: [0.8, 0.6], picks: [[CAFE, 0.8], [CHAIN, 0.2]] },
  ],
  'ofis hafta içi, ev hafta sonu': () => [
    { hour: 9, sd: 0.6, p: [0.95, 0], picks: [[OFFICE, 0.9], [CHAIN, 0.1]] },
    { hour: 10, sd: 1, p: [0, 0.9], picks: [[HOME, 0.85], [CAFE, 0.15]] },
    { hour: 14, sd: 1, p: [0.6, 0.3], picks: [[CAFE, 0.6], [TURKISH, 0.4]] },
  ],
  'günde üç kahve': () => [
    { hour: 8, sd: 0.8, p: [1, 0.9], picks: [[HOME, 0.9], [CHAIN, 0.1]] },
    { hour: 13, sd: 1, p: [0.9, 0.6], picks: [[OFFICE, 0.8], [CAFE, 0.2]] },
    { hour: 20, sd: 1, p: [0.7, 0.7], picks: [[TURKISH, 0.9], [HOME, 0.1]] },
  ],
  '45. gün düzen değişir': (day) =>
    day < 45
      ? [{ hour: 8.5, sd: 0.8, p: [0.95, 0.9], picks: [[HOME, 0.9], [CAFE, 0.1]] }]
      : [{ hour: 9, sd: 0.8, p: [0.95, 0.9], picks: [[CHAIN, 0.85], [HOME, 0.15]] }],
  'düzensiz kâşif': () => [random(0.9)],
};

function rng(seed: number) {
  let a = seed * 0x9e3779b1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drinker(slots: (day: number) => Slot[], seed: number, days = 90): CupEntry[] {
  const rnd = rng(seed);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const out: CupEntry[] = [];
  for (let day = 0; day < days; day++) {
    const weekday = new Date(2026, 5, 1 + day).getDay();
    for (const s of slots(day)) {
      if (rnd() >= s.p[weekday === 0 || weekday === 6 ? 1 : 0]) continue;
      const hour = Math.min(23.5, Math.max(5, s.hour + gauss() * s.sd));
      let x = rnd() * s.picks.reduce((t, [, w]) => t + w, 0);
      const [method, venueKind, placeName] = (s.picks.find(([, w]) => (x -= w) < 0) ?? s.picks[0])[0];
      const createdAt = new Date(2026, 5, 1 + day, Math.floor(hour), Math.floor((hour % 1) * 60)).toISOString();
      out.push({ id: `${day}-${out.length}`, createdAt, utcOffset: utcOffsetAt(createdAt), photoUri: null, method, placeName, venueKind, notes: [], origin: null, score: 60, parts: { base: 60, effort: 0, depth: 0, discovery: 0, selectivity: 0 }, palateTypeId: 'x' });
    }
  }
  return out.sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
}

const same = (e: CupEntry, m: Method, key: string) => e.method === m && (e.placeName ?? e.venueKind) === key;

export function replay(type: string, seedList: number[], r: UsualRules = USUAL_RULES) {
  const n = { cups: 0, last: 0, prefill: 0, shown: 0, right: 0 };
  for (const seed of seedList) {
    const all = drinker(TYPES[type], seed);
    for (let i = r.minCups; i < all.length; i++) {
      const e = all[i];
      const last = all[i - 1];
      const u = clearUsual(all.slice(0, i), new Date(e.createdAt), r.formShare, r);
      const lastHit = same(e, last.method, last.placeName ?? last.venueKind);
      const hit = !!u && same(e, u.method, u.where.kind === 'place' ? u.where.name : u.where.kind);
      n.cups++;
      if (lastHit) n.last++;
      if (u ? hit : lastHit) n.prefill++;
      if (u && u.share >= r.rowShare) {
        n.shown++;
        if (hit) n.right++;
      }
    }
  }
  return { last: n.last / n.cups, prefill: n.prefill / n.cups, shown: n.shown / n.cups, right: n.shown ? n.right / n.shown : 1 };
}

const seeds = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + i);
const REPORT = seeds(1001, 40);
const pct = (x: number) => `${Math.round(x * 100)}%`;

describe('her zamanki: sanal içicilerde geriye oynatma', () => {
  if (process.env.TUNE) {
    it('ayar (yalnız 1-30 tohumları)', () => {
      const out: { rule: string; prefill: number; shown: number; right: number; worst: number }[] = [];
      for (const halfLifeDays of [7, 10, 14, 21]) for (const hourSd of [1, 1.5, 2]) for (const otherDayType of [0.1, 0.3]) for (const formShare of [0.55, 0.7]) for (const rowShare of [0.75]) {
        const s = Object.keys(TYPES).map((t) => replay(t, seeds(1, 30), { ...USUAL_RULES, halfLifeDays, hourSd, otherDayType, formShare, rowShare }));
        const avg = (k: 'prefill' | 'shown' | 'right') => s.reduce((a, x) => a + x[k], 0) / s.length;
        out.push({ rule: [halfLifeDays, hourSd, otherDayType, formShare].join('/'), prefill: avg('prefill'), shown: avg('shown'), right: avg('right'), worst: Math.min(...s.map((x) => x.prefill - x.last)) });
      }
      out.sort((a, b) => b.prefill - a.prefill);
      console.log(out.map((x) => `${x.rule} form ${pct(x.prefill)} satır ${pct(x.shown)} doğru ${pct(x.right)} en kötü fark ${x.worst.toFixed(3)}`).join('\n'));
    }, 600_000);
  }

  it('form için hiçbir türde "son fincan"dan kötü değil; düzenlilerde satır çoğunlukla doğru', () => {
    const rows = Object.keys(TYPES).map((t) => ({ t, ...replay(t, REPORT) }));
    if (process.env.REPLAY) console.log(rows.map((x) => `${x.t}: son fincan ${pct(x.last)}, form ${pct(x.prefill)}, satır çıkar ${pct(x.shown)}, çıkınca doğru ${pct(x.right)}`).join('\n'));
    for (const x of rows) expect(x.prefill, x.t).toBeGreaterThanOrEqual(x.last - 0.01);
    for (const x of rows.filter((y) => y.t !== 'düzensiz kâşif')) expect(x.right, x.t).toBeGreaterThan(0.75);
    expect(rows.find((x) => x.t === 'düzensiz kâşif')!.shown).toBeLessThan(0.1);
  }, 60_000);
});
