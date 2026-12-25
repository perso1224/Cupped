import { router } from 'expo-router';
import { sugarOf } from '../lib/turkish';
import { cupDate } from '../lib/cupDay';
import { useContentSize } from '../lib/contentWidth';
import { Image } from 'expo-image';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Stars } from './Stars';
import { MethodGlyph } from './Glyph';
import { PressScale } from './motion';
import { tr } from '../i18n/tr';
import { thumbUrl } from '../lib/storage';
import type { CupEntry } from '../lib/types';
import { colors, isDark, type, themed } from '../theme';
import { placeLabel } from './ShareCard';
import { Card } from './ui';
import { HOUR, LOCALE } from '../i18n/lang';

export function timeLabel(d: Date) {
  return (
    d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' }) +
    ' · ' +
    d.toLocaleTimeString(LOCALE, { hour: HOUR, minute: '2-digit' })
  );
}

/** timeOnly: gün başlığı altında listelenirken sadece saat (tarih tekrar etmesin). */
/** plain: gruplu liste içinde (kartsız, gölgesiz) satır. */
/** onOpen: fincanı sayfa açmak yerine yanda göster (tablet); selected: yanda açık olan satır. */
export function CupRow({ entry, timeOnly, plain, onOpen, selected }: { entry: CupEntry; timeOnly?: boolean; plain?: boolean; onOpen?: (id: string) => void; selected?: boolean }) {
  const Wrap = plain ? View : Card;
  const thumb = thumbUrl(entry.photoUri);
  const { width } = useContentSize();
  const narrow = width < 360; // küçük ekranda daha küçük görsel, satır uzamasın
  const size = narrow ? 48 : 64;
  const bigText = useWindowDimensions().fontScale >= 1.3;
  // Şeker, yalnız satır rahatça sığdığında (küçük ekran ve büyük yazıda yöntem adı kesilmesin)
  const sugar = narrow || bigText ? null : sugarOf(entry);
  return (
    <PressScale
      onPress={() => (onOpen ? onOpen(entry.id) : router.push(`/cup/${entry.id}`))}
      scaleTo={0.985}
      accessibilityState={onOpen ? { selected: !!selected } : undefined}
    >
      <Wrap style={plain ? (selected ? [styles.plainRow, styles.selected] : styles.plainRow) : styles.row}>
        {selected ? <View style={styles.selectedBar} /> : null}
        {thumb ? (
          <Image source={{ uri: thumb }} style={[styles.thumb, { width: size, height: size }]} cachePolicy="memory-disk" recyclingKey={thumb} />
        ) : (
          // Fotoğrafsız fincan: yöntemin kendi simgesi, sade zeminde
          <View style={[styles.thumb, styles.thumbEmpty, { width: size, height: size, backgroundColor: colors.surface }]}>
            <MethodGlyph method={entry.method} size={narrow ? 22 : 28} color={colors.muted} strokeWidth={1.75} solid />
          </View>
        )}
        <View style={{ flex: 1, marginLeft: narrow ? 10 : 14 }}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {tr.methods[entry.method]}
            {sugar ? <Text style={styles.rowSugar}>{` · ${tr.turkish.sugar[sugar]}`}</Text> : null}
          </Text>
          {/* Büyük yazıda mekan adı (fincanın asıl ayırt edicisi) kesilmesin: iki satıra kadar */}
          <Text style={styles.rowSub} numberOfLines={bigText ? 2 : 1}>
            {placeLabel(entry)}
          </Text>
          <View style={styles.timeRow}>
            <Text style={styles.rowTime} numberOfLines={1}>
              {timeOnly
                ? cupDate(entry).toLocaleTimeString(LOCALE, { hour: HOUR, minute: '2-digit' })
                : timeLabel(cupDate(entry))}
            </Text>
            {narrow || bigText ? null : <Stars value={entry.rating} size={11} />}
          </View>
        </View>
        <Text style={styles.rowScore}>{entry.score}</Text>
      </Wrap>
    </PressScale>
  );
}

const styles = themed(() => StyleSheet.create({
  plainRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 14 },
  selected: { backgroundColor: colors.surface },
  selectedBar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, backgroundColor: colors.accent },
  row: { flexDirection: 'row', alignItems: 'center', padding: 12, marginBottom: 12 },
  thumb: { width: 64, height: 64, borderRadius: 14, ...(isDark ? { borderWidth: 1, borderColor: 'rgba(244,233,218,0.18)', opacity: 0.88 } : null) },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center', opacity: 1 },
  rowTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  rowSugar: { fontSize: 14, fontWeight: '400', color: colors.muted },
  rowSub: { fontSize: 14, color: colors.muted, marginTop: 2 },
  // 360 px'te "Dec 30 · 10:00 AM" ve yıldızlar yan yana sığmaz: saat kesilmesin, yıldızlar alta iner
  timeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 3, marginTop: 4 },
  rowTime: { flexShrink: 1, fontSize: 13, color: colors.muted },
  rowScore: { ...type.stat, minWidth: 44, textAlign: 'right', marginLeft: 8 },
}));
