/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock fabrikaları require ister */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';

// Erişim kancası: bağımlılıklar sahte; yayın tarihi (SUBSCRIPTION_LAUNCH) testte değiştirilebilir.
const DAY = 86400000;
let mockLaunch: string | null = null;
let mockEntries: { createdAt: string }[] | null = [];
let mockMetrics: { trialStartedAt?: string | null } | null = {};
let mockSubscribed: boolean | null = false;
let mockAvailable = true;
let mockGuard: { start: string | null; lastSeen: number } | null = { start: null, lastSeen: Date.now() };
const mockRemember = jest.fn((_iso: string) => {});

jest.mock('../lib/access', () => {
  const actual = jest.requireActual('../lib/access') as typeof import('../lib/access');
  const mod = {
    ...actual,
    accessState: (o: Parameters<typeof actual.accessState>[0]) => actual.accessState({ ...o, launch: mockLaunch }),
  };
  Object.defineProperty(mod, '__esModule', { value: true });
  Object.defineProperty(mod, 'SUBSCRIPTION_LAUNCH', { get: () => mockLaunch, enumerable: true });
  return mod;
});
jest.mock('../lib/purchases', () => ({
  cachedSubscribed: () => mockSubscribed,
  purchasesAvailable: () => mockAvailable,
  subscribeSubscribed: () => () => {},
}));
jest.mock('../lib/trialGuard', () => ({
  trialGuard: () => mockGuard,
  guardedNow: () => new Date(),
  subscribeTrialGuard: () => () => {},
  rememberTrialStart: (iso: string) => mockRemember(iso),
}));
jest.mock('../lib/useEntries', () => ({ useEntries: () => mockEntries }));
jest.mock('../lib/useMetrics', () => ({ useMetrics: () => [mockMetrics, () => {}] }));

const { useAccess, setAccessPreview } = require('../lib/useAccess') as typeof import('../lib/useAccess');

const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();

describe('useAccess', () => {
  beforeEach(() => {
    mockLaunch = null;
    mockEntries = [];
    mockMetrics = {};
    mockSubscribed = false;
    mockAvailable = true;
    mockGuard = { start: null, lastSeen: Date.now() };
    mockRemember.mockClear();
    setAccessPreview(null);
  });
  afterEach(() => {
    setAccessPreview(null);
  });

  it('önizleme gerçek duruma baskındır ve değişince güncellenir', async () => {
    mockEntries = null;
    const { result } = await renderHook(() => useAccess());
    expect(result.current).toBeNull();
    await act(async () => setAccessPreview('expired'));
    expect(result.current).toEqual({ kind: 'expired' });
    await act(async () => setAccessPreview('trialEnding'));
    expect(result.current).toMatchObject({ kind: 'trial', daysLeft: 2 });
    await act(async () => setAccessPreview('founder'));
    expect(result.current?.kind).toBe('founder');
    await act(async () => setAccessPreview('subscribed'));
    expect(result.current).toEqual({ kind: 'subscribed' });
    await act(async () => setAccessPreview(null));
    expect(result.current).toBeNull();
  });

  it('fincanlar ya da ölçümler yüklenene kadar null döner', async () => {
    mockEntries = null;
    mockMetrics = {};
    const a = await renderHook(() => useAccess());
    expect(a.result.current).toBeNull();
    mockEntries = [];
    mockMetrics = null;
    const b = await renderHook(() => useAccess());
    expect(b.result.current).toBeNull();
  });

  it('yayın tarihi yoksa kind "off"', async () => {
    const { result } = await renderHook(() => useAccess());
    expect(result.current).toEqual({ kind: 'off' });
  });

  describe('abonelik yayında', () => {
    beforeEach(() => {
      mockLaunch = '2020-01-01';
    });

    it('satın alma yoksa "off"', async () => {
      mockAvailable = false;
      const { result } = await renderHook(() => useAccess());
      expect(result.current).toEqual({ kind: 'off' });
    });

    it('abonelik durumu henüz okunmadıysa null', async () => {
      mockSubscribed = null;
      const { result } = await renderHook(() => useAccess());
      expect(result.current).toBeNull();
    });

    it('deneme kaydı henüz okunmadıysa null', async () => {
      mockGuard = null;
      const { result } = await renderHook(() => useAccess());
      expect(result.current).toBeNull();
    });

    it('3 gün önce başlayan deneme: 11 gün kaldı', async () => {
      const start = ago(3);
      mockEntries = [{ createdAt: start }];
      mockMetrics = { trialStartedAt: start };
      const { result } = await renderHook(() => useAccess());
      expect(result.current).toMatchObject({ kind: 'trial', daysLeft: 11 });
    });

    it('kayıtlı an yoksa en eski fincan başlangıç sayılır', async () => {
      mockEntries = [{ createdAt: ago(1) }, { createdAt: ago(5) }];
      const { result } = await renderHook(() => useAccess());
      expect(result.current).toMatchObject({ kind: 'trial', daysLeft: 9 });
    });

    it('15 gün sonra süre dolmuş', async () => {
      const start = ago(15);
      mockEntries = [{ createdAt: start }];
      mockMetrics = { trialStartedAt: start };
      const { result } = await renderHook(() => useAccess());
      expect(result.current).toEqual({ kind: 'expired' });
    });

    it('abone olan süresi dolsa da "subscribed"', async () => {
      const start = ago(30);
      mockEntries = [{ createdAt: start }];
      mockMetrics = { trialStartedAt: start };
      mockSubscribed = true;
      const { result } = await renderHook(() => useAccess());
      expect(result.current).toEqual({ kind: 'subscribed' });
    });

    it('fincan yoksa tam deneme süresi (14 gün)', async () => {
      const { result } = await renderHook(() => useAccess());
      expect(result.current).toMatchObject({ kind: 'trial', daysLeft: 14 });
    });

    it('rememberTrialStart yalnız kayıtlı an varken çağrılır', async () => {
      mockEntries = [{ createdAt: ago(2) }];
      mockMetrics = {};
      await renderHook(() => useAccess());
      expect(mockRemember).not.toHaveBeenCalled();

      const start = ago(2);
      mockMetrics = { trialStartedAt: start };
      await renderHook(() => useAccess());
      expect(mockRemember).toHaveBeenCalledWith(start);
    });

    it('rememberTrialStart deneme kaydı okunmadıysa çağrılmaz', async () => {
      mockGuard = null;
      mockEntries = [{ createdAt: ago(2) }];
      mockMetrics = { trialStartedAt: ago(2) };
      await renderHook(() => useAccess());
      expect(mockRemember).not.toHaveBeenCalled();
    });
  });
});
