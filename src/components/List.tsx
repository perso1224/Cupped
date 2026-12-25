import { Children, Fragment, type ReactNode } from 'react';
import { Platform, StyleSheet, Switch, Text, View, type ColorValue } from 'react-native';
import { upper } from '../i18n/tr';
import { colors, isDark, paper, radius, type, themed } from '../theme';
import { Glyph, type GlyphName } from './Glyph';
import { Icon, type IconName } from './Icon';
import { haptic, PressScale } from './motion';

/**
 * Gruplu bölüm: başlık + satırlar + alt not. Varsayılan: gölgesiz kutu (Ayarlar gibi çok gruplu, alt notlu ekranlarda
 * neyin neye ait olduğu belli olsun). `flat`: kutusuz, kâğıdın üstünde; bölüm üstteki ince çizgiyle ayrılır.
 */
export function ListSection({ title, footer, flat, children }: { title?: string; footer?: string; flat?: boolean; children: ReactNode }) {
  const items = Children.toArray(children).filter(Boolean);
  return (
    <View style={flat ? styles.sectionFlat : styles.section}>
      {title ? (
        <Text accessibilityRole="header" style={flat ? styles.headerFlat : styles.header}>
          {upper(title)}
        </Text>
      ) : null}
      <View style={flat ? paper.rows : styles.group}>
        {items.map((child, i) => (
          <Fragment key={i}>
            {child}
            {i < items.length - 1 ? <View style={flat ? styles.separatorFlat : styles.separator} /> : null}
          </Fragment>
        ))}
      </View>
      {footer ? <Text style={flat ? styles.footerFlat : styles.footer}>{footer}</Text> : null}
    </View>
  );
}

/** Liste satırı: renkli simge kutusu, başlık, (alt başlık), sağda değer / ok / anahtar. */
export function ListRow({
  icon,
  glyph,
  iconNode,
  tint = colors.accent,
  title,
  subtitle,
  value,
  onPress,
  chevron,
  toggle,
  onToggle,
  destructive,
  right,
}: {
  icon?: IconName;
  /** Cupped'ın kendi simgesi (icon yerine) */
  glyph?: GlyphName;
  /** Özel çizim (ör. seri için kahve çekirdeği), renkli kutunun içinde */
  iconNode?: ReactNode;
  tint?: ColorValue;
  title: string;
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  chevron?: boolean;
  toggle?: boolean;
  onToggle?: (v: boolean) => void;
  destructive?: boolean;
  right?: ReactNode;
}) {
  // Uzun değer (ör. "Yeni mekanlar keşfetmek") sağda kesilmesin: başlığın altında ikinci satırda tam görünür
  const valueBelow = !!value && !subtitle && value.length > 12;
  const sub = subtitle ?? (valueBelow ? value : undefined);
  const content = (
    <View style={styles.row}>
      {icon || glyph || iconNode ? (
        <View style={[styles.iconBox, { backgroundColor: tint }]}>
          {iconNode ?? (glyph ? <Glyph name={glyph} size={18} color="#fff" /> : icon ? <Icon name={icon} size={17} color="#fff" /> : null)}
        </View>
      ) : null}
      {/* Kısa değerler (saat, sayı) hep tam görünür; uzun değer başlıktan önce kısalır. Dar ekranda başlık da kısalabilir. */}
      {/* Sağda yazı alanı varsa başlık ezilmesin; yoksa başlık kalan yeri doldurur */}
      <View style={right ? { flexShrink: 0 } : { flex: 1 }}>
        {/* Anahtarlı satırda yazılar ayrıca okunmaz: anahtarın etiketi başlık + açıklamayı birlikte taşır */}
        <Text style={[styles.title, destructive && { color: colors.danger }]} numberOfLines={2} importantForAccessibility={toggle !== undefined ? 'no' : 'auto'} accessibilityElementsHidden={toggle !== undefined}>
          {title}
        </Text>
        {sub ? (
          <Text style={[styles.subtitle, valueBelow && styles.valueBelow]} importantForAccessibility={toggle !== undefined ? 'no' : 'auto'} accessibilityElementsHidden={toggle !== undefined}>
            {sub}
          </Text>
        ) : null}
      </View>
      {value && !valueBelow ? (
        <Text style={[styles.value, { flexShrink: value.length <= 8 ? 0 : 1 }]} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {right ? <View style={{ flex: 1, minWidth: 80 }}>{right}</View> : null}
      {toggle !== undefined ? (
        <Switch
          accessibilityLabel={sub ? `${title}, ${sub}` : title}
          value={toggle}
          onValueChange={(v) => {
            onToggle?.(v);
            haptic.select();
          }}
          trackColor={{ true: colors.accent, false: isDark ? '#4A3F38' : colors.line }}
          // iOS: topuzu sisteme bırak (iOS 26'da basılı tutunca Liquid Glass olur); Android ve web'de beyaz.
          thumbColor={Platform.OS === 'ios' ? undefined : '#fff'}
          {...(Platform.OS === 'web' ? { activeThumbColor: '#fff' } : {})}
          ios_backgroundColor={isDark ? '#4A3F38' : colors.line}
        />
      ) : null}
      {chevron ? <Icon name="chevron-forward" size={18} color={colors.tertiary} /> : null}
    </View>
  );
  if (!onPress) return content;
  return (
    <PressScale
      onPress={onPress}
      scaleTo={0.985}
      android_ripple={{ color: colors.line }}
      // Başlık, açıklama ve değer virgülle ayrılarak tek cümle okunur ("Hatırlatma saati, 20:00")
      accessibilityLabel={[title, sub, value && !valueBelow ? value : undefined].filter(Boolean).join(', ')}
    >
      {content}
    </PressScale>
  );
}

const styles = themed(() => StyleSheet.create({
  section: { marginTop: 24 },
  header: { ...type.sectionHeader, marginLeft: 16, marginBottom: 6 },
  footer: { ...type.footnote, marginHorizontal: 16, marginTop: 6, lineHeight: 18 },
  group: { ...paper.box, borderRadius: radius.inner, overflow: 'hidden' },
  sectionFlat: { ...paper.rule, paddingTop: 12 },
  headerFlat: { ...type.sectionHeader, marginBottom: 2 },
  footerFlat: { ...type.footnote, marginTop: 6, lineHeight: 18 },
  separatorFlat: { ...paper.rowLine, marginLeft: 56 },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line, marginLeft: 56 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 50, paddingHorizontal: 14, paddingVertical: 10, gap: 12 },
  iconBox: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  title: { ...type.body },
  subtitle: { ...type.footnote, marginTop: 1 },
  valueBelow: { color: colors.accentText, fontWeight: '600' },
  value: { ...type.body, color: colors.muted, flexShrink: 1, textAlign: 'right' },
}));
