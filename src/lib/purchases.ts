/**
 * Satın alma (Apple / Google abonelik) köprüsü. RevenueCat (react-native-purchases) ile çalışacak.
 *
 * ŞU AN: paket henüz kurulmadı (yerel kod; kurulunca yeni derleme gerekir). Bu yüzden her şey
 * "bu sürümde yok" döner ve abonelik sayfası "Yakında" gösterir. Paket kurulunca yalnızca bu dosya değişir:
 * sdk() RevenueCat'i yükler, aşağıdaki işlevler onu kullanır. Plan: docs/ABONELIK_PLANI.md
 */

export type PlanId = 'annual' | 'monthly';
export type Plan = { id: PlanId; price: string; perMonth: string | null };
export type BuyResult = 'ok' | 'cancelled' | 'error' | 'unavailable';

/** RevenueCat'te tanımlanacak yetki adı. */
export const ENTITLEMENT = 'premium';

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

/** Bu derlemede satın alma var mı? (paket kurulu ve anahtar tanımlı) */
function sdk(): null {
  return null;
}

/** Uygulama açılışında: abonelik durumunu okur. */
export async function refreshSubscription(): Promise<boolean> {
  if (!sdk()) return subscribed;
  setSubscribed(false);
  return subscribed;
}

/** Mağazadaki planlar ve yerel fiyatları. null = bu sürümde satın alma yok. */
export async function loadPlans(): Promise<Plan[] | null> {
  if (!sdk()) return null;
  return null;
}

export async function buy(_id: PlanId): Promise<BuyResult> {
  if (!sdk()) return 'unavailable';
  return 'unavailable';
}

/** Satın alımları geri yükle. null = bu sürümde yok; true = abonelik bulundu. */
export async function restorePurchases(): Promise<boolean | null> {
  if (!sdk()) return null;
  return null;
}
