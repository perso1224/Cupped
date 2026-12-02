import { useEffect, useMemo, useState } from 'react';
import { accessState, SUBSCRIPTION_LAUNCH, trialStart, type Access } from './access';
import { cachedSubscribed, subscribeSubscribed } from './purchases';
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
  useEffect(() => subscribeSubscribed(setSubscribed), []);
  useEffect(() => {
    previewListeners.add(setPv);
    return () => {
      previewListeners.delete(setPv);
    };
  }, []);
  return useMemo(() => {
    if (pv) return previewAccess(pv);
    if (!entries || !metrics) return null;
    // Abonelik durumu açılışta henüz okunmadıysa bekle (kimse yanlışlıkla engellenmesin)
    if (subscribed === null && SUBSCRIPTION_LAUNCH) return null;
    const entryDates = entries.map((e) => e.createdAt);
    const start = trialStart(metrics.trialStartedAt, entryDates);
    return accessState({ start, entryDates, subscribed: subscribed === true });
  }, [entries, metrics, subscribed, pv]);
}
