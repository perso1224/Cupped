import { describe, expect, it } from 'vitest';
import { normalizeMetrics } from './metrics';
import { newStamps, sameStamps } from './passportStamps';

describe('pasaport damgaları', () => {
  it('yalnız son bakıştan sonra kazanılan damga yenidir', () => {
    expect(newStamps(['m:filter', 'm:milk'], ['m:filter'], 9)).toEqual(['m:milk']);
    expect(newStamps(['m:filter'], ['m:filter', 'm:milk'], 9)).toEqual([]);
  });
  it('ilk açılış: tek fincanda basar, dolu geçmişte hiçbiri basmaz', () => {
    expect(newStamps(['m:filter', 't:a'], null, 1)).toEqual(['m:filter', 't:a']);
    expect(newStamps(['m:filter', 't:a'], null, 40)).toEqual([]);
  });
  it('kayıt bozuksa hiç açılmamış sayılır', () => {
    expect(normalizeMetrics({ passportSeen: 'x' }).passportSeen).toBeNull();
    expect(normalizeMetrics({ passportSeen: ['a', 'a', 3] }).passportSeen).toEqual(['a']);
    expect(sameStamps([], null)).toBe(false);
    expect(sameStamps(['a', 'b'], ['b', 'a'])).toBe(true);
  });
});
