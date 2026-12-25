import { colors, isDark, themed } from '../theme';

/**
 * Grafik renkleri (hafta çubukları, puan bardağı, gidişat çizgisi). Kavrum tonlarıyla 5 basamaklı puan ölçeği
 * denendi: komşu tonlar ayırt edilemiyor (ΔE 7–12, sınır 15) ve kimi basamak bugünün kehribarıyla karışıyor;
 * bu yüzden çubuklar tek renk, değer yalnızca yükseklikte.
 */
export const ink = themed(() => ({
  /** Hafta çubukları (bugün hariç). */
  bar: isDark ? '#7D6653' : '#2B1A12',
  today: colors.accent,
  /** Gidişat çizgisi ve noktaları. */
  line: isDark ? '#B97A48' : '#2B1A12',
  /** Ortalama çizgisi: kartta ≥4.5:1. */
  average: colors.muted,
  /** Dolu çekirdek ve bardak camı. */
  bean: isDark ? '#B97A48' : '#2B1A12',
  glass: isDark ? '#857A6F' : '#8F867B',
  /** Puan bardağının katmanları: renk körlüğünde de ayrı; adları her zaman yanında yazar. */
  base: isDark ? '#8A6A56' : '#2B1A12',
  effort: isDark ? '#E9A04A' : '#D98B2B',
  discovery: isDark ? '#C9503D' : '#A33325',
  depth: isDark ? '#9CC096' : '#7FA277',
  other: isDark ? '#B8A998' : '#9E968C',
}));
