import { Platform } from 'react-native';

/**
 * Android, satır yüksekliği yazı boyutunun ~1,2 katından azsa son satırdaki harf kuyruklarını (p, g, ğ, ş)
 * görünümün kenarında keser. Sıkı satır aralıklı büyük Fraunces başlıklarına altta biraz pay verir.
 * iOS'ta kesilme yok: boş döner.
 */
export function descPad(fontSize: number) {
  return Platform.OS === 'android' ? { paddingBottom: Math.round(fontSize * 0.2) } : {};
}
