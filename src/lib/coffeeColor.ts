/**
 * Fincan fotoğrafından kahve yüzeyinin rengi (saf, testli; internet ve yapay zekâ modeli yok).
 * Fotoğrafı okuyan ve saklayan kısım cupColors.ts'te.
 *
 * Fikir: kahve, kendisinden AÇIK bir kenarla (fincanın iç yüzü) çevrili, kahverengi-siyah, yuvarlak bir lekedir. Yandan
 * bakınca yuvarlak basık bir elips olur. Bu yüzden renk tek başına yetmez: ahşap masa, el ve çekirdek de kahverengidir
 * ama çevrelerinde açık renkli bir halka yoktur. Emin olunamazsa null döner; renk uydurulmaz.
 */

/** Küçük kare ızgaranın kenarı (piksel). */
export const COLOR_GRID = 64;

export type CoffeeColor = {
  /** Kahve yüzeyinin rengi (#rrggbb), beyaz dengesi hafifçe düzeltilmiş */
  hex: string;
  /** 0-1 */
  confidence: number;
  /** Bulunan elips, karenin kenarına oranla (0-1); yalnız ölçüm ve testler için */
  area: { cx: number; cy: number; rx: number; ry: number };
};

export type Lab = [number, number, number];

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => toLinear(i / 255));
const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);

/** Doğrusal RGB (0-1) → Lab (D65) */
function linToLab(r: number, g: number, b: number): Lab {
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

export function hexToLab(hex: string): Lab {
  const n = parseInt(hex.slice(1), 16);
  return linToLab(LINEAR[(n >> 16) & 255], LINEAR[(n >> 8) & 255], LINEAR[n & 255]);
}

export function labToHex([L, a, b]: Lab): string {
  const y = (L + 16) / 116;
  const inv = (t: number) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787);
  const X = inv(y + a / 500) * 0.95047;
  const Y = inv(y);
  const Z = inv(y - b / 200) * 1.08883;
  const ch = (v: number) => {
    const s = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
    return Math.round(Math.min(1, Math.max(0, s)) * 255).toString(16).padStart(2, '0');
  };
  return `#${ch(3.2406 * X - 1.5372 * Y - 0.4986 * Z)}${ch(-0.9689 * X + 1.8758 * Y + 0.0415 * Z)}${ch(0.0557 * X - 0.204 * Y + 1.057 * Z)}`;
}

const NONE = 0;
const COFFEE = 1;
const FOAM = 2;

/** Bir pikselin rengi kahve olabilir mi: kahverengi (sütlüden koyuya), siyaha yakın sade kahve ya da süt köpüğü (fotoğrafın beyazına göre). */
function classify(L: number, a: number, b: number, whiteL: number): number {
  const chroma = Math.hypot(a, b);
  const hue = (Math.atan2(b, a) * 180) / Math.PI;
  // Kırmızı ve lacivert fincan gövdesi
  if ((chroma > 24 && hue < 30) || (L > 10 && L < 20 && b < -6)) return NONE;
  // Sade kahve gökyüzünü ve pencereyi yansıtır: çok koyuysa hafif mavimsi de olabilir
  if (L < 20 || (L < whiteL * 0.32 && chroma < 7)) return chroma < 14 || (a > 0 && b > 0) ? COFFEE : NONE;
  // Açık ve soluk ise kahve değil, gölgedeki krem fincan ya da köpük
  if (L < 82 && chroma >= Math.min(17, Math.max(L < 32 ? 5 : 9, 9 + (L / whiteL - 0.5) * 60)) && chroma < 78 && hue > (chroma > 45 ? 44 : 12) && hue < 88) return COFFEE;
  return L > Math.max(38, whiteL * 0.72) && chroma < 26 && b > -8 && a > -7 ? FOAM : NONE;
}

const median = (v: number[]) => [...v].sort((x, y) => x - y)[v.length >> 1];
const unit = (n: number) => Array.from({ length: n }, (_, i) => [Math.cos((i * 2 * Math.PI) / n), Math.sin((i * 2 * Math.PI) / n)]);

const RIM = unit(20);
const INSIDE = [[0, 0], ...unit(6).map(([x, y]) => [x * 0.4, y * 0.4]), ...unit(14).map(([x, y]) => [x * 0.8, y * 0.8])];
const RADII = [0.13, 0.17, 0.22, 0.28, 0.35, 0.43, 0.52];
const ASPECTS = [1, 0.8, 0.6, 0.42];
// Kahve ile süt (desen) arasındaki açıklık farkı bundan büyükse koyu yarı alınır
const SPLIT = 28;
const MIN_CONFIDENCE = 0.45;

/**
 * Arama parçalara bölünmüştür: her `yield`de çağıran ekrana sıra verebilir (cupColors.ts), tek uzun iş ekranı dondurmaz.
 * @param rgba size×size piksellik kare fotoğraf (RGBA)
 */
export function* coffeeColorSteps(rgba: ArrayLike<number>, size: number): Generator<void, CoffeeColor | null> {
  const n = size * size;
  // 1) Işık: en parlak, renksize yakın pikseller (fincan, tabak) beyaz kabul edilir; sarı lamba ışığı yarı yarıya düzeltilir.
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) lum[i] = 0.2126 * LINEAR[rgba[i * 4]] + 0.7152 * LINEAR[rgba[i * 4 + 1]] + 0.0722 * LINEAR[rgba[i * 4 + 2]];
  const cut = Float32Array.from(lum).sort()[Math.floor(n * 0.93)];
  const white = [0, 0, 0];
  for (let i = 0; i < n; i++) if (lum[i] >= cut) for (let c = 0; c < 3; c++) white[c] += LINEAR[rgba[i * 4 + c]];
  const mean = (white[0] + white[1] + white[2]) / 3;
  // Parlak yer yoksa (karanlık fotoğraf) düzeltilmez; düzeltme sınırlıdır ki krem köpük beyaz sanılıp renk kaymasın
  // Lamba ve gün ışığı kırmızı-mavi ekseninde kayar; yeşili öne çıkan parlaklık ışık değil, renkli fincandır
  const notLight = white[1] > Math.max(white[0], white[2]) * 1.03;
  const gain = white.map((w) => (notLight || cut < 0.12 || w <= 0 ? 1 : Math.min(1.35, Math.max(0.78, (mean / w) ** 0.5))));

  const L = new Float32Array(n);
  const A = new Float32Array(n);
  const B = new Float32Array(n);
  const chroma = new Float32Array(n);
  const kind = new Uint8Array(n);
  const whiteL = 116 * f(cut) - 16;
  let coffeePixels = 0;
  for (let i = 0; i < n; i++) {
    const [l, a, b] = linToLab(LINEAR[rgba[i * 4]] * gain[0], LINEAR[rgba[i * 4 + 1]] * gain[1], LINEAR[rgba[i * 4 + 2]] * gain[2]);
    L[i] = l;
    A[i] = a;
    B[i] = b;
    chroma[i] = Math.hypot(a, b);
    kind[i] = classify(l, a, b, whiteL);
    if (kind[i] === COFFEE) coffeePixels++;
  }
  if (coffeePixels < n * 0.015) return null;

  // 2) Fincan ağzı: içi kahve renginde, kenarının hemen dışı daha açık olan elips
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= size || y >= size ? -1 : (y | 0) * size + (x | 0));
  type Area = CoffeeColor['area'];
  // Toplam tabloları: elipsin içindeki kutuda kahve ve yabancı piksel oranı dört okumayla bulunur; adayların çoğu burada elenir
  const w = size + 1;
  const sumCoffee = new Uint16Array(w * w);
  const sumOther = new Uint16Array(w * w);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const k = kind[y * size + x];
      const j = (y + 1) * w + x + 1;
      sumCoffee[j] = sumCoffee[j - 1] + sumCoffee[j - w] - sumCoffee[j - w - 1] + (k === COFFEE ? 1 : 0);
      sumOther[j] = sumOther[j - 1] + sumOther[j - w] - sumOther[j - w - 1] + (k === NONE ? 1 : 0);
    }
  }
  const clamp = (v: number) => Math.max(0, Math.min(size, Math.round(v)));
  const plausible = (a: Area): boolean => {
    const x0 = clamp((a.cx - a.rx * 0.65) * size);
    const x1 = clamp((a.cx + a.rx * 0.65) * size);
    const y0 = clamp((a.cy - a.ry * 0.65) * size);
    const y1 = clamp((a.cy + a.ry * 0.65) * size);
    const n = (x1 - x0) * (y1 - y0);
    const sum = (t: Uint16Array) => t[y1 * w + x1] - t[y0 * w + x1] - t[y1 * w + x0] + t[y0 * w + x0];
    return n > 0 && sum(sumOther) <= n * 0.2 && sum(sumCoffee) >= n * 0.22;
  };
  const scoreAt = ({ cx: ox, cy: oy, rx: r, ry: q }: Area): number => {
    const cx = ox * size;
    const cy = oy * size;
    const rx = r * size;
    const ry = q * size;
    let coffee = 0;
    let bad = 0;
    let seen = 0;
    for (const [ux, uy] of INSIDE) {
      const i = at(cx + ux * rx, cy + uy * ry);
      if (i < 0) continue;
      seen++;
      if (kind[i] === COFFEE) coffee++;
      else if (kind[i] === NONE && ++bad > 3) return 0;
    }
    if (seen < 17 || coffee < seen * 0.3) return 0;
    let known = 0;
    let rim = 0;
    let strength = 0;
    for (const [ux, uy] of RIM) {
      const inner = at(cx + ux * rx * 0.86, cy + uy * ry * 0.86);
      // Kare dışı ya da kenara değen köpük: kenar görülemez, sayılmaz
      if (inner < 0 || kind[inner] === FOAM) continue;
      known++;
      if (kind[inner] === NONE) continue;
      let up = 0;
      for (const k of [1.06, 1.12, 1.19, 1.28]) {
        const o = at(cx + ux * rx * k, cy + uy * ry * k);
        // Kenar fincan olmalı: açık ve kahveden daha renksiz (ahşap ya da ten değil)
        if (o >= 0 && (chroma[o] < 24 || chroma[o] < chroma[inner] * 0.7)) up = Math.max(up, L[o] - L[inner]);
      }
      if (up > 9) {
        rim++;
        strength += Math.min(1, up / 30);
        continue;
      }
      // Renkli fincan (yeşil, mavi): kenar daha açık olmasa da kahve renginde değildir; yarım sayılır
      const o = at(cx + ux * rx * 1.19, cy + uy * ry * 1.19);
      if (o >= 0 && kind[o] === NONE && Math.hypot(A[o] - A[inner], B[o] - B[inner]) > 18) rim += 0.6;
    }
    if (known < 11 || rim < known * 0.6) return 0;
    const off = Math.hypot(ox - 0.5, (oy - 0.45) * (oy > 0.45 ? 1.5 : 1)); // kahve yüzeyi ortada ya da üstte; altta tabak olur
    return (rim / known) * 0.55 + (strength / known) * 0.2 + (coffee / seen) * 0.12 + Math.sqrt(r * q) * 0.5 - off * 0.25 - bad * 0.03 - (RIM.length - known) * 0.008;
  };

  let best: Area | null = null;
  let bestScore = 0;
  for (const r of RADII) {
    yield;
    let top: Area | null = null;
    let topScore = 0;
    const consider = (area: Area) => {
      if (area.ry < 0.055 || !plausible(area)) return;
      const s = scoreAt(area);
      if (s > topScore) {
        topScore = s;
        top = area;
      }
    };
    const grid = Math.max(0.04, r * 0.18); // büyük elipste seyrek adım yeter
    for (const aspect of ASPECTS)
      for (let cy = 0.16; cy <= 0.8; cy += grid) for (let cx = 0.16; cx <= 0.85; cx += grid) consider({ cx, cy, rx: r, ry: r * aspect });
    // Kaba tarama elipsi tam oturtmaz (ince fincan kenarını kaçırır): her boyun en iyisi çevresinde küçük adımlarla iyileştirilir
    for (const step of [0.02, 0.012]) {
      const c = top as Area | null;
      if (!c) break;
      for (const dx of [-step, 0, step])
        for (const dy of [-step, 0, step]) for (const kx of [0.93, 1, 1.07]) for (const ky of [0.9, 1, 1.1]) consider({ cx: c.cx + dx, cy: c.cy + dy, rx: c.rx * kx, ry: c.ry * ky });
    }
    if (topScore > bestScore) {
      bestScore = topScore;
      best = top;
    }
  }
  if (!best) return null;
  const { cx, cy, rx, ry } = best;

  // 3) Renk: elipsin içindeki kahve piksellerinin ortancası (köpük deseni ve parlamalar dışarıda)
  const ls: number[] = [];
  const as: number[] = [];
  const bs: number[] = [];
  let rough = 0;
  let inside = 0;
  for (let y = 0; y < size - 1; y++) {
    for (let x = 0; x < size - 1; x++) {
      if (((x + 0.5) / size - cx) ** 2 / rx ** 2 + ((y + 0.5) / size - cy) ** 2 / ry ** 2 > 0.85) continue;
      const i = y * size + x;
      inside++;
      rough += Math.abs(L[i] - L[i + 1]) + Math.abs(L[i] - L[i + size]);
      if (kind[i] !== COFFEE) continue;
      ls.push(L[i]);
      as.push(A[i]);
      bs.push(B[i]);
    }
  }
  if (ls.length < 12) return null;
  // Çekirdek dolu fincan, dokulu kumaş: komşu pikseller sürekli zıplar
  const texture = rough / (inside * 2);
  const confidence = Math.max(0, Math.min(1, (bestScore - 0.5) / 0.4 - Math.max(0, texture - 7) * 0.12));
  const sl = [...ls].sort((x, y) => x - y);
  const spread = sl[Math.floor(sl.length * 0.85)] - sl[Math.floor(sl.length * 0.15)];
  // Yanlışların toplandığı durumlarda daha emin olmak gerekir (190 gerçek fincan fotoğrafıyla ayarlandı)
  let need = MIN_CONFIDENCE;
  if (Math.abs(cx - 0.5) > 0.2) need = 0.6; // kenarda
  if (cy > 0.62) need = 0.7; // altta: çoğu zaman tabak ya da gölge
  if (spread > 33) need = 0.75; // içi tek renk değil: fincanın gövdesi karışmış olabilir
  if (median(ls) < 14) need = 0.87; // siyaha yakın: gölge, koyu masa, siyah fincan
  if (confidence < need || (spread > 46 && confidence < 0.9)) return null;
  // Kahve ile süt karışmışsa (desen) ya da elips fincanın gövdesine taşmışsa koyu yarı alınır: kahvenin kendi tonu
  if (spread > SPLIT) {
    const mid = median([...ls]);
    const keep = ls.map((l) => l <= mid);
    for (const v of [as, bs, ls]) v.splice(0, v.length, ...v.filter((_, i) => keep[i]));
  }
  return { hex: labToHex([median(ls), median(as), median(bs)]), confidence, area: best };
}

/** Tek seferde (testler ve ölçüm için). */
export function findCoffeeColor(rgba: ArrayLike<number>, size: number): CoffeeColor | null {
  const steps = coffeeColorSteps(rgba, size);
  for (;;) {
    const s = steps.next();
    if (s.done) return s.value;
  }
}
