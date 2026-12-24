import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LogoMark } from './LogoMark';
import { PressScale } from './motion';
import { PillButton } from './ui';
import { BRAND, PRIVACY_URL } from '../config/brand';
import { tr } from '../i18n/tr';
import { appleAvailable, signInWithApple, signInWithGoogle, type SignInResult } from '../lib/auth';
import { sidePad } from '../lib/contentWidth';
import { colors, fonts, isDark, themed } from '../theme';

/**
 * Apple / Google ile giriş görünümü (giriş isteğe bağlı). Anketten sonra (app/login) ve Ayarlar'dan (app/account)
 * kullanılır. skipLabel verilirse altta "hesapsız devam" bağlantısı çıkar.
 */
export function LoginView({ title, body, skipLabel, onSkip }: { title: string; body: string; skipLabel?: string; onSkip?: () => void }) {
  const insets = useSafeAreaInsets();
  // iPad'de Ayarlar'dan açılan giriş dar bir pencerede gelir: boşluk ekrana değil, kendi genişliğine göre
  const [boxW, setBoxW] = useState(0);
  const short = useWindowDimensions().height < 700;
  const [apple, setApple] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    appleAvailable().then(setApple);
  }, []);

  async function run(fn: () => Promise<SignInResult>) {
    if (busy) return;
    setBusy(true);
    const r = await fn();
    setBusy(false);
    if (r === 'error' || r === 'unavailable') Alert.alert(tr.account.signInFailed);
  }

  return (
    <View onLayout={(e) => setBoxW(e.nativeEvent.layout.width)} style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 4, paddingHorizontal: 24 + sidePad(boxW) }}>
      {/* Küçük telefonda ya da büyük yazıda metin düğmelerin altına taşmasın: kayar */}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingBottom: 12 }} showsVerticalScrollIndicator={false} alwaysBounceVertical={false}>
        <View style={[styles.hero, short && { marginBottom: 8, marginTop: -8, transform: [{ scale: 0.75 }], transformOrigin: 'left center' }]}>
          <View style={styles.heroRings}>
            <LogoMark size={120} color="#D98B2B" dot={false} />
          </View>
          <View style={styles.heroDot} />
        </View>
        <Text style={styles.brand}>{BRAND.name}</Text>
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        <Text style={styles.body}>{body}</Text>
      </ScrollView>

      {busy ? <ActivityIndicator color={colors.text} style={{ marginBottom: 16 }} /> : null}
      {apple ? <AppleButton disabled={busy} onPress={() => run(signInWithApple)} /> : null}
      {Platform.OS !== 'web' ? (
        <PillButton label={tr.account.google} icon="logo-google" variant={apple ? 'light' : 'dark'} disabled={busy} onPress={() => run(signInWithGoogle)} style={{ marginTop: 12 }} />
      ) : null}
      {skipLabel && onSkip ? (
        <PressScale onPress={onSkip} disabled={busy} style={styles.skip} accessibilityRole="button">
          <Text style={styles.skipText}>{skipLabel}</Text>
        </PressScale>
      ) : null}
      <Text style={styles.legal} onPress={() => Linking.openURL(PRIVACY_URL).catch(() => {})} accessibilityRole="link">
        {tr.account.legal}
      </Text>
    </View>
  );
}

/** Apple'ın kendi "Apple ile giriş" düğmesi (Apple kuralı: resmi düğme kullanılmalı). */
function AppleButton({ onPress, disabled }: { onPress: () => void; disabled?: boolean }) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Apple = require('expo-apple-authentication') as typeof import('expo-apple-authentication');
  return (
    <View pointerEvents={disabled ? 'none' : 'auto'} style={{ opacity: disabled ? 0.5 : 1 }}>
      <Apple.AppleAuthenticationButton
        buttonType={Apple.AppleAuthenticationButtonType.CONTINUE}
        buttonStyle={isDark ? Apple.AppleAuthenticationButtonStyle.WHITE : Apple.AppleAuthenticationButtonStyle.BLACK}
        cornerRadius={28}
        style={{ height: 56, width: '100%' }}
        onPress={onPress}
      />
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  hero: { width: 120, height: 120, alignItems: 'center', justifyContent: 'center', marginBottom: 28 },
  heroRings: { position: 'absolute', width: 120, height: 120 },
  heroDot: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.text },
  brand: { fontSize: 24, fontFamily: fonts.heavy, color: colors.accentText },
  title: { fontSize: 38, fontFamily: fonts.heavy, color: colors.text, lineHeight: 44, marginTop: 8 },
  body: { fontSize: 17, color: colors.muted, lineHeight: 25, marginTop: 16 },
  skip: { alignSelf: 'center', paddingVertical: 14, paddingHorizontal: 16, marginTop: 4 },
  skipText: { fontSize: 16, fontWeight: '600', color: colors.text, textDecorationLine: 'underline' },
  legal: { fontSize: 13, color: colors.muted, textAlign: 'center', marginTop: 2, paddingVertical: 14, textDecorationLine: 'underline' },
}));
