import type { ReactNode } from 'react';
import { usePagePad } from '../lib/contentWidth';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tr } from '../i18n/tr';
import type { BadgeProgress } from '../lib/progress';
import { METHODS, type Method } from '../lib/types';
import { colors, layout, type, themed } from '../theme';
import { BadgeArt } from './BadgeArt';
import { BackSpacer, FloatingBack } from './NavButtons';

export const ALL_METHODS: readonly Method[] = METHODS;

/**
 * Profil > Koleksiyon altındaki sayfaların ortak iskeleti.
 * Geri düğmesi sayfanın üstünde tek başına yüzer (arkasında çubuk yok); sayfa kaysa da yerinde kalır.
 */
export function CollectionScreen({ title, summary, children }: { title: string; summary?: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const pagePad = usePagePad(); // tablette içerik ortada, kaydırma her yerden
  return (
    <View style={styles.screen}>
      <ScrollView showsVerticalScrollIndicator={false} style={styles.screen} contentContainerStyle={{ paddingTop: insets.top + layout.topPad, paddingHorizontal: layout.screenPad + pagePad, paddingBottom: insets.bottom + 48 }}>
        <BackSpacer />
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        {summary ? <Text style={styles.summary}>{summary}</Text> : null}
        {children}
      </ScrollView>
      <FloatingBack label={tr.profile.title} />
    </View>
  );
}

/** İlerleme çubuğu (0–1). */
export function ProgressBar({ value, height = 6 }: { value: number; height?: number }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <View style={[styles.track, { height, borderRadius: height / 2 }]}>
      <View style={[styles.fill, { width: `${pct}%`, height }]} />
    </View>
  );
}

/** Tek rozet kartı: kazanıldıysa açıklama, kilitliyse nasıl kazanılacağı ve ilerleme. */
export function BadgeCard({ progress: { badge: b, current, target, earned }, first }: { progress: BadgeProgress; first?: boolean }) {
  return (
    <View style={first ? styles.badge : [styles.badge, styles.badgeLine]}>
      <View style={{ marginRight: 14 }}>
        <BadgeArt id={b.id} earned={earned} size={60} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.badgeName, !earned && { color: colors.muted }]}>{b.name}</Text>
        <Text style={styles.badgeDesc}>{earned ? b.description : b.howTo}</Text>
        {!earned && target > 1 ? (
          <View style={styles.progressRow}>
            <View style={{ flex: 1, marginRight: 8 }}>
              <ProgressBar value={current / target} />
            </View>
            <Text style={styles.progressText}>
              {current}/{target}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  title: { ...type.largeTitle, marginTop: 2 },
  summary: { ...type.headline, color: colors.accentText, marginTop: 4 },
  track: { backgroundColor: colors.line, overflow: 'hidden' },
  fill: { backgroundColor: colors.accent },
  badge: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14 },
  badgeLine: { borderTopWidth: 1, borderTopColor: colors.line },
  badgeName: { ...type.headline },
  badgeDesc: { ...type.footnote, marginTop: 2 },
  progressRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  progressText: { ...type.caption, fontWeight: '700' },
}));
