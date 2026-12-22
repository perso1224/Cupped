/**
 * Satın alma (Apple abonelik) köprüsü: RevenueCat (react-native-purchases).
 *
 * Şimdilik yalnızca iOS/iPadOS: Android anahtarı yok (Play Store'a taşınınca eklenecek); Android'de ve
 * web'de her şey "bu sürümde yok" döner, abonelik sayfası "Yakında" gösterir.
 * Erişim kuralı: RevenueCat'te herhangi bir etkin yetki (entitlement; şu an 'premium') = abone. Tek paket olduğu için
 * yetkinin tam kimliğine bağlı kalınmaz. Plan: docs/ABONELIK_PLANI.md
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import type { PurchasesPackage } from 'react-native-purchases';
import { PAYWALL_ENABLED } from './access';

export type PlanId = 'annual' | 'monthly';
export type Plan = { id: PlanId; price: string; perMonth: string | null };
/**
 * ok: abone oldu · cancelled: kullanıcı vazgeçti (mesaj yok) · pending: ödeme onay bekliyor (Aile onayı vb.)
 * · notActive: ödeme alındı ama abonelik henüz görünmüyor (geri yükle önerilir) · network: bağlantı yok
 * · error: diğer hatalar · unavailable: bu sürümde satın alma yok
 */
export type BuyResult = 'ok' | 'cancelled' | 'pending' | 'notActive' | 'network' | 'error' | 'unavailable';
/** found: abonelik bulundu · none: bu hesapta yok · network/error: kontrol edilemedi · unavailable: bu sürümde yok */
export type RestoreResult = 'found' | 'none' | 'network' | 'error' | 'unavailable';

/** RevenueCat iOS public SDK anahtarı (gizli değil; uygulamanın içinde durur). */
const IOS_API_KEY = 'appl_BrwEwDXydgmxELFsppAVaeNZIai';
/**
 * RevenueCat Android (Google Play) public SDK anahtarı ("goog_" ile başlar). Play Console + RevenueCat Android uygulaması
 * kurulunca buraya yazılır; boşken Android'de satın alma kapalıdır (purchasesAvailable false → kimse engellenmez).
 * Yerel modül Android derlemesinde zaten var: anahtar girilince yeni derleme gerekmez (OTA yeter).
 */
const ANDROID_API_KEY: string | null = null;

function apiKey(): string | null {
  // Abonelik kapalıyken (ücretsiz yayın) RevenueCat hiç başlamaz: kullanılmayan hizmete hesap kimliği gitmesin
  if (!PAYWALL_ENABLED) return null;
  if (Platform.OS === 'ios') return IOS_API_KEY;
  if (Platform.OS === 'android') return ANDROID_API_KEY;
  return null;
}

type Sdk = typeof import('react-native-purchases').default;
type CustomerInfo = import('react-native-purchases').CustomerInfo;

/** Son bilinen abonelik durumu telefonda saklanır: açılışta internet yanıtı gelmeden abone engellenmesin. */
const KEY = 'cupped.subscribed.v1';

/** null = henüz bilinmiyor (açılışta kısa an); bu sürede kimse engellenmez. */
let subscribed: boolean | null = null;
const listeners = new Set<(v: boolean | null) => void>();

function setSubscribed(v: boolean, persist = true) {
  if (persist) AsyncStorage.setItem(KEY, v ? '1' : '0').catch(() => {});
  if (v === subscribed) return;
  subscribed = v;
  for (const fn of listeners) fn(v);
}

export function cachedSubscribed(): boolean | null {
  return subscribed;
}

export function subscribeSubscribed(fn: (v: boolean | null) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function isActive(info: CustomerInfo): boolean {
  return Object.keys(info.entitlements.active).length > 0;
}

let cached: Sdk | null | undefined;

/** Bu derlemede satın alma var mı? Varsa RevenueCat'i bir kez kurar ve döndürür. */
function sdk(): Sdk | null {
  if (cached !== undefined) return cached;
  cached = null;
  const key = apiKey();
  if (!key) return null;
  try {
    // Yerel modül bu derlemede yoksa (eski derleme) hata verir; o zaman satın alma kapalı kalır.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Purchases = (require('react-native-purchases') as { default: Sdk }).default;
    Purchases.configure({ apiKey: key });
    Purchases.addCustomerInfoUpdateListener((info) => setSubscribed(isActive(info)));
    cached = Purchases;
  } catch {
    cached = null;
  }
  return cached;
}

/** Bu sürümde satın alma var mı (iOS; Android anahtarı girilince Android de)? */
export function purchasesAvailable(): boolean {
  return sdk() !== null;
}

/** Uygulama açılışında: önce telefondaki son durum, sonra RevenueCat'ten güncel durum. */
export async function refreshSubscription(): Promise<boolean | null> {
  const p = sdk();
  if (!p) {
    setSubscribed(false, false);
    return subscribed;
  }
  if (subscribed === null) {
    const stored = await AsyncStorage.getItem(KEY).catch(() => null);
    if (stored !== null && subscribed === null) setSubscribed(stored === '1', false);
  }
  const gen = identityGen;
  try {
    const info = await p.getCustomerInfo();
    // Bu arada hesap değiştiyse (giriş/çıkış) eski kimliğin sonucu yeni kimliğinkini ezmesin
    if (gen === identityGen) setSubscribed(isActive(info));
  } catch {
    // Ağ yoksa son bilinen durum kalır; hiç bilinmiyorsa abone değil sayılır (geri yükle ile düzelir)
    if (subscribed === null) setSubscribed(false, false);
  }
  return subscribed;
}

/** Hesap (RevenueCat kimliği) her değiştiğinde artar; eski sorguların sonuçları yok sayılır. */
let identityGen = 0;

let pkgCache: Partial<Record<PlanId, PurchasesPackage>> | null = null;

async function packages(): Promise<Partial<Record<PlanId, PurchasesPackage>> | null> {
  if (pkgCache) return pkgCache;
  const p = sdk();
  if (!p) return null;
  const current = (await p.getOfferings()).current;
  if (!current) return null;
  const out: Partial<Record<PlanId, PurchasesPackage>> = {};
  if (current.annual) out.annual = current.annual;
  if (current.monthly) out.monthly = current.monthly;
  if (out.annual || out.monthly) pkgCache = out;
  return out;
}

/** RevenueCat hata kodları (PURCHASES_ERROR_CODE): 6 zaten alınmış, 10 ağ, 20 ödeme beklemede, 35 çevrimdışı. */
function errorCode(e: unknown): string | null {
  const c = (e as { code?: unknown } | null)?.code;
  return c === undefined || c === null ? null : String(c);
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Mağazadaki planlar ve yerel fiyatları. null = bu sürümde satın alma yok ya da mağazaya ulaşılamadı. */
export async function loadPlans(): Promise<Plan[] | null> {
  try {
    const pk = await packages();
    if (!pk) return null;
    const plans: Plan[] = [];
    if (pk.annual) {
      plans.push({ id: 'annual', price: pk.annual.product.priceString, perMonth: pk.annual.product.pricePerMonthString });
    }
    if (pk.monthly) plans.push({ id: 'monthly', price: pk.monthly.product.priceString, perMonth: null });
    return plans.length ? plans : null;
  } catch {
    return null;
  }
}

export async function buy(id: PlanId): Promise<BuyResult> {
  const p = sdk();
  if (!p) return 'unavailable';
  try {
    const pkg = (await packages())?.[id];
    if (!pkg) return 'unavailable';
    const { customerInfo } = await p.purchasePackage(pkg);
    if (isActive(customerInfo)) {
      setSubscribed(true);
      return 'ok';
    }
    // Ödeme alındı ama yetki henüz görünmüyor: kısa bir süre sonra bir kez daha bak
    await wait(2500);
    const again = await p.getCustomerInfo().catch(() => null);
    if (again && isActive(again)) {
      setSubscribed(true);
      return 'ok';
    }
    return 'notActive';
  } catch (e) {
    if ((e as { userCancelled?: boolean } | null)?.userCancelled) return 'cancelled';
    const code = errorCode(e);
    if (code === '20') return 'pending';
    if (code === '10' || code === '35') return 'network';
    if (code === '6') {
      // Bu Apple hesabında zaten abonelik var: geri yükleyip açalım
      const r = await restorePurchases();
      return r === 'found' ? 'ok' : 'error';
    }
    return 'error';
  }
}

/** Satın alımları geri yükle. */
export async function restorePurchases(): Promise<RestoreResult> {
  const p = sdk();
  if (!p) return 'unavailable';
  try {
    const ok = isActive(await p.restorePurchases());
    setSubscribed(ok);
    return ok ? 'found' : 'none';
  } catch (e) {
    const code = errorCode(e);
    return code === '10' || code === '35' ? 'network' : 'error';
  }
}

/** Hesaba bağla: abonelik hesapla birlikte taşınır (yeni cihaz / yeniden kurulum). Çıkışta anonime döner. */
export async function linkPurchasesUser(uid: string | null): Promise<void> {
  const p = sdk();
  if (!p) return;
  identityGen++;
  try {
    if (uid) setSubscribed(isActive((await p.logIn(uid)).customerInfo));
    else {
      // Çıkış: önceki hesabın Premium'u bu telefonda kalmasın (sonraki kişi ücretsiz Premium almasın)
      setSubscribed(false, false); // geçici: kesin değer aşağıda okunup saklanır
      if (!(await p.isAnonymous())) await p.logOut();
      setSubscribed(isActive(await p.getCustomerInfo()));
    }
  } catch {
    // ağ yoksa sonraki açılışta yeniden denenir
  }
}
