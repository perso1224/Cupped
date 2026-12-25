import { useRef, useState, type ReactNode } from 'react';
import { Animated, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import Svg, { ClipPath, Defs, Ellipse, G, Path, Rect } from 'react-native-svg';
import { colors, fonts, themed, type } from '../theme';
import { ink } from './dataInk';
import { haptic } from './motion';
import { tr } from '../i18n/tr';
import { scoreLayers, type LayerKey, type ScoreRow } from '../lib/scoreLayers';
import type { ScoreParts } from '../lib/types';

/** 1 puan bardakta kaç birim: her katman aynı ölçüde, boyları karşılaştırılabilir. */
const PT = 1.7;
const GLASS_W = 56;
const GLASS_H = 100 * PT;
const LINK_W = 28; // katmandan adına giden ince çizgi

const layerColor = (k: LayerKey) => (k === 'base' ? ink.base : k === 'effort' ? ink.effort : k === 'discovery' ? ink.discovery : k === 'depth' ? ink.depth : ink.other);

/**
 * Puan dökümü: başlangıç, emek, keşif ve derinlik tek bardakta üst üste; dolu bardak 100 puan.
 * (Eskiden her parçanın kendi en yükseği vardı: +10 dolu, +15 yarım görünüyordu.)
 * Yazı çok büyükse bardak üstte, liste altta durur.
 */
export function ScoreGlass({ score, parts }: { score: number; parts: ScoreParts }) {
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale > 1.5;
  const { rows, layers, lost } = scoreLayers(score, parts);
  // Satırların ortası (yazı boyu ve satır kırılması değişince çizgiler satırı izler)
  const [mids, setMids] = useState<Partial<Record<LayerKey, number>>>({});
  const name = (k: LayerKey) => (k === 'cap' ? (score > 0 ? tr.result.capTop : tr.result.capBottom) : k === 'old' ? tr.result.oldRow : tr.result.breakdown[k]);
  const signed = (r: ScoreRow) => (r.key === 'base' ? `${r.value}` : `${r.value > 0 ? '+' : ''}${r.value}`);
  const y = (v: number) => 2 + GLASS_H - v * PT;
  const W = GLASS_W;
  const B = GLASS_H + 2;
  const spoken = rows.length ? rows.map((r) => `${name(r.key)} ${signed(r)}`).join(', ') : tr.result.noParts;
  return (
    <View
      style={[styles.glassCard, stacked && { flexDirection: 'column', gap: 14 }]}
      accessible
      accessibilityLabel={`${tr.result.total(score)}: ${spoken}`}
    >
      <Svg width={stacked ? W + 2 : W + LINK_W + 2} height={stacked ? B + 2 : Math.max(B + 2, ...Object.values(mids).map((m) => m + 2))}>
        <Defs>
          <ClipPath id="scoreGlass">
            <Path d={`M4,0 V${B - 11} Q4,${B - 2} 13,${B - 2} H${W - 11} Q${W - 2},${B - 2} ${W - 2},${B - 11} V0 Z`} />
          </ClipPath>
        </Defs>
        <G clipPath="url(#scoreGlass)">
          {layers.map((l, i) => (
            // Katmanların arası 1,5 birim açık: komşu renkler birbirine değmesin
            <Rect key={l.key} x={4} width={W - 6} y={y(l.to)} height={(l.to - l.from) * PT - (i ? 1.5 : 0)} fill={layerColor(l.key)} />
          ))}
        </G>
        {lost ? <Rect x={6} width={W - 10} y={y(lost.to) + 1} height={Math.max(1, (lost.to - lost.from) * PT - 3)} fill="none" stroke={ink.glass} strokeWidth={1.25} strokeDasharray="3 3" /> : null}
        <Path d={`M1,1 V${B - 11} Q1,${B + 1} 13,${B + 1} H${W - 11} Q${W + 1},${B + 1} ${W + 1},${B - 11} V1`} stroke={ink.glass} strokeWidth={1.5} fill="none" strokeLinecap="round" />
        {stacked
          ? null
          : layers.map((l) => {
              const to = mids[l.key];
              if (to === undefined || !rows.length) return null;
              const from = y((l.from + l.to) / 2);
              return <Path key={l.key} d={`M${W + 4},${from} H${W + 8} L${W + 22},${to} H${W + LINK_W}`} stroke={ink.glass} strokeWidth={1} fill="none" />;
            })}
      </Svg>
      <View style={[styles.rows, !stacked && { flex: 1, minHeight: B + 2 }]}>
        <Text style={styles.total}>{tr.result.total(score)}</Text>
        {rows.length ? (
          [...rows].reverse().map((r) => (
            <View
              key={r.key}
              style={styles.row}
              onLayout={(e) => {
                const mid = Math.round(e.nativeEvent.layout.y + e.nativeEvent.layout.height / 2);
                setMids((m) => (m[r.key] === mid ? m : { ...m, [r.key]: mid }));
              }}
            >
              <View style={[styles.dot8, { backgroundColor: r.value > 0 ? layerColor(r.key) : 'transparent', borderColor: r.value > 0 ? layerColor(r.key) : ink.glass }]} />
              <Text style={[styles.rowName, r.value === 0 && { color: colors.muted, fontWeight: '400' }]}>{name(r.key)}</Text>
              <Text style={[styles.rowValue, r.value === 0 && { color: colors.muted }]}>{signed(r)}</Text>
            </View>
          ))
        ) : (
          <Text style={styles.rowName}>{tr.result.noParts}</Text>
        )}
      </View>
    </View>
  );
}

/** Haftalık keşif hedefi: her keşif bir dolu çekirdek, kalanlar boş çizgi. */
export function GoalBeans({ done, goal }: { done: number; goal: number }) {
  const n = Math.max(0, Math.min(goal, done));
  return (
    <View
      style={{ flexDirection: 'row', gap: 4 }}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={tr.a11y.discoveryBar}
      accessibilityValue={{ min: 0, max: goal, now: n }}
    >
      {Array.from({ length: goal }, (_, i) => (
        <Svg key={i} width={24} height={24} viewBox="0 0 24 24">
          <G transform="rotate(35 12 12)">
            <Ellipse cx={12} cy={12} rx={6.5} ry={9.5} fill={i < n ? ink.bean : 'none'} stroke={i < n ? ink.bean : ink.glass} strokeWidth={1.5} />
            <Path d="M12.6 4.6 C9.6 8.4 14.6 11.6 11.8 15.4 C10.9 16.8 11 18.2 11.6 19.4" stroke={i < n ? colors.card : ink.glass} strokeWidth={1.6} fill="none" strokeLinecap="round" />
          </G>
        </Svg>
      ))}
    </View>
  );
}

/**
 * Yatay kaydırılan sayfalar + altta nokta göstergesi.
 * bleed: sayfalar kenar boşluğuna taşar ki kartların gölgesi kaydırma alanında kesilmesin
 * (kesilince yuvarlak köşelerde gri kare izler kalıyordu).
 */
export function Pager({ pages, width: inner, bleed = 20 }: { pages: ReactNode[]; width: number; bleed?: number }) {
  const width = inner + bleed * 2;
  const [x] = useState(() => new Animated.Value(0));
  const [page, setPage] = useState(0);
  const scroller = useRef<ScrollViewInstance>(null);
  const n = pages.length;
  const loop = n > 1;
  const goTo = (p: number) => {
    const next = Math.max(0, Math.min(pages.length - 1, p));
    scroller.current?.scrollTo({ x: next * width, animated: true });
    setPage(next);
  };
  return (
    <View>
      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x } } }], { useNativeDriver: false })}
        // Sonsuz döngü: sonda ilk kartın bir kopyası var; ona varınca fark ettirmeden gerçek ilk karta geçilir
        onMomentumScrollEnd={(e) => {
          let p = Math.round(e.nativeEvent.contentOffset.x / width);
          if (loop && p >= n) {
            p = 0;
            scroller.current?.scrollTo({ x: 0, animated: false });
          }
          if (p !== page) {
            setPage(p);
            haptic.select();
          }
        }}
        style={{ width, marginHorizontal: -bleed }}
      >
        {(loop ? [...pages, pages[0]] : pages).map((p, i) => (
          <View key={i} style={{ width, paddingHorizontal: bleed, paddingTop: 6, paddingBottom: 24 }}>
            {p}
          </View>
        ))}
      </ScrollView>
      {pages.length > 1 ? (
      // Ekran okuyucu: "Sayfa 2 / 5"; yukarı/aşağı kaydırarak sayfa değişir
      <View
        style={styles.dots}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={tr.a11y.pager(page + 1, pages.length)}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => goTo(page + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
      >
        {pages.map((_, i) => {
          // İlk nokta sondaki kopya kartta da yanar (döngü geçişi kesintisiz görünsün)
          const ins = i === 0 && loop ? [-width, 0, width, (n - 1) * width, n * width, (n + 1) * width] : [(i - 1) * width, i * width, (i + 1) * width];
          const w = x.interpolate({ inputRange: ins, outputRange: ins.length === 6 ? [6, 18, 6, 6, 18, 6] : [6, 18, 6], extrapolate: 'clamp' });
          const o = x.interpolate({ inputRange: ins, outputRange: ins.length === 6 ? [0.3, 1, 0.3, 0.3, 1, 0.3] : [0.3, 1, 0.3], extrapolate: 'clamp' });
          return <Animated.View key={i} style={[styles.dot, { width: w, opacity: o }]} />;
        })}
      </View>
      ) : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  glassCard: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 16,
    marginTop: 10,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2, // Android gölgesi (iOS yok sayar)
  },
  rows: { justifyContent: 'space-evenly', gap: 6 },
  total: { ...type.footnote },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 24 },
  dot8: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.25 },
  rowName: { fontSize: 14, fontWeight: '600', color: colors.text, flex: 1 },
  rowValue: { fontSize: 17, fontFamily: fonts.display, color: colors.text },
  dots: { flexDirection: 'row', justifyContent: 'center', marginTop: -8, gap: 6 },
  dot: { height: 6, borderRadius: 3, backgroundColor: colors.text },
}));
