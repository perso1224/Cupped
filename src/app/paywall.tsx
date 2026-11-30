import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Easing, Linking, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Icon, type IconName } from '../components/Icon';
import { haptic, PressScale, useReducedMotion } from '../components/motion';
import { CloseButton, goBack } from '../components/NavButtons';
import { tr } from '../i18n/tr';
import { PAYWALL_PREVIEW } from '../lib/access';
import { CONTENT_MAX } from '../lib/contentWidth';
import { computePalateTypeId, getPalateType } from '../lib/palate';
import { currentStreak } from '../lib/progress';
import { buy, loadPlans, restorePurchases, type Plan, type PlanId } from '../lib/purchases';
import { useEntries } from '../lib/useEntries';
import { useProfile } from '../lib/useProfile';
import { fonts } from '../theme';

const TERMS_URL = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
const PRIVACY_URL = 'https://perso1224.github.io/Cupped/gizlilik.html';

/**
 * Premium sayfasının kendi paleti: iki temada da koyu espresso zemin, krema altını vurgu.
 * Uygulamanın kehribarından türetildi; yalnızca bu sayfada ve premium işaretlerinde kullanılır.
 */
const P = {
  bg: '#120D0A',
  glow: '#C8822E',
  gold: '#E6BE7E',
  goldDeep: '#B9853F',
  cream: '#F6EBDD',
  muted: 'rgba(246,235,221,0.62)',
  faint: 'rgba(246,235,221,0.38)',
  line: 'rgba(230,190,126,0.22)',
  surface: 'rgba(246,235,221,0.05)',
  surfaceOn: 'rgba(230,190,126,0.10)',
  ink: '#1A120C',
};

/** Satın alma bu sürümde yokken tasarımı göstermek için örnek fiyatlar (mağaza fiyatı gelince kullanılmaz). */
const PREVIEW_PLANS: Plan[] = [
  { id: 'annual', price: '499,99 TL', perMonth: '41,67 TL' },
  { id: 'monthly', price: '79,99 TL', perMonth: null },
];

/** Logodaki halkalar, krema altını: sayfanın arkasında yavaşça döner ve nefes alır. */
function Rings({ size }: { size: number }) {
  const reduce = useReducedMotion();
  const spin = useState(() => new Animated.Value(0))[0];
  const breathe = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    if (reduce) return;
    const a = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 90000, easing: Easing.linear, useNativeDriver: true }));
    const b = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, { toValue: 1, duration: 4200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(breathe, { toValue: 0, duration: 4200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    a.start();
    b.start();
    return () => {
      a.stop();
      b.stop();
    };
  }, [reduce, spin, breathe]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const opacity = breathe.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0.9] });
  const scale = breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.03] });
  return (
    <Animated.View pointerEvents="none" style={{ width: size, height: size, opacity, transform: [{ rotate }, { scale }] }}>
      <Svg width={size} height={size} viewBox="0 0 1000 1000">
        <Defs>
          <LinearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={P.gold} stopOpacity="0.95" />
            <Stop offset="0.5" stopColor={P.goldDeep} stopOpacity="0.35" />
            <Stop offset="1" stopColor={P.gold} stopOpacity="0.8" />
          </LinearGradient>
        </Defs>
        <Circle cx={500} cy={500} r={470} stroke="url(#ring)" strokeWidth={6} fill="none" />
        <Circle cx={518} cy={500} r={365} stroke="url(#ring)" strokeWidth={5} fill="none" />
        <Circle cx={518} cy={500} r={258} stroke="url(#ring)" strokeWidth={4} fill="none" />
        <Circle cx={500} cy={500} r={22} fill={P.gold} />
      </Svg>
    </Animated.View>
  );
}

/** Arka plandaki sıcak parıltı (üstte kehribar, aşağı doğru espresso). */
function Glow({ width, height }: { width: number; height: number }) {
  return (
    <Svg pointerEvents="none" width={width} height={height} style={StyleSheet.absoluteFill}>
      <Defs>
        <RadialGradient id="g" cx="50%" cy="18%" rx="75%" ry="45%">
          <Stop offset="0" stopColor={P.glow} stopOpacity="0.38" />
          <Stop offset="1" stopColor={P.bg} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={width} height={height} fill="url(#g)" />
    </Svg>
  );
}

/** Altın degrade ana düğme. */
function GoldButton({ label, onPress, disabled, busy }: { label: string; onPress: () => void; disabled?: boolean; busy?: boolean }) {
  return (
    <PressScale onPress={onPress} disabled={disabled} scaleTo={0.97} accessibilityRole="button" accessibilityLabel={label} style={[styles.cta, disabled && { opacity: 0.6 }]}>
      <Svg pointerEvents="none" width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="btn" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#F2D29B" />
            <Stop offset="1" stopColor={P.goldDeep} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width="100%" height="100%" rx={28} fill="url(#btn)" />
      </Svg>
      {busy ? <ActivityIndicator color={P.ink} /> : <Text style={styles.ctaText}>{label}</Text>}
    </PressScale>
  );
}

/** Satın alma sonrası: sade üyelik kartı belirir (konfeti yok). */
function Welcome({ name, onDone }: { name: string; onDone: () => void }) {
  const t = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [t]);
  const since = new Date().toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
  return (
    <View style={styles.welcome}>
      <Animated.View
        style={[
          styles.card,
          { opacity: t, transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }, { scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] },
        ]}
      >
        <View style={styles.cardRings}>
          <Rings size={220} />
        </View>
        <Text style={styles.cardKicker}>{tr.premium.name.toLocaleUpperCase('tr-TR')}</Text>
        <View style={{ flex: 1 }} />
        <Text style={styles.cardName} numberOfLines={1}>{name}</Text>
        <Text style={styles.cardSince}>{tr.premium.memberSince(since)}</Text>
      </Animated.View>
      <Text style={styles.welcomeTitle}>{tr.premium.welcomeTitle}</Text>
      <Text style={styles.welcomeBody}>{tr.premium.welcomeBody}</Text>
      <View style={{ width: '100%', marginTop: 28 }}>
        <GoldButton label={tr.premium.continue} onPress={onDone} />
      </View>
    </View>
  );
}

/** Cupped Premium abonelik sayfası. Deneme bitince yeni fincan eklerken de buraya gelinir. */
export default function Paywall() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const entries = useEntries();
  const profile = useProfile();
  // undefined = yükleniyor, null = bu sürümde satın alma yok
  const [plans, setPlans] = useState<Plan[] | null | undefined>(undefined);
  const [selected, setSelected] = useState<PlanId>('annual');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    loadPlans().then(setPlans).catch(() => setPlans(null));
  }, []);

  // Kullanıcının kendi yolculuğu: "12 fincan · 5 günlük seri · Yulaf Sütü Diplomatı"
  const journey = useMemo(() => {
    if (!entries?.length) return null;
    const parts = [tr.premium.cups(entries.length)];
    const s = currentStreak(entries);
    if (s > 1) parts.push(tr.premium.streak(s));
    parts.push(getPalateType(computePalateTypeId(entries)).name);
    return parts.join('  ·  ');
  }, [entries]);

  const shown = plans ?? (plans === null && PAYWALL_PREVIEW ? PREVIEW_PLANS : null);
  const live = !!plans;

  async function purchase() {
    if (!live) return Alert.alert(tr.premium.soon);
    setBusy(true);
    const r = await buy(selected).catch(() => 'error' as const);
    setBusy(false);
    if (r === 'ok') {
      haptic.success();
      setDone(true);
    } else if (r === 'error') Alert.alert(tr.premium.error);
    else if (r === 'unavailable') Alert.alert(tr.premium.soon);
  }

  async function restore() {
    setBusy(true);
    const r = await restorePurchases().catch(() => false);
    setBusy(false);
    if (r === null) Alert.alert(tr.premium.soon);
    else if (r) {
      haptic.success();
      setDone(true);
    } else Alert.alert(tr.premium.restoreNone);
  }

  const topPad = (Platform.OS === 'android' ? insets.top : 0) + 16;
  const boxW = Math.min(width, CONTENT_MAX);
  const side = 24 + Math.max(0, (width - CONTENT_MAX) / 2);

  return (
    <View style={{ flex: 1, backgroundColor: P.bg }}>
      <StatusBar style="light" />
      <Glow width={width} height={height} />
      {done ? (
        <View style={{ flex: 1, paddingTop: topPad, paddingHorizontal: side, paddingBottom: insets.bottom + 24 }}>
          <Welcome name={profile?.nickname?.trim() || tr.premium.memberFallback} onDone={goBack} />
        </View>
      ) : (
        <>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: topPad, paddingHorizontal: side, paddingBottom: 150 + insets.bottom }}>
            <View style={styles.close}>
              <CloseButton onPress={goBack} dark />
            </View>

            <View style={styles.hero}>
              <View style={styles.heroRings}>
                <Rings size={Math.min(boxW * 0.62, 260)} />
              </View>
              <Text style={styles.kicker}>{tr.premium.name.toLocaleUpperCase('tr-TR')}</Text>
              <Text accessibilityRole="header" style={styles.title}>{tr.premium.headline}</Text>
              <Text style={styles.sub}>{tr.premium.sub}</Text>
              {journey ? (
                <View style={styles.journey}>
                  <Text style={styles.journeyText}>{journey}</Text>
                </View>
              ) : null}
            </View>

            <View style={styles.features}>
              {tr.premium.features.map(([icon, h, b], i) => (
                <View key={h} style={[styles.feature, i > 0 && styles.featureLine]}>
                  <View style={styles.featureIcon}>
                    <Icon name={icon as IconName} size={18} color={P.gold} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.featureTitle}>{h}</Text>
                    <Text style={styles.featureBody}>{b}</Text>
                  </View>
                </View>
              ))}
            </View>

            {shown === null ? (
              <ActivityIndicator style={{ marginVertical: 24 }} color={P.gold} />
            ) : (
              <View style={{ gap: 12 }}>
                {shown.map((p) => {
                  const on = p.id === selected;
                  return (
                    <PressScale
                      key={p.id}
                      scaleTo={0.98}
                      onPress={() => {
                        haptic.select();
                        setSelected(p.id);
                      }}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on }}
                      style={[styles.plan, on && styles.planOn]}
                    >
                      <View style={[styles.radio, on && styles.radioOn]}>{on ? <View style={styles.radioDot} /> : null}</View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.planName}>{p.id === 'annual' ? tr.premium.annual : tr.premium.monthly}</Text>
                        <Text style={styles.planSub}>{p.perMonth ? tr.premium.perMonth(p.perMonth) : tr.premium.flexible}</Text>
                      </View>
                      <Text style={styles.planPrice}>{p.price}</Text>
                      {p.id === 'annual' ? (
                        <View style={styles.badge}>
                          <Text style={styles.badgeText}>{tr.premium.best}</Text>
                        </View>
                      ) : null}
                    </PressScale>
                  );
                })}
                {!live ? <Text style={styles.previewNote}>{tr.premium.previewNote}</Text> : null}
              </View>
            )}

            <PressScale onPress={restore} hitSlop={8} scaleTo={0.95} accessibilityRole="button" style={{ alignSelf: 'center', marginTop: 22 }}>
              <Text style={styles.restore}>{tr.premium.restore}</Text>
            </PressScale>
            <Text style={styles.legal}>{tr.premium.legal}</Text>
            <View style={styles.legalLinks}>
              <Text style={styles.legalLink} onPress={() => Linking.openURL(TERMS_URL).catch(() => {})} accessibilityRole="link">
                {tr.premium.terms}
              </Text>
              <Text style={styles.legalLink} onPress={() => Linking.openURL(PRIVACY_URL).catch(() => {})} accessibilityRole="link">
                {tr.premium.privacy}
              </Text>
            </View>
          </ScrollView>

          {/* Altta sabit: ana düğme, sayfa kaysa da görünür */}
          <View style={[styles.footer, { paddingBottom: insets.bottom + 14, paddingHorizontal: side }]}>
            <GoldButton label={tr.premium.cta} onPress={purchase} disabled={busy} busy={busy} />
            <Text style={styles.cancelNote}>{tr.premium.cancelAnytime}</Text>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  close: { alignItems: 'flex-end', zIndex: 2 },
  hero: { alignItems: 'center', paddingTop: 36 },
  heroRings: { position: 'absolute', top: -30, alignItems: 'center' },
  kicker: { fontSize: 12, fontWeight: '700', letterSpacing: 3, color: P.gold, marginTop: 92 },
  title: { fontFamily: fonts.display, fontSize: 34, lineHeight: 40, color: P.cream, textAlign: 'center', marginTop: 12 },
  sub: { fontSize: 16, color: P.muted, textAlign: 'center', marginTop: 10 },
  journey: { marginTop: 18, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, borderColor: P.line, backgroundColor: P.surface },
  journeyText: { fontSize: 13, fontWeight: '600', color: P.gold, textAlign: 'center' },
  features: { marginTop: 32, marginBottom: 28, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, borderColor: P.line, backgroundColor: P.surface, paddingHorizontal: 16 },
  feature: { flexDirection: 'row', gap: 14, alignItems: 'center', paddingVertical: 14 },
  featureLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: P.line },
  featureIcon: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: P.line, alignItems: 'center', justifyContent: 'center' },
  featureTitle: { fontSize: 16, fontWeight: '700', color: P.cream },
  featureBody: { fontSize: 13, lineHeight: 18, color: P.muted, marginTop: 2 },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 18,
    paddingVertical: 18,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: P.line,
    backgroundColor: P.surface,
  },
  planOn: { borderColor: P.gold, borderWidth: 1.5, backgroundColor: P.surfaceOn },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: P.faint, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: P.gold },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: P.gold },
  planName: { fontSize: 17, fontWeight: '700', color: P.cream },
  planSub: { fontSize: 13, color: P.muted, marginTop: 2 },
  planPrice: { fontFamily: fonts.semibold, fontSize: 18, color: P.cream },
  badge: { position: 'absolute', top: -11, right: 18, backgroundColor: P.gold, borderRadius: 10, paddingHorizontal: 9, paddingVertical: 3 },
  badgeText: { fontSize: 11, fontWeight: '800', color: P.ink, letterSpacing: 0.3 },
  previewNote: { fontSize: 12, color: P.faint, textAlign: 'center', marginTop: 2 },
  restore: { fontSize: 15, fontWeight: '600', color: P.gold },
  legal: { fontSize: 12, lineHeight: 17, color: P.faint, textAlign: 'center', marginTop: 22 },
  legalLinks: { flexDirection: 'row', justifyContent: 'center', gap: 22, marginTop: 10 },
  legalLink: { fontSize: 12, color: P.muted, textDecorationLine: 'underline' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 14, backgroundColor: P.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: P.line },
  cta: { height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  ctaText: { fontSize: 17, fontWeight: '800', color: P.ink, letterSpacing: 0.2 },
  cancelNote: { fontSize: 12, color: P.faint, textAlign: 'center', marginTop: 8 },
  welcome: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: {
    width: '100%',
    maxWidth: 360,
    aspectRatio: 1.586,
    borderRadius: 24,
    padding: 22,
    overflow: 'hidden',
    backgroundColor: '#1C140F',
    borderWidth: 1,
    borderColor: P.line,
  },
  cardRings: { position: 'absolute', right: -60, top: -40 },
  cardKicker: { fontSize: 11, fontWeight: '700', letterSpacing: 3, color: P.gold },
  cardName: { fontFamily: fonts.display, fontSize: 26, color: P.cream },
  cardSince: { fontSize: 13, color: P.muted, marginTop: 4 },
  welcomeTitle: { fontFamily: fonts.display, fontSize: 28, color: P.cream, textAlign: 'center', marginTop: 32 },
  welcomeBody: { fontSize: 16, lineHeight: 22, color: P.muted, textAlign: 'center', marginTop: 10 },
});
