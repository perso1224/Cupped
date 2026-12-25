import { StyleSheet, Text, View } from 'react-native';
import { tr } from '../i18n/tr';
import type { PlaceMemory } from '../lib/placeMemory';
import { colors, type, themed } from '../theme';
import { Card } from './ui';

/** Mekanın fincan listesinin başında: yöntem başına yıldız (fincan sayısıyla) ve son not. */
export function PlaceMemoryCard({ memory }: { memory: PlaceMemory }) {
  return (
    <Card raised style={{ marginTop: 14 }}>
      <Text style={styles.title} accessibilityRole="header">
        {memory.best ? tr.placeMemory.best(tr.methods[memory.best.method]) : tr.placeMemory.title}
      </Text>
      {memory.methods.map((m) => (
        <View key={m.method} style={styles.row} accessible accessibilityLabel={`${tr.methods[m.method]}, ${tr.placeMemory.stars(m.avg, m.rated)}`}>
          <Text style={styles.method}>{tr.methods[m.method]}</Text>
          <Text style={styles.stars}>{tr.placeMemory.stars(m.avg, m.rated)}</Text>
        </View>
      ))}
      {memory.note ? (
        <Text style={styles.note} numberOfLines={3}>
          {tr.placeMemory.note(memory.note)}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = themed(() => StyleSheet.create({
  title: { ...type.headline, color: colors.text, marginBottom: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12, marginTop: 6 },
  method: { ...type.subhead, color: colors.text },
  stars: { ...type.subhead, color: colors.muted },
  note: { ...type.footnote, color: colors.muted, marginTop: 12, lineHeight: 18 },
}));
