import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bean } from '../components/coffee';
import { Icon, type IconName } from '../components/Icon';
import { haptic, PressScale } from '../components/motion';
import { CloseButton, goBack } from '../components/NavButtons';
import { PillButton } from '../components/ui';
import { tr } from '../i18n/tr';
import { usePagePad } from '../lib/contentWidth';
import { buy, loadPlans, restorePurchases, type Plan, type PlanId } from '../lib/purchases';
import { useAccess } from '../lib/useAccess';
import { colors, tint, type } from '../theme';

const TERMS_URL = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
const PRIVACY_URL = 'https://perso1224.github.io/Cupped/gizlilik.html';

/** Cupped Premium abonelik sayfası (paywall). Deneme bitince yeni fincan eklerken de buraya gelinir. */
export default function Paywall() {
  const insets = useSafeAreaInsets();
  const pagePad = usePagePad();
  const access = useAccess();
  // undefined = yükleniyor, null = bu sürümde satın alma yok
  const [plans, setPlans] = useState<Plan[] | null | undefined>(undefined);
  const [selected, setSelected] = useState<PlanId>('annual');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadPlans().then(setPlans).catch(() => setPlans(null));
  }, []);

  async function purchase() {
    setBusy(true);
    const r = await buy(selected).catch(() => 'error' as const);
    setBusy(false);
    if (r === 'ok') {
      haptic.success();
      Alert.alert(tr.premium.thanks);
      goBack();
    } else if (r === 'error') Alert.alert(tr.premium.error);
    else if (r === 'unavailable') Alert.alert(tr.premium.soon);
  }

  async function restore() {
    setBusy(true);
    const r = await restorePurchases().catch(() => false);
    setBusy(false);
    if (r === null) Alert.alert(tr.premium.soon);
    else if (r) {
      Alert.alert(tr.premium.restoreOk);
      goBack();
    } else Alert.alert(tr.premium.restoreNone);
  }

  const expired = access?.kind === 'expired';

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: (Platform.OS === 'android' ? insets.top : 0) + 20, paddingHorizontal: 24 + pagePad, paddingBottom: insets.bottom + 32 }}
      >
        <View style={styles.close}>
          <CloseButton onPress={goBack} />
        </View>
        <View style={styles.hero}>
          <Bean size={56} color={tint.espresso} />
          <Text style={styles.kicker}>{tr.premium.name.toLocaleUpperCase('tr-TR')}</Text>
          <Text accessibilityRole="header" style={styles.title}>
            {expired ? tr.premium.expiredTitle : tr.premium.title}
          </Text>
          <Text style={styles.sub}>{expired ? tr.premium.expiredBody : tr.premium.sub}</Text>
        </View>

        <View style={styles.features}>
          {tr.premium.features.map(([icon, h, b]) => (
            <View key={h} style={styles.feature}>
              <View style={styles.featureIcon}>
                <Icon name={icon as IconName} size={20} color={colors.accentText} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.featureTitle}>{h}</Text>
                <Text style={styles.featureBody}>{b}</Text>
              </View>
            </View>
          ))}
        </View>

        {plans === undefined ? (
          <ActivityIndicator style={{ marginVertical: 24 }} color={colors.muted} />
        ) : plans === null ? (
          <Text style={styles.soon}>{tr.premium.soon}</Text>
        ) : (
          <View style={{ gap: 10 }}>
            {plans.map((p) => {
              const on = p.id === selected;
              return (
                <PressScale
                  key={p.id}
                  scaleTo={0.97}
                  onPress={() => {
                    haptic.select();
                    setSelected(p.id);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  style={[styles.plan, on && styles.planOn]}
                >
                  <Icon name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? colors.accentText : colors.muted} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.planName}>{p.id === 'annual' ? tr.premium.annual : tr.premium.monthly}</Text>
                    {p.perMonth ? <Text style={styles.planSub}>{tr.premium.perMonth(p.perMonth)}</Text> : null}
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
          </View>
        )}

        <PillButton label={tr.premium.cta} onPress={purchase} disabled={busy || !plans} style={{ marginTop: 18 }} />
        <PressScale onPress={restore} hitSlop={8} scaleTo={0.95} accessibilityRole="button" style={{ alignSelf: 'center', marginTop: 16 }}>
          <Text style={styles.link}>{tr.premium.restore}</Text>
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
    </View>
  );
}

const styles = StyleSheet.create({
  close: { alignItems: 'flex-end' },
  hero: { alignItems: 'center', marginTop: 4 },
  kicker: { ...type.caption, fontWeight: '700', letterSpacing: 1.2, color: colors.accentText, marginTop: 14 },
  title: { ...type.largeTitle, fontSize: 28, textAlign: 'center', marginTop: 6 },
  sub: { ...type.body, color: colors.muted, textAlign: 'center', marginTop: 8 },
  features: { marginVertical: 24, gap: 16 },
  feature: { flexDirection: 'row', gap: 14, alignItems: 'flex-start' },
  featureIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  featureTitle: { ...type.body, fontWeight: '700' },
  featureBody: { ...type.subhead, color: colors.muted, marginTop: 2 },
  soon: { ...type.body, textAlign: 'center', color: colors.muted, marginVertical: 12 },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  planOn: { borderColor: colors.accentText },
  planName: { ...type.body, fontWeight: '700' },
  planSub: { ...type.footnote, color: colors.muted },
  planPrice: { ...type.body, fontWeight: '700' },
  badge: { position: 'absolute', top: -10, right: 16, backgroundColor: tint.espresso, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { fontSize: 11, fontWeight: '700', color: colors.onEspresso },
  link: { ...type.body, color: colors.accentText, fontWeight: '600' },
  legal: { ...type.footnote, color: colors.muted, textAlign: 'center', marginTop: 24, lineHeight: 18 },
  legalLinks: { flexDirection: 'row', justifyContent: 'center', gap: 20, marginTop: 10 },
  legalLink: { ...type.footnote, color: colors.accentText, textDecorationLine: 'underline' },
});
