import { describe, expect, it } from 'vitest';
import { COLOR_GRID, findCoffeeColor, hexToLab, labToHex } from './coffeeColor';

const S = COLOR_GRID;
type RGB = [number, number, number];
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
const dE = (a: string, b: string) => Math.hypot(...hexToLab(a).map((v, i) => v - hexToLab(b)[i]));
/** Yalnız ton farkı (parlaklık hariç) */
const dHue = (a: string, b: string) => Math.hypot(...hexToLab(a).map((v, i) => (i ? v - hexToLab(b)[i] : 0)));
function noise(seed: number) {
  let s = seed;
  return () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff - 0.5) * 2;
}

type Scene = { coffee?: string; cup?: string; saucer?: string; table?: string; cx?: number; cy?: number; r?: number; tilt?: number; light?: RGB; foam?: number; hand?: boolean };
/** Masa, tabak, fincan, kahve (isteğe bağlı köpük ve el); ışık rengiyle çarpılmış, hafif gürültülü. */
function draw({ coffee, cup = '#f2efea', saucer, table = '#8a5a35', cx = 0.5, cy = 0.5, r = 0.24, tilt = 0.8, light = [1, 1, 1], foam = 0, hand }: Scene, seed = 7) {
  const rnd = noise(seed);
  const out = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const d = Math.hypot((x + 0.5) / S - cx, ((y + 0.5) / S - cy) / tilt);
      let c = rgb(table);
      if (hand && x < S * 0.2 && y > S * 0.4) c = rgb('#c98f6b');
      if (saucer && d < r * 1.8) c = rgb(saucer);
      if (d < r * 1.2) c = rgb(cup);
      if (coffee && d < r) c = rgb(coffee);
      if (coffee && d < r * foam) c = rgb('#ecdcc4');
      const g = rnd() * 5;
      for (let k = 0; k < 3; k++) out[(y * S + x) * 4 + k] = Math.max(0, Math.min(255, c[k] * light[k] + g));
      out[(y * S + x) * 4 + 3] = 255;
    }
  return out;
}

const COFFEES = { sade: '#1c120c', filtre: '#3a2014', americano: '#4a2c1a', turk: '#5b3a22', espresso: '#7a4a24', cortado: '#9a6a42', latte: '#b58a60' };

describe('findCoffeeColor', () => {
  it('bilinen kahve renklerini bulur (masa, tabak, el, konum, eğim değişse de)', () => {
    const scenes: Omit<Scene, 'coffee'>[] = [
      {},
      { saucer: '#ffffff', table: '#d9cbb8' },
      { hand: true, table: '#3b3a3d', tilt: 1 },
      { cx: 0.38, cy: 0.6, r: 0.18, tilt: 0.55, table: '#cfd3d6' },
      { cup: '#4f8f86', saucer: '#4f8f86', table: '#8a5a35' }, // renkli fincan
      { r: 0.36, tilt: 0.9, foam: 0.5 },
    ];
    let right = 0;
    let wrong = 0;
    for (const hex of Object.values(COFFEES))
      scenes.forEach((s, i) => {
        const got = findCoffeeColor(draw({ ...s, coffee: hex }, i + 1), S);
        if (got && dE(got.hex, hex) < 10) right++;
        else if (got) { wrong++; }
      });
    // 42 sahne; bulunamayan ikisi "emin değil"
    expect(wrong).toBe(0);
    expect(right).toBeGreaterThanOrEqual(40);
  });

  it('sarı ve mavi ışığı azaltır: renk, düzeltilmemiş hâlinden gerçeğe daha yakındır', () => {
    let found = 0;
    for (const light of [[1, 0.86, 0.66], [0.85, 0.93, 1]] as RGB[])
      for (const hex of [COFFEES.espresso, COFFEES.cortado, COFFEES.latte]) {
        const got = findCoffeeColor(draw({ coffee: hex, light }), S);
        if (!got) continue;
        found++;
        const raw = `#${rgb(hex).map((v, i) => Math.round(v * light[i]).toString(16).padStart(2, '0')).join('')}`;
        expect(dHue(got.hex, hex)).toBeLessThan(dHue(raw, hex));
        expect(dE(got.hex, hex)).toBeLessThan(16);
      }
    expect(found).toBeGreaterThanOrEqual(5); // biri sarı ışıkta "emin değil"
  });

  it('kahve yoksa ya da emin değilse renk uydurmaz', () => {
    expect(findCoffeeColor(draw({}), S)).toBeNull(); // boş fincan
    expect(findCoffeeColor(draw({ coffee: '#7fa04a' }), S)).toBeNull(); // matcha
    expect(findCoffeeColor(draw({ coffee: '#2f6fb0' }), S)).toBeNull();
    for (const flat of ['#8a5a35', '#000000', '#ffffff', '#c98f6b']) expect(findCoffeeColor(draw({ table: flat, cup: flat }), S)).toBeNull(); // yalnız masa / karanlık / ten
    const rnd = noise(3);
    expect(findCoffeeColor(Uint8Array.from({ length: S * S * 4 }, () => 128 + rnd() * 127), S)).toBeNull();
  });

  it('Lab dönüşümü geri dönüşlü', () => {
    for (const h of [...Object.values(COFFEES), '#ffffff', '#000000']) expect(labToHex(hexToLab(h))).toBe(h);
  });
});
