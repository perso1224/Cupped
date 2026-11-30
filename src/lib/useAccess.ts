import { useEffect, useMemo, useState } from 'react';
import { accessState, trialStart, type Access } from './access';
import { cachedSubscribed, subscribeSubscribed } from './purchases';
import { useEntries } from './useEntries';
import { useMetrics } from './useMetrics';

/** Kullanıcının abonelik durumu (deneme, kurucu üye, abone, süresi dolmuş ya da kapalı). */
export function useAccess(): Access | null {
  const entries = useEntries();
  const [metrics] = useMetrics();
  const [subscribed, setSubscribed] = useState(cachedSubscribed);
  useEffect(() => subscribeSubscribed(setSubscribed), []);
  return useMemo(() => {
    if (!entries || !metrics) return null;
    const start = trialStart(metrics.trialStartedAt, entries.map((e) => e.createdAt));
    return accessState({ start, subscribed });
  }, [entries, metrics, subscribed]);
}
