// Ayarlar bellekte de tutulur; değişince useSettings dinleyicileri güncellenir.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { normalizeSettings, type Settings } from '../settings';
import { enqueue } from './queue';
import { readJsonStrict } from './readKey';

const SETTINGS_KEY = 'cupped.settings.v1';

let settingsCache: Settings = normalizeSettings(null);
let settingsLoaded = false;
const settingsListeners = new Set<(s: Settings) => void>();

export function cachedSettings(): Settings {
  return settingsCache;
}

export function subscribeSettings(fn: (s: Settings) => void): () => void {
  settingsListeners.add(fn);
  return () => settingsListeners.delete(fn);
}

let settingsLoading: Promise<Settings> | null = null;

/** Ayarları bir kez yükler; aynı anda gelen çağrılar aynı yüklemeyi bekler (bir değişiklik ezilmesin). */
export function loadSettings(): Promise<Settings> {
  if (settingsLoaded) return Promise.resolve(settingsCache);
  if (!settingsLoading) {
    settingsLoading = (async () => {
      try {
        settingsCache = normalizeSettings(await readJsonStrict(SETTINGS_KEY));
        settingsLoaded = true;
      } catch {
        // Okunamadı: ekran varsayılanlarla çizilir ama "yüklendi" sayılmaz; sonraki çağrı yeniden okur
        // (yoksa ilk değişiklik varsayılanları kayıtlı ayarların üzerine yazardı)
        settingsLoading = null;
        return settingsCache;
      }
      settingsListeners.forEach((fn) => fn(settingsCache));
      return settingsCache;
    })();
  }
  return settingsLoading;
}

export function updateSettings(patch: Partial<Settings>): Promise<Settings> {
  return enqueue(async () => {
    const cur = await loadSettings();
    if (!settingsLoaded) throw new Error('settings unreadable'); // kayıtlı ayarlar ezilmesin
    const next = normalizeSettings({ ...cur, ...patch });
    await writeSettings(next);
    return next;
  });
}

/** Kuyruğun İÇİNDEN çağrılır: önce yazar, sonra ekranlara duyurur. */
export async function writeSettings(next: Settings): Promise<void> {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  publishSettings(next);
}

/** Bellekteki ayarları değiştirip duyurur (silmede varsayılanlara dönüş). */
export function publishSettings(next: Settings) {
  settingsCache = next;
  settingsListeners.forEach((fn) => fn(next));
}

/** Bu telefonda ayarlar hâlâ varsayılan mı (yedekten geri yüklemede karar için)? */
export async function settingsAreDefault(): Promise<boolean> {
  return JSON.stringify(await loadSettings()) === JSON.stringify(normalizeSettings(null));
}
