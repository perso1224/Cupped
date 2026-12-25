// "Dök, halkalan, mühürle": yeni fincan ekranının tek hareketi. Bütün parçalar tek saatten (ms) türetilir;
// saat arayüz iş parçacığında (native driver) akar, burada yalnız çizelge vardır.

/** Zaman çizelgesi (ms). */
export const SEAL = {
  pour: [80, 680],
  rings: [680, 750, 820], // her halka 340 ms sürer
  ringMs: 340,
  steam: [760, 960],
  stamp: [860, 1040],
  end: 1220,
} as const;

/** CSS cubic-bezier: x (zaman) verilince y. Native çizelge eğri tanımaz; örneklenip doğru parçalarıyla verilir. */
export function bezier(x1: number, y1: number, x2: number, y2: number) {
  const at = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (at(x1, x2, mid) < x) lo = mid;
      else hi = mid;
    }
    return at(y1, y2, (lo + hi) / 2);
  };
}
export const POUR_EASE = bezier(0.45, 0, 0.55, 1);
export const RING_EASE = bezier(0.22, 1, 0.36, 1);
export const FALL_EASE = bezier(0.5, 0, 0.9, 0.4);

/** [t0, t1] arasını `n` parçaya böler: f(0..1) değerleri. */
export function sampled(t0: number, t1: number, f: (p: number) => number, n = 16) {
  const steps = Array.from({ length: n + 1 }, (_, i) => i / n);
  return { inputRange: steps.map((p) => t0 + p * (t1 - t0)), outputRange: steps.map(f), extrapolate: 'clamp' as const };
}

/** Sayarken gösterilecek ara sayılar (ilk ve son dahil, en fazla `max` adım). */
export function countSteps(from: number, to: number, max = 20): number[] {
  const n = Math.min(Math.abs(to - from), max);
  return n ? Array.from({ length: n + 1 }, (_, i) => Math.round(from + ((to - from) * i) / n)) : [to];
}

/** Sayı şeridinin kayması: her sayı kendi aralığında durur, sonra tek adımda sonrakine geçer. */
export function reelSteps(count: number, height: number) {
  const inputRange = [0];
  const outputRange = [0];
  const n = count - 1;
  for (let i = 1; i <= n; i++) {
    const at = (i - 0.5) / n;
    inputRange.push(at - 1e-6, at); // aralık çok dar: iki sayının arasında kalan bir kare görünmesin
    outputRange.push(-(i - 1) * height, -i * height);
  }
  inputRange.push(1);
  outputRange.push(-n * height);
  return { inputRange, outputRange, extrapolate: 'clamp' as const };
}

/**
 * Kahvenin döküldüğü kabın ölçüleri (viewBox 100). Verilmezse ortak kupa.
 * hw: verilen yükseklikte iç yarı genişlik; into: akışın girdiği yer kahvenin üstü değilse (ör. demlik).
 */
export type PourVessel = { cx: number; top: number; bottom: number; full: number; band: number; low?: number; into?: number; hw: (y: number) => number };

/** Ortak kupa (coffee.tsx'teki çizim): düz duvar y=74'e kadar, sonra yuvarlak dip. */
export const MUG: PourVessel = {
  cx: 50,
  top: 32,
  bottom: 82,
  full: 2,
  band: 3.5,
  low: 72,
  hw: (y) => 28 - (5 * (Math.min(y, 74) - 32)) / 42 - (y > 74 ? 9 * (1 - Math.sqrt(Math.max(0, 1 - ((y - 74) / 8) ** 2))) : 0),
};

/** Puan doluluğunda kahvenin üst çizgisi (göstergeyle aynı hesap). */
export function surfaceY(v: PourVessel, fraction: number) {
  const low = v.low ?? v.bottom - 6;
  return low - Math.max(0, Math.min(1, fraction)) * (low - v.top - v.full);
}
