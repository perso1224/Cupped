import { describe, expect, it } from 'vitest';
import { SCORING } from '../config/scoring.config';
import { scoreCup } from './scoring';
import { scoreLayers } from './scoreLayers';
import type { CupInput, ScoreParts } from './types';

const P = (base: number, effort: number, discovery: number, depth: number, selectivity = 0): ScoreParts => ({ base, effort, discovery, depth, selectivity });

/** Her durumda doğru olması gerekenler: satırlar puanı verir, dolgu puanda biter, katmanlar bitişiktir. */
function check(score: number, parts: ScoreParts) {
  const r = scoreLayers(score, parts);
  if (r.rows.length) expect(r.rows.reduce((s, x) => s + x.value, 0)).toBe(score);
  for (const k of ['base', 'effort', 'discovery', 'depth', 'selectivity'] as const) {
    const row = r.rows.find((x) => x.key === k);
    if (row) expect(row.value).toBe(parts[k]);
    else expect(r.rows.length === 0 || (k === 'selectivity' && !parts[k])).toBe(true);
  }
  let y = 0;
  for (const l of r.layers) {
    expect(l.from).toBe(y);
    expect(l.to).toBeGreaterThan(l.from);
    y = l.to;
  }
  expect(y).toBe(score);
  return r;
}

describe('scoreLayers', () => {
  it('örnek: 40 + 15 + 15 + 10 = 80, katman boyu puanla aynı ölçü', () => {
    const r = check(80, P(40, 15, 15, 10));
    expect(r.layers.map((l) => l.to - l.from)).toEqual([40, 15, 15, 10]);
    expect(r.lost).toBeNull();
  });
  it('sıfır parça satırda kalır, katman çizilmez', () => {
    const r = check(50, P(40, 10, 0, 0));
    expect(r.rows).toHaveLength(4);
    expect(r.layers.map((l) => l.key)).toEqual(['base', 'effort']);
  });
  it('eski kayıttaki eksi rutin puanı en üstten eksilir', () => {
    const r = check(45, P(40, 10, 0, 0, -5));
    expect(r.rows.at(-1)).toEqual({ key: 'selectivity', value: -5 });
    expect(r.lost).toEqual({ from: 45, to: 50 });
  });
  it('sınırda kesilen puan: fark "cap" satırı', () => {
    expect(check(100, P(50, 25, 25, 10)).rows.at(-1)).toEqual({ key: 'cap', value: -10 });
    expect(check(0, P(0, 0, 0, 0, -5)).rows.at(-1)).toEqual({ key: 'cap', value: 5 });
  });
  it('eski hesapla tutmayan kayıt: fark "old" satırı', () => {
    expect(check(77, P(50, 5, 5, 5, 5)).rows.at(-1)).toEqual({ key: 'old', value: 7 });
    expect(check(60, P(40, 15, 15, 0)).rows.at(-1)).toEqual({ key: 'old', value: -10 });
  });
  it('dökümü olmayan kayıt: satır yok, toplam görünür', () => {
    expect(check(72, P(0, 0, 0, 0)).rows).toEqual([]);
    expect(check(0, P(0, 0, 0, 0)).layers).toEqual([]);
  });
  it('gerçek puanlama ve rastgele kayıtlar', () => {
    for (const venueKind of ['home', 'independent', 'chain', 'office'] as const) {
      for (const notes of [[], ['fruity', 'nutty']] as CupInput['notes'][]) {
        for (const origin of [null, 'Kenya']) {
          const s = scoreCup({ method: 'espresso', placeName: venueKind === 'chain' ? 'Starbucks' : 'Moda', venueKind, notes, origin } as CupInput, []);
          expect(check(s.total, s.parts).rows.some((r) => r.key === 'old')).toBe(false);
        }
      }
    }
    let seed = 7;
    const rnd = (a: number, b: number) => a + ((seed = (seed * 48271) % 2147483647) % (b - a + 1));
    for (let i = 0; i < 5000; i++) {
      const p = P(rnd(0, 60), rnd(-5, 30), rnd(0, 30), rnd(-3, 15), rnd(-10, 5));
      const sum = p.base + p.effort + p.discovery + p.depth + p.selectivity;
      check(i % 3 ? Math.max(SCORING.min, Math.min(SCORING.max, sum)) : rnd(0, 100), p);
    }
  });
});
