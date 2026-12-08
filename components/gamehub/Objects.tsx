/**
 * OYUN NESNELERİ — 2026-12 v7 "AFİŞ" (düz 2D).
 *
 * Oyun dünyasının bütün ikonları burada. v6'nın ışıkla modellenmiş, parlamalı
 * "heykel" nesneleri kullanıcıya bulanık ve sıradan geldi ("çok daha düzgün,
 * net anlaşılır; gerekirse 2D, renkleri canlı"). v7'de her nesne:
 *   · DÜZ renkli yüzeylerden kurulur (posterPalette `HUE`: light · base · shade),
 *   · hacmi keskin kenarlı koyu yüz + beyaz cila şeridiyle verir,
 *   · gradyan, bulanık ışıma, koyu dış kontur kullanmaz.
 *
 * Oyuna ait adlar (trio, tea, cones …) oyunun AMBLEM çizimine gider
 * (components/gamehub/Emblems.tsx); böylece sekme, menü ve kart aynı çizimi
 * kullanır. Bütün nesneler 100×100 tuvalde; `size` yalnız ölçekler.
 */

import React from "react";
import { Circle, ClipPath, Defs, Ellipse, G, Line, Path, Polygon, Rect, Text as SvgText } from "react-native-svg";

import { useGid } from "@/components/gamehome/GameArt";
import { HUE, INK } from "@/lib/game/posterPalette";
import { fonts } from "@/theme";

import { EMBLEM_ART, Diamond, Heart, Square, Token } from "./Emblems";
import { Ball, Canvas, Contact, FacetStar, Shine, Spark, starPoints } from "./FlatKit";

type ObjProps = { size: number };
const starPoly = (cx: number, cy: number, R: number, inner = 0.5) => starPoints(cx, cy, R, inner).map((q) => q.join(",")).join(" ");

/* ═══════════════════════ HUD ═══════════════════════ */

export const StarObj = React.memo(function StarObj({ size }: ObjProps) {
  return (
    <Canvas size={size}>
      <Contact cy={92} rx={26} ry={4} />
      <FacetStar cx={50} cy={53} R={40} tone={HUE.gold} />
    </Canvas>
  );
});

export const CoinObj = React.memo(function CoinObj({ size }: ObjProps) {
  return (
    <Canvas size={size}>
      <Contact cy={93} rx={28} ry={4} />
      <Circle cx={50} cy={50} r={40} fill={HUE.gold.shade} />
      <Circle cx={47} cy={47} r={37} fill={HUE.gold.base} />
      <Circle cx={47} cy={47} r={26} fill={HUE.gold.shade} />
      <Circle cx={45.5} cy={45.5} r={24} fill={HUE.gold.base} />
      <Polygon points={starPoly(46.5, 48, 15)} fill={HUE.gold.shade} />
      <Polygon points={starPoly(45.5, 46.5, 14)} fill={HUE.gold.light} />
      <Shine x={26} y={28} w={16} h={6} o={0.75} />
    </Canvas>
  );
});

export const HeartObj = React.memo(function HeartObj({ size }: ObjProps) {
  return (
    <Canvas size={size}>
      <Contact cy={93} rx={24} ry={4} />
      <Heart cx={50} cy={54} r={34} tone={HUE.red} />
      <Shine x={30} y={34} w={16} h={6} rot={-40} o={0.75} />
    </Canvas>
  );
});

export const TrophyObj = React.memo(function TrophyObj({ size }: ObjProps) {
  const g = useGid("otr");
  return <Canvas size={size}>{EMBLEM_ART.eliteleague(g)}</Canvas>;
});

/* ═══════════════════════ ÖDÜLLER ═══════════════════════ */

export const GiftObj = React.memo(function GiftObj({ size }: ObjProps) {
  return (
    <Canvas size={size}>
      <Contact cy={92} rx={36} />
      <Rect x={18} y={44} width={64} height={44} rx={6} fill={HUE.pink.base} />
      <Rect x={56} y={44} width={26} height={44} rx={6} fill={HUE.pink.shade} />
      <Rect x={12} y={30} width={76} height={18} rx={6} fill={HUE.pink.light} />
      <Rect x={58} y={30} width={30} height={18} rx={6} fill={HUE.pink.base} />
      <Rect x={44} y={30} width={12} height={58} fill={HUE.gold.base} />
      <Rect x={51} y={30} width={5} height={58} fill={HUE.gold.shade} />
      <Path d="M50 30 C 36 12, 20 18, 30 28 C 34 32, 44 31, 50 30 Z" fill={HUE.gold.base} />
      <Path d="M50 30 C 64 12, 80 18, 70 28 C 66 32, 56 31, 50 30 Z" fill={HUE.gold.shade} />
      <Circle cx={50} cy={30} r={6} fill={HUE.gold.light} />
      <Shine x={24} y={58} w={4} h={18} rot={0} o={0.45} />
    </Canvas>
  );
});

export const WheelObj = React.memo(function WheelObj({ size }: ObjProps) {
  const cols = [HUE.red, HUE.gold, HUE.blue, HUE.green, HUE.violet, HUE.orange, HUE.pink, HUE.cyan];
  const R = 34;
  return (
    <Canvas size={size}>
      <Path d="M38 80 L62 80 L68 94 L32 94 Z" fill={HUE.night.base} />
      <Path d="M50 80 L62 80 L68 94 L50 94 Z" fill={HUE.night.shade} />
      <Circle cx={50} cy={48} r={42} fill={HUE.paper.shade} />
      <Circle cx={48.5} cy={46.5} r={40.5} fill={INK.white} />
      {cols.map((c, i) => {
        const a1 = ((-90 + i * 45) * Math.PI) / 180;
        const a2 = ((-90 + (i + 1) * 45) * Math.PI) / 180;
        return <Path key={i} d={`M50 48 L${50 + Math.cos(a1) * R} ${48 + Math.sin(a1) * R} A${R} ${R} 0 0 1 ${50 + Math.cos(a2) * R} ${48 + Math.sin(a2) * R} Z`} fill={i % 2 ? c.base : c.shade} />;
      })}
      {Array.from({ length: 8 }, (_, i) => {
        const a = ((-90 + i * 45 + 22.5) * Math.PI) / 180;
        return <Circle key={i} cx={50 + Math.cos(a) * 38} cy={48 + Math.sin(a) * 38} r={2} fill={HUE.gold.base} />;
      })}
      <Circle cx={50} cy={48} r={9} fill={HUE.gold.shade} />
      <Circle cx={49} cy={47} r={7.4} fill={HUE.gold.base} />
      <Path d="M41 2 L59 2 L50 16 Z" fill={HUE.red.base} />
      <Path d="M50 2 L59 2 L50 16 Z" fill={HUE.red.shade} />
    </Canvas>
  );
});

export const ChestObj = React.memo(function ChestObj({ size, open = false }: ObjProps & { open?: boolean }) {
  const V = HUE.violet;
  return (
    <Canvas size={size}>
      <Contact cy={92} rx={40} />
      {open ? (
        <G>
          <Circle cx={50} cy={40} r={30} fill={HUE.gold.light} opacity={0.55} />
          <Path d="M16 40 L22 10 Q50 2 78 10 L84 40 Z" fill={V.shade} />
          <Path d="M20 38 L25 14 Q50 7 75 14 L80 38 Z" fill={V.deep} />
          <Circle cx={36} cy={44} r={9} fill={HUE.gold.shade} />
          <Circle cx={50} cy={40} r={10} fill={HUE.gold.base} />
          <Circle cx={64} cy={44} r={9} fill={HUE.gold.shade} />
          <Spark x={50} y={18} r={7} color={INK.white} />
        </G>
      ) : (
        <G>
          <Path d="M14 50 L14 38 Q14 20 50 20 Q86 20 86 38 L86 50 Z" fill={V.base} />
          <Path d="M58 20.6 Q86 22 86 38 L86 50 L58 50 Z" fill={V.shade} />
          <Rect x={24} y={20} width={8} height={30} fill={HUE.gold.base} />
          <Rect x={68} y={20} width={8} height={30} fill={HUE.gold.shade} />
          <Shine x={36} y={28} w={14} h={4} rot={-8} o={0.5} />
        </G>
      )}
      <Rect x={14} y={48} width={72} height={40} rx={5} fill={V.base} />
      <Rect x={58} y={48} width={28} height={40} rx={5} fill={V.shade} />
      <Rect x={14} y={48} width={72} height={6} fill={V.deep} opacity={0.5} />
      <Rect x={24} y={48} width={8} height={40} fill={HUE.gold.base} />
      <Rect x={68} y={48} width={8} height={40} fill={HUE.gold.shade} />
      <Rect x={41} y={44} width={18} height={20} rx={4} fill={HUE.gold.shade} />
      <Rect x={41} y={44} width={15} height={18} rx={4} fill={HUE.gold.base} />
      <Circle cx={48.5} cy={51} r={2.6} fill={V.deep} />
      <Rect x={47.5} y={52} width={2} height={5} fill={V.deep} />
    </Canvas>
  );
});

export const GoalObj = React.memo(function GoalObj({ size }: ObjProps) {
  const g = useGid("ogl");
  return (
    <Canvas size={size}>
      <Defs>
        <ClipPath id={`${g}n`}>
          <Rect x={14} y={26} width={72} height={52} />
        </ClipPath>
      </Defs>
      <Ellipse cx={50} cy={84} rx={46} ry={8} fill={HUE.grass.base} />
      <Ellipse cx={50} cy={82} rx={44} ry={6} fill={HUE.grass.light} />
      <Rect x={14} y={26} width={72} height={52} fill={HUE.night.base} opacity={0.18} />
      <G clipPath={`url(#${g}n)`}>
        {Array.from({ length: 10 }, (_, i) => (
          <Line key={`v${i}`} x1={14 + i * 8} y1={26} x2={14 + i * 8} y2={78} stroke={INK.white} strokeWidth={1.4} />
        ))}
        {Array.from({ length: 7 }, (_, i) => (
          <Line key={`h${i}`} x1={14} y1={26 + i * 8} x2={86} y2={26 + i * 8} stroke={INK.white} strokeWidth={1.4} />
        ))}
      </G>
      <Rect x={8} y={20} width={7} height={62} rx={2.5} fill={INK.white} />
      <Rect x={85} y={20} width={7} height={62} rx={2.5} fill={HUE.paper.shade} />
      <Rect x={8} y={20} width={84} height={7} rx={2.5} fill={INK.white} />
      <Ball id={`${g}b`} cx={64} cy={64} r={13} />
    </Canvas>
  );
});

/* ═══════════════════════ GENEL ═══════════════════════ */

export const BallObj = React.memo(function BallObj({ size }: ObjProps) {
  const g = useGid("oba");
  return (
    <Canvas size={size}>
      <Contact cy={93} rx={28} ry={4} />
      <Ball id={g} cx={50} cy={48} r={40} />
    </Canvas>
  );
});

export const CalendarObj = React.memo(function CalendarObj({ size, label = "10" }: ObjProps & { label?: string }) {
  return (
    <Canvas size={size}>
      <Contact cy={93} rx={34} />
      <Rect x={14} y={20} width={72} height={70} rx={12} fill={HUE.paper.shade} />
      <Rect x={14} y={18} width={72} height={68} rx={12} fill={INK.white} />
      <Path d="M14 30 Q14 18 26 18 L74 18 Q86 18 86 30 L86 38 L14 38 Z" fill={HUE.red.base} />
      <Path d="M60 18 L74 18 Q86 18 86 30 L86 38 L60 38 Z" fill={HUE.red.shade} />
      {[32, 68].map((x) => (
        <G key={x}>
          <Rect x={x - 3.5} y={9} width={7} height={18} rx={3.5} fill={HUE.silver.shade} />
          <Rect x={x - 3.5} y={9} width={4} height={18} rx={2} fill={HUE.silver.base} />
        </G>
      ))}
      {label ? (
        <SvgText x={50} y={76} fontFamily={fonts.heading} fontSize={label.length > 2 ? 24 : 32} fill={INK.ink} textAnchor="middle">
          {label}
        </SvgText>
      ) : (
        <G>
          {[0, 1, 2].map((r) =>
            [0, 1, 2, 3].map((c) => <Rect key={`${r}${c}`} x={24 + c * 14} y={46 + r * 12} width={9} height={7} rx={2} fill={r === 1 && c === 2 ? HUE.red.base : HUE.paper.shade} />),
          )}
        </G>
      )}
    </Canvas>
  );
});

export const BoltObj = React.memo(function BoltObj({ size }: ObjProps) {
  return (
    <Canvas size={size}>
      <Contact cy={93} rx={20} ry={3.5} />
      <Path d="M60 4 L22 54 L46 54 L36 94 L80 38 L54 38 L66 4 Z" fill={HUE.gold.base} />
      <Path d="M66 4 L54 38 L80 38 L36 94 L50 46 L56 22 Z" fill={HUE.gold.shade} />
      <Path d="M58 10 L30 50 L38 50 Z" fill={HUE.gold.light} />
    </Canvas>
  );
});

export const GemsObj = React.memo(function GemsObj({ size }: ObjProps) {
  return (
    <Canvas size={size}>
      <Contact cy={93} rx={36} />
      <Token cx={29} cy={29} r={17} tone={HUE.red} />
      <Diamond cx={71} cy={29} r={19} tone={HUE.blue} />
      <Square cx={29} cy={71} r={15} tone={HUE.green} />
      <FacetStar cx={71} cy={71} R={20} tone={HUE.gold} />
    </Canvas>
  );
});

export const PadObj = React.memo(function PadObj({ size }: ObjProps) {
  const V = HUE.violet;
  return (
    <Canvas size={size}>
      <Contact cy={88} rx={38} ry={4} />
      <Path d="M30 26 L70 26 Q90 26 94 50 Q98 76 82 78 Q72 79 64 64 L36 64 Q28 79 18 78 Q2 76 6 50 Q10 26 30 26 Z" fill={V.base} />
      <Path d="M50 26 L70 26 Q90 26 94 50 Q98 76 82 78 Q72 79 64 64 L50 64 Z" fill={V.shade} />
      <Rect x={20} y={41} width={20} height={7} rx={2.5} fill={INK.white} />
      <Rect x={26.5} y={34.5} width={7} height={20} rx={2.5} fill={INK.white} />
      <Circle cx={72} cy={36} r={4.6} fill={HUE.gold.base} />
      <Circle cx={81} cy={45} r={4.6} fill={HUE.red.base} />
      <Circle cx={63} cy={45} r={4.6} fill={HUE.cyan.base} />
      <Circle cx={72} cy={54} r={4.6} fill={HUE.green.base} />
      <Rect x={44} y={34} width={12} height={4} rx={2} fill={V.deep} />
      <Shine x={22} y={30} w={12} h={4} rot={-12} o={0.5} />
    </Canvas>
  );
});

export const StadiumObj = React.memo(function StadiumObj({ size }: ObjProps) {
  return (
    <Canvas size={size}>
      <Contact cy={90} rx={44} />
      {[14, 86].map((x) => (
        <G key={x}>
          <Rect x={x - 1.6} y={12} width={3.2} height={44} fill={HUE.silver.shade} />
          <Rect x={x - 7} y={8} width={14} height={9} rx={2.5} fill={HUE.gold.base} />
          <Rect x={x - 7} y={8} width={14} height={4} rx={2} fill={HUE.gold.light} />
        </G>
      ))}
      <Ellipse cx={50} cy={62} rx={46} ry={24} fill={HUE.blue.shade} />
      <Ellipse cx={50} cy={58} rx={46} ry={22} fill={HUE.blue.base} />
      <Ellipse cx={50} cy={60} rx={36} ry={15} fill={HUE.grass.shade} />
      <Ellipse cx={50} cy={61} rx={34} ry={13} fill={HUE.grass.base} />
      <Line x1={50} y1={48} x2={50} y2={74} stroke={INK.white} strokeWidth={1.6} opacity={0.85} />
      <Ellipse cx={50} cy={61} rx={7} ry={3.6} fill="none" stroke={INK.white} strokeWidth={1.6} opacity={0.85} />
      {Array.from({ length: 9 }, (_, i) => (
        <Rect key={i} x={10 + i * 9.2} y={41 + Math.abs(4 - i) * 0.9} width={5} height={2.4} rx={1.2} fill={HUE.blue.light} opacity={0.7} />
      ))}
    </Canvas>
  );
});

export const FlagObj = React.memo(function FlagObj({ size }: ObjProps) {
  return (
    <Canvas size={size}>
      <Contact cy={92} rx={14} ry={3} />
      <Rect x={20} y={8} width={6} height={84} rx={3} fill={HUE.silver.shade} />
      <Rect x={20} y={8} width={3} height={84} rx={1.5} fill={INK.white} />
      <Circle cx={23} cy={8} r={5} fill={HUE.gold.base} />
      <Path d="M26 14 Q46 6 62 14 Q76 21 90 14 L90 54 Q76 61 62 54 Q46 46 26 54 Z" fill={HUE.red.base} />
      <Path d="M62 14 Q76 21 90 14 L90 54 Q76 61 62 54 Z" fill={HUE.red.shade} />
      <Polygon points={starPoly(52, 34, 10)} fill={INK.white} />
    </Canvas>
  );
});

export const MedalObj = React.memo(function MedalObj({ size }: ObjProps) {
  return (
    <Canvas size={size}>
      <Contact cy={94} rx={22} ry={3.5} />
      <Path d="M24 4 L44 4 L58 44 L44 48 Z" fill={HUE.blue.base} />
      <Path d="M76 4 L56 4 L42 44 L56 48 Z" fill={HUE.red.base} />
      <Path d="M66 4 L76 4 L56 48 L50 46 Z" fill={HUE.red.shade} />
      <Circle cx={50} cy={64} r={28} fill={HUE.gold.shade} />
      <Circle cx={48} cy={62} r={26} fill={HUE.gold.base} />
      <Circle cx={48} cy={62} r={18} fill={HUE.gold.shade} />
      <Circle cx={47} cy={61} r={16.5} fill={HUE.gold.base} />
      <Polygon points={starPoly(47, 62, 11)} fill={HUE.gold.light} />
      <Shine x={34} y={48} w={10} h={4} o={0.7} />
    </Canvas>
  );
});

export const GlobeObj = React.memo(function GlobeObj({ size }: ObjProps) {
  const g = useGid("ogb");
  return (
    <Canvas size={size}>
      <Defs>
        <ClipPath id={`${g}c`}>
          <Circle cx={50} cy={50} r={34} />
        </ClipPath>
      </Defs>
      <Contact cy={93} rx={28} ry={4} />
      <Circle cx={50} cy={50} r={34} fill={HUE.cyan.shade} />
      <G clipPath={`url(#${g}c)`}>
        <Circle cx={46} cy={46} r={32} fill={HUE.cyan.base} />
        <Path d="M30 24 Q42 20 46 30 Q40 38 30 36 Q24 30 30 24 Z M52 46 Q64 40 74 50 Q70 64 58 66 Q50 58 52 46 Z M24 56 Q32 54 36 62 Q32 70 26 68 Z" fill={HUE.green.base} />
        <Ellipse cx={50} cy={50} rx={14} ry={34} fill="none" stroke={INK.white} strokeWidth={1.8} opacity={0.55} />
        <Line x1={16} y1={50} x2={84} y2={50} stroke={INK.white} strokeWidth={1.8} opacity={0.55} />
        <Line x1={20} y1={34} x2={80} y2={34} stroke={INK.white} strokeWidth={1.6} opacity={0.4} />
        <Line x1={20} y1={66} x2={80} y2={66} stroke={INK.white} strokeWidth={1.6} opacity={0.4} />
      </G>
      <Ellipse cx={50} cy={50} rx={46} ry={14} fill="none" stroke={HUE.gold.base} strokeWidth={4} transform="rotate(-18 50 50)" />
      <Circle cx={88} cy={36} r={7} fill={HUE.gold.base} />
      <Circle cx={87} cy={35} r={5} fill={HUE.gold.light} />
      <Shine x={34} y={28} w={10} h={4} o={0.7} />
      <Spark x={14} y={14} r={5} color={HUE.gold.light} />
    </Canvas>
  );
});

/* ═══════════════════════ OYUN ÇİZİMLERİ (amblemlerden) ═══════════════════════ */

function artObj(game: string) {
  const C = React.memo(function EmblemObj({ size }: ObjProps) {
    const g = useGid(`o${game}`);
    return <Canvas size={size}>{EMBLEM_ART[game](g)}</Canvas>;
  });
  return C;
}

export const TrioObj = artObj("uclu");
export const TilesObj = artObj("ucle");
export const JerseyObj = artObj("soyunma");
export const TeaObj = artObj("kantin");
export const BootObj = artObj("kariyer");
export const SquadObj = artObj("kadro");
export const ShieldObj = artObj("savunma");
export const ConesObj = artObj("slalom");
export const BounceObj = artObj("sektir");
export const MysteryObj = artObj("kimbu");
export const FireBallObj = artObj("seri");
export const ScoreboardObj = artObj("tahmin");
export const CardObj = artObj("fantezi");
export const CrystalObj = artObj("tahminLigi");
export const TicketObj = artObj("finalTahmin");
export const CrestObj = artObj("kulupArenasi");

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

/** Her oyunun nesnesi (eski çağrılar için; yeni kartlar EmblemTile kullanır). */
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
