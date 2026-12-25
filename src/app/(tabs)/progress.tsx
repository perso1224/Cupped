import { router } from 'expo-router';
import { withThemeScope } from '../../components/ThemeScope';
import { useTwoColumns } from '../../lib/contentWidth';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CupRow } from '../../components/CupRow';
import { ListRow, ListSection } from '../../components/List';
import { CountUp, FadeIn, GrowBar } from '../../components/motion';
import { TrendChart } from '../../components/TrendChart';
import { DashMark } from '../../components/WeekChart';
import { Bean } from '../../components/coffee';
import { Card, PillButton, Segmented } from '../../components/ui';
import { tr } from '../../i18n/tr';
import { getPalateType } from '../../lib/palate';
import { levelProgress } from '../../lib/home';
import { addDays, currentStreak, dayKey, inRange, periodRange, periodReport, scoreTrend, startOfMonth, startOfWeek, wallYear, weekDots, yearWrappedFor, type TrendRange } from '../../lib/progress';
import { useEntries } from '../../lib/useEntries';
import { useNow } from '../../lib/useNow';
import { colors, layout, tint, type, themed, paper } from '../../theme';
import { useTabBarSpace, useTabScrollRef } from '../../components/TabBar';

export default withThemeScope(Progress);

function Progress() {
  const insets = useSafeAreaInsets();
  // Tablette iki sütun: solda seviye ve grafik, sağda dönem raporu; dar alanda tek sütun
  const { two, pad: pagePad, onLayout } = useTwoColumns();
  const tabSpace = useTabBarSpace();
  const scrollRef = useTabScrollRef();
  const entriesList = useEntries();
  const entries = entriesList ?? [];
  const [kind, setKind] = useState<'week' | 'month'>('week');
  // Yeni kullanıcıda (ilk fincan bir aydan yeniyse) grafik son 1 ayla açılır; 3 ayda boş görünmesin
  const [picked, setRange] = useState<TrendRange | null>(null);

  // Tüm geçmişi dolaşan hesaplar yalnız fincanlar, dönem, aralık ya da gün değişince (binlerce fincanda her
  // dokunuşta yüzlerce ms tutardı)
  const today = dayKey(new Date(useNow()));
  const { report, palate, diff, level, yearWrap, openWallYear, streak, dots, range, trend, hasPrev } = useMemo(() => {
    const entries = entriesList ?? [];
    const now = new Date();
    const ws = startOfWeek(now);
    const ms = startOfMonth(now);
    const report =
      kind === 'week'
        ? periodReport(entries, ws, addDays(ws, 7))
        : periodReport(entries, ms, new Date(now.getFullYear(), now.getMonth() + 1, 1));
    const palate = report.palateTypeId ? getPalateType(report.palateTypeId) : null;
    const prev = periodRange(kind, -1, now);
    const hasPrev = entries.some((e) => inRange(e, prev.start, prev.end));
    // Önceki döneme göre ortalama skor farkı (uygulamanın her yerinde aynı sayı: fincan skoru ortalaması)
    const prevAvg = hasPrev ? periodReport(entries, prev.start, prev.end).avg : null;
    const diff = prevAvg !== null && report.cups ? report.avg - prevAvg : null;
    const level = levelProgress(entries);
    const yearWrap = yearWrappedFor(entries, now);
    const openWallYear = wallYear(entries, now);
    const streak = currentStreak(entries, now);
    const dots = weekDots(entries, now);
    const firstAt = entries.length ? entries.reduce((m, e) => (e.createdAt < m ? e.createdAt : m), entries[0].createdAt) : null;
    const isNew = !firstAt || now.getTime() - Date.parse(firstAt) < 31 * 86400000;
    const range: TrendRange = picked ?? (isNew ? '1m' : '3m');
    const trend = scoreTrend(entries, range, now);
    return { report, palate, diff, level, yearWrap, openWallYear, streak, dots, range, trend, hasPrev };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- today yalnız gün değişince yenilemek için
  }, [entriesList, kind, picked, today]);
  const trendAvg = trend.avg ?? 0;
  const trendMsg =
    // Erken yargı olmasın: en az 4 günlük veri
    trend.change === null || trend.points.length < 4 ? null : trend.change >= 2 ? tr.progress.trendUp(trend.change) : trend.change <= -2 ? tr.progress.trendDown(-trend.change) : tr.progress.trendFlat;

  return (
    <ScrollView showsVerticalScrollIndicator={false}
      ref={scrollRef}
      onLayout={onLayout}
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingTop: insets.top + layout.topPad, paddingHorizontal: layout.screenPad + pagePad, paddingBottom: tabSpace }}
    >
      <Text accessibilityRole="header" style={styles.title}>{tr.progress.title}</Text>

      <View style={two ? styles.columns : undefined}>
      <View style={two ? styles.column : undefined}>
      {/* Tek kabarık kart: solda seviye, sağda seri, altta haftanın günleri */}
      <Card raised style={styles.topCard}>
        <View style={styles.topRow}>
          <View style={styles.levelBody}>
            <Text style={styles.label}>{tr.progress.yourLevel}</Text>
            <View style={styles.levelStamp}>
              <Text style={styles.levelName} numberOfLines={1} adjustsFontSizeToFit>
                {level?.level ?? '–'}
              </Text>
            </View>
            <View style={styles.barTrack}>
              <GrowBar style={styles.barFill} fraction={(level?.fraction ?? 0) > 0 ? Math.max(0.04, level?.fraction ?? 0) : 0} value={level?.fraction ?? 0} label={tr.a11y.levelBar} />
            </View>
            <Text style={styles.small} numberOfLines={3}>
              {level ? (level.next ? tr.progress.toNext(level.next) : tr.progress.topLevel) : tr.progress.levelEmpty}
            </Text>
          </View>
          <View style={styles.topSep} />
          <View style={styles.streakBody}>
            <Bean size={30} />
            <CountUp value={streak} style={styles.streakNum} />
            <Text style={styles.label}>{tr.progress.streakTitle}</Text>
          </View>
        </View>
        <View style={styles.dots}>
          {dots.map((d, i) => (
            <View key={d.key} style={{ alignItems: 'center', gap: 5 }}>
              <Text style={[styles.dotLetter, d.isToday && { color: colors.text }]} maxFontSizeMultiplier={1.3}>{tr.weekdaysShort[i]}</Text>
              <View style={[styles.dot, d.done && styles.dotOn, d.isToday && styles.dotToday]} />
            </View>
          ))}
        </View>
      </Card>

      {/* Skor gelişimi grafiği */}
      <View style={paper.rule}>
        <View style={styles.trendHead}>
          <Text style={styles.cardTitle}>{tr.progress.trendTitle}</Text>
          {trend.points.length ? (
            <View style={styles.chip}>
              <DashMark />
              <Text style={styles.chipText}>{tr.progress.trendAvg(trendAvg)}</Text>
            </View>
          ) : null}
        </View>
        {trend.points.length >= 2 ? (
          <View style={{ marginTop: 12 }}>
            <TrendChart key={range} points={trend.points} avg={trend.avg} weekly={range !== '1m'} />
          </View>
        ) : (
          <Text style={[styles.small, { marginVertical: 28, textAlign: 'center' }]}>{tr.progress.trendNeedMore}</Text>
        )}
        <View style={{ marginTop: 12 }}>
          <Segmented
            value={range}
            onChange={setRange}
            options={(['1m', '3m', '1y', 'all'] as const).map((r) => ({ value: r, label: tr.progress.ranges[r] }))}
          />
        </View>
        {trendMsg ? (
          <View style={[styles.msg, trend.change !== null && trend.change <= -2 && { backgroundColor: colors.accentSoft }]}>
            <Text style={[styles.msgText, trend.change !== null && trend.change <= -2 && { color: colors.accentText }]}>{trendMsg}</Text>
          </View>
        ) : null}
      </View>

      </View>

      <View style={two ? styles.column : undefined}>
      <View style={two ? undefined : paper.rule}>
        <Text accessibilityRole="header" style={styles.section}>{tr.progress.periodReport}</Text>
      </View>
      <Segmented
        value={kind}
        onChange={setKind}
        options={[
          { value: 'week', label: tr.progress.week },
          { value: 'month', label: tr.progress.month },
        ]}
      />

      <FadeIn index={0} key={kind}>
        <View style={{ marginTop: 18 }}>
          <Text style={styles.label}>{kind === 'week' ? tr.progress.weekAvg : tr.progress.monthAvg}</Text>
          {report.cups ? <CountUp value={report.avg} style={styles.big} /> : <Text style={styles.big} maxFontSizeMultiplier={1.3}>–</Text>}
          {report.cups ? (
            <Text style={[styles.label, diff !== null && diff > 0 && { color: colors.success }]}>
              {diff === null ? tr.progress.firstPeriod(kind) : tr.progress.vsPrev(kind, diff)}
            </Text>
          ) : null}
          <View style={styles.grid}>
            <Stat value={report.cups} label={tr.progress.cups} />
            <Stat value={report.places} label={tr.progress.places} />
            {kind === 'month' ? (
              <Stat value={report.newPlaces} label={tr.progress.newPlaces} />
            ) : (
              <Stat value={report.methods} label={tr.progress.methods} />
            )}
          </View>
          {palate ? (
            <>
              <Text style={[styles.label, { marginTop: 8 }]}>{tr.progress.periodType}</Text>
              <Text style={styles.typeName}>{palate.name}</Text>
            </>
          ) : null}
        </View>
      </FadeIn>

      {report.cups === 0 ? <Text style={styles.empty}>{tr.progress.empty}</Text> : null}

      {report.best ? (
        <FadeIn index={1} key={`best-${kind}`}>
          <View style={paper.rule}>
            <Text accessibilityRole="header" style={[styles.section, { marginBottom: 4 }]}>{kind === 'week' ? tr.progress.bestCup : tr.progress.bestCupMonth}</Text>
            <View style={paper.rows}>
              <CupRow entry={report.best} plain />
            </View>
          </View>
        </FadeIn>
      ) : null}

      <FadeIn index={2}>
        {report.cups > 0 ? (
          <PillButton
            label={kind === 'week' ? tr.wrapped.weekTitle : tr.wrapped.monthTitle}
            icon="play"
            variant="accent"
            onPress={() => router.push({ pathname: '/wrapped', params: { period: kind, offset: '0' } })}
            style={{ marginTop: 20 }}
          />
        ) : null}
        {/* Diğer bağlantılar: dört alt alta düğme yerine Profil > Koleksiyon gibi gruplu liste */}
        {entries.length > 0 ? (
          <ListSection flat>
            {hasPrev ? (
              <ListRow
                icon="play-back"
                tint={tint.amber}
                title={kind === 'week' ? tr.wrapped.lastWeek : tr.wrapped.lastMonth}
                chevron
                onPress={() => router.push({ pathname: '/wrapped', params: { period: kind, offset: '-1' } })}
              />
            ) : null}
            {/* Yıllık özet: Aralık boyunca bu yıl, Ocak'ın ilk iki haftası geçen yıl */}
            {yearWrap ? (
              <ListRow
                icon="sparkles"
                tint={tint.cherry}
                title={tr.wrapped.yearOpen(yearWrap.year)}
                chevron
                onPress={() => router.push({ pathname: '/wrapped', params: { period: 'year', offset: String(yearWrap.offset) } })}
              />
            ) : null}
            <ListRow icon="grid" tint={tint.espresso} title={tr.wall.open} chevron onPress={() => router.push({ pathname: '/wall', params: { year: String(openWallYear) } })} />
            <ListRow icon="time" tint={tint.slate} title={tr.progress.history} chevron onPress={() => router.push('/history')} />
          </ListSection>
        ) : null}
      </FadeIn>
      </View>
      </View>
    </ScrollView>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.stat}>
      <CountUp value={value} style={styles.statValue} />
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  title: { ...type.largeTitle, marginBottom: 14 },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 24 },
  column: { flex: 1, minWidth: 0 },
  topCard: { padding: 18 },
  topRow: { flexDirection: 'row', gap: 16 },
  topSep: { width: 1, backgroundColor: colors.line },
  // Seviye adı dolu, yumuşak bir etikette (kesikli çerçeve yer tutucu gibi görünüyordu)
  levelStamp: { alignSelf: 'flex-start', maxWidth: '100%', backgroundColor: colors.accentSoft, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2, marginTop: 6 },
  levelBody: { flex: 1.2, minWidth: 0 },
  levelName: { ...type.title2, color: colors.accentText },
  barTrack: { height: 6, borderRadius: 3, backgroundColor: colors.line, overflow: 'hidden', marginTop: 10 },
  barFill: { height: 6, borderRadius: 3, backgroundColor: colors.text },
  small: { ...type.footnote, marginTop: 8 },
  streakBody: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center' },
  streakNum: { ...type.number, marginTop: 2 },
  dots: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.line },
  dotLetter: { fontSize: 13, fontWeight: '600', color: colors.muted },
  dot: { width: 18, height: 18, borderRadius: 9, backgroundColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  dotOn: { backgroundColor: tint.espresso },
  dotToday: { borderWidth: 2, borderColor: colors.accent },
  trendHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardTitle: { ...type.headline },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  chipText: { fontSize: 13, fontWeight: '700', color: colors.text },
  msg: { marginTop: 12, backgroundColor: colors.successSoft, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 10 },
  msgText: { fontSize: 13, fontWeight: '600', color: colors.success, textAlign: 'center' },
  label: { ...type.footnote, fontWeight: '600' },
  big: { ...type.display, fontSize: 56 },
  typeName: { ...type.title2, marginTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12 },
  stat: { width: '33.33%', paddingVertical: 8 },
  statValue: { ...type.stat },
  statLabel: { ...type.footnote },
  section: { ...type.title2, marginBottom: 12 },
  empty: { ...type.subhead, marginTop: 16, textAlign: 'center' },
}));
