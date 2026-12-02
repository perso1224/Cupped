import React, { useEffect, useState } from 'react';
import { AbsoluteFill, Audio, Img, continueRender, delayRender, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, Easing } from 'remotion';
import marks from './heroMarks.json';

// Renkler
const INK = '#2B1A12', DARK = '#15110E', CREAM = '#F6E6D1', PAPER = '#FAF8F5', AMBER = '#D98B2B', AMBER_T = '#E9A75A', RED = '#9E3B2C', AMBER_D = '#B86E1E';
const SERIF = 'Fraunces', SANS = 'Inter, sans-serif';
const CUP = { x: 540, y: 1080, r: 230 };

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ez = (f: number, a: number, b: number, e = Easing.out(Easing.cubic)) => e(clamp((f - a) / (b - a)));
const inOut = (f: number, a: number, b: number) => Easing.inOut(Easing.cubic)(clamp((f - a) / (b - a)));

function useFonts() {
  const [h] = useState(() => delayRender('fonts'));
  useEffect(() => {
    const list = [
      new FontFace(SERIF, `url(${staticFile('Fraunces_700Bold.ttf')})`, { weight: '700' }),
      new FontFace(SERIF, `url(${staticFile('Fraunces_800ExtraBold.ttf')})`, { weight: '800' }),
      new FontFace(SERIF, `url(${staticFile('Fraunces_800ExtraBold_Italic.ttf')})`, { weight: '800', style: 'italic' }),
    ];
    Promise.all(list.map((f) => f.load())).then((fs) => { fs.forEach((f) => document.fonts.add(f)); continueRender(h); });
  }, [h]);
}

// ---------- ortak parçalar ----------
const Paper: React.FC<{ dark?: boolean }> = ({ dark }) => (
  <AbsoluteFill style={{ background: dark ? DARK : PAPER }}>
    {!dark && (
      <svg width={1080} height={1920} style={{ position: 'absolute' }}>
        {/* köşelerde soluk kahve halkası lekeleri */}
        <g opacity={0.08} fill="none" stroke={INK}>
          <path d="M 860 140 a 150 150 0 1 1 -40 -100" strokeWidth={10} strokeLinecap="round" />
          <path d="M 868 150 a 140 140 0 1 1 -30 -96" strokeWidth={3} />
          <path d="M 150 1700 a 120 120 0 1 0 60 -110" strokeWidth={9} strokeLinecap="round" />
        </g>
      </svg>
    )}
    <Img src={staticFile('grain.png')} style={{ position: 'absolute', width: 1080, height: 1920, opacity: dark ? 0.5 : 0.8 }} />
  </AbsoluteFill>
);

type W = { t: string; c?: string; i?: boolean; br?: boolean; big?: number; tight?: boolean };
// Kelime kelime giren, aşağıdan yukarı maskeyle çıkan metin
const Words: React.FC<{ words: W[]; at: number; step?: number; out?: number; top: number; size: number; color: string; weight?: number; ats?: number[]; left?: number; shakeWord?: number }> = ({ words, at, step = 3, out, top, size, color, weight = 800, ats, left = 80, shakeWord }) => {
  const f = useCurrentFrame();
  if (f < at - 1 || (out != null && f > out + 6)) return null;
  const clip = out != null ? ez(f, out, out + 6) * 100 : 0;
  return (
    <div style={{ position: 'absolute', left, right: 80, top, fontFamily: SERIF, fontWeight: weight, fontSize: size, lineHeight: 1.12, color, clipPath: `inset(-20% 0 ${clip}% 0)`, letterSpacing: -0.5 }}>
      {words.map((w, k) => {
        if (w.br) return <br key={k} />;
        const s = ats ? ats[k] : at + k * step;
        const p = clamp((f - s) / 5);
        const e = Easing.out(Easing.cubic)(p);
        const shake = shakeWord === k && f >= s && f < s + 6 ? (f % 2 ? 2 : -2) : 0;
        return (
          <span key={k} style={{ display: 'inline-block', marginRight: w.tight ? 0 : '0.24em', opacity: clamp((f - s) / 2), transform: `translate(${shake}px, ${(1 - e) * 8}px) scale(${1.12 - 0.12 * e})`, transformOrigin: '50% 80%', color: w.c ?? color, fontStyle: w.i ? 'italic' : 'normal', fontSize: w.big ? size * w.big : undefined }}>
            {w.t}
          </span>
        );
      })}
    </div>
  );
};
const words = (s: string, style: Record<string, Partial<W>> = {}): W[] =>
  s.split(' ').flatMap((t) => (t === '/' ? [{ t: '', br: true }] : [{ t, ...(style[t] ?? {}) }]));

// Damga: tek karede iner (sert yay), hafif çöküş
const Stamp: React.FC<{ at: number; x: number; y: number; rot: number; children: React.ReactNode; color?: string; style?: React.CSSProperties; still?: boolean }> = ({ at, x, y, rot, children, color = RED, style, still }) => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  if (f < at) return null;
  const s = still ? 1 : spring({ frame: f - at, fps, config: { stiffness: 400, damping: 30 } });
  const sc = 1.35 - 0.35 * s;
  return (
    <div style={{ position: 'absolute', left: x, top: y, transform: `translate(-50%,-50%) rotate(${rot}deg) scale(${sc})`, opacity: still ? 0.94 : Math.min(0.94, (f - at + 1) / 2), color, border: `6px solid ${color}`, borderRadius: 14, padding: '10px 22px', mixBlendMode: 'multiply', ...style }}>
      {children}
    </div>
  );
};

// Üstten Türk kahvesi fincanı (logo halkaları kahvenin yüzeyinde)
const CupTop: React.FC<{ foam?: boolean }> = ({ foam }) => {
  const f = useCurrentFrame();
  const fl = f % 450; // döngü: son karelerde de aynı
  return (
    <svg width={1080} height={1920} style={{ position: 'absolute' }}>
      <ellipse cx={CUP.x + 12} cy={CUP.y + 22} rx={330} ry={330} fill={INK} opacity={0.08} />
      <circle cx={CUP.x} cy={CUP.y} r={320} fill="#F3EBDD" stroke={INK} strokeWidth={5} />
      <circle cx={CUP.x} cy={CUP.y} r={262} fill="none" stroke={INK} strokeWidth={2} opacity={0.35} />
      <rect x={CUP.x + CUP.r - 6} y={CUP.y - 34} width={92} height={68} rx={34} fill="#FFFDF8" stroke={INK} strokeWidth={6} />
      <circle cx={CUP.x} cy={CUP.y} r={CUP.r} fill="#FFFDF8" stroke={INK} strokeWidth={6} />
      <circle cx={CUP.x} cy={CUP.y} r={CUP.r - 30} fill="#3A2215" />
      {foam && <circle cx={CUP.x} cy={CUP.y} r={CUP.r - 30} fill="#C9A37A" opacity={0.9} />}
      {[160, 125, 92, 60, 30].map((r, i) => {
        const k = ez(fl, 4 + i * 2, 16 + i * 2);
        const bump = 1 + 0.03 * Math.sin(Math.PI * clamp((fl - 4 - i * 2) / 12));
        return <circle key={r} cx={CUP.x} cy={CUP.y} r={r * bump} fill="none" stroke={foam ? '#8A6440' : AMBER} strokeWidth={5} opacity={0.15 + 0.6 * k} />;
      })}
      <circle cx={CUP.x} cy={CUP.y} r={10} fill={foam ? '#8A6440' : AMBER} />
    </svg>
  );
};

// Yandan Türk kahvesi fincanı + tabak (kapatma sahnesi)
const CupSide: React.FC<{ rot: number; dy: number; color?: string; stroke?: string }> = ({ rot, dy, color = '#FFFDF8', stroke = INK }) => (
  <svg width={1080} height={1920} style={{ position: 'absolute' }}>
    <ellipse cx={540} cy={1110} rx={250} ry={34} fill={color} stroke={stroke} strokeWidth={6} />
    <ellipse cx={540} cy={1104} rx={140} ry={14} fill="none" stroke={stroke} strokeWidth={3} opacity={0.4} />
    <g transform={`translate(0 ${dy}) rotate(${rot} 540 980)`}>
      <path d="M 430 880 L 650 880 Q 640 1060 560 1090 L 520 1090 Q 440 1060 430 880 Z" fill={color} stroke={stroke} strokeWidth={7} strokeLinejoin="round" />
      <path d="M 646 920 q 70 0 60 60 q -10 50 -78 60" fill="none" stroke={stroke} strokeWidth={7} strokeLinecap="round" />
      <path d="M 445 930 Q 540 950 637 930" fill="none" stroke={stroke} strokeWidth={3} opacity={0.4} />
    </g>
  </svg>
);

const Card: React.FC<{ src: string; x: number; y: number; w: number; style?: React.CSSProperties }> = ({ src, x, y, w, style }) => (
  <div style={{ position: 'absolute', left: x, top: y, width: w, height: (w * 1909) / 1074, borderRadius: w * 0.062, overflow: 'hidden', boxShadow: '0 30px 60px rgba(21,17,14,.28)', ...style }}>
    <Img src={staticFile(src)} style={{ width: '100%', height: '100%' }} />
  </div>
);
const VISA: React.FC<{ at: number; x: number; y: number; rot: number; name?: string }> = ({ at, x, y, rot, name }) => (
  <Stamp at={at} x={x} y={y} rot={rot} style={{ background: 'rgba(250,248,245,.0)', textAlign: 'center', minWidth: 200 }}>
    <div style={{ fontFamily: SANS, fontWeight: 800, fontSize: 24, letterSpacing: '0.3em' }}>VİZE</div>
    <div style={{ fontFamily: SERIF, fontWeight: 800, fontStyle: 'italic', fontSize: 40, minHeight: 44, borderTop: `3px solid ${RED}`, marginTop: 6, paddingTop: 4 }}>{name ?? ' '}</div>
  </Stamp>
);

// Elle çizilmiş daire (dokunuş işareti)
const Scribble: React.FC<{ at: number; x: number; y: number; rx: number; ry: number }> = ({ at, x, y, rx, ry }) => {
  const f = useCurrentFrame();
  if (f < at || f > at + 26) return null;
  const C = 2 * Math.PI * Math.sqrt((rx * rx + ry * ry) / 2) * 1.08;
  const k = ez(f, at, at + 8);
  return (
    <svg style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }} width={1} height={1}>
      <ellipse cx={x} cy={y} rx={rx} ry={ry} fill="none" stroke={AMBER} strokeWidth={7} strokeLinecap="round" transform={`rotate(-5 ${x} ${y})`}
        strokeDasharray={C} strokeDashoffset={C * (1 - k)} opacity={1 - ez(f, at + 18, at + 26)} />
    </svg>
  );
};

// ---------- sahneler ----------
const HOOKS = {
  A: words('Kahven senin / hakkında bir şey / söylüyor.', { senin: { c: AMBER_D, i: true } }),
  B: words('Fincanın dibine / değil, damağına / bak.', { 'damağına': { c: AMBER_D, i: true } }),
  C: words('Köpüksüz / Türk kahvesi / içene', {}),
};

const SceneCup: React.FC<{ hook: 'A' | 'B' | 'C'; text: boolean }> = ({ hook, text }) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      <Paper />
      <CupTop foam={hook !== 'C'} />
      {text && (
        <>
          <div style={{ position: 'absolute', left: 80, top: 250, fontFamily: SERIF, fontWeight: 800, fontSize: 112, lineHeight: 1.08, color: INK, letterSpacing: -1 }}>
            {HOOKS[hook].map((w, k) => (w.br ? <br key={k} /> : (
              <span key={k} style={{ marginRight: '0.24em', color: w.c, fontStyle: w.i ? 'italic' : 'normal', position: 'relative' }}>
                {w.t}
                {hook === 'B' && w.t === 'dibine' && (
                  <span style={{ position: 'absolute', left: -6, top: '52%', height: 9, background: RED, borderRadius: 5, width: `${55 + 45 * ez(f, 0, 10)}%` }} />
                )}
              </span>
            )))}
          </div>
          {hook === 'C' && (
            <Stamp at={0} still x={560} y={680} rot={-8} style={{ padding: '6px 34px' }}>
              <div style={{ fontFamily: SERIF, fontWeight: 800, fontSize: 124, letterSpacing: 4, lineHeight: 1.1 }}>GÜVENME</div>
            </Stamp>
          )}
        </>
      )}
    </AbsoluteFill>
  );
};

const REC_SCALE = 760 / 780; // kayıt ölçeği (≤1)
const recOff = (f: number) => {
  // kaydın görünen penceresi (css piksel üst kenarı)
  if (f < 70) return 40;
  if (f < 86) return 40 + 250 * inOut(f, 70, 80);
  return 290 - 290 * inOut(f, 86, 100);
};

const SceneRecord: React.FC = () => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const rf = clamp(f - 35 + 1, 1, 147);
  const off = recOff(f);
  const px = 2 * REC_SCALE; // css piksel → ekran pikseli
  const taps = (marks as any).taps as { f: number; x: number; y: number }[];
  const t0 = 35 - 1 + taps[0].f, t1 = 35 - 1 + taps[2].f; // sayaç başı/sonu (gerçek)
  const secs = clamp((f - t0) / fps, 0, (t1 - t0) / fps);
  const done = f >= t1;
  const pop = done ? 1 + 0.12 * Math.max(0, 1 - (f - t1) / 8) : 1;
  return (
    <AbsoluteFill>
      <Paper />
      <div style={{ position: 'absolute', left: 140, top: 420, width: 800, height: 1100, background: '#FFFDF8', padding: 20, transform: 'rotate(-1.5deg)', boxShadow: '0 20px 44px rgba(43,26,18,.2)', borderRadius: 10 }}>
        <div style={{ position: 'relative', width: 760, height: 1060, overflow: 'hidden', borderRadius: 8 }}>
          <Img src={staticFile(`rec/f${String(rf).padStart(5, '0')}.jpg`)} style={{ position: 'absolute', left: 0, top: -off * px, width: 760, height: 1688 * REC_SCALE }} />
          {taps.map((t, i) => (
            <Scribble key={i} at={35 - 1 + t.f} x={t.x * px} y={(t.y - off) * px} rx={i === 2 ? 330 : 120} ry={i === 2 ? 62 : 52} />
          ))}
        </div>
      </div>
      {f >= t0 - 8 && f < 104 && (
        <div style={{ position: 'absolute', left: 770, top: 386, transform: `rotate(3deg) scale(${pop * (0.6 + 0.4 * ez(f, t0 - 8, t0 - 2))})`, background: done ? AMBER : INK, color: done ? DARK : CREAM, fontFamily: SANS, fontWeight: 800, fontSize: 40, padding: '12px 26px', borderRadius: 40, fontVariantNumeric: 'tabular-nums', boxShadow: '0 8px 20px rgba(43,26,18,.25)' }}>
          {secs.toFixed(1).replace('.', ',')} sn
        </div>
      )}
      <Words words={words('Fincanını kaydet.', { 'kaydet.': { c: RED, i: true } })} at={40} step={5} out={100} top={250} size={92} color={INK} />
      {f >= 104 && <Words words={[{ t: 'Fincanların' }, { t: '', br: true }, { t: 'biriktikçe', tight: true }, { t: '.', c: RED, tight: true }, { t: '.', c: RED, tight: true }, { t: '.', c: RED, tight: true }]} at={104} ats={[104, 0, 107, 110, 116, 122]} top={250} size={92} color={INK} />}
    </AbsoluteFill>
  );
};

const SceneFlip: React.FC = () => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const dark = f >= 147;
  if (!dark) {
    const k = inOut(f, 138, 146);
    return (
      <AbsoluteFill>
        <Paper />
        <CupSide rot={180 * k} dy={-240 * (1 - k) + 40 * k} />
      </AbsoluteFill>
    );
  }
  const lift = f >= 154 ? spring({ frame: f - 154, fps, config: { stiffness: 170, damping: 20 } }) : 0;
  const press = f >= 154 ? 1.06 - 0.06 * ez(f, 154, 160) : 1;
  return (
    <AbsoluteFill>
      <Paper dark />
      {f >= 154 && <Card src="card-foam.png" x={230} y={440} w={620} style={{ transform: `scale(${press})` }} />}
      <div style={{ position: 'absolute', inset: 0, transform: `translateY(${-1500 * lift}px)` }}>
        <CupSide rot={180} dy={40} color="#2A1D16" stroke="#3B2A1F" />
      </div>
      {f >= 156 && (
        <div style={{ position: 'absolute', left: 80, top: 232, fontFamily: SANS, fontWeight: 800, fontSize: 28, letterSpacing: '0.16em', color: AMBER_T, opacity: ez(f, 156, 160) }}>FAL DEĞİL, DAMAK.</div>
      )}
      <Words words={words('Köpüksüz Türk kahvesi / senin için küçük bir skandal.', { 'skandal.': { c: AMBER_T, i: true, big: 1.2 } })} at={158} step={3} out={202} top={280} size={58} weight={700} color={CREAM} shakeWord={8} />
      <Stamp at={173} x={700} y={1400} rot={-10} color={AMBER_T} style={{ mixBlendMode: 'normal' }}>
        <div style={{ fontFamily: SANS, fontWeight: 800, fontSize: 46, letterSpacing: '0.12em' }}>ONAYLANDI</div>
      </Stamp>
    </AbsoluteFill>
  );
};

const EMB = { x: 540, y: 440 + 0.372 * 1102 };
const SceneTypes: React.FC = () => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const outSweet = f >= 277 ? spring({ frame: f - 277, fps, config: { stiffness: 220, damping: 26 } }) : 0;
  const inNomad = f >= 277 ? spring({ frame: f - 277, fps, config: { stiffness: 170, damping: 20 } }) : 0;
  return (
    <AbsoluteFill>
      <Paper />
      <Card src="card-sweet.png" x={230 + 1100 * outSweet} y={440} w={620} style={{ transform: `rotate(${8 * outSweet}deg)` }} />
      {f < 286 && <VISA at={225} x={760} y={520} rot={-7} name="Tatlı Dengeci" />}
      {f >= 277 && <Card src="card-nomad.png" x={230 - 1100 * (1 - inNomad)} y={440} w={620} style={{ transform: `rotate(${-6 * (1 - inNomad)}deg)` }} />}
      <VISA at={277} x={210} y={600} rot={-11} />
      <VISA at={286} x={850} y={960} rot={8} />
      <VISA at={294} x={200} y={1300} rot={6} />
      <Stamp at={312} x={780} y={1380} rot={-12} style={{ borderRadius: '50%', width: 190, height: 190, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ fontFamily: SERIF, fontWeight: 800, fontSize: 120, lineHeight: 1, marginTop: -14 }}>@</div>
      </Stamp>
      <Words words={words('Hayat yeterince acı,', { 'acı,': { c: RED, i: true } })} at={212} step={4} out={270} top={270} size={60} weight={700} color={INK} />
      <Words words={words('fincanın en azından / tatlı olsun.', { tatlı: { c: AMBER_D, i: true } })} at={242} step={3} out={270} top={340} size={60} weight={700} color={INK} />
      <Words words={words('Aynı kafeye iki kez gitmek', {})} at={279} step={3} out={308} top={270} size={60} weight={700} color={INK} />
      <Words words={words('neredeyse taahhüt.', { 'taahhüt.': { c: RED, i: true } })} at={294} step={5} out={308} top={340} size={60} weight={700} color={INK} />
      <Words words={words('Böyle bir arkadaşını / etiketle.', { 'etiketle.': { c: RED, i: true, big: 1.25 } })} at={314} step={4} top={270} size={60} weight={700} color={INK} />
    </AbsoluteFill>
  );
};

const SceneFan: React.FC = () => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const cards: [string, number, number, number][] = [['card-sweet.png', -17, 346, -150], ['card-nomad.png', 17, 349, 150], ['card-foam.png', 0, 352, 0]];
  return (
    <AbsoluteFill>
      <Paper />
      {cards.map(([src, rot, at, dx]) => {
        const s = f >= at ? spring({ frame: f - at, fps, config: { stiffness: 190, damping: 22 } }) : 0;
        return <Card key={src} src={src} x={340 + dx * s} y={720 + 700 * (1 - s)} w={400} style={{ transformOrigin: '50% 100%', transform: `rotate(${rot * s}deg)` }} />;
      })}
      <Words words={words('Sen hangisisin?', { 'hangisisin?': { c: RED, i: true } })} at={346} step={4} top={250} size={100} color={INK} />
      <Words words={words('Yorumda yaz.', {})} at={363} step={4} top={385} size={66} weight={700} color={AMBER_D} />
    </AbsoluteFill>
  );
};

const SceneEvo: React.FC = () => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const s = spring({ frame: f - 398, fps, config: { stiffness: 170, damping: 20 } });
  const W = 760, H = 0.46 * 1909 * (W / 1074);
  const ay = 560 + H * 0.94; const C = 2 * Math.PI * 70;
  return (
    <AbsoluteFill>
      <Paper />
      <div style={{ position: 'absolute', left: 160, top: 560 - 900 * (1 - s), width: W, height: H, overflow: 'hidden', borderRadius: '46px 46px 0 0', boxShadow: '0 30px 60px rgba(21,17,14,.25)' }}>
        <Img src={staticFile('evo.png')} style={{ width: W, height: (W * 1909) / 1074 }} />
      </div>
      {f >= 415 && (
        <svg width={1080} height={1920} style={{ position: 'absolute' }}>
          <circle cx={540} cy={ay} r={70} fill="none" stroke={AMBER} strokeWidth={7} strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - ez(f, 415, 433))} transform={`rotate(-90 540 ${ay})`} />
        </svg>
      )}
      <Words words={words('Tipin / değişebilir de…', { 'de…': { c: RED, i: true } })} at={400} step={4} top={250} size={96} color={INK} />
      {f >= 405 && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: 1440, textAlign: 'center', fontFamily: SANS, fontWeight: 700, fontSize: 34, color: '#6B5446', letterSpacing: '0.04em', opacity: ez(f, 405, 412) }}>
          Cupped · yakında · takip et
        </div>
      )}
    </AbsoluteFill>
  );
};

export const Hero: React.FC<{ hook: 'A' | 'B' | 'C'; audio?: 'mix' | 'foley' | 'none' }> = ({ hook, audio = 'mix' }) => {
  useFonts();
  const f = useCurrentFrame();
  const iris = interpolate(f, [35, 47], [CUP.r - 30, 2300], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic) });
  const ring = interpolate(f, [208, 220], [70, 2300], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic) });
  const back = interpolate(f, [437, 449], [0, 2300], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.in(Easing.cubic) });
  return (
    <AbsoluteFill style={{ background: PAPER }}>
      {audio !== 'none' && <Audio src={staticFile(`${audio}.wav`)} />}
      {f < 47 && <SceneCup hook={hook} text />}
      {f >= 35 && f < 138 && (
        <AbsoluteFill style={{ clipPath: `circle(${iris}px at ${CUP.x}px ${CUP.y}px)` }}><SceneRecord /></AbsoluteFill>
      )}
      {f >= 138 && f < 220 && <SceneFlip />}
      {f >= 208 && f < 346 && (
        <AbsoluteFill style={{ clipPath: `circle(${ring}px at ${EMB.x}px ${EMB.y}px)` }}><SceneTypes /></AbsoluteFill>
      )}
      {f >= 346 && f < 398 && <SceneFan />}
      {f >= 398 && <SceneEvo />}
      {f >= 437 && (
        <AbsoluteFill style={{ clipPath: `circle(${back}px at ${CUP.x}px ${CUP.y}px)` }}><SceneCup hook={hook} text={false} /></AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
