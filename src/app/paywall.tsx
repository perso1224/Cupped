import { Redirect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Image, Linking, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bean } from '../components/coffee';
import { Icon, type IconName } from '../components/Icon';
import { CountUp, haptic, PressScale, reduceMotionNow } from '../components/motion';
import { CloseButton, goBack } from '../components/NavButtons';
import { tr } from '../i18n/tr';
import { cupDate } from '../lib/cupDay';
import { PAYWALL_ENABLED, PAYWALL_PREVIEW } from '../lib/access';
import { CONTENT_MAX } from '../lib/contentWidth';
import { computePalateTypeId, getPalateType } from '../lib/palate';
import { addDays, currentStreak, dayKey, startOfDay } from '../lib/progress';
import { buy, loadPlans, purchasesAvailable, restorePurchases, type Plan, type PlanId } from '../lib/purchases';
import { thumbUrl } from '../lib/storage';
import type { CupEntry } from '../lib/types';
import { useEntries } from '../lib/useEntries';
import { useProfile } from '../lib/useProfile';
import { fonts } from '../theme';
import { LOCALE } from '../i18n/lang';

import { PRIVACY_URL, TERMS_URL as BRAND_TERMS_URL } from '../config/brand';
// iOS: Apple'ın standart lisans sözleşmesi (EULA); Android: kendi koşullarımız (docs/kosullar.html)
const TERMS_URL = Platform.OS === 'ios' ? 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/' : BRAND_TERMS_URL;

/** Satın alma bu sürümde yokken tasarımı göstermek için örnek fiyatlar (mağaza fiyatı gelince kullanılmaz). */
const PREVIEW_PLANS: Plan[] = [
  { id: 'annual', price: '499,99 TL', perMonth: '41,67 TL' },
  { id: 'monthly', price: '79,99 TL', perMonth: null },
];

/** Premium paleti: iki temada da koyu espresso zemin, krema altını vurgu (yalnız bu sayfa). */
const P = {
  bg: '#120D0A',
  card: '#1C1510',
  gold: '#E6BE7E',
  goldSoft: 'rgba(230,190,126,0.14)',
  cream: '#F6EBDD',
  muted: 'rgba(246,235,221,0.62)',
  faint: 'rgba(246,235,221,0.55)', // küçük yazılarda da ≥4.5:1
  line: 'rgba(230,190,126,0.2)',
  empty: 'rgba(246,235,221,0.07)',
  ink: '#1A120C',
};

const WEEKS = 4;

type Cell = { key: string; best: CupEntry | null; order: number };

/** Son 4 haftanın duvarı; dolu günler kahve eklenme sırasıyla numaralanır (animasyon bu sırayla oynar). */
function recentWall(entries: CupEntry[], today: Date): Cell[] {
  const best = new Map<string, CupEntry>();
  for (const e of entries) {
    const k = dayKey(cupDate(e));
    const cur = best.get(k);
    if (!cur || e.score > cur.score) best.set(k, e);
  }
  const start = addDays(startOfDay(today), -(WEEKS * 7 - 1));
  let n = 0;
  return Array.from({ length: WEEKS * 7 }, (_, i) => {
    const key = dayKey(addDays(start, i));
    const b = best.get(key) ?? null;
    return { key, best: b, order: b ? n++ : -1 };
  });
}

/** Fincanı olmayan biri için örnek duvar (aynı animasyon). */
const SAMPLE = [0, 1, 2, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15, 16, 18, 19, 20, 21, 22, 23, 24];

/** Duvarın bir günü: sırası gelince yaylanarak dolar, sonra durur. */
function WallCell({ size, cell, sample, delay }: { size: number; cell: Cell; sample: boolean; delay: number }) {
  const filled = sample || !!cell.best;
  const [t] = useState(() => new Animated.Value(!filled || reduceMotionNow() ? 1 : 0));
  useEffect(() => {
    if (!filled || reduceMotionNow()) return;
    Animated.spring(t, { toValue: 1, delay, speed: 14, bounciness: 9, useNativeDriver: true }).start();
  }, [t, filled, delay]);
  const base = { width: size, height: size, borderRadius: size * 0.24 };
  if (!filled) return <View style={[base, { backgroundColor: P.empty }]} />;
  const uri = cell.best?.photoUri ? thumbUrl(cell.best.photoUri) : null;
  const score = cell.best?.score ?? 70;
  return (
    <Animated.View style={[base, { opacity: t, transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }]}>
      {uri ? (
        <Image source={{ uri }} style={[base, { position: 'absolute' }]} resizeMode="cover" />
      ) : (
        <View style={[base, { position: 'absolute', backgroundColor: P.gold, opacity: score >= 80 ? 1 : score >= 60 ? 0.68 : 0.4 }]} />
      )}
    </Animated.View>
  );
}

/** Son fincan fotoğrafları: masaya bırakılan fotoğraflar gibi hafif açıyla düşer ve yerine oturur. */
function PhotoStack({ uris }: { uris: string[] }) {
  const angles = [-7, 4, -2];
  return (
    <View style={styles.photos}>
      {uris.map((uri, i) => (
        <DroppedPhoto key={uri} uri={uri} angle={angles[i] ?? 0} index={i} count={uris.length} />
      ))}
    </View>
  );
}

function DroppedPhoto({ uri, angle, index, count }: { uri: string; angle: number; index: number; count: number }) {
  const [t] = useState(() => new Animated.Value(reduceMotionNow() ? 1 : 0));
  useEffect(() => {
    if (reduceMotionNow()) return;
    Animated.spring(t, { toValue: 1, delay: 120 + index * 140, speed: 10, bounciness: 7, useNativeDriver: true }).start();
  }, [t, index]);
  const offset = (index - (count - 1) / 2) * 62;
  return (
    <Animated.View
      style={[
        styles.photo,
        {
          opacity: t.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
          transform: [
            { translateX: offset },
            { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [-60, 0] }) },
            { rotate: t.interpolate({ inputRange: [0, 1], outputRange: [`${angle * 2.5}deg`, `${angle}deg`] }) },
            { scale: t.interpolate({ inputRange: [0, 1], outputRange: [1.15, 1] }) },
          ],
        },
      ]}
    >
      <Image source={{ uri }} style={styles.photoImg} resizeMode="cover" />
    </Animated.View>
  );
}

/** Plan kartı: seçilince yumuşakça yaylanır. */
function PlanCard({ plan, on, onPress }: { plan: Plan; on: boolean; onPress: () => void }) {
  const [s] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!on || reduceMotionNow()) return;
    s.setValue(0.97);
    Animated.spring(s, { toValue: 1, speed: 16, bounciness: 12, useNativeDriver: true }).start();
  }, [on, s]);
  return (
    <Animated.View style={{ transform: [{ scale: s }] }}>
      <PressScale scaleTo={0.98} onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected: on, checked: on }} style={[styles.plan, on && styles.planOn]}>
        <View style={[styles.radio, on && styles.radioOn]}>{on ? <View style={styles.radioDot} /> : null}</View>
        <View style={{ flex: 1 }}>
          <Text style={styles.planName}>{plan.id === 'annual' ? tr.premium.annual : tr.premium.monthly}</Text>
          <Text style={styles.planSub}>{plan.perMonth ? tr.premium.perMonth(plan.perMonth) : tr.premium.flexible}</Text>
        </View>
        <Text style={styles.planPrice}>{plan.price}</Text>
        {plan.id === 'annual' ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{tr.premium.best}</Text>
          </View>
        ) : null}
      </PressScale>
    </Animated.View>
  );
}

/** Krema altını ana düğme. */
function GoldButton({ label, onPress, busy }: { label: string; onPress: () => void; busy?: boolean }) {
  return (
    <PressScale onPress={onPress} disabled={busy} scaleTo={0.97} accessibilityRole="button" accessibilityLabel={label} style={styles.cta}>
      {busy ? <ActivityIndicator color={P.ink} /> : <Text style={styles.ctaText}>{label}</Text>}
    </PressScale>
  );
}

/** Satın alma sonrası: üyelik kartı bir kez belirir. */
function Welcome({ name, onDone }: { name: string; onDone: () => void }) {
  const [t] = useState(() => new Animated.Value(reduceMotionNow() ? 1 : 0));
  useEffect(() => {
    if (reduceMotionNow()) return;
    Animated.spring(t, { toValue: 1, speed: 8, bounciness: 6, useNativeDriver: true }).start();
  }, [t]);
  const since = new Date().toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' });
  return (
    <View style={styles.welcome}>
      <Animated.View
        style={[styles.card, { opacity: t, transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }, { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['-4deg', '0deg'] }) }] }]}
      >
        <Text style={styles.cardKicker}>{tr.premium.name}</Text>
        <View style={{ flex: 1 }} />
        <Text style={styles.cardName} numberOfLines={1}>{name}</Text>
        <Text style={styles.cardSince}>{tr.premium.memberSince(since)}</Text>
      </Animated.View>
      <Text style={styles.welcomeTitle}>{tr.premium.welcomeTitle}</Text>
      <Text style={styles.welcomeBody}>{tr.premium.welcomeBody}</Text>
      <View style={{ marginTop: 28, alignSelf: 'stretch' }}>
        <GoldButton label={tr.premium.continue} onPress={onDone} />
      </View>
    </View>
  );
}

/** Cupped Premium abonelik sayfası. Deneme bitince yeni fincan eklerken de buraya gelinir. */
/** Abonelik kapalıyken (ücretsiz dönem) sayfa bir bağlantıyla açılsa bile satın alma gösterilmez: ana sayfaya döner. */
export default function PaywallRoute() {
  return PAYWALL_ENABLED ? <Paywall /> : <Redirect href="/" />;
}

function Paywall() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const entries = useEntries();
  const profile = useProfile();
  // undefined = yükleniyor, null = bu sürümde satın alma yok
  const [plans, setPlans] = useState<Plan[] | null | undefined>(undefined);
  const [selected, setSelected] = useState<PlanId>('annual');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const available = purchasesAvailable();
  function fetchPlans() {
    loadPlans().then(setPlans).catch(() => setPlans(null));
  }
  useEffect(fetchPlans, []);
  function retryPlans() {
    setPlans(undefined);
    fetchPlans();
  }

  const model = useMemo(() => {
    const list = entries ?? [];
    const now = new Date();
    const first = list.reduce<number | null>((m, e) => {
      const t = Date.parse(e.createdAt);
      return m === null || t < m ? t : m;
    }, null);
    const days = first === null ? 0 : Math.max(1, Math.round((startOfDay(now).getTime() - startOfDay(new Date(first)).getTime()) / 86400000) + 1);
    const photos = [...list]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((e) => (e.photoUri ? thumbUrl(e.photoUri) : null))
      .filter((u): u is string => !!u)
      .slice(0, 3);
    return {
      cups: list.length,
      days,
      streak: currentStreak(list, now),
      typeName: list.length ? getPalateType(computePalateTypeId(list)).name : null,
      wall: recentWall(list, now),
      photos,
    };
  }, [entries]);

  // Satın almanın olmadığı sürümde (Android, eski derleme) önizleme fiyatları; mağazaya ulaşılamazsa "yeniden dene"
  const shown = plans ?? (plans === null && !available && PAYWALL_PREVIEW ? PREVIEW_PLANS : null);
  const chosen = plans?.find((p) => p.id === selected) ?? null;
  const live = !!plans;
  const sample = model.cups === 0;

  // Hızlı çift dokunuşta (busy henüz çizilmeden) ikinci satın alma/geri yükleme başlamasın
  const busyRef = useRef(false);
  async function purchase() {
    if (!live) return Alert.alert(tr.premium.soon);
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    const r = await buy(selected).catch(() => 'error' as const);
    busyRef.current = false;
    setBusy(false);
    if (r === 'ok') {
      haptic.success();
      setDone(true);
    } else if (r === 'pending') Alert.alert(tr.premium.pending);
    else if (r === 'notActive') Alert.alert(tr.premium.notActive);
    else if (r === 'network') Alert.alert(tr.premium.network);
    else if (r === 'error') Alert.alert(tr.premium.error);
    else if (r === 'unavailable') Alert.alert(tr.premium.soon);
  }

  async function restore() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    const r = await restorePurchases().catch(() => 'error' as const);
    busyRef.current = false;
    setBusy(false);
    if (r === 'found') {
      haptic.success();
      setDone(true);
    } else if (r === 'none') Alert.alert(tr.premium.restoreNone(Platform.OS === 'ios'));
    else if (r === 'network') Alert.alert(tr.premium.network);
    else if (r === 'error') Alert.alert(tr.premium.restoreError);
    else Alert.alert(tr.premium.soon);
  }

  const topPad = (Platform.OS === 'android' ? insets.top : 0) + 16;
  const side = 20 + Math.max(0, (width - CONTENT_MAX) / 2);
  const boxW = Math.min(width, CONTENT_MAX) - 40 - 32; // kart iç genişliği
  const gap = 6;
  const cellSize = Math.floor((boxW - gap * 6) / 7);
  // Duvar dolumu ~1,2 sn'de biter (çok fincan varsa aralık kısalır)
  const filledCount = sample ? SAMPLE.length : model.wall.filter((c) => c.best).length;
  const step = filledCount ? Math.min(70, 1200 / filledCount) : 0;
  const wallStart = model.photos.length ? 450 : 150;

  return (
    <View style={{ flex: 1, backgroundColor: P.bg }}>
      <StatusBar style="light" />
      {done ? (
        <View style={{ flex: 1, paddingTop: topPad, paddingHorizontal: side, paddingBottom: insets.bottom + 24 }}>
          <Welcome name={profile?.nickname?.trim() || tr.premium.memberFallback} onDone={goBack} />
        </View>
      ) : (
        <>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: topPad, paddingHorizontal: side, paddingBottom: 130 + insets.bottom }}>
            <View style={styles.close}>
              <CloseButton onPress={goBack} dark />
            </View>

            {model.photos.length ? <PhotoStack uris={model.photos} /> : null}

            <Text accessibilityRole="header" style={styles.title}>
              {sample ? tr.premium.headlineEmpty : tr.premium.headline(model.days, model.cups)}
            </Text>
            <Text style={styles.sub}>{tr.premium.sub}</Text>

            {/* Senin duvarın: son 4 hafta, fincanlar eklendiği sırayla dolar */}
            <View style={styles.wallCard}>
              <View style={styles.wallHead}>
                <Text style={styles.wallTitle}>{sample ? tr.premium.wallSample : tr.premium.wallTitle}</Text>
                <Text style={styles.wallHint}>{tr.premium.wallWeeks}</Text>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
                {model.wall.map((c, i) => {
                  const isSample = sample && SAMPLE.includes(i);
                  const order = sample ? SAMPLE.indexOf(i) : c.order;
                  return <WallCell key={c.key} size={cellSize} cell={c} sample={isSample} delay={wallStart + Math.max(order, 0) * step} />;
                })}
              </View>
              {!sample ? (
                <View style={styles.stats}>
                  <View style={styles.stat}>
                    <CountUp value={model.cups} style={styles.statNum} duration={1100} />
                    <Text style={styles.statLabel}>{tr.premium.statCups}</Text>
                  </View>
                  <View style={styles.stat}>
                    <CountUp value={model.streak} style={styles.statNum} duration={1100} />
                    <Text style={styles.statLabel}>{tr.premium.statStreak}</Text>
                  </View>
                  {model.typeName ? (
                    <View style={[styles.stat, { flex: 1.6 }]}>
                      <Text style={styles.statType} numberOfLines={2}>{model.typeName}</Text>
                      <Text style={styles.statLabel}>{tr.premium.statType}</Text>
                    </View>
                  ) : null}
                </View>
              ) : null}
            </View>

            <View style={styles.features}>
              {tr.premium.features.map(([icon, h, b], i) => (
                <View key={h} style={[styles.feature, i > 0 && styles.featureLine]}>
                  <View style={styles.featureIcon}>
                    {/* Seri uygulamanın her yerinde kahve çekirdeğiyle gösterilir */}
                    {icon === 'bean' ? <Bean size={18} color={P.gold} line={P.card} /> : <Icon name={icon as IconName} size={17} color={P.gold} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.featureTitle}>{h}</Text>
                    <Text style={styles.featureBody}>{b}</Text>
                  </View>
                </View>
              ))}
            </View>
            <Text style={styles.keepFree}>{tr.premium.keepFree}</Text>

            {shown === null ? (
              plans === undefined ? (
                <ActivityIndicator style={{ marginVertical: 24 }} color={P.gold} />
              ) : (
                <View style={{ alignItems: 'center', gap: 10, marginVertical: 16 }}>
                  <Text style={styles.previewNote}>{available ? tr.premium.loadError : tr.premium.soon}</Text>
                  {available ? (
                    <PressScale onPress={retryPlans} hitSlop={8} scaleTo={0.95} accessibilityRole="button">
                      <Text style={styles.restore}>{tr.premium.retry}</Text>
                    </PressScale>
                  ) : null}
                </View>
              )
            ) : (
              <View style={{ gap: 12 }}>
                {shown.map((p) => (
                  <PlanCard
                    key={p.id}
                    plan={p}
                    on={p.id === selected}
                    onPress={() => {
                      if (p.id !== selected) haptic.select();
                      setSelected(p.id);
                    }}
                  />
                ))}
                {!live ? <Text style={styles.previewNote}>{tr.premium.previewNote}</Text> : null}
              </View>
            )}

            <PressScale onPress={restore} disabled={busy} hitSlop={8} scaleTo={0.95} accessibilityRole="button" style={{ alignSelf: 'center', marginTop: 22 }}>
              <Text style={styles.restore}>{tr.premium.restore}</Text>
            </PressScale>
            <Text style={styles.legal}>{tr.premium.legal(Platform.OS === 'ios')}</Text>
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
          <View style={[styles.footer, { paddingBottom: insets.bottom + 12, paddingHorizontal: side }]}>
            <GoldButton label={tr.premium.cta} onPress={purchase} busy={busy} />
            <Text style={styles.cancelNote}>{chosen ? tr.premium.renewNote(chosen.id, chosen.price) : tr.premium.cancelAnytime}</Text>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  close: { alignItems: 'flex-end' },
  photos: { height: 150, alignItems: 'center', justifyContent: 'center', marginTop: 4, marginBottom: 8 },
  photo: {
    position: 'absolute',
    width: 104,
    height: 124,
    padding: 6,
    paddingBottom: 18,
    borderRadius: 10,
    backgroundColor: P.cream,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  photoImg: { flex: 1, borderRadius: 5 },
  title: { fontFamily: fonts.display, fontSize: 30, lineHeight: 36, color: P.cream, marginTop: 8 },
  sub: { fontSize: 17, color: P.muted, marginTop: 8 },
  wallCard: { marginTop: 22, padding: 16, borderRadius: 22, backgroundColor: P.card, borderWidth: StyleSheet.hairlineWidth, borderColor: P.line },
  wallHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 },
  wallTitle: { fontSize: 17, fontWeight: '600', color: P.cream },
  wallHint: { fontSize: 13, color: P.faint },
  stats: { flexDirection: 'row', marginTop: 16, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: P.line, gap: 12 },
  stat: { flex: 1 },
  statNum: { fontFamily: fonts.display, fontSize: 26, color: P.gold },
  statType: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 19, color: P.gold, minHeight: 31 },
  statLabel: { fontSize: 13, color: P.muted, marginTop: 2 },
  features: { marginTop: 18, marginBottom: 22, borderRadius: 22, backgroundColor: P.card, borderWidth: StyleSheet.hairlineWidth, borderColor: P.line, paddingHorizontal: 16 },
  feature: { flexDirection: 'row', gap: 14, alignItems: 'center', paddingVertical: 13 },
  featureLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: P.line },
  featureIcon: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: P.goldSoft },
  featureTitle: { fontSize: 16, fontWeight: '600', color: P.cream },
  featureBody: { fontSize: 14, lineHeight: 19, color: P.muted, marginTop: 1 },
  keepFree: { fontSize: 13, lineHeight: 18, color: P.muted, textAlign: 'center', marginTop: 10 },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 18,
    paddingVertical: 17,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: P.line,
    backgroundColor: P.card,
  },
  planOn: { borderColor: P.gold, backgroundColor: P.goldSoft },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: P.faint, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: P.gold },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: P.gold },
  planName: { fontSize: 17, fontWeight: '600', color: P.cream },
  planSub: { fontSize: 13, color: P.muted, marginTop: 2 },
  planPrice: { fontFamily: fonts.semibold, fontSize: 18, color: P.cream },
  badge: { position: 'absolute', top: -11, right: 18, backgroundColor: P.gold, borderRadius: 10, paddingHorizontal: 9, paddingVertical: 3 },
  badgeText: { fontSize: 11, fontWeight: '800', color: P.ink },
  previewNote: { fontSize: 12, color: P.faint, textAlign: 'center' },
  restore: { fontSize: 15, fontWeight: '600', color: P.gold },
  legal: { fontSize: 12, lineHeight: 17, color: P.faint, textAlign: 'center', marginTop: 20 },
  legalLinks: { flexDirection: 'row', justifyContent: 'center', gap: 22, marginTop: 10 },
  legalLink: { fontSize: 12, color: P.muted, textDecorationLine: 'underline' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 12, backgroundColor: P.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: P.line },
  cta: { minHeight: 54, paddingVertical: 8, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: P.gold },
  ctaText: { fontSize: 17, fontWeight: '700', color: P.ink },
  cancelNote: { fontSize: 12, color: P.faint, textAlign: 'center', marginTop: 8 },
  welcome: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { width: '100%', maxWidth: 360, aspectRatio: 1.586, borderRadius: 24, padding: 22, backgroundColor: P.card, borderWidth: 1, borderColor: P.gold },
  cardKicker: { fontFamily: fonts.semibold, fontSize: 16, color: P.gold },
  cardName: { fontFamily: fonts.display, fontSize: 28, color: P.cream },
  cardSince: { fontSize: 13, color: P.muted, marginTop: 4 },
  welcomeTitle: { fontFamily: fonts.display, fontSize: 28, color: P.cream, textAlign: 'center', marginTop: 32 },
  welcomeBody: { fontSize: 17, color: P.muted, textAlign: 'center', marginTop: 10 },
});
