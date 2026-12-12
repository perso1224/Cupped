// Profil bellekte de tutulur; değişince dinleyen ekranlar (useProfile) güncellenir.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { normalizeProfile, type Profile } from '../onboarding';

const PROFILE_KEY = 'cupped.profile.v1';

let profileCache: Profile | null | undefined;
const profileListeners = new Set<(p: Profile | null) => void>();

export function subscribeProfile(fn: (p: Profile | null) => void): () => void {
  profileListeners.add(fn);
  return () => profileListeners.delete(fn);
}

export function setProfileCache(p: Profile | null) {
  profileCache = p;
  profileListeners.forEach((fn) => fn(p));
}

export function cachedProfile(): Profile | null | undefined {
  return profileCache;
}

export async function loadProfile(): Promise<Profile | null> {
  if (profileCache !== undefined) return profileCache;
  // Okuma anlık hata verirse (açılışta depolama meşgul) birkaç kez denenir: hemen "profil yok" sayılsa
  // kayıtlı kullanıcıya anket açılır ve bitirince gerçek profilin üzerine yazılırdı.
  let raw: string | null = null;
  for (let i = 0; ; i++) {
    try {
      raw = await AsyncStorage.getItem(PROFILE_KEY);
      break;
    } catch {
      if (i >= 2) return null; // önbelleğe yazılmaz: sonraki çağrı yeniden okur
      await new Promise((r) => setTimeout(r, 150 * (i + 1)));
    }
  }
  try {
    profileCache = raw ? normalizeProfile(JSON.parse(raw)) : null;
  } catch {
    profileCache = null; // bozuk kayıt: kurtarılamaz
  }
  return profileCache;
}

export async function saveProfile(p: Profile): Promise<void> {
  await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(p));
  setProfileCache(p);
}

/** Tanıtımı tekrar göstermek için (test amaçlı). Fincanlar silinmez. */
export async function clearProfile(): Promise<void> {
  await AsyncStorage.removeItem(PROFILE_KEY);
  setProfileCache(null);
}
