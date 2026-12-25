/**
 * Ekran üstü ipuçları (yeni kullanıcıya bir kez). Dijital "hedefe kilitlenme" hissi:
 * - Ekran kararır; aydınlık pencere bir öğeden ötekine yaylanarak kayar (boyutu da değişir).
 * - Pencerenin köşelerinde nişangâh çizgileri; yerine oturunca bir kez "kilitlenir" (küçülüp oturur) ve
 *   pencerenin içinden tek bir tarama çizgisi geçer. Sonsuz döngü yok: her adımda bir kez oynar, sonra durur.
 * - Açıklama kartı süzülerek gelir; başlık hızlıca yazılır, ilerleme çubuğu adım adım dolar.
 * "Hareketi azalt" açıksa hepsi sade geçişle olur. Modal içinde çizilir (Apple'ın alt menüsü de kararır).
 */
import { useEffect, useState, type RefObject } from 'react';
import { Animated, Easing, Modal, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tr } from '../i18n/tr';
import { isWide } from '../lib/contentWidth';
import { fonts } from '../theme';
import { PressScale, haptic, reduceMotionNow } from './motion';
import { menuRect } from './TabBar';

type Measurable = { measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => void };
/** target yoksa adım menüyü gösterir. */
export type TourStep = { target?: RefObject<Measurable | null>; title: string; body: string };
type Rect = { x: number; y: number; w: number; h: number };

const PAD = 8;
const DIM = 'rgba(8,6,4,0.78)';
const AMBER = '#E39A3B';
const CREAM = '#F4E3C8';
const INK = '#17110C';
const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });
const CORNER = 18;

/** onDone(true): son adımda "İlk fincanımı ekle"; onDone(false): geçildi. */
export function Tour({ steps, onDone }: { steps: TourStep[]; onDone: (finished: boolean) => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [reduce] = useState(reduceMotionNow);
  const [i, setI] = useState(0);
  const [cardH, setCardH] = useState(210); // ölçülen kart boyu (büyük yazıda uzar; düğmeler ekran dışında kalmasın)
  const [rect, setRect] = useState<Rect | null>(null);
  const [typed, setTyped] = useState(0);
  const step = steps[i];
  const last = i === steps.length - 1;

  // Pencere konumu/boyutu (JS sürücüsü; dört düz kutu, çok hafif)
  const [box] = useState(() => ({ x: new Animated.Value(width / 2), y: new Animated.Value(height / 2), w: new Animated.Value(0), h: new Animated.Value(0) }));
  const [lock] = useState(() => new Animated.Value(1)); // köşe "kilitlenme" ölçeği
  const [scan] = useState(() => new Animated.Value(0)); // tarama çizgisi 0→1
  const [card] = useState(() => new Animated.Value(0)); // kart girişi
  const [fill] = useState(() => new Animated.Value(0)); // ilerleme çubuğu

  // Hedefi ölç (menü adımında bilinen ölçüler)
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (!step) return;
      const t = step.target?.current;
      if (!t) {
        setRect(menuRect(width, height, insets.bottom));
        return;
      }
      t.measureInWindow((x, y, w, h) =>
        setRect(w > 0 && h > 0 ? { x: x - PAD, y: y - PAD, w: w + PAD * 2, h: h + PAD * 2 } : menuRect(width, height, insets.bottom)),
      );
    });
    return () => cancelAnimationFrame(id);
  }, [step, width, height, insets.bottom]);

  // Pencere hedefe kayar; oturunca kilitlenme + tarama; kart yeniden süzülür
  useEffect(() => {
    if (!rect) return;
    const to = (v: Animated.Value, n: number) =>
      reduce
        ? Animated.timing(v, { toValue: n, duration: 0, useNativeDriver: false })
        : Animated.spring(v, { toValue: n, stiffness: 260, damping: 26, mass: 0.9, useNativeDriver: false });
    card.setValue(reduce ? 1 : 0);
    scan.setValue(0);
    lock.setValue(reduce ? 1 : 1.18);
    Animated.parallel([to(box.x, rect.x), to(box.y, rect.y), to(box.w, rect.w), to(box.h, rect.h)]).start();
    Animated.timing(fill, { toValue: (i + 1) / steps.length, duration: reduce ? 0 : 320, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    if (reduce) return;
    Animated.sequence([
      Animated.delay(170),
      Animated.parallel([
        Animated.spring(lock, { toValue: 1, stiffness: 420, damping: 18, useNativeDriver: true }),
        Animated.timing(scan, { toValue: 1, duration: 460, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.spring(card, { toValue: 1, stiffness: 300, damping: 24, useNativeDriver: true }),
      ]),
    ]).start();
  }, [rect, reduce, i, steps.length, box, lock, scan, card, fill]);

  // Başlık hızlıca yazılır (bir kez; sonra durur)
  useEffect(() => {
    const len = step?.title.length ?? 0;
    let n = reduce ? len : 0;
    const id = setInterval(() => {
      n = Math.min(len, n + 1);
      setTyped(n);
      if (n >= len) clearInterval(id);
    }, reduce ? 1 : 22);
    return () => clearInterval(id);
  }, [step, reduce]);

  if (!step) return null;
  const next = () => {
    haptic.select();
    setTyped(0);
    if (last) onDone(true);
    else setI(i + 1);
  };

  const side = !step.target && isWide(width); // Android tablet: menü solda, kart yanında
  const cardW = Math.min(360, width - 32);
  let place: { left: number; top?: number; bottom?: number } = { left: (width - cardW) / 2, top: height / 2 };
  if (rect) {
    if (side) place = { left: rect.x + rect.w + 20, top: Math.max(insets.top + 24, height / 2 - 110) };
    else {
      const below = rect.y + rect.h + 14;
      const fitsBelow = below + cardH + 12 < height - insets.bottom;
      place = {
        left: Math.max(16, Math.min(width - cardW - 16, rect.x + rect.w / 2 - cardW / 2)),
        ...(fitsBelow ? { top: below } : { bottom: Math.max(insets.bottom + 12, Math.min(height - rect.y + 14, height - insets.top - cardH - 12)) }),
      };
    }
  }
  const fromBelow = place.top !== undefined;
  const right = Animated.add(box.x, box.w);
  const bottom = Animated.add(box.y, box.h);
  const shown = step.title.slice(0, typed);

  return (
    <Modal transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => onDone(false)}>
      {/* Karartma: pencerenin çevresinde dört parça */}
      <Animated.View style={[styles.dim, { left: 0, right: 0, top: 0, height: box.y }]} />
      <Animated.View style={[styles.dim, { left: 0, right: 0, top: bottom, bottom: 0 }]} />
      <Animated.View style={[styles.dim, { left: 0, top: box.y, width: box.x, height: box.h }]} />
      <Animated.View style={[styles.dim, { left: right, right: 0, top: box.y, height: box.h }]} />

      {/* Pencere: ince çerçeve, nişangâh köşeleri ve tek geçişlik tarama çizgisi */}
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h }}>
        <View style={styles.frame} />
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: lock }] }]}>
          <View style={[styles.corner, { left: -2, top: -2, borderLeftWidth: 3, borderTopWidth: 3, borderTopLeftRadius: 10 }]} />
          <View style={[styles.corner, { right: -2, top: -2, borderRightWidth: 3, borderTopWidth: 3, borderTopRightRadius: 10 }]} />
          <View style={[styles.corner, { left: -2, bottom: -2, borderLeftWidth: 3, borderBottomWidth: 3, borderBottomLeftRadius: 10 }]} />
          <View style={[styles.corner, { right: -2, bottom: -2, borderRightWidth: 3, borderBottomWidth: 3, borderBottomRightRadius: 10 }]} />
        </Animated.View>
        {!reduce && rect ? (
          <View style={[StyleSheet.absoluteFill, { overflow: 'hidden', borderRadius: 16 }]}>
            <Animated.View
              style={[
                styles.scan,
                {
                  opacity: scan.interpolate({ inputRange: [0, 0.1, 0.85, 1], outputRange: [0, 1, 1, 0] }),
                  transform: [{ translateY: scan.interpolate({ inputRange: [0, 1], outputRange: [0, rect.h] }) }],
                },
              ]}
            />
          </View>
        ) : null}
      </Animated.View>

      {/* Açıklama kartı */}
      <Animated.View
        onLayout={(e) => setCardH(Math.round(e.nativeEvent.layout.height))}
        accessibilityViewIsModal
        style={[
          styles.card,
          { width: cardW },
          place,
          {
            opacity: card,
            transform: [
              side
                ? { translateX: card.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] }) }
                : { translateY: card.interpolate({ inputRange: [0, 1], outputRange: [fromBelow ? 14 : -14, 0] }) },
            ],
          },
        ]}
      >
        <View style={styles.headRow}>
          <Text maxFontSizeMultiplier={1.3} style={styles.count}>{`${String(i + 1).padStart(2, '0')} / ${String(steps.length).padStart(2, '0')}`}</Text>
          <View style={styles.track}>
            <Animated.View style={[styles.trackFill, { width: fill.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
          </View>
        </View>
        <Text maxFontSizeMultiplier={1.3} style={styles.title} accessibilityRole="header" accessibilityLabel={step.title}>
          {shown}
          {typed < step.title.length ? <Text style={{ color: AMBER }}>▍</Text> : null}
        </Text>
        <Text maxFontSizeMultiplier={1.3} style={styles.body}>{step.body}</Text>
        <View style={styles.row}>
          {!last ? (
            <PressScale onPress={() => onDone(false)} hitSlop={10} accessibilityRole="button">
              <Text maxFontSizeMultiplier={1.3} style={styles.skip}>{tr.tour.skip}</Text>
            </PressScale>
          ) : (
            <View />
          )}
          <PressScale onPress={next} style={styles.nextBtn} scaleTo={0.94} accessibilityRole="button" accessibilityLabel={last ? tr.tour.done : tr.tour.next}>
            <Text maxFontSizeMultiplier={1.3} style={styles.nextText}>{last ? tr.tour.done : tr.tour.next}</Text>
            <Text style={[styles.nextText, { marginLeft: 8 }]}>→</Text>
          </PressScale>
        </View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  dim: { position: 'absolute', backgroundColor: DIM },
  frame: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(244,227,200,0.35)' },
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderColor: AMBER },
  scan: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: -1,
    height: 2,
    backgroundColor: AMBER,
    shadowColor: AMBER,
    shadowOpacity: 0.9,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
  },
  card: {
    position: 'absolute',
    backgroundColor: INK,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(227,154,59,0.35)',
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  headRow: { flexDirection: 'row', alignItems: 'center' },
  count: { fontFamily: MONO, fontSize: 13, fontWeight: '700', color: AMBER, letterSpacing: 1 },
  track: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(244,227,200,0.15)', marginLeft: 12, overflow: 'hidden' },
  trackFill: { height: 3, borderRadius: 2, backgroundColor: AMBER },
  title: { fontSize: 22, fontFamily: fonts.heavy, color: CREAM, marginTop: 12, minHeight: 28 },
  body: { fontSize: 15, color: 'rgba(244,227,200,0.72)', lineHeight: 21, marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18 },
  skip: { fontFamily: MONO, fontSize: 13, fontWeight: '600', color: 'rgba(244,227,200,0.55)', letterSpacing: 0.5 },
  nextBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: AMBER, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 11 },
  nextText: { fontSize: 15, fontWeight: '800', color: INK },
});
