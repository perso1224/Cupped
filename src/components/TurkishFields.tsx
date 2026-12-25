import { StyleSheet, Text, View } from 'react-native';
import { tr } from '../i18n/tr';
import { trNum } from '../lib/progress';
import { lastHomeNote } from '../lib/turkish';
import { SUGARS, type CupEntry, type Method, type Sugar } from '../lib/types';
import { colors, themed, type } from '../theme';
import { formStyles } from './CupDetailFields';
import { Chip } from './ui';

/** Türk kahvesi seçilince yöntemin altında: şeker, tek dokunuş, isteğe bağlı. */
export function SugarField({ value, onToggle }: { value: Sugar | null; onToggle: (s: Sugar) => void }) {
  return (
    <View style={styles.box}>
      <Text accessibilityRole="header" style={styles.label}>{tr.turkish.sugarLabel}</Text>
      <View style={formStyles.chips}>
        {SUGARS.map((s) => (
          <Chip key={s} label={tr.turkish.sugar[s]} selected={value === s} onPress={() => onToggle(s)} />
        ))}
      </View>
    </View>
  );
}

/** Evde aynı yöntemle yapılan son fincanın notu, tek sakin satır. Yalnız gösterir, not alanını doldurmaz. */
export function LastNote({ history, method, home }: { history: CupEntry[]; method: Method | null; home: boolean }) {
  const last = home ? lastHomeNote(history, method) : null;
  if (!last) return null;
  const dose = last.doseG ? `${trNum(last.doseG)} g` : null;
  const line = (stars: string | null) => tr.turkish.lastTime([dose, stars, last.note].filter(Boolean).join(', '));
  return (
    <Text style={styles.last} numberOfLines={2} accessibilityLabel={line(last.rating ? tr.turkish.stars(last.rating) : null)}>
      {line(last.rating ? `★${last.rating}` : null)}
    </Text>
  );
}

const styles = themed(() => StyleSheet.create({
  box: { marginTop: 4 },
  label: { ...type.footnote, fontWeight: '700', color: colors.muted, marginBottom: 8 },
  last: { ...type.footnote, color: colors.muted, marginTop: 8 },
}));
