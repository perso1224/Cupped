import { router } from 'expo-router';
import { Image } from 'expo-image';
import { Fragment, useMemo, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, Text, View } from 'react-native';
import { CupRow } from './CupRow';
import { Icon } from './Icon';
import { PressScale, haptic } from './motion';
import { LOCALE } from '../i18n/lang';
import { tr, upper } from '../i18n/tr';
import { cupDate } from '../lib/cupDay';
import { cupsByDay, monthDate, monthOf, monthWeeks } from '../lib/calendar';
import { dayKey } from '../lib/progress';
import { thumbUrl } from '../lib/storage';
import type { CupEntry } from '../lib/types';
import { useNow } from '../lib/useNow';
import { colors, fonts, radius, type, themed } from '../theme';

const longDay = (key: string) => new Date(`${key}T12:00:00`).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });

/** Geçmişin takvim görünümü: günün en yüksek puanlı fincanı. Tek fincanlı gün fincanı açar, çok fincanlı gün altta listelenir. */
export function CupCalendar({ list, onOpen, selectedId }: { list: CupEntry[]; onOpen?: (id: string) => void; selectedId?: string }) {
  const today = new Date(useNow());
  const thisMonth = monthOf(today);
  const todayKey = dayKey(today);
  const days = useMemo(() => cupsByDay(list), [list]);
  const [first, last] = useMemo(() => {
    const months = list.map((e) => monthOf(cupDate(e)));
    return [Math.min(thisMonth, ...months), Math.max(thisMonth, ...months)];
  }, [list, thisMonth]);
  // Arama ya da silme aralığı daraltırsa gösterilen ay aralıkta kalır
  const [wanted, setMonth] = useState<number | null>(null);
  const latest = list.length ? monthOf(cupDate(list[0])) : thisMonth;
  const month = Math.max(first, Math.min(last, wanted ?? latest));
  const [picked, setPicked] = useState<string | null>(null);
  const weeks = useMemo(() => monthWeeks(month), [month]);
  const monthCups = weeks.flat().reduce((n, k) => n + ((k && days.get(k)?.length) || 0), 0);
  const shown = picked && weeks.flat().includes(picked) ? (days.get(picked) ?? []) : [];
  const name = monthDate(month).toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' });

  function move(by: number) {
    haptic.select();
    setPicked(null);
    setMonth(month + by);
    if (Platform.OS === 'ios') {
      // iOS'ta accessibilityLiveRegion yok: yeni ay VoiceOver'a söylenir
      const n = monthWeeks(month + by).flat().reduce((sum, k) => sum + ((k && days.get(k)?.length) || 0), 0);
      AccessibilityInfo.announceForAccessibility(`${monthDate(month + by).toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' })}, ${tr.history.cups(n)}`);
    }
  }
  function open(key: string, cups: CupEntry[]) {
    if (cups.length === 1) {
      if (onOpen) {
        setPicked(null);
        onOpen(cups[0].id);
      } else router.push(`/cup/${cups[0].id}`);
    } else {
      haptic.select();
      setPicked(picked === key ? null : key);
    }
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <PressScale onPress={() => move(-1)} disabled={month <= first} hitSlop={8} accessibilityLabel={tr.history.prevMonth} style={[styles.arrow, month <= first && styles.off]}>
          <Icon name="chevron-back" size={20} />
        </PressScale>
        <View style={{ alignItems: 'center', flexShrink: 1 }} accessibilityLiveRegion="polite">
          <Text style={styles.month}>{name.charAt(0).toLocaleUpperCase(LOCALE) + name.slice(1)}</Text>
          <Text style={styles.count}>{tr.history.cups(monthCups)}</Text>
        </View>
        <PressScale onPress={() => move(1)} disabled={month >= last} hitSlop={8} accessibilityLabel={tr.history.nextMonth} style={[styles.arrow, month >= last && styles.off]}>
          <Icon name="chevron-forward" size={20} />
        </PressScale>
      </View>
      <View style={styles.week} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {tr.weekdaysShort.map((d) => (
          <Text key={d} maxFontSizeMultiplier={1.3} style={styles.weekday}>{d}</Text>
        ))}
      </View>
      {weeks.map((w, i) => (
        <View key={i} style={styles.week}>
          {w.map((key, j) => {
            if (!key) return <View key={j} style={styles.cell} />;
            const cups = days.get(key);
            const num = Number(key.slice(8));
            if (!cups)
              return (
                <View key={key} style={styles.cell}>
                  <View style={[styles.box, key === todayKey && styles.today]}>
                    <Text maxFontSizeMultiplier={1.2} style={styles.empty}>{num}</Text>
                  </View>
                </View>
              );
            const thumb = thumbUrl(cups[0].photoUri);
            const beside = cups.length === 1 && cups[0].id === selectedId; // tablette yanda açık olan fincan
            return (
              <PressScale
                key={key}
                onPress={() => open(key, cups)}
                scaleTo={0.92}
                accessibilityLabel={`${longDay(key)}, ${tr.history.cups(cups.length)}, ${tr.card.cupScore} ${cups[0].score}`}
                accessibilityState={{ expanded: cups.length > 1 ? picked === key : undefined, selected: onOpen && cups.length === 1 ? beside : undefined }}
                style={styles.cell}
              >
                <View style={[styles.box, styles.full, key === todayKey && styles.today, (picked === key || beside) && styles.picked]}>
                  {thumb ? <Image source={{ uri: thumb }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" recyclingKey={thumb} /> : null}
                  {thumb ? <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(17,17,17,0.38)' }]} /> : null}
                  <Text maxFontSizeMultiplier={1.2} style={styles.num}>{num}</Text>
                  {cups.length > 1 ? (
                    <View style={styles.dots}>
                      {cups.slice(0, 3).map((e) => (
                        <View key={e.id} style={styles.dot} />
                      ))}
                    </View>
                  ) : null}
                </View>
              </PressScale>
            );
          })}
        </View>
      ))}
      {shown.length ? (
        <>
          <Text accessibilityRole="header" style={styles.dayTitle}>{upper(longDay(picked!))}</Text>
          <View style={styles.group}>
            {shown.map((e, i) => (
              <Fragment key={e.id}>
                {i > 0 ? <View style={styles.separator} /> : null}
                <CupRow entry={e} timeOnly plain onOpen={onOpen} selected={!!onOpen && e.id === selectedId} />
              </Fragment>
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  wrap: { marginTop: 18 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  arrow: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card },
  off: { opacity: 0.35 },
  month: { ...type.headline, textAlign: 'center' },
  count: { ...type.footnote, marginTop: 2 },
  week: { flexDirection: 'row' },
  weekday: { ...type.footnote, flex: 1, textAlign: 'center', marginBottom: 6, fontWeight: '600' },
  cell: { flex: 1, padding: 2 },
  box: { aspectRatio: 1, borderRadius: 11, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  full: { backgroundColor: '#2B1A12' },
  today: { borderWidth: 2, borderColor: colors.accent },
  picked: { borderWidth: 2, borderColor: colors.text },
  empty: { ...type.footnote, color: colors.muted },
  num: { color: '#FAF8F5', fontFamily: fonts.display, fontSize: 16 },
  dots: { position: 'absolute', bottom: 4, flexDirection: 'row', gap: 3 },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: '#FAF8F5' },
  dayTitle: { ...type.sectionHeader, marginTop: 22, marginBottom: 6, marginLeft: 4 },
  group: { backgroundColor: colors.card, borderRadius: radius.group, overflow: 'hidden' },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line, marginLeft: 92 },
}));
