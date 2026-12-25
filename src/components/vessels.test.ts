import { describe, expect, it } from 'vitest';
import { METHODS } from '../lib/types';
import { bodyPath, levelY, slice, VESSELS, vesselOf } from './vessels';

describe('kaplar', () => {
  it('her yöntemin kendi kabı var; tanınmayan yöntem ortak kupaya düşer', () => {
    for (const m of METHODS) expect(vesselOf(m)).toBe(m);
    expect(new Set(METHODS.map(bodyPath)).size).toBe(METHODS.length);
    for (const m of ['aeropress', 'toString', '', null, undefined]) expect(vesselOf(m)).toBeNull();
  });

  it('puan arttıkça çizgi yükselir ve hep kabın içinde kalır', () => {
    for (const m of METHODS) {
      const v = VESSELS[m];
      let last = Infinity;
      for (let s = 0; s <= 100; s += 5) {
        const y = levelY(v, s / 100);
        expect(y).toBeLessThan(last);
        expect(y).toBeGreaterThan(v.top + 1.5);
        expect(y + v.band).toBeLessThan(v.bottom);
        expect(v.hw(y)).toBeGreaterThan(5);
        expect(slice(v, y, v.bottom)).not.toMatch(/NaN|Infinity/);
        last = y;
      }
      expect(levelY(v, 2)).toBe(levelY(v, 1));
    }
  });
});
