import { Redirect } from 'expo-router';

/** Bilinmeyen bağlantı (eski ya da bozuk cupped:// adresi): Expo'nun İngilizce hata sayfası yerine ana sayfa açılır. */
export default function NotFound() {
  return <Redirect href="/" />;
}
