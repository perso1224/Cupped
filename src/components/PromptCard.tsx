// Ana sayfadaki bilgi/soru kartları (deneme bitiyor, seri kurtarma, yedek, hatırlatma, widget): simge + başlık,
// kısa açıklama ve bir ya da iki düğme. İki düğmede ilki "hayır/sonra" (açık), ikincisi asıl seçenek.
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useContentSize } from '../lib/contentWidth';
import { colors, type, themed } from '../theme';
import { FadeIn } from './motion';
import { Card, PillButton } from './ui';

type Action = { label: string; onPress: () => void };

export function PromptCard({ icon, title, body, primary, secondary }: { icon: ReactNode; title: string; body: string; primary: Action; secondary?: Action }) {
  // Küçük ekranda iki düğme yan yana sığmıyor (yazı iki satıra kayıyordu): alt alta
  const narrow = useContentSize().width < 360;
  return (
    <FadeIn index={2}>
      <Card style={{ marginTop: 14 }}>
        <View style={styles.inlineTitle}>
          {icon}
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
        </View>
        <Text style={styles.body}>{body}</Text>
        <View style={secondary && narrow ? styles.btnCol : styles.btnRow}>
          {secondary ? (
            <PillButton label={secondary.label} variant="light" onPress={secondary.onPress} style={narrow ? styles.btnFull : styles.btnSecondary} />
          ) : null}
          <PillButton label={primary.label} onPress={primary.onPress} style={narrow ? styles.btnFull : styles.btnPrimary} />
        </View>
      </Card>
    </FadeIn>
  );
}

const styles = themed(() => StyleSheet.create({
  inlineTitle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { ...type.headline, color: colors.text, flexShrink: 1 },
  body: { ...type.footnote, marginTop: 4, lineHeight: 18 },
  btnRow: { flexDirection: 'row', marginTop: 12, gap: 8 },
  btnCol: { marginTop: 12, gap: 8, flexDirection: 'column-reverse' },
  btnSecondary: { flex: 1, height: 46 },
  btnPrimary: { flex: 2, height: 46 },
  btnFull: { height: 46 },
}));
