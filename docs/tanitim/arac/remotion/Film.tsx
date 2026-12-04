import React, { useEffect, useState } from 'react';
import { AbsoluteFill, Audio, Img, continueRender, delayRender, spring, staticFile, useCurrentFrame, useVideoConfig, Easing } from 'remotion';
import marks from './heroMarks.json';

// Cupped lansman filmi — 24 sn, 720 kare, 30 fps, 1080x1920.
// İlke: tek fikir, düz zemin, ekranda aynı anda tek cümle, her cümle okunacak kadar kalır, sert kesmeler.
const INK = '#2B1A12', DARK = '#15110E', CREAM = '#F6E6D1', PAPER = '#F7F2EB', AMBER = '#D98B2B', AMBER_T = '#E9A75A', AMBER_D = '#B86E1E', MUTED = '#6B5446';
const SERIF = 'Fraunces', SANS = 'Inter, sans-serif';
const CUP = { x: 540, y: 1150, r: 230 };

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ez = (f: number, a: number, b: number, e = Easing.out(Easing.cubic)) => e(clamp((f - a) / (b - a)));
const inOut = (f: number, a: number, b: number) => Easing.bezier(0.65, 0, 0.35, 1)(clamp((f - a) / (b - a)));

function useFonts() {
  const [h] = useState(() => delayRender('fonts'));
  useEffect(() => {
    const list = [
      new FontFace(SERIF, `url(${staticFile('Fraunces_700Bold.ttf')})`, { weight: '700' }),
      new FontFace(SERIF, `url(${staticFile('Fraunces_800ExtraBold.ttf')})`, { weight: '800' }),
      new FontFace(SERIF, `url(${staticFile('Fraunces_800ExtraBold_Italic.ttf')})`, { weight: '800', style: 'italic' }),
    ];
    Promise.all(list.map((x) => x.load())).then((fs) => { fs.forEach((x) => document.fonts.add(x)); continueRender(h); });
  }, [h]);
}

const Bg: React.FC<{ dark?: boolean }> = ({ dark }) => (
  <AbsoluteFill style={{ background: dark ? DARK : PAPER }}>
    <Img src={staticFile('grain.png')} style={{ position: 'absolute', width: 1080, height: 1920, opacity: dark ? 0.35 : 0.5 }} />
  </AbsoluteFill>
);

// Ortalanmış başlık: kelimeler 2 kare arayla yumuşak girer, satır bütün olarak söner.
type Wd = { t: string; c?: string; i?: boolean } | '/';
const parse = (s: string, st: Record<string, { c?: string; i?: boolean }> = {}): Wd[] => s.split(' ').map((t) => (t === '/' ? '/' : { t, ...(st[t] ?? {}) }));
const Title: React.FC<{ w: Wd[]; at: number; out: number; top: number; size: number; color: string; weight?: number }> = ({ w, at, out, top, size, color, weight = 800 }) => {
  const f = useCurrentFrame();
  if (f < at || f > out + 8) return null;
  const fade = 1 - ez(f, out, out + 8);
  let k = -1;
  return (
    <div style={{ position: 'absolute', left: 60, right: 60, top, textAlign: 'center', fontFamily: SERIF, fontWeight: weight, fontSize: size, lineHeight: 1.1, letterSpacing: -1, color, opacity: fade }}>
      {w.map((x, j) => {
        if (x === '/') return <br key={j} />;
        k++;
        const p = ez(f, at + k * 2, at + k * 2 + 10);
        return (
          <span key={j} style={{ display: 'inline-block', margin: '0 0.12em', opacity: p, transform: `translateY(${(1 - p) * 18}px)`, color: x.c ?? color, fontStyle: x.i ? 'italic' : 'normal' }}>{x.t}</span>
        );
      })}
    </div>
  );
};

// ---------- 1) Kanca: üstten fincan, kaşık vuruşuyla halkalar yayılır (0–90) ----------
const SceneHook: React.FC = () => {
  const f = useCurrentFrame();
  const z = 1 + 0.05 * ez(f, 0, 90, Easing.out(Easing.quad));
  return (
    <AbsoluteFill>
      <Bg />
      <svg width={1080} height={1920} style={{ position: 'absolute', transform: `scale(${z})`, transformOrigin: `${CUP.x}px ${CUP.y}px` }}>
        <ellipse cx={CUP.x + 14} cy={CUP.y + 26} rx={334} ry={334} fill={INK} opacity={0.07} />
        <circle cx={CUP.x} cy={CUP.y} r={320} fill="#FFFDF8" stroke={INK} strokeWidth={4} />
        <circle cx={CUP.x} cy={CUP.y} r={262} fill="none" stroke={INK} strokeWidth={2} opacity={0.25} />
        <rect x={CUP.x + CUP.r - 6} y={CUP.y - 34} width={92} height={68} rx={34} fill="#FFFDF8" stroke={INK} strokeWidth={5} />
        <circle cx={CUP.x} cy={CUP.y} r={CUP.r} fill="#FFFDF8" stroke={INK} strokeWidth={5} />
        <circle cx={CUP.x} cy={CUP.y} r={CUP.r - 30} fill="#3A2215" />
        {/* kaşık vuruşu: merkezden dışa üç dalga */}
        {[0, 7, 14].map((d) => {
          const k = ez(f, d, d + 40, Easing.out(Easing.quad));
          return <circle key={d} cx={CUP.x} cy={CUP.y} r={14 + (CUP.r - 46) * k} fill="none" stroke={AMBER} strokeWidth={6 - 3 * k} opacity={(1 - k) * 0.95} />;
        })}
        {[150, 110, 70].map((r, i) => (
          <circle key={r} cx={CUP.x} cy={CUP.y} r={r} fill="none" stroke={AMBER} strokeWidth={4} opacity={0.35 * ez(f, 30 + i * 6, 50 + i * 6)} />
        ))}
        <circle cx={CUP.x} cy={CUP.y} r={10} fill={AMBER} />
      </svg>
      <Title w={parse('Kahven / seni ele veriyor.', { veriyor: { c: AMBER_D, i: true }, 'veriyor.': { c: AMBER_D, i: true } })} at={0} out={84} top={300} size={112} color={INK} />
    </AbsoluteFill>
  );
};

// ---------- 2) Ürün: telefonda gerçek 3 dokunuş (90–270) ----------
const R0 = 100; // kaydın 1. karesi bu karede
const PW = 560, SC = PW / 780; // telefon ekran genişliği, kayıt ölçeği
const SceneApp: React.FC = () => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const taps = (marks as any).taps as { f: number }[];
  const tapF = taps.map((t) => R0 - 1 + t.f);
  const rise = spring({ frame: f - 90, fps, config: { stiffness: 140, damping: 22 } });
  const bump = tapF.reduce((a, t) => a + (f >= t ? 0.012 * Math.exp(-(f - t) / 4) : 0), 0);
  const rf = clamp(f - R0 + 1, 1, 147);
  const n = tapF.filter((t) => f >= t).length;
  const H = 1688 * SC;
  return (
    <AbsoluteFill>
      <Bg />
      <div style={{ position: 'absolute', left: 540 - PW / 2 - 16, top: 560 + 900 * (1 - rise), width: PW + 32, height: H + 32, background: '#1B1612', borderRadius: 86, padding: 16, boxShadow: '0 40px 80px rgba(43,26,18,.25)', transform: `scale(${1 + bump})` }}>
        <div style={{ width: PW, height: H, borderRadius: 72, overflow: 'hidden', background: PAPER }}>
          <Img src={staticFile(`rec/f${String(rf).padStart(5, '0')}.jpg`)} style={{ width: PW, height: H }} />
        </div>
      </div>
      <Title w={parse('Fincanını kaydet.', { 'kaydet.': { c: AMBER_D, i: true } })} at={96} out={262} top={250} size={96} color={INK} />
      {f >= 104 && f < 270 && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: 392, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 18, opacity: ez(f, 104, 114) * (1 - ez(f, 262, 270)) }}>
          {[0, 1, 2].map((i) => {
            const on = f >= tapF[i]; const pop = on ? 1 + 0.35 * Math.exp(-(f - tapF[i]) / 3) : 1;
            return <div key={i} style={{ width: 26, height: 26, borderRadius: 13, background: on ? AMBER : 'transparent', border: `3px solid ${on ? AMBER : MUTED}`, transform: `scale(${pop})` }} />;
          })}
          <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 48, color: MUTED, marginLeft: 10 }}>{n === 3 ? '3 dokunuş. Bitti.' : '3 dokunuş'}</div>
        </div>
      )}
    </AbsoluteFill>
  );
};

// ---------- 3) Kapanış: fincan tabağa kapanır, ışık söner, damak kartı çıkar (270–420) ----------
const CupSide: React.FC<{ rot: number; dy: number; dark?: boolean }> = ({ rot, dy, dark }) => {
  const fill = dark ? DARK : '#FFFDF8', st = dark ? CREAM : INK;
  return (
    <svg width={1080} height={1920} style={{ position: 'absolute' }}>
      <ellipse cx={540} cy={1250} rx={250} ry={34} fill={fill} stroke={st} strokeWidth={dark ? 4 : 6} />
      <ellipse cx={540} cy={1244} rx={140} ry={14} fill="none" stroke={st} strokeWidth={3} opacity={0.4} />
      <g transform={`translate(0 ${dy}) rotate(${rot} 540 1120)`}>
        <path d="M 430 1020 L 650 1020 Q 640 1200 560 1230 L 520 1230 Q 440 1200 430 1020 Z" fill={fill} stroke={st} strokeWidth={dark ? 4 : 7} strokeLinejoin="round" />
        <path d="M 646 1060 q 70 0 60 60 q -10 50 -78 60" fill="none" stroke={st} strokeWidth={dark ? 4 : 7} strokeLinecap="round" />
      </g>
    </svg>
  );
};
const CARD_H = 1909 / 1074;
const Card: React.FC<{ src: string; x: number; y: number; w: number; rot?: number; o?: number; s?: number }> = ({ src, x, y, w, rot = 0, o = 1, s = 1 }) => (
  <div style={{ position: 'absolute', left: x, top: y, width: w, height: w * CARD_H, borderRadius: w * 0.062, overflow: 'hidden', boxShadow: '0 30px 70px rgba(21,17,14,.3)', transform: `rotate(${rot}deg) scale(${s})`, opacity: o }}>
    <Img src={staticFile(src)} style={{ width: '100%', height: '100%' }} />
  </div>
);
const SceneReveal: React.FC = () => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const dark = f >= 318;
  if (!dark) {
    const down = spring({ frame: f - 270, fps, config: { stiffness: 160, damping: 22 } });
    const k = inOut(f, 300, 310);
    const land = f >= 310 ? 3 * Math.exp(-(f - 310) / 2) : 0;
    return (
      <AbsoluteFill>
        <Bg />
        <CupSide rot={180 * k} dy={-200 * (1 - k) - 500 * (1 - down) + 40 * k + land} />
        <Title w={parse('Fincanlar biriktikçe…', { 'biriktikçe…': { c: AMBER_D, i: true } })} at={272} out={312} top={300} size={96} color={INK} />
      </AbsoluteFill>
    );
  }
  const lift = f >= 326 ? spring({ frame: f - 326, fps, config: { stiffness: 260, damping: 24 } }) : 0;
  const cin = ez(f, 326, 340);
  return (
    <AbsoluteFill>
      <Bg dark />
      {f >= 326 && <Card src="card-foam.png" x={280} y={580} w={520} o={cin} s={0.96 + 0.04 * cin} />}
      <div style={{ position: 'absolute', inset: 0, transform: `translateY(${-1600 * lift}px)` }}>
        <CupSide rot={180} dy={40} dark />
      </div>
      <Title w={parse('Damak tipin / ortaya çıkar.', { 'çıkar.': { c: AMBER_T, i: true } })} at={332} out={412} top={250} size={96} color={CREAM} />
    </AbsoluteFill>
  );
};

// ---------- 4) Tipler: kartlar yana kayar, sonra yelpaze + soru (420–620) ----------
type P = { x: number; y: number; w: number; r: number };
const CARDS = ['card-foam.png', 'card-sweet.png', 'card-nomad.png'];
const ST: P[][] = [
  [{ x: 280, y: 580, w: 520, r: 0 }, { x: 1100, y: 580, w: 520, r: 0 }, { x: 1920, y: 580, w: 520, r: 0 }],
  [{ x: -540, y: 580, w: 520, r: 0 }, { x: 280, y: 580, w: 520, r: 0 }, { x: 1100, y: 580, w: 520, r: 0 }],
  [{ x: -1360, y: 580, w: 520, r: 0 }, { x: -540, y: 580, w: 520, r: 0 }, { x: 280, y: 580, w: 520, r: 0 }],
  [{ x: 340, y: 700, w: 400, r: 0 }, { x: 90, y: 760, w: 400, r: -7 }, { x: 590, y: 760, w: 400, r: 7 }],
];
const SceneTypes: React.FC = () => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const ps = [455, 490, 525].map((t) => (f >= t ? spring({ frame: f - t, fps, config: { stiffness: 150, damping: 22 } }) : 0));
  const at = (i: number, key: keyof P) => ST[0][i][key] + ps.reduce((a, p, j) => a + (ST[j + 1][i][key] - ST[j][i][key]) * p, 0);
  const order = f >= 525 ? [1, 2, 0] : [0, 1, 2];
  return (
    <AbsoluteFill>
      <Bg />
      {order.map((i) => <Card key={i} src={CARDS[i]} x={at(i, 'x')} y={at(i, 'y')} w={at(i, 'w')} rot={at(i, 'r')} />)}
      <Title w={parse('Her damağın / bir adı var.', { adı: { c: AMBER_D, i: true } })} at={424} out={517} top={250} size={96} color={INK} />
      <Title w={parse('Sen hangisisin?', { 'hangisisin?': { c: AMBER_D, i: true } })} at={528} out={614} top={290} size={108} color={INK} />
      {f >= 548 && f < 622 && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: 440, textAlign: 'center', fontFamily: SANS, fontWeight: 700, fontSize: 44, color: MUTED, opacity: ez(f, 548, 558) * (1 - ez(f, 614, 622)) }}>Yorumlara yaz.</div>
      )}
    </AbsoluteFill>
  );
};

// ---------- 5) Kapanış: simge damga gibi iner, ad ve çağrı (620–720) ----------
const SceneEnd: React.FC = () => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const s = spring({ frame: f - 626, fps, config: { stiffness: 420, damping: 26 } });
  return (
    <AbsoluteFill>
      <Bg />
      {f >= 626 && (
        <Img src={staticFile('icon.png')} style={{ position: 'absolute', left: 540 - 120, top: 640, width: 240, height: 240, borderRadius: 54, boxShadow: '0 24px 50px rgba(43,26,18,.22)', transform: `scale(${1.18 - 0.18 * s})`, opacity: clamp((f - 626 + 1) / 2) }} />
      )}
      <Title w={[{ t: 'Cupped' }]} at={634} out={9999} top={930} size={132} color={INK} />
      {f >= 650 && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: 1110, textAlign: 'center', fontFamily: SANS, fontWeight: 700, fontSize: 46, color: MUTED, letterSpacing: '0.02em', opacity: ez(f, 650, 662), transform: `translateY(${(1 - ez(f, 650, 662)) * 14}px)` }}>
          Yakında App Store’da · Takip et
        </div>
      )}
    </AbsoluteFill>
  );
};

export const Film: React.FC<{ audio?: 'mix' | 'foley' | 'none' }> = ({ audio = 'mix' }) => {
  useFonts();
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: PAPER }}>
      {audio !== 'none' && <Audio src={staticFile(`film-${audio}.wav`)} />}
      {f < 90 && <SceneHook />}
      {f >= 90 && f < 270 && <SceneApp />}
      {f >= 270 && f < 420 && <SceneReveal />}
      {f >= 420 && f < 620 && <SceneTypes />}
      {f >= 620 && <SceneEnd />}
    </AbsoluteFill>
  );
};
