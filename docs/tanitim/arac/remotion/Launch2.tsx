import React, { useEffect, useState } from 'react';
import { AbsoluteFill, Audio, Img, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig, Easing } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { Phone3D, Card3D, Lights, useTextures } from './three3d';

// Cupped tanıtım filmi v2 — 38 sn (1140 kare), 30 fps. Müzik 120 BPM, kesintisiz: vuruş 15 kare, ölçü 60 kare.
// Sahneler ölçü başında başlar. Güvenli alan: x 72–940, y 220–1500. Başlık 112 px, üst çizgi y 260.
const INK = '#2B1A12', ESP = '#1E1410', CREAM = '#F6E6D1', PAPER = '#F7F2EB', AMBER = '#D98B2B', AMBER_T = '#E9A75A', AMBER_D = '#B86E1E', MUTED = '#6B5446', W_BG = '#FFFDF8';
const SERIF = 'Fraunces', SANS = 'Inter, "Helvetica Neue", Arial, sans-serif';
const OUT = Easing.bezier(0.16, 1, 0.3, 1);
const BACK = Easing.bezier(0.34, 1.4, 0.64, 1); // %6 civarı aşma, sonra oturma
const SOFT = Easing.bezier(0.45, 0, 0.55, 1);
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const tw = (f: number, a: number, b: number, from: number, to: number, e = OUT) => from + (to - from) * e(clamp((f - a) / (b - a)));
const pulse = (f: number, at: number, d = 5) => (f >= at ? Math.exp(-(f - at) / d) : 0);
const D = Math.PI / 180;
// 3B dünya ↔ piksel (kamera z=9, fov 28 → 1 birim = 427.8 px, z=0 düzleminde)
const U = 427.8;
const wx = (px: number) => (px - 540) / U, wy = (py: number) => (960 - py) / U;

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

const Bg: React.FC<{ c: string }> = ({ c }) => (
  <AbsoluteFill style={{ background: c }}>
    <Img src={staticFile('grain.png')} style={{ position: 'absolute', width: 1080, height: 1920, opacity: 0.35 }} />
  </AbsoluteFill>
);
const Canvas: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ThreeCanvas width={1080} height={1920} camera={{ fov: 28, position: [0, 0, 9] }} gl={{ antialias: true }} style={{ position: 'absolute', inset: 0 }}>
    <Lights />
    {children}
  </ThreeCanvas>
);
// Telefonun altında yumuşak temas gölgesi
const Shadow: React.FC<{ x: number; y: number; w: number; o?: number }> = ({ x, y, w, o = 0.35 }) => (
  <div style={{ position: 'absolute', left: x - w / 2, top: y, width: w, height: w * 0.12, borderRadius: '50%', background: ESP, opacity: o, filter: `blur(${w * 0.06}px)` }} />
);

// Başlık: vuruşta gelen satırlar (keep: hepsi kalır). Tek boyut 112 px.
type Ln = { at: number; t: string; c?: string; i?: boolean };
const Head: React.FC<{ f: number; lines: Ln[]; color: string; out?: number; top?: number; size?: number }> = ({ f, lines, color, out, top = 260, size = 112 }) => {
  if (out != null && f >= out + 8) return null;
  const o = out != null ? 1 - clamp((f - out) / 8) : 1;
  return (
    <div style={{ position: 'absolute', left: 72, right: 72, top, textAlign: 'center', opacity: o }}>
      {lines.filter((l) => f >= l.at).map((l, k) => {
        const p = OUT(clamp((f - l.at) / 12));
        return (
          <div key={k} style={{ fontFamily: SERIF, fontWeight: 800, fontSize: size, lineHeight: 0.98, letterSpacing: '-0.02em', color: l.c ?? color, fontStyle: l.i ? 'italic' : 'normal', opacity: clamp((f - l.at + 1) / 3), translate: `0 ${(1 - p) * 30}px`, paddingBottom: 6 }}>{l.t}</div>
        );
      })}
    </div>
  );
};
const Sub: React.FC<{ f: number; at: number; t: string; top: number; color?: string; out?: number }> = ({ f, at, t, top, color = MUTED, out }) => {
  if (f < at || (out != null && f >= out + 8)) return null;
  const o = clamp((f - at) / 8) * (out != null ? 1 - clamp((f - out) / 8) : 1);
  return <div style={{ position: 'absolute', left: 72, right: 72, top, textAlign: 'center', fontFamily: SANS, fontWeight: 600, fontSize: 48, color, opacity: o, translate: `0 ${tw(f, at, at + 12, 20, 0)}px` }}>{t}</div>;
};
const Pill: React.FC<{ f: number; at: number; t: string; top: number; bg: string; fg: string; big?: boolean }> = ({ f, at, t, top, bg, fg, big }) => {
  if (f < at) return null;
  return (
    <div style={{ position: 'absolute', left: 72, right: 72, top, display: 'flex', justifyContent: 'center' }}>
      <div style={{ padding: big ? '34px 72px' : '22px 46px', borderRadius: 80, background: bg, color: fg, fontFamily: SANS, fontWeight: 800, fontSize: big ? 56 : 44, scale: String(tw(f, at, at + 12, 0.6, 1, BACK)), opacity: clamp((f - at + 1) / 3) }}>{t}</div>
    </div>
  );
};

// ---------- 1) 0–120 Kanca: yazının arkasında damak kartı, 2. ölçüde netleşir ----------
const Hook: React.FC<{ f: number }> = ({ f }) => {
  const sharp = tw(f, 60, 74, 0, 1);
  return (
    <AbsoluteFill>
      <Bg c={PAPER} />
      <div style={{ position: 'absolute', left: 540 - 300, top: 560, perspective: 2400 }}>
        <div style={{ transform: `rotateY(${tw(f, 0, 120, -14, 8, SOFT)}deg) rotateX(6deg) scale(${tw(f, 60, 74, 1.08, 1)})`, filter: `blur(${8 * (1 - sharp)}px)`, opacity: 0.35 + 0.65 * sharp }}>
          <div style={{ width: 600, height: 600 * 1906 / 1074, borderRadius: 37, overflow: 'hidden', boxShadow: `0 50px 100px rgba(30,20,16,${0.3 * sharp})` }}>
            <Img src={staticFile('card-foam.png')} style={{ width: '100%', height: '100%' }} />
          </div>
        </div>
      </div>
      <Head f={f} color={INK} out={52} lines={[{ at: 0, t: 'Kahven seni' }, { at: 15, t: 'ele veriyor.', c: AMBER_D, i: true }]} />
      <Head f={f} color={INK} lines={[{ at: 60, t: 'Cupped' }]} />
      <Sub f={f} at={75} t="Kahve günlüğün. Damak tipini çıkarır." top={396} color={INK} />
    </AbsoluteFill>
  );
};

// ---------- 2) 120–270 Kolay: 3B telefon, dokunuşlar vuruşta, kamera skora yaklaşır ----------
const R0 = 132; // kayıt karesi 1 → film karesi 132; dokunuşlar 150 / 164 / 180
const Easy: React.FC<{ f: number }> = ({ f }) => {
  const rf = clamp(Math.floor(f) - R0 + 1, 1, 147);
  const src = `rec/f${String(rf).padStart(5, '0')}.jpg`;
  useTextures([src]);
  const rise = tw(f, 120, 140, 0, 1);
  const z = tw(f, 210, 240, 0, 1, SOFT); // skora yaklaşma
  const s = 1.5 + 0.7 * z;
  const cy = (1 - rise) * -5 + (-1.12) * (1 - z) + (-1.6) * z;
  const bump = 0.015 * (pulse(f, 150, 4) + pulse(f, 164, 4) + pulse(f, 180, 4));
  return (
    <AbsoluteFill>
      <Bg c={PAPER} />
      {z < 0.5 && <Shadow x={540} y={1840} w={560} o={0.25 * rise * (1 - 2 * z)} />}
      <Canvas>
        <Phone3D src={src} position={[0, cy, 0]} rotation={[tw(f, 120, 150, 18, 6) * D * (1 - z), tw(f, 120, 240, -18, 14, SOFT) * D * (1 - z), -3 * D * (1 - z)]} scale={s * (1 + bump)} />
      </Canvas>
      <Head f={f} color={INK} out={202} lines={[{ at: 120, t: '3 dokunuşta' }, { at: 135, t: 'kaydet.', c: AMBER_D, i: true }]} />
      {f >= 140 && f < 210 && (
        <div style={{ position: 'absolute', left: 72, right: 72, top: 520, display: 'flex', justifyContent: 'center', gap: 18, opacity: clamp((f - 140) / 8) * (1 - clamp((f - 202) / 8)) }}>
          {[150, 164, 180].map((t, i) => <div key={i} style={{ width: 28, height: 28, borderRadius: 14, background: f >= t ? AMBER : 'transparent', border: `3px solid ${f >= t ? AMBER : MUTED}`, scale: String(1 + 0.4 * pulse(f, t, 3)) }} />)}
        </div>
      )}
      <Head f={f} color={INK} lines={[{ at: 210, t: 'Her fincana' }, { at: 225, t: 'bir skor.', c: AMBER_D, i: true }]} />
    </AbsoluteFill>
  );
};

// ---------- 3) 270–390 Damak tipi: kart ekrandan 3B fırlar ----------
const LAST = 'rec/f00147.jpg';
const Identity: React.FC<{ f: number }> = ({ f }) => {
  const k = clamp((f - 285) / 18); const p = BACK(k);
  const back = OUT(clamp((f - 270) / 20));
  const cw = 1.35, ch = cw * 1906 / 1074;
  return (
    <AbsoluteFill>
      <Bg c={ESP} />
      <Canvas>
        <Phone3D src={LAST} position={[0, -0.8 - 4.5 * back, -1.8 * back]} rotation={[8 * D, -10 * D, -3 * D]} scale={1.5} dim={0.55 * back} />
        {f >= 285 && <Card3D src="card-foam.png" w={cw} h={ch} position={[0, -0.55 + 0.05 * p, 0.35 + 1.1 * p]} rotation={[0, (-10 + 14 * p) * D + tw(f, 303, 360, 0, -6, SOFT) * D, 0]} scale={0.55 + 0.45 * p} />}
      </Canvas>
      <Head f={f} color={CREAM} lines={[{ at: 270, t: 'Damak tipin' }, { at: 285, t: 'ortaya çıkar.', c: AMBER_T, i: true }]} />
    </AbsoluteFill>
  );
};

// ---------- 4) 390–510 Sen hangisisin? → üç tip yan yana; sonra evrim ----------
const Types: React.FC<{ f: number }> = ({ f }) => {
  const cw = 0.8, ch = cw * 1906 / 1074;
  const spread = tw(f, 360, 378, 0, 1, BACK);
  const away = tw(f, 450, 464, 0, 1);
  const flip = tw(f, 456, 476, 0, 1, SOFT);
  const cards: [string, number][] = [['card-sweet.png', -1], ['card-nomad.png', 1]];
  return (
    <AbsoluteFill>
      <Bg c={ESP} />
      <Canvas>
        {cards.map(([src, side]) => (
          <Card3D key={src} src={src} w={cw} h={ch} position={[side * (0.84 * spread + 3 * away), -0.2, 0.6 - 1.0 * spread]} rotation={[0, -side * 14 * D * spread, side * 2 * D]} scale={0.9 + 0.1 * spread} />
        ))}
        <Card3D src={flip < 0.5 ? 'card-foam.png' : 'evo.png'} w={cw} h={ch} position={[0, -0.2, 1.0 * (1 - spread) + 0.3 + 0.5 * away]} rotation={[0, (flip < 0.5 ? flip : flip - 1) * Math.PI, 0]} scale={1 + 0.3 * away} />
      </Canvas>
      <Head f={f} color={CREAM} out={442} lines={[{ at: 360, t: 'Sen' }, { at: 375, t: 'hangisisin?', c: AMBER_T, i: true }]} />
      {f < 450 && <Pill f={f} at={390} t="Yorumlara yaz" top={1412} bg={AMBER} fg={ESP} />}
      <Head f={f} color={CREAM} lines={[{ at: 450, t: 'Ve zamanla' }, { at: 465, t: 'değişir.', c: AMBER_T, i: true }]} />
    </AbsoluteFill>
  );
};

// ---------- 5) 510–630 Damak Uyumu: telefon gelir, %32 kartı fırlar (telefonu tamamen örter) ----------
const Match: React.FC<{ f: number }> = ({ f }) => {
  const rise = tw(f, 510, 530, 0, 1);
  const p = BACK(clamp((f - 540) / 18));
  const cw = 1.25, ch = cw * 1242 / 700;
  return (
    <AbsoluteFill>
      <Bg c={AMBER} />
      <Shadow x={540} y={1800} w={560} o={0.3 * rise * (1 - p)} />
      <Canvas>
        <Phone3D src="scr/match.png" position={[0, -0.75 - 5 * (1 - rise) - 4.5 * p, -1.8 * tw(f, 530, 544, 0, 1)]} rotation={[8 * D, tw(f, 510, 560, -12, 6, SOFT) * D, -3 * D]} scale={1.45} dim={0.5 * p} />
        {f >= 540 && <Card3D src="match-card.png" w={cw} h={ch} position={[0, -0.45, 0.4 + 0.75 * p]} rotation={[0, (-10 + 14 * p) * D + tw(f, 558, 630, 0, -5, SOFT) * D, 0]} scale={0.6 + 0.4 * p} />}
      </Canvas>
      <Head f={f} color={ESP} out={562} lines={[{ at: 510, t: 'Arkadaşınla' }, { at: 525, t: 'uyumunuz kaç?', c: INK, i: true }]} />
      <Head f={f} color={ESP} lines={[{ at: 570, t: 'Zıt kutbunu' }, { at: 585, t: 'etiketle.', c: INK, i: true }]} />
    </AbsoluteFill>
  );
};

// Bento kutusu
const Tile: React.FC<{ f: number; at: number; x: number; y: number; w: number; h: number; children: React.ReactNode; bg?: string }> = ({ f, at, x, y, w, h, children, bg = W_BG }) => {
  if (f < at) return null;
  const p = OUT(clamp((f - at) / 12));
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, height: h, borderRadius: 40, overflow: 'hidden', background: bg, boxShadow: '0 24px 60px rgba(30,20,16,.18)', opacity: clamp((f - at + 1) / 3), translate: `0 ${(1 - p) * 40}px`, scale: String(0.94 + 0.06 * p) }}>
      {children}
    </div>
  );
};
const Pic: React.FC<{ src: string; fit?: 'cover' | 'contain'; pos?: string }> = ({ src, fit = 'cover', pos = 'top' }) => (
  <Img src={staticFile(src)} style={{ width: '100%', height: '100%', objectFit: fit, objectPosition: pos }} />
);

// ---------- 6) 630–750 Koleksiyon ----------
const Collect: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill>
    <Bg c={PAPER} />
    <div style={{ position: 'absolute', inset: 0, scale: String(tw(f, 630, 750, 1, 1.03, SOFT)), transformOrigin: '540px 1000px' }}>
      <Tile f={f} at={645} x={72} y={520} w={460} h={960} bg="#33201F"><Pic src="wall-card.png" fit="contain" pos="center" /></Tile>
      <Tile f={f} at={660} x={548} y={520} w={460} h={472}><Pic src="t-passport.png" /></Tile>
      <Tile f={f} at={675} x={548} y={1008} w={460} h={472}><Pic src="t-badges.png" /></Tile>
    </div>
    <Head f={f} color={INK} lines={[{ at: 630, t: 'Her fincan' }, { at: 645, t: 'bir iz bırakır.', c: AMBER_D, i: true }]} />
  </AbsoluteFill>
);

// iOS widget'larının sade yeniden çizimi
const Bean: React.FC<{ s: number; c: string }> = ({ s, c }) => (
  <svg width={s} height={s} viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="7.5" ry="10" transform="rotate(30 12 12)" fill={c} /><path d="M8.5 5.5 C 13 9, 11 15, 15.5 18.5" stroke={W_BG} strokeWidth="1.6" fill="none" /></svg>
);
const StreakW: React.FC = () => (
  <div style={{ padding: 36, height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontFamily: SANS, fontWeight: 700, fontSize: 30, color: MUTED }}><Bean s={34} c={AMBER} /> Seri</div>
    <div><div style={{ fontFamily: SERIF, fontWeight: 800, fontSize: 140, lineHeight: 0.9, color: INK }}>30</div><div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 30, color: MUTED }}>gün üst üste</div></div>
  </div>
);
const WeekW: React.FC = () => (
  <div style={{ padding: 36, height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
    <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 30, color: MUTED }}>Bu hafta</div>
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, height: 160 }}>{[3, 2, 4, 1, 2, 3, 2].map((v, i) => <div key={i} style={{ flex: 1, height: `${v * 25}%`, borderRadius: 10, background: i === 6 ? AMBER : INK }} />)}</div>
    <div style={{ display: 'flex', gap: 12, fontFamily: SANS, fontWeight: 700, fontSize: 22, color: MUTED }}>{['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'].map((d) => <div key={d} style={{ flex: 1, textAlign: 'center' }}>{d}</div>)}</div>
  </div>
);
const LockW: React.FC = () => (
  <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 50, background: '#000' }}>
    <div style={{ fontFamily: SANS, fontWeight: 300, fontSize: 130, color: '#F3EEE8', letterSpacing: -4 }}>9:41</div>
    <div style={{ width: 130, height: 130, borderRadius: 65, border: '9px solid rgba(243,238,232,.3)', borderTopColor: '#F3EEE8', borderRightColor: '#F3EEE8', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column' }}>
      <Bean s={26} c="#F3EEE8" /><div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 36, color: '#F3EEE8' }}>30</div>
    </div>
  </div>
);

// ---------- 7) 750–870 Alışkanlık ----------
const Habit: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill>
    <Bg c={ESP} />
    <div style={{ position: 'absolute', inset: 0, scale: String(tw(f, 750, 870, 1, 1.03, SOFT)), transformOrigin: '540px 1000px' }}>
      <Tile f={f} at={765} x={72} y={520} w={460} h={440}><StreakW /></Tile>
      <Tile f={f} at={780} x={548} y={520} w={460} h={440}><WeekW /></Tile>
      <Tile f={f} at={795} x={72} y={976} w={936} h={190} bg="#000"><LockW /></Tile>
      <Tile f={f} at={810} x={72} y={1182} w={936} h={318}><Pic src="t-rescue.png" fit="cover" pos="center" /></Tile>
    </div>
    <Head f={f} color={CREAM} lines={[{ at: 750, t: 'Serini' }, { at: 765, t: 'bozma.', c: AMBER_T, i: true }]} />
  </AbsoluteFill>
);

// ---------- 8) 870–1020 Haftalık özet: slaytlar vuruşta, son slayta (damak tipi) yaklaşma ----------
const Weekly: React.FC<{ f: number }> = ({ f }) => {
  const k = clamp(Math.floor((f - 885) / 15) + 2, 1, 7);
  const rise = tw(f, 870, 888, 0, 1);
  const z = tw(f, 975, 1005, 0, 1, SOFT);
  return (
    <AbsoluteFill>
      <Bg c={PAPER} />
      <Shadow x={540} y={1700} w={480} o={0.25 * rise * (1 - z)} />
      <Canvas>
        <Phone3D src={`scr/week${k}.png`} position={[0, -0.62 - 5 * (1 - rise) - 0.35 * z, 0]} rotation={[6 * D * (1 - z), tw(f, 870, 975, 12, -10, SOFT) * D * (1 - z), -3 * D * (1 - z)]} scale={(1.22 + 0.45 * z) * (1 + 0.012 * pulse(f, 885 + (k - 2) * 15, 3))} />
      </Canvas>
      <Head f={f} color={INK} lines={[{ at: 870, t: 'Her hafta' }, { at: 885, t: 'özetin hazır.', c: AMBER_D, i: true }]} />
    </AbsoluteFill>
  );
};

// ---------- 10) 1020–1140 Kapanış (parçanın sakin bölümü) ----------
const End: React.FC<{ f: number }> = ({ f }) => {
  const s = tw(f, 1020, 1034, 1.4, 1, BACK);
  return (
    <AbsoluteFill>
      <Bg c={PAPER} />
      <div style={{ position: 'absolute', inset: 0, scale: String(tw(f, 1020, 1140, 1, 1.04, SOFT)), transformOrigin: '540px 900px' }}>
        <Img src={staticFile('icon.png')} style={{ position: 'absolute', left: 540 - 150, top: 560, width: 300, height: 300, borderRadius: 67, boxShadow: '0 30px 60px rgba(43,26,18,.22)', scale: String(s), opacity: clamp((f - 1020 + 1) / 2) }} />
        <Head f={f} color={INK} top={900} size={144} lines={[{ at: 1035, t: 'Cupped' }]} />
        <Sub f={f} at={1050} t="Kahve günlüğün, damak kimliğin." top={1070} color={INK} />
        {f >= 1065 && (
          <div style={{ position: 'absolute', left: 72, right: 72, top: 1190, display: 'flex', justifyContent: 'center', gap: 28 }}>
            {['App Store', 'Google Play'].map((t, i) => (
              <div key={t} style={{ padding: '30px 50px', borderRadius: 80, background: INK, color: CREAM, fontFamily: SANS, fontWeight: 800, fontSize: 50, scale: String(tw(f, 1065 + i * 8, 1077 + i * 8, 0.6, 1, BACK)), opacity: clamp((f - 1065 - i * 8 + 1) / 3) }}>{t}</div>
            ))}
          </div>
        )}
        <Sub f={f} at={1095} t="Şimdi indir." top={1350} />
      </div>
    </AbsoluteFill>
  );
};

const STATIC = ['card-foam.png', 'card-sweet.png', 'card-nomad.png', 'evo.png', 'match-card.png', 'scr/match.png', LAST, ...[1, 2, 3, 4, 5, 6, 7].map((i) => `scr/week${i}.png`)];
export const Launch2: React.FC<{ audio?: boolean }> = ({ audio = true }) => {
  useFonts();
  useTextures(STATIC);
  const { fps } = useVideoConfig();
  const f = (useCurrentFrame() * 30) / fps; // zaman çizelgesi 30 fps karelerinde; 60 fps'de ara kareler akıcı
  return (
    <AbsoluteFill style={{ background: PAPER }}>
      {audio && <Audio src={staticFile('launch2-mix.wav')} />}
      {f < 120 && <Hook f={f} />}
      {f >= 120 && f < 270 && <Easy f={f} />}
      {f >= 270 && f < 360 && <Identity f={f} />}
      {f >= 360 && f < 510 && <Types f={f} />}
      {f >= 510 && f < 630 && <Match f={f} />}
      {f >= 630 && f < 750 && <Collect f={f} />}
      {f >= 750 && f < 870 && <Habit f={f} />}
      {f >= 870 && f < 1020 && <Weekly f={f} />}
      {f >= 1020 && <End f={f} />}
    </AbsoluteFill>
  );
};
