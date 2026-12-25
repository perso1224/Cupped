// "Geçen yıl / geçen ay bugün": fotoğraflı anı kartı. Dokununca o fincan açılır. Fotoğrafsız anı Öne Çıkanlar'da satır olarak kalır.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { tr } from '../i18n/tr';
import { photoUrl } from '../lib/storage';
import type { CupEntry } from '../lib/types';
import { colors, fonts, themed } from '../theme';
import { haptic, PressScale } from './motion';
import { placeLabel } from './ShareCard';

export function MemoryCard({ entry, ago }: { entry: CupEntry; ago: 'year' | 'month' }) {
  const uri = photoUrl(entry.photoUri);
  if (!uri) return null;
  const kicker = ago === 'year' ? tr.insight.memoryYear : tr.insight.memoryMonth;
  const line = [placeLabel(entry), tr.methods[entry.method]].filter(Boolean).join(' · ');
  return (
    <PressScale
      onPress={() => {
        haptic.light();
        router.push(`/cup/${entry.id}`);
      }}
      scaleTo={0.985}
      accessibilityLabel={`${kicker}. ${line}`}
      style={styles.card}
    >
      <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" accessibilityIgnoresInvertColors />
      {/* Yazı açık renk fotoğrafta da okunsun */}
      <View style={styles.scrim}>
        <Text style={styles.kicker}>{kicker}</Text>
        <Text style={styles.line} numberOfLines={2}>
          {line}
        </Text>
      </View>
    </PressScale>
  );
}

const styles = themed(() => StyleSheet.create({
  card: { marginTop: 14, borderRadius: 22, overflow: 'hidden', aspectRatio: 16 / 9, justifyContent: 'flex-end', backgroundColor: colors.surface },
  scrim: { backgroundColor: 'rgba(20,12,8,0.62)', paddingHorizontal: 18, paddingVertical: 12 },
  kicker: { color: '#FFFFFF', fontSize: 13, fontWeight: '600', opacity: 0.9 },
  line: { color: '#FFFFFF', fontSize: 20, fontFamily: fonts.heavy, marginTop: 2 },
}));
