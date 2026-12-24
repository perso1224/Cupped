// Damak Özeti slaytları: her slayt türünün çizimi ve renk teması. Ölçüler slayt genişliğine (u = %1) bağlı;
// aynı çizim hem ekranda hem paylaşılan 9:16 görselde kullanılır.
import { Animated, Image, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Icon } from './Icon';
import { placeLabel } from './ShareCard';
import { BRAND } from '../config/brand';
import { descPad } from '../lib/descPad';
import { LOCALE } from '../i18n/lang';
import { tr, upper, type PeriodWord } from '../i18n/tr';
import { getPalateType } from '../lib/palate';
import { photoUrl } from '../lib/storage';
import type { WrappedSlide } from '../lib/wrapped';
import { fonts } from '../theme';

export type Theme = { bg: string; fg: string; accent: string };
const AMBER: Theme = { bg: '#D98B2B', fg: '#111111', accent: '#2B1A12' }; // koyu vurgu: amber üstünde okunur
const BLACK: Theme = { bg: '#111111', fg: '#FAF8F5', accent: '#D98B2B' };
const LATTE: Theme = { bg: '#F1E3CF', fg: '#2B1A12', accent: '#B5402F' };
const ESPRESSO: Theme = { bg: '#2B1A12', fg: '#F1E3CF', accent: '#D98B2B' };
const CHERRY: Theme = { bg: '#B5402F', fg: '#FAF8F5', accent: '#F1E3CF' };

export const THEME_BY_KIND: Record<WrappedSlide['kind'], Theme> = {
  intro: BLACK,
  cups: AMBER,
  method: LATTE,
  place: ESPRESSO,
  home: ESPRESSO,
  discover: CHERRY,
  busyMonth: ESPRESSO,
  photos: BLACK,
  best: BLACK,
  score: LATTE,
  type: AMBER,
  summary: BLACK,
};

function Kicker({ style, children }: { style: React.ComponentProps<typeof Animated.Text>['style']; children: React.ReactNode }) {
  const up = (c: React.ReactNode): React.ReactNode => (typeof c === 'string' ? upper(c) : Array.isArray(c) ? c.map(up) : c);
  return (
    <Animated.Text allowFontScaling={false} style={style}>
      {up(children)}
    </Animated.Text>
  );
}

export function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Fincan izi motifi: iç içe halkalar. */
function Rings({ color, size, style }: { color: string; size: number; style: object }) {
  const c = size / 2;
  return (
    <Svg width={size} height={size} style={[{ position: 'absolute' }, style]}>
      {[0.48, 0.38, 0.28].map((r, i) => (
        <Circle key={i} cx={c} cy={c} r={size * r} stroke={color} strokeWidth={size * 0.03} fill="none" opacity={0.35 - i * 0.08} />
      ))}
    </Svg>
  );
}

/** En uzun kelime satıra sığacak yazı boyu (genişliğin %'si). RN yalnız satır taşınca küçültüyor, uzun kelimeyi ortadan bölüyordu. */
const fitWord = (s: string, max: number) => Math.min(max, 86 / (0.64 * Math.max(1, ...s.split(/\s+/).map((w) => w.length))));

/** Fincan sayısının boyu: üç ve dört haneli sayı da tek satıra sığsın. */
const fitCount = (n: number) => (n < 100 ? 48 : n < 1000 ? 38 : 28);

export function SlideView({
  slide,
  theme,
  W,
  H,
  enter,
  periodLabel,
  kind,
  index,
  pw,
  code,
}: {
  code: string | null;
  slide: WrappedSlide;
  theme: Theme;
  W: number;
  H: number;
  enter: Animated.Value;
  periodLabel: string;
  kind: 'week' | 'month' | 'year';
  index: number;
  pw: PeriodWord;
}) {
  const u = W / 100; // 1 birim = genişliğin %1'i
  const rise = (delay: number) => ({
    opacity: enter.interpolate({ inputRange: [0, delay, 1], outputRange: [0, 0, 1] }),
    transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [u * 8, 0] }) }],
  });
  const pop = {
    opacity: enter,
    transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }],
  };
  const t = { color: theme.fg };
  const a = { color: theme.accent };
  const ringSize = W * 1.1;
  const ringPos = [
    { top: -ringSize * 0.35, right: -ringSize * 0.35 },
    { bottom: -ringSize * 0.3, left: -ringSize * 0.4 },
    { top: H * 0.25, right: -ringSize * 0.55 },
  ][index % 3];

  const footer = (
    <View style={[styles.footer, { paddingHorizontal: u * 7, paddingBottom: H * 0.16 }]}>
      <Text allowFontScaling={false} style={[styles.footerBrand, t, { fontSize: u * 5.5 }]}>{BRAND.name}</Text>
    </View>
  );

  const pad = { paddingHorizontal: u * 7, paddingTop: u * 16 };
  const placeSize = u * fitWord(slide.kind === 'place' ? slide.name : tr.card.homeBrew, 15);

  let body: React.ReactNode = null;
  switch (slide.kind) {
    case 'intro':
      body = (
        <View style={[pad, { flex: 1, justifyContent: 'center' }]}>
          <Kicker style={[styles.kicker, a, { fontSize: u * 4 }, rise(0)]}>
            {kind === 'week' ? tr.wrapped.weekTitle : kind === 'year' ? tr.wrapped.yearTitle : tr.wrapped.monthTitle}
          </Kicker>
          <Animated.Text allowFontScaling={false} style={[styles.huge, t, { fontSize: u * 15, lineHeight: u * 16, ...descPad(u * 15) }, rise(0.15)]}>{periodLabel}</Animated.Text>
          <Animated.Text allowFontScaling={false} style={[styles.sub, t, { fontSize: u * 5, marginTop: u * 4 }, rise(0.35)]}>{tr.wrapped.introSub}</Animated.Text>
        </View>
      );
      break;
    case 'cups':
      body = (
        <View style={[pad, { flex: 1, justifyContent: 'center' }]}>
          <Animated.Text allowFontScaling={false} style={[styles.sub, t, { fontSize: u * 6 }, rise(0)]}>{tr.wrapped.cupsTitle(pw)}</Animated.Text>
          <Animated.Text allowFontScaling={false} style={[styles.mega, t, { fontSize: u * fitCount(slide.cups), lineHeight: u * (fitCount(slide.cups) + 2) }, pop]} numberOfLines={1}>{slide.cups}</Animated.Text>
          <Animated.Text allowFontScaling={false} style={[styles.huge, t, { fontSize: u * 11 }, rise(0.2)]}>{tr.wrapped.cupsUnit(slide.cups)}</Animated.Text>
          <Animated.Text allowFontScaling={false} style={[styles.sub, a, { fontSize: u * 5.5, marginTop: u * 4 }, rise(0.45)]}>{tr.wrapped.cupsFact(slide.ml)}</Animated.Text>
        </View>
      );
      break;
    case 'method':
      body = (
        <View style={[pad, { flex: 1, justifyContent: 'center' }]}>
          <Kicker style={[styles.kicker, a, { fontSize: u * 4 }, rise(0)]}>{tr.wrapped.methodTitle}</Kicker>
          <Animated.Text allowFontScaling={false} style={[styles.huge, t, { fontSize: u * 17, lineHeight: u * 18, ...descPad(u * 17) }, pop]} adjustsFontSizeToFit numberOfLines={2}>
            {tr.methods[slide.method]}
          </Animated.Text>
          <Animated.Text allowFontScaling={false} style={[styles.sub, t, { fontSize: u * 5.5, marginTop: u * 4 }, rise(0.35)]}>
            {tr.wrapped.methodFact(slide.count, slide.pct)}
          </Animated.Text>
        </View>
      );
      break;
    case 'place':
    case 'home':
      body = (
        <View style={[pad, { flex: 1, justifyContent: 'center' }]}>
          <Kicker style={[styles.kicker, a, { fontSize: u * 4 }, rise(0)]}>
            {slide.kind === 'place' ? tr.wrapped.placeTitle : tr.wrapped.homeTitle}
          </Kicker>
          <Animated.Text allowFontScaling={false} style={[styles.huge, t, { fontSize: placeSize, lineHeight: placeSize * 1.07, ...descPad(placeSize) }, pop]} adjustsFontSizeToFit numberOfLines={3}>
            {slide.kind === 'place' ? slide.name : tr.card.homeBrew}
          </Animated.Text>
          <Animated.Text allowFontScaling={false} style={[styles.sub, t, { fontSize: u * 5.5, marginTop: u * 4 }, rise(0.35)]}>
            {slide.kind === 'place' ? tr.wrapped.placeFact(slide.visits) : tr.wrapped.homeFact(slide.pct)}
          </Animated.Text>
        </View>
      );
      break;
    case 'discover':
      body = (
        <View style={[pad, { flex: 1, justifyContent: 'center' }]}>
          <Kicker style={[styles.kicker, a, { fontSize: u * 4 }, rise(0)]}>{tr.wrapped.discoverTitle}</Kicker>
          {slide.places + slide.methods === 0 ? (
            <Animated.Text allowFontScaling={false} style={[styles.huge, t, { fontSize: u * 9, lineHeight: u * 11, ...descPad(u * 9) }, rise(0.15)]}>{tr.wrapped.discoverNone}</Animated.Text>
          ) : (
            <>
              {slide.places > 0 ? (
              <Animated.View style={[styles.row, pop]}>
                <Text allowFontScaling={false} style={[styles.mega, t, { fontSize: u * 30, lineHeight: u * 32 }]}>{slide.places}</Text>
                <Text allowFontScaling={false} style={[styles.sub, t, { fontSize: u * 6.5, marginLeft: u * 3 }]}>{tr.wrapped.discoverPlaces(slide.places)}</Text>
              </Animated.View>
              ) : null}
              {slide.methods > 0 ? (
              <Animated.View style={[styles.row, rise(0.3)]}>
                <Text allowFontScaling={false} style={[styles.mega, t, { fontSize: u * 30, lineHeight: u * 32 }]}>{slide.methods}</Text>
                <Text allowFontScaling={false} style={[styles.sub, t, { fontSize: u * 6.5, marginLeft: u * 3 }]}>{tr.wrapped.discoverMethods(slide.methods)}</Text>
              </Animated.View>
              ) : null}
            </>
          )}
        </View>
      );
      break;
    case 'busyMonth': {
      const month = new Date(slide.monthStart).toLocaleDateString(LOCALE, { month: 'long' });
      const size = u * fitWord(month, 20);
      body = (
        <View style={[pad, { flex: 1, justifyContent: 'center' }]}>
          <Kicker style={[styles.kicker, a, { fontSize: u * 4 }, rise(0)]}>{tr.wrapped.busyMonthTitle}</Kicker>
          <Animated.Text allowFontScaling={false} style={[styles.huge, t, { fontSize: size, lineHeight: size * 1.1, ...descPad(size) }, pop]} numberOfLines={1}>
            {month.charAt(0).toLocaleUpperCase(LOCALE) + month.slice(1)}
          </Animated.Text>
          <Animated.Text allowFontScaling={false} style={[styles.sub, t, { fontSize: u * 5.5, marginTop: u * 4 }, rise(0.35)]}>{tr.wrapped.monthFact(slide.cups)}</Animated.Text>
          {slide.streak >= 3 ? (
            <Animated.Text allowFontScaling={false} style={[styles.sub, a, { fontSize: u * 5.5, marginTop: u * 2 }, rise(0.5)]}>{tr.wrapped.streakFact(slide.streak)}</Animated.Text>
          ) : null}
        </View>
      );
      break;
    }
    case 'photos': {
      const cols = slide.photos.length === 9 ? 3 : 2;
      const gap = u * 2;
      const size = (u * 86 - gap * (cols - 1)) / cols;
      body = (
        <View style={[pad, { flex: 1, justifyContent: 'center', paddingBottom: H * 0.1 }]}>
          <Kicker style={[styles.kicker, a, { fontSize: u * 4, marginBottom: u * 5 }, rise(0)]}>{tr.wrapped.photosTitle(periodLabel)}</Kicker>
          <Animated.View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap }, pop]}>
            {slide.photos.map((p) => (
              <View key={p} style={{ width: size - 0.5, height: size - 0.5, borderRadius: u * 3, overflow: 'hidden', backgroundColor: hexA(theme.fg, 0.1) }}>
                <Image source={{ uri: photoUrl(p)! }} style={StyleSheet.absoluteFill} resizeMode="cover" resizeMethod="resize" fadeDuration={0} />
              </View>
            ))}
          </Animated.View>
        </View>
      );
      break;
    }
    case 'best':
      body = (
        <View style={{ flex: 1 }}>
          {photoUrl(slide.entry.photoUri) ? (
            <Image source={{ uri: photoUrl(slide.entry.photoUri)! }} style={StyleSheet.absoluteFill} resizeMode="cover" resizeMethod="resize" fadeDuration={0} />
          ) : (
            <View style={[StyleSheet.absoluteFill, { alignItems: 'center', paddingTop: H * 0.14 }]}>
              <Icon name="cafe" size={u * 30} color={theme.accent} />
            </View>
          )}
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(17,17,17,0.35)' }]} />
          <View style={[pad, { flex: 1, justifyContent: 'flex-end', paddingBottom: H * 0.16 + u * 18 }]}>
            <Kicker style={[styles.kicker, a, { fontSize: u * 4 }, rise(0)]}>{tr.wrapped.bestTitle(pw)}</Kicker>
            <Animated.Text allowFontScaling={false} style={[styles.mega, { color: '#FAF8F5', fontSize: u * 40, lineHeight: u * 42 }, pop]}>{slide.entry.score}</Animated.Text>
            <Animated.Text allowFontScaling={false} style={[styles.sub, { color: '#FAF8F5', fontSize: u * 5.5 }, rise(0.35)]}>
              {tr.methods[slide.entry.method]} · {placeLabel(slide.entry)}
            </Animated.Text>
          </View>
        </View>
      );
      break;
    case 'score':
      body = (
        <View style={[pad, { flex: 1, justifyContent: 'center' }]}>
          <Kicker style={[styles.kicker, a, { fontSize: u * 4 }, rise(0)]}>{tr.wrapped.scoreTitle}</Kicker>
          <Animated.Text allowFontScaling={false} style={[styles.mega, t, { fontSize: u * 48, lineHeight: u * 50 }, pop]}>{slide.avg}</Animated.Text>
        </View>
      );
      break;
    case 'type': {
      const type = getPalateType(slide.typeId);
      const typeSize = u * fitWord(type.name, 17);
      body = (
        <View style={[pad, { flex: 1, justifyContent: 'center' }]}>
          <Animated.Text allowFontScaling={false} style={[styles.sub, t, { fontSize: u * 6 }, rise(0)]}>{tr.wrapped.typeTitle(pw)}</Animated.Text>
          <Animated.Text allowFontScaling={false} style={[styles.huge, t, { fontSize: typeSize, lineHeight: typeSize * 1.06, ...descPad(typeSize), marginTop: u * 3 }, pop]} adjustsFontSizeToFit numberOfLines={3}>
            {type.name}
          </Animated.Text>
          <Animated.Text allowFontScaling={false} style={[styles.sub, t, { fontSize: u * 5.5, marginTop: u * 4 }, rise(0.45)]}>{type.tagline}</Animated.Text>
        </View>
      );
      break;
    }
    case 'summary': {
      const type = getPalateType(slide.typeId);
      const rows: [string, string][] = [
        [tr.wrapped.summaryMethod, tr.methods[slide.method]],
        ...(slide.place ? ([[tr.wrapped.summaryPlace, slide.place]] as [string, string][]) : []),
      ];
      body = (
        <View style={[pad, { flex: 1, paddingTop: u * 20 }]}>
          <Kicker style={[styles.kicker, a, { fontSize: u * 4 }, rise(0)]}>
            {tr.wrapped.summaryTitle} · {periodLabel}
          </Kicker>
          <Animated.Text allowFontScaling={false} style={[styles.huge, t, { fontSize: u * 12, lineHeight: u * 13, ...descPad(u * 12), marginTop: u * 3 }, rise(0.1)]} adjustsFontSizeToFit numberOfLines={2}>
            {type.name}
          </Animated.Text>
          <Animated.View style={[styles.statRow, { marginTop: u * 7 }, rise(0.25)]}>
            {[
              [slide.cups, tr.wrapped.summaryCups],
              [slide.avg, tr.wrapped.summaryAvg],
              [slide.best, tr.wrapped.summaryBest],
            ].map(([v, l]) => (
              <View key={String(l)} style={{ flex: 1 }}>
                <Text allowFontScaling={false} style={[styles.mega, a, { fontSize: u * (Number(v) > 999 ? 10 : 14), lineHeight: u * 15 }]}>{v}</Text>
                <Text allowFontScaling={false} style={[styles.sub, { color: hexA(theme.fg, 0.7), fontSize: u * 3.8 }]}>{l}</Text>
              </View>
            ))}
          </Animated.View>
          <Animated.View style={[{ marginTop: u * 7 }, rise(0.4)]}>
            {rows.map(([l, v]) => (
              <View key={l} style={{ marginBottom: u * 4 }}>
                <Text allowFontScaling={false} style={[styles.sub, { color: hexA(theme.fg, 0.7), fontSize: u * 3.8 }]}>{l}</Text>
                <Text allowFontScaling={false} style={[styles.huge, t, { fontSize: u * 7.5 }]} numberOfLines={1} adjustsFontSizeToFit>
                  {v}
                </Text>
              </View>
            ))}
          </Animated.View>
        </View>
      );
      break;
    }
  }

  return (
    <View style={{ flex: 1 }}>
      {slide.kind !== 'best' ? <Rings color={theme.accent} size={ringSize} style={ringPos} /> : null}
      {body}
      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  kicker: { fontWeight: '800', letterSpacing: 1.4, marginBottom: 8 },
  // Diğer kartlarla aynı yazı ailesi (Fraunces)
  huge: { fontFamily: fonts.heavy, letterSpacing: -0.5 },
  mega: { fontFamily: fonts.heavy, letterSpacing: -2 },
  sub: { fontWeight: '600', lineHeight: undefined },
  row: { flexDirection: 'row', alignItems: 'center' },
  statRow: { flexDirection: 'row' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  footerBrand: { fontFamily: fonts.heavy },
});
