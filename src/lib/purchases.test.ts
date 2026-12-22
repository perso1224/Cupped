import { beforeEach, describe, expect, it, vi } from 'vitest';

// Satın alma köprüsü: RevenueCat SDK'sı sahteyle değiştirilir (telefon ve mağaza olmadan).

const kv = new Map<string, string>();
const info = (active: boolean) => ({ entitlements: { active: active ? { premium: {} } : {} } });
const product = (price: string, perMonth: string | null) => ({ product: { priceString: price, pricePerMonthString: perMonth } });
const err = (code: string, extra: object = {}) => Object.assign(new Error('x'), { code, ...extra });

const fake = {
  configure: vi.fn(),
  addCustomerInfoUpdateListener: vi.fn(),
  getCustomerInfo: vi.fn(),
  getOfferings: vi.fn(),
  purchasePackage: vi.fn(),
  restorePurchases: vi.fn(),
  logIn: vi.fn(),
  logOut: vi.fn(),
  isAnonymous: vi.fn(),
};

vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
const paywall = { on: true };
vi.mock('./access', () => ({
  get PAYWALL_ENABLED() {
    return paywall.on;
  },
}));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => kv.get(k) ?? null,
    setItem: async (k: string, v: string) => void kv.set(k, v),
  },
}));

// purchases.ts SDK'yı require ile yükler (eski derlemede yoksa sessizce kapanmak için); Node önbelleğine sahte konur
type NodeRequire = { resolve: (id: string) => string; cache: Record<string, unknown> };
const nodeModule = 'node:module';
const { createRequire } = (await import(/* @vite-ignore */ nodeModule)) as { createRequire: (from: string) => NodeRequire };
const req = createRequire(import.meta.url);
const sdkPath = req.resolve('react-native-purchases');
req.cache[sdkPath] = { id: sdkPath, filename: sdkPath, loaded: true, exports: { default: fake } };

let P: typeof import('./purchases');

beforeEach(async () => {
  kv.clear();
  paywall.on = true;
  for (const f of Object.values(fake)) f.mockReset();
  fake.getOfferings.mockResolvedValue({ current: { annual: product('₺999,99', '₺83,33'), monthly: product('₺129,99', null) } });
  fake.getCustomerInfo.mockResolvedValue(info(false));
  vi.resetModules();
  P = await import('./purchases');
});

describe('abonelik durumu', () => {
  it('SDK bir kez kurulur', async () => {
    expect(P.purchasesAvailable()).toBe(true);
    await P.refreshSubscription();
    expect(fake.configure).toHaveBeenCalledTimes(1);
  });

  it('abonelik kapalıyken (ücretsiz yayın) RevenueCat hiç başlamaz, hesap kimliği gitmez', async () => {
    paywall.on = false;
    expect(P.purchasesAvailable()).toBe(false);
    await P.linkPurchasesUser('u1');
    expect(await P.refreshSubscription()).toBe(false);
    expect(fake.configure).not.toHaveBeenCalled();
    expect(fake.logIn).not.toHaveBeenCalled();
  });

  it('etkin yetki varsa abone; durum telefonda saklanır', async () => {
    fake.getCustomerInfo.mockResolvedValue(info(true));
    expect(await P.refreshSubscription()).toBe(true);
    expect(kv.get('cupped.subscribed.v1')).toBe('1');
  });

  it('internet yoksa telefondaki son durum geçerli (abone engellenmez)', async () => {
    kv.set('cupped.subscribed.v1', '1');
    fake.getCustomerInfo.mockRejectedValue(err('10'));
    expect(await P.refreshSubscription()).toBe(true);
  });

  it('internet yok ve hiç bilinmiyorsa abone değil', async () => {
    fake.getCustomerInfo.mockRejectedValue(err('10'));
    expect(await P.refreshSubscription()).toBe(false);
  });

  it('mağazadan gelen yenileme dinleyicisi durumu değiştirir', async () => {
    const seen: (boolean | null)[] = [];
    P.subscribeSubscribed((v) => seen.push(v));
    await P.refreshSubscription();
    const listener = fake.addCustomerInfoUpdateListener.mock.calls[0][0] as (i: unknown) => void;
    listener(info(true));
    expect(P.cachedSubscribed()).toBe(true);
    expect(seen).toEqual([false, true]);
  });
});

describe('planlar', () => {
  it('yerel fiyatlar yıllık önce gelir', async () => {
    expect(await P.loadPlans()).toEqual([
      { id: 'annual', price: '₺999,99', perMonth: '₺83,33' },
      { id: 'monthly', price: '₺129,99', perMonth: null },
    ]);
  });
  it('mağazaya ulaşılamazsa null', async () => {
    fake.getOfferings.mockRejectedValue(err('10'));
    expect(await P.loadPlans()).toBeNull();
  });
  it('mağazada teklif yoksa null', async () => {
    fake.getOfferings.mockResolvedValue({ current: null });
    expect(await P.loadPlans()).toBeNull();
  });
});

describe('satın alma', () => {
  it('başarılı alım abone yapar', async () => {
    fake.purchasePackage.mockResolvedValue({ customerInfo: info(true) });
    expect(await P.buy('annual')).toBe('ok');
    expect(P.cachedSubscribed()).toBe(true);
  });

  it('vazgeçme, bekleyen ödeme ve bağlantı hataları ayrı bildirilir', async () => {
    fake.purchasePackage.mockRejectedValueOnce(err('1', { userCancelled: true }));
    expect(await P.buy('monthly')).toBe('cancelled');
    fake.purchasePackage.mockRejectedValueOnce(err('20'));
    expect(await P.buy('monthly')).toBe('pending');
    fake.purchasePackage.mockRejectedValueOnce(err('10'));
    expect(await P.buy('monthly')).toBe('network');
    fake.purchasePackage.mockRejectedValueOnce(err('35'));
    expect(await P.buy('monthly')).toBe('network');
    fake.purchasePackage.mockRejectedValueOnce(err('99'));
    expect(await P.buy('monthly')).toBe('error');
    expect(P.cachedSubscribed()).not.toBe(true);
  });

  it('zaten alınmışsa geri yükleyip açar', async () => {
    fake.purchasePackage.mockRejectedValue(err('6'));
    fake.restorePurchases.mockResolvedValue(info(true));
    expect(await P.buy('annual')).toBe('ok');
    expect(P.cachedSubscribed()).toBe(true);
  });

  it('ödeme alındı ama yetki gecikirse bir kez daha bakar', async () => {
    vi.useFakeTimers();
    try {
      fake.purchasePackage.mockResolvedValue({ customerInfo: info(false) });
      fake.getCustomerInfo.mockResolvedValue(info(true));
      const r = P.buy('annual');
      await vi.advanceTimersByTimeAsync(3000);
      expect(await r).toBe('ok');

      fake.getCustomerInfo.mockResolvedValue(info(false));
      const r2 = P.buy('annual');
      await vi.advanceTimersByTimeAsync(3000);
      expect(await r2).toBe('notActive');
    } finally {
      vi.useRealTimers();
    }
  });

  it('mağazada olmayan plan alınamaz', async () => {
    fake.getOfferings.mockResolvedValue({ current: { annual: product('₺1', null) } });
    expect(await P.buy('monthly')).toBe('unavailable');
    expect(fake.purchasePackage).not.toHaveBeenCalled();
  });
});

describe('geri yükleme ve hesap', () => {
  it('bulunursa abone, yoksa değil', async () => {
    fake.restorePurchases.mockResolvedValueOnce(info(true));
    expect(await P.restorePurchases()).toBe('found');
    expect(P.cachedSubscribed()).toBe(true);
    fake.restorePurchases.mockResolvedValueOnce(info(false));
    expect(await P.restorePurchases()).toBe('none');
    expect(P.cachedSubscribed()).toBe(false);
  });

  it('bağlantı hatasında abonelik durumu değişmez', async () => {
    fake.getCustomerInfo.mockResolvedValue(info(true));
    await P.refreshSubscription();
    fake.restorePurchases.mockRejectedValue(err('35'));
    expect(await P.restorePurchases()).toBe('network');
    expect(P.cachedSubscribed()).toBe(true);
  });

  it('girişte hesaba bağlanır, çıkışta anonime döner', async () => {
    fake.logIn.mockResolvedValue({ customerInfo: info(true) });
    await P.linkPurchasesUser('u1');
    expect(fake.logIn).toHaveBeenCalledWith('u1');
    expect(P.cachedSubscribed()).toBe(true);
    fake.isAnonymous.mockResolvedValue(false);
    await P.linkPurchasesUser(null);
    expect(fake.logOut).toHaveBeenCalledTimes(1);
    fake.isAnonymous.mockResolvedValue(true);
    await P.linkPurchasesUser(null);
    expect(fake.logOut).toHaveBeenCalledTimes(1);
  });

  it('açılıştaki anonim sorgu girişten sonra dönerse aboneyi "değil" yapmaz', async () => {
    let finishAnon: (v: unknown) => void = () => {};
    fake.getCustomerInfo.mockReturnValueOnce(new Promise((r) => (finishAnon = r)));
    const refreshing = P.refreshSubscription();
    await new Promise((r) => setTimeout(r, 0));
    fake.logIn.mockResolvedValue({ customerInfo: info(true) });
    await P.linkPurchasesUser('u1');
    finishAnon(info(false));
    await refreshing;
    expect(P.cachedSubscribed()).toBe(true);
  });

  it("çıkışta önceki hesabın Premium'u kalmaz (çıkış ağ hatası verse de)", async () => {
    fake.logIn.mockResolvedValue({ customerInfo: info(true) });
    await P.linkPurchasesUser('u1');
    fake.isAnonymous.mockResolvedValue(false);
    fake.logOut.mockRejectedValue(err('10'));
    await P.linkPurchasesUser(null);
    expect(P.cachedSubscribed()).toBe(false);
  });
});
