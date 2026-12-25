import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, PanResponder, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import { CloseButton } from './NavButtons';
import { haptic, useReducedMotion } from './motion';
import { PillButton } from './ui';
import { HOUR, LOCALE } from '../i18n/lang';
import { tr } from '../i18n/tr';
import { addShown, parseShown, pickTurnFact, turnFacts, type TurnFact } from '../lib/cupTurn';
import { GROUNDS_R, groundsFor } from '../lib/grounds';
import type { CupEntry } from '../lib/types';
import { colors, fonts, isDark, layout, themed, type } from '../theme';

const SHOWN_KEY = 'cupped.turnShown.v1'; // "Tüm verileri sil" cupped. ile başlayanları siler
const REST_MS = 1500; // kapalı fincan bu kadar bekler
const LIFTED = 0.6; // parmakla en fazla buraya kadar; gerisini bırakınca fincan kendisi yapar
const ENOUGH = 0.22; // bu kadar sürükleyip bırakmak yeter

/** open: düz duruyor · closing: dönüyor · resting: tabakta bekliyor · ready: kaldırılabilir · lifting · done: telve ve cümle */
type Phase = 'open' | 'closing' | 'resting' | 'ready' | 'lifting' | 'done';

/** Fincanı tabağına kapatıp kaldırma. Tek cümle günlükten gelir (lib/cupTurn), telve fincanın kimliğinden çizilir. */
export function CupTurn({ visible, entry, all, onClose }: { visible: boolean; entry: CupEntry; all: CupEntry[]; onClose: () => void }) {
  return (
    // backdropColor: iPhone'da içerik kapanış geçişinden önce kalkar; arkası beyaz kalırsa koyu temada ekran parlar
    <Modal visible={visible} animationType="fade" backdropColor={colors.bg} onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      {visible ? <TurnStage entry={entry} all={all} onClose={onClose} /> : null}
    </Modal>
  );
}

const fmtDate = (d: Date) => d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });
const fmtTime = (m: number) => new Date(2026, 0, 1, Math.floor(m / 60), m % 60).toLocaleTimeString(LOCALE, { hour: HOUR, minute: '2-digit' });

function TurnStage({ entry, all, onClose }: { entry: CupEntry; all: CupEntry[]; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState<Phase>('open');
  const [fact, setFact] = useState<TurnFact | null>(null);
  // Bütün hareket bu değerlerden türer ve yerel sürücüde oynar; sürüklerken React yeniden çizmez
  const [turn] = useState(() => new Animated.Value(0));
  const [lift] = useState(() => new Animated.Value(0));
  const [thud] = useState(() => new Animated.Value(0));
  const [stain] = useState(() => new Animated.Value(0));
  const [words] = useState(() => new Animated.Value(0));

  // Cümle fincan kapalıyken seçilir; okunamazsa hiç gösterilmemiş sayılır
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(SHOWN_KEY)
      .catch(() => null)
      .then((raw) => {
        if (alive) setFact((was) => was ?? pickTurnFact(entry.id, turnFacts(entry, all), parseShown(raw)));
      });
    return () => {
      alive = false;
    };
  }, [entry, all]);

  // Açılışta fincan bir kez hafifçe kıpırdar: tutulabildiği belli olsun. Dokununca ya da kapatınca önce o durdurulur;
  // yoksa gecikmesi dolunca aynı değeri kapıp dönüşü yarıda keser ve ekran "dönüyor"da kalırdı.
  const [nudge] = useState(() =>
    Animated.sequence([
      Animated.delay(700),
      Animated.timing(turn, { toValue: 0.07, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.spring(turn, { toValue: 0, speed: 14, bounciness: 10, useNativeDriver: true }),
    ]),
  );
  useEffect(() => {
    if (reduced) return;
    nudge.start();
    return () => nudge.stop();
  }, [nudge, reduced]);

  useEffect(() => {
    if (phase !== 'resting') return;
    haptic.medium();
    AccessibilityInfo.announceForAccessibility(tr.cupTurn.wait);
    if (reduced) stain.setValue(1);
    else {
      Animated.sequence([
        Animated.timing(thud, { toValue: 1, duration: 60, useNativeDriver: true }),
        Animated.spring(thud, { toValue: 0, speed: 20, bounciness: 12, useNativeDriver: true }),
      ]).start();
      Animated.timing(stain, { toValue: 1, duration: REST_MS, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    }
    const t = setTimeout(() => {
      haptic.select();
      AccessibilityInfo.announceForAccessibility(tr.cupTurn.ready);
      setPhase('ready');
    }, REST_MS);
    return () => clearTimeout(t);
  }, [phase, reduced, stain, thud]);

  const text = fact
    ? tr.cupTurn.fact(fact, { method: (m) => tr.nudge.methodNames[m], date: fmtDate, time: fmtTime })
    : null;
  const spoken = text ? `${text.line} ${text.detail}` : null;
  useEffect(() => {
    if (phase !== 'done' || !spoken || !fact) return;
    haptic.light();
    AccessibilityInfo.announceForAccessibility(spoken);
    AsyncStorage.getItem(SHOWN_KEY)
      .then((raw) => AsyncStorage.setItem(SHOWN_KEY, JSON.stringify(addShown(parseShown(raw), entry.id, fact))))
      .catch(() => {});
    if (reduced) words.setValue(1);
    else Animated.timing(words, { toValue: 1, duration: 520, delay: 180, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [phase, spoken, fact, entry.id, reduced, words]);

  function close() {
    nudge.stop();
    if (reduced) {
      turn.setValue(1);
      setPhase('resting');
      return;
    }
    setPhase('closing');
    Animated.timing(turn, { toValue: 1, duration: 520, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start(({ finished }) => {
      if (finished) setPhase('resting');
    });
  }
  function raise() {
    if (reduced) {
      lift.setValue(1);
      setPhase('done');
      return;
    }
    setPhase('lifting');
    Animated.timing(lift, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(({ finished }) => {
      if (finished) setPhase('done');
    });
  }

  // Sahne küçük telefonda ve yatayda da sığar: altta cümle ve düğmeye yer kalır
  const S = Math.max(170, Math.min(win.width - layout.screenPad * 2, win.height - insets.top - insets.bottom - 330, 380));
  const C = S * 0.62; // fincanın çizildiği kare
  const rise = S * 0.32;

  const value = phase === 'open' ? turn : phase === 'ready' ? lift : null;
  const pan = useMemo(() => {
    const at = (dy: number) => Math.max(0, Math.min(LIFTED, (-dy / rise) * LIFTED));
    const back = () => value && Animated.spring(value, { toValue: 0, speed: 14, bounciness: 6, useNativeDriver: true }).start();
    return PanResponder.create({
      onStartShouldSetPanResponder: () => !!value && !reduced,
      onMoveShouldSetPanResponder: () => !!value && !reduced,
      onPanResponderGrant: () => {
        nudge.stop();
        value?.stopAnimation();
      },
      onPanResponderMove: (_, g) => value?.setValue(at(g.dy)),
      onPanResponderRelease: (_, g) => {
        if (at(g.dy) < ENOUGH) back();
        else if (phase === 'open') close();
        else raise();
      },
      onPanResponderTerminate: back,
    });
    // close/raise yalnız sabit animasyon değerlerini ve reduced'ı okur
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, phase, rise, reduced, nudge]);

  // Kapanırken: parmakla yukarı kalkıp döner, sonra tabağa iner. Kaldırırken: yukarı çıkar, ağzı bize döner (boyu kısalır).
  const cupMove = {
    opacity: lift.interpolate({ inputRange: [0, 0.5, 0.72, 1], outputRange: [1, 1, 0, 0] }),
    transform: [
      { translateY: turn.interpolate({ inputRange: [0, 0.35, LIFTED, 0.82, 1], outputRange: [0, -rise * 0.62, -rise, -rise * 0.72, 0] }) },
      { translateY: lift.interpolate({ inputRange: [0, LIFTED, 1], outputRange: [0, -rise, -rise] }) },
      { translateY: thud.interpolate({ inputRange: [0, 1], outputRange: [0, C * 0.02] }) },
      { scaleY: thud.interpolate({ inputRange: [0, 1], outputRange: [1, 0.95] }) },
      { scaleY: lift.interpolate({ inputRange: [0, 0.3, 0.72, 1], outputRange: [1, 1, 0.45, 0.45] }) },
      { rotate: turn.interpolate({ inputRange: [0, LIFTED, 1], outputRange: ['0deg', '138deg', '180deg'] }) },
    ],
  };
  // Fincanın içi: yan bakıştaki ağız çizgisinden başlar, açılarak tam daire olur
  const D = S * 0.95;
  const mouth = (C * 0.58) / (D * 0.79); // ağız dairesi, çizim karesinin 0,79'u
  const insideMove = {
    opacity: lift.interpolate({ inputRange: [0, 0.3, 0.36, 1], outputRange: [0, 0, 1, 1] }),
    transform: [
      { translateY: lift.interpolate({ inputRange: [0, 0.3, LIFTED, 1], outputRange: [S * 0.2 + C * 0.25, S * 0.2 + C * 0.25 - rise / 2, S * 0.2 + C * 0.15 - rise, 0] }) },
      { scaleX: lift.interpolate({ inputRange: [0, LIFTED, 1], outputRange: [mouth, mouth, 1] }) },
      { scaleY: lift.interpolate({ inputRange: [0, 0.3, LIFTED, 1], outputRange: [0.03, 0.03, mouth * 0.45, 1] }) },
    ],
  };
  // Üstten görünen kulp, yandaki kaybolurken gelir (aynı anda iki kulp görünmesin)
  const handleMove = { opacity: lift.interpolate({ inputRange: [0, 0.7, 0.9, 1], outputRange: [0, 0, 1, 1] }) };
  const saucerMove = {
    opacity: lift.interpolate({ inputRange: [0, 0.55, 0.9, 1], outputRange: [1, 1, 0, 0] }),
    transform: [{ translateY: thud.interpolate({ inputRange: [0, 1], outputRange: [0, C * 0.02] }) }],
  };
  const stainMove = {
    opacity: stain,
    transform: [{ scaleX: stain.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }],
  };
  const wordsMove = { opacity: words, transform: [{ translateY: words.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] };

  const t = tr.cupTurn;
  const hint = phase === 'open' || phase === 'closing' ? (reduced ? t.hintButton : t.hint) : phase === 'resting' ? t.wait : t.ready;
  const waiting = phase === 'closing' || phase === 'resting' || phase === 'lifting';
  const lifted = phase === 'lifting' || phase === 'done';
  const cupTop = S * 0.7 - C / 2;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]} accessibilityViewIsModal>
      <View style={styles.top}>
        <CloseButton onPress={onClose} />
      </View>
      <View style={styles.middle}>
        {/* Çizim ekran okuyucuya kapalı: aynı işi alttaki düğme yapar */}
        <View
          testID="cup-stage"
          style={{ width: S, height: S }}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          {...pan.panHandlers}
        >
          <Animated.View pointerEvents="none" style={[styles.abs, { left: S * 0.1, top: S * 0.7 + C * 0.25 - S * 0.04 }, saucerMove]}>
            <Saucer width={S * 0.8} />
            <Animated.View style={[styles.abs, { left: 0, top: 0 }, stainMove]}>
              <Svg width={S * 0.8} height={S * 0.16} viewBox="0 0 100 20">
                <Path d="M25 5.6 Q30 7.8 38 7 T53 7.4 T67 6.8 T75 5.6 Z" fill={cupInk.coffee} />
              </Svg>
            </Animated.View>
          </Animated.View>
          <Animated.View pointerEvents="none" renderToHardwareTextureAndroid style={[styles.abs, { left: (S - C) / 2, top: cupTop }, cupMove]}>
            <SideCup size={C} />
          </Animated.View>
          <Animated.View pointerEvents="none" renderToHardwareTextureAndroid style={[styles.abs, { left: (S - D) / 2, top: (S - D) / 2 }, insideMove]}>
            <Animated.View style={[styles.abs, handleMove]}>
              <Svg width={D} height={D} viewBox="-10 -10 220 220">
                <Path d="M22 88 C-2 84 -2 116 22 112" stroke={cupInk.line} strokeWidth={13} fill="none" strokeLinecap="round" />
                <Path d="M22 88 C-2 84 -2 116 22 112" stroke={cupInk.cup} strokeWidth={8} fill="none" strokeLinecap="round" />
              </Svg>
            </Animated.View>
            {/* Kutu: daire kulpun üstünde çizilsin (webde konumlu kardeş, sıradan bağımsız üste çıkıyor) */}
            <View>
              <CupInside id={entry.id} size={D} />
            </View>
          </Animated.View>
        </View>
        <ScrollView style={styles.words} contentContainerStyle={styles.wordsIn} alwaysBounceVertical={false}>
          {phase === 'done' && text ? (
            <Animated.View style={wordsMove}>
              <Text style={styles.kicker}>{t.kicker}</Text>
              <Text style={styles.line} accessibilityRole="header">{text.line}</Text>
              <Text style={styles.detail}>{text.detail}</Text>
            </Animated.View>
          ) : lifted ? null : (
            <Text style={styles.hint}>{hint}</Text>
          )}
        </ScrollView>
      </View>
      {phase === 'done' ? (
        <PillButton label={tr.result.done} onPress={onClose} />
      ) : (
        <PillButton label={phase === 'open' || phase === 'closing' ? t.close : t.lift} variant="light" onPress={phase === 'open' ? close : raise} disabled={waiting} />
      )}
    </View>
  );
}

/** Porselen iki temada da açık renk: telve her zaman aynı görünür. */
const cupInk = themed(() => ({
  line: isDark ? '#6B5240' : '#2B1A12',
  cup: isDark ? '#EADFCF' : '#FFFDF9',
  shade: isDark ? '#D6C7B2' : '#EFE6D9',
  coffee: '#3A2114',
}));

/** Yandan fincan: uygulamanın kendi fincanı (CupGauge) ile aynı gövde. Gövdenin ortası karenin ortasında. */
function SideCup({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 7 100 100">
      <Path d="M76.6 41 C91 39 93.5 63 74.2 62.5" stroke={cupInk.line} strokeWidth={8} fill="none" strokeLinecap="round" />
      <Path d="M76.6 41 C91 39 93.5 63 74.2 62.5" stroke={cupInk.cup} strokeWidth={4} fill="none" strokeLinecap="round" />
      <Path d="M22 32 H78 L73 74 Q72 82 64 82 H36 Q28 82 27 74 Z" fill={cupInk.cup} stroke={cupInk.line} strokeWidth={2.4} strokeLinejoin="round" />
      <Path d="M66 34 H76 L71.4 73 Q70.6 79.6 64 80 H58 Q63 76 63.6 70 Z" fill={cupInk.shade} />
      <Path d="M24 40.5 H76" stroke={colors.accent} strokeWidth={2} />
    </Svg>
  );
}

function Saucer({ width }: { width: number }) {
  return (
    <Svg width={width} height={width * 0.2} viewBox="0 0 100 20">
      <Path d="M3 7 Q3 5 6 5 H94 Q97 5 97 7 Q93 15 78 15 H22 Q7 15 3 7 Z" fill={cupInk.cup} stroke={cupInk.line} strokeWidth={1.9} strokeLinejoin="round" />
      <Path d="M12 11.5 Q16 13.6 24 13.6 H76 Q84 13.6 88 11.5 Z" fill={cupInk.shade} />
    </Svg>
  );
}

/** Üstten bakış: ağız, iç duvar, telve. */
function CupInside({ id, size }: { id: string; size: number }) {
  const g = useMemo(() => groundsFor(id), [id]);
  return (
    <Svg width={size} height={size} viewBox="-10 -10 220 220">
      <Circle cx={100} cy={100} r={85} fill={cupInk.cup} stroke={cupInk.line} strokeWidth={3} />
      <Circle cx={100} cy={100} r={GROUNDS_R} fill={cupInk.shade} />
      <Ellipse cx={100} cy={104} rx={62} ry={60} fill={cupInk.cup} opacity={0.7} />
      <Path d={g.film} fill="#8A5A36" fillOpacity={0.62} stroke="#5E3920" strokeOpacity={0.5} strokeWidth={1.2} />
      <Path d={g.runs} fill="#5E3920" fillOpacity={0.85} />
      <Path d={g.mid} fill="#5E3920" fillOpacity={0.78} />
      <Path d={g.channels} fill={cupInk.cup} fillOpacity={0.82} />
      <Path d={g.sludge} fill={cupInk.coffee} fillOpacity={0.94} />
      <Path d={g.specks} fill={cupInk.coffee} />
      <Circle cx={100} cy={100} r={GROUNDS_R} fill="none" stroke={colors.accent} strokeWidth={1.8} />
    </Svg>
  );
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: layout.screenPad },
  top: { flexDirection: 'row' },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  abs: { position: 'absolute' },
  words: { flexGrow: 0, minHeight: 130, maxWidth: 420, alignSelf: 'center', width: '100%', marginTop: 20 },
  wordsIn: { paddingBottom: 8 },
  hint: { ...type.subhead, textAlign: 'center' },
  kicker: { ...type.footnote, textAlign: 'center' },
  line: { fontSize: 25, lineHeight: 32, fontFamily: fonts.display, color: colors.text, textAlign: 'center', marginTop: 6 },
  detail: { ...type.subhead, textAlign: 'center', marginTop: 6 },
}));
