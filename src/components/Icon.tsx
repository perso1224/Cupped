import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { View, type ColorValue } from 'react-native';
import { colors } from '../theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/**
 * iOS tarzı çizgi simge (Ionicons). Süs öğesidir: ekran okuyucu okumaz (anlamı düğmenin etiketinde).
 */
/**
 * Şekli kutuya göre ortada olsa da göze kaymış görünen simgeler için küçük düzeltme (boyutun oranı; + sağa/aşağı).
 * Parıltı: büyük yıldız sol altta; hız göstergesi: ağırlığı alt yarıda.
 */
const OPTICAL: Partial<Record<IconName, { dx?: number; dy?: number }>> = {
  sparkles: { dx: 0.03, dy: -0.03 },
  speedometer: { dy: -0.05 },
};

export function Icon({ name, size = 22, color = colors.text }: { name: IconName; size?: number; color?: ColorValue }) {
  const o = OPTICAL[name];
  return (
    // Simge tam kendi boyutunda bir kareye oturur: yazı tipinin satır yüksekliği (iPhone'da fazladan dikey boşluk,
    // Android'de yazı dolgusu) simgeyi renkli kutusunda aşağı/yana kaydırmasın
    <View
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      pointerEvents="none"
    >
      <Ionicons
        name={name}
        size={size}
        color={color as string}
        style={{
          width: size,
          height: size,
          lineHeight: size,
          textAlign: 'center',
          includeFontPadding: false,
          textAlignVertical: 'center',
          ...(o ? { transform: [{ translateX: (o.dx ?? 0) * size }, { translateY: (o.dy ?? 0) * size }] } : null),
        }}
        accessible={false}
        aria-hidden
      />
    </View>
  );
}
