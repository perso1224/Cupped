/**
 * Hesap girişi: iPhone/iPad'de Apple + Google, Android'de Google (docs/GIRIS_PLANI.md).
 * Giriş belgesi (ID token) telefonda alınır, Supabase'e verilir; şifre yok.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { ACCOUNT } from '../config/brand';
import { linkPurchasesUser } from './purchases';
import { deleteAllData } from './storage';
import { supabase } from './supabase';
import { abandonSync, hasUnsyncedCups, pauseSync, phoneOnlyPhotos, removeAllRemotePhotos, resetSyncState, syncFresh, wipeRemoteData } from './sync';

export type SignInResult = 'ok' | 'cancelled' | 'unavailable' | 'error';

// ---------- Oturum durumu (undefined = henüz okunmadı) ----------

let session: Session | null | undefined;
const listeners = new Set<() => void>();
function setSession(s: Session | null) {
  const changedUser = (session?.user.id ?? null) !== (s?.user.id ?? null);
  session = s;
  listeners.forEach((fn) => fn());
  if (changedUser) void linkPurchasesUser(s?.user.id ?? null);
}
supabase.auth
  .getSession()
  .then(({ data }) => setSession(data.session))
  .catch(() => setSession(null));
// İnternetsiz açılışta süresi dolmuş oturum yenilenmeye çalışılırken getSession 30 sn'ye kadar bekleyebilir;
// açılış ekranı bunu beklemesin. Oturum gelince (onAuthStateChange) uygulama kendiliğinden güncellenir.
setTimeout(() => {
  if (session === undefined) setSession(null);
}, 1500);
supabase.auth.onAuthStateChange((_e, s) => setSession(s));

export function useSession(): Session | null | undefined {
  return useSyncExternalStore(subscribeSession, currentSession);
}

function subscribeSession(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function currentSession(): Session | null | undefined {
  return session;
}

// ---------- Apple ----------

export async function appleAvailable(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  try {
    const Apple = await import('expo-apple-authentication');
    return await Apple.isAvailableAsync();
  } catch {
    return false;
  }
}

export async function signInWithApple(): Promise<SignInResult> {
  try {
    const Apple = await import('expo-apple-authentication');
    const Crypto = await import('expo-crypto');
    const rawNonce = Crypto.randomUUID();
    const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
    const cred = await Apple.signInAsync({
      requestedScopes: [Apple.AppleAuthenticationScope.EMAIL],
      nonce: hashed,
    });
    if (!cred.identityToken) return 'error';
    const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: cred.identityToken, nonce: rawNonce });
    return error ? 'error' : 'ok';
  } catch (e) {
    if ((e as { code?: string })?.code === 'ERR_REQUEST_CANCELED') return 'cancelled';
    if (__DEV__) console.warn('apple sign-in', e);
    return 'error';
  }
}

// ---------- Google ----------

let googleConfigured = false;
async function google() {
  const mod = await import('@react-native-google-signin/google-signin');
  if (!googleConfigured) {
    mod.GoogleSignin.configure({ webClientId: ACCOUNT.googleWebClientId, iosClientId: ACCOUNT.googleIosClientId });
    googleConfigured = true;
  }
  return mod;
}

export async function signInWithGoogle(): Promise<SignInResult> {
  if (Platform.OS === 'web') return 'unavailable';
  try {
    const { GoogleSignin, isSuccessResponse } = await google();
    if (Platform.OS === 'android') await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const res = await GoogleSignin.signIn();
    if (!isSuccessResponse(res)) return 'cancelled';
    const token = res.data.idToken;
    if (!token) return 'error';
    const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token });
    return error ? 'error' : 'ok';
  } catch (e) {
    const code = (e as { code?: string })?.code;
    if (code === 'SIGN_IN_CANCELLED' || code === '-5' || code === '12501') return 'cancelled';
    if (__DEV__) console.warn('google sign-in', e);
    return 'error';
  }
}

async function googleSignOut() {
  if (Platform.OS === 'web') return;
  try {
    const { GoogleSignin } = await google();
    await GoogleSignin.signOut();
  } catch {
    // Google ile girilmediyse önemli değil
  }
}

// ---------- Çıkış ve silme ----------

/**
 * Çıkış: önce son değişiklikler hesaba gönderilir; sonra bu telefondaki veriler silinir (hesapta kalır;
 * başka biri giriş yaparsa önceki kullanıcının fincanlarını görmesin). Eşitleme başarısızsa çıkılmaz.
 * Sunucunun kabul etmediği fotoğrafın tek kopyası telefonda: kullanıcı kaybını kabul etmediyse (acceptedLoss) 'photosOnly'.
 */
export async function signOut(acceptedLoss: string[] = []): Promise<'ok' | 'syncFailed' | 'photosOnly'> {
  // Sürmekte olan eşitleme yeni eklenen fincanı kapsamayabilir: baştan eşitle ve hepsinin gittiğini doğrula
  // Uygulama girişli görünürken eşitleme "çıkılmış" derse de (oturum okunamadı) fincanların gittiği doğrulanamaz
  const r = await syncFresh();
  if (r === 'error' || (r === 'signedOut' && session)) return 'syncFailed';
  // Buradan sonra eşitleme çalışmaz: silme sürerken biten eşitleme kaydını geri yazarsa, yeniden girişte telefonda
  // olmayan fincanlar "burada silindi" sanılıp hesaptan da silinirdi
  const resume = await pauseSync();
  try {
    if (await hasUnsyncedCups()) return 'syncFailed';
    if ((await phoneOnlyPhotos()).some((p) => !acceptedLoss.includes(p))) return 'photosOnly';
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    await googleSignOut();
    await deleteAllData();
    return 'ok';
  } finally {
    resume();
  }
}

/**
 * Hesaptan geri yükleme yapılamazken (internet yok) çıkış: telefonda henüz profil yok, hiçbir şey silinmez;
 * bekleyen anket cevapları kalır, kullanıcı giriş ekranında "hesapsız devam" seçebilir.
 */
export async function leaveBeforeRestore(): Promise<void> {
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
  await googleSignOut();
}

/** Çıkış (eşitleme olmadan): kullanıcı "yine de çık" derse. */
export async function forceSignOut(): Promise<void> {
  // Yeni eşitleme başlamaz; önce oturum kapanır ki sürmekte olan (kötü internette uzun) çabuk bitsin, sonra silinir
  const paused = pauseSync();
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
  await googleSignOut();
  await Promise.race([paused, new Promise((ok) => setTimeout(ok, 10_000))]); // yanıt vermeyen istek çıkışı kilitlemesin
  abandonSync(); // geç biten eşitleme silinen fincanları/profili telefona geri yazmasın (sonraki hesaba geçerdi)
  try {
    await deleteAllData();
  } finally {
    // Geç biten eşitlemenin yazdığı kayıt da silinir, sonra eşitleme açılır
    void paused.then((resume) => resetSyncState().finally(resume));
  }
}

/** "Verilerimi sil" (hesap kalır): hesaptaki fincanlar ve fotoğraflar da silinir, sonra telefondakiler; oturum kapanır. */
export async function deleteAllDataEverywhere(): Promise<boolean> {
  // Silme sürerken eşitleme durur (arada çalışan eşitleme silinenleri hesaba geri yazmasın)
  const resume = await pauseSync();
  try {
    // Oturum burada görünmese de (internetsiz açılışta 1,5 sn sonra "yok" sayılır) hesap gerçekten açık olabilir:
    // uzak silme her zaman denenir; girişsiz kullanıcıda hemen true döner, oturum okunamazsa false (yerel silinmez).
    if (!(await wipeRemoteData())) return false;
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    await googleSignOut();
    await deleteAllData();
    return true;
  } finally {
    resume();
  }
}

/**
 * Apple'dan taze yetki kodu alır (Face ID onayı) ve sunucudaki fonksiyonla (Supabase'deki adı quick-function) jetonu iptal ettirir.
 * Sunucuya ulaşılamazsa silme yine sürer (kullanıcı hesabını silemez durumda kalmasın).
 */
async function revokeApple(): Promise<'ok' | 'cancelled' | 'failed'> {
  try {
    const Apple = await import('expo-apple-authentication');
    const cred = await Apple.signInAsync({ requestedScopes: [] });
    if (!cred.authorizationCode) return 'failed';
    const { data, error } = await supabase.functions.invoke('quick-function', { body: { code: cred.authorizationCode } });
    return !error && data?.ok ? 'ok' : 'failed';
  } catch (e) {
    if ((e as { code?: string })?.code === 'ERR_REQUEST_CANCELED') return 'cancelled';
    return 'failed';
  }
}

/** Hesabı tamamen siler (Apple zorunluluğu): fotoğraflar, fincanlar, hesap; sonra telefondaki veriler. */
export async function deleteAccount(): Promise<boolean | 'cancelled'> {
  const uid = session?.user.id;
  if (!uid) return false;
  // Apple ile girildiyse önce Apple'daki bağlantı koparılır (Apple zorunluluğu). Kullanıcı onayı iptal ederse silinmez.
  // Önce Google ile açılıp sonra Apple bağlanan hesapta Apple yalnızca `providers` içinde görünür
  const meta = session?.user.app_metadata;
  if (Platform.OS === 'ios' && (meta?.provider === 'apple' || meta?.providers?.includes('apple'))) {
    const r = await revokeApple();
    if (r === 'cancelled') return 'cancelled';
  }
  // Silme sürerken eşitleme durur (arada fotoğraf yeniden yüklenmesin)
  const resume = await pauseSync();
  try {
    try {
      // Fotoğraflar silinemezse hesap silinmez (sahipsiz fotoğraf kalmasın); kullanıcı yeniden dener
      if (!(await removeAllRemotePhotos(uid))) {
        await resetSyncState();
        return false;
      }
      const { error } = await supabase.rpc('delete_my_account');
      if (error) {
        // Hesap kaldı ama fotoğrafları silindi: eşitleme kaydı sıfırlanır, sonraki eşitleme fotoğrafları yeniden yükler
        await resetSyncState();
        return false;
      }
    } catch {
      await resetSyncState();
      return false;
    }
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    await googleSignOut();
    await AsyncStorage.removeItem('cupped.auth').catch(() => {});
    await deleteAllData();
    return true;
  } finally {
    resume();
  }
}
