import type { Ref } from 'react';
import { Text, View, type TextProps } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { BRAND } from '../config/brand';
import { tr } from '../i18n/tr';
import { ringLayout, type Arc } from '../lib/colorRings';
import { fonts } from '../theme';
import type { CardHandle } from './ShareCard';
import { LogoMark } from './LogoMark';

// Paylaşılan görsel: uygulamanın açık/koyu temasından bağımsız. Kırık beyaz zemin, sade kahveden sütlüye her rengi gösterir.
const PAPER = '#F7F2EA';
const INK = '#1E1510';
const SOFT = '#6E6155';
const FAINT = '#E9E0D3';

const n = (v: number) => v.toFixed(2);
function arcPath(a: Arc, c: number, R: number) {
  const r = a.r * R;
  const p = (t: number) => `${n(c + r * Math.cos(t))} ${n(c + r * Math.sin(t))}`;
  return `M ${p(a.from)} A ${n(r)} ${n(r)} 0 ${a.to - a.from > Math.PI ? 1 : 0} 1 ${p(a.to)}`;
}

/** Renk posteri (9:16): her fincan, fotoğrafındaki kahvenin renginde bir yay; ilk fincan ortada (bkz. lib/colorRings). */
export function ColorPoster({ year, colors, width, code, ref }: { year: number; colors: string[]; width: number; code?: string | null; ref?: Ref<CardHandle> }) {
  const u = width / 100;
  const box = u * 88;
  const c = box / 2;
  const { dot, arcs, empty } = ringLayout(colors);
  return (
    <View style={{ borderRadius: u * 5, overflow: 'hidden' }}>
      <View
        ref={ref}
        collapsable={false}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${tr.wall.colorTitle(year)}. ${tr.wall.colorCount(colors.length)}`}
        style={{ width, height: (width * 16) / 9, backgroundColor: PAPER, paddingHorizontal: u * 6, paddingTop: u * 15, paddingBottom: u * 12, justifyContent: 'space-between' }}
      >
        <View>
          <T style={{ color: INK, fontSize: u * 10.5, lineHeight: u * 12.4, fontFamily: fonts.heavy }}>{tr.wall.colorTitle(year)}</T>
          {colors.length ? <T style={{ color: SOFT, fontSize: u * 3.9, marginTop: u * 1.6, fontWeight: '600' }}>{tr.wall.colorCount(colors.length)}</T> : null}
        </View>
        <Svg width={box} height={box}>
          {empty.map((e) => (
            <Circle key={e.r} cx={c} cy={c} r={e.r * c} strokeWidth={e.width * c} stroke={FAINT} fill="none" />
          ))}
          <Circle cx={c} cy={c} r={(dot?.r ?? 0.14) * c} fill={dot?.color ?? FAINT} />
          {arcs.map((a, i) =>
            a.to - a.from > 6.28 ? (
              <Circle key={i} cx={c} cy={c} r={a.r * c} strokeWidth={a.width * c} stroke={a.color} fill="none" />
            ) : (
              <Path key={i} d={arcPath(a, c, c)} strokeWidth={a.width * c} stroke={a.color} fill="none" />
            ),
          )}
        </Svg>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: u * 1.8 }}>
            <LogoMark size={u * 6} color={INK} />
            <T style={{ color: INK, fontSize: u * 5.6, fontFamily: fonts.heavy }}>{BRAND.name}</T>
          </View>
          {code ? <T style={{ color: SOFT, fontSize: u * 3.2, fontWeight: '600' }}>{tr.match.cardCode(code)}</T> : null}
        </View>
      </View>
    </View>
  );
}

/** Kaydedilen görselde yazı boyutu telefonun yazı ayarından etkilenmesin. */
function T(props: TextProps) {
  return <Text allowFontScaling={false} {...props} />;
}
