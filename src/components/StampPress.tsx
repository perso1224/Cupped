import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, type StyleProp, type ViewStyle } from 'react-native';
import { newStamps, sameStamps } from '../lib/passportStamps';
import { FALL_EASE, sampled } from '../lib/sealClock';
import { loadMetrics, updateMetrics } from '../lib/storage';
import { haptic, reduceMotionNow, screenReaderNow } from './motion';

const FALL = 180;
const TOTAL = 360; // iniş 180 + oturma 180 (sonuç ekranındaki damgayla aynı)

export type StampLook = { seen: Set<string>; fresh: Set<string> };

/**
 * Pasaport her göründüğünde yeni damgaları bulur ve görüldü diye yazar. Okunana kadar null (damgalar gizli bekler).
 * keys: kazanılmış damgalar, `m:yöntem` ve `t:tip`; henüz yüklenmediyse null.
 */
export function useStampLook(keys: string[] | null, cups: number): StampLook | null {
  const [look, setLook] = useState<StampLook | null>(null);
  const id = keys?.join(' ') ?? null;
  useFocusEffect(
    useCallback(() => {
      if (id === null) return;
      const earned = id ? id.split(' ') : [];
      let alive = true;
      loadMetrics().then(({ passportSeen }) => {
        if (!alive) return;
        const fresh = newStamps(earned, passportSeen, cups);
        setLook({ seen: new Set(earned), fresh: new Set(fresh) });
        if (fresh.length) setTimeout(() => alive && haptic.medium(), reduceMotionNow() || screenReaderNow() ? 0 : FALL);
        if (!sameStamps(earned, passportSeen)) updateMetrics((m) => void (m.passportSeen = earned)).catch(() => {});
      });
      return () => {
        alive = false;
      };
    }, [id, cups]),
  );
  return look;
}

/** Kazanılmış damganın kabı: yeniyse kâğıda bir kez basar, eskiyse yerinde durur. */
export function StampPress({ id, look, style, children }: { id: string; look: StampLook | null; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const known = !!look?.seen.has(id);
  const fresh = !!look?.fresh.has(id);
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!known) return;
    if (!fresh || reduceMotionNow() || screenReaderNow()) {
      t.setValue(TOTAL);
      return;
    }
    t.setValue(0);
    const run = Animated.timing(t, { toValue: TOTAL, duration: TOTAL, easing: Easing.linear, useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [t, known, fresh]);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: t.interpolate({ inputRange: [0, 50], outputRange: [0, 1], extrapolate: 'clamp' }),
          transform: [
            { scale: t.interpolate(sampled(0, FALL, (p) => 1.6 - 0.6 * FALL_EASE(p))) },
            { scale: t.interpolate({ inputRange: [FALL, FALL + 50, TOTAL], outputRange: [1, 0.95, 1], extrapolate: 'clamp' }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}
