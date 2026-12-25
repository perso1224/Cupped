import { describe, expect, it } from 'vitest';
import { levelY, VESSELS } from '../components/vessels';
import { bezier, countSteps, FALL_EASE, MUG, POUR_EASE, reelSteps, RING_EASE, sampled, SEAL, surfaceY } from './sealClock';

const increasing = (xs: number[]) => xs.every((x, i) => i === 0 || x > xs[i - 1]);

describe('dök, halkalan, mühürle çizelgesi', () => {
  it('1,22 saniyede biter; her parça sona sığar', () => {
    expect(SEAL.end).toBe(1220);
    expect(Math.max(...SEAL.rings) + SEAL.ringMs).toBe(1160);
    expect(SEAL.stamp[1]).toBe(1040);
  });

  it('eğriler 0 ile 1 arasında artar', () => {
    for (const e of [POUR_EASE, RING_EASE, FALL_EASE]) {
      const ys = sampled(0, 1, e).outputRange;
      expect(ys[0]).toBe(0);
      expect(ys.at(-1)).toBe(1);
      expect(increasing(ys)).toBe(true);
    }
    expect(bezier(0.45, 0, 0.55, 1)(0.5)).toBeCloseTo(0.5, 4);
  });

  it('sayı ilk ve son değeri kesin gösterir, en fazla 21 yazı çizer', () => {
    for (const [a, b] of [[0, 80], [0, 1], [3, 4], [10, 2], [0, 365]]) {
      const s = countSteps(a, b);
      expect(s[0]).toBe(a);
      expect(s.at(-1)).toBe(b);
      expect(s.length).toBeLessThanOrEqual(21);
    }
    expect(countSteps(5, 5)).toEqual([5]);
  });

  it('sayı şeridi hep ileri gider ve son sayıda durur', () => {
    for (const n of [2, 5, 21]) {
      const r = reelSteps(n, 70);
      expect(increasing(r.inputRange)).toBe(true);
      expect(r.outputRange.at(-1)).toBe(-(n - 1) * 70);
      expect(r.inputRange).toHaveLength(r.outputRange.length);
    }
  });

  it('kupanın ölçüsü göstergedeki çizimle aynı', () => {
    expect(surfaceY(MUG, 0)).toBe(72);
    expect(surfaceY(MUG, 1)).toBe(34);
    expect(MUG.cx - MUG.hw(32)).toBe(22);
    expect(MUG.cx - MUG.hw(74)).toBe(27);
    expect(MUG.hw(82)).toBeCloseTo(14);
  });

  it('her kapta akışın doldurduğu yükseklik göstergenin puan çizgisi', () => {
    for (const v of Object.values(VESSELS)) for (const f of [0, 0.4, 1]) expect(surfaceY(v, f)).toBeCloseTo(levelY(v, f));
  });
});
