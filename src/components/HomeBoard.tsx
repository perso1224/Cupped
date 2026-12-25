import { StyleSheet, Text, View } from 'react-native';
import { Bean, CupGauge } from './coffee';
import { LANG } from '../i18n/lang';
import { tr, upper } from '../i18n/tr';
import { cupDate } from '../lib/cupDay';
import { timeLabel } from '../lib/settings';
import { agoLabel, caffeineToday, weekPartAverages } from '../lib/home';
import { favorites, noteShares, pctText, weekDots } from '../lib/progress';
import type { CupEntry } from '../lib/types';
import { colors, fonts, isDark, tint, themed } from '../theme';

/**
 * Ana sayfanın kaydırmalı "menü tahtası" sayfaları (bugün, kafein, seri, tat, favoriler).
 * Ana sayfadan (app/(tabs)/index.tsx) ayrıldı; hesaplar orada yapılır, burada yalnızca çizilir.
 */

/**
 * Tahta renkleri: açık temada beyaz kart + koyu yazı (eski açık görünüm),
 * koyu temada koyu kahve zemin + krem yazı.
 */
const BOARD = themed(() => isDark
  ? { bg: '#2E1E15', text: '#F4E9DA', muted: '#CDBBA6', rule: 'rgba(246,235,221,0.18)', track: 'rgba(246,235,221,0.14)', faint: 'rgba(246,235,221,0.25)', bean: '#7A4A2A' }
  : { bg: colors.card, text: colors.text, muted: colors.muted, rule: colors.line, track: colors.line, faint: colors.line, bean: tint.espresso });
const sageOnDark = () => (isDark ? '#8FB08A' : tint.sage);
const STAR_COLOR = '#E3A43A';
const NOTE_COLORS = ['#D98B2B', '#C9604C', '#8FB08A', '#B99A7A'];

/** Kafe menüsü satırı: renkli nokta, ad, noktalı çizgi, değer. */
function MenuLine({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <View style={boardStyles.menuLine} accessible accessibilityLabel={`${label}: ${value}`}>
      <View style={[boardStyles.menuDot, { backgroundColor: color }]} />
      <Text style={boardStyles.menuLabel}>{label}</Text>
      {/* Menü noktaları: çizgiyle çizilir (yazıyla çizilince bazı ekranlarda sonda "…" çıkıyordu) */}
      <View style={boardStyles.menuLeader} />
      <Text style={boardStyles.menuValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

export type BoardData = {
  list: CupEntry[];
  todays: CupEntry[];
  todayScore: number;
  bestToday: CupEntry | null;
  parts: ReturnType<typeof weekPartAverages>;
  caffeine: ReturnType<typeof caffeineToday>;
  caffeineRef: number;
  showCaffeine: boolean;
  nowMs: number;
  streak: number;
  now: Date;
  longest: number;
  notesMap: ReturnType<typeof noteShares>;
  fav: ReturnType<typeof favorites>;
};

export function boardPages({ list, todays, todayScore, bestToday, parts, caffeine, caffeineRef, showCaffeine, nowMs, streak, now, longest, notesMap, fav }: BoardData) {
  const over = caffeine.mg > caffeineRef;
  // Son fincandan bu yana geçen süre her çizimde (önbelleğe alınmaz)
  const lastAt = list.reduce<string | null>((m, e) => (!m || e.createdAt > m ? e.createdAt : m), null);
  const minutesSinceLast = lastAt && nowMs ? Math.max(0, Math.round((Math.max(nowMs, Date.parse(lastAt)) - Date.parse(lastAt)) / 60000)) : null;

  // Ana sayfanın kaydırmalı "menü tahtası": en fazla 5 sayfa, hepsi aynı koyu kahve zeminde.
  const todayPage = (
    <View key="today" style={boardStyles.board}>
      <View style={boardStyles.boardTop}>
        <CupGauge size={104} fraction={todays.length ? todayScore / 100 : 0} method={bestToday?.method} label={bestToday ? tr.methods[bestToday.method] : undefined} onDark={isDark} />
        <View style={{ flex: 1, marginLeft: 16 }}>
          <Text style={boardStyles.boardKicker}>{upper(todays.length > 1 ? tr.home.todayBest : tr.home.todayScore)}</Text>
          <Text style={boardStyles.boardScore}>{todays.length ? todayScore : '–'}</Text>
          {bestToday ? null : <Text style={boardStyles.boardSub}>{tr.home.noCupToday}</Text>}
        </View>
      </View>
      <View style={boardStyles.boardRule} />
      <MenuLine color={tint.amber} label={tr.home.effortWeek} value={parts.cups ? `+${parts.effort.avg}` : '–'} />
      <MenuLine color={isDark ? '#E9725F' : tint.cherry} label={tr.home.discoveryWeek} value={parts.cups ? `+${parts.discovery.avg}` : '–'} />
      <MenuLine color={sageOnDark()} label={tr.home.depthWeek} value={parts.cups ? `+${parts.depth.avg}` : '–'} />
    </View>
  );

  const caffeinePage = (
    <View key="caffeine" style={boardStyles.board}>
      <Text style={boardStyles.boardKicker}>{upper(tr.home.caffeineToday)}</Text>
      <Text style={boardStyles.boardScore}>
        {caffeine.mg}
        <Text style={boardStyles.boardUnit}> mg</Text>
      </Text>
      <View style={boardStyles.boardTrack}>
        <View
          style={[
            boardStyles.boardFill,
            { width: `${Math.min(1, caffeine.mg / caffeineRef) * 100}%`, backgroundColor: over ? tint.cherry : tint.amber },
          ]}
        />
      </View>
      {over ? <Text style={[boardStyles.boardSub, { color: colors.danger, fontWeight: '700' }]}>{tr.home.caffeineOver}</Text> : null}
      <Text style={boardStyles.boardSub}>{tr.home.caffeineRef(caffeineRef)}</Text>
      {/* Gün çizgisi: bugünkü kahveler saatine göre (06:00–24:00) */}
      <View style={boardStyles.timeline}>
        <View style={boardStyles.timelineLine} />
        {todays.map((e) => {
          const d = cupDate(e);
          const h = d.getHours() + d.getMinutes() / 60;
          return <View key={e.id} style={[boardStyles.timelineDot, { left: `${Math.max(0, Math.min(1, (h - 6) / 18)) * 100}%` }]} />;
        })}
      </View>
      <View style={boardStyles.timelineLabels}>
        {(LANG === 'en' ? ['6 AM', '12 PM', '6 PM', '12 AM'] : ['06', '12', '18', '24']).map((t) => (
          <Text key={t} style={boardStyles.timelineLabel}>
            {t}
          </Text>
        ))}
      </View>
      <MenuLine color={tint.amber} label={tr.home.cupsToday} value={tr.home.cupsCount(caffeine.cups)} />
      <MenuLine color={tint.cherry} label={tr.home.lastCup} value={minutesSinceLast === null ? '—' : tr.home.ago(agoLabel(minutesSinceLast))} />
    </View>
  );

  const streakPage = (
    <View key="streak" style={boardStyles.board}>
      <View style={boardStyles.boardTop}>
        <Bean size={64} color={BOARD.bean} line={isDark ? BOARD.text : colors.onColor} />
        <View style={{ flex: 1, marginLeft: 16 }}>
          <Text style={boardStyles.boardKicker}>{upper(tr.home.board.streak)}</Text>
          <Text style={boardStyles.boardScore}>
            {streak}
            <Text style={boardStyles.boardUnit}> {tr.home.board.days(streak)}</Text>
          </Text>
          <Text style={boardStyles.boardSub}>{todays.length ? tr.home.board.streakDone : streak > 0 ? tr.home.board.streakKeep : tr.home.board.streakStart}</Text>
        </View>
      </View>
      <View style={boardStyles.boardRule} />
      <View style={boardStyles.weekDots}>
        {weekDots(list, now).map((d, i) => (
          <View key={d.key} style={{ alignItems: 'center', gap: 4 }}>
            <Text style={[boardStyles.timelineLabel, d.isToday && { color: BOARD.text }]}>{tr.weekdaysShort[i]}</Text>
            <View style={[boardStyles.weekDot, d.done && boardStyles.weekDotOn, d.isToday && boardStyles.weekDotToday]} />
          </View>
        ))}
      </View>
      <MenuLine color={tint.amber} label={tr.home.board.longest} value={`${longest} ${tr.home.board.days(longest)}`} />
    </View>
  );

  const tastePage = (
    <View key="taste" style={boardStyles.board}>
      <Text style={boardStyles.boardKicker}>{upper(tr.home.board.taste)}</Text>
      {notesMap.length ? (
        <View style={{ marginTop: 10, gap: 12 }}>
          {notesMap.map((n, i) => (
            <View key={n.note}>
              <View style={boardStyles.noteHead}>
                <Text style={boardStyles.menuLabel}>{tr.notes[n.note]}</Text>
                <Text style={boardStyles.menuValue}>{pctText(n.pct)}</Text>
              </View>
              <View style={boardStyles.boardTrack}>
                <View style={[boardStyles.boardFill, { width: `${n.pct}%`, backgroundColor: NOTE_COLORS[i] }]} />
              </View>
            </View>
          ))}
        </View>
      ) : (
        <Text style={[boardStyles.boardSub, { marginTop: 10, lineHeight: 20 }]}>{tr.home.board.tasteEmpty}</Text>
      )}
    </View>
  );

  const favPage = (
    <View key="fav" style={boardStyles.board}>
      <Text style={boardStyles.boardKicker}>{upper(tr.home.board.favorites)}</Text>
      {fav.part && list.length >= 3 ? <Text style={boardStyles.boardTitle}>{tr.home.board.hourType(fav.part)}</Text> : null}
      <View style={boardStyles.boardRule} />
      <MenuLine color={tint.cherry} label={tr.home.board.place} value={fav.place ?? '—'} />
      {fav.loved ? <MenuLine color={STAR_COLOR} label={tr.home.board.loved} value={`${fav.loved.name} ${tr.rating.avg(fav.loved.avg)}`} /> : null}
      <MenuLine color={tint.amber} label={tr.home.board.method} value={fav.method ? tr.methods[fav.method] : '—'} />
      <MenuLine color={sageOnDark()} label={tr.home.board.bean} value={fav.origin ?? '—'} />
      <MenuLine color={BOARD.muted} label={tr.home.board.hour} value={fav.hour !== null ? timeLabel(fav.hour, 0) : '—'} />
    </View>
  );

  const pages = [todayPage, ...(showCaffeine ? [caffeinePage] : []), streakPage, tastePage, favPage];
  return pages;
}

export const boardStyles = themed(() => StyleSheet.create({
  board: {
    backgroundColor: BOARD.bg,
    borderRadius: 24, borderWidth: isDark ? 1 : 0, borderColor: '#4A3324',
    padding: 18,
    flex: 1, // kaydırmalı sayfalar aynı yükseklikte
    minHeight: 300,
    shadowColor: '#2B1A12',
    shadowOpacity: isDark ? 0.18 : 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: isDark ? 0 : 3, // Android gölgesi
  },
  boardTop: { flexDirection: 'row', alignItems: 'center' },
  boardKicker: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, color: BOARD.muted },
  boardScore: { fontSize: 56, fontFamily: fonts.heavy, color: BOARD.text, marginTop: 2 },
  boardSub: { fontSize: 14, color: BOARD.muted, marginTop: 2 },
  boardRule: { height: 1, backgroundColor: BOARD.rule, marginTop: 16, marginBottom: 6 },
  boardUnit: { fontSize: 20, fontFamily: fonts.semibold, color: BOARD.muted },
  boardTitle: { fontSize: 24, fontFamily: fonts.display, color: BOARD.text, marginTop: 6 },
  boardTrack: { height: 8, borderRadius: 4, backgroundColor: BOARD.track, overflow: 'hidden', marginTop: 8 },
  boardFill: { height: 8, borderRadius: 4 },
  timeline: { height: 16, marginTop: 18, justifyContent: 'center' },
  timelineLine: { height: 2, backgroundColor: BOARD.faint, borderRadius: 1 },
  timelineDot: { position: 'absolute', width: 12, height: 12, borderRadius: 6, marginLeft: -6, backgroundColor: '#D98B2B', borderWidth: 2, borderColor: BOARD.bg },
  timelineLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4, marginBottom: 6 },
  timelineLabel: { fontSize: 11, fontWeight: '600', color: BOARD.muted },
  weekDots: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  weekDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: BOARD.faint },
  weekDotOn: { backgroundColor: '#D98B2B', borderColor: '#D98B2B' },
  weekDotToday: { borderColor: BOARD.text, borderWidth: 2 },
  noteHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  menuLine: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7 },
  menuDot: { width: 8, height: 8, borderRadius: 4, marginRight: 10 },
  // Büyük yazıda etiket alt satıra geçer, puan hiç kısalmaz ("+…" olmasın)
  menuLabel: { fontSize: 15, fontWeight: '600', color: BOARD.text, flexShrink: 1 },
  // Tüm kenarlı ince kutu: iOS tek kenarda noktalı çizgiyi desteklemiyor
  menuLeader: { flex: 1, minWidth: 12, height: 1, marginHorizontal: 8, marginTop: 6, borderWidth: 1, borderRadius: 1, borderStyle: 'dotted', borderColor: BOARD.muted, opacity: 0.5 },
  menuValue: { fontSize: 17, fontFamily: fonts.display, color: BOARD.text, maxWidth: '55%', flexShrink: 0 },
}));
