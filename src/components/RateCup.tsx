import { useMemo, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { StarInput } from './Stars';
import { tr } from '../i18n/tr';
import { rateEntry } from '../lib/storage';
import { tasteReply } from '../lib/taste';
import type { CupEntry } from '../lib/types';
import { type, themed } from '../theme';

/** Yıldızsız fincana sayfasından yıldız: düzenleme ekranı açılmadan. Dokunulan yıldız hemen kaydedilir. */
export function RateCup({ id, entries, onSaved, onStart, ask = tr.rating.ask }: { id: string; entries: CupEntry[] | null; onSaved?: (e: CupEntry) => void; /** İlk dokunuşta, kayıttan önce */ onStart?: () => void; ask?: string }) {
  const [stars, setStars] = useState<number | null>(null);
  const saved = useRef<number | null>(null);
  const last = useRef(0);

  async function rate(v: number | null) {
    const turn = ++last.current;
    setStars(v);
    onStart?.();
    try {
      const entry = await rateEntry(id, v);
      saved.current = v;
      if (turn === last.current) onSaved?.(entry);
    } catch {
      if (turn !== last.current) return; // arkadan gelen dokunuş kendi sonucunu gösterir
      setStars(saved.current);
      Alert.alert(tr.capture.saveError);
    }
  }

  // Yıldızdan sonra tat motorunun cevabı (söyleyecek yeni bir şey varsa)
  const reply = useMemo(() => (stars && entries ? tasteReply(entries, id, stars) : null), [entries, id, stars]);
  const line = !reply ? null : reply.kind === 'left' ? tr.taste.learning(reply.left) : reply.kind === 'favorite' ? tr.rating.favorite(tr.methods[reply.method]) : tr.rating[reply.kind];
  return (
    <View style={styles.wrap}>
      <Text style={styles.ask}>{stars ? tr.rating.thanks : ask}</Text>
      <StarInput value={stars} onChange={rate} size={30} />
      {line ? <Text accessibilityLiveRegion="polite" style={styles.hint}>{line}</Text> : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  wrap: { gap: 6, alignSelf: 'stretch' },
  ask: { ...type.subhead, fontWeight: '600' },
  hint: { ...type.footnote },
}));
