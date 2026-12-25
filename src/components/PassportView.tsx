import { useMemo, useState, type ReactNode } from 'react';
import { cupDate } from '../lib/cupDay';
import { useContentSize, usePagePad } from '../lib/contentWidth';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ALL_METHODS, BadgeCard } from './collection';
import { FadeIn, PressScale } from './motion';
import { StampPress, useStampLook, type StampLook } from './StampPress';
import { PillButton } from './ui';
import { MethodGlyph } from './Glyph';
import { PALATE_TYPES } from '../config/scoring.config';
import { tr } from '../i18n/tr';
import { badgeProgress, passport } from '../lib/progress';
import { useEntries } from '../lib/useEntries';
import { useNow } from '../lib/useNow';
import { colors, fonts, isDark, paper, radius, type, themed } from '../theme';
import type { Method } from '../lib/types';
import { useTabBarSpace, useTabScrollRef } from './TabBar';
import { LOCALE } from '../i18n/lang';

/** Damak Pasaportu sekmesinin içeriği (Profil > Koleksiyon'un ayrı sayfaları components/collection.tsx'i kullanır). */
export function PassportView({ header }: { header: ReactNode }) {
  const insets = useSafeAreaInsets();
  const pagePad = usePagePad(); // tablette içerik ortada, kaydırma her yerden
  const tabSpace = useTabBarSpace();
  const scrollRef = useTabScrollRef();
  const loadedEntries = useEntries();
  const nowMs = useNow(); // seri ve ay rozetleri güne bağlı: gün değişince yenilensin
  const loaded = loadedEntries !== null;
  const entries = loadedEntries ?? [];
  // Tüm geçmişi dolaşır: yalnız fincanlar değişince (sekme her çizildiğinde değil)
  const { p, cupsBy } = useMemo(() => {
    const list = loadedEntries ?? [];
    const by: Partial<Record<Method, number>> = {};
    for (const e of list) by[e.method] = (by[e.method] ?? 0) + 1;
    return { p: passport(list), cupsBy: by };
  }, [loadedEntries]);
  // Kazanılan rozetler en üstte; kalanlar kendi sırasında. Tüm geçmişe bakar: damgalar okununca yeniden hesaplanmasın
  const badges = useMemo(
    () => [...badgeProgress(loadedEntries ?? [], new Date(nowMs))].sort((a, b) => Number(b.earned) - Number(a.earned)),
    [loadedEntries, nowMs],
  );
  // En çok içilen yöntem kehribar mürekkeple öne çıkar; diğerleri tek renk
  const topMethod = ALL_METHODS.reduce<Method | null>((best, m) => ((cupsBy[m] ?? 0) > (best ? (cupsBy[best] ?? 0) : 0) ? m : best), null);

  // Yalnız son bakıştan sonra kazanılan damga basar
  const look = useStampLook(loaded ? [...p.methods.map((m) => `m:${m}`), ...p.palateTypeIds.map((t) => `t:${t}`)] : null, entries.length);

  return (
    <ScrollView showsVerticalScrollIndicator={false}
      ref={scrollRef}
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 20 + pagePad, paddingBottom: tabSpace }}
    >
      {header}
      <Text style={styles.summary}>{tr.passport.summary(p.places.length, p.methods.length)}</Text>
      {/* Boş pasaport: ne yapılacağı belli olsun */}
      {loaded && entries.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>{tr.passport.emptyTitle}</Text>
          <Text style={styles.emptyBody}>{tr.passport.emptyBody}</Text>
          <PillButton label={tr.passport.emptyCta} onPress={() => router.push('/new')} style={{ marginTop: 14, height: 48 }} />
        </View>
      ) : null}

      {/* Mürekkep damgaları (bakmak için; dokunulmaz) */}
      <View style={paper.rule}>
        <Text accessibilityRole="header" style={styles.section}>{tr.passport.methods}</Text>
        <View style={styles.stampRow}>
          {ALL_METHODS.map((m, i) => (
            <MethodStamp key={m} method={m} cups={cupsBy[m] ?? 0} index={i} top={m === topMethod} look={look} />
          ))}
        </View>
      </View>

      <View style={paper.rule}>
        <Text accessibilityRole="header" style={styles.section}>{tr.passport.types}</Text>
        <VisaPage earnedIds={p.palateTypeIds} look={look} />
      </View>

      <View style={paper.rule}>
        <Text accessibilityRole="header" style={styles.sectionTight}>{tr.passport.badges}</Text>
      </View>
      {badges.map((bp, i) => (
        <FadeIn key={bp.badge.id} index={i}>
          <BadgeCard progress={bp} first={i === 0} />
        </FadeIn>
      ))}

      <View style={paper.rule}>
        <Text accessibilityRole="header" style={styles.section}>{tr.passport.places}</Text>
        {p.places.length === 0 ? <Text style={styles.empty}>{tr.passport.noPlaces}</Text> : null}
      </View>
      <View style={styles.stamps}>
        {p.places.map((pl, i) => (
          <FadeIn key={pl.key} index={i} style={styles.placeWrap}>
          <PressScale
            style={[styles.placeStamp, i === 0 && styles.placeStampTop]}
            scaleTo={0.96}
            onPress={() => router.push({ pathname: '/history', params: { place: pl.key, title: pl.name } })}
          >
            <Text style={styles.placeName} numberOfLines={2}>
              {pl.name}
            </Text>
            <Text style={styles.placeMeta}>{tr.passport.visits(pl.visits)}</Text>
            <Text style={styles.placeMeta}>
              {cupDate({ createdAt: pl.firstVisit, utcOffset: pl.firstOffset }).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' })}
            </Text>
          </PressScale>
          </FadeIn>
        ))}
      </View>
    </ScrollView>
  );
}

const WAVE_GAP = 13; // dalga satırları arası
const WAVE = 44; // bir dalganın boyu
const CORNER = 9;

/** Sayfanın ince dalga çizgileri: tüm satırlar TEK yolda (eski Android'de satır başına ayrı düğüm çizdirmesin). */
export function wavePath(w: number, h: number): string {
  let d = '';
  const n = Math.ceil(w / WAVE) + 1;
  for (let row = 0, y = WAVE_GAP / 2; y < h; y += WAVE_GAP, row++) {
    // Her satır biraz kayar: güvenlik kâğıdı gibi akar
    d += `M${-((row * 7) % WAVE)} ${y}q${WAVE / 4} -5 ${WAVE / 2} 0t${WAVE / 2} 0${`t${WAVE / 2} 0t${WAVE / 2} 0`.repeat(n)}`;
  }
  return d;
}

type Box = { x: number; y: number; w: number; h: number };
/** Boş vizelerin dört köşe işareti: hepsi TEK yolda. */
export function cornerPath(boxes: Box[]): string {
  const c = CORNER;
  return boxes
    .map(({ x, y, w, h }) => {
      const r = x + w;
      const b = y + h;
      return `M${x} ${y + c}V${y}H${x + c}M${r - c} ${y}H${r}V${y + c}M${r} ${b - c}V${b}H${r - c}M${x + c} ${b}H${x}V${b - c}`;
    })
    .join('');
}

/** Pasaport sayfası (ekranın tek kabarık yüzeyi): dalgalı kâğıt, kazanılan vizeler ve köşe işaretli boş yerler. */
function VisaPage({ earnedIds, look }: { earnedIds: string[]; look: StampLook | null }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [cells, setCells] = useState<Record<string, Box>>({});
  const waves = useMemo(() => wavePath(size.w, size.h), [size.w, size.h]);
  const corners = cornerPath(PALATE_TYPES.filter((t) => cells[t.id] && !earnedIds.includes(t.id)).map((t) => cells[t.id]));
  return (
    <View style={styles.pageLift}>
      <View
        style={styles.page}
        onLayout={(e) => {
          const { width: w, height: h } = e.nativeEvent.layout;
          setSize((o) => (o.w === w && o.h === h ? o : { w, h }));
        }}
      >
        {size.w ? (
          <Svg width={size.w} height={size.h} style={styles.pageInk} pointerEvents="none">
            <Path d={waves} stroke={colors.accent} strokeWidth={0.6} strokeOpacity={isDark ? 0.16 : 0.2} fill="none" />
            <Path d={corners} stroke={colors.tertiary} strokeWidth={1} fill="none" />
          </Svg>
        ) : null}
        {PALATE_TYPES.map((t, i) => (
          <VisaStamp
            key={t.id}
            label={t.name}
            earned={earnedIds.includes(t.id)}
            index={i}
            id={`t:${t.id}`}
            look={look}
            onBox={(b) => setCells((o) => ({ ...o, [t.id]: b }))}
          />
        ))}
      </View>
    </View>
  );
}

const RING = 58;
/** Her damganın hafif farklı eğikliği (elle basılmış gibi; her açılışta aynı; en fazla ±3°). */
const STAMP_TILT = [-3, 2, -2, 3, -1];
// Vize mürekkebi yazıdır: koyu temada açık tonlar, turuncu için okunur metin rengi (≥4.5:1)
const VISA_INK = themed(() => [isDark ? '#E87461' : '#A83A2A', isDark ? colors.black : colors.text, isDark ? '#8FB08A' : colors.success, colors.accentText]);

/** Yöntem damgası: yuvarlak çift çizgili damga; içinde simge ve fincan sayısı. Kazanılmadıysa ince çizgili boş yer. */
function MethodStamp({ method, cups, index, top, look }: { method: Method; cups: number; index: number; top: boolean; look: StampLook | null }) {
  const { fontScale } = useWindowDimensions();
  // Dar telefonda (320) ya da büyük yazıda adlar 13 puntoyla beşe sığmaz: üçlü iki satır olur
  const three = useContentSize().width < 360 || fontScale > 1.15;
  const cellStyle = [styles.methodCell, three && { width: '33.33%' as const }];
  const ring = [styles.methodRing, { width: RING, height: RING, borderRadius: RING / 2 }];
  const earned = cups > 0;
  const ink = top ? colors.accentText : isDark ? colors.black : colors.text;
  const label = tr.methods[method];
  if (!earned) {
    return (
      <View style={cellStyle} accessible accessibilityLabel={`${label}, ${tr.passport.locked}`}>
        <View style={ring}>
          <Svg width={RING} height={RING} style={StyleSheet.absoluteFill}>
            <Circle cx={RING / 2} cy={RING / 2} r={RING / 2 - 1.5} stroke={colors.line} strokeWidth={1.5} fill="none" />
          </Svg>
          <MethodGlyph method={method} size={22} color={colors.tertiary} strokeWidth={1.75} />
        </View>
        <Text style={[styles.methodLabel, { color: colors.muted, fontWeight: '500' }]} numberOfLines={2} maxFontSizeMultiplier={1.2}>
          {label}
        </Text>
      </View>
    );
  }
  return (
    <View style={cellStyle} accessible accessibilityLabel={`${label}, ${tr.passport.cups(cups)}`}>
      <StampPress id={`m:${method}`} look={look}>
        {/* Çerçeve SVG ile çizilir: iPhone'da eğik/kenarlı kutular tırtıklı görünür, SVG çizgisi pürüzsüz kalır */}
        <View style={ring}>
          <Svg width={RING} height={RING} style={StyleSheet.absoluteFill}>
            <Circle cx={RING / 2} cy={RING / 2} r={RING / 2 - 1.5} stroke={ink} strokeWidth={1.75} fill={ink} fillOpacity={isDark ? 0.12 : 0} />
            <Circle cx={RING / 2} cy={RING / 2} r={RING / 2 - 5} stroke={ink} strokeWidth={0.75} fill="none" opacity={0.6} />
          </Svg>
          <View style={{ alignItems: 'center', transform: [{ rotate: `${STAMP_TILT[index % STAMP_TILT.length]}deg` }] }}>
            <MethodGlyph method={method} size={20} color={ink} strokeWidth={1.75} />
            <Text style={[styles.methodCount, { color: ink }]}>{cups}</Text>
          </View>
        </View>
      </StampPress>
      <Text style={styles.methodLabel} numberOfLines={2} maxFontSizeMultiplier={1.2}>
        {label}
      </Text>
    </View>
  );
}

/** Damak tipi "vizesi": dikdörtgen, çift çerçeveli, eğik damga. Kazanılmadıysa köşe işaretli boş yer. */
function VisaStamp({ label, earned, index, id, look, onBox }: { label: string; earned: boolean; index: number; id: string; look: StampLook | null; onBox: (b: Box) => void }) {
  if (!earned) {
    return (
      <View
        style={[styles.visa, styles.visaEmpty]}
        onLayout={(e) => {
          const { x, y, width: w, height: h } = e.nativeEvent.layout;
          onBox({ x, y, w, h });
        }}
        accessible accessibilityLabel={`${label}, ${tr.passport.locked}`}
      >
        <Text style={styles.visaNameEmpty} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8}>
          {label}
        </Text>
      </View>
    );
  }
  return <EarnedVisa label={label} ink={VISA_INK[index % VISA_INK.length]} tilt={STAMP_TILT[index % STAMP_TILT.length]} id={id} look={look} />;
}

/** Kazanılmış vize: çift çerçeve SVG'de döndürülür (pürüzsüz), yazı da aynı açıyla. */
function EarnedVisa({ label, ink, tilt, id, look }: { label: string; ink: string; tilt: number; id: string; look: StampLook | null }) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const { w, h } = box;
  return (
    <StampPress id={id} look={look} style={styles.visaWrap}>
      <View
        style={styles.visa}
        onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        accessible
        accessibilityLabel={label}
      >
        {w ? (
          <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
            <G rotation={tilt} origin={`${w / 2}, ${h / 2}`}>
              <Rect x={5} y={5} width={w - 10} height={h - 10} rx={8} stroke={ink} strokeWidth={1.75} fill={ink} fillOpacity={isDark ? 0.12 : 0} />
              <Rect x={9} y={9} width={w - 18} height={h - 18} rx={5} stroke={ink} strokeWidth={0.75} fill="none" opacity={0.6} />
            </G>
          </Svg>
        ) : null}
        <View style={{ alignItems: 'center', transform: [{ rotate: `${tilt}deg` }] }}>
          <Text style={[styles.visaKicker, { color: ink }]}>{tr.passport.visa}</Text>
          <Text style={[styles.visaName, { color: ink }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8}>
            {label}
          </Text>
        </View>
      </View>
    </StampPress>
  );
}

const styles = themed(() => StyleSheet.create({
  summary: { ...type.headline, color: colors.accentText, marginTop: 4 },
  section: { ...type.title2, marginBottom: 14 },
  sectionTight: { ...type.title2, marginBottom: 2 },
  stamps: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pageLift: { ...paper.raised, borderRadius: radius.page },
  page: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, paddingVertical: 18, paddingHorizontal: 12, borderRadius: radius.page, overflow: 'hidden' },
  pageInk: { position: 'absolute', top: 0, left: 0 },
  stampRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', rowGap: 16 },
  methodCell: { width: '20%', alignItems: 'center' },
  methodRing: { alignItems: 'center', justifyContent: 'center' },
  methodCount: { fontFamily: fonts.heavy, fontSize: 13, marginTop: 0 },
  methodLabel: { ...type.caption, fontWeight: '600', color: colors.text, marginTop: 8, textAlign: 'center' },
  visaWrap: { width: '47%' },
  visa: { width: '100%', minHeight: 66, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 12 },
  // Kazanılmamış vize: kutusuz; köşe işaretlerini sayfa çizer (VisaPage)
  visaEmpty: { width: '47%', padding: 8 },
  visaNameEmpty: { fontSize: 13, fontWeight: '500', color: colors.muted, textAlign: 'center' },
  visaKicker: { fontSize: 13, fontWeight: '800', letterSpacing: 1 },
  visaName: { fontFamily: fonts.display, fontSize: 15, textAlign: 'center' },
  emptyCard: { ...paper.box, padding: 18, marginTop: 16 },
  emptyTitle: { ...type.headline },
  emptyBody: { ...type.subhead, marginTop: 4 },
  empty: { ...type.subhead },
  placeWrap: { flexBasis: '46%', flexGrow: 1, maxWidth: '49%' },
  placeStamp: {
    // Dokunulan kutu: kâğıdın üstünde yalnız çizgisi var
    borderRadius: radius.inner,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.line,
  },
  placeStampTop: { borderWidth: 1.5, borderColor: colors.accent },
  placeName: { ...type.headline, fontSize: 15 },
  placeMeta: { ...type.caption, marginTop: 2 },
}));
