import { hexToLab, labToHex, type Lab } from './coffeeColor';

/** Renk posterinin çizimi (saf, testli): her fincan bir yay, ilk fincan ortadaki nokta. Birimler: yarıçap 1 olan daire. */

export type Ring = { r: number; width: number };
export type Arc = Ring & { color: string; from: number; to: number };
export type Rings = { dot: { r: number; color: string } | null; arcs: Arc[]; /** Boş kalan halkalar (soluk çizilir) */ empty: Ring[] };

/** Bundan çok fincanda ardışık fincanlar eşit gruplarla birleşir: yaylar 1080 piksellik görselde seçilebilir kalsın. */
export const MAX_ARCS = 500;

/** Ardışık renkleri en çok `max` gruba indirir (ortalama, Lab uzayında: gözün gördüğü orta renk). */
export function mergeColors(colors: readonly string[], max: number): string[] {
  if (colors.length <= max) return [...colors];
  return Array.from({ length: max }, (_, g) => {
    const part = colors.slice(Math.floor((g * colors.length) / max), Math.floor(((g + 1) * colors.length) / max)).map(hexToLab);
    return labToHex([0, 1, 2].map((c) => part.reduce((s, x) => s + x[c], 0) / part.length) as Lab);
  });
}

/**
 * Logodaki gibi ortada nokta, çevresinde halkalar. Az fincanda en az üç halka vardır (logo); dolmayanlar soluk kalır.
 * Çok fincanda halkalar yaylara bölünür; her halkadaki yay sayısı çevresiyle orantılıdır, böylece yaylar birbirine yakın boydadır.
 */
export function ringLayout(input: readonly string[]): Rings {
  const colors = mergeColors(input, MAX_ARCS);
  const rest = colors.length - 1;
  const count = Math.max(3, Math.round(Math.sqrt(Math.max(0, rest) / 1.05)));
  const pitch = 1 / (count + 0.46);
  const width = pitch * 0.72;
  const ring = (k: number): Ring => ({ r: (k + 0.1) * pitch, width });

  const per = Array.from({ length: count }, () => 0);
  if (rest <= count) for (let k = 0; k < rest; k++) per[k] = 1;
  else {
    // Orantılı paylaştırma; kümülatif yuvarlama toplamı tam tutar
    const total = (count * (count + 1)) / 2;
    let sum = 0;
    let given = 0;
    for (let k = 0; k < count; k++) {
      sum += k + 1;
      const upTo = Math.round((rest * sum) / total);
      per[k] = Math.max(1, upTo - given);
      given += per[k];
    }
    per[count - 1] += rest - given;
  }

  const arcs: Arc[] = [];
  const empty: Ring[] = [];
  let next = 1;
  per.forEach((m, k) => {
    const g = ring(k + 1);
    if (m <= 0) {
      empty.push(g);
      return;
    }
    // Yay araları halka araları kadar; her halka altın açıyla döner ki aralar üst üste gelip çizgi olmasın
    const gap = m === 1 ? 0 : (pitch * 0.28) / g.r;
    const start = -Math.PI / 2 + k * 2.39996;
    for (let i = 0; i < m; i++) {
      const step = (2 * Math.PI) / m;
      arcs.push({ ...g, color: colors[next++], from: start + i * step + gap / 2, to: start + (i + 1) * step - gap / 2 });
    }
  });
  return { dot: colors.length ? { r: pitch * 0.5, color: colors[0] } : null, arcs, empty };
}
