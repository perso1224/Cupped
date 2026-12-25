import { useNavigation } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { tr } from '../i18n/tr';
import { FALL_EASE, MUG, POUR_EASE, RING_EASE, sampled, SEAL, surfaceY, type PourVessel } from '../lib/sealClock';
import type { Method } from '../lib/types';
import { colors, fonts, isDark, themed } from '../theme';
import { MethodGlyph } from './Glyph';
import { haptic, NumberReel, reduceMotionNow, screenReaderNow } from './motion';

/**
 * Yeni fincan ekranının tek hareketi: kahve dökülür ve sayı artar, üç halka açılır, yöntem damgası basar.
 * Tek saat (0–1220 ms) native driver'da akar; dokununca `finish` hemen sona götürür.
 * "Hareketi azalt" ya da ekran okuyucu açıksa son hâl baştan görünür. Titreşim her durumda bir kez.
 */
export function useSeal(fresh: boolean, ready: boolean) {
  const [clock] = useState(() => new Animated.Value(0));
  const [done, setDone] = useState(() => !fresh || reduceMotionNow() || screenReaderNow());
  const [shown, setShown] = useState(false); // ekran geçişi bitti
  const buzzed = useRef(!fresh);
  const buzz = useCallback(() => {
    if (buzzed.current) return;
    buzzed.current = true;
    haptic.medium();
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (done) return buzz();
    if (!shown) return;
    // Titreşim damganın değdiği ana bağlı: o da native saatle ölçülür, JS yalnız haberi alır
    const beat = Animated.timing(new Animated.Value(0), { toValue: 1, duration: SEAL.stamp[1], easing: Easing.linear, useNativeDriver: true });
    const run = Animated.timing(clock, { toValue: SEAL.end, duration: SEAL.end, easing: Easing.linear, useNativeDriver: true });
    beat.start(({ finished }) => finished && buzz());
    run.start(({ finished }) => finished && setDone(true));
    return () => {
      beat.stop();
      run.stop();
    };
  }, [ready, shown, done, clock, buzz]);

  const finish = useCallback(() => setDone(true), []);
  const onShown = useCallback(() => setShown(true), []);
  return { clock, done, finish, onShown };
}

/** Ekran geçişi bitince haber verir; olay gelmezse (web, bazı Android sürümleri) en geç 700 ms sonra. */
export function ScreenShown({ onShown }: { onShown: () => void }) {
  const navigation = useNavigation();
  useEffect(() => {
    const t = setTimeout(onShown, 700);
    const off = navigation.addListener('transitionEnd' as never, ((e: { data?: { closing?: boolean } }) => {
      if (!e.data?.closing) onShown();
    }) as never);
    return () => {
      clearTimeout(t);
      off();
    };
  }, [navigation, onShown]);
  return null;
}

/** Puan: kahveyle aynı eğride artar. */
export function PourNumber({ clock, value, style }: { clock: Animated.Value; value: number; style: object }) {
  const [progress] = useState(() => clock.interpolate(sampled(SEAL.pour[0], SEAL.pour[1], POUR_EASE)));
  return <NumberReel from={0} to={value} progress={progress} style={style} />;
}

const at = (clock: Animated.Value, inputRange: number[], outputRange: number[]) => clock.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });

/**
 * Kahvenin dökülüşü. Göstergeyi kendisi çizmez: `cup(0)` boş, `cup(fraction)` dolu kabı verir; dolu kap
 * alttan yukarı açılır (iki ters kayma, native). Böylece hangi kap çizilirse çizilsin kahve onun içinde yükselir.
 * vessel: kabın ağzı ve duvarları (verilmezse ortak kupa).
 */
export function PourCup({ clock, cup, fraction, size, vessel = MUG }: { clock: Animated.Value; cup: (fraction: number) => ReactNode; fraction: number; size: number; vessel?: PourVessel }) {
  // Akış kartın üst kenarından başlar: kabın karttaki yeri ölçülür
  const [lift, setLift] = useState(0);
  const k = size / 100;
  const v = vessel;
  const end = surfaceY(v, fraction);
  const y = (p: number) => v.bottom - POUR_EASE(p) * (v.bottom - end);
  const [t0, t1] = SEAL.pour;
  const half = Math.max(...Array.from({ length: 11 }, (_, i) => v.hw(end + ((v.bottom - end) * i) / 10))) - 1;
  const fall = lift + (v.into ?? v.bottom - 2) * k;
  const coffee = isDark ? '#7A4A2A' : '#2B1A12';

  return (
    <View style={{ width: size, height: size }} onLayout={(e) => setLift(Math.max(0, e.nativeEvent.layout.y))}>
      {SEAL.rings.map((start) => (
        <Animated.View
          key={start}
          style={[
            styles.ring,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              opacity: at(clock, [start - 1, start, start + 200, start + SEAL.ringMs], [0, 0.6, 0.4, 0]),
              transform: [{ translateY: 4 * k }, { scale: clock.interpolate(sampled(start, start + SEAL.ringMs, (p) => 0.4 + 0.7 * RING_EASE(p))) }],
            },
          ]}
        />
      ))}
      {cup(0)}
      {/* Akış: üstten iner, sonunda kuyruğu da kahveye düşer */}
      <View style={[styles.stream, { top: -lift, height: fall, left: (v.cx - 1.6) * k, width: 3.2 * k }]}>
        <Animated.View
          style={{
            height: fall,
            borderRadius: 1.6 * k,
            backgroundColor: coffee,
            transform: [{ translateY: at(clock, [t0, t0 + 110, t1 - 60, t1 + 40], [-fall, 0, 0, fall]) }],
          }}
        />
      </View>
      {/* Dolu kap, kahvenin o anki yüzeyinin altında kalan kısmı kadar görünür */}
      <Animated.View style={[StyleSheet.absoluteFill, styles.window, { transform: [{ translateY: clock.interpolate(sampled(t0, t1, (p) => y(p) * k)) }] }]}>
        <Animated.View style={{ transform: [{ translateY: clock.interpolate(sampled(t0, t1, (p) => -y(p) * k)) }] }}>{cup(fraction)}</Animated.View>
      </Animated.View>
      {/* Yüzeydeki kehribar çizgi, kabın o yükseklikteki genişliğinde */}
      <Animated.View
        style={{
          position: 'absolute',
          top: 0,
          left: (v.cx - half) * k,
          width: 2 * half * k,
          height: v.band * k,
          backgroundColor: colors.accent,
          opacity: at(clock, [t0 + 60, t0 + 100], [0, 1]),
          transform: [
            { translateY: clock.interpolate(sampled(t0, t1, (p) => Math.min(y(p), v.bottom - v.band) * k)) },
            { scaleX: clock.interpolate(sampled(t0, t1, (p) => Math.max(0.1, Math.min(v.hw(y(p)), v.hw(Math.min(v.bottom, y(p) + v.band))) - 1) / half)) },
          ],
        }}
      />
      {/* Kahve durulunca buhar ve son çizim yumuşakça belirir */}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: at(clock, [...SEAL.steam], [0, 1]) }]}>{cup(fraction)}</Animated.View>
    </View>
  );
}

/** Yöntemin pasaport damgası: içinde simge ve o yöntemle kaçıncı fincan olduğu. */
export function MethodSeal({ clock, done, method, count }: { clock: Animated.Value; done: boolean; method: Method; count: number }) {
  const size = useWindowDimensions().width < 360 ? 64 : 76;
  const ink = colors.accentText;
  const c = size / 2;
  const [t0, t1] = SEAL.stamp;
  const face = (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={c} cy={c} r={c - 1.5} stroke={ink} strokeWidth={2} fill={ink} fillOpacity={isDark ? 0.12 : 0} />
        <Circle cx={c} cy={c} r={c - 6} stroke={ink} strokeWidth={0.75} fill="none" opacity={0.6} />
      </Svg>
      <MethodGlyph method={method} size={size * 0.34} color={ink} strokeWidth={1.75} />
      <Text style={[styles.sealCount, { color: ink }]} maxFontSizeMultiplier={1.1}>{count}</Text>
    </View>
  );
  return (
    <View style={{ marginLeft: 12 }} accessible accessibilityLabel={`${tr.methods[method]}, ${tr.passport.cups(count)}`}>
      {/* key: dokununca yeni görünüm kurulur. iPhone'da native saatin sürdüğü opaklık/boyut sonradan React'ten
          değişmez; aynı görünüm kalsaydı damga basmadan dokunan kişide damga görünmez kalırdı */}
      <Animated.View
        key={done ? 'still' : 'moving'}
        testID="method-seal"
        style={
          done
            ? { transform: [{ rotate: '-8deg' }] }
            : {
                opacity: at(clock, [t0, t0 + 50], [0, 1]),
                transform: [
                  { rotate: clock.interpolate({ ...sampled(t0, t1, FALL_EASE), outputRange: sampled(t0, t1, FALL_EASE).outputRange.map((p) => `${-14 + 6 * p}deg`) }) },
                  { scale: clock.interpolate(sampled(t0, t1, (p) => 1.6 - 0.6 * FALL_EASE(p))) },
                  // Değince hafifçe bastırılır, 180 ms'de oturur
                  { scale: at(clock, [t1, t1 + 50, SEAL.end], [1, 0.95, 1]) },
                ],
              }
        }
      >
        {face}
      </Animated.View>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  ring: { position: 'absolute', top: 0, left: 0, borderWidth: 2, borderColor: colors.accent },
  stream: { position: 'absolute', overflow: 'hidden' },
  window: { overflow: 'hidden' },
  sealCount: { fontFamily: fonts.heavy, fontSize: 17, lineHeight: 21 },
}));
