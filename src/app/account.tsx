import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { LoginView } from '../components/LoginView';
import { CloseButton } from '../components/NavButtons';
import { tr } from '../i18n/tr';
import { useSession } from '../lib/auth';
import { colors } from '../theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Ayarlar / ana sayfa kartından: hesapsız kullanan kişi sonradan giriş yapar; telefondaki fincanlar hesaba yüklenir. */
export default function Account() {
  const session = useSession();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (session && router.canGoBack()) router.back();
  }, [session]);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <LoginView title={tr.account.existingTitle} body={tr.account.existingBody} />
      <View style={{ position: 'absolute', top: insets.top + 8, left: 20 }}>
        <CloseButton onPress={() => router.back()} />
      </View>
    </View>
  );
}
