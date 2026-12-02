import React, { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { RoundedBox, Environment, Lightformer } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
// Doku değişince tuvali hemen yeniden çiz (Remotion tuvali yalnız kare değişince çizer)
const useRedraw = (dep: unknown) => { const { advance } = useThree(); React.useLayoutEffect(() => { advance(performance.now()); }, [dep, advance]); };
import { continueRender, delayRender, staticFile } from 'remotion';

// Görsel dokuları DOM tarafında yüklenir (tuval içindeki efektler ekran görüntüsünden sonra çalışabiliyor).
const cache = new Map<string, THREE.Texture>();
const pending = new Map<string, Promise<void>>();
const order: string[] = []; // kayıt kareleri için küçük önbellek (bellek dolmasın)
function load(s: string) {
  if (cache.has(s)) return Promise.resolve();
  if (!pending.has(s)) {
    pending.set(s, new Promise<void>((res) => {
      new THREE.TextureLoader().load(staticFile(s), (t) => {
        t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; cache.set(s, t);
        if (s.startsWith('rec/')) { order.push(s); while (order.length > 8) { const old = order.shift()!; cache.get(old)?.dispose(); cache.delete(old); } }
        pending.delete(s); res();
      }, undefined, () => { pending.delete(s); res(); });
    }));
  }
  return pending.get(s)!;
}
// Eksik doku varsa render sırasında (efekt beklemeden) delayRender açılır; doku gelince yeniden çizilip bırakılır.
export function useTextures(srcs: string[]) {
  const [, force] = useState(0);
  const missing = srcs.filter((s) => !cache.has(s));
  const key = missing.join('|');
  const hRef = React.useRef<{ key: string; h: number } | null>(null);
  if (missing.length && (!hRef.current || hRef.current.key !== key)) {
    const h = delayRender('tex ' + key.slice(0, 60));
    hRef.current = { key, h };
    Promise.all(missing.map(load)).then(() => {
      force((x) => x + 1);
      requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => continueRender(h), 30)));
    });
  }
  return (s: string) => cache.get(s) ?? null;
}
export const texOf = (s: string) => cache.get(s) ?? null;

// Köşeleri yuvarlatılmış düzlem (UV 0..1)
export function roundedPlane(w: number, h: number, r: number) {
  const s = new THREE.Shape(); const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ShapeGeometry(s, 24);
  const p = g.attributes.position; const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - x) / w, (p.getY(i) - y) / h);
  return g;
}

export const SW = 1, SH = 1688 / 780; // ekran ölçüsü (birim)
const BW = SW + 0.1, BH = SH + 0.1, BR = 0.17, DEP = 0.11; // gövde
function roundedShape(w: number, h: number, r: number) {
  const s = new THREE.Shape(); const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
const bodyGeo = (() => {
  const g = new THREE.ExtrudeGeometry(roundedShape(BW - 0.03, BH - 0.03, BR - 0.015), { depth: DEP, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.015, bevelSegments: 4, curveSegments: 32 });
  g.translate(0, 0, -DEP / 2); return g;
})();
// Doğal titanyum benzeri telefon: düz yanlar, ince siyah çerçeve, yan tuşlar, arkada mat cam ve üç lensli kamera çıkıntısı (logo yok).
export const Phone3D: React.FC<{ src: string; position?: [number, number, number]; rotation?: [number, number, number]; scale?: number; dim?: number }> = ({ src, position = [0, 0, 0], rotation = [0, 0, 0], scale = 1, dim = 0 }) => {
  const tex = texOf(src);
  useRedraw(tex);
  const screen = useMemo(() => roundedPlane(SW, SH, 0.13), []);
  const bezel = useMemo(() => roundedPlane(BW - 0.02, BH - 0.02, BR - 0.01), []);
  const back = useMemo(() => roundedPlane(BW - 0.03, BH - 0.03, BR - 0.015), []);
  const island = useMemo(() => roundedPlane(0.3, 0.085, 0.0425), []);
  const zf = DEP / 2 + 0.013, zb = -DEP / 2 - 0.013;
  const btn = (x: number, y: number, h: number) => (
    <RoundedBox args={[0.022, h, 0.04]} radius={0.01} smoothness={3} position={[x, y, 0]}><meshPhysicalMaterial color="#b8b4ae" metalness={1} roughness={0.3} /></RoundedBox>
  );
  return (
    <group position={position} rotation={rotation} scale={scale}>
      <mesh geometry={bodyGeo}><meshPhysicalMaterial color="#c9c5bf" metalness={1} roughness={0.27} clearcoat={0.3} /></mesh>
      <mesh geometry={bezel} position={[0, 0, zf + 0.001]}><meshPhysicalMaterial color="#050505" roughness={0.15} clearcoat={1} /></mesh>
      <mesh geometry={screen} position={[0, 0, zf + 0.002]}>
        <meshBasicMaterial key={tex ? tex.uuid : 'none'} map={tex ?? undefined} color={new THREE.Color(1 - dim, 1 - dim, 1 - dim)} toneMapped={false} />
      </mesh>
      <mesh geometry={island} position={[0, SH / 2 - 0.075, zf + 0.003]}><meshBasicMaterial color="#020202" /></mesh>
      {/* yan tuşlar: solda eylem + ses, sağda güç */}
      {btn(-BW / 2 - 0.006, SH / 2 - 0.42, 0.09)}{btn(-BW / 2 - 0.006, SH / 2 - 0.62, 0.17)}{btn(-BW / 2 - 0.006, SH / 2 - 0.84, 0.17)}{btn(BW / 2 + 0.006, SH / 2 - 0.68, 0.26)}
      {/* arka cam ve kamera */}
      <mesh geometry={back} position={[0, 0, zb - 0.001]} rotation={[0, Math.PI, 0]}><meshPhysicalMaterial color="#aaa69f" roughness={0.55} metalness={0.15} clearcoat={0.4} clearcoatRoughness={0.6} /></mesh>
      <group position={[BW / 2 - 0.3, BH / 2 - 0.3, zb - 0.012]}>
        <RoundedBox args={[0.5, 0.5, 0.03]} radius={0.1} smoothness={4}><meshPhysicalMaterial color="#a19d97" roughness={0.35} metalness={0.3} clearcoat={0.8} /></RoundedBox>
        {[[-0.11, 0.11], [-0.11, -0.11], [0.12, 0]].map(([x, y], i) => (
          <group key={i} position={[x, y, -0.03]} rotation={[Math.PI / 2, 0, 0]}>
            <mesh><cylinderGeometry args={[0.085, 0.09, 0.04, 40]} /><meshPhysicalMaterial color="#bdb9b3" metalness={1} roughness={0.25} /></mesh>
            <mesh position={[0, -0.021, 0]}><cylinderGeometry args={[0.065, 0.065, 0.005, 40]} /><meshPhysicalMaterial color="#0d0f14" roughness={0.05} clearcoat={1} /></mesh>
          </group>
        ))}
        <mesh position={[0.13, 0.17, -0.016]}><circleGeometry args={[0.025, 24]} /><meshBasicMaterial color="#e8e0cf" side={THREE.DoubleSide} /></mesh>
      </group>
    </group>
  );
};

// Ekrandan fırlayan kart: ince, yuvarlak köşeli, gölgeli plaka
export const Card3D: React.FC<{ src: string; w: number; h: number; position?: [number, number, number]; rotation?: [number, number, number]; scale?: number; opacity?: number }> = ({ src, w, h, position = [0, 0, 0], rotation = [0, 0, 0], scale = 1, opacity = 1 }) => {
  const tex = texOf(src);
  useRedraw(tex);
  const g = useMemo(() => roundedPlane(w, h, w * 0.05), [w, h]);
  const back = useMemo(() => roundedPlane(w * 0.99, h * 0.99, w * 0.06), [w, h]);
  return (
    <group position={position} rotation={rotation} scale={scale}>
      <mesh geometry={back} position={[0, 0, -0.012]}><meshStandardMaterial color="#1a120e" roughness={0.6} transparent opacity={opacity} /></mesh>
      <mesh geometry={g}><meshBasicMaterial key={tex ? tex.uuid : 'none'} map={tex ?? undefined} toneMapped={false} transparent opacity={opacity} side={THREE.DoubleSide} /></mesh>
    </group>
  );
};

export const Lights: React.FC = () => (
  <>
    <ambientLight intensity={0.6} />
    <directionalLight position={[-3, 4, 4]} intensity={2.2} color="#FFE2BF" />
    <directionalLight position={[4, -1, 3]} intensity={0.5} />
    <directionalLight position={[0, 2, -4]} intensity={1.2} />
    <Environment resolution={256} frames={1}>
      <Lightformer form="rect" intensity={3} position={[-3, 3, 4]} scale={[4, 8, 1]} />
      <Lightformer form="rect" intensity={1.5} position={[4, 0, 3]} scale={[3, 8, 1]} color="#ffe9d0" />
      <Lightformer form="rect" intensity={2} position={[0, 5, -3]} scale={[8, 2, 1]} />
      <Lightformer form="rect" intensity={0.6} position={[0, -5, 2]} scale={[8, 2, 1]} />
    </Environment>
  </>
);
