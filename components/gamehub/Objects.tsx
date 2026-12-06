/**
 * OYUN NESNELERİ — 2026-12 v6 "VİTRİN".
 *
 * Oyun dünyasının bütün ikonları burada, ELDE ÇİZİLMİŞ SVG nesneleri olarak
 * durur: kupa, top, çay bardağı, forma, krampon, çark, sandık … Düz glif
 * (Ionicons) ya da konturlu çıkartma DEĞİL; her biri küçük bir heykel gibi
 * ışıkla modellenir:
 *
 *   · anahtar ışık SOL ÜSTTEN: parlama lekeleri ve açık yüzler o yanda,
 *   · gövde 3–4 tonlu malzeme gradyanı (MAT: hi → base → mid → dark),
 *   · metal (altın, gümüş) yatay bantlı gradyanla "yansıtır",
 *   · altta yumuşak temas gölgesi: nesne zemine oturur,
 *   · koyu dış çizgi YOK (kullanıcı kararı, bkz. lib/game/objectPalette.ts).
 *
 * Bütün nesneler 100×100 tuvalde çizilir; `size` yalnız ölçekler. Renkler
 * yalnız `MAT`/`OBJ` paletinden gelir.
 */

import React from "react";
import { View } from "react-native";
import Svg, { Circle, ClipPath, Defs, Ellipse, G, LinearGradient, Path, Polygon, RadialGradient, Rect, Stop, Text as SvgText } from "react-native-svg";

import { useGid } from "@/components/gamehome/GameArt";
import { MAT, OBJ, type Mat } from "@/lib/game/objectPalette";
import { fonts } from "@/theme";

/* ═══════════════════════ ARAÇLAR ═══════════════════════ */

type StopDef = readonly [number, string, number?];

function LG({ id, s, x1 = 0, y1 = 0, x2 = 0, y2 = 1 }: { id: string; s: readonly StopDef[]; x1?: number; y1?: number; x2?: number; y2?: number }) {
  return (
    <LinearGradient id={id} x1={x1} y1={y1} x2={x2} y2={y2}>
      {s.map(([o, c, a], i) => (
        <Stop key={i} offset={o} stopColor={c} stopOpacity={a ?? 1} />
      ))}
    </LinearGradient>
  );
}

function RG({ id, s, cx = 0.5, cy = 0.5, r = 0.5 }: { id: string; s: readonly StopDef[]; cx?: number; cy?: number; r?: number }) {
  return (
    <RadialGradient id={id} cx={cx} cy={cy} r={r} fx={cx} fy={cy}>
      {s.map(([o, c, a], i) => (
        <Stop key={i} offset={o} stopColor={c} stopOpacity={a ?? 1} />
      ))}
    </RadialGradient>
  );
}

/** Küre: sol üstte parlama, kenarda koyulaşma. */
const sphere = (M: Mat): StopDef[] => [
  [0, M.hi],
  [0.42, M.base],
  [0.8, M.mid],
  [1, M.dark],
];
/** Silindir/metal: soldan sağa ışık bantları. */
const cylinder = (M: Mat): StopDef[] => [
  [0, M.mid],
  [0.16, M.base],
  [0.34, M.hi],
  [0.5, M.base],
  [0.82, M.mid],
  [1, M.dark],
];
/** Dikey yüzey: üst açık, alt koyu. */
const vertical = (M: Mat): StopDef[] => [
  [0, M.hi],
  [0.3, M.base],
  [0.78, M.mid],
  [1, M.dark],
];
const ink = (a: number): StopDef[] => [
  [0, OBJ.ink, 0],
  [0.6, OBJ.ink, 0],
  [1, OBJ.ink, a],
];
const glowStops = (c: string, a = 1): StopDef[] => [
  [0, c, a],
  [1, c, 0],
];

/** n köşeli düzgün çokgen noktaları (rot: ilk köşenin açısı, derece). */
function poly(cx: number, cy: number, r: number, rot: number, n = 5) {
  const out: string[] = [];
  for (let i = 0; i < n; i += 1) {
    const a = ((rot + (360 / n) * i) * Math.PI) / 180;
    out.push(`${(cx + Math.cos(a) * r).toFixed(2)},${(cy + Math.sin(a) * r).toFixed(2)}`);
  }
  return out.join(" ");
}

/** Nesne tuvali. Web'de katman sırası için kendi kutusunda. */
function Canvas({ size, children }: { size: number; children: React.ReactNode }) {
  return (
    <View pointerEvents="none" style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        {children}
      </Svg>
    </View>
  );
}

/** Ortak tanımlar: temas gölgesi + beyaz parlama. */
function Base({ g }: { g: string }) {
  return (
    <>
      <RG id={`${g}sh`} s={glowStops(OBJ.ink, 0.42)} />
      <RG id={`${g}w`} s={glowStops(OBJ.white, 0.95)} />
    </>
  );
}
function Shadow({ g, cx = 50, cy = 92, rx = 30, ry = 5 }: { g: string; cx?: number; cy?: number; rx?: number; ry?: number }) {
  return <Ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={`url(#${g}sh)`} />;
}
function Spec({ g, x, y, rx, ry, rot = 0, o = 1 }: { g: string; x: number; y: number; rx: number; ry: number; rot?: number; o?: number }) {
  return <Ellipse cx={x} cy={y} rx={rx} ry={ry} fill={`url(#${g}w)`} opacity={o} transform={rot ? `rotate(${rot} ${x} ${y})` : undefined} />;
}
/** Dört kollu ışıltı. */
function Twinkle({ x, y, r, o = 1 }: { x: number; y: number; r: number; o?: number }) {
  const k = r * 0.22;
  return <Path d={`M${x} ${y - r} Q${x + k} ${y - k} ${x + r} ${y} Q${x + k} ${y + k} ${x} ${y + r} Q${x - k} ${y + k} ${x - r} ${y} Q${x - k} ${y - k} ${x} ${y - r} Z`} fill={OBJ.white} opacity={o} />;
}

/* ═══════════════════════ PARÇALAR ═══════════════════════ */

/** Futbol topu: beyaz küre, lacivert yamalar, yüzeye göre gölgelenir. */
function Ball({ g, cx, cy, r }: { g: string; cx: number; cy: number; r: number }) {
  const id = `${g}b${Math.round(cx)}${Math.round(cy)}`;
  const outer = [0, 1, 2, 3, 4].map((k) => {
    const a = ((-90 + 72 * k) * Math.PI) / 180;
    return poly(cx + r * 0.05 + Math.cos(a) * r * 0.92, cy + r * 0.04 + Math.sin(a) * r * 0.92, r * 0.3, -90 + 72 * k + 180);
  });
  return (
    <G>
      <Defs>
        <RG id={`${id}f`} cx={0.36} cy={0.3} r={0.78} s={sphere(MAT.white)} />
        <RG id={`${id}p`} cx={0.38} cy={0.3} r={0.8} s={[[0, OBJ.patch[0]], [0.55, OBJ.patch[1]], [1, OBJ.patch[2]]]} />
        <RG id={`${id}s`} cx={0.34} cy={0.28} r={0.86} s={ink(0.34)} />
        <ClipPath id={`${id}c`}>
          <Circle cx={cx} cy={cy} r={r} />
        </ClipPath>
      </Defs>
      <Circle cx={cx} cy={cy} r={r} fill={`url(#${id}f)`} />
      <G clipPath={`url(#${id}c)`}>
        <Polygon points={poly(cx + r * 0.05, cy + r * 0.04, r * 0.33, -90)} fill={`url(#${id}p)`} />
        {outer.map((p, i) => (
          <Polygon key={i} points={p} fill={`url(#${id}p)`} />
        ))}
        <Circle cx={cx} cy={cy} r={r} fill={`url(#${id}s)`} />
      </G>
      <Spec g={g} x={cx - r * 0.36} y={cy - r * 0.42} rx={r * 0.3} ry={r * 0.16} rot={-35} />
    </G>
  );
}

/** Yontulmuş yıldız: her köşe iki yüz, yüzler ışığa göre açık/koyu. */
function FacetStar({ g, cx, cy, R, M = MAT.gold }: { g: string; cx: number; cy: number; R: number; M?: Mat }) {
  const id = `${g}st${Math.round(cx)}${Math.round(cy)}`;
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = ((-90 + 36 * i) * Math.PI) / 180;
    const rr = i % 2 ? R * 0.48 : R;
    return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr] as const;
  });
  const L = [-0.55, -0.83];
  const faces = pts.map((p, i) => {
    const q = pts[(i + 1) % 10];
    const nx = q[1] - p[1];
    const ny = -(q[0] - p[0]);
    const len = Math.hypot(nx, ny) || 1;
    const b = (nx * L[0] + ny * L[1]) / len;
    return { d: `M${cx} ${cy} L${p[0].toFixed(2)} ${p[1].toFixed(2)} L${q[0].toFixed(2)} ${q[1].toFixed(2)} Z`, tone: b > 0.25 ? "l" : b > -0.35 ? "m" : "d" };
  });
  const outline = pts.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(" ");
  return (
    <G>
      <Defs>
        <LG id={`${id}l`} s={[[0, M.hi], [1, M.base]]} />
        <LG id={`${id}m`} s={[[0, M.base], [1, M.mid]]} />
        <LG id={`${id}d`} s={[[0, M.mid], [1, M.dark]]} />
      </Defs>
      <Polygon points={outline} fill={M.mid} stroke={M.mid} strokeWidth={R * 0.16} strokeLinejoin="round" />
      {faces.map((f, i) => (
        <Path key={i} d={f.d} fill={`url(#${id}${f.tone})`} />
      ))}
    </G>
  );
}

/* ═══════════════════════ HUD NESNELERİ ═══════════════════════ */

type ObjProps = { size: number };

export const StarObj = React.memo(function StarObj({ size }: ObjProps) {
  const g = useGid("ost");
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
      </Defs>
      <FacetStar g={g} cx={50} cy={53} R={44} />
      <Twinkle x={30} y={30} r={9} o={0.9} />
    </Canvas>
  );
});

export const CoinObj = React.memo(function CoinObj({ size }: ObjProps) {
  const g = useGid("oco");
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <LG id={`${g}e`} x2={1} y2={0} s={cylinder(MAT.gold)} />
        <RG id={`${g}f`} cx={0.38} cy={0.32} r={0.75} s={sphere(MAT.gold)} />
        <LG id={`${g}i`} s={[[0, MAT.gold.mid], [1, MAT.gold.hi]]} />
      </Defs>
      <Ellipse cx={50} cy={56} rx={42} ry={40} fill={`url(#${g}e)`} />
      <Ellipse cx={50} cy={50} rx={42} ry={40} fill={`url(#${g}f)`} />
      <Ellipse cx={50} cy={50} rx={31} ry={29.5} fill={`url(#${g}i)`} />
      <FacetStar g={g} cx={50} cy={51} R={22} />
      <Spec g={g} x={30} y={28} rx={12} ry={5} rot={-32} o={0.9} />
    </Canvas>
  );
});

const HEART = "M50 88 C 22 70 8 54 8 36 C 8 21 19 11 32 11 C 40 11 46 15 50 22 C 54 15 60 11 68 11 C 81 11 92 21 92 36 C 92 54 78 70 50 88 Z";

export const HeartObj = React.memo(function HeartObj({ size }: ObjProps) {
  const g = useGid("ohe");
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <RG id={`${g}f`} cx={0.34} cy={0.3} r={0.8} s={sphere(MAT.red)} />
        <RG id={`${g}s`} cx={0.38} cy={0.3} r={0.8} s={ink(0.3)} />
      </Defs>
      <Path d={HEART} fill={`url(#${g}f)`} />
      <Path d={HEART} fill={`url(#${g}s)`} />
      <Spec g={g} x={30} y={28} rx={12} ry={6.5} rot={-32} />
      <Spec g={g} x={70} y={22} rx={5} ry={2.8} rot={20} o={0.7} />
    </Canvas>
  );
});

/* ═══════════════════════ ÖDÜL NESNELERİ ═══════════════════════ */

export const TrophyObj = React.memo(function TrophyObj({ size }: ObjProps) {
  const g = useGid("otr");
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <LG id={`${g}m`} x2={1} y2={0} s={cylinder(MAT.gold)} />
        <LG id={`${g}p`} s={vertical(MAT.navy)} />
        <LG id={`${g}in`} s={[[0, MAT.gold.dark], [1, MAT.gold.mid]]} />
        <RG id={`${g}s`} cx={0.3} cy={0.25} r={0.9} s={ink(0.28)} />
      </Defs>
      <Shadow g={g} cy={92} rx={32} />
      {/* kaide */}
      <Rect x={27} y={77} width={46} height={13} rx={3} fill={`url(#${g}p)`} />
      <Rect x={23} y={73} width={54} height={7} rx={3.5} fill={`url(#${g}p)`} />
      <Rect x={41} y={81} width={18} height={5} rx={1.6} fill={`url(#${g}m)`} />
      {/* sap */}
      <Path d="M43 55 L57 55 L54 63 C 54 67 60 70 62 74 L38 74 C 40 70 46 67 46 63 Z" fill={`url(#${g}m)`} />
      <Ellipse cx={50} cy={63} rx={6.5} ry={2.6} fill={MAT.gold.hi} opacity={0.8} />
      {/* kulplar */}
      <Path d="M31 23 C 13 21 9 38 21 46 C 25 49 30 50 35 50 L35 44.5 C 31 44.5 27 43.5 25 42 C 17 36 20 28 31 29 Z" fill={`url(#${g}m)`} />
      <G transform="translate(100 0) scale(-1 1)">
        <Path d="M31 23 C 13 21 9 38 21 46 C 25 49 30 50 35 50 L35 44.5 C 31 44.5 27 43.5 25 42 C 17 36 20 28 31 29 Z" fill={`url(#${g}m)`} />
      </G>
      {/* kâse */}
      <Path d="M25 17 L75 17 C 75 42 67 56 50 58 C 33 56 25 42 25 17 Z" fill={`url(#${g}m)`} />
      <Path d="M25 17 L75 17 C 75 42 67 56 50 58 C 33 56 25 42 25 17 Z" fill={`url(#${g}s)`} />
      <Ellipse cx={50} cy={17} rx={25.5} ry={5} fill={MAT.gold.hi} />
      <Ellipse cx={50} cy={17.4} rx={22.5} ry={3.6} fill={`url(#${g}in)`} />
      <FacetStar g={g} cx={50} cy={35} R={10} />
      <Spec g={g} x={34} y={32} rx={3} ry={11} rot={10} />
      <Spec g={g} x={67} y={26} rx={1.6} ry={5} rot={-8} o={0.7} />
    </Canvas>
  );
});

export const GiftObj = React.memo(function GiftObj({ size }: ObjProps) {
  const g = useGid("ogi");
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <LG id={`${g}b`} s={vertical(MAT.pink)} />
        <LG id={`${g}l`} s={[[0, MAT.pink.hi], [0.5, MAT.pink.base], [1, MAT.pink.mid]]} />
        <LG id={`${g}side`} x2={1} y2={0} s={[[0, OBJ.white, 0.16], [0.4, OBJ.white, 0], [1, OBJ.ink, 0.22]]} />
        <LG id={`${g}r`} x2={1} y2={0} s={cylinder(MAT.gold)} />
        <RG id={`${g}k`} cx={0.38} cy={0.32} r={0.75} s={sphere(MAT.gold)} />
      </Defs>
      <Shadow g={g} rx={36} />
      <Rect x={19} y={46} width={62} height={43} rx={5} fill={`url(#${g}b)`} />
      <Rect x={19} y={46} width={62} height={43} rx={5} fill={`url(#${g}side)`} />
      <Rect x={44} y={46} width={12} height={43} fill={`url(#${g}r)`} />
      <Rect x={19} y={48} width={62} height={5} fill={OBJ.ink} opacity={0.16} />
      <Rect x={14} y={34} width={72} height={16} rx={5} fill={`url(#${g}l)`} />
      <Rect x={43} y={34} width={14} height={16} fill={`url(#${g}r)`} />
      {/* fiyonk */}
      <Path d="M50 35 C 40 20 20 17 22 28 C 24 37 40 37 50 35 Z" fill={`url(#${g}k)`} />
      <Path d="M50 35 C 60 20 80 17 78 28 C 76 37 60 37 50 35 Z" fill={`url(#${g}k)`} />
      <Path d="M48 35 C 44 42 40 46 36 48 L42 49 C 46 46 49 41 50 36 Z" fill={MAT.gold.mid} />
      <Path d="M52 35 C 56 42 60 46 64 48 L58 49 C 54 46 51 41 50 36 Z" fill={MAT.gold.mid} />
      <Ellipse cx={50} cy={34} rx={6.5} ry={5.5} fill={`url(#${g}k)`} />
      <Spec g={g} x={28} y={38} rx={8} ry={2.2} o={0.85} />
      <Spec g={g} x={31} y={25} rx={4} ry={2} rot={-25} o={0.85} />
      <Spec g={g} x={66} y={24} rx={3} ry={1.6} rot={20} o={0.6} />
    </Canvas>
  );
});

export const WheelObj = React.memo(function WheelObj({ size }: ObjProps) {
  const g = useGid("owh");
  const C = { x: 50, y: 46 };
  const R = 31;
  const wedges = OBJ.wheel.map((c, i) => {
    const a0 = ((-90 + 45 * i) * Math.PI) / 180;
    const a1 = ((-90 + 45 * (i + 1)) * Math.PI) / 180;
    return { c, d: `M${C.x} ${C.y} L${(C.x + Math.cos(a0) * R).toFixed(2)} ${(C.y + Math.sin(a0) * R).toFixed(2)} A${R} ${R} 0 0 1 ${(C.x + Math.cos(a1) * R).toFixed(2)} ${(C.y + Math.sin(a1) * R).toFixed(2)} Z` };
  });
  const bulbs = Array.from({ length: 16 }, (_, i) => {
    const a = ((-90 + 22.5 * i) * Math.PI) / 180;
    return { x: C.x + Math.cos(a) * 35, y: C.y + Math.sin(a) * 35 };
  });
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <LG id={`${g}st`} x2={1} y2={0} s={cylinder(MAT.silver)} />
        <RG id={`${g}ring`} cx={0.4} cy={0.35} r={0.7} s={[[0, MAT.gold.hi], [0.75, MAT.gold.base], [0.92, MAT.gold.mid], [1, MAT.gold.dark]]} />
        <RG id={`${g}sh2`} cx={0.38} cy={0.32} r={0.75} s={[[0, OBJ.white, 0.28], [0.5, OBJ.white, 0], [1, OBJ.ink, 0.35]]} />
        <RG id={`${g}hub`} cx={0.38} cy={0.32} r={0.75} s={sphere(MAT.gold)} />
        <RG id={`${g}pin`} cx={0.38} cy={0.3} r={0.8} s={sphere(MAT.red)} />
        <RG id={`${g}bulb`} s={[[0, OBJ.white], [0.5, MAT.yellow.hi], [1, MAT.yellow.base, 0]]} />
      </Defs>
      <Shadow g={g} cy={93} rx={26} />
      <Path d="M45 50 L55 50 L62 88 L38 88 Z" fill={`url(#${g}st)`} />
      <Ellipse cx={50} cy={89} rx={19} ry={4.5} fill={MAT.silver.mid} />
      <Circle cx={C.x} cy={C.y} r={39} fill={`url(#${g}ring)`} />
      {wedges.map((w, i) => (
        <Path key={i} d={w.d} fill={w.c} />
      ))}
      {wedges.map((_, i) => {
        const a = ((-90 + 45 * i) * Math.PI) / 180;
        return <Path key={`l${i}`} d={`M${C.x} ${C.y} L${(C.x + Math.cos(a) * R).toFixed(2)} ${(C.y + Math.sin(a) * R).toFixed(2)}`} stroke={MAT.gold.hi} strokeWidth={1.4} />;
      })}
      <Circle cx={C.x} cy={C.y} r={R} fill={`url(#${g}sh2)`} />
      {bulbs.map((b, i) => (
        <Circle key={i} cx={b.x} cy={b.y} r={2.4} fill={`url(#${g}bulb)`} />
      ))}
      <Circle cx={C.x} cy={C.y} r={8} fill={`url(#${g}hub)`} />
      <Path d="M50 17 L43 6 C 43 2 46 0 50 0 C 54 0 57 2 57 6 Z" fill={`url(#${g}pin)`} />
      <Spec g={g} x={36} y={28} rx={12} ry={5} rot={-38} o={0.55} />
    </Canvas>
  );
});

export const ChestObj = React.memo(function ChestObj({ size, open = false }: ObjProps & { open?: boolean }) {
  const g = useGid("och");
  const LID = "M15 52 L15 40 C 15 24 30 17 50 17 C 70 17 85 24 85 40 L85 52 Z";
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <LG id={`${g}b`} s={vertical(MAT.violet)} />
        <LG id={`${g}l`} s={[[0, MAT.violet.hi], [0.35, MAT.violet.base], [1, MAT.violet.mid]]} />
        <LG id={`${g}m`} x2={1} y2={0} s={cylinder(MAT.gold)} />
        <LG id={`${g}mv`} s={vertical(MAT.gold)} />
        <RG id={`${g}glow`} s={glowStops(MAT.yellow.hi, 0.95)} />
        <ClipPath id={`${g}c`}>
          <Path d={LID} />
          <Rect x={15} y={50} width={70} height={39} rx={4} />
        </ClipPath>
      </Defs>
      <Shadow g={g} rx={38} />
      {open ? <Ellipse cx={50} cy={42} rx={40} ry={26} fill={`url(#${g}glow)`} /> : null}
      <Rect x={15} y={50} width={70} height={39} rx={4} fill={`url(#${g}b)`} />
      <Path d={LID} fill={`url(#${g}l)`} />
      <G clipPath={`url(#${g}c)`}>
        <Rect x={23} y={14} width={8} height={80} fill={`url(#${g}m)`} />
        <Rect x={69} y={14} width={8} height={80} fill={`url(#${g}m)`} />
      </G>
      <Rect x={13} y={48} width={74} height={7} rx={2.5} fill={`url(#${g}mv)`} />
      <Rect x={42} y={45} width={16} height={18} rx={4} fill={`url(#${g}mv)`} />
      <Circle cx={50} cy={52} r={2.6} fill={MAT.gold.dark} />
      <Rect x={48.8} y={53} width={2.4} height={5.5} rx={1} fill={MAT.gold.dark} />
      <Spec g={g} x={33} y={26} rx={10} ry={3.2} rot={-14} o={0.8} />
      <Spec g={g} x={26} y={60} rx={2} ry={6} o={0.35} />
    </Canvas>
  );
});

/** Kale + top: Günün Penaltısı ve Penaltı oyunu. */
export const GoalObj = React.memo(function GoalObj({ size }: ObjProps) {
  const g = useGid("ogo");
  const net: React.ReactNode[] = [];
  for (let x = 24; x <= 78; x += 7) net.push(<Path key={`v${x}`} d={`M${x} 27 L${x + (x - 50) * 0.08} 78`} stroke={OBJ.net} strokeWidth={0.8} />);
  for (let y = 33; y <= 76; y += 7) net.push(<Path key={`h${y}`} d={`M19 ${y} L81 ${y}`} stroke={OBJ.net} strokeWidth={0.8} />);
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <LG id={`${g}t`} s={[[0, MAT.green.base], [1, MAT.green.dark]]} />
        <LG id={`${g}p`} x2={1} y2={0} s={cylinder(MAT.white)} />
        <LG id={`${g}x`} s={vertical(MAT.white)} />
      </Defs>
      <Ellipse cx={50} cy={84} rx={46} ry={11} fill={`url(#${g}t)`} />
      <Rect x={18} y={26} width={64} height={54} fill={OBJ.ink} opacity={0.22} />
      {net}
      <Rect x={12} y={21} width={7} height={62} rx={3.5} fill={`url(#${g}p)`} />
      <Rect x={81} y={21} width={7} height={62} rx={3.5} fill={`url(#${g}p)`} />
      <Rect x={12} y={19} width={76} height={7} rx={3.5} fill={`url(#${g}x)`} />
      <Shadow g={g} cx={62} cy={84} rx={16} ry={3.5} />
      <Ball g={g} cx={60} cy={67} r={16} />
    </Canvas>
  );
});

/* ═══════════════════════ OYUN NESNELERİ ═══════════════════════ */

export const BallObj = React.memo(function BallObj({ size }: ObjProps) {
  const g = useGid("oba");
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
      </Defs>
      <Shadow g={g} rx={30} />
      <Ball g={g} cx={50} cy={50} r={38} />
    </Canvas>
  );
});

export const CalendarObj = React.memo(function CalendarObj({ size, label = "10" }: ObjProps & { label?: string }) {
  const g = useGid("oca");
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <LG id={`${g}pg`} s={OBJ.paper.map((c, i) => [i / (OBJ.paper.length - 1), c] as const)} />
        <LG id={`${g}h`} s={vertical(MAT.red)} />
        <LG id={`${g}r`} x2={1} y2={0} s={cylinder(MAT.silver)} />
        <LG id={`${g}curl`} x1={0} y1={0} x2={1} y2={1} s={[[0, MAT.white.hi], [1, MAT.white.mid]]} />
      </Defs>
      <Shadow g={g} rx={36} />
      <Rect x={18} y={24} width={68} height={66} rx={10} fill={MAT.white.mid} />
      <Path d="M16 30 C 16 24 20 20 26 20 L74 20 C 80 20 84 24 84 30 L84 76 L70 88 L26 88 C 20 88 16 84 16 78 Z" fill={`url(#${g}pg)`} />
      <Path d="M16 30 C 16 24 20 20 26 20 L74 20 C 80 20 84 24 84 30 L84 42 L16 42 Z" fill={`url(#${g}h)`} />
      <Path d="M70 88 L84 76 L74 76 C 71 76 70 77 70 80 Z" fill={`url(#${g}curl)`} />
      <SvgText x={49} y={78} fontSize={34} fontFamily={fonts.gameBlack} fill={OBJ.printInk} textAnchor="middle">
        {label}
      </SvgText>
      <Ellipse cx={34} cy={27} rx={3.4} ry={2.4} fill={MAT.red.dark} />
      <Ellipse cx={66} cy={27} rx={3.4} ry={2.4} fill={MAT.red.dark} />
      <Rect x={31} y={11} width={6} height={17} rx={3} fill={`url(#${g}r)`} />
      <Rect x={63} y={11} width={6} height={17} rx={3} fill={`url(#${g}r)`} />
      <Spec g={g} x={30} y={31} rx={9} ry={2.4} o={0.75} />
    </Canvas>
  );
});

/** Kim Bu?: gizemli oyuncu kartı + altın soru işareti. */
export const MysteryObj = React.memo(function MysteryObj({ size }: ObjProps) {
  const g = useGid("omy");
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <LG id={`${g}c`} x1={0} y1={0} x2={1} y2={1} s={[[0, MAT.violet.hi], [0.3, MAT.violet.base], [1, MAT.violet.dark]]} />
        <RG id={`${g}spot`} cx={0.5} cy={0.25} r={0.75} s={[[0, MAT.violet.base], [0.6, MAT.violet.mid], [1, MAT.violet.dark]]} />
        <LG id={`${g}sil`} s={[[0, MAT.navy.mid], [1, MAT.navy.dark]]} />
        <RG id={`${g}q`} cx={0.38} cy={0.32} r={0.75} s={sphere(MAT.gold)} />
      </Defs>
      <Shadow g={g} rx={34} />
      <G transform="rotate(-8 50 52)">
        <Rect x={20} y={12} width={58} height={78} rx={10} fill={`url(#${g}c)`} />
        <Rect x={25.5} y={17.5} width={47} height={52} rx={7} fill={`url(#${g}spot)`} />
        <Circle cx={49} cy={36} r={10.5} fill={MAT.violet.hi} opacity={0.35} />
        <Circle cx={49} cy={37} r={10.5} fill={`url(#${g}sil)`} />
        <Path d="M29 69.5 C 29 56 38 50 49 50 C 60 50 69 56 69 69.5 Z" fill={`url(#${g}sil)`} />
        <Rect x={25.5} y={74} width={47} height={10} rx={4} fill={MAT.violet.hi} opacity={0.28} />
        <Spec g={g} x={30} y={20} rx={7} ry={2} rot={-30} o={0.6} />
      </G>
      <Circle cx={73} cy={70} r={17} fill={`url(#${g}q)`} />
      <SvgText x={73.5} y={80} fontSize={28} fontFamily={fonts.gameBlack} fill={MAT.gold.dark} textAnchor="middle">
        ?
      </SvgText>
      <Spec g={g} x={66} y={61} rx={5} ry={2.5} rot={-35} />
    </Canvas>
  );
});

/** Gol Düellosu: alevli top. */
export const FireBallObj = React.memo(function FireBallObj({ size }: ObjProps) {
  const g = useGid("ofi");
  const stops: StopDef[] = [
    [0, OBJ.flame[3], 0],
    [0.35, OBJ.flame[3], 0.85],
    [0.65, OBJ.flame[2]],
    [1, OBJ.flame[1]],
  ];
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <LG id={`${g}f`} x1={0} y1={0} x2={1} y2={1} s={stops} />
        <LG id={`${g}i`} x1={0} y1={0} x2={1} y2={1} s={[[0, OBJ.flame[1], 0], [0.5, OBJ.flame[1], 0.9], [1, OBJ.flame[0]]]} />
      </Defs>
      <Shadow g={g} cx={58} rx={26} />
      <Path d="M62 74 C 38 76 14 62 6 28 C 18 44 28 46 34 44 C 24 34 22 20 28 6 C 34 28 46 36 56 38 C 54 28 58 18 66 12 C 64 26 70 34 80 40 Z" fill={`url(#${g}f)`} />
      <Path d="M62 70 C 44 70 26 58 20 38 C 30 48 38 50 44 48 C 38 40 38 30 42 22 C 46 36 54 42 64 44 Z" fill={`url(#${g}i)`} />
      <Ball g={g} cx={60} cy={60} r={25} />
    </Canvas>
  );
});

/** Kim Kazandı?: 1 · X · 2 skor tabelası. */
export const ScoreboardObj = React.memo(function ScoreboardObj({ size }: ObjProps) {
  const g = useGid("osb");
  const cells = [
    { x: 15, t: "1", M: MAT.blue },
    { x: 40, t: "X", M: MAT.violet },
    { x: 65, t: "2", M: MAT.orange },
  ];
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <LG id={`${g}leg`} x2={1} y2={0} s={cylinder(MAT.silver)} />
        <LG id={`${g}fr`} s={vertical(MAT.silver)} />
        <LG id={`${g}bd`} s={[[0, MAT.navy.base], [1, MAT.navy.dark]]} />
        {cells.map((c) => (
          <LG key={c.t} id={`${g}c${c.t}`} s={vertical(c.M)} />
        ))}
        <LG id={`${g}gl`} x1={0} y1={0} x2={1} y2={1} s={[[0, OBJ.white, 0.22], [0.45, OBJ.white, 0.06], [0.46, OBJ.white, 0], [1, OBJ.white, 0]]} />
        <RG id={`${g}lamp`} s={[[0, OBJ.white], [0.45, MAT.yellow.hi], [1, MAT.yellow.base, 0]]} />
      </Defs>
      <Shadow g={g} rx={34} />
      <Rect x={27} y={60} width={6} height={30} rx={3} fill={`url(#${g}leg)`} />
      <Rect x={67} y={60} width={6} height={30} rx={3} fill={`url(#${g}leg)`} />
      <Rect x={6} y={16} width={88} height={52} rx={11} fill={`url(#${g}fr)`} />
      <Rect x={10} y={20} width={80} height={44} rx={8} fill={`url(#${g}bd)`} />
      {cells.map((c) => (
        <G key={c.t}>
          <Rect x={c.x} y={26} width={20} height={32} rx={5} fill={`url(#${g}c${c.t})`} />
          <SvgText x={c.x + 10} y={51} fontSize={22} fontFamily={fonts.gameBlack} fill={OBJ.white} textAnchor="middle">
            {c.t}
          </SvgText>
        </G>
      ))}
      <Rect x={10} y={20} width={80} height={44} rx={8} fill={`url(#${g}gl)`} />
      <Circle cx={28} cy={12} r={6} fill={`url(#${g}lamp)`} />
      <Circle cx={72} cy={12} r={6} fill={`url(#${g}lamp)`} />
    </Canvas>
  );
});

/** Elit Üçlü: üç parlak şeker küre. */
export const TrioObj = React.memo(function TrioObj({ size }: ObjProps) {
  const g = useGid("otri");
  const balls = [
    { x: 50, y: 33, M: MAT.green, k: "g" },
    { x: 31, y: 63, M: MAT.red, k: "r" },
    { x: 69, y: 63, M: MAT.blue, k: "b" },
  ];
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        {balls.map((b) => (
          <RG key={b.k} id={`${g}${b.k}`} cx={0.36} cy={0.3} r={0.78} s={sphere(b.M)} />
        ))}
        {balls.map((b) => (
          <RG key={`i${b.k}`} id={`${g}i${b.k}`} cx={0.5} cy={0.5} r={0.5} s={[[0, b.M.hi, 0.9], [0.7, b.M.base, 0.2], [1, b.M.base, 0]]} />
        ))}
      </Defs>
      <Shadow g={g} rx={40} />
      {balls.map((b) => (
        <G key={b.k}>
          <Circle cx={b.x} cy={b.y} r={20} fill={`url(#${g}${b.k})`} />
          <Circle cx={b.x + 1.5} cy={b.y + 2} r={10} fill={`url(#${g}i${b.k})`} />
          <FacetStar g={`${g}${b.k}`} cx={b.x + 1} cy={b.y + 1.5} R={7.5} M={MAT.white} />
          <Spec g={g} x={b.x - 7} y={b.y - 9} rx={7} ry={3.6} rot={-35} />
        </G>
      ))}
      <Twinkle x={82} y={24} r={8} />
      <Twinkle x={16} y={36} r={5} o={0.8} />
    </Canvas>
  );
});

/** Üçle Kazan: üst üste üç karo. */
export const TilesObj = React.memo(function TilesObj({ size }: ObjProps) {
  const g = useGid("oti");
  const tiles = [
    { x: 34, y: 28, r: -12, k: "a" },
    { x: 60, y: 38, r: 9, k: "b" },
    { x: 42, y: 56, r: -3, k: "c" },
  ];
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <LG id={`${g}top`} x1={0} y1={0} x2={1} y2={1} s={[[0, MAT.white.hi], [0.6, MAT.white.base], [1, MAT.white.mid]]} />
        <LG id={`${g}side`} s={[[0, MAT.teal.base], [1, MAT.teal.dark]]} />
        <RG id={`${g}h`} cx={0.36} cy={0.3} r={0.8} s={sphere(MAT.red)} />
      </Defs>
      <Shadow g={g} rx={38} />
      {tiles.map((t) => (
        <G key={t.k} transform={`rotate(${t.r} ${t.x + 17} ${t.y + 17})`}>
          <Rect x={t.x} y={t.y + 6} width={34} height={34} rx={8} fill={`url(#${g}side)`} />
          <Rect x={t.x} y={t.y} width={34} height={34} rx={8} fill={`url(#${g}top)`} />
          {t.k === "a" ? <FacetStar g={`${g}a`} cx={t.x + 17} cy={t.y + 18} R={11} /> : null}
          {t.k === "b" ? <Path d={HEART} transform={`translate(${t.x + 6} ${t.y + 7}) scale(0.22)`} fill={`url(#${g}h)`} /> : null}
          {t.k === "c" ? <Ball g={g} cx={t.x + 17} cy={t.y + 17} r={11} /> : null}
          <Spec g={g} x={t.x + 9} y={t.y + 5} rx={6} ry={1.8} o={0.8} />
        </G>
      ))}
    </Canvas>
  );
});

const SHIRT = "M34 26 L22 30 L9 45 L20 56 L28 49 L28 89 L72 89 L72 49 L80 56 L91 45 L78 30 L66 26 C 64 32 58 36 50 36 C 42 36 36 32 34 26 Z";

/** Soyunma Odası: askıda forma. */
export const JerseyObj = React.memo(function JerseyObj({ size }: ObjProps) {
  const g = useGid("oje");
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <LG id={`${g}f`} x1={0} y1={0} x2={1} y2={1} s={[[0, MAT.blue.hi], [0.3, MAT.blue.base], [0.8, MAT.blue.mid], [1, MAT.blue.dark]]} />
        <LG id={`${g}fold`} x2={1} y2={0} s={[[0, OBJ.ink, 0], [0.3, OBJ.ink, 0.14], [0.5, OBJ.white, 0.08], [0.7, OBJ.ink, 0.14], [1, OBJ.ink, 0.3]]} />
        <LG id={`${g}w`} s={vertical(MAT.white)} />
        <ClipPath id={`${g}c`}>
          <Path d={SHIRT} />
        </ClipPath>
      </Defs>
      <Shadow g={g} cy={94} rx={30} ry={4} />
      <Path d="M50 18 L20 31 L80 31 Z" stroke={MAT.silver.mid} strokeWidth={3} strokeLinejoin="round" fill="none" />
      <Path d="M50 18 C 50 12 50 9 54 8 C 57 7 59 10 57 13" stroke={MAT.silver.base} strokeWidth={3} strokeLinecap="round" fill="none" />
      <Path d={SHIRT} fill={`url(#${g}f)`} />
      <G clipPath={`url(#${g}c)`}>
        <Rect x={0} y={0} width={100} height={100} fill={`url(#${g}fold)`} />
        <Path d="M9 45 L20 56 L24 52 L13 41 Z" fill={`url(#${g}w)`} />
        <Path d="M91 45 L80 56 L76 52 L87 41 Z" fill={`url(#${g}w)`} />
      </G>
      <Path d="M34 26 C 36 32 42 36 50 36 C 58 36 64 32 66 26 L62 25 C 60 30 56 32 50 32 C 44 32 40 30 38 25 Z" fill={`url(#${g}w)`} />
      <SvgText x={50} y={74} fontSize={28} fontFamily={fonts.gameBlack} fill={OBJ.white} textAnchor="middle">
        10
      </SvgText>
      <Spec g={g} x={33} y={40} rx={4} ry={9} rot={12} o={0.45} />
    </Canvas>
  );
});

const TULIP = "M32 22 C 32 34 40 44 40 52 C 40 62 30 70 33 80 C 34 84 40 86 50 86 C 60 86 66 84 67 80 C 70 70 60 62 60 52 C 60 44 68 34 68 22 Z";

/** Kantin: ince belli çay bardağı, tabağı ve kesme şeker. */
export const TeaObj = React.memo(function TeaObj({ size }: ObjProps) {
  const g = useGid("ote");
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <LG id={`${g}sau`} s={vertical(MAT.white)} />
        <LG id={`${g}rim`} s={vertical(MAT.red)} />
        <LG id={`${g}tea`} s={OBJ.tea.map((c, i) => [i / (OBJ.tea.length - 1), c, 0.94] as const)} />
        <LG id={`${g}gl`} x2={1} y2={0} s={[[0, MAT.glass.dark, 0.45], [0.2, MAT.glass.hi, 0.18], [0.6, MAT.glass.base, 0.08], [1, MAT.glass.dark, 0.5]]} />
        <LG id={`${g}cube`} s={vertical(MAT.white)} />
        <ClipPath id={`${g}c`}>
          <Path d={TULIP} />
        </ClipPath>
      </Defs>
      <Shadow g={g} cy={92} rx={40} ry={5} />
      <Ellipse cx={50} cy={85} rx={40} ry={10} fill={`url(#${g}rim)`} />
      <Ellipse cx={50} cy={84} rx={35} ry={8} fill={`url(#${g}sau)`} />
      <Ellipse cx={50} cy={85} rx={18} ry={4} fill={MAT.white.mid} />
      <G clipPath={`url(#${g}c)`}>
        <Rect x={20} y={30} width={60} height={60} fill={`url(#${g}tea)`} />
      </G>
      <Path d={TULIP} fill={`url(#${g}gl)`} />
      <Ellipse cx={50} cy={30.5} rx={16.5} ry={2.8} fill={OBJ.tea[0]} />
      <Ellipse cx={50} cy={22} rx={18} ry={3.2} fill={MAT.glass.hi} opacity={0.55} />
      <Spec g={g} x={37} y={38} rx={2.2} ry={11} rot={-12} />
      <Spec g={g} x={37} y={72} rx={1.8} ry={6} rot={14} o={0.8} />
      <Spec g={g} x={63} y={34} rx={1.2} ry={6} rot={12} o={0.6} />
      <G transform="rotate(-10 80 78)">
        <Rect x={72} y={70} width={14} height={13} rx={2.5} fill={`url(#${g}cube)`} />
        <Rect x={72} y={70} width={14} height={4} rx={2} fill={OBJ.white} />
      </G>
    </Canvas>
  );
});

/** Kariyer Yolu: krampon. */
export const BootObj = React.memo(function BootObj({ size }: ObjProps) {
  const g = useGid("obo");
  const UPPER = "M12 66 C 12 56 20 52 32 51 L50 47 C 55 37 61 30 71 29 L84 29 C 88 29 90 33 90 39 L90 70 L12 70 Z";
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <LG id={`${g}u`} x1={0} y1={0} x2={1} y2={0.4} s={[[0, MAT.coral.hi], [0.25, MAT.coral.base], [0.7, MAT.pink.base], [1, MAT.pink.mid]]} />
        <LG id={`${g}sh2`} s={[[0, OBJ.white, 0.3], [0.4, OBJ.white, 0], [1, OBJ.ink, 0.28]]} />
        <LG id={`${g}sole`} s={vertical(MAT.navy)} />
        <LG id={`${g}stud`} s={vertical(MAT.silver)} />
      </Defs>
      <Shadow g={g} cy={90} rx={42} ry={4.5} />
      {[19, 31, 64, 79].map((x) => (
        <Rect key={x} x={x} y={74} width={7} height={11} rx={2} fill={`url(#${g}stud)`} />
      ))}
      <Path d="M8 69 L93 69 C 93 75 90 79 85 79 L18 79 C 12 79 8 75 8 69 Z" fill={`url(#${g}sole)`} />
      <Path d={UPPER} fill={`url(#${g}u)`} />
      <Path d={UPPER} fill={`url(#${g}sh2)`} />
      <Path d="M12 66 C 12 58 18 54 26 53 L28 70 L12 70 Z" fill={MAT.coral.hi} opacity={0.35} />
      <Ellipse cx={80} cy={30} rx={9} ry={3} fill={MAT.navy.base} />
      {[0, 1, 2, 3].map((i) => (
        <Rect key={i} x={50 + i * 5} y={44 - i * 4} width={7} height={3} rx={1.5} fill={OBJ.white} transform={`rotate(-38 ${53 + i * 5} ${45 - i * 4})`} />
      ))}
      <FacetStar g={g} cx={79} cy={54} R={8} />
      <Spec g={g} x={30} y={55} rx={8} ry={2.2} rot={-8} o={0.85} />
      <Spec g={g} x={68} y={34} rx={5} ry={1.6} rot={-30} o={0.7} />
    </Canvas>
  );
});

/** Savunma Hattı: gümüş çerçeveli mavi kalkan, ortasında top. */
export const ShieldObj = React.memo(function ShieldObj({ size }: ObjProps) {
  const g = useGid("osh");
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <LG id={`${g}rim`} x2={1} y2={0} s={cylinder(MAT.silver)} />
        <RG id={`${g}en`} cx={0.35} cy={0.28} r={0.85} s={sphere(MAT.blue)} />
      </Defs>
      <Shadow g={g} cy={94} rx={30} ry={4} />
      <Path d="M50 6 L86 19 L86 46 C 86 69 71 83 50 93 C 29 83 14 69 14 46 L14 19 Z" fill={`url(#${g}rim)`} />
      <Path d="M50 14 L79 24.5 L79 46 C 79 64 67 76 50 85 C 33 76 21 64 21 46 L21 24.5 Z" fill={`url(#${g}en)`} />
      <Ball g={g} cx={50} cy={48} r={16} />
      <Spec g={g} x={33} y={28} rx={8} ry={3} rot={-30} o={0.6} />
    </Canvas>
  );
});

function Cone({ g, x, y, s }: { g: string; x: number; y: number; s: number }) {
  const h = 50 * s;
  const w = 12 * s;
  const body = `M${x - w} ${y} L${x - 2.6 * s} ${y - h} C${x - 1.8 * s} ${y - h - 2.4 * s} ${x + 1.8 * s} ${y - h - 2.4 * s} ${x + 2.6 * s} ${y - h} L${x + w} ${y} Z`;
  const band = (t0: number, t1: number) => {
    const wa = 2.6 * s + (w - 2.6 * s) * t0;
    const wb = 2.6 * s + (w - 2.6 * s) * t1;
    const ya = y - h + h * t0;
    const yb = y - h + h * t1;
    return `M${x - wa} ${ya} L${x + wa} ${ya} L${x + wb} ${yb} L${x - wb} ${yb} Z`;
  };
  return (
    <G>
      <Rect x={x - 15 * s} y={y - 2 * s} width={30 * s} height={7 * s} rx={2.5 * s} fill={`url(#${g}base)`} />
      <Path d={body} fill={`url(#${g}cone)`} />
      <Path d={band(0.3, 0.44)} fill={`url(#${g}band)`} />
      <Path d={band(0.62, 0.76)} fill={`url(#${g}band)`} />
    </G>
  );
}

/** Slalom: iki koni ve top. */
export const ConesObj = React.memo(function ConesObj({ size }: ObjProps) {
  const g = useGid("ocn");
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <LG id={`${g}cone`} x2={1} y2={0} s={cylinder(MAT.orange)} />
        <LG id={`${g}band`} x2={1} y2={0} s={cylinder(MAT.white)} />
        <LG id={`${g}base`} s={[[0, MAT.orange.mid], [1, MAT.orange.dark]]} />
      </Defs>
      <Shadow g={g} cy={91} rx={44} ry={5} />
      <Cone g={g} x={66} y={72} s={0.78} />
      <Cone g={g} x={32} y={86} s={1} />
      <Shadow g={g} cx={72} cy={90} rx={14} ry={3} />
      <Ball g={g} cx={71} cy={77} r={13} />
    </Canvas>
  );
});

/** Top Sektir: zıplayan top, iz ve çarpma halkası. */
export const BounceObj = React.memo(function BounceObj({ size }: ObjProps) {
  const g = useGid("obn");
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <RG id={`${g}ring`} s={[[0, MAT.teal.hi, 0.9], [0.6, MAT.teal.base, 0.45], [1, MAT.teal.base, 0]]} />
        <LG id={`${g}trail`} x1={0} y1={1} x2={1} y2={0} s={[[0, OBJ.white, 0], [1, OBJ.white, 0.75]]} />
      </Defs>
      <Ellipse cx={50} cy={88} rx={40} ry={8} fill={`url(#${g}ring)`} />
      <Path d="M10 80 C 16 52 26 38 38 30 C 30 42 24 58 20 82 Z" fill={`url(#${g}trail)`} opacity={0.8} />
      <Path d="M22 84 C 28 64 34 54 42 48 C 38 58 34 70 31 86 Z" fill={`url(#${g}trail)`} opacity={0.5} />
      <Shadow g={g} cy={88} rx={16} ry={3} />
      <Ball g={g} cx={56} cy={40} r={25} />
      <Twinkle x={86} y={22} r={7} />
      <Twinkle x={84} y={62} r={4} o={0.8} />
    </Canvas>
  );
});

function Pawn({ g, x, y, s, k }: { g: string; x: number; y: number; s: number; k: string }) {
  const p = (dx: number, dy: number) => `${(x + dx * s).toFixed(2)} ${(y + dy * s).toFixed(2)}`;
  const body = `M${p(-14, 0)} C${p(-14, -7)} ${p(-9, -11)} ${p(-6, -15)} C${p(-8, -21)} ${p(-8, -27)} ${p(-5, -29)} L${p(5, -29)} C${p(8, -27)} ${p(8, -21)} ${p(6, -15)} C${p(9, -11)} ${p(14, -7)} ${p(14, 0)} Z`;
  return (
    <G>
      <Path d={body} fill={`url(#${g}${k})`} />
      <Circle cx={x} cy={y - 38 * s} r={10 * s} fill={`url(#${g}${k}h)`} />
      <Spec g={g} x={x - 4 * s} y={y - 42 * s} rx={4 * s} ry={2.2 * s} rot={-35} />
      <Spec g={g} x={x - 6 * s} y={y - 12 * s} rx={2 * s} ry={6 * s} rot={8} o={0.55} />
    </G>
  );
}

/** Kadro Koşusu: üç oyuncu piyonu ve yeşil "+". */
export const SquadObj = React.memo(function SquadObj({ size }: ObjProps) {
  const g = useGid("osq");
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <LG id={`${g}a`} x2={1} y2={0} s={cylinder(MAT.blue)} />
        <RG id={`${g}ah`} cx={0.36} cy={0.3} r={0.78} s={sphere(MAT.blue)} />
        <LG id={`${g}b`} x2={1} y2={0} s={cylinder(MAT.violet)} />
        <RG id={`${g}bh`} cx={0.36} cy={0.3} r={0.78} s={sphere(MAT.violet)} />
        <RG id={`${g}plus`} cx={0.36} cy={0.3} r={0.78} s={sphere(MAT.green)} />
      </Defs>
      <Shadow g={g} cy={90} rx={40} ry={5} />
      <Pawn g={g} x={25} y={84} s={1.08} k="b" />
      <Pawn g={g} x={75} y={84} s={1.08} k="b" />
      <Pawn g={g} x={50} y={92} s={1.34} k="a" />
      <Circle cx={84} cy={18} r={13} fill={`url(#${g}plus)`} />
      <Rect x={82} y={10.5} width={4.2} height={15} rx={2} fill={OBJ.white} />
      <Rect x={76.5} y={16} width={15} height={4.2} rx={2} fill={OBJ.white} />
      <Spec g={g} x={79} y={11} rx={4} ry={2} rot={-35} />
    </Canvas>
  );
});

/** Fantezi: altın oyuncu kartı. */
export const CardObj = React.memo(function CardObj({ size }: ObjProps) {
  const g = useGid("ocd");
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <LG id={`${g}c`} x1={0} y1={0} x2={1} y2={1} s={[[0, MAT.gold.hi], [0.35, MAT.gold.base], [0.7, MAT.gold.mid], [1, MAT.gold.dark]]} />
        <LG id={`${g}in`} s={[[0, MAT.amber.base], [1, MAT.amber.dark]]} />
        <LG id={`${g}sil`} s={[[0, MAT.gold.hi], [1, MAT.gold.base]]} />
        <LG id={`${g}holo`} x1={0} y1={0} x2={1} y2={1} s={[[0, OBJ.white, 0], [0.45, OBJ.white, 0], [0.5, OBJ.white, 0.45], [0.55, OBJ.white, 0], [1, OBJ.white, 0]]} />
      </Defs>
      <Shadow g={g} rx={32} />
      <G transform="rotate(7 50 52)">
        <Path d="M22 16 L78 16 L78 76 C 78 82 72 86 66 88 L50 93 L34 88 C 28 86 22 82 22 76 Z" fill={`url(#${g}c)`} />
        <Path d="M28 22 L72 22 L72 74 C 72 79 68 82 63 83 L50 87 L37 83 C 32 82 28 79 28 74 Z" fill={`url(#${g}in)`} />
        <Circle cx={50} cy={46} r={10} fill={`url(#${g}sil)`} />
        <Path d="M32 80 C 32 66 40 59 50 59 C 60 59 68 66 68 80 Z" fill={`url(#${g}sil)`} />
        <FacetStar g={g} cx={36} cy={31} R={7} M={MAT.white} />
        <Path d="M22 16 L78 16 L78 76 C 78 82 72 86 66 88 L50 93 L34 88 C 28 86 22 82 22 76 Z" fill={`url(#${g}holo)`} />
      </G>
      <Twinkle x={80} y={18} r={7} />
    </Canvas>
  );
});

/** Tahmin Ligi: içinde top olan kristal küre. */
export const CrystalObj = React.memo(function CrystalObj({ size }: ObjProps) {
  const g = useGid("ocr");
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <RG id={`${g}aura`} s={OBJ.aura.map((c, i) => [i / (OBJ.aura.length - 1), c, i === OBJ.aura.length - 1 ? 0.85 : 1] as const)} />
        <RG id={`${g}glass`} cx={0.38} cy={0.32} r={0.75} s={[[0, OBJ.white, 0.25], [0.7, MAT.violet.hi, 0.1], [1, MAT.violet.base, 0.55]]} />
        <LG id={`${g}st`} s={vertical(MAT.gold)} />
        <LG id={`${g}stm`} x2={1} y2={0} s={cylinder(MAT.gold)} />
      </Defs>
      <Shadow g={g} cy={93} rx={32} />
      <Path d="M28 90 L72 90 L66 74 L34 74 Z" fill={`url(#${g}stm)`} />
      <Ellipse cx={50} cy={74} rx={17} ry={4} fill={MAT.gold.hi} />
      <Circle cx={50} cy={44} r={33} fill={`url(#${g}aura)`} />
      <Ball g={g} cx={50} cy={48} r={13} />
      <Circle cx={50} cy={44} r={33} fill={`url(#${g}glass)`} />
      <Path d="M26 34 C 30 22 40 15 52 14 C 42 18 34 26 31 36 Z" fill={OBJ.white} opacity={0.75} />
      <Spec g={g} x={66} y={66} rx={8} ry={2} rot={-40} o={0.4} />
      <Twinkle x={68} y={26} r={5} />
      <Twinkle x={30} y={56} r={3.5} o={0.8} />
    </Canvas>
  );
});

/** Final Kuponu: bilet. */
export const TicketObj = React.memo(function TicketObj({ size }: ObjProps) {
  const g = useGid("otk");
  const T = "M10 30 L90 30 L90 44 C 86 44 83 47 83 50 C 83 53 86 56 90 56 L90 70 L10 70 L10 56 C 14 56 17 53 17 50 C 17 47 14 44 10 44 Z";
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <LG id={`${g}t`} x1={0} y1={0} x2={1} y2={1} s={[[0, MAT.coral.hi], [0.3, MAT.coral.base], [1, MAT.pink.mid]]} />
        <LG id={`${g}sh2`} s={[[0, OBJ.white, 0.25], [0.4, OBJ.white, 0], [1, OBJ.ink, 0.2]]} />
      </Defs>
      <Shadow g={g} cy={86} rx={38} ry={5} />
      <G transform="rotate(-12 50 50)">
        <Path d={T} fill={`url(#${g}t)`} />
        <Path d={T} fill={`url(#${g}sh2)`} />
        {[34, 39, 44, 49, 54, 59, 64].map((y) => (
          <Circle key={y} cx={33} cy={y} r={1.1} fill={OBJ.white} opacity={0.75} />
        ))}
        <FacetStar g={g} cx={22} cy={50} R={8} />
        <SvgText x={61} y={57} fontSize={19} fontFamily={fonts.gameBlack} fill={OBJ.white} textAnchor="middle">
          FİNAL
        </SvgText>
        <Spec g={g} x={50} y={34} rx={18} ry={1.8} o={0.7} />
      </G>
    </Canvas>
  );
});

/** Kulüp Arenası: taçlı, çizgili kulüp arması. */
export const CrestObj = React.memo(function CrestObj({ size }: ObjProps) {
  const g = useGid("ocs");
  const IN = "M27 25 L73 25 L73 52 C 73 68 62 79 50 86 C 38 79 27 68 27 52 Z";
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <LG id={`${g}rim`} x2={1} y2={0} s={cylinder(MAT.gold)} />
        <LG id={`${g}r`} s={vertical(MAT.red)} />
        <LG id={`${g}w`} s={vertical(MAT.white)} />
        <RG id={`${g}s`} cx={0.3} cy={0.2} r={0.95} s={ink(0.3)} />
        <ClipPath id={`${g}c`}>
          <Path d={IN} />
        </ClipPath>
      </Defs>
      <Shadow g={g} cy={95} rx={28} ry={4} />
      <Path d="M20 18 L80 18 L80 52 C 80 72 66 85 50 93 C 34 85 20 72 20 52 Z" fill={`url(#${g}rim)`} />
      <G clipPath={`url(#${g}c)`}>
        <Rect x={20} y={20} width={80} height={80} fill={`url(#${g}r)`} />
        <Rect x={36} y={20} width={9} height={80} fill={`url(#${g}w)`} />
        <Rect x={55} y={20} width={9} height={80} fill={`url(#${g}w)`} />
        <Rect x={20} y={20} width={80} height={80} fill={`url(#${g}s)`} />
      </G>
      <FacetStar g={g} cx={50} cy={50} R={11} />
      <Path d="M30 16 L34 4 L42 11 L50 2 L58 11 L66 4 L70 16 Z" fill={`url(#${g}rim)`} />
      <Spec g={g} x={32} y={30} rx={3} ry={9} rot={8} o={0.5} />
    </Canvas>
  );
});

/* ═══════════════════════ MENÜ NESNELERİ ═══════════════════════ */

/** Oyunlar: parlak oyun kolu. */
export const PadObj = React.memo(function PadObj({ size }: ObjProps) {
  const g = useGid("opd");
  const BODY = "M28 32 L72 32 C 86 32 95 52 95 65 C 95 78 86 82 79 77 C 75 74 71 67 65 65 L35 65 C 29 67 25 74 21 77 C 14 82 5 78 5 65 C 5 52 14 32 28 32 Z";
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <RG id={`${g}b`} cx={0.38} cy={0.25} r={0.85} s={sphere(MAT.violet)} />
        <RG id={`${g}k`} cx={0.36} cy={0.3} r={0.78} s={sphere(MAT.white)} />
        {(["red", "yellow", "blue", "green"] as const).map((k) => (
          <RG key={k} id={`${g}${k}`} cx={0.36} cy={0.3} r={0.78} s={sphere(MAT[k])} />
        ))}
      </Defs>
      <Shadow g={g} cy={88} rx={40} ry={5} />
      <Path d={BODY} fill={`url(#${g}b)`} />
      <Rect x={23} y={40} width={8} height={22} rx={2.5} fill={`url(#${g}k)`} />
      <Rect x={16} y={47} width={22} height={8} rx={2.5} fill={`url(#${g}k)`} />
      <Circle cx={72} cy={42} r={5} fill={`url(#${g}yellow)`} />
      <Circle cx={81} cy={51} r={5} fill={`url(#${g}red)`} />
      <Circle cx={72} cy={60} r={5} fill={`url(#${g}green)`} />
      <Circle cx={63} cy={51} r={5} fill={`url(#${g}blue)`} />
      <Spec g={g} x={30} y={37} rx={10} ry={2.6} rot={-10} o={0.8} />
    </Canvas>
  );
});

/** Şehir: projektörlü mini stadyum. */
export const StadiumObj = React.memo(function StadiumObj({ size }: ObjProps) {
  const g = useGid("osd");
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <LG id={`${g}w`} x2={1} y2={0} s={cylinder(MAT.white)} />
        <LG id={`${g}p`} s={[[0, MAT.green.base], [1, MAT.green.mid]]} />
        <LG id={`${g}band`} x2={1} y2={0} s={cylinder(MAT.blue)} />
        <LG id={`${g}pole`} x2={1} y2={0} s={cylinder(MAT.silver)} />
        <RG id={`${g}lamp`} s={[[0, OBJ.white], [0.4, MAT.yellow.hi], [1, MAT.yellow.base, 0]]} />
      </Defs>
      <Shadow g={g} cy={88} rx={44} ry={6} />
      <Rect x={10} y={24} width={4} height={40} rx={2} fill={`url(#${g}pole)`} />
      <Rect x={86} y={24} width={4} height={40} rx={2} fill={`url(#${g}pole)`} />
      <Path d="M8 50 C 10 70 22 82 50 84 C 78 82 90 70 92 50 Z" fill={`url(#${g}w)`} />
      <Path d="M10 60 C 16 70 30 76 50 77 C 70 76 84 70 90 60 L91 54 C 84 64 70 70 50 71 C 30 70 16 64 9 54 Z" fill={`url(#${g}band)`} />
      <Ellipse cx={50} cy={50} rx={42} ry={14} fill={MAT.white.hi} />
      <Ellipse cx={50} cy={51} rx={35} ry={10} fill={`url(#${g}p)`} />
      <Ellipse cx={50} cy={51} rx={7} ry={2.4} fill="none" stroke={OBJ.white} strokeWidth={0.8} opacity={0.8} />
      <Path d="M50 41 L50 61" stroke={OBJ.white} strokeWidth={0.8} opacity={0.8} />
      <Circle cx={12} cy={22} r={9} fill={`url(#${g}lamp)`} />
      <Circle cx={88} cy={22} r={9} fill={`url(#${g}lamp)`} />
      <Spec g={g} x={22} y={66} rx={2.5} ry={7} rot={-30} o={0.6} />
    </Canvas>
  );
});

/** Görevler: dalgalanan flama. */
export const FlagObj = React.memo(function FlagObj({ size }: ObjProps) {
  const g = useGid("ofl");
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <LG id={`${g}pole`} x2={1} y2={0} s={cylinder(MAT.silver)} />
        <RG id={`${g}knob`} cx={0.36} cy={0.3} r={0.78} s={sphere(MAT.gold)} />
        <LG id={`${g}f`} x2={1} y2={0} s={[[0, MAT.red.mid], [0.2, MAT.red.base], [0.38, MAT.red.hi], [0.55, MAT.red.base], [0.75, MAT.red.mid], [0.9, MAT.red.base], [1, MAT.red.mid]]} />
      </Defs>
      <Shadow g={g} cx={32} cy={92} rx={20} ry={4} />
      <Rect x={27} y={10} width={6} height={82} rx={3} fill={`url(#${g}pole)`} />
      <Circle cx={30} cy={9} r={6} fill={`url(#${g}knob)`} />
      <Path d="M33 16 C 50 10 64 22 88 15 L88 50 C 64 57 50 45 33 51 Z" fill={`url(#${g}f)`} />
      <FacetStar g={g} cx={58} cy={33} R={9} M={MAT.white} />
    </Canvas>
  );
});

/** Kariyer: kurdeleli madalya. */
export const MedalObj = React.memo(function MedalObj({ size }: ObjProps) {
  const g = useGid("ome");
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <LG id={`${g}a`} s={vertical(MAT.blue)} />
        <LG id={`${g}b`} s={vertical(MAT.red)} />
        <LG id={`${g}e`} x2={1} y2={0} s={cylinder(MAT.gold)} />
        <RG id={`${g}f`} cx={0.38} cy={0.32} r={0.75} s={sphere(MAT.gold)} />
      </Defs>
      <Shadow g={g} cy={94} rx={24} ry={4} />
      <Path d="M28 4 L46 4 L60 46 L42 46 Z" fill={`url(#${g}a)`} />
      <Path d="M72 4 L54 4 L40 46 L58 46 Z" fill={`url(#${g}b)`} />
      <Circle cx={50} cy={65} r={27} fill={`url(#${g}e)`} />
      <Circle cx={50} cy={63} r={27} fill={`url(#${g}f)`} />
      <Circle cx={50} cy={63} r={19} fill={MAT.gold.mid} opacity={0.5} />
      <FacetStar g={g} cx={50} cy={64} R={15} />
      <Spec g={g} x={36} y={48} rx={8} ry={3.5} rot={-35} />
    </Canvas>
  );
});

/** Online: yörüngeli dünya küresi. */
export const GlobeObj = React.memo(function GlobeObj({ size }: ObjProps) {
  const g = useGid("ogl");
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <RG id={`${g}s`} cx={0.36} cy={0.3} r={0.8} s={sphere(MAT.teal)} />
        <RG id={`${g}sat`} cx={0.36} cy={0.3} r={0.78} s={sphere(MAT.coral)} />
        <ClipPath id={`${g}front`}>
          <Rect x={0} y={50} width={100} height={50} />
        </ClipPath>
        <ClipPath id={`${g}back`}>
          <Rect x={0} y={0} width={100} height={50} />
        </ClipPath>
      </Defs>
      <Shadow g={g} rx={28} />
      <G clipPath={`url(#${g}back)`}>
        <Ellipse cx={50} cy={50} rx={46} ry={14} fill="none" stroke={MAT.gold.mid} strokeWidth={4} transform="rotate(-18 50 50)" />
      </G>
      <Circle cx={50} cy={50} r={32} fill={`url(#${g}s)`} />
      <Ellipse cx={50} cy={50} rx={14} ry={32} fill="none" stroke={OBJ.white} strokeWidth={1.4} opacity={0.35} />
      <Ellipse cx={50} cy={50} rx={32} ry={10} fill="none" stroke={OBJ.white} strokeWidth={1.4} opacity={0.35} />
      <Path d="M18 50 L82 50" stroke={OBJ.white} strokeWidth={1.4} opacity={0.3} />
      <G clipPath={`url(#${g}front)`}>
        <Ellipse cx={50} cy={50} rx={46} ry={14} fill="none" stroke={MAT.gold.base} strokeWidth={4} transform="rotate(-18 50 50)" />
      </G>
      <Circle cx={88} cy={38} r={6} fill={`url(#${g}sat)`} />
      <Spec g={g} x={38} y={33} rx={10} ry={5} rot={-35} />
    </Canvas>
  );
});

/** Mağaza: yontulmuş şimşek (güçlendirici). */
export const BoltObj = React.memo(function BoltObj({ size }: ObjProps) {
  const g = useGid("obt");
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        <LG id={`${g}l`} s={[[0, MAT.yellow.hi], [1, MAT.yellow.base]]} />
        <LG id={`${g}d`} s={[[0, MAT.yellow.mid], [1, MAT.orange.mid]]} />
      </Defs>
      <Shadow g={g} cy={93} rx={22} ry={4} />
      <Polygon points="58,4 20,56 46,56 38,96 80,40 54,40 66,4" fill={MAT.orange.base} stroke={MAT.orange.base} strokeWidth={5} strokeLinejoin="round" />
      <Polygon points="58,4 20,56 46,56 54,40 66,4" fill={`url(#${g}l)`} />
      <Polygon points="46,56 38,96 80,40 54,40" fill={`url(#${g}d)`} />
      <Spec g={g} x={44} y={26} rx={3} ry={12} rot={35} o={0.8} />
    </Canvas>
  );
});

/** Diğer: dört renkli mücevher karo. */
export const GemsObj = React.memo(function GemsObj({ size }: ObjProps) {
  const g = useGid("ogm");
  const gems = [
    { x: 14, y: 14, k: "blue" as const },
    { x: 54, y: 14, k: "pink" as const },
    { x: 14, y: 54, k: "green" as const },
    { x: 54, y: 54, k: "yellow" as const },
  ];
  return (
    <Canvas size={size}>
      <Defs>
        <Base g={g} />
        {gems.map((m) => (
          <LG key={m.k} id={`${g}${m.k}`} x1={0} y1={0} x2={1} y2={1} s={[[0, MAT[m.k].hi], [0.4, MAT[m.k].base], [1, MAT[m.k].dark]]} />
        ))}
      </Defs>
      {gems.map((m) => (
        <G key={m.k}>
          <Rect x={m.x} y={m.y} width={32} height={32} rx={10} fill={`url(#${g}${m.k})`} />
          <Spec g={g} x={m.x + 10} y={m.y + 8} rx={6} ry={2.6} rot={-30} o={0.9} />
        </G>
      ))}
    </Canvas>
  );
});

/* ═══════════════════════ KATALOG ═══════════════════════ */

export const OBJECTS = {
  ball: BallObj,
  bolt: BoltObj,
  boot: BootObj,
  bounce: BounceObj,
  calendar: CalendarObj,
  card: CardObj,
  chest: ChestObj,
  coin: CoinObj,
  cones: ConesObj,
  crest: CrestObj,
  crystal: CrystalObj,
  fireball: FireBallObj,
  flag: FlagObj,
  gems: GemsObj,
  gift: GiftObj,
  globe: GlobeObj,
  goal: GoalObj,
  heart: HeartObj,
  jersey: JerseyObj,
  medal: MedalObj,
  mystery: MysteryObj,
  pad: PadObj,
  scoreboard: ScoreboardObj,
  shield: ShieldObj,
  squad: SquadObj,
  stadium: StadiumObj,
  star: StarObj,
  tea: TeaObj,
  ticket: TicketObj,
  tiles: TilesObj,
  trio: TrioObj,
  trophy: TrophyObj,
  wheel: WheelObj,
} as const;

export type ObjectName = keyof typeof OBJECTS;

/** Adla nesne (karo, raf, menü). */
export function GameObject({ name, size }: { name: ObjectName; size: number }) {
  const C = OBJECTS[name] as React.ComponentType<ObjProps>;
  return <C size={size} />;
}

/** Her oyunun nesnesi (Oyun Merkezi kartı ve oyun ana sayfasının sahnesi). */
export const GAME_OBJECT: Record<string, ObjectName> = {
  uclu: "trio",
  ucle: "tiles",
  soyunma: "jersey",
  kantin: "tea",
  kariyer: "boot",
  penalti: "goal",
  kadro: "squad",
  savunma: "shield",
  slalom: "cones",
  sektir: "bounce",
  eliteleague: "trophy",
  gunun: "calendar",
  kimbu: "mystery",
  seri: "fireball",
  tahmin: "scoreboard",
  fantezi: "card",
  tahminLigi: "crystal",
  finalTahmin: "ticket",
  kulupArenasi: "crest",
};

/** Ödülün nesnesi (jeton · güçlendirici · can · yıldız). */
export function PrizeObj({ kind, size = 32 }: { kind: "coins" | "booster" | "lives" | "stars"; size?: number }) {
  if (kind === "coins") return <CoinObj size={size} />;
  if (kind === "lives") return <HeartObj size={size} />;
  if (kind === "stars") return <StarObj size={size} />;
  return <BoltObj size={size} />;
}
