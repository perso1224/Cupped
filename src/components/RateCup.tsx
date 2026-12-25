import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, Platform, StyleSheet, Text, View } from 'react-native';
import { StarInput } from './Stars';
import { tr } from '../i18n/tr';
import { rateEntry } from '../lib/storage';
import { tasteReply } from '../lib/taste';
import { favoriteName } from '../lib/tasteText';
import type { CupEntry } from '../lib/types';
import { type, themed } from '../theme';

type Props = {
  cup: CupEntry;
  entries: CupEntry[] | null;
  onSaved?: (e: CupEntry) => void;
  /** İlk dokunuşta, kayıttan önce */
  onStart?: () => void;
  ask?: string;
  /** Tat kartının içinde: kart kalan yıldızı ve favoriyi zaten söyler */
  inCard?: boolean;
};

/** Yıldızsız fincana sayfasından yıldız: düzenleme ekranı açılmadan. Dokunulan yıldız hemen kaydedilir. */
export function RateCup({ cup, entries, onSaved, onStart, ask = tr.rating.ask, inCard }: Props) {
  // Kayıt sürerken dokunulan yıldız, bitince fincanın kendi yıldızı (başka yerde değişmiş olabilir) görünür
  const [pending, setPending] = useState<number | null | undefined>(undefined);
  const stars = pending === undefined ? (cup.rating ?? null) : pending;
  const last = useRef(0);
  const [now] = useState(() => Date.now());

  async function rate(v: number | null) {
    const turn = ++last.current;
    setPending(v);
    onStart?.();
    try {
      const saved = await rateEntry(cup.id, v);
      onSaved?.(saved);
    } catch {
      if (turn === last.current) Alert.alert(tr.capture.saveError);
    }
    if (turn === last.current) setPending(undefined);
  }

  // Yıldızdan sonra tat motorunun cevabı (söyleyecek yeni bir şey varsa)
  const reply = useMemo(() => (stars && entries ? tasteReply(entries, cup.id, stars, now) : null), [entries, cup.id, stars, now]);
  const line =
    !reply || (inCard && (reply.kind === 'left' || reply.kind === 'favorite'))
      ? null
      : reply.kind === 'left'
        ? tr.taste.learning(reply.left)
        : reply.kind === 'favorite'
          ? tr.rating.favorite(favoriteName(reply.method, reply.place))
          : tr.rating[reply.kind];

  // iOS'ta accessibilityLiveRegion yok; yıldız ararken her adımda konuşmasın diye beklenir
  useEffect(() => {
    if (!line || Platform.OS !== 'ios') return;
    const t = setTimeout(() => AccessibilityInfo.announceForAccessibility(line), 1200);
    return () => clearTimeout(t);
  }, [line]);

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
