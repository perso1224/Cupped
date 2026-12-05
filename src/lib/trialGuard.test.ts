import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Deneme koruması: Anahtar Zinciri bellek içi sahteyle, saat sahte saatle denenir.

const keychain = new Map<string, string>();
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK: 0,
  getItemAsync: async (k: string) => keychain.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void keychain.set(k, v),
}));

const DAY = 86400000;
const T0 = Date.parse('2026-12-05T12:00:00.000Z');
let G: typeof import('./trialGuard');

beforeEach(async () => {
  keychain.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
  vi.resetModules();
  G = await import('./trialGuard');
});
afterEach(() => vi.useRealTimers());

const flush = () => new Promise<void>((r) => setImmediate(r));

describe('deneme koruması', () => {
  it('okunmadan önce null', () => {
    expect(G.trialGuard()).toBeNull();
  });

  it('başlangıç Anahtar Zinciri\'nde kalır (uygulama silinse de)', async () => {
    await G.loadTrialGuard();
    G.rememberTrialStart('2026-12-01T00:00:00.000Z');
    await flush();
    vi.resetModules();
    const again = await import('./trialGuard');
    await again.loadTrialGuard();
    expect(again.trialGuard()?.start).toBe('2026-12-01T00:00:00.000Z');
  });

  it('yalnız daha erken başlangıç yazılır', async () => {
    await G.loadTrialGuard();
    G.rememberTrialStart('2026-12-01T00:00:00.000Z');
    G.rememberTrialStart('2026-12-03T00:00:00.000Z');
    expect(G.trialGuard()?.start).toBe('2026-12-01T00:00:00.000Z');
    G.rememberTrialStart('2026-11-20T00:00:00.000Z');
    expect(G.trialGuard()?.start).toBe('2026-11-20T00:00:00.000Z');
  });

  it('saat (2 güne kadar) geri alınırsa son görülen zaman kullanılır', async () => {
    await G.loadTrialGuard();
    vi.setSystemTime(T0 - 1.5 * DAY);
    await G.loadTrialGuard();
    expect(G.guardedNow(G.trialGuard()!).getTime()).toBe(T0);
  });

  it('bilinen sınır: 2 günden fazla geri alınan saat, ileri alınıp düzeltilmiş saatten ayırt edilemez (affedilir)', async () => {
    await G.loadTrialGuard();
    vi.setSystemTime(T0 - 10 * DAY);
    await G.loadTrialGuard();
    expect(G.guardedNow(G.trialGuard()!).getTime()).toBe(T0 - 10 * DAY);
  });

  it('saat ileri alınıp düzeltilirse (2 günden fazla) o kayda güvenilmez, deneme kalıcı bitmez', async () => {
    keychain.set('cupped.lastSeen', String(T0 + 30 * DAY));
    await G.loadTrialGuard();
    expect(G.guardedNow(G.trialGuard()!).getTime()).toBe(T0);
  });

  it('küçük ileri farklar (saat dilimi) korunur', async () => {
    keychain.set('cupped.lastSeen', String(T0 + DAY));
    await G.loadTrialGuard();
    expect(G.guardedNow(G.trialGuard()!).getTime()).toBe(T0 + DAY);
  });

  it('bozuk kayıt yok sayılır', async () => {
    keychain.set('cupped.lastSeen', 'bozuk');
    await G.loadTrialGuard();
    expect(G.trialGuard()?.lastSeen).toBe(T0);
  });

  it('okununca dinleyiciler haber alır', async () => {
    const fn = vi.fn();
    G.subscribeTrialGuard(fn);
    await G.loadTrialGuard();
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
