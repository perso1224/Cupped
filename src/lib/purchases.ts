/**
 * Satın alma (Apple abonelik) köprüsü: RevenueCat (react-native-purchases).
 *
 * Şimdilik yalnızca iOS/iPadOS: Android anahtarı yok (Play Store'a taşınınca eklenecek); Android'de ve
 * web'de her şey "bu sürümde yok" döner, abonelik sayfası "Yakında" gösterir.
 * Erişim kuralı: RevenueCat'te herhangi bir etkin yetki (entitlement) = abone. Tek paket olduğu için
 * yetkinin tam kimliğine bağlı kalınmaz. Plan: docs/ABONELIK_PLANI.md
 */
import { Platform } from 'react-native';
import type { PurchasesPackage } from 'react-native-purchases';

export type PlanId = 'annual' | 'monthly';
export type Plan = { id: PlanId; price: string; perMonth: string | null };
export type BuyResult = 'ok' | 'cancelled' | 'error' | 'unavailable';

/** RevenueCat'teki yetki adı (bilgi için; kontrol herhangi bir etkin yetkiye bakar). */
export const ENTITLEMENT = 'premium';

/** RevenueCat iOS public SDK anahtarı (gizli değil; uygulamanın içinde durur). */
const IOS_API_KEY = 'appl_BrwEwDXydgmxELFsppAVaeNZIai';

type Sdk = typeof import('react-native-purchases').default;
type CustomerInfo = import('react-native-purchases').CustomerInfo;

let subscribed = false;
const listeners = new Set<(v: boolean) => void>();

function setSubscribed(v: boolean) {
  if (v === subscribed) return;
  subscribed = v;
  for (const fn of listeners) fn(v);
}

export function cachedSubscribed(): boolean {
  return subscribed;
}

export function subscribeSubscribed(fn: (v: boolean) => void): () => void {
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
  if (Platform.OS !== 'ios') return null;
  try {
    // Yerel modül bu derlemede yoksa (eski derleme) hata verir; o zaman satın alma kapalı kalır.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Purchases = (require('react-native-purchases') as { default: Sdk }).default;
    Purchases.configure({ apiKey: IOS_API_KEY });
    Purchases.addCustomerInfoUpdateListener((info) => setSubscribed(isActive(info)));
    cached = Purchases;
  } catch {
    cached = null;
  }
  return cached;
}

/** Uygulama açılışında: abonelik durumunu okur. */
export async function refreshSubscription(): Promise<boolean> {
  const p = sdk();
  if (!p) return subscribed;
  try {
    setSubscribed(isActive(await p.getCustomerInfo()));
  } catch {
    // Ağ yoksa son bilinen durum kalır
  }
  return subscribed;
}

async function packages(): Promise<Partial<Record<PlanId, PurchasesPackage>> | null> {
  const p = sdk();
  if (!p) return null;
  const current = (await p.getOfferings()).current;
  if (!current) return null;
  const out: Partial<Record<PlanId, PurchasesPackage>> = {};
  if (current.annual) out.annual = current.annual;
  if (current.monthly) out.monthly = current.monthly;
  return out;
}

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
    const ok = isActive(customerInfo);
    setSubscribed(ok);
    return ok ? 'ok' : 'error';
  } catch (e) {
    if ((e as { userCancelled?: boolean } | null)?.userCancelled) return 'cancelled';
    return 'error';
  }
}

/** Satın alımları geri yükle. null = bu sürümde yok; true = abonelik bulundu. */
export async function restorePurchases(): Promise<boolean | null> {
  const p = sdk();
  if (!p) return null;
  try {
    const ok = isActive(await p.restorePurchases());
    setSubscribed(ok);
    return ok;
  } catch {
    return false;
  }
}
