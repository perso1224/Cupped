import React, { useEffect, useState } from 'react';
import { AbsoluteFill, Audio, Img, continueRender, delayRender, staticFile, useCurrentFrame, Easing } from 'remotion';

// Cupped tanıtım filmi — 40 sn, 1200 kare, 30 fps. Müzik 120 BPM: 1 vuruş = 15 kare, 1 ölçü = 60 kare.
// Dil: telefon kahraman + kamera hareketi, ekrandan fırlayan öğeler, vuruşta değişen kısa yazılar, bento ızgara, renk blokları, tek hareket karakteri.
const INK = '#2B1A12', ESP = '#1E1410', CREAM = '#F6E6D1', PAPER = '#F7F2EB', AMBER = '#D98B2B', AMBER_T = '#E9A75A', AMBER_D = '#B86E1E', MUTED = '#6B5446', W_BG = '#FFFDF8';
const SERIF = 'Fraunces', SANS = 'Inter, "Helvetica Neue", Arial, sans-serif';
const OUT = Easing.bezier(0.16, 1, 0.3, 1);
const INN = Easing.bezier(0.7, 0, 0.84, 0);
const SOFT = Easing.bezier(0.45, 0, 0.55, 1);
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const tw = (f: number, a: number, b: number, from: number, to: number, e = OUT) => from + (to - from) * e(clamp((f - a) / (b - a)));
const pulse = (f: number, at: number, d = 6) => (f >= at ? Math.exp(-(f - at) / d) : 0);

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

// Vuruşta beliren satırlar. Her satır kendi karesinde girer; "keep" değilse sonraki satır gelince yerini bırakır.
type Ln = { at: number; t: React.ReactNode; size?: number; color?: string; i?: boolean };
const Lines: React.FC<{ f: number; lines: Ln[]; top: number; color: string; keep?: boolean; out?: number; align?: 'center' | 'left' }> = ({ f, lines, top, color, keep, out, align = 'center' }) => {
  if (out != null && f >= out) return null;
  const vis = keep ? lines.filter((l) => f >= l.at) : lines.filter((l, k) => f >= l.at && (k === lines.length - 1 || f < lines[k + 1].at));
  return (
    <div style={{ position: 'absolute', left: 60, right: 60, top, textAlign: align }}>
      {vis.map((l, k) => {
        const p = OUT(clamp((f - l.at) / 9));
        return (
          <div key={k} style={{ fontFamily: SERIF, fontWeight: 800, fontSize: l.size ?? 112, lineHeight: 1.08, letterSpacing: -2, color: l.color ?? color, fontStyle: l.i ? 'italic' : 'normal', opacity: clamp((f - l.at + 1) / 3), translate: `0 ${(1 - p) * 34}px`, scale: String(1.06 - 0.06 * p) }}>
            {l.t}
          </div>
        );
      })}
    </div>
  );
};

// iPhone benzeri gövde, 3B açıyla. Ekran 780x1688 oranında.
const Phone: React.FC<{ x: number; y: number; w: number; rx?: number; ry?: number; s?: number; children: React.ReactNode; shade?: number }> = ({ x, y, w, rx = 0, ry = 0, s = 1, children, shade = 0 }) => {
  const h = (w * 1688) / 780; const b = w * 0.035;
  return (
    <div style={{ position: 'absolute', left: x - w / 2 - b, top: y, width: w + 2 * b, height: h + 2 * b, perspective: 2600 }}>
      <div style={{ width: '100%', height: '100%', transform: `rotateX(${rx}deg) rotateY(${ry}deg) scale(${s})`, transformOrigin: '50% 40%', background: '#121010', borderRadius: w * 0.16, padding: b, boxShadow: `0 ${50 * s}px ${110 * s}px rgba(30,20,16,.30), inset 0 0 0 3px #3a3330` }}>
        <div style={{ position: 'relative', width: w, height: h, borderRadius: w * 0.13, overflow: 'hidden', background: PAPER }}>
          {children}
          <div style={{ position: 'absolute', left: w / 2 - w * 0.15, top: w * 0.03, width: w * 0.3, height: w * 0.085, borderRadius: w, background: '#0b0a0a' }} />
          {shade > 0 && <div style={{ position: 'absolute', inset: 0, background: `rgba(20,14,10,${shade})` }} />}
        </div>
      </div>
    </div>
  );
};
const Screen: React.FC<{ src: string; w: number }> = ({ src, w }) => <Img src={staticFile(src)} style={{ position: 'absolute', left: 0, top: 0, width: w, height: (w * 1688) / 780 }} />;

const Card: React.FC<{ src: string; w: number; ratio: number; r?: number; style?: React.CSSProperties }> = ({ src, w, ratio, r = 0.062, style }) => (
  <div style={{ width: w, height: w * ratio, borderRadius: w * r, overflow: 'hidden', boxShadow: '0 40px 90px rgba(20,12,8,.35)', ...style }}>
    <Img src={staticFile(src)} style={{ width: '100%', height: '100%' }} />
  </div>
);

// Kahve halkası (logo motifi): vuruşta merkezden yayılan halka
const BeatRings: React.FC<{ f: number; beats: number[]; color: string; cx: number; cy: number }> = ({ f, beats, color, cx, cy }) => (
  <svg width={1080} height={1920} style={{ position: 'absolute' }}>
    {beats.filter((b) => f >= b && f < b + 40).map((b) => {
      const k = OUT(clamp((f - b) / 40));
      return <circle key={b} cx={cx} cy={cy} r={60 + 520 * k} fill="none" stroke={color} strokeWidth={10 - 7 * k} opacity={0.5 * (1 - k)} />;
    })}
  </svg>
);

// ---------------- sahneler ----------------
// 0–60 Kanca
const Hook: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill>
    <Bg c={PAPER} />
    <BeatRings f={f} beats={[0, 15, 30, 45]} color={AMBER} cx={540} cy={1080} />
    <Lines f={f} keep top={640} color={INK} lines={[
      { at: 0, t: 'Kahven', size: 150 }, { at: 15, t: 'seni', size: 150 }, { at: 30, t: 'ele', size: 150 }, { at: 45, t: 'veriyor.', size: 150, color: AMBER_D, i: true },
    ]} />
  </AbsoluteFill>
);

// 60–240 Kolay: gerçek kayıt, dokunuşlar vuruşta
const R0 = 72; // kaydın 1. karesi (dokunuşlar 90 / 104 / 120)
const Easy: React.FC<{ f: number }> = ({ f }) => {
  const rf = clamp(f - R0 + 1, 1, 147);
  const zoom = tw(f, 168, 192, 0, 1);
  const w = 600;
  const bump = pulse(f, 90, 4) + pulse(f, 104, 4) + pulse(f, 120, 4);
  return (
    <AbsoluteFill>
      <Bg c={PAPER} />
      <div style={{ position: 'absolute', inset: 0, scale: String(1 + 0.75 * zoom), translate: `0 ${120 * zoom}px`, transformOrigin: '540px 900px' }}>
        <Phone x={540} y={tw(f, 60, 76, 1500, 520)} w={w} rx={tw(f, 60, 90, 22, 6) - 6 * zoom} ry={tw(f, 60, 240, -14, 8, SOFT)} s={1 + 0.012 * bump}>
          <Img src={staticFile(`rec/f${String(rf).padStart(5, '0')}.jpg`)} style={{ position: 'absolute', width: w, height: (w * 1688) / 780 }} />
        </Phone>
      </div>
      <Lines f={f} top={240} color={INK} out={168} lines={[
        { at: 62, t: 'Kaydetmek kolay.', size: 96 }, { at: 90, t: 'Tür.', size: 120 }, { at: 105, t: 'Mekân.', size: 120 }, { at: 120, t: 'Kaydet.', size: 120, color: AMBER_D, i: true }, { at: 135, t: '3 dokunuş.', size: 120 },
      ]} />
      <Lines f={f} top={200} color={INK} lines={[{ at: 195, t: 'Her fincana', size: 100 }, { at: 210, t: 'bir skor.', size: 100, color: AMBER_D, i: true }]} keep />
    </AbsoluteFill>
  );
};

// 240–300 Köprü (270'te müzik susar)
const Bridge: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill>
    <Bg c={ESP} />
    <Lines f={f} keep top={700} color={CREAM} lines={[{ at: 240, t: 'Fincanlar', size: 140 }, { at: 255, t: 'birikir…', size: 140, color: AMBER_T, i: true }]} />
  </AbsoluteFill>
);

// 300–420 Damak tipi: kart çarpar, vuruşlarda tip değişir
const TYPES = ['card-foam.png', 'card-sweet.png', 'card-nomad.png', 'card-foam.png'];
const Identity: React.FC<{ f: number }> = ({ f }) => {
  const k = f < 360 ? 0 : f < 375 ? 1 : f < 390 ? 2 : 3;
  const sw = [360, 375, 390][k - 1];
  const slam = tw(f, 300, 312, 1.7, 1);
  const enter = k > 0 ? tw(f, sw, sw + 8, 1, 0) : 0;
  return (
    <AbsoluteFill>
      <Bg c={ESP} />
      <BeatRings f={f} beats={[300]} color={AMBER_T} cx={540} cy={1170} />
      <div style={{ position: 'absolute', left: 540 - 290, top: 640, perspective: 2400 }}>
        <div style={{ transform: `rotateY(${tw(f, 300, 420, -12, 10, SOFT)}deg) rotateX(4deg) scale(${slam}) translateX(${enter * 140}px)`, opacity: k > 0 ? 1 - enter * 0.6 : clamp((f - 300 + 1) / 2) }}>
          <Card src={TYPES[k]} w={580} ratio={1908 / 1074} />
        </div>
      </div>
      <Lines f={f} top={220} color={CREAM} out={360} keep lines={[{ at: 300, t: 'Damak tipin', size: 112 }, { at: 315, t: 'ortaya çıkar.', size: 112, color: AMBER_T, i: true }]} />
      <Lines f={f} top={250} color={CREAM} lines={[{ at: 360, t: 'Sen hangisisin?', size: 112 }]} />
    </AbsoluteFill>
  );
};

// 420–480 Evrim: kart döner, tip değişir
const Evolve: React.FC<{ f: number }> = ({ f }) => {
  const flip = tw(f, 420, 436, 90, 0);
  return (
    <AbsoluteFill>
      <Bg c={PAPER} />
      <div style={{ position: 'absolute', left: 540 - 280, top: 620, perspective: 2400 }}>
        <div style={{ transform: `rotateY(${flip + tw(f, 436, 480, 0, -8, SOFT)}deg)` }}>
          <Card src="evo.png" w={560} ratio={1908 / 1074} />
        </div>
      </div>
      <Lines f={f} keep top={220} color={INK} lines={[{ at: 420, t: 'Ve zamanla', size: 112 }, { at: 435, t: 'değişir.', size: 112, color: AMBER_D, i: true }]} />
    </AbsoluteFill>
  );
};

// 480–600 Damak Uyumu: telefon gelir, uyum kartı ekrandan fırlar
const Match: React.FC<{ f: number }> = ({ f }) => {
  const pop = tw(f, 540, 556, 0, 1);
  const w = 560;
  return (
    <AbsoluteFill>
      <Bg c={AMBER} />
      <Phone x={tw(f, 480, 496, 1500, 540)} y={600 + 120 * pop} w={w} rx={8} ry={tw(f, 480, 540, 24, 8, SOFT) - 14 * pop} s={1 - 0.12 * pop} shade={0.45 * pop}>
        <Screen src="scr/match.png" w={w} />
      </Phone>
      {f >= 540 && (
        <div style={{ position: 'absolute', left: 540 - 330, top: tw(f, 540, 556, 1000, 520), perspective: 2400, opacity: clamp((f - 540 + 1) / 3) }}>
          <div style={{ transform: `rotateY(${tw(f, 540, 600, 14, -6, SOFT)}deg) rotateX(${10 * (1 - pop)}deg) scale(${0.55 + 0.45 * pop})` }}>
            <Card src="match-card.png" w={660} ratio={1252 / 700} r={0.05} />
          </div>
        </div>
      )}
      <Lines f={f} keep top={200} color={ESP} out={540} lines={[{ at: 480, t: 'Arkadaşınla', size: 104 }, { at: 495, t: 'uyumunuz', size: 104 }, { at: 510, t: 'kaç?', size: 104, color: CREAM, i: true }]} />
      <Lines f={f} top={240} color={ESP} lines={[{ at: 555, t: 'Kodla eşleş.', size: 104 }]} out={9999} />
    </AbsoluteFill>
  );
};

// Bento kutusu
const Tile: React.FC<{ f: number; at: number; x: number; y: number; w: number; h: number; children: React.ReactNode; bg?: string }> = ({ f, at, x, y, w, h, children, bg = W_BG }) => {
  if (f < at) return null;
  const p = OUT(clamp((f - at) / 10));
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, height: h, borderRadius: 44, overflow: 'hidden', background: bg, boxShadow: '0 24px 60px rgba(30,20,16,.18)', opacity: clamp((f - at + 1) / 3), scale: String(0.86 + 0.14 * p), translate: `0 ${(1 - p) * 60}px` }}>
      {children}
    </div>
  );
};
const Fill: React.FC<{ src: string; pos?: string; scale?: number }> = ({ src, pos = 'top', scale = 1 }) => (
  <Img src={staticFile(src)} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: pos, scale: String(scale), transformOrigin: 'top center' }} />
);

// 600–720 Koleksiyon
const Collect: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill>
    <Bg c={PAPER} />
    <div style={{ position: 'absolute', inset: 0, scale: String(tw(f, 600, 720, 1, 1.05, SOFT)), transformOrigin: '540px 1100px' }}>
      <Tile f={f} at={615} x={60} y={520} w={470} h={640}><Fill src="t-passport.png" /></Tile>
      <Tile f={f} at={630} x={550} y={520} w={470} h={640}><Fill src="t-badges.png" /></Tile>
      <Tile f={f} at={645} x={60} y={1180} w={960} h={600} bg={INK}><Fill src="wall-card.png" pos="top" /></Tile>
    </div>
    <Lines f={f} keep top={210} color={INK} lines={[{ at: 600, t: 'Her fincan', size: 112 }, { at: 615, t: 'bir iz bırakır.', size: 112, color: AMBER_D, i: true }]} />
  </AbsoluteFill>
);

// iOS widget çizimleri (uygulamadaki widget'ların sade yeniden çizimi)
const Bean: React.FC<{ s: number; c: string }> = ({ s, c }) => (
  <svg width={s} height={s} viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="7.5" ry="10" transform="rotate(30 12 12)" fill={c} /><path d="M8.5 5.5 C 13 9, 11 15, 15.5 18.5" stroke={W_BG} strokeWidth="1.6" fill="none" transform="rotate(0)" /></svg>
);
const StreakWidget: React.FC = () => (
  <div style={{ padding: 40, height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontFamily: SANS, fontWeight: 700, fontSize: 30, color: MUTED }}><Bean s={34} c={AMBER} /> Seri</div>
    <div><div style={{ fontFamily: SERIF, fontWeight: 800, fontSize: 150, lineHeight: 0.9, color: INK }}>30</div><div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 32, color: MUTED }}>gün üst üste</div></div>
  </div>
);
const WeekWidget: React.FC = () => {
  const h = [3, 2, 4, 1, 2, 3, 2];
  return (
    <div style={{ padding: 40, height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
      <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 30, color: MUTED }}>Bu hafta</div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 14, height: 170 }}>
        {h.map((v, i) => <div key={i} style={{ flex: 1, height: `${v * 25}%`, borderRadius: 12, background: i === 6 ? AMBER : INK, opacity: i === 6 ? 1 : 0.85 }} />)}
      </div>
      <div style={{ display: 'flex', gap: 14, fontFamily: SANS, fontWeight: 700, fontSize: 24, color: MUTED }}>{['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'].map((d) => <div key={d} style={{ flex: 1, textAlign: 'center' }}>{d}</div>)}</div>
    </div>
  );
};
const LockWidget: React.FC = () => (
  <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 50, background: 'linear-gradient(#000,#000)' }}>
    <div style={{ fontFamily: SANS, fontWeight: 300, fontSize: 150, color: '#F3EEE8', letterSpacing: -4 }}>9:41</div>
    <div style={{ width: 150, height: 150, borderRadius: 75, border: '10px solid rgba(243,238,232,.3)', borderTopColor: '#F3EEE8', borderRightColor: '#F3EEE8', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column' }}>
      <Bean s={30} c="#F3EEE8" /><div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 40, color: '#F3EEE8' }}>30</div>
    </div>
  </div>
);

// 720–840 Alışkanlık
const Habit: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill>
    <Bg c={ESP} />
    <div style={{ position: 'absolute', inset: 0, scale: String(tw(f, 720, 840, 1, 1.05, SOFT)), transformOrigin: '540px 1100px' }}>
      <Tile f={f} at={735} x={60} y={520} w={470} h={470}><StreakWidget /></Tile>
      <Tile f={f} at={750} x={550} y={520} w={470} h={470}><WeekWidget /></Tile>
      <Tile f={f} at={765} x={60} y={1010} w={960} h={330} bg="#000"><LockWidget /></Tile>
      <Tile f={f} at={780} x={60} y={1360} w={960} h={390}><Fill src="t-rescue.png" pos="center" /></Tile>
    </div>
    <Lines f={f} keep top={210} color={CREAM} lines={[{ at: 720, t: 'Serini', size: 112 }, { at: 735, t: 'bozma.', size: 112, color: AMBER_T, i: true }]} />
  </AbsoluteFill>
);

// 840–960 Haftalık özet: slaytlar vuruşta değişir
const Weekly: React.FC<{ f: number }> = ({ f }) => {
  const k = clamp(Math.floor((f - 855) / 15) + 2, 1, 7);
  const w = 540;
  const flick = pulse(f, 855 + (k - 2) * 15, 3);
  return (
    <AbsoluteFill>
      <Bg c={PAPER} />
      <Phone x={540} y={tw(f, 840, 856, 1400, 640)} w={w} rx={6} ry={tw(f, 840, 960, 10, -10, SOFT)} s={1 + 0.01 * flick}>
        <Screen src={`scr/week${k}.png`} w={w} />
      </Phone>
      <Lines f={f} keep top={190} color={INK} lines={[{ at: 840, t: 'Her hafta', size: 104 }, { at: 855, t: 'damak özetin', size: 104 }, { at: 870, t: 'hazır.', size: 104, color: AMBER_D, i: true }]} />
    </AbsoluteFill>
  );
};

// 960–1020 Gizlilik
const Privacy: React.FC<{ f: number }> = ({ f }) => (
  <AbsoluteFill>
    <Bg c={ESP} />
    <Lines f={f} keep top={680} color={CREAM} lines={[{ at: 960, t: 'Hesap yok.', size: 120 }, { at: 990, t: 'Verilerin', size: 120, color: AMBER_T, i: true }, { at: 1005, t: 'telefonunda.', size: 120, color: AMBER_T, i: true }]} />
  </AbsoluteFill>
);

// 1020–1200 Kapanış (1020–1035 sessiz boş kare, 1035'te simge iner)
const End: React.FC<{ f: number }> = ({ f }) => {
  const s = tw(f, 1035, 1047, 1.45, 1);
  return (
    <AbsoluteFill>
      <Bg c={PAPER} />
      <BeatRings f={f} beats={[1035]} color={AMBER} cx={540} cy={800} />
      {f >= 1035 && <Img src={staticFile('icon.png')} style={{ position: 'absolute', left: 540 - 130, top: 670, width: 260, height: 260, borderRadius: 58, boxShadow: '0 30px 60px rgba(43,26,18,.22)', scale: String(s), opacity: clamp((f - 1035 + 1) / 2) }} />}
      <Lines f={f} top={980} color={INK} lines={[{ at: 1050, t: 'Cupped', size: 150 }]} />
      {f >= 1080 && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: 1190, textAlign: 'center', fontFamily: SANS, fontWeight: 700, fontSize: 50, color: MUTED, opacity: clamp((f - 1080) / 8), translate: `0 ${tw(f, 1080, 1092, 24, 0)}px` }}>Yakında App Store’da</div>
      )}
      {f >= 1110 && (
        <div style={{ position: 'absolute', left: 540 - 190, top: 1300, width: 380, height: 110, borderRadius: 55, background: INK, color: CREAM, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: SANS, fontWeight: 800, fontSize: 46, scale: String(tw(f, 1110, 1122, 0.7, 1)), opacity: clamp((f - 1110 + 1) / 3) }}>Takip et</div>
      )}
    </AbsoluteFill>
  );
};

export const Launch: React.FC<{ audio?: boolean }> = ({ audio = true }) => {
  useFonts();
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: PAPER }}>
      {audio && <Audio src={staticFile('launch-mix.wav')} />}
      {f < 60 && <Hook f={f} />}
      {f >= 60 && f < 240 && <Easy f={f} />}
      {f >= 240 && f < 300 && <Bridge f={f} />}
      {f >= 300 && f < 420 && <Identity f={f} />}
      {f >= 420 && f < 480 && <Evolve f={f} />}
      {f >= 480 && f < 600 && <Match f={f} />}
      {f >= 600 && f < 720 && <Collect f={f} />}
      {f >= 720 && f < 840 && <Habit f={f} />}
      {f >= 840 && f < 960 && <Weekly f={f} />}
      {f >= 960 && f < 1020 && <Privacy f={f} />}
      {f >= 1020 && <End f={f} />}
    </AbsoluteFill>
  );
};
