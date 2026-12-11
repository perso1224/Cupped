import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { accessState, SUBSCRIPTION_LAUNCH, trialStart, type Access } from './access';
import { cachedSubscribed, purchasesAvailable, subscribeSubscribed } from './purchases';
import { guardedNow, rememberTrialStart, subscribeTrialGuard, trialGuard } from './trialGuard';
import { useEntries } from './useEntries';
import { useMetrics } from './useMetrics';

/**
 * Önizleme (yalnız deneme bölümü, uygulama açık kaldıkça): abonelik durumlarını cihazda gerçek satın alma
 * olmadan görmek için. null = gerçek durum.
 */
export type AccessPreview = null | 'trialEnding' | 'expired' | 'founder' | 'subscribed';
let preview: AccessPreview = null;
const previewListeners = new Set<(p: AccessPreview) => void>();

export function accessPreview(): AccessPreview {
  return preview;
}

export function setAccessPreview(p: AccessPreview) {
  preview = p;
  for (const fn of previewListeners) fn(p);
}

function previewAccess(p: Exclude<AccessPreview, null>): Access {
  const DAY = 86400000;
  switch (p) {
    case 'trialEnding':
      return { kind: 'trial', until: new Date(Date.now() + 2 * DAY), daysLeft: 2 };
    case 'founder':
      return { kind: 'founder', until: new Date(Date.now() + 300 * DAY) };
    default:
      return { kind: p };
  }
}

/** Kullanıcının abonelik durumu (deneme, kurucu üye, abone, süresi dolmuş ya da kapalı). */
export function useAccess(): Access | null {
  const entries = useEntries();
  const [metrics] = useMetrics();
  const [subscribed, setSubscribed] = useState(cachedSubscribed);
  const [pv, setPv] = useState(preview);
  // Uygulama öne gelince süre yeniden hesaplanır (gece biten deneme sabah hemen "bitti" görünsün)
  const [resumedAt, setResumedAt] = useState(() => Date.now());
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') setResumedAt(Date.now());
    });
    return () => sub.remove();
  }, []);
  useEffect(() => subscribeSubscribed(setSubscribed), []);
  const [guard, setGuard] = useState(trialGuard);
  useEffect(() => subscribeTrialGuard(() => setGuard(trialGuard())), []);
  useEffect(() => {
    previewListeners.add(setPv);
    return () => {
      previewListeners.delete(setPv);
    };
  }, []);
  // Telefondaki deneme başlangıcı: ilk fincan ya da kayıtlı an
  const localStart = useMemo(
    () => (entries && metrics ? trialStart(metrics.trialStartedAt, entries.map((e) => e.createdAt)) : null),
    [entries, metrics],
  );
  // Kalıcı kayda yaz (Anahtar Zinciri): veriler silinse de deneme baştan başlamasın. Yalnız kayıtlı an varken:
  // ilk fincan geçmiş tarihle eklenirken ya da hesaptan geri yüklenirken ölçümler henüz yazılmamış olabilir;
  // o arada en eski fincanın tarihi kalıcı kayda geçerse deneme kalıcı olarak kısalırdı.
  const savedStart = metrics?.trialStartedAt ?? null;
  useEffect(() => {
    if (guard && savedStart && localStart) rememberTrialStart(localStart.toISOString());
  }, [guard, savedStart, localStart]);
  return useMemo(() => {
    if (pv) return previewAccess(pv);
    if (!entries || !metrics) return null;
    // Bu sürümde satın alma yoksa (Android, eski derleme) kimse engellenmez: satın alamayacağı bir şey için kilitlenmesin
    if (SUBSCRIPTION_LAUNCH && !purchasesAvailable()) return { kind: 'off' } as Access;
    // Abonelik durumu ya da deneme kaydı açılışta henüz okunmadıysa bekle (kimse yanlışlıkla engellenmesin)
    if (SUBSCRIPTION_LAUNCH && (subscribed === null || !guard)) return null;
    const entryDates = entries.map((e) => e.createdAt);
    const start = trialStart(guard?.start, localStart ? [localStart.toISOString()] : []);
    // resumedAt yalnız yeniden hesap içindir: süre her seferinde şimdiki ana göre hesaplanır
    void resumedAt;
    return accessState({ start, entryDates, subscribed: subscribed === true, now: guard ? guardedNow(guard) : undefined });
  }, [entries, metrics, subscribed, pv, guard, localStart, resumedAt]);
}
