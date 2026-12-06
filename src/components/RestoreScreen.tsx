import { useEffect } from 'react';
import { ActivityIndicator, BackHandler, StyleSheet, Text, View } from 'react-native';
import { tr } from '../i18n/tr';
import { colors, themed } from '../theme';
import { PressScale } from './motion';
import { PillButton } from './ui';

/** Girişten hemen sonra: hesaptaki fincanlar telefona gelirken (yeniden kurulum / yeni cihaz). */
export function RestoreScreen({ failed, onRetry, onLeave }: { failed: boolean; onRetry: () => void; onLeave: () => void }) {
  // Android geri tuşu geri yükleme sürerken uygulamayı kapatmasın (çıkış için ekrandaki düğme)
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);
  return (
    <View style={styles.center} accessibilityLiveRegion="polite">
      {failed ? (
        <>
          <Text style={styles.body}>{tr.account.restoreFailed}</Text>
          <PillButton label={tr.account.retry} onPress={onRetry} style={{ marginTop: 24, alignSelf: 'stretch' }} />
          {/* İnternet gelene kadar kilitli kalınmasın: hesaptan çıkıp giriş ekranına dön (hiçbir şey silinmez) */}
          <PressScale onPress={onLeave} accessibilityRole="button" style={styles.leave}>
            <Text style={styles.leaveText}>{tr.account.signOut}</Text>
          </PressScale>
        </>
      ) : (
        <>
          <ActivityIndicator color={colors.text} accessibilityLabel={tr.account.restoring} />
          <Text style={styles.body}>{tr.account.restoring}</Text>
        </>
      )}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, backgroundColor: colors.bg },
  leave: { marginTop: 14, paddingVertical: 12, alignSelf: 'stretch', alignItems: 'center' },
  leaveText: { fontSize: 16, fontWeight: '600', color: colors.accentText },
  body: { fontSize: 17, color: colors.muted, lineHeight: 25, marginTop: 16, textAlign: 'center' },
}));
