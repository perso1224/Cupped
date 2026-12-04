/**
 * İlk açılış sırası: anket → giriş → (hesaptan geri yükleme) → ana sayfada ipuçları.
 * Anket cevapları girişe kadar burada bekler; girişten sonra hesapta profil yoksa bunlardan profil kurulur.
 * "Zaten hesabım var" denirse anket atlanır ({ skip: true }); hesapta profil çıkmazsa anket girişten sonra sorulur.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import type { Profile } from './onboarding';

const KEY = 'cupped.survey.v1';
const TOUR_KEY = 'cupped.tour.pending';

export type PendingSurvey = { profile: Profile } | { skip: true };

let cache: PendingSurvey | null | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

export async function loadSurvey(): Promise<PendingSurvey | null> {
  if (cache !== undefined) return cache;
  try {
    const v = JSON.parse((await AsyncStorage.getItem(KEY)) ?? 'null');
    cache = v && (v.skip === true || v.profile) ? v : null;
  } catch {
    cache = null;
  }
  emit();
  return cache ?? null;
}

export async function setSurvey(v: PendingSurvey | null): Promise<void> {
  if (v) await AsyncStorage.setItem(KEY, JSON.stringify(v));
  else await AsyncStorage.removeItem(KEY);
  cache = v;
  emit();
}

/** "Verilerimi sil" / çıkış sonrası bellekteki kopya da sıfırlansın (anahtar deleteAllData ile silinir). */
export function resetSurveyCache() {
  cache = null;
  emit();
}

export function useSurvey(): PendingSurvey | null | undefined {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      if (cache === undefined) void loadSurvey();
      return () => {
        listeners.delete(fn);
      };
    },
    () => cache,
  );
}

/** Yeni kullanıcı: ana sayfada ipuçları bir kez gösterilsin. */
export function setTourPending(v: boolean): Promise<void> {
  return v ? AsyncStorage.setItem(TOUR_KEY, '1') : AsyncStorage.removeItem(TOUR_KEY);
}
export async function isTourPending(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(TOUR_KEY)) === '1';
  } catch {
    return false;
  }
}
