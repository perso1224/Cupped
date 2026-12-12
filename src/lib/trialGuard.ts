/**
 * Ücretsiz deneme koruması (abonelik açıkken anlamlı):
 * - Deneme başlangıcı Anahtar Zinciri'nde (iOS Keychain / Android Keystore) de saklanır. iOS'ta uygulama
 *   silinse ya da "Verileri sil" yapılsa da kalır; böylece deneme baştan başlatılamaz.
 * - Son görülen zaman saklanır: telefon saati geri alınırsa deneme hesabı son görülen zamandan devam eder.
 * Android'de uygulama silinince bu kayıtlar da gider (yalnız saat koruması işe yarar).
 */
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const START_KEY = 'cupped.trialStart';
const SEEN_KEY = 'cupped.lastSeen';
/** Son görülen zaman şimdiden en fazla bu kadar ileride olabilir (saat dilimi değişimi, küçük saat farkları). */
const FORWARD_SLACK = 2 * 86400000;
const OPTS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };

type Guard = { start: string | null; lastSeen: number };
let guard: Guard | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
const supported = Platform.OS === 'ios' || Platform.OS === 'android';

async function read(key: string): Promise<string | null> {
  return supported ? SecureStore.getItemAsync(key, OPTS).catch(() => null) : null;
}
function write(key: string, value: string) {
  if (supported) SecureStore.setItemAsync(key, value, OPTS).catch(() => {});
}

/** Açılışta ve uygulamaya her dönüşte: kayıtları okur, son görülen zamanı ileri taşır. */
export function loadTrialGuard(): Promise<void> {
  loading ??= (async () => {
    const [start, seen] = await Promise.all([read(START_KEY), read(SEEN_KEY)]);
    const now = Date.now();
    // Kayıt şimdiden çok ilerideyse saat bir ara yanlışlıkla ileri alınmış (sonra düzeltilmiş) demektir: o kayda güvenilmez,
    // yoksa deneme kalıcı olarak "bitti" sayılırdı. Geri alma koruması FORWARD_SLACK kadar esner.
    const valid = (t: number) => (Number.isFinite(t) && t <= now + FORWARD_SLACK ? t : 0);
    const lastSeen = Math.max(valid(seen ? Number(seen) : 0), now, valid(guard?.lastSeen ?? 0));
    write(SEEN_KEY, String(lastSeen));
    guard = { start: start ?? guard?.start ?? null, lastSeen };
    for (const fn of listeners) fn();
  })().finally(() => {
    loading = null;
  });
  return loading;
}

/** null = henüz okunmadı. */
export function trialGuard(): Guard | null {
  return guard;
}

export function subscribeTrialGuard(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Saat geri alınmışsa son görülen zaman kullanılır. */
export function guardedNow(g: Guard): Date {
  return new Date(Math.max(Date.now(), g.lastSeen));
}

/** Deneme başlangıcını kalıcı kayda yazar (yalnız daha erkense). */
export function rememberTrialStart(iso: string) {
  if (!guard) return;
  if (guard.start && Date.parse(guard.start) <= Date.parse(iso)) return;
  guard = { ...guard, start: iso };
  write(START_KEY, iso);
  for (const fn of listeners) fn(); // ekrandaki deneme hesabı eski başlangıçla kalmasın
}
