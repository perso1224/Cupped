import { beforeEach, describe, expect, it, vi } from 'vitest';

const mem = new Map<string, string>();
let failReads = 0;
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => {
      if (failReads > 0) {
        failReads--;
        throw new Error('busy');
      }
      return mem.get(k) ?? null;
    },
    setItem: async (k: string, v: string) => void mem.set(k, v),
  },
}));

const m = await import('./metrics');
const MK = 'cupped.metrics.v1';
const CK = 'cupped.counters.v1';

beforeEach(() => {
  mem.clear();
  failReads = 0;
});

describe('okuma hatası', () => {
  it('updateMetrics okuyamazsa kayıtlı ölçümleri ezmez (deneme başlangıcı kalır)', async () => {
    mem.set(MK, JSON.stringify({ trialStartedAt: '2026-12-01T10:00:00.000Z', activeDays: ['2026-12-01'] }));
    failReads = 3;
    await expect(m.updateMetrics((x) => void x.activeDays.push('2026-12-13'))).rejects.toThrow();
    expect(JSON.parse(mem.get(MK)!).trialStartedAt).toBe('2026-12-01T10:00:00.000Z');
  });
  it('anlık hata yeniden denenir', async () => {
    mem.set(MK, JSON.stringify({ trialStartedAt: '2026-12-01T10:00:00.000Z' }));
    failReads = 1;
    const r = await m.updateMetrics(() => {});
    expect(r.trialStartedAt).toBe('2026-12-01T10:00:00.000Z');
  });
});

describe('loadMetrics', () => {
  it('kayıt yoksa boş ölçümler', async () => {
    const r = await m.loadMetrics();
    expect(r.activeDays).toEqual([]);
    expect(r.shareTaps).toEqual({ cup: 0, wrapped: 0, palateCard: 0 });
    expect(r.firstShareAt).toBeNull();
    expect(r.widgetPromoDone).toBe(false);
  });
  it('bozuk JSON boş ölçümlere döner', async () => {
    mem.set(MK, '{bozuk');
    expect((await m.loadMetrics()).newSaved).toBe(0);
  });
  it('yanlış türler düzeltilir, yinelenenler atılır, günler sıralanır', async () => {
    mem.set(
      MK,
      JSON.stringify({
        activeDays: ['2026-02-02', '2026-01-01', '2026-02-02', 5],
        newSaved: '7',
        newOpened: 'abc',
        shareTaps: { cup: 2, wrapped: 'x' },
        sharesByApp: { Instagram: '3', Diğer: null },
        sharedCupIds: ['a', 'a', 1],
        firstShareAt: 123,
        reminderEnabled: 'yes',
        widgetPromoDone: 'true',
        lastBackupAt: '2026-03-01T00:00:00.000Z',
      }),
    );
    const r = await m.loadMetrics();
    expect(r.activeDays).toEqual(['2026-01-01', '2026-02-02']);
    expect(r.newSaved).toBe(7);
    expect(r.newOpened).toBe(0);
    expect(r.shareTaps).toEqual({ cup: 2, wrapped: 0, palateCard: 0 });
    expect(r.sharesByApp).toEqual({ Instagram: 3, Diğer: 0 });
    expect(r.sharedCupIds).toEqual(['a']);
    expect(r.firstShareAt).toBeNull();
    expect(r.reminderEnabled).toBeNull();
    expect(r.widgetPromoDone).toBe(false);
    expect(r.lastBackupAt).toBe('2026-03-01T00:00:00.000Z');
  });
});

describe('updateMetrics / writeMetrics / replaceMetrics', () => {
  it('değişiklik kalıcı yazılır ve sonuç döner', async () => {
    const r = await m.updateMetrics((x) => {
      x.newSaved += 2;
    });
    expect(r.newSaved).toBe(2);
    expect(JSON.parse(mem.get(MK)!).newSaved).toBe(2);
    expect((await m.loadMetrics()).newSaved).toBe(2);
  });
  it('eşzamanlı güncellemeler birbirini ezmez', async () => {
    await Promise.all([1, 2, 3, 4, 5].map(() => m.updateMetrics((x) => void x.newOpened++)));
    expect((await m.loadMetrics()).newOpened).toBe(5);
  });
  it('replaceMetrics girdiyi normalleştirip yazar', async () => {
    const r = await m.replaceMetrics({ newSaved: '4', clubViews: 'x' });
    expect(r.newSaved).toBe(4);
    expect(r.clubViews).toBe(0);
    expect(JSON.parse(mem.get(MK)!).newSaved).toBe(4);
  });
  it('writeMetrics ham olarak yazar', async () => {
    const base = await m.loadMetrics();
    await m.writeMetrics({ ...base, newSaved: 9 });
    expect((await m.loadMetrics()).newSaved).toBe(9);
  });
});

describe('recordActiveDay / recordShare', () => {
  it('aynı gün bir kez kaydedilir', async () => {
    await m.recordActiveDay();
    const r = await m.recordActiveDay();
    expect(r.activeDays).toHaveLength(1);
    expect(r.activeDays[0]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it('tap yalnız dokunmayı sayar; completed uygulama, fincan ve ilk tarih kaydeder', async () => {
    await m.recordShare('cup', 'tap');
    let r = await m.loadMetrics();
    expect(r.shareTaps.cup).toBe(1);
    expect(r.sharesCompleted.cup).toBe(0);
    r = await m.recordShare('cup', 'completed', 'com.instagram.share', 'c1');
    await m.recordShare('cup', 'completed', 'com.apple.UIKit.activity.Message', 'c1');
    r = await m.recordShare('wrapped', 'completed');
    expect(r.sharesCompleted).toEqual({ cup: 2, wrapped: 1, palateCard: 0 });
    expect(r.sharesByApp).toEqual({ Instagram: 1, Mesajlar: 1, Bilinmiyor: 1 });
    expect(r.sharedCupIds).toEqual(['c1']);
    expect(typeof r.firstShareAt).toBe('string');
  });
  it('firstShareAt ilk paylaşımda sabitlenir', async () => {
    const a = await m.recordShare('cup', 'completed');
    const first = a.firstShareAt;
    await new Promise((r) => setTimeout(r, 5));
    const b = await m.recordShare('cup', 'completed');
    expect(b.firstShareAt).toBe(first);
  });
});

describe('sayaçlar', () => {
  it('kayıt yoksa sıfır', async () => {
    expect(await m.loadCounters()).toEqual({ cardsGenerated: 0, shares: 0 });
  });
  it('bozuk kayıt sıfıra döner, sayısal olmayanlar 0 olur', async () => {
    mem.set(CK, '{bozuk');
    expect(await m.loadCounters()).toEqual({ cardsGenerated: 0, shares: 0 });
    mem.set(CK, JSON.stringify({ cardsGenerated: '5', shares: 'x' }));
    expect(await m.loadCounters()).toEqual({ cardsGenerated: 5, shares: 0 });
  });
  it('bumpCounter yalnız adı geçeni artırır, eşzamanlı çağrılar kaybolmaz', async () => {
    await Promise.all([m.bumpCounter('shares'), m.bumpCounter('shares'), m.bumpCounter('cardsGenerated')]);
    expect(await m.loadCounters()).toEqual({ cardsGenerated: 1, shares: 2 });
  });
  it('setCounters değerleri normalleştirerek yazar', async () => {
    await m.setCounters({ cardsGenerated: 3, shares: NaN });
    expect(JSON.parse(mem.get(CK)!)).toEqual({ cardsGenerated: 3, shares: 0 });
  });
});
