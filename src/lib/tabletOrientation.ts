import { Dimensions, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

/**
 * Android tabletlerde yatay ekran: Android'de yön ayarı (app.json "portrait") telefon ve tablet için ortaktır.
 * Ekran tabletse (kısa kenarı ≥ 600 dp) kilit kaldırılır; telefonlar dikey kalır. Katlanır telefonda ekran
 * açılıp kapanınca (ekran boyutu değişince) yeniden karar verilir.
 * iPhone/iPad Info.plist'ten yönetilir (iPad dört yön, iPhone dikey), burada dokunulmaz.
 * Eski derlemede modül yoksa sessizce hiçbir şey yapmaz.
 */
export function unlockTabletOrientation() {
  if (Platform.OS !== 'android') return;
  if (!requireOptionalNativeModule('ExpoScreenOrientation')) return;
  let tablet: boolean | null = null;
  const apply = () => {
    const { width, height } = Dimensions.get('screen');
    const next = Math.min(width, height) >= 600;
    if (next === tablet) return;
    const first = tablet === null;
    tablet = next;
    // İlk açılışta telefonsa dokunma (zaten dikey); sonradan küçük ekrana geçince dikeye geri kilitle
    if (first && !next) return;
    import('expo-screen-orientation')
      .then((SO) => (next ? SO.unlockAsync() : SO.lockAsync(SO.OrientationLock.PORTRAIT_UP)))
      .catch(() => {});
  };
  apply();
  Dimensions.addEventListener('change', apply);
}
