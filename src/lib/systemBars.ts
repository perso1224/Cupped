import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { isDark } from '../theme';

/**
 * Android alt gezinme çubuğunun düğme rengi uygulamanın temasına uysun (uygulama içinde "hep koyu/açık"
 * seçildiyse telefonun görünümüne değil). Modül olmayan eski derlemede hiçbir şey yapmaz.
 */
export function syncNavigationBar() {
  if (Platform.OS !== 'android' || !requireOptionalNativeModule('ExpoNavigationBar')) return;
  import('expo-navigation-bar')
    .then((NB) => NB.setStyle(isDark ? 'dark' : 'light'))
    .catch(() => {});
}
