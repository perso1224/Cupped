import type { Method } from '../lib/types';
import { isDark, themed } from '../theme';

/**
 * Her yöntemin rengi (Yöntemler sayfasındaki simge kutusu). Yalnızca marka ailesi: kehribar, kavrum,
 * adaçayı, karamel, vişne. Simgeler `components/Glyph` içinde (METHOD_GLYPH).
 */
export const METHOD_INK: Record<Method, string> = themed(() => ({
  espresso: isDark ? '#C08A62' : '#2B1A12',
  filter: '#D98B2B',
  coldbrew: isDark ? '#8FB08A' : '#5E7D5A',
  milk: isDark ? '#C98E5E' : '#A0673A',
  turkish: isDark ? '#D6705C' : '#B5402F',
}));
