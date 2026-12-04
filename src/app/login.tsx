import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LogoMark } from '../components/LogoMark';
import { PillButton } from '../components/ui';
import { BRAND, PRIVACY_URL } from '../config/brand';
import { tr } from '../i18n/tr';
import { appleAvailable, signInWithApple, signInWithGoogle, type SignInResult } from '../lib/auth';
import { usePagePad } from '../lib/contentWidth';
import { useProfile } from '../lib/useProfile';
import { colors, fonts, isDark } from '../theme';

/** Hesap ekranı (zorunlu giriş). Girişten sonra hesaptaki veriler gelirken _layout RestoreScreen gösterir. */
export default function Login() {
  const insets = useSafeAreaInsets();
  const pagePad = usePagePad();
  const profile = useProfile();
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

  const existing = !!profile;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16, paddingHorizontal: 24 + pagePad }}>
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <View style={styles.hero}>
          <View style={styles.heroRings}>
            <LogoMark size={120} color="#D98B2B" dot={false} />
          </View>
          <View style={styles.heroDot} />
        </View>
        <Text style={styles.brand}>{BRAND.name}</Text>
        <Text style={styles.title}>{existing ? tr.account.existingTitle : tr.account.title}</Text>
        <Text style={styles.body}>{existing ? tr.account.existingBody : tr.account.body}</Text>
      </View>

      {busy ? <ActivityIndicator color={colors.text} style={{ marginBottom: 16 }} /> : null}
      {apple ? <AppleButton disabled={busy} onPress={() => run(signInWithApple)} /> : null}
      {Platform.OS !== 'web' ? (
        <PillButton label={tr.account.google} icon="logo-google" variant={apple ? 'light' : 'dark'} disabled={busy} onPress={() => run(signInWithGoogle)} style={{ marginTop: 12 }} />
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

const styles = StyleSheet.create({
  hero: { width: 120, height: 120, alignItems: 'center', justifyContent: 'center', marginBottom: 28 },
  heroRings: { position: 'absolute', width: 120, height: 120 },
  heroDot: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.text },
  brand: { fontSize: 24, fontFamily: fonts.heavy, color: colors.accentText },
  title: { fontSize: 38, fontFamily: fonts.heavy, color: colors.text, lineHeight: 44, marginTop: 8 },
  body: { fontSize: 17, color: colors.muted, lineHeight: 25, marginTop: 16 },
  legal: { fontSize: 13, color: colors.muted, textAlign: 'center', marginTop: 16, textDecorationLine: 'underline' },
});
