import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { InfoSheet } from './ChoiceSheet';
import { Icon } from './Icon';
import { RateCup } from './RateCup';
import { PressScale } from './motion';
import { Card } from './ui';
import { LOCALE } from '../i18n/lang';
import { tr } from '../i18n/tr';
import { cupDate } from '../lib/cupDay';
import { computeTaste, cupToRate, type Favorite } from '../lib/taste';
import { favoriteName } from '../lib/tasteText';
import type { CupEntry } from '../lib/types';
import { useNow } from '../lib/useNow';
import { colors, type, themed } from '../theme';

const one = (x: number) => x.toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function favoriteText(f: Favorite): string {
  switch (f.kind) {
    case 'learning':
      return tr.taste.learning(f.left);
    case 'rateHabit':
      return tr.taste.rateHabit(tr.methods[f.habit]);
    case 'other':
      return tr.taste.other(tr.methods[f.habit]);
    case 'tied':
      return `${f.method === f.habit ? tr.taste.same : tr.taste.other(tr.methods[f.habit])} ${tr.taste.tied}`;
    default:
      return tr.taste[f.kind];
  }
}

/** Damak tipinin altındaki kart: en çok içtiğin değil, yıldızlarına göre sevdiğin (lib/taste.ts). */
export function TasteCard({ entries }: { entries: CupEntry[] }) {
  const t = useMemo(() => computeTaste(entries), [entries]);
  const [help, setHelp] = useState(false);
  const now = useNow();
  // Kart yıldız isterken verebileceği yeri de gösterir. Yıldız verilen fincan, cevabı okunabilsin diye yerinde kalır.
  const [kept, setKept] = useState<string | null>(null);
  const another = cupToRate(entries, t.favorite, now);
  const ask = entries.find((e) => e.id === kept) ?? another;
  const f = t.favorite;
  return (
    <Card style={{ marginTop: 12 }}>
      <Text accessibilityRole="header" style={styles.title}>{tr.taste.title}</Text>
      {'method' in f ? <Text style={styles.name}>{favoriteName(f.method, f.kind === 'tied' ? f.place : undefined)}</Text> : null}
      <Text style={styles.text}>{favoriteText(f)}</Text>
      {ask ? (
        <View style={styles.row}>
          <RateCup
            key={ask.id}
            cup={ask}
            inCard
            entries={entries}
            ask={tr.taste.cup(tr.methods[ask.method], cupDate(ask).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' }))}
            onStart={() => setKept(ask.id)}
          />
          {ask.rating && another ? (
            <PressScale onPress={() => setKept(null)} hitSlop={12} scaleTo={0.96} accessibilityRole="button" style={styles.help}>
              <Text style={styles.helpText}>{tr.taste.nextCup}</Text>
            </PressScale>
          ) : null}
        </View>
      ) : null}
      {t.note ? <Row label={tr.taste.note} value={tr.notes[t.note.key]} /> : null}
      {t.origin ? <Row label={tr.taste.origin} value={t.origin.key} /> : null}
      {t.next ? <Row label={tr.taste.next} value={tr.methods[t.next.method]} hint={t.next.stars === null ? tr.taste.nextNew : tr.taste.nextStars(one(t.next.stars))} /> : null}
      {t.accuracy ? <Text style={styles.accuracy}>{tr.taste.accuracy(one(t.accuracy.error), t.accuracy.cups)}</Text> : null}
      <PressScale onPress={() => setHelp(true)} hitSlop={14} scaleTo={0.95} accessibilityRole="button" style={styles.help}>
        <Icon name="help-circle-outline" size={16} color={colors.accentText} />
        <Text style={styles.helpText}>{tr.taste.help}</Text>
      </PressScale>
      <InfoSheet visible={help} title={tr.taste.title} body={tr.taste.helpBody} onClose={() => setHelp(false)} />
    </Card>
  );
}

function Row({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={[label, value, hint].filter(Boolean).join('. ')}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
      {hint ? <Text style={styles.label}>{hint}</Text> : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  title: { ...type.footnote, fontWeight: '600' },
  name: { ...type.title2, marginTop: 2 },
  text: { ...type.subhead, marginTop: 6, lineHeight: 21 },
  row: { marginTop: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  label: { ...type.footnote },
  value: { ...type.headline, marginVertical: 2 },
  accuracy: { ...type.footnote, marginTop: 14, lineHeight: 18 },
  help: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5, marginTop: 12 },
  helpText: { ...type.footnote, color: colors.accentText, fontWeight: '600' },
}));
