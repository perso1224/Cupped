/**
 * Hesap eşitlemesi (docs/GIRIS_PLANI.md). Telefon önceliklidir: her şey önce telefona yazılır, giriş yapılmışsa
 * arka planda hesaba gönderilir; yeniden kurulumda ve başka cihazda hesaptan geri gelir.
 * - Fincanlar: syncMerge.planMerge kararıyla (public.cups).
 * - Fotoğraflar: özel "photos" kovasında <kullanıcı>/<dosya>.jpg.
 * - Profil, ölçümler, ayarlar, sayaçlar: public.user_state (telefonda profil yoksa hesaptan alınır, varsa gönderilir).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { File } from 'expo-file-system';
import { AppState, Platform } from 'react-native';
import { ACCOUNT } from '../config/brand';
import { normalizeProfile } from './onboarding';
import {
  applyRemoteEntries,
  loadCounters,
  loadEntries,
  loadEntriesForSync,
  loadMetrics,
  loadProfile,
  loadSettings,
  photoBytesForUpload,
  photoFile,
  photoTarget,
  preparePhotoThumb,
  replaceMetrics,
  saveProfile,
  setCounters,
  subscribeEntries,
  updateMetrics,
  updateSettings,
} from './storage';
import { refreshReminder } from './reminders';
import { normalizeSettings } from './settings';
import { supabase } from './supabase';
import { entryHash, planMerge, type RemoteCup } from './syncMerge';
import type { CupEntry } from './types';

const STATE_KEY = 'cupped.sync.v1';
/** lastPulled: hesaptan son çekilen an (sunucu saati); yoksa ilk eşitleme, hepsi çekilir. */
type SyncState = { uid: string; known: Record<string, string>; photos: string[]; lastPulled?: string };

export type SyncResult = 'ok' | 'signedOut' | 'error';

const bucket = () => supabase.storage.from(ACCOUNT.photoBucket);
const isLocalPhoto = (p: string | null | undefined): p is string => !!p && !p.includes('://');
const photoName = (p: string) => p.split('/').pop() ?? p;
const remotePath = (uid: string, p: string) => `${uid}/${photoName(p)}`;

async function loadState(uid: string): Promise<SyncState> {
  try {
    const s = JSON.parse((await AsyncStorage.getItem(STATE_KEY)) ?? 'null');
    if (s && s.uid === uid)
      return { uid, known: s.known ?? {}, photos: Array.isArray(s.photos) ? s.photos : [], lastPulled: typeof s.lastPulled === 'string' ? s.lastPulled : undefined };
  } catch {
    // bozuksa baştan
  }
  return { uid, known: {}, photos: [] };
}
const saveState = (s: SyncState) => AsyncStorage.setItem(STATE_KEY, JSON.stringify(s));

/** Hesaptaki fincanlar; since verilirse yalnız o andan (5 dk payla) sonra değişenler. */
async function fetchRemoteCups(since?: string): Promise<RemoteCup[]> {
  const out: RemoteCup[] = [];
  const from = since ? new Date(Date.parse(since) - 5 * 60000).toISOString() : null;
  for (let i = 0; ; i += 1000) {
    let q = supabase.from('cups').select('id,data,deleted');
    if (from) q = q.gt('updated_at', from);
    const { data, error } = await q.order('id').range(i, i + 999);
    if (error) throw error;
    out.push(...(data as RemoteCup[]));
    if (data.length < 1000) return out;
  }
}

/** Sunucu saati (0002 kurulmadıysa null: her seferinde hepsi çekilir). */
async function serverNow(): Promise<string | null> {
  const { data, error } = await supabase.rpc('server_now');
  return error || typeof data !== 'string' ? null : data;
}

async function uploadPhotos(uid: string, entries: CupEntry[], state: SyncState) {
  const done = new Set(state.photos);
  for (const e of entries) {
    if (!isLocalPhoto(e.photoUri) || done.has(e.photoUri)) continue;
    if (!photoFile(e.photoUri).exists) continue;
    // Kovanın 5 MB sınırını aşan fotoğraf küçültülerek gider; hiç sığmazsa atlanır (eşitleme durmasın)
    const bytes = await photoBytesForUpload(e.photoUri, ACCOUNT.photoMaxBytes);
    if (bytes) {
      const { error } = await bucket().upload(remotePath(uid, e.photoUri), bytes, { contentType: 'image/jpeg', upsert: true });
      if (error) throw error;
    }
    done.add(e.photoUri);
    state.photos = [...done];
  }
}

/** Telefonda olmayan fotoğrafları indirir (yeni indirilen fincanlar ya da önceki denemede inemeyenler). */
async function downloadMissingPhotos(uid: string, entries: CupEntry[], state: SyncState) {
  const missing = entries.map((e) => e.photoUri).filter(isLocalPhoto).filter((p) => !photoFile(p).exists);
  for (let i = 0; i < missing.length; i += 50) {
    const chunk = missing.slice(i, i + 50);
    const { data, error } = await bucket().createSignedUrls(chunk.map((p) => remotePath(uid, p)), 600);
    if (error || !data) continue;
    for (let j = 0; j < chunk.length; j++) {
      const url = data[j]?.signedUrl;
      if (!url) continue;
      try {
        await File.downloadFileAsync(url, photoTarget(chunk[j]), { idempotent: true });
        await preparePhotoThumb(chunk[j]);
        changedLocally = true;
        if (!state.photos.includes(chunk[j])) state.photos.push(chunk[j]);
      } catch {
        // Yarım inen dosya "var" sanılıp bir daha indirilmesin: silinir, sonraki eşitlemede yeniden denenir
        try {
          const partial = new File(photoTarget(chunk[j]));
          if (partial.exists) partial.delete();
        } catch {
          // önemli değil
        }
      }
    }
  }
}

async function syncCups(uid: string, state: SyncState) {
  const local = await loadEntriesForSync();
  // Güvenlik: telefonda hiç fincan yok ama hesapta çok var → büyük olasılıkla okuma sorunu ya da yeni kurulum;
  // hesaptakiler silinmez, yeniden indirilir ("Verilerimi sil" hesabı ayrıca temizler ve bu durumu sıfırlar).
  if (!local.length && Object.keys(state.known).length >= 3) {
    state.known = {};
    state.lastPulled = undefined;
  }
  const pulledAt = await serverNow();
  const partial = !!state.lastPulled && !!pulledAt;
  const remote = await fetchRemoteCups(partial ? state.lastPulled : undefined);
  const plan = planMerge(local, remote, state.known, partial);

  // Önce fotoğraflar (fincan satırı fotoğrafı olmayan bir dosyayı göstermesin)
  await uploadPhotos(uid, plan.upload, state);
  const now = new Date().toISOString();
  // Düzenlemede fotoğrafı değişen fincanların hesaptaki eski fotoğrafı (yeni satır yazıldıktan sonra silinir)
  const replaced: string[] = [];
  for (let i = 0; i < plan.upload.length; i += 200) {
    const chunk = plan.upload.slice(i, i + 200);
    const known = chunk.filter((e) => e.id in state.known).map((e) => e.id);
    if (known.length) {
      const { data: prev } = await supabase.from('cups').select('id,data').in('id', known);
      const next = new Map(chunk.map((e) => [e.id, e.photoUri]));
      for (const r of prev ?? []) {
        const was = (r.data as { photoUri?: string | null })?.photoUri;
        if (isLocalPhoto(was) && was !== next.get(r.id as string)) replaced.push(was);
      }
    }
    const rows = chunk.map((e) => ({ user_id: uid, id: e.id, data: e, cup_at: e.createdAt, deleted: false, updated_at: now }));
    const { error } = await supabase.from('cups').upsert(rows);
    if (error) throw error;
  }
  // Gönderilenler hemen "bilinen" kaydedilir: eşitleme aşağıda yarıda kalırsa, sonra telefonda silinen fincan
  // "hesapta yeni" sanılıp geri inmesin
  if (plan.upload.length) {
    for (const e of plan.upload) if (plan.known[e.id]) state.known[e.id] = plan.known[e.id];
    await saveState(state);
  }
  if (replaced.length) {
    await bucket()
      .remove(replaced.map((p) => remotePath(uid, p)))
      .catch(() => {});
    state.photos = state.photos.filter((p) => !replaced.includes(p));
  }
  if (plan.deleteRemote.length) {
    // Silinecek fincanların fotoğraf yolları (kısmi çekimde satır gelmemiş olabilir)
    const { data: gone } = await supabase.from('cups').select('id,data').in('id', plan.deleteRemote);
    const old = (gone ?? []).map((r) => (r.data as { photoUri?: string | null })?.photoUri).filter(isLocalPhoto);
    const { error } = await supabase.from('cups').update({ deleted: true, data: {}, updated_at: now }).in('id', plan.deleteRemote);
    if (error) throw error;
    if (old.length) await bucket().remove(old.map((p) => remotePath(uid, p)));
  }
  await applyRemoteEntries(plan.download, plan.deleteLocal);
  if (plan.download.length || plan.deleteLocal.length) changedLocally = true;
  state.known = plan.known;
  if (pulledAt) state.lastPulled = pulledAt;
  await saveState(state);
  await downloadMissingPhotos(uid, await loadEntries(), state);
}

async function syncUserState(uid: string) {
  const { data: remote, error } = await supabase.from('user_state').select('*').eq('user_id', uid).maybeSingle();
  if (error) throw error;
  const profile = await loadProfile();
  if (remote && !profile) {
    // Yeniden kurulum / yeni cihaz: hesaptaki durum alınır
    if (remote.metrics) await replaceMetrics({ ...remote.metrics, trialStartedAt: remote.trial_started_at ?? remote.metrics.trialStartedAt ?? null });
    if (remote.settings) await updateSettings(normalizeSettings(remote.settings));
    if (remote.counters) await setCounters(remote.counters);
    const p = remote.profile ? normalizeProfile(remote.profile) : null;
    if (p) await saveProfile(p); // en son: profil gelince ana ekrana geçilir
    changedLocally = true;
    return;
  }
  const [metrics, settings, counters] = await Promise.all([loadMetrics(), loadSettings(), loadCounters()]);
  const { data: saved, error: e2 } = await supabase
    .from('user_state')
    .upsert({ user_id: uid, profile, metrics, settings, counters, trial_started_at: metrics.trialStartedAt })
    .select('trial_started_at')
    .single();
  if (e2) throw e2;
  // Deneme başlangıcı hesapta ilk yazılan kalır (telefon değişse de deneme sıfırlanmaz)
  const serverStart = saved?.trial_started_at as string | null | undefined;
  if (serverStart && serverStart !== metrics.trialStartedAt) {
    await updateMetrics((m) => {
      m.trialStartedAt = serverStart;
    });
  }
}

/** Eşitleme telefondaki fincanları/ayarları değiştirdiyse widget ve hatırlatmalar yenilenir. */
let changedLocally = false;

let running: Promise<SyncResult> | null = null;
let again = false;

let paused = 0;

/**
 * Silme işlemleri (Verilerimi sil, hesabı sil) sırasında eşitlemeyi durdurur: sürmekte olan eşitleme bitene kadar bekler,
 * zamanlanmış olanı iptal eder. Yoksa arada çalışan bir eşitleme silinen fincanları/fotoğrafları hesaba geri yazabilir.
 * Dönen fonksiyon eşitlemeyi yeniden açar.
 */
export async function pauseSync(): Promise<() => void> {
  paused += 1;
  clearTimeout(timer);
  while (running) await running.catch(() => {});
  let done = false;
  return () => {
    if (done) return;
    done = true;
    paused = Math.max(0, paused - 1);
  };
}

/** Telefondaki eşitleme kaydını siler: sonraki eşitleme her şeyi (fotoğraflar dahil) baştan karşılaştırıp yükler. */
export async function resetSyncState(): Promise<void> {
  await AsyncStorage.removeItem(STATE_KEY).catch(() => {});
}

/** Eşitlemeyi şimdi çalıştırır (aynı anda bir tane; sürerken gelen istek bitince bir kez daha çalışır). */
export function syncNow(): Promise<SyncResult> {
  if (paused) return Promise.resolve('error');
  if (running) {
    again = true;
    return running;
  }
  running = (async (): Promise<SyncResult> => {
    try {
      // Süresi dolmuş oturum internetsiz yenilenemezse Supabase session: null + error döner: bu "çıkılmış" değil hatadır
      const { data, error: authError } = await supabase.auth.getSession();
      const uid = data.session?.user.id;
      if (!uid) return authError ? 'error' : 'signedOut';
      const state = await loadState(uid);
      changedLocally = false;
      try {
        await syncCups(uid, state);
        await syncUserState(uid);
      } finally {
        if (changedLocally) void refreshReminder();
      }
      return 'ok';
    } catch (e) {
      if (__DEV__) console.warn('sync failed', e);
      return 'error';
    }
  })().finally(() => {
    running = null;
    if (again) {
      again = false;
      scheduleSync(1000);
    }
  });
  return running;
}

/**
 * Çıkış gibi "her şey hesapta olmalı" anları için: sürmekte olan eşitleme bittikten sonra baştan bir eşitleme
 * (sürmekte olan, sonradan eklenen fincanı kapsamaz).
 */
export async function syncFresh(): Promise<SyncResult> {
  clearTimeout(timer);
  while (running) await running.catch(() => {});
  return syncNow();
}

/** Telefonda hesaba henüz gitmemiş fincan (eklenen, değişen ya da silinen) var mı? Okunamazsa "var" sayılır. */
export async function hasUnsyncedCups(): Promise<boolean> {
  try {
    const { data, error } = await supabase.auth.getSession();
    const uid = data.session?.user.id;
    if (!uid) return !!error; // oturum yenilenemediyse (internet yok) "gitmemiş olabilir" say
    const [state, local] = await Promise.all([loadState(uid), loadEntriesForSync()]);
    const ids = new Set(local.map((e) => e.id));
    return local.some((e) => state.known[e.id] !== entryHash(e)) || Object.keys(state.known).some((id) => !ids.has(id));
  } catch {
    return true;
  }
}

let timer: ReturnType<typeof setTimeout> | undefined;
/** Kısa bir bekleme sonrası eşitler (art arda değişiklikler tek seferde gitsin). */
export function scheduleSync(ms = 3000) {
  clearTimeout(timer);
  if (paused) return;
  timer = setTimeout(() => void syncNow(), ms);
}

let started = false;
/** Açılışta bir kez: fincan değişince, uygulama öne/arkaya geçince ve giriş yapılınca eşitler. */
export function startAutoSync() {
  if (started) return;
  started = true;
  subscribeEntries(() => scheduleSync());
  if (Platform.OS !== 'web') {
    AppState.addEventListener('change', (s) => {
      if (s === 'active') scheduleSync(500);
      else if (s === 'background') void syncNow();
    });
  }
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_IN') scheduleSync(0);
  });
  scheduleSync(0);
}

/** Hesaptaki tüm fotoğrafları siler (hesap silme ve "Verilerimi sil" için). Silinemeyen kalırsa false. */
export async function removeAllRemotePhotos(uid: string): Promise<boolean> {
  for (let round = 0; round < 50; round++) {
    const { data, error } = await bucket().list(uid, { limit: 1000 });
    if (error) return false;
    if (!data?.length) return true;
    const { error: e2 } = await bucket().remove(data.map((f) => `${uid}/${f.name}`));
    if (e2) return false;
  }
  return false;
}

/** "Verilerimi sil": hesaptaki fincanlar ve fotoğraflar da silinir (hesap kalır). */
export async function wipeRemoteData(): Promise<boolean> {
  const { data, error: authError } = await supabase.auth.getSession();
  const uid = data.session?.user.id;
  if (!uid) return !authError; // oturum yenilenemediyse hesaptakiler silinemedi: başarı sayılmaz
  // Satırlar silinmez, "silindi" işaretlenir: diğer cihazlar eşitlemede bunu görüp kendi kopyalarını da siler
  // (satır tamamen silinseydi diğer cihaz hiçbir şey görmez, bir fincanı düzenleyince hepsini geri yüklerdi).
  const { error } = await supabase.from('cups').update({ deleted: true, data: {}, updated_at: new Date().toISOString() }).eq('user_id', uid);
  if (error) return false;
  // Satır silinmez, içi boşaltılır: deneme başlangıcı kalsın ("Verilerimi sil" denemeyi sıfırlamasın)
  const { error: stateError } = await supabase
    .from('user_state')
    .update({ profile: null, metrics: null, settings: null, counters: null })
    .eq('user_id', uid);
  // Profil/ayarlar silinemediyse "silindi" denmesin (yeniden kurulumda geri gelirdi)
  if (stateError) return false;
  if (!(await removeAllRemotePhotos(uid))) return false;
  await AsyncStorage.removeItem(STATE_KEY);
  return true;
}
