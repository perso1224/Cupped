import { describe, expect, it } from 'vitest';
import { yearLocative } from '../i18n/tr';
import { MAX_ARCS, mergeColors, ringLayout } from './colorRings';

const many = (n: number) => Array.from({ length: n }, (_, i) => `#${(0x201008 + i).toString(16).padStart(6, '0')}`);

describe('ringLayout', () => {
  it.each([1, 2, 4, 5, 6, 12, 40, 100, 365, 500])('%i fincan: her fincan bir kez, sırayla, daire içinde', (n) => {
    const { dot, arcs, empty } = ringLayout(many(n));
    expect([dot!.color, ...arcs.map((a) => a.color)]).toEqual(many(n));
    for (const a of [...arcs, ...empty]) expect(a.r + a.width / 2).toBeLessThanOrEqual(1);
    for (const a of arcs) expect(a.to).toBeGreaterThan(a.from);
  });
  it('az fincanda logo gibi üç halka; dolmayanlar boş', () => {
    expect(ringLayout([]).dot).toBeNull();
    expect(ringLayout([]).empty).toHaveLength(3);
    expect(ringLayout(many(1)).empty).toHaveLength(3);
    expect(ringLayout(many(4)).empty).toHaveLength(0);
  });
  it('çok fincanda ardışık renkler birleşir', () => {
    expect(ringLayout(many(1300)).arcs).toHaveLength(MAX_ARCS - 1);
    expect(mergeColors(['#101010', '#101010', '#f0f0f0', '#f0f0f0'], 2)).toEqual(['#101010', '#f0f0f0']);
  });
});

it('yıl eki okunuşa uyar', () => {
  expect([2024, 2025, 2026, 2027, 2029, 2030, 2040].map((y) => y + yearLocative(y))).toEqual(["2024'te", "2025'te", "2026'da", "2027'de", "2029'da", "2030'da", "2040'ta"]);
});
