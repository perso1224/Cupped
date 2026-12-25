import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { tr } from '../i18n/tr';
import type { StripDay } from '../lib/progress';
import { colors, fonts, type, themed } from '../theme';
import { ink } from './dataInk';
import { reduceMotionNow } from './motion';

const H = 120; // 100 puanın yüksekliği
const TOP = 28; // bugünün puanı için üst boşluk
const VALUE_SCALE = 1.3; // bugünün puanı en fazla bu kadar büyür

/**
 * Haftalık çubuk grafik: her günün ortalama skoru, kesikli çizgi = haftalık ortalama (ikisi aynı ölçü).
 * Bugün kehribar ve puanı üstünde. Ortalama çizgisi çubukların üstünde zemin rengiyle sürer ki kaybolmasın.
 * avg verilirse (haftanın tüm fincanlarının ortalaması) çizgi, kartın üstündeki "Ortalama" ile aynı değeri gösterir.
 */
export function WeekChart({ days, avg: avgProp }: { days: StripDay[]; avg?: number | null }) {
  const { fontScale } = useWindowDimensions();
  const scores = days.map((d) => d.avg).filter((x): x is number => x !== null);
  const avg = avgProp !== undefined ? avgProp : scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
  const scoresKey = scores.join(',');
  const [grow] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduceMotionNow()) {
      grow.setValue(1);
      return;
    }
    grow.setValue(0);
    Animated.timing(grow, { toValue: 1, duration: 600, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [grow, scoresKey]); // yalnızca değerler değişince yeniden büyüsün (her çizimde değil)

  const px = (v: number) => (v / 100) * H;
  const barH = (v: number) => Math.max(6, px(v));
  const valueH = Math.ceil(18 * Math.min(VALUE_SCALE, Math.max(1, fontScale)));
  // Bugünün puanı çubuğun hemen üstünde; ortalama çizgisi yazının içinden geçecekse çizginin üstüne çıkar
  const valueBottom = (v: number) => {
    const at = barH(v) + 2;
    return avg !== null && px(avg) > at - 3 && px(avg) < at + valueH ? px(avg) + 3 : at;
  };
  const avgY = avg === null ? 0 : TOP + H - px(avg);

  // Ekran okuyucu: grafik tek cümleyle özetlenir
  const cupDays = days.filter((d) => d.avg !== null).length;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={tr.a11y.weekChart(cupDays, avg === null ? null : Math.round(avg))}>
      <View style={{ height: TOP + H }}>
        <Svg width="100%" height={TOP + H} style={StyleSheet.absoluteFill} pointerEvents="none">
          {/* Taban çizgisi */}
          <Line x1="0" x2="100%" y1={TOP + H - 0.5} y2={TOP + H - 0.5} stroke={colors.line} strokeWidth={1} />
          {avg !== null ? (
            <Line x1="0" x2="100%" y1={avgY} y2={avgY} stroke={ink.average} strokeDasharray="5 4" strokeWidth={1.5} />
          ) : null}
        </Svg>
        <View style={styles.bars}>
          {days.map((d) => (
            <View key={d.key} style={styles.col}>
              {d.avg !== null ? (
                <Animated.View
                  style={[
                    styles.bar,
                    {
                      height: grow.interpolate({ inputRange: [0, 1], outputRange: [4, barH(d.avg)] }),
                      backgroundColor: d.isToday ? ink.today : ink.bar,
                    },
                  ]}
                />
              ) : (
                // Kahvesiz gün: taban çizgisinde küçük bir çentik
                <View style={[styles.empty, d.isFuture && { opacity: 0.5 }]} />
              )}
            </View>
          ))}
        </View>
        <View style={[styles.bars, StyleSheet.absoluteFill]} pointerEvents="none">
          {days.map((d) => (
            <View key={d.key} style={styles.col}>
              {/* Ortalama çizgisi çubuğun üstünde zemin rengiyle sürer: orada gri çizgi seçilmiyor */}
              {avg !== null && d.avg !== null && barH(d.avg) > px(avg) + 1 ? (
                <Animated.View style={[styles.cross, { bottom: px(avg) - 0.75, opacity: grow }]}>
                  <View style={styles.crossDash} />
                  <View style={styles.crossDash} />
                </Animated.View>
              ) : null}
              {d.isToday && d.avg !== null ? (
                <Animated.Text maxFontSizeMultiplier={VALUE_SCALE} numberOfLines={1} style={[styles.value, { bottom: valueBottom(d.avg), height: valueH, lineHeight: 18, opacity: grow }]}>
                  {Math.round(d.avg)}
                </Animated.Text>
              ) : null}
            </View>
          ))}
        </View>
      </View>
      <View style={styles.labels}>
        {days.map((d, i) => (
          <Text key={d.key} maxFontSizeMultiplier={1.4} numberOfLines={1} style={[styles.label, d.isToday && { color: colors.text, fontWeight: '700' }]}>
            {tr.weekdaysShort[i]}
          </Text>
        ))}
      </View>
      {avg !== null ? (
        <View style={styles.legend}>
          <DashMark />
          <Text style={styles.legendText}>{tr.progress.trendAvg(Math.round(avg))}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Ortalama çizgisinin küçük örneği: yazının yanında çizginin ne olduğunu gösterir. */
export function DashMark() {
  return (
    <Svg width={18} height={4}>
      <Line x1={0} x2={18} y1={2} y2={2} stroke={ink.average} strokeWidth={1.75} strokeDasharray="5 4" />
    </Svg>
  );
}

const styles = themed(() => StyleSheet.create({
  // Sütunlar bitişik (aralıksız): dar telefonda büyük yazıyla gün adları da sığar, çubuklarla aynı hizada kalır
  bars: { flexDirection: 'row', alignItems: 'flex-end', height: TOP + H },
  col: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: TOP + H },
  bar: { width: 18, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  empty: { width: 6, height: 3, borderRadius: 1.5, backgroundColor: colors.tertiary, opacity: 0.6 },
  cross: { position: 'absolute', width: 18, height: 1.5, flexDirection: 'row', justifyContent: 'space-evenly' },
  crossDash: { width: 5, height: 1.5, backgroundColor: colors.bg },
  value: { position: 'absolute', width: 48, textAlign: 'center', fontSize: 15, fontFamily: fonts.display, color: colors.text },
  labels: { flexDirection: 'row', marginTop: 8 },
  label: { ...type.caption, flex: 1, textAlign: 'center' },
  legend: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 10 },
  legendText: { ...type.caption },
}));
