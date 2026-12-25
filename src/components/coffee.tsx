import { useEffect, useState } from 'react';
import { Animated, Easing, View, type ColorValue } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import type { Method } from '../lib/types';
import { colors, isDark, tint } from '../theme';
import { reduceMotionNow } from './motion';
import { bodyPath, levelY, slice, VESSELS, vesselOf } from './vessels';

// Fincan gövdesi (viewBox 100): ağız y=32, düz duvarlar y=74'e kadar, yuvarlak dip y=82.
const BODY = 'M22 32 H78 L73 74 Q72 82 64 82 H36 Q28 82 27 74 Z';
const MOUTH = 34; // kahvenin en fazla çıktığı yer
const WALL_END = 74;
const xl = (y: number) => 22 + (5 * (y - 32)) / 42;
const xr = (y: number) => 78 - (5 * (y - 32)) / 42;
const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Kahvenin şekli: gövdenin y=t çizgisinin altında kalan kısmı (kırpma yok; her platformda aynı çizilir).
 * Seviye düz duvar bölgesinde tutulur, böylece şekil hep fincanın içinde kalır.
 */
function liquidPath(t: number) {
  return `M${r1(xl(t))} ${r1(t)} H${r1(xr(t))} L73 74 Q72 82 64 82 H36 Q28 82 27 74 Z`;
}
function cremaPath(t: number) {
  const b = Math.min(WALL_END, t + 3.5);
  return `M${r1(xl(t))} ${r1(t)} H${r1(xr(t))} L${r1(xr(b))} ${r1(b)} H${r1(xl(b))} Z`;
}

type Inks = { ink: string; cup: string; saucer: string; coffee: string; filter: string; steam: number; ice: string; lokum: string };

function inks(onDark: boolean): Inks {
  const dark = onDark || isDark;
  return {
    // Koyu zeminde (menü tahtası) krem çizgi; açık zeminde metin rengi.
    ink: onDark ? '#F6EBDD' : colors.text,
    cup: onDark ? '#3A281D' : colors.card,
    saucer: onDark ? '#4A3426' : colors.surface,
    // Koyu kartta koyu kahve görünmez: koyu temada kahve hep açık tonda
    coffee: dark ? '#7A4A2A' : '#2B1A12',
    filter: dark ? '#8A4A24' : '#4A2412',
    steam: dark ? 0.55 : 0.5,
    ice: dark ? '#CDBBA6' : '#F1EEE9',
    lokum: dark ? '#C98A7A' : '#E9B7A8',
  };
}
const FOAM = '#B0713F'; // köpük ve sütlü kahve
const MILK = '#EBD5B8';

function Steam({ y, xs, opacity }: { y: number; xs: number[]; opacity: number }) {
  return (
    <G stroke={colors.accent} strokeOpacity={opacity} strokeWidth={2.6} strokeLinecap="round" fill="none">
      {xs.map((x) => (
        <Path key={x} d={`M${x} ${y} C${x - 3} ${y - 5} ${x + 3} ${y - 8} ${x} ${y - 13}`} />
      ))}
    </G>
  );
}

/** Kabın altı: fincan ve bardak tabakta, sürahi ve buzlu bardak düz altlıkta durur. */
function Base({ cx, w, flat, c }: { cx: number; w: number; flat?: boolean; c: Inks }) {
  const a = cx - w;
  const b = cx + w;
  const d = flat
    ? `M${a + 2.5} 83.5 H${b - 2.5} Q${b} 83.5 ${b} 86 V87 Q${b} 89.5 ${b - 2.5} 89.5 H${a + 2.5} Q${a} 89.5 ${a} 87 V86 Q${a} 83.5 ${a + 2.5} 83.5 Z`
    : `M${a} 85 Q${a} 83 ${a + 2.5} 83 H${b - 2.5} Q${b} 83 ${b} 85 Q${b - 2} 91 ${b - 10} 91 H${a + 10} Q${a + 2} 91 ${a} 85 Z`;
  return <Path d={d} fill={c.saucer} stroke={c.ink} strokeWidth={2.6} strokeLinejoin="round" />;
}

const HANDLE: Partial<Record<Method, string>> = {
  espresso: 'M68 53 C81 50 82 70 66.5 69',
  turkish: 'M66 53 C76 50 76 65 62.5 65',
  filter: 'M74 55 C89 53 89 76 74 75',
};

/** Yöntemin kabı. level: kahvenin yüksekliği (0-1); full: kapta kahve var mı (buhar, buz, lokum). */
function MethodVessel({ method, level, full, c }: { method: Method; level: number; full: boolean; c: Inks }) {
  const v = VESSELS[method];
  const t = levelY(v, level);
  const wet = level > 0.001;
  const body = bodyPath(method);
  const handle = HANDLE[method];
  // Buz kahvede yüzer; az kahvede dibe oturur, kabın dışına taşmaz
  const ice = Math.min(t, 62);
  const foamEnd = Math.min(t + 8.5, v.bottom - 1);
  return (
    <>
      {full && method === 'espresso' ? <Steam y={39} xs={[41, 54]} opacity={c.steam} /> : null}
      {full && method === 'turkish' ? <Steam y={40} xs={[47]} opacity={c.steam} /> : null}
      {full && method === 'milk' ? <Steam y={16} xs={[43, 57]} opacity={c.steam} /> : null}
      {method === 'filter' || method === 'coldbrew' ? <Base cx={v.cx} w={method === 'filter' ? 34 : 27} flat c={c} /> : <Base cx={method === 'turkish' ? 49 : v.cx} w={method === 'espresso' ? 36 : method === 'turkish' ? 33 : 30} c={c} />}
      {handle ? <Path d={handle} stroke={c.ink} strokeWidth={3} fill="none" strokeLinecap="round" /> : null}
      {method === 'coldbrew' ? (
        <>
          <Path d="M55 76 L66 11" stroke={c.ink} strokeWidth={7} strokeLinecap="round" />
          <Path d="M55 76 L66 11" stroke={colors.accent} strokeWidth={2.6} strokeLinecap="round" />
        </>
      ) : null}
      <Path d={body} fill={c.cup} fillOpacity={method === 'coldbrew' ? 0.82 : 1} />
      {wet ? (
        <>
          <Path d={slice(v, t, v.bottom)} fill={method === 'milk' ? MILK : method === 'filter' ? c.filter : c.coffee} />
          {method === 'milk' ? <Path d={slice(v, t + (v.bottom - t) * 0.24, t + (v.bottom - t) * 0.62)} fill={FOAM} /> : null}
          {method === 'coldbrew' ? (
            <G fill={c.ice} stroke={c.ink} strokeWidth={2} strokeLinejoin="round">
              <Rect x={35} y={ice - 3} width={12} height={12} rx={2.5} transform={`rotate(-10 41 ${ice + 3})`} />
              <Rect x={49} y={ice + 4} width={12} height={12} rx={2.5} transform={`rotate(12 55 ${ice + 10})`} />
            </G>
          ) : null}
          {/* Türk kahvesinin köpüğü: puan çizgisinin hemen altında kalın, kabarcıklı katman */}
          {method === 'turkish' ? (
            <>
              <Path d={slice(v, t, foamEnd)} fill={FOAM} />
              {foamEnd - t > 8.4 ? (
                <G fill={MILK}>
                  <Circle cx={v.cx - 8} cy={t + 5.8} r={1.4} />
                  <Circle cx={v.cx - 1} cy={t + 6.3} r={1.1} />
                  <Circle cx={v.cx + 7} cy={t + 5.9} r={1.5} />
                </G>
              ) : null}
            </>
          ) : null}
          {/* Kehribar çizgi = puan, her kapta */}
          <Path d={slice(v, t, t + v.band)} fill={colors.accent} />
        </>
      ) : null}
      <Path d={body} stroke={c.ink} strokeWidth={3} fill="none" strokeLinejoin="round" />
      {method === 'turkish' ? (
        <>
          <Path d="M41 79.5 V83 M53 79.5 V83" stroke={c.ink} strokeWidth={3} />
          {full ? <Rect x={69} y={74} width={9} height={9} rx={2} fill={c.lokum} stroke={c.ink} strokeWidth={2.2} /> : null}
        </>
      ) : null}
      {method === 'filter' ? (
        <>
          <Path d="M20 13 H76 L57 38 H39 Z" fill={c.cup} stroke={c.ink} strokeWidth={3} strokeLinejoin="round" />
          {full ? (
            <Path d="M30.6 25 H65.4 L56.4 36.5 H39.6 Z" fill={c.filter} />
          ) : (
            <Path d="M39 16 L44.5 36 M57 16 L51.5 36" stroke={c.ink} strokeWidth={1.8} strokeOpacity={0.45} />
          )}
          <Path d="M30 41 H66" stroke={c.ink} strokeWidth={5} strokeLinecap="round" />
        </>
      ) : null}
    </>
  );
}

/** Ortak kupa: yöntem bilinmiyorken ve boş günde. */
function Mug({ level, t, full, c }: { level: number; t: number; full: boolean; c: Inks }) {
  return (
    <>
      {/* Buhar: fincanda kahve varsa */}
      {full ? (
        <G stroke={colors.accent} strokeOpacity={c.steam} strokeWidth={2.6} strokeLinecap="round" fill="none">
          <Path d="M43 24 C40 19 46 16 43 11" />
          <Path d="M57 24 C54 19 60 16 57 11" />
        </G>
      ) : null}
      {/* Tabak: fincan üstüne oturur (gölge değil, çizgili gerçek tabak) */}
      <Path d="M8 85 Q8 83 10.5 83 H89.5 Q92 83 92 85 Q90 91 80 91 H20 Q10 91 8 85 Z" fill={c.saucer} stroke={c.ink} strokeWidth={2.6} strokeLinejoin="round" />
      <Path d={BODY} fill={c.cup} />
      {level > 0.001 ? (
        <>
          <Path d={liquidPath(t)} fill={c.coffee} />
          <Path d={cremaPath(t)} fill={colors.accent} />
        </>
      ) : null}
      <Path d="M76.6 41 C91 39 93.5 63 74.2 62.5" stroke={c.ink} strokeWidth={3} fill="none" strokeLinecap="round" />
      <Path d={BODY} stroke={c.ink} strokeWidth={3} fill="none" strokeLinejoin="round" />
    </>
  );
}

/** Boş kap (boş geçmiş rafı); verilen kutuyu doldurur. */
export function EmptyVessel({ method }: { method: Method }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 100 100">
      <MethodVessel method={method} level={0} full={false} c={inks(false)} />
    </Svg>
  );
}

/**
 * Cupped'ın kendi göstergesi: skor arttıkça kap kahveyle dolar (halka yerine).
 * method verilirse kahvenin içildiği kap çizilir; yoksa ya da tanınmıyorsa ortak kupa.
 * label: ekran okuyucunun okuyacağı kahve adı; verilmezse çizim okunmaz.
 */
export function CupGauge({ fraction, method, label, size = 96, animate = false, onDark = false }: { fraction: number; method?: Method | null; label?: string; size?: number; animate?: boolean; onDark?: boolean }) {
  const c = inks(onDark);
  const own = vesselOf(method);
  const f = Math.max(0, Math.min(1, fraction));
  const animated = animate && !reduceMotionNow();
  const [anim, setLevel] = useState(0);
  useEffect(() => {
    if (!animated) return;
    const v = new Animated.Value(0);
    const id = v.addListener(({ value }) => setLevel(value));
    const anim = Animated.timing(v, { toValue: f, duration: 1100, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    anim.start();
    return () => {
      anim.stop();
      v.removeListener(id);
    };
  }, [f, animated]);
  const level = animated ? anim : f;
  // 0 → dipte ince bir katman (y=72), 1 → ağız (y=34)
  const t = WALL_END - 2 - level * (WALL_END - 2 - MOUTH);

  return (
    <View
      style={{ width: size, height: size }}
      {...(label
        ? { accessible: true, accessibilityRole: 'image' as const, accessibilityLabel: label }
        : { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const })}
    >
      <Svg width={size} height={size} viewBox="0 0 100 100">
        {own ? <MethodVessel method={own} level={level} full={f > 0} c={c} /> : <Mug level={level} t={t} full={f > 0} c={c} />}
      </Svg>
    </View>
  );
}

/** Kahve çekirdeği simgesi (seri göstergesi; alev yerine). */
export function Bean({ size = 18, color = tint.espresso, line = colors.onColor }: { size?: number; color?: ColorValue; line?: ColorValue }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <G transform="rotate(35 12 12)">
        <Ellipse cx={12} cy={12} rx={7} ry={10} fill={color} />
        <Path d="M12.6 4.6 C9.6 8.4 14.6 11.6 11.8 15.4 C10.9 16.8 11 18.2 11.6 19.4" stroke={line} strokeWidth={1.7} fill="none" strokeLinecap="round" />
      </G>
    </Svg>
  );
}
