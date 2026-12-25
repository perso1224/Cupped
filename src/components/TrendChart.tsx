import { tr } from '../i18n/tr';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import type { TrendPoint } from '../lib/progress';
import { colors, type, themed } from '../theme';
import { ink } from './dataInk';
import { haptic } from './motion';
import { LANG, LOCALE } from '../i18n/lang';

const H = 170;
const PAD_R = 12; // sondaki seçili noktanın halkası kesilmesin
const PAD_T = 46; // seçili noktanın balonu için üst boşluk (balon en üstteki skor etiketini örtmesin)
const PAD_B = 22; // alttaki tarih etiketleri
const BUBBLE_H = 38;
const AXIS_SCALE = 1.5; // eksen yazıları en fazla bu kadar büyür (grafik yüksekliği sabit)

const fmt = (t: number, withYear: boolean, tight = false) =>
  new Date(t).toLocaleDateString(LOCALE, withYear && tight ? { month: 'short', year: 'numeric' } : withYear ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' });

/** Haftalık noktanın balonu: "23–29 Kas" (ay değişiyorsa "30 Kas – 6 Ara"). */
function weekLabel(t: number): string {
  const a = new Date(t);
  const b = new Date(a.getFullYear(), a.getMonth(), a.getDate() + 6);
  const mon = (d: Date) => d.toLocaleDateString(LOCALE, { month: 'short' });
  if (LANG === 'en') return a.getMonth() === b.getMonth() ? `${mon(a)} ${a.getDate()}–${b.getDate()}` : `${mon(a)} ${a.getDate()} – ${mon(b)} ${b.getDate()}`;
  return a.getMonth() === b.getMonth() ? `${a.getDate()}–${b.getDate()} ${mon(b)}` : `${a.getDate()} ${mon(a)} – ${b.getDate()} ${mon(b)}`;
}

/**
 * Noktalardan geçen yumuşak eğri (monoton kübik): kırık çizgi gibi köşeli değil, noktalar arasında
 * taşma/aşırı salınım da yapmaz (eğri iki komşu noktanın arasında kalır).
 */
export function smoothPath(pts: { x: number; y: number }[]): string {
  const n = pts.length;
  if (!n) return '';
  const f = (v: number) => v.toFixed(1);
  if (n < 3) return pts.map((p, i) => `${i ? 'L' : 'M'}${f(p.x)},${f(p.y)}`).join(' ');
  const d: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1].y - pts[i].y) / (pts[i + 1].x - pts[i].x || 1));
  m.push(d[0]);
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
  m.push(d[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const h = a * a + b * b;
    if (h > 9) {
      const t = 3 / Math.sqrt(h);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  let out = `M${f(pts[0].x)},${f(pts[0].y)}`;
  for (let i = 0; i < n - 1; i++) {
    const dx = (pts[i + 1].x - pts[i].x) / 3;
    out += ` C${f(pts[i].x + dx)},${f(pts[i].y + m[i] * dx)} ${f(pts[i + 1].x - dx)},${f(pts[i + 1].y - m[i + 1] * dx)} ${f(pts[i + 1].x)},${f(pts[i + 1].y)}`;
  }
  return out;
}

/**
 * Skor gidişatı çizgisi: her hafta (ya da gün) gerçek bir nokta, kesikli çizgi = aralığın ortalaması, dokunulan noktada balon.
 * Eksen sıfırdan başlamadığı için çizginin altı doldurulmaz (dolgu, farkı olduğundan büyük gösterirdi).
 */
export function TrendChart({ points, avg = null, weekly = false }: { points: TrendPoint[]; avg?: number | null; weekly?: boolean }) {
  const { fontScale } = useWindowDimensions();
  const scale = Math.min(AXIS_SCALE, Math.max(1, fontScale));
  const PAD_L = Math.round(28 * scale); // soldaki skor etiketleri
  const [w, setW] = useState(0);
  const [sel, setSel] = useState<number | null>(null);
  const selected = sel !== null && sel < points.length ? sel : points.length - 1;

  const vals = points.map((p) => p.avg);
  const minV = vals.reduce((m, v) => (v < m ? v : m), Infinity);
  const maxV = vals.reduce((m, v) => (v > m ? v : m), -Infinity);
  // Yuvarlak eksen değerleri (ör. 40 / 60 / 80): alt ve üst sınır 20'nin katı
  const lo = Math.max(0, Math.floor((minV - 5) / 20) * 20);
  const hi = Math.min(100, Math.max(lo + 20, Math.ceil((maxV + 5) / 20) * 20));
  const span = Math.max(20, hi - lo);
  const t0 = points[0].t;
  const t1 = points[points.length - 1].t;
  const plotW = Math.max(1, w - PAD_L - PAD_R);
  const plotH = H - PAD_T - PAD_B;
  const x = (t: number) => PAD_L + (t1 === t0 ? plotW / 2 : ((t - t0) / (t1 - t0)) * plotW);
  const y = (v: number) => PAD_T + (1 - (v - lo) / span) * plotH;

  // Uzun aralar (hiç fincan olmayan dönemler) düz bir çizgiyle birleştirilmez: çizgi orada kopar
  const steps = points.slice(1).map((p, i) => p.t - points[i].t).sort((a, b) => a - b);
  const typical = steps.length ? steps[Math.floor(steps.length / 2)] : 0;
  const segments: TrendPoint[][] = [];
  points.forEach((p, i) => {
    if (i === 0 || (typical > 0 && p.t - points[i - 1].t > typical * 3)) segments.push([p]);
    else segments[segments.length - 1].push(p);
  });
  const segLine = (seg: TrendPoint[]) => smoothPath(seg.map((p) => ({ x: x(p.t), y: y(p.avg) })));
  const line = segments.map(segLine).join(' ');
  // Noktalar sıklaştıkça küçülür; iç içe geçecek kadar sıksa (yıllarca kayıt) yalnızca çizgi kalır
  const gap = points.length > 1 ? plotW / Math.max(points.length - 1, typical > 0 ? (t1 - t0) / typical : 1) : plotW;
  const dotR = gap < 4 ? 0 : Math.max(1.75, Math.min(4, gap * 0.3));
  const grid = [lo, lo + span / 2, lo + span].map((v) => Math.round(v));
  const sp = points[selected];
  const withYear = new Date(t0).getFullYear() !== new Date(t1).getFullYear();

  // Tarih etiketleri dar ekranda ya da büyük yazıda üst üste binmesin (harf başına ~6,2 birim)
  const textW = (s: string) => s.length * 6.2 * scale;
  const tight = textW(fmt(t0, withYear)) + textW(fmt(t1, withYear)) + 12 > plotW;
  const startLabel = fmt(t0, withYear, tight);
  const endLabel = fmt(t1, withYear, tight);
  const midLabel = fmt((t0 + t1) / 2, false);
  const showMid = t1 - t0 > 86400000 * 6 && Math.max(textW(startLabel), textW(endLabel)) * 2 + textW(midLabel) + 24 < plotW;

  function pick(px: number) {
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(x(points[i].t) - px) < Math.abs(x(points[best].t) - px)) best = i;
    if (best !== selected) haptic.select();
    setSel(best);
  }

  const bubbleW = weekly ? 112 : 92;
  const bx = sp ? Math.max(0, Math.min(w - bubbleW, x(sp.t) - bubbleW / 2)) : 0;

  return (
    <Pressable
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      onPress={(e) => pick(e.nativeEvent.locationX)}
      accessibilityRole="image"
      accessibilityLabel={tr.a11y.trend(points[0].avg, points[points.length - 1].avg, points.length, weekly)}
      style={{ height: H }}
    >
      {w > 0 ? (
        <>
          <Svg width={w} height={H}>
            {grid.map((v) => (
              <Line key={v} x1={PAD_L} x2={w - PAD_R} y1={y(v)} y2={y(v)} stroke={colors.line} strokeWidth={1} />
            ))}
            {avg !== null && avg >= lo && avg <= lo + span ? (
              <Line x1={PAD_L} x2={w - PAD_R} y1={y(avg)} y2={y(avg)} stroke={ink.average} strokeDasharray="5 4" strokeWidth={1.25} />
            ) : null}
            <Path d={line} stroke={ink.line} strokeWidth={dotR >= 3 ? 2.5 : 2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            {/* Gerçek noktalar. Tek noktalık parçalar (öncesi ve sonrası uzun ara) her zaman görünür, çizgisiz kalmasın */}
            {segments.flatMap((seg) =>
              dotR || seg.length === 1
                ? seg.map((p) => <Circle key={p.t} cx={x(p.t)} cy={y(p.avg)} r={dotR || 3} fill={ink.line} stroke={colors.card} strokeWidth={dotR >= 3 ? 1.5 : 0} />)
                : [],
            )}
            {sp ? (
              <>
                {/* Balondan noktaya ince kılavuz: balon noktaya bağlı görünsün */}
                <Line x1={x(sp.t)} x2={x(sp.t)} y1={BUBBLE_H} y2={y(sp.avg) - 9} stroke={ink.average} strokeWidth={1} />
                <Circle cx={x(sp.t)} cy={y(sp.avg)} r={8} fill={colors.card} stroke={colors.accent} strokeWidth={2.5} />
                <Circle cx={x(sp.t)} cy={y(sp.avg)} r={4} fill={ink.line} />
              </>
            ) : null}
          </Svg>
          {grid.map((v) => (
            <Text key={v} maxFontSizeMultiplier={AXIS_SCALE} style={[styles.axis, { position: 'absolute', left: 0, top: y(v) - 7 * scale }]}>
              {v}
            </Text>
          ))}
          <Text maxFontSizeMultiplier={AXIS_SCALE} style={[styles.axis, { position: 'absolute', left: PAD_L, bottom: 0 }]}>{startLabel}</Text>
          {/* Ortada bir tarih daha: zaman ekseni iki uçtan ibaret olmasın */}
          {showMid ? (
            <Text maxFontSizeMultiplier={AXIS_SCALE} style={[styles.axis, { position: 'absolute', left: PAD_L + plotW / 2 - 50, width: 100, textAlign: 'center', bottom: 0 }]}>{midLabel}</Text>
          ) : null}
          <Text maxFontSizeMultiplier={AXIS_SCALE} style={[styles.axis, { position: 'absolute', right: PAD_R - 4, bottom: 0 }]}>{endLabel}</Text>
          {sp ? (
            <View style={[styles.bubble, { left: bx, width: bubbleW }]} pointerEvents="none">
              <Text maxFontSizeMultiplier={1.1} style={styles.bubbleValue}>{tr.progress.trendAvg(sp.avg)}</Text>
              <Text maxFontSizeMultiplier={1.1} style={styles.bubbleDate}>{weekly ? weekLabel(sp.t) : fmt(sp.t, withYear)}</Text>
            </View>
          ) : null}
        </>
      ) : null}
    </Pressable>
  );
}

const styles = themed(() => StyleSheet.create({
  axis: { ...type.caption, fontSize: 11 },
  bubble: { position: 'absolute', top: 0, height: BUBBLE_H, justifyContent: 'center', backgroundColor: colors.black, borderRadius: 10, alignItems: 'center' },
  bubbleValue: { color: colors.white, fontSize: 13, fontWeight: '700' },
  bubbleDate: { color: colors.mutedOnDark, fontSize: 11 },
}));
