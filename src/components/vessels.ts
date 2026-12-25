import type { Method } from '../lib/types';

/**
 * Her yöntemin kendi kabı (viewBox 100): yalnız ölçü ve yol, renk yok. Çizen: coffee.tsx.
 * hw: verilen yükseklikte kabın yarı genişliği. Kahvenin şekli kabın kendi kenarından çıkar (kırpma yok).
 */
export type Vessel = { top: number; bottom: number; cx: number; full: number; band: number; into?: number; hw: (y: number) => number };

const r1 = (n: number) => Math.round(n * 10) / 10;
/** Yuvarlak dip: son `rad` birimde duvarın içeri çekilme payı */
const curve = (y: number, b: number, rad: number) => (y > b - rad ? rad - Math.sqrt(Math.max(0, rad * rad - (y - b + rad) ** 2)) : 0);

// full: puan 100 iken kahvenin ağızdan ne kadar aşağıda kaldığı; band: kehribar çizginin kalınlığı; into: dökülen kahvenin girdiği yer kabın kendisi değilse (demlik)
export const VESSELS: Record<Method, Vessel> = {
  espresso: { top: 47, bottom: 82, cx: 47, full: 4, band: 5, hw: (y) => 22 - (y - 47) * 0.1 - curve(y, 82, 8) },
  // Küçük fincan: ağzı geniş, dibi dar, ayaklı
  turkish: { top: 48, bottom: 79, cx: 47, full: 4, band: 3.5, hw: (y) => 19.5 * Math.sqrt(Math.max(0, 1 - ((y - 48) / 38) ** 2.4)) - curve(y, 79, 3) },
  // Demlik altındaki sürahi: dar boyun, düz gövde
  filter: { into: 24, top: 43, bottom: 82, cx: 48, full: 7, band: 3.5, hw: (y) => 15 + 11 * Math.sin((Math.min(1, (y - 43) / 17) * Math.PI) / 2) - curve(y, 82, 6) },
  milk: { top: 23, bottom: 82, cx: 50, full: 4, band: 3.5, hw: (y) => 21 - (y - 23) * 0.09 - curve(y, 82, 6) },
  coldbrew: { top: 27, bottom: 82, cx: 50, full: 4, band: 3.5, hw: (y) => 21 - (y - 27) * 0.09 - curve(y, 82, 6) },
};

/** Tanınmayan yöntem (ör. yeni sürümden gelen kayıt) kapsızdır: ortak kupa çizilir. */
export function vesselOf(method: string | null | undefined): Method | null {
  return method && Object.prototype.hasOwnProperty.call(VESSELS, method) ? (method as Method) : null;
}

/** Kahvenin üst çizgisi: 0 → dipte ince bir katman, 1 → ağza yakın. Kupadaki mantığın aynısı. */
export function levelY(v: Vessel, level: number) {
  const low = v.bottom - 6;
  return low - Math.max(0, Math.min(1, level)) * (low - v.top - v.full);
}

/** Kabın a ile b yükseklikleri arasında kalan dilimi. */
export function slice(v: Vessel, a: number, b: number) {
  const to = Math.min(b, v.bottom);
  const ys: number[] = [];
  for (let y = a; y < to - 0.05; y += y > v.bottom - 2 ? 0.4 : 1) ys.push(y);
  ys.push(to);
  const left = ys.map((y) => `${r1(v.cx - v.hw(y))} ${r1(y)}`);
  const right = ys.reverse().map((y) => `${r1(v.cx + v.hw(y))} ${r1(y)}`);
  return `M${left.join('L')}L${right.join('L')}Z`;
}

const bodies = {} as Record<Method, string>;
export const bodyPath = (m: Method) => (bodies[m] ??= slice(VESSELS[m], VESSELS[m].top, VESSELS[m].bottom));
