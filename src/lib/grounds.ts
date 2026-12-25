/**
 * Fincanın dibinde kalan telve, fincanın kimliğinden çizilir: aynı fincan hep aynı deseni verir, iki fincan birbirine benzemez.
 * Desen bir şey anlatmaz (bilgi değil, süs). Üstten görünüş; viewBox 0 0 200 200, merkez 100, iç yarıçap GROUNDS_R. Saf, testli.
 */
/** film: ince telve · mid: koyusu · channels: suyun açtığı porselen yollar · sludge: dipteki çamur · runs: kenara akan izler */
export type Grounds = { film: string; mid: string; channels: string; sludge: string; runs: string; specks: string };
export const GROUNDS_R = 78;

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  // Yalnız son harfi farklı kimlikler de bambaşka desen versin
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}
function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type P = [number, number];
const r1 = (n: number) => Math.round(n * 10) / 10;
const polar = (r: number, a: number): P => [100 + r * Math.cos(a), 100 + r * Math.sin(a)];
const pt = (p: P) => `${r1(p[0])} ${r1(p[1])}`;
/** Noktalardan geçen yumuşak kapalı eğri (orta noktalar üstünden). */
function smooth(ps: P[]): string {
  const mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const n = ps.length;
  return `M${pt(mid(ps[n - 1], ps[0]))}${ps.map((p, i) => ` Q${pt(p)} ${pt(mid(p, ps[(i + 1) % n]))}`).join('')} Z`;
}

export function groundsFor(id: string): Grounds {
  const rnd = random(hash(id));
  const between = (a: number, b: number) => a + rnd() * (b - a);
  const lean = between(0, Math.PI * 2); // fincan kapanırken telvenin aktığı yön
  const pull = between(0.15, 0.55);
  // Kenarı girintili leke: birkaç dalganın toplamı, akış yönünde daha geniş
  const blob = (base: number, rough: number) => {
    const w = [2, 3, 5, 8, 13].map((f) => ({ f, a: (rough * between(0.5, 1)) / Math.sqrt(f), p: between(0, 7) }));
    return (a: number) => {
      const wave = w.reduce((s, x) => s + x.a * Math.sin(x.f * a + x.p), 0);
      return Math.max(6, Math.min(GROUNDS_R - 2, base * (1 + pull * Math.cos(a - lean) + wave)));
    };
  };
  const ring = (r: (a: number) => number, n: number) => smooth(Array.from({ length: n }, (_, i) => polar(r((i / n) * Math.PI * 2), (i / n) * Math.PI * 2)));
  const filmR = blob(between(52, 62), 0.16);
  const midR = blob(between(36, 46), 0.2);
  const sludgeR = blob(between(17, 25), 0.16);

  // Ucuna doğru incelen, hafifçe kıvrılan iz; ucunda damla
  const trail = (a0: number, from: number, to: number, w: number, bend: number): string => {
    const p = between(0, 6);
    const left: P[] = [];
    const right: P[] = [];
    const steps = 9;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const r = from + (to - from) * t;
      const a = a0 + bend * t * t + 0.035 * Math.sin(t * 7 + p);
      const half = w * (t < 0.8 ? 1.4 - 1.2 * t : 0.44 + 0.4 * Math.sin(((t - 0.8) / 0.2) * Math.PI)) * 0.5;
      left.push(polar(r, a - half / r));
      right.unshift(polar(r, a + half / r));
    }
    return smooth([...left, polar(to + 1.5, a0 + bend), ...right]);
  };
  const towards = (spread: number, share: number) => (rnd() < share ? lean + between(-spread, spread) : between(0, Math.PI * 2));
  // Fincan kapanınca su telvenin içinden kendine yol açar: açık renkli dallar
  const channels: string[] = [];
  for (let i = Math.round(between(15, 24)); i > 0; i--) {
    const a0 = between(0, Math.PI * 2);
    const from = sludgeR(a0) * between(0.7, 1.5);
    const to = Math.min(GROUNDS_R - 6, from + between(16, 44));
    const w = between(1.2, 5);
    const bend = between(-0.22, 0.22);
    channels.push(trail(a0, from, to, w, bend));
    if (rnd() < 0.55) channels.push(trail(a0 + bend * 0.2, from + (to - from) * 0.4, Math.min(GROUNDS_R - 6, to + between(-6, 8)), w * 0.6, bend + (bend > 0 ? 0.24 : -0.24)));
  }
  const runs: string[] = [];
  for (let i = Math.round(between(10, 18)); i > 0; i--) {
    const a0 = towards(1.2, 0.6);
    const from = midR(a0) * 0.9;
    runs.push(trail(a0, from, Math.min(GROUNDS_R - 4, from + between(18, 46)), between(1.6, 4.4), between(-0.14, 0.14)));
  }

  const specks: string[] = [];
  for (let i = 0; i < 90; i++) {
    const a = rnd() < 0.55 ? lean + between(-1.4, 1.4) : between(0, Math.PI * 2);
    const r = Math.min(GROUNDS_R - 4, filmR(a) * between(0.55, 1.45));
    const s = r1(between(0.3, 0.75) + (rnd() < 0.12 ? 0.8 : 0));
    const [x, y] = polar(r, a);
    specks.push(`M${r1(x - s)} ${r1(y)} a${s} ${s} 0 1 0 ${r1(2 * s)} 0 a${s} ${s} 0 1 0 ${r1(-2 * s)} 0 Z`);
  }
  return { film: ring(filmR, 56), mid: ring(midR, 48), channels: channels.join(' '), sludge: ring(sludgeR, 40), runs: runs.join(' '), specks: specks.join(' ') };
}
