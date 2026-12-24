import { router, useLocalSearchParams } from 'expo-router';
import { useContentSize } from '../lib/contentWidth';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Alert,
  PanResponder,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressScale, haptic, reduceMotionNow, useScreenReader } from '../components/motion';
import { Icon } from '../components/Icon';
import { GLASS, GlassSurface } from '../components/Glass';
import { CloseButton } from '../components/NavButtons';
import { type CardHandle } from '../components/ShareCard';
import { useDamakCode } from '../lib/useDamakCode';
import { periodWord, tr } from '../i18n/tr';
import { addDays, dayKey, periodRange } from '../lib/progress';
import { shareViewSafely } from '../lib/share';
import { useEntries } from '../lib/useEntries';
import { buildWrapped } from '../lib/wrapped';
import { SlideView, THEME_BY_KIND, hexA } from '../components/WrappedSlide';
import { LOCALE } from '../i18n/lang';

const SLIDE_MS = 5500;


function capitalize(s: string) {
  return s.charAt(0).toLocaleUpperCase(LOCALE) + s.slice(1);
}

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export default function Wrapped() {
  const damakCode = useDamakCode();
  const { period, offset: offsetParam } = useLocalSearchParams<{ period?: string; offset?: string }>();
  const kind = period === 'week' ? 'week' : period === 'year' ? 'year' : 'month';
  const offset = offsetParam === '-1' ? -1 : 0;
  const pw = periodWord(kind, offset);
  const insets = useSafeAreaInsets();
  const { width, height } = useContentSize();
  const entries = useEntries();

  const [now] = useState(() => new Date()); // özet açıkken gece yarısı geçerse (31 Aralık!) dönem değişmesin
  const { start, end } = periodRange(kind, offset, now);
  const periodLabel =
    kind === 'week'
      ? `${start.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' })} – ${addDays(end, -1).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' })}`
      : kind === 'year'
        ? String(start.getFullYear())
        : capitalize(start.toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' }));

  // Gün değişince (gece yarısı) dönem yeniden hesaplansın diye anahtar gün; aralık bu anahtardan türetilir.
  const startKey = dayKey(start);
  const slides = useMemo(() => {
    if (!entries) return [];
    const s = new Date(`${startKey}T00:00:00`);
    return buildWrapped(entries, s, periodRange(kind, 0, s).end);
  }, [entries, startKey, kind]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const holdPaused = useRef(false);
  const [progress] = useState(() => new Animated.Value(0));
  const progressValue = useRef(0);
  const [enter] = useState(() => new Animated.Value(0));
  const slideRef = useRef<CardHandle>(null);
  const [finished, setFinished] = useState(false);
  const [dragY] = useState(() => new Animated.Value(0));

  // Aşağı kaydırınca kapat (Instagram hikayeleri gibi).
  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => g.dy > 12 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5,
      onPanResponderMove: (_, g) => dragY.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (g.dy > 120 || g.vy > 1.2) close();
        else Animated.spring(dragY, { toValue: 0, useNativeDriver: true }).start();
      },
      onPanResponderTerminate: () => Animated.spring(dragY, { toValue: 0, useNativeDriver: true }).start(),
    }),
  );

  // Slayt ekranın altına kadar uzanır; paylaşılan görsel (slideRef) yine tam 9:16.
  const availH = height - insets.top - 8;
  const W = Math.min(width, (availH * 9) / 16);
  const H = (W * 16) / 9;

  // Giriş animasyonu
  useEffect(() => {
    if (reduceMotionNow()) {
      enter.setValue(1);
      return;
    }
    enter.setValue(0);
    Animated.timing(enter, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [index, slides.length, enter]);

  // Otomatik ilerleme (goRef: aşağıdaki `go`nun güncel hali)
  const goRef = useRef<(i: number) => void>(() => {});
  // Ekran okuyucu açıkken slaytlar kendiliğinden geçmez (okumaya yetişilmez); kullanıcı ilerletir
  const sr = useScreenReader();
  const stopped = paused || sr;
  useEffect(() => {
    if (!slides.length || stopped) return;
    const anim = Animated.timing(progress, {
      toValue: 1,
      // Hareketi azalt açıksa slaytlar daha yavaş ilerler (okumaya zaman kalsın)
      duration: (reduceMotionNow() ? SLIDE_MS * 1.8 : SLIDE_MS) * (1 - progressValue.current),
      easing: Easing.linear,
      useNativeDriver: false,
    });
    anim.start(({ finished: done }) => {
      if (!done) return;
      if (index < slides.length - 1) goRef.current(index + 1);
      else setFinished(true); // son slayt: otomatik kapanmaz ki paylaşılabilsin
    });
    return () => {
      anim.stop();
      progress.stopAnimation((v) => (progressValue.current = v));
    };
    // `go` her render'da yeniden oluşur; zamanlayıcı yalnızca slayt/duraklatma değişince yeniden başlasın diye ref ile çağrılır.
  }, [index, stopped, slides.length, progress]);

  function go(i: number) {
    const next = Math.max(0, Math.min(slides.length - 1, i));
    // Aynı slayt (ilk slaytta geri): hiçbir şey yapma; ilerleme çubuğu sıfırlanırsa otomatik ilerleme dururdu
    if (next === index) return;
    haptic.select();
    progressValue.current = 0;
    progress.setValue(0);
    setIndex(next);
    // Ekran okuyucuya hangi slaytta olunduğunu söyle
    if (next !== index) AccessibilityInfo.announceForAccessibility(tr.wrapped.slideOf(next + 1, slides.length));
  }

  // Otomatik ilerleme her zaman güncel `go`yu çağırsın
  useEffect(() => {
    goRef.current = go;
  });

  function onTap(e: GestureResponderEvent) {
    if (e.nativeEvent.locationX < W * 0.3) go(index - 1);
    else if (index < slides.length - 1) go(index + 1);
    else close(); // son slayta dokununca çık
  }

  const sharingRef = useRef(false);
  async function share() {
    if (sharingRef.current) return;
    sharingRef.current = true;
    const wasPaused = paused;
    setPaused(true);
    // Giriş animasyonu yarıdaysa bitir; bir kare bekle ki görsel tam yakalansın.
    enter.stopAnimation();
    enter.setValue(1);
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    if ((await shareViewSafely(slideRef, 'wrapped')) === 'error') Alert.alert(tr.result.shareError);
    sharingRef.current = false;
    // Kullanıcı durdurmuştu: paylaşımdan dönünce de durmuş kalsın
    setPaused(wasPaused);
  }

  if (entries && slides.length === 0) {
    return (
      <View style={[styles.screen, { justifyContent: 'center', padding: 32 }]}>
        <Text style={styles.empty}>{tr.wrapped.empty}</Text>
        <Pressable onPress={close} style={styles.emptyBtn} accessibilityRole="button">
          <Text style={styles.emptyBtnText}>{tr.result.done}</Text>
        </Pressable>
      </View>
    );
  }
  if (!slides.length) return <View style={styles.screen} />;

  const slide = slides[Math.min(index, slides.length - 1)]; // eşitleme fincan silerse liste kısalabilir
  const theme = THEME_BY_KIND[slide.kind];
  const isLast = index >= slides.length - 1;
  const lightSlide = theme.bg === '#F1E3CF'; // açık zeminde düğme koyu olur

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]} {...pan.panHandlers}>
      <StatusBar style="light" />
      <Animated.View
        style={{
          flex: 1,
          alignSelf: 'stretch',
          alignItems: 'center',
          backgroundColor: theme.bg,
          borderTopLeftRadius: 18,
          borderTopRightRadius: 18,
          overflow: 'hidden',
          transform: [{ translateY: dragY }, { scale: dragY.interpolate({ inputRange: [0, 400], outputRange: [1, 0.85], extrapolate: 'clamp' }) }],
        }}
      >
        {/* Sadece bu görünüm kaydedilir (köşeler kare, 9:16). */}
        <View ref={slideRef} collapsable={false} style={{ width: W, height: H, backgroundColor: theme.bg }}>
          <SlideView slide={slide} theme={theme} W={W} H={H} enter={enter} periodLabel={periodLabel} kind={kind} index={index} pw={pw} code={damakCode} />
        </View>

        {/* Dokunma alanı. Ekran okuyucuda ayarlanabilir öğe: yukarı/aşağı kaydırarak slayt değişir */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onTap}
          onLongPress={() => {
            // Basılı tutunca durur, bırakınca devam eder (durdur düğmesiyle durdurulduysa bırakınca devam etmez)
            if (paused) return;
            holdPaused.current = true;
            setPaused(true);
          }}
          onPressOut={() => {
            if (!holdPaused.current) return;
            holdPaused.current = false;
            setPaused(false);
          }}
          accessibilityRole="adjustable"
          accessibilityLabel={tr.wrapped.slideOf(index + 1, slides.length)}
          accessibilityHint={tr.wrapped.a11yHint}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => {
            if (e.nativeEvent.actionName === 'increment') go(index + 1);
            else if (e.nativeEvent.actionName === 'decrement') go(index - 1);
          }}
        />

        {/* İlerleme çubukları + kapat (kaydedilmez) */}
        <View style={styles.bars} pointerEvents="none">
          {slides.map((_, i) => (
            <View key={i} style={[styles.bar, { backgroundColor: hexA(theme.fg, 0.25) }]}>
              <Animated.View
                style={{
                  height: 3,
                  backgroundColor: theme.fg,
                  width:
                    i < index
                      ? '100%'
                      : i > index
                        ? '0%'
                        : progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
                }}
              />
            </View>
          ))}
        </View>
        {/* Instagram hikayeleri gibi sağ üstte; yanında durdur/oynat (otomatik ilerleme durdurulabilsin) */}
        <View style={[styles.close, { flexDirection: 'row', gap: 10 }]}>
          {!sr ? (
            <PressScale
              onPress={() => {
                holdPaused.current = false;
                setPaused((p) => !p);
              }}
              hitSlop={10}
              scaleTo={0.9}
              style={[styles.pauseBtn, { backgroundColor: theme.bg !== '#F1E3CF' ? 'rgba(0,0,0,0.45)' : 'rgba(0,0,0,0.08)' }]}
              accessibilityRole="button"
              accessibilityLabel={paused ? tr.wrapped.play : tr.wrapped.pause}
            >
              <Icon name={paused ? 'play' : 'pause'} size={18} color={theme.fg} />
            </PressScale>
          ) : null}
          <CloseButton onPress={close} tint={theme.fg} dark={theme.bg !== '#F1E3CF'} />
        </View>
      </Animated.View>

      {/* Alt kontroller slaytın üstünde havada durur */}
      <View style={[styles.floating, { bottom: insets.bottom + 16 }]} pointerEvents="box-none">
      {index === 0 && !sr ? (
        <Text style={[styles.hint, { color: hexA(theme.fg, 0.7) }]} pointerEvents="none">
          {tr.wrapped.tapHint}
        </Text>
      ) : null}
      {/* Ekran okuyucu: önceki/sonraki kendi satırında (küçük ekranda paylaş düğmesiyle yan yana sığmıyordu) */}
      {sr ? (
        <View style={styles.navRow}>
          <PressScale onPress={() => go(index - 1)} scaleTo={0.95} style={[styles.navBtn, { borderColor: hexA(theme.fg, 0.5) }]} accessibilityRole="button" accessibilityLabel={tr.wrapped.prev} disabled={index === 0}>
            <Icon name="chevron-back" size={22} color={theme.fg} />
          </PressScale>
          <Text style={[styles.navText, { color: theme.fg }]}>{tr.wrapped.slideOf(index + 1, slides.length)}</Text>
          <PressScale onPress={() => go(index + 1)} scaleTo={0.95} style={[styles.navBtn, { borderColor: hexA(theme.fg, 0.5) }]} accessibilityRole="button" accessibilityLabel={tr.wrapped.next} disabled={isLast}>
            <Icon name="chevron-forward" size={22} color={theme.fg} />
          </PressScale>
        </View>
      ) : null}
      <View style={styles.bottomRow}>
        {/* Kapatmak için sağ üstte ✕ var; altta yalnızca son slaytta "Bitti" */}
        {isLast && finished ? (
          <PressScale onPress={close} scaleTo={0.95} style={[styles.closeBtn, styles.finishBtn]}>
            <Text style={[styles.closeBtnText, { color: '#111' }]}>{tr.wrapped.finish}</Text>
          </PressScale>
        ) : null}
        {/* iPhone iOS 26+: Liquid Glass kapsül (yazı slayt renginde); diğerlerinde açık renk kapsül */}
        <PressScale onPress={share} scaleTo={0.95} style={[styles.shareBtn, { flexShrink: 1 }, !GLASS && lightSlide && styles.shareDark, GLASS && styles.shareClear]}>
          {GLASS ? <GlassSurface style={styles.glassFill} interactive /> : null}
          <Text style={[styles.shareText, !GLASS && lightSlide && { color: '#FAF8F5' }, GLASS && { color: theme.fg }]} numberOfLines={1}>
            {tr.wrapped.share}
          </Text>
        </PressScale>
      </View>
      </View>
    </View>
  );
}

/** Türkçe büyük harfli başlık (textTransform:'uppercase' "İ"yi bozar). */
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  bars: { position: 'absolute', top: 12, left: 12, right: 12, flexDirection: 'row', gap: 4 },
  bar: { flex: 1, height: 3, borderRadius: 2, overflow: 'hidden' },
  close: { position: 'absolute', top: 22, right: 12 },
  hint: { color: '#CFC8BE', fontSize: 12, textAlign: 'center', marginBottom: 10 },
  floating: { position: 'absolute', left: 0, right: 0 },
  bottomRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 12, paddingHorizontal: 24 },
  closeBtn: {
    borderRadius: 999,
    paddingHorizontal: 24,
    minHeight: 48,
    paddingVertical: 6,
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FAF8F5',
    marginRight: 0,
  },
  finishBtn: { backgroundColor: '#D98B2B', borderColor: '#D98B2B' },
  closeBtnText: { fontSize: 16, fontWeight: '800', color: '#FAF8F5' },
  shareBtn: {
    backgroundColor: '#FAF8F5',
    borderRadius: 999,
    paddingHorizontal: 28,
    minHeight: 48,
    paddingVertical: 6,
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  shareDark: { backgroundColor: '#1E1410' },
  navRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, marginBottom: 10 },
  navText: { color: '#FAF8F5', fontSize: 14, fontWeight: '600' },
  pauseBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  navBtn: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: 'rgba(250,248,245,0.5)', alignItems: 'center', justifyContent: 'center' },
  shareClear: { backgroundColor: 'transparent' },
  glassFill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 999 },
  shareText: { fontSize: 16, fontWeight: '800', color: '#111' },
  empty: { color: '#FAF8F5', fontSize: 20, fontWeight: '700', textAlign: 'center', lineHeight: 28 },
  emptyBtn: { marginTop: 24, alignSelf: 'center', backgroundColor: '#FAF8F5', borderRadius: 999, paddingHorizontal: 28, paddingVertical: 14 },
  emptyBtnText: { fontWeight: '800', color: '#111' },
});
