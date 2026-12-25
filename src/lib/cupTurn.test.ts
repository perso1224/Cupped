import { describe, expect, it } from 'vitest';
import { en } from '../i18n/en';
import { tr } from '../i18n/tr';
import { addShown, parseShown, pickTurnFact, turnFacts, type TurnFact } from './cupTurn';
import { GROUNDS_R, groundsFor } from './grounds';
import type { CupEntry } from './types';

let n = 0;
const at = (y: number, m: number, d: number, h = 9, min = 0) => new Date(y, m - 1, d, h, min);
const cup = (when: Date, p: Partial<CupEntry> = {}) =>
  ({ id: `c${++n}`, createdAt: when.toISOString(), method: 'filter', placeName: null, venueKind: 'home', score: 60, ...p }) as CupEntry;
const petra = (when: Date, p: Partial<CupEntry> = {}) => cup(when, { placeName: 'Petra', venueKind: 'independent', ...p });
const kinds = (f: TurnFact[]) => f.map((x) => x.kind);
const NOW = at(2026, 12, 25, 12);

describe('fincanı kapat: günlükten cümleler', () => {
  it('1-3 fincanda yalnız dürüst cümle; listede olmayan yeni fincan da sayılır', () => {
    const l = [cup(at(2026, 12, 1)), cup(at(2026, 12, 2)), cup(at(2026, 12, 3))];
    expect(turnFacts(l[0], [], NOW)).toEqual([{ kind: 'few', total: 1 }]);
    expect(turnFacts(l[2], l.slice(0, 2), NOW)).toEqual([{ kind: 'few', total: 3 }]);
  });

  it('geçen yıl aynı gün en önde; bugün değilse "bugün" denmez; en yüksek puanlısı anlatılır', () => {
    const a = petra(at(2025, 12, 25, 8), { score: 50 });
    const b = petra(at(2025, 12, 25, 15), { score: 70, method: 'turkish' });
    const c = cup(at(2026, 12, 25));
    const l = [a, b, cup(at(2026, 12, 1)), c];
    expect(turnFacts(c, l, NOW)[0]).toMatchObject({ kind: 'yearAgo', years: 1, today: true, place: 'Petra', method: 'turkish' });
    expect(turnFacts(c, l, at(2026, 12, 30))[0]).toMatchObject({ kind: 'yearAgo', today: false });
    expect(kinds(turnFacts(b, l, NOW))).not.toContain('yearAgo');
  });

  it('en uzun ara: 7+ gün ve tek başına en uzun; süren ara daha uzunsa söylenmez', () => {
    const l = [cup(at(2026, 11, 1)), cup(at(2026, 11, 2)), cup(at(2026, 11, 20)), cup(at(2026, 11, 28))];
    expect(turnFacts(l[2], l, at(2026, 11, 29))).toContainEqual({ kind: 'gap', days: 18 });
    expect(kinds(turnFacts(l[3], l, at(2026, 11, 29)))).not.toContain('gap');
    expect(kinds(turnFacts(l[2], l, NOW))).not.toContain('gap'); // 28 Kasım'dan beri 27 gün
    const tie = [...l, cup(at(2026, 12, 16))];
    expect(kinds(turnFacts(l[2], tie, at(2026, 12, 17)))).not.toContain('gap');
  });

  it('mekan: kaçıncı fincan, ilki ne zaman, uzun aradan sonra dönüş', () => {
    const l = [petra(at(2026, 3, 3)), petra(at(2026, 3, 9)), petra(at(2026, 3, 11)), petra(at(2026, 3, 12)), petra(at(2026, 6, 20))];
    const f = turnFacts(l[4], l, NOW);
    expect(f).toContainEqual({ kind: 'visit', place: 'Petra', n: 5, after: 0, first: at(2026, 3, 3) });
    expect(f).toContainEqual({ kind: 'back', place: 'Petra', days: 100, n: 5 });
    expect(turnFacts(l[0], l, NOW)).toContainEqual({ kind: 'visit', place: 'Petra', n: 1, after: 4, first: at(2026, 3, 3) });
    expect(kinds(turnFacts(cup(at(2026, 7, 1)), l, NOW))).not.toContain('visit'); // evde mekan cümlesi yok
  });

  it('yöntemle ilk; yuvarlak sayı; ilk fincan', () => {
    const l = Array.from({ length: 11 }, (_, i) => cup(at(2026, 5, i + 1), { method: i === 9 ? 'turkish' : 'filter' }));
    const f = turnFacts(l[9], l, NOW);
    expect(f).toContainEqual({ kind: 'firstMethod', method: 'turkish', after: 0, nth: 2 });
    expect(f).toContainEqual({ kind: 'round', n: 10, first: at(2026, 5, 1) });
    expect(kinds(f)).not.toContain('ordinal');
    expect(turnFacts(l[0], l, NOW)[0]).toEqual({ kind: 'start', after: 10 });
  });

  it('en erken ve en geç: 10+ fincan, tek başına; gece yarısından sonrası geç sayılır', () => {
    const l = Array.from({ length: 10 }, (_, i) => cup(at(2026, 5, i + 1, i === 3 ? 6 : i === 5 ? 1 : 10, 12)));
    expect(turnFacts(l[3], l, NOW)).toContainEqual({ kind: 'earliest', minutes: 372 });
    expect(turnFacts(l[5], l, NOW)).toContainEqual({ kind: 'latest', minutes: 72 });
    expect(kinds(turnFacts(l[4], l, NOW)).filter((k) => k === 'earliest' || k === 'latest')).toEqual([]);
  });

  it('haftanın günü: 5 cumartesinin 3ü burada', () => {
    const sat = [5, 12, 19].map((d) => petra(at(2026, 9, d)));
    const l = [...sat, cup(at(2026, 9, 26)), cup(at(2026, 10, 3))];
    expect(turnFacts(sat[2], l, NOW)).toContainEqual({ kind: 'weekday', day: 6, k: 3, n: 5, place: 'Petra' });
  });

  it('rastgele günlüklerde: 4+ fincanda en az iki tür, tekrar kapatınca art arda aynı tür gelmez', () => {
    let s = 7;
    const r = (m: number) => (s = (s * 48271) % 2147483647) % m;
    for (let k = 0; k < 150; k++) {
      const l = Array.from({ length: 4 + r(25) }, () =>
        cup(new Date(2025, r(24), 1 + r(28), r(24), r(60)), { method: (['filter', 'turkish', 'milk'] as const)[r(3)], ...(r(2) ? { placeName: `M${r(3)}`, venueKind: 'independent' as const } : {}) }),
      );
      let shown: string[] = [];
      for (let i = 0; i < 12; i++) {
        const e = l[r(3)];
        const facts = turnFacts(e, l, new Date(2027, 0, 1));
        expect(new Set(kinds(facts)).size).toBe(facts.length);
        expect(facts.length).toBeGreaterThan(1);
        const f = pickTurnFact(e.id, facts, shown);
        if (shown.length) expect(shown[shown.length - 1].endsWith(`|${f.kind}`)).toBe(false);
        shown = addShown(shown, e.id, f);
      }
    }
  });

  it('seçim ilginçten sıradana gider, hepsi bitince en eskisine döner; bozuk kayıt boş sayılır', () => {
    const l = [petra(at(2026, 3, 3)), petra(at(2026, 3, 4)), petra(at(2026, 3, 5)), petra(at(2026, 6, 20))];
    const facts = turnFacts(l[3], l, NOW);
    let shown: string[] = [];
    const seen = facts.map(() => {
      const f = pickTurnFact('x', facts, shown);
      shown = addShown(shown, 'x', f);
      return f.kind;
    });
    expect(seen).toEqual(kinds(facts));
    expect(pickTurnFact('x', facts, shown).kind).toBe(facts[0].kind);
    expect(parseShown('{')).toEqual([]);
    expect(parseShown('[1,"a|gap"]')).toEqual(['a|gap']);
  });

  it('metinler: iki dilde dolu, fal sözü yok', () => {
    const d = at(2025, 3, 12);
    const all: TurnFact[] = [
      { kind: 'few', total: 1 }, { kind: 'yearAgo', years: 1, today: true, method: 'turkish', place: 'Petra', venue: 'independent', date: d },
      { kind: 'yearAgo', years: 2, today: false, method: 'filter', place: null, venue: 'chain', date: d },
      { kind: 'start', after: 1 }, { kind: 'gap', days: 12 }, { kind: 'round', n: 50, first: d }, { kind: 'back', place: 'Petra', days: 94, n: 3 },
      { kind: 'firstMethod', method: 'milk', after: 0, nth: 3 }, { kind: 'earliest', minutes: 372 }, { kind: 'latest', minutes: 72 },
      { kind: 'weekday', day: 6, k: 3, n: 5, place: 'Petra' }, { kind: 'visit', place: 'Petra', n: 22, after: 0, first: d },
      { kind: 'visit', place: 'Petra', n: 1, after: 2, first: d }, { kind: 'method', method: 'milk', n: 11, first: d }, { kind: 'ordinal', n: 3, first: d },
    ];
    for (const s of [tr, en]) {
      const is = { method: (m: CupEntry['method']) => s.nudge.methodNames[m], date: () => 'TARİH', time: () => 'SAAT' };
      const { fact, ...rest } = s.cupTurn;
      const texts = [...Object.values(rest), ...all.flatMap((f) => Object.values(fact(f, is)))];
      for (const t of texts) {
        expect(t.trim()).not.toBe('');
        expect(t).not.toMatch(/undefined|^,|\bfal|fortune|kısmet|gelecek|future/i);
      }
    }
  });
});

describe('telve deseni', () => {
  it('aynı fincan aynı desen, farklı fincan farklı; fincanın dışına taşmaz', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const id = `mfk2x${i}`;
      const g = groundsFor(id);
      expect(groundsFor(id)).toEqual(g);
      seen.add(g.film);
      for (const path of [g.film, g.mid, g.channels, g.sludge, g.runs]) {
        const nums = path.match(/-?\d+(\.\d+)?/g)!.map(Number);
        for (let k = 0; k < nums.length; k += 2) expect(Math.hypot(nums[k] - 100, nums[k + 1] - 100)).toBeLessThanOrEqual(GROUNDS_R);
      }
    }
    expect(seen.size).toBe(300);
  });
});
