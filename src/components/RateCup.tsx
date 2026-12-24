import { useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { StarInput } from './Stars';
import { tr } from '../i18n/tr';
import { rateEntry } from '../lib/storage';
import { TASTE_RULES } from '../config/scoring.config';
import type { CupEntry } from '../lib/types';
import { type, themed } from '../theme';

/** Yıldızsız fincana sayfasından yıldız: düzenleme ekranı açılmadan. Dokunulan yıldız hemen kaydedilir. */
export function RateCup({ id, entries, onSaved }: { id: string; entries: CupEntry[] | null; onSaved: (e: CupEntry) => void }) {
  const [stars, setStars] = useState<number | null>(null);
  const saved = useRef<number | null>(null);
  const last = useRef(0);

  async function rate(v: number | null) {
    const turn = ++last.current;
    setStars(v);
    try {
      const entry = await rateEntry(id, v);
      saved.current = v;
      if (turn === last.current) onSaved(entry);
    } catch {
      if (turn !== last.current) return; // arkadan gelen dokunuş kendi sonucunu gösterir
      setStars(saved.current);
      Alert.alert(tr.capture.saveError);
    }
  }

  // Tat motoruna kaç yıldız kaldı (bu fincan dahil); yetince satır kalkar
  const rated = entries ? entries.filter((e) => e.rating && e.id !== id).length + (stars ? 1 : 0) : null;
  const left = rated === null ? 0 : TASTE_RULES.minRated - rated;
  return (
    <View style={styles.wrap}>
      <Text style={styles.ask}>{stars ? tr.rating.thanks : tr.rating.ask}</Text>
      <StarInput value={stars} onChange={rate} size={30} />
      {left > 0 ? <Text style={styles.hint}>{tr.rating.left(left)}</Text> : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  wrap: { marginTop: 12, gap: 6, alignSelf: 'stretch' },
  ask: { ...type.subhead, fontWeight: '600' },
  hint: { ...type.footnote },
}));
