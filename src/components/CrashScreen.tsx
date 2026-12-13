import type { ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import { tr } from '../i18n/tr';
import { reportError } from '../lib/crashReport';
import { colors } from '../theme';

/**
 * Bir ekran çizilirken hata olursa Expo Router'ın varsayılan (İngilizce, temasız) ekranı yerine bu gösterilir.
 * Bilerek sade: tema/yazı tipi yüklenemediyse de çizilebilsin.
 */
export function CrashScreen({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => reportError(error), [error]);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, backgroundColor: colors.bg }}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={2} style={{ fontSize: 22, fontWeight: '700', color: colors.text, textAlign: 'center' }}>
        {tr.settings.crashTitle}
      </Text>
      <Text maxFontSizeMultiplier={2} style={{ marginTop: 10, fontSize: 16, color: colors.muted, textAlign: 'center' }}>
        {tr.settings.crashBody}
      </Text>
      <Pressable
        onPress={() => void retry()}
        accessibilityRole="button"
        style={{ marginTop: 24, minHeight: 48, paddingHorizontal: 28, justifyContent: 'center', borderRadius: 24, backgroundColor: colors.text }}
      >
        <Text maxFontSizeMultiplier={2} style={{ fontSize: 16, fontWeight: '700', color: colors.bg }}>
          {tr.settings.crashRetry}
        </Text>
      </Pressable>
    </View>
  );
}
