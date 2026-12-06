/**
 * OYUN AMBLEMLERİ — 2026-12 v7 "AFİŞ".
 *
 * Her oyunun kendine ÖZEL, oyunun ne yaptığını anlatan düz (2D) çizimi.
 * Hazır ikon (kupa, hediye, takvim) değil; her biri oyunun mekaniğini tek
 * bakışta söyleyen küçük bir afiş:
 *
 *   Elit Üçlü      3×3 tahta, ortadaki üç altın yıldız yan yana (üçlü)
 *   Üçle Kazan     karolar rafa iner, rafta üç aynı karo
 *   Soyunma Odası  üç dolap, ortası açık, askıda forma
 *   Kantin         tepside ince belli çay ve simit, köşede sipariş fişi
 *   Kariyer Yolu   üç basamak, top basamak basamak zirvedeki yıldıza
 *   Penaltı        kale, uçan kaleci, top doksanda
 *   Kadro Koşusu   "+3" kapısına koşan oyuncu kalabalığı
 *   Savunma Hattı  kalkan önünde üç savunmacı, top duvardan seker
 *   Slalom         kırmızı koniler arasında kıvrılan top izi
 *   Top Sektir     dokunma halkası, top barajın boşluğundan geçer
 *   ELITELEAGUE    büyük kulplu kupa, kaidesinde yıldız
 *   Günün Testi    takvim yaprağında 10, köşede soru rozeti
 *   Kim Bu?        spot ışığında soru işaretli silüet, büyüteç
 *   Gol Düellosu   iki forma karşı karşıya, ortada VS şimşeği
 *   Kim Kazandı?   skor tabelası ve 1 · X · 2 düğmeleri
 *   Fantezi        saha üstünde 5 oyuncu kartı, kaptan altın
 *   Tahmin Ligi    skor kartı, iki hanede artı/eksi okları
 *   Final Kuponu   FİNAL başlıklı kupon, işaretli satırlar, damga
 *   Kulüp Arenası  üç sütunlu kürsü, tepelerinde kulüp armaları
 *
 * `EmblemArt` yalnız çizimdir (saydam zemin); `EmblemTile` oyunun rengini
 * ve deseni olan yuvarlak karo. Renkler yalnız posterPalette'ten.
 */

import React from "react";
import { View } from "react-native";
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Line, Path, Polygon, Rect, Text as SvgText } from "react-native-svg";

import { useGid } from "@/components/gamehome/GameArt";
import { GAME_HUE, HUE, INK, type HueName, type Tone } from "@/lib/game/posterPalette";
import { fonts } from "@/theme";

import { Ball, Canvas, Contact, FacetStar, Person, Shine, Spark, starPoints } from "./FlatKit";

type ArtFn = (g: string) => React.ReactNode;

/* ═══════════════════════ ORTAK PARÇALAR ═══════════════════════ */

/** Düz pul: gölge hilali sağ altta (kırpma gerekmez). */
export function Token({ cx, cy, r, tone }: { cx: number; cy: number; r: number; tone: Tone }) {
  return (
    <G>
      <Circle cx={cx} cy={cy} r={r} fill={tone.shade} />
      <Circle cx={cx - r * 0.12} cy={cy - r * 0.12} r={r * 0.88} fill={tone.base} />
      <Shine x={cx - r * 0.38} y={cy - r * 0.4} w={r * 0.5} h={r * 0.22} o={0.7} />
    </G>
  );
}

export function Diamond({ cx, cy, r, tone }: { cx: number; cy: number; r: number; tone: Tone }) {
  return (
    <G>
      <Polygon points={`${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`} fill={tone.base} />
      <Polygon points={`${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r}`} fill={tone.shade} />
      <Polygon points={`${cx - r * 0.55},${cy - r * 0.05} ${cx - r * 0.05},${cy - r * 0.55} ${cx - r * 0.05},${cy - r * 0.3} ${cx - r * 0.3},${cy - r * 0.05}`} fill={INK.white} opacity={0.6} />
    </G>
  );
}

export function Square({ cx, cy, r, tone }: { cx: number; cy: number; r: number; tone: Tone }) {
  return (
    <G>
      <Rect x={cx - r} y={cy - r} width={r * 2} height={r * 2} rx={r * 0.38} fill={tone.shade} />
      <Rect x={cx - r} y={cy - r} width={r * 1.8} height={r * 1.8} rx={r * 0.34} fill={tone.base} />
      <Shine x={cx - r * 0.4} y={cy - r * 0.45} w={r * 0.6} h={r * 0.22} rot={0} o={0.65} />
    </G>
  );
}

/** Forma (tişört) — merkez (cx, cy), ölçek s; numara beyaz. */
export function Jersey({ cx, cy, s, tone, num, collar = INK.white }: { cx: number; cy: number; s: number; tone: Tone; num?: string; collar?: string }) {
  const p = (x: number, y: number) => `${(cx + x * s).toFixed(2)} ${(cy + y * s).toFixed(2)}`;
  const body = `M${p(-14, -14)} L${p(-6, -17)} Q${p(0, -12)} ${p(6, -17)} L${p(14, -14)} L${p(22, -3)} L${p(14, 2)} L${p(13, 0)} L${p(13, 18)} Q${p(13, 20)} ${p(11, 20)} L${p(-11, 20)} Q${p(-13, 20)} ${p(-13, 18)} L${p(-13, 0)} L${p(-14, 2)} L${p(-22, -3)} Z`;
  const shade = `M${p(5, -16.5)} L${p(6, -17)} L${p(14, -14)} L${p(22, -3)} L${p(14, 2)} L${p(13, 0)} L${p(13, 18)} Q${p(13, 20)} ${p(11, 20)} L${p(6, 20)} Z`;
  return (
    <G>
      <Path d={body} fill={tone.base} />
      <Path d={shade} fill={tone.shade} />
      <Path d={`M${p(-6, -17)} Q${p(0, -12)} ${p(6, -17)} Q${p(0, -8)} ${p(-6, -17)} Z`} fill={collar} />
      {num ? (
        <SvgText x={cx} y={cy + 11 * s} fontFamily={fonts.heading} fontSize={17 * s} fill={INK.white} textAnchor="middle">
          {num}
        </SvgText>
      ) : null}
    </G>
  );
}

/** Arma (kalkan) — üst kenar ortası (cx, top), genişlik w. */
export function Crest({ cx, top, w, tone, star = true }: { cx: number; top: number; w: number; tone: Tone; star?: boolean }) {
  const h = w * 1.18;
  const d = `M${cx - w / 2} ${top + h * 0.12} Q${cx} ${top - h * 0.04} ${cx + w / 2} ${top + h * 0.12} L${cx + w / 2} ${top + h * 0.5} Q${cx + w / 2} ${top + h * 0.82} ${cx} ${top + h} Q${cx - w / 2} ${top + h * 0.82} ${cx - w / 2} ${top + h * 0.5} Z`;
  const right = `M${cx} ${top + h * 0.04} Q${cx + w * 0.25} ${top + h * 0.06} ${cx + w / 2} ${top + h * 0.12} L${cx + w / 2} ${top + h * 0.5} Q${cx + w / 2} ${top + h * 0.82} ${cx} ${top + h} Z`;
  return (
    <G>
      <Path d={d} fill={tone.base} />
      <Path d={right} fill={tone.shade} />
      <Path d={`M${cx - w * 0.5} ${top + h * 0.42} L${cx + w * 0.5} ${top + h * 0.42} L${cx + w * 0.5} ${top + h * 0.56} L${cx - w * 0.5} ${top + h * 0.56} Z`} fill={INK.white} opacity={0.9} />
      {star ? <Polygon points={starPoints(cx, top + h * 0.26, w * 0.14).map((q) => q.join(",")).join(" ")} fill={INK.white} /> : null}
    </G>
  );
}

/** Trafik konisi — taban ortası (cx, by), yükseklik h. */
function Cone({ cx, by, h, tone }: { cx: number; by: number; h: number; tone: Tone }) {
  const w = h * 0.62;
  const top = by - h;
  const at = (k: number) => w * 0.12 + (w / 2 - w * 0.12) * k;
  const band = (k1: number, k2: number) =>
    `M${cx - at(k1)} ${top + h * 0.86 * k1} L${cx + at(k1)} ${top + h * 0.86 * k1} L${cx + at(k2)} ${top + h * 0.86 * k2} L${cx - at(k2)} ${top + h * 0.86 * k2} Z`;
  return (
    <G>
      <Ellipse cx={cx + h * 0.06} cy={by + 1} rx={w * 0.72} ry={h * 0.07} fill={INK.contact} />
      <Rect x={cx - w * 0.66} y={by - h * 0.14} width={w * 1.32} height={h * 0.14} rx={h * 0.04} fill={tone.shade} />
      <Path d={`M${cx - w * 0.12} ${top} L${cx + w * 0.12} ${top} L${cx + w / 2} ${by - h * 0.14} L${cx - w / 2} ${by - h * 0.14} Z`} fill={tone.base} />
      <Path d={`M${cx + w * 0.02} ${top} L${cx + w * 0.12} ${top} L${cx + w / 2} ${by - h * 0.14} L${cx + w * 0.14} ${by - h * 0.14} Z`} fill={tone.shade} />
      <Path d={band(0.3, 0.44)} fill={INK.white} />
      <Path d={band(0.62, 0.76)} fill={INK.white} />
    </G>
  );
}

/** Pul figür (kalabalık): yuvarlak baş + yuvarlatılmış gövde. Taban ortası. */
function Pawn({ x, y, s, tone }: { x: number; y: number; s: number; tone: Tone }) {
  return (
    <G>
      <Ellipse cx={x} cy={y} rx={6.4 * s} ry={1.8 * s} fill={INK.contact} />
      <Rect x={x - 5.5 * s} y={y - 11 * s} width={11 * s} height={11 * s} rx={4.4 * s} fill={tone.base} />
      <Rect x={x + 0.5 * s} y={y - 11 * s} width={5 * s} height={11 * s} rx={2.5 * s} fill={tone.shade} />
      <Circle cx={x} cy={y - 15 * s} r={4.6 * s} fill={HUE.wood.light} />
    </G>
  );
}

/** Karo (Üçle Kazan): kalın alt kenarlı beyaz karo. */
function Tile({ x, y, w, h, rot = 0, children }: { x: number; y: number; w: number; h: number; rot?: number; children?: React.ReactNode }) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  return (
    <G transform={rot ? `rotate(${rot} ${cx} ${cy})` : undefined}>
      <Rect x={x} y={y + h * 0.12} width={w} height={h} rx={w * 0.22} fill={HUE.paper.shade} />
      <Rect x={x} y={y} width={w} height={h} rx={w * 0.22} fill={INK.white} />
      {children}
    </G>
  );
}

export function Heart({ cx, cy, r, tone }: { cx: number; cy: number; r: number; tone: Tone }) {
  const d = `M${cx} ${cy + r * 0.9} C ${cx - r * 1.4} ${cy - r * 0.1} ${cx - r * 0.9} ${cy - r * 1.25} ${cx} ${cy - r * 0.45} C ${cx + r * 0.9} ${cy - r * 1.25} ${cx + r * 1.4} ${cy - r * 0.1} ${cx} ${cy + r * 0.9} Z`;
  return (
    <G>
      <Path d={d} fill={tone.base} />
      <Path d={`M${cx} ${cy - r * 0.45} C ${cx + r * 0.9} ${cy - r * 1.25} ${cx + r * 1.4} ${cy - r * 0.1} ${cx} ${cy + r * 0.9} Z`} fill={tone.shade} />
    </G>
  );
}

const T = (text: string, x: number, y: number, size: number, fill: string, anchor: "middle" | "start" | "end" = "middle") => (
  <SvgText x={x} y={y} fontFamily={fonts.heading} fontSize={size} fill={fill} textAnchor={anchor}>
    {text}
  </SvgText>
);

/* ═══════════════════════ ÇİZİMLER ═══════════════════════ */

const uclu: ArtFn = (g) => {
  const cells = [18, 40.7, 63.3];
  const kinds: (null | ((cx: number, cy: number) => React.ReactNode))[][] = [
    [(x, y) => <Token cx={x} cy={y} r={7.6} tone={HUE.red} />, (x, y) => <Diamond cx={x} cy={y} r={8.4} tone={HUE.blue} />, (x, y) => <Square cx={x} cy={y} r={6.8} tone={HUE.violet} />],
    [null, null, null],
    [(x, y) => <Diamond cx={x} cy={y} r={8.4} tone={HUE.blue} />, (x, y) => <Square cx={x} cy={y} r={6.8} tone={HUE.violet} />, (x, y) => <Token cx={x} cy={y} r={7.6} tone={HUE.red} />],
  ];
  return (
    <G key={g}>
      <Contact cy={91} rx={36} />
      <Rect x={12} y={14} width={76} height={76} rx={14} fill={HUE.paper.shade} />
      <Rect x={12} y={12} width={76} height={76} rx={14} fill={INK.white} />
      {cells.map((y, r) =>
        cells.map((x, c) => (
          <Rect key={`${r}${c}`} x={x} y={y - 1.7} width={18.7} height={18.7} rx={5} fill={HUE.paper.base} />
        )),
      )}
      <Rect x={14.5} y={36.5} width={71} height={23} rx={11.5} fill={HUE.gold.base} />
      <Rect x={14.5} y={36.5} width={71} height={11.5} rx={5.75} fill={HUE.gold.light} opacity={0.6} />
      {cells.map((x) => (
        <FacetStar key={x} cx={x + 9.35} cy={48.5} R={9} tone={HUE.gold} />
      ))}
      {kinds.map((row, r) => row.map((k, c) => (k ? <G key={`${r}${c}`}>{k(cells[c] + 9.35, cells[r] - 1.7 + 9.35)}</G> : null)))}
      <Spark x={90} y={34} r={6} color={HUE.gold.light} />
      <Spark x={9} y={64} r={4.5} color={HUE.gold.light} />
    </G>
  );
};

const ucle: ArtFn = (g) => (
  <G key={g}>
    <Tile x={14} y={10} w={28} h={32} rot={-12}>
      <Heart cx={28} cy={27} r={9} tone={HUE.red} />
    </Tile>
    <Tile x={50} y={8} w={28} h={32} rot={9}>
      <Ball id={`${g}tb`} cx={64} cy={24} r={9.5} />
    </Tile>
    <Path d="M50 46 L50 54" stroke={INK.white} strokeWidth={3.5} strokeLinecap="round" />
    <Path d="M44 50 L50 57 L56 50" stroke={INK.white} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    <Rect x={8} y={62} width={84} height={28} rx={10} fill={HUE.night.base} />
    <Rect x={11} y={65} width={78} height={22} rx={8} fill={HUE.night.shade} />
    {[13, 28, 43].map((x) => (
      <Tile key={x} x={x} y={66} w={14} h={17}>
        <FacetStar cx={x + 7} cy={74.5} R={5.6} tone={HUE.gold} />
      </Tile>
    ))}
    {[58, 73].map((x) => (
      <Rect key={x} x={x} y={67} width={14} height={18} rx={3.5} fill={HUE.night.base} />
    ))}
    <Spark x={52} y={62} r={5.5} color={HUE.gold.light} />
  </G>
);

const soyunma: ArtFn = (g) => {
  const locker = (x: number, num: string) => (
    <G key={x}>
      <Rect x={x} y={14} width={24} height={72} rx={4} fill={HUE.paper.base} />
      <Rect x={x + 16} y={14} width={8} height={72} rx={3} fill={HUE.paper.shade} />
      {[20, 24, 28].map((y) => (
        <Rect key={y} x={x + 5} y={y} width={12} height={2} rx={1} fill={HUE.paper.deep} />
      ))}
      <Rect x={x + 6} y={40} width={11} height={9} rx={2} fill={HUE.gold.base} />
      {T(num, x + 11.5, 47.5, 7.5, INK.ink)}
      <Rect x={x + 17} y={52} width={2.6} height={9} rx={1.3} fill={HUE.paper.deep} />
    </G>
  );
  return (
    <G key={g}>
      <Contact cy={88} rx={42} ry={3.5} />
      {locker(10, "7")}
      {locker(66, "11")}
      <Rect x={38} y={14} width={24} height={72} rx={4} fill={HUE.night.base} />
      <Rect x={41} y={17} width={18} height={66} rx={2} fill={HUE.night.shade} />
      <Rect x={41} y={24} width={18} height={2.4} rx={1.2} fill={HUE.silver.shade} />
      <Path d="M50 26 L50 30" stroke={HUE.silver.base} strokeWidth={1.6} />
      <Jersey cx={50} cy={47} s={0.62} tone={HUE.red} num="10" />
      <Path d="M38 14 L29 19 L29 81 L38 86 Z" fill={HUE.paper.shade} />
      <Path d="M38 14 L33 17 L33 83 L38 86 Z" fill={HUE.paper.base} />
    </G>
  );
};

const kantin: ArtFn = (g) => (
  <G key={g}>
    <Rect x={66} y={8} width={22} height={28} rx={3} fill={HUE.paper.shade} transform="rotate(10 77 22)" />
    <Rect x={65} y={7} width={22} height={27} rx={3} fill={INK.white} transform="rotate(10 76 20)" />
    <G transform="rotate(10 76 20)">
      {[14, 20, 26].map((y, i) => (
        <G key={y}>
          <Circle cx={70.5} cy={y} r={1.8} fill={i === 0 ? HUE.green.base : HUE.paper.shade} />
          <Rect x={74} y={y - 1.2} width={9} height={2.4} rx={1.2} fill={HUE.paper.deep} />
        </G>
      ))}
    </G>
    <Path d="M30 15 Q26 10 30 6" stroke={INK.white} strokeWidth={2.6} strokeLinecap="round" fill="none" opacity={0.85} />
    <Path d="M38 16 Q34 10 38 4" stroke={INK.white} strokeWidth={2.6} strokeLinecap="round" fill="none" opacity={0.85} />
    <Rect x={6} y={68} width={88} height={8} rx={4} fill={HUE.silver.base} />
    <Rect x={12} y={75} width={76} height={6} rx={3} fill={HUE.silver.shade} />
    <Ellipse cx={34} cy={67} rx={17} ry={3.6} fill={INK.white} />
    <Path d="M21 18 L47 18 Q46 34 39.5 44 Q37.5 48 39 51 Q44 56 43 64 L25 64 Q24 56 29 51 Q30.5 48 28.5 44 Q22 34 21 18 Z" fill={INK.white} opacity={0.55} />
    <Path d="M22.6 26 L45.4 26 Q44 36 38.6 44 Q36.6 48 38.2 51.6 Q42.6 56.4 41.8 63 L26.2 63 Q25.4 56.4 29.8 51.6 Q31.4 48 29.4 44 Q24 36 22.6 26 Z" fill={HUE.red.shade} />
    <Path d="M34 26 L45.4 26 Q44 36 38.6 44 Q36.6 48 38.2 51.6 Q42.6 56.4 41.8 63 L34 63 Z" fill={HUE.red.deep} />
    <Rect x={25} y={28} width={3} height={12} rx={1.5} fill={INK.white} opacity={0.55} transform="rotate(-8 26 34)" />
    <Path d={`M66 38 A16 16 0 1 1 65.99 38 Z M66 47 A7 7 0 1 0 66.01 47 Z`} fill={HUE.wood.base} fillRule="evenodd" />
    <Path d="M80.5 47 A14 14 0 0 1 58 66" stroke={HUE.wood.shade} strokeWidth={5} strokeLinecap="round" fill="none" />
    <Path d="M53 44 A14 14 0 0 1 62 39.5" stroke={HUE.wood.light} strokeWidth={3} strokeLinecap="round" fill="none" />
    {[[-150, 11.5], [-115, 12], [-75, 11.2], [-30, 12], [15, 11.6], [60, 12], [110, 11.5], [160, 12], [-95, 9.5], [-10, 9.8], [140, 9.6]].map(([a, rr], i) => {
      const r = (a * Math.PI) / 180;
      return <Ellipse key={i} cx={66 + Math.cos(r) * rr} cy={54 + Math.sin(r) * rr} rx={1.3} ry={0.8} fill={HUE.paper.light} transform={`rotate(${a + 90} ${66 + Math.cos(r) * rr} ${54 + Math.sin(r) * rr})`} />;
    })}
  </G>
);

const kariyer: ArtFn = (g) => {
  const step = (x: number, y: number, w: number, label?: React.ReactNode) => (
    <G key={x}>
      <Rect x={x} y={y} width={w} height={88 - y} rx={4} fill={HUE.paper.shade} />
      <Rect x={x} y={y} width={w - 5} height={88 - y} rx={4} fill={INK.white} />
      <Rect x={x} y={y} width={w} height={6} rx={3} fill={HUE.paper.light} />
      {label}
    </G>
  );
  return (
    <G key={g}>
      <Contact cy={90} rx={42} ry={3.5} />
      {step(8, 66, 26, T("1", 19, 82, 9, HUE.paper.deep))}
      {step(36, 50, 26, T("2", 47, 74, 9, HUE.paper.deep))}
      {step(64, 34, 28, T("3", 76, 66, 9, HUE.paper.deep))}
      <Path d="M22 52 Q34 30 47 42" stroke={INK.white} strokeWidth={2.6} strokeDasharray="0.1 5" strokeLinecap="round" fill="none" />
      <Path d="M52 38 Q63 16 74 24" stroke={INK.white} strokeWidth={2.6} strokeDasharray="0.1 5" strokeLinecap="round" fill="none" />
      <Ball id={`${g}b`} cx={20} cy={58} r={8} />
      <FacetStar cx={78} cy={20} R={14} tone={HUE.gold} />
      <Spark x={92} y={8} r={5} color={HUE.gold.light} />
      <Spark x={62} y={10} r={3.6} color={INK.white} />
    </G>
  );
};

const penalti: ArtFn = (g) => (
  <G key={g}>
    <Defs>
      <ClipPath id={`${g}net`}>
        <Rect x={15} y={24} width={70} height={50} />
      </ClipPath>
    </Defs>
    <Rect x={15} y={24} width={70} height={50} fill={INK.white} opacity={0.14} />
    <G clipPath={`url(#${g}net)`}>
      {Array.from({ length: 10 }, (_, i) => (
        <Line key={`v${i}`} x1={15 + i * 8} y1={24} x2={15 + i * 8} y2={74} stroke={INK.white} strokeWidth={1.1} opacity={0.5} />
      ))}
      {Array.from({ length: 7 }, (_, i) => (
        <Line key={`h${i}`} x1={15} y1={24 + i * 8} x2={85} y2={24 + i * 8} stroke={INK.white} strokeWidth={1.1} opacity={0.5} />
      ))}
    </G>
    <Rect x={6} y={74} width={88} height={3} rx={1.5} fill={INK.white} opacity={0.7} />
    <Rect x={10} y={18} width={6} height={58} rx={2} fill={INK.white} />
    <Rect x={84} y={18} width={6} height={58} rx={2} fill={HUE.paper.shade} />
    <Rect x={10} y={18} width={80} height={6} rx={2} fill={INK.white} />
    <G transform="translate(40 50) rotate(-78) scale(0.78)">
      <Path d="M-12 -12 L-17 -42" stroke={HUE.lime.shade} strokeWidth={7} strokeLinecap="round" />
      <Path d="M12 -12 L17 -42" stroke={HUE.lime.base} strokeWidth={7} strokeLinecap="round" />
      <Circle cx={-17.5} cy={-45} r={6} fill={HUE.orange.base} />
      <Circle cx={17.5} cy={-45} r={6} fill={HUE.orange.base} />
      <Rect x={-10} y={24} width={8} height={18} rx={4} fill={HUE.night.shade} />
      <Rect x={2} y={24} width={8} height={18} rx={4} fill={HUE.night.shade} />
      <Rect x={-12} y={14} width={24} height={14} rx={4} fill={HUE.night.base} />
      <Jersey cx={0} cy={2} s={0.82} tone={HUE.lime} num="1" collar={HUE.night.base} />
      <Circle cx={0} cy={-22} r={8} fill={HUE.wood.light} />
      <Path d="M-8 -23 A8 8 0 0 1 8 -23 Z" fill={HUE.wood.shade} />
    </G>
    <Ellipse cx={58} cy={89} rx={5} ry={1.8} fill={INK.white} />
    <Path d="M58 87 Q70 64 70 42" stroke={INK.white} strokeWidth={2.6} strokeDasharray="0.1 5.2" strokeLinecap="round" fill="none" />
    <Ball id={`${g}b`} cx={72} cy={34} r={9.5} />
    <Spark x={86} y={44} r={4.5} color={HUE.gold.light} />
  </G>
);

const kadro: ArtFn = (g) => {
  const crowd: [number, number][] = [
    [50, 58], [36, 64], [64, 64], [26, 76], [44, 74], [60, 76], [76, 78], [36, 90], [56, 90],
  ];
  return (
    <G key={g}>
      <Rect x={20} y={14} width={4} height={40} rx={2} fill={INK.white} />
      <Rect x={76} y={14} width={4} height={40} rx={2} fill={HUE.paper.shade} />
      <Rect x={18} y={10} width={64} height={26} rx={8} fill={HUE.blue.shade} />
      <Rect x={18} y={10} width={64} height={23} rx={8} fill={HUE.blue.base} />
      <Shine x={30} y={15} w={14} h={3.4} rot={0} o={0.5} />
      {T("+3", 50, 30, 19, INK.white)}
      {crowd.map(([x, y]) => (
        <Pawn key={`${x}-${y}`} x={x} y={y} s={1.0 + (y - 58) / 70} tone={HUE.red} />
      ))}
      <Spark x={88} y={44} r={4.5} color={INK.white} />
      <Spark x={12} y={46} r={3.5} color={INK.white} />
    </G>
  );
};

const savunma: ArtFn = (g) => (
  <G key={g}>
    <Path d="M50 8 Q70 14 86 14 L86 44 Q86 74 50 92 Q14 74 14 44 L14 14 Q30 14 50 8 Z" fill={INK.white} />
    <Path d="M50 8 Q70 14 86 14 L86 44 Q86 74 50 92 Z" fill={HUE.paper.shade} />
    <Path d="M50 16 Q66 20 78 20 L78 44 Q78 68 50 83 Q22 68 22 44 L22 20 Q34 20 50 16 Z" fill={HUE.paper.base} opacity={0.6} />
    <Person x={30} y={86} s={0.9} body={HUE.blue} head={HUE.wood.light} />
    <Person x={70} y={86} s={0.9} body={HUE.blue} head={HUE.wood.light} />
    <Person x={50} y={88} s={1.02} body={HUE.blue} head={HUE.wood.light} number={T("4", 50, 84, 9, INK.white)} />
    <Path d="M62 30 L74 22" stroke={INK.white} strokeWidth={2.4} strokeLinecap="round" opacity={0.8} />
    <Path d="M86 26 L96 20 M84 18 L92 10" stroke={INK.white} strokeWidth={2.6} strokeLinecap="round" />
    <Ball id={`${g}b`} cx={80} cy={22} r={8} />
    <Spark x={58} y={34} r={6} color={HUE.gold.base} />
  </G>
);

const slalom: ArtFn = (g) => (
  <G key={g}>
    <Path d="M80 94 C 12 82, 86 60, 36 48 C 12 42, 34 26, 54 22" stroke={INK.white} strokeWidth={3.2} strokeDasharray="0.1 5.6" strokeLinecap="round" fill="none" />
    <Cone cx={26} by={84} h={30} tone={HUE.red} />
    <Cone cx={72} by={60} h={24} tone={HUE.red} />
    <Cone cx={26} by={38} h={18} tone={HUE.red} />
    <Ball id={`${g}b`} cx={60} cy={20} r={10} />
    <Path d="M44 14 L36 12 M45 22 L35 23" stroke={INK.white} strokeWidth={2.4} strokeLinecap="round" opacity={0.85} />
  </G>
);

const sektir: ArtFn = (g) => {
  const wall = (x: number, w: number) => (
    <G key={x}>
      <Rect x={x} y={44} width={w} height={14} rx={3} fill={HUE.red.shade} />
      <Rect x={x} y={44} width={w} height={10} rx={3} fill={HUE.red.base} />
      {Array.from({ length: Math.floor(w / 10) }, (_, i) => (
        <Rect key={i} x={x + 4 + i * 10} y={47} width={6} height={3} rx={1.5} fill={HUE.red.light} opacity={0.7} />
      ))}
    </G>
  );
  return (
    <G key={g}>
      {wall(4, 32)}
      {wall(64, 32)}
      <Circle cx={50} cy={84} r={11} fill="none" stroke={INK.white} strokeWidth={2.4} opacity={0.45} />
      <Circle cx={50} cy={84} r={6} fill="none" stroke={INK.white} strokeWidth={2.4} opacity={0.75} />
      <Circle cx={50} cy={84} r={2.6} fill={INK.white} />
      <Path d="M50 72 L50 38" stroke={INK.white} strokeWidth={3} strokeDasharray="0.1 5.4" strokeLinecap="round" />
      <Ball id={`${g}b`} cx={50} cy={22} r={12} />
      <Path d="M34 20 Q30 24 34 28 M66 20 Q70 24 66 28" stroke={INK.white} strokeWidth={2.4} strokeLinecap="round" fill="none" opacity={0.85} />
      <Rect x={70} y={6} width={24} height={14} rx={7} fill={HUE.night.base} />
      {T("x12", 82, 16.5, 9, HUE.gold.base)}
    </G>
  );
};

const eliteleague: ArtFn = (g) => (
  <G key={g}>
    <Defs>
      <ClipPath id={`${g}cup`}>
        <Path d="M24 12 L76 12 Q76 46 56 54 L44 54 Q24 46 24 12 Z" />
      </ClipPath>
    </Defs>
    <Contact cy={91} rx={30} />
    <Path d="M26 18 Q8 18 10 30 Q12 42 30 44" stroke={HUE.gold.base} strokeWidth={6} fill="none" strokeLinecap="round" />
    <Path d="M74 18 Q92 18 90 30 Q88 42 70 44" stroke={HUE.gold.shade} strokeWidth={6} fill="none" strokeLinecap="round" />
    <Path d="M24 12 L76 12 Q76 46 56 54 L44 54 Q24 46 24 12 Z" fill={HUE.gold.base} />
    <G clipPath={`url(#${g}cup)`}>
      <Rect x={54} y={8} width={30} height={50} fill={HUE.gold.shade} />
      <Rect x={30} y={8} width={6} height={50} fill={HUE.gold.light} />
    </G>
    <Rect x={20} y={9} width={60} height={7} rx={3.5} fill={HUE.gold.light} />
    <Rect x={44} y={54} width={12} height={12} fill={HUE.gold.shade} />
    <Path d="M36 66 L64 66 L68 74 L32 74 Z" fill={HUE.gold.base} />
    <Path d="M52 66 L64 66 L68 74 L52 74 Z" fill={HUE.gold.shade} />
    <Rect x={26} y={74} width={48} height={14} rx={3} fill={HUE.night.base} />
    <Rect x={56} y={74} width={18} height={14} rx={3} fill={HUE.night.shade} />
    <Rect x={40} y={78} width={20} height={6} rx={1.5} fill={HUE.gold.base} />
    <Circle cx={50} cy={32} r={10} fill={HUE.gold.shade} />
    <Polygon points={starPoints(50, 32.5, 8).map((q) => q.join(",")).join(" ")} fill={INK.white} />
    <Spark x={88} y={8} r={6} color={INK.white} />
    <Spark x={12} y={60} r={4} color={INK.white} />
  </G>
);

const gunun: ArtFn = (g) => (
  <G key={g}>
    <Contact cy={92} rx={34} />
    <Rect x={14} y={20} width={68} height={68} rx={12} fill={HUE.paper.shade} />
    <Rect x={14} y={18} width={68} height={66} rx={12} fill={INK.white} />
    <Path d="M14 30 Q14 18 26 18 L70 18 Q82 18 82 30 L82 38 L14 38 Z" fill={HUE.red.base} />
    <Path d="M58 18 L70 18 Q82 18 82 30 L82 38 L58 38 Z" fill={HUE.red.shade} />
    {[32, 64].map((x) => (
      <G key={x}>
        <Rect x={x - 3.5} y={10} width={7} height={18} rx={3.5} fill={HUE.silver.shade} />
        <Rect x={x - 3.5} y={10} width={4} height={18} rx={2} fill={HUE.silver.base} />
      </G>
    ))}
    {T("10", 48, 74, 32, INK.ink)}
    <Circle cx={78} cy={78} r={14} fill={HUE.gold.shade} />
    <Circle cx={77} cy={77} r={12.5} fill={HUE.gold.base} />
    {T("?", 77, 83.5, 18, INK.ink)}
  </G>
);

const kimbu: ArtFn = (g) => (
  <G key={g}>
    <Circle cx={46} cy={50} r={36} fill={INK.white} opacity={0.2} />
    <Circle cx={46} cy={50} r={26} fill={INK.white} opacity={0.18} />
    <Path d="M18 92 L18 80 Q18 64 34 63 L58 63 Q74 64 74 80 L74 92 Z" fill={HUE.night.base} />
    <Path d="M50 63 L58 63 Q74 64 74 80 L74 92 L54 92 Z" fill={HUE.night.shade} />
    <Path d="M38 63 L46 72 L54 63 Z" fill={HUE.night.light} />
    <Circle cx={46} cy={44} r={16} fill={HUE.night.base} />
    <Path d="M46 28 A16 16 0 0 1 46 60 Z" fill={HUE.night.shade} />
    {T("?", 46, 52, 24, INK.white)}
    <Circle cx={74} cy={70} r={12} fill={INK.white} opacity={0.3} />
    <Circle cx={74} cy={70} r={12} fill="none" stroke={INK.white} strokeWidth={4.5} />
    <Rect x={80} y={78} width={14} height={7} rx={3.5} fill={HUE.gold.base} transform="rotate(45 87 81.5)" />
    <Shine x={69} y={65} w={6} h={2.6} o={0.9} />
    <Spark x={84} y={18} r={5.5} color={HUE.gold.light} />
  </G>
);

const seri: ArtFn = (g) => (
  <G key={g}>
    <G transform="rotate(-10 28 52)">
      <Jersey cx={28} cy={52} s={0.95} tone={HUE.blue} num="9" />
    </G>
    <G transform="rotate(10 72 52)">
      <Jersey cx={72} cy={52} s={0.95} tone={HUE.gold} num="7" collar={HUE.night.base} />
    </G>
    <Path d="M56 10 L40 46 L50 46 L42 90 L62 42 L52 42 L60 10 Z" fill={INK.white} />
    <Circle cx={50} cy={50} r={13} fill={HUE.night.base} />
    {T("VS", 50, 55, 12.5, INK.white)}
    <Ball id={`${g}a`} cx={18} cy={18} r={6.5} />
    <Ball id={`${g}b`} cx={84} cy={84} r={6.5} />
  </G>
);

const tahmin: ArtFn = (g) => (
  <G key={g}>
    <Rect x={14} y={12} width={72} height={34} rx={9} fill={HUE.night.shade} />
    <Rect x={14} y={10} width={72} height={34} rx={9} fill={HUE.night.base} />
    <Circle cx={24} cy={27} r={5} fill={HUE.red.base} />
    <Circle cx={76} cy={27} r={5} fill={HUE.blue.base} />
    {T("2", 40, 35, 20, HUE.gold.base)}
    {T(":", 50, 33, 16, HUE.gold.light)}
    {T("1", 60, 35, 20, HUE.gold.base)}
    {[
      [10, "1", false],
      [38, "X", true],
      [66, "2", false],
    ].map(([x, l, on]) => (
      <G key={String(l)}>
        <Rect x={Number(x)} y={56} width={24} height={28} rx={8} fill={on ? HUE.gold.shade : HUE.paper.shade} />
        <Rect x={Number(x)} y={54} width={24} height={26} rx={8} fill={on ? HUE.gold.base : INK.white} />
        {T(String(l), Number(x) + 12, 73, 16, INK.ink)}
      </G>
    ))}
    <Circle cx={60} cy={56} r={7} fill={HUE.green.base} />
    <Path d="M56.6 56 L59.2 58.6 L63.6 53.6" stroke={INK.white} strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </G>
);

const fantezi: ArtFn = (g) => {
  const card = (x: number, y: number, captain = false) => (
    <G key={`${x}${y}`}>
      <Rect x={x - 7.5} y={y - 9} width={15} height={19} rx={3} fill={HUE.night.base} opacity={0.25} />
      <Rect x={x - 7.5} y={y - 10} width={15} height={19} rx={3} fill={captain ? HUE.gold.base : INK.white} />
      <Rect x={x - 7.5} y={y - 10} width={15} height={8} rx={3} fill={captain ? HUE.gold.shade : HUE.magenta.base} />
      <Circle cx={x} cy={y - 3} r={3.6} fill={HUE.wood.light} />
      <Rect x={x - 4.5} y={y + 3} width={9} height={2} rx={1} fill={captain ? HUE.gold.deep : HUE.paper.shade} />
    </G>
  );
  return (
    <G key={g}>
      <Defs>
        <ClipPath id={`${g}p`}>
          <Rect x={10} y={10} width={80} height={80} rx={12} />
        </ClipPath>
      </Defs>
      <G clipPath={`url(#${g}p)`}>
        <Rect x={10} y={10} width={80} height={80} fill={HUE.grass.base} />
        {[10, 30, 50, 70].map((y) => (
          <Rect key={y} x={10} y={y} width={80} height={10} fill={HUE.grass.light} opacity={0.45} />
        ))}
        <Rect x={10} y={48.8} width={80} height={2.4} fill={INK.white} opacity={0.8} />
        <Circle cx={50} cy={50} r={11} fill="none" stroke={INK.white} strokeWidth={2.4} opacity={0.8} />
        <Rect x={34} y={80} width={32} height={12} fill="none" stroke={INK.white} strokeWidth={2.4} opacity={0.8} />
      </G>
      {card(50, 80)}
      {card(30, 60)}
      {card(70, 60)}
      {card(36, 32)}
      {card(64, 30, true)}
      {T("C", 64, 28.5, 7, INK.white)}
    </G>
  );
};

const tahminLigi: ArtFn = (g) => {
  const tri = (x: number, y: number, up: boolean) => <Path d={up ? `M${x - 7} ${y + 5} L${x} ${y - 4} L${x + 7} ${y + 5} Z` : `M${x - 7} ${y - 5} L${x} ${y + 4} L${x + 7} ${y - 5} Z`} fill={INK.white} />;
  return (
    <G key={g}>
      {tri(31, 14, true)}
      {tri(69, 14, true)}
      <Rect x={10} y={26} width={80} height={50} rx={12} fill={HUE.paper.shade} />
      <Rect x={10} y={24} width={80} height={49} rx={12} fill={INK.white} />
      <Rect x={18} y={31} width={26} height={35} rx={7} fill={HUE.night.base} />
      <Rect x={56} y={31} width={26} height={35} rx={7} fill={HUE.night.base} />
      <Rect x={18} y={47.8} width={26} height={1.4} fill={HUE.night.shade} />
      <Rect x={56} y={47.8} width={26} height={1.4} fill={HUE.night.shade} />
      {T("2", 31, 58, 26, INK.white)}
      {T("1", 69, 58, 26, INK.white)}
      <Circle cx={50} cy={43} r={2.6} fill={INK.ink} />
      <Circle cx={50} cy={54} r={2.6} fill={INK.ink} />
      {tri(31, 86, false)}
      {tri(69, 86, false)}
      <Spark x={92} y={22} r={5} color={HUE.gold.light} />
    </G>
  );
};

const finalTahmin: ArtFn = (g) => (
  <G key={g}>
    <Contact cy={93} rx={30} ry={3.5} />
    <G transform="rotate(-6 50 50)">
      <Rect x={20} y={10} width={60} height={80} rx={6} fill={HUE.paper.shade} />
      <Rect x={18} y={8} width={60} height={80} rx={6} fill={INK.white} />
      <Path d="M18 14 Q18 8 24 8 L72 8 Q78 8 78 14 L78 26 L18 26 Z" fill={HUE.red.base} />
      {T("FİNAL", 48, 22, 12, INK.white)}
      <Line x1={22} y1={31} x2={74} y2={31} stroke={HUE.paper.shade} strokeWidth={1.6} strokeDasharray="3 3" />
      {[40, 54, 68].map((y, i) => (
        <G key={y}>
          <Rect x={24} y={y - 4.5} width={9} height={9} rx={2.4} fill={i < 2 ? HUE.green.base : HUE.paper.base} />
          {i < 2 ? <Path d={`M26 ${y} L28 ${y + 2} L31.4 ${y - 2}`} stroke={INK.white} strokeWidth={1.8} fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
          <Rect x={37} y={y - 3} width={i === 1 ? 26 : 32} height={2.6} rx={1.3} fill={HUE.paper.deep} />
          <Rect x={37} y={y + 1.2} width={18} height={2} rx={1} fill={HUE.paper.shade} />
        </G>
      ))}
    </G>
    <G transform="rotate(-14 70 74)">
      <Circle cx={70} cy={74} r={14} fill={HUE.gold.base} />
      <Circle cx={70} cy={74} r={11} fill="none" stroke={HUE.gold.shade} strokeWidth={1.6} />
      <Polygon points={starPoints(70, 74.5, 7).map((q) => q.join(",")).join(" ")} fill={HUE.gold.deep} />
    </G>
  </G>
);

const kulupArenasi: ArtFn = (g) => {
  const bar = (x: number, top: number, w: number, rank: string) => (
    <G key={rank}>
      <Rect x={x} y={top} width={w} height={90 - top} rx={4} fill={HUE.paper.shade} />
      <Rect x={x} y={top} width={w - 5} height={90 - top} rx={4} fill={INK.white} />
      {T(rank, x + w / 2 - 2.5, Math.min(86, top + 20), 13, INK.ink)}
    </G>
  );
  return (
    <G key={g}>
      {bar(8, 58, 26, "2")}
      {bar(37, 44, 26, "1")}
      {bar(66, 66, 26, "3")}
      <Crest cx={20.5} top={34} w={18} tone={HUE.blue} />
      <Crest cx={49.5} top={18} w={20} tone={HUE.red} />
      <Crest cx={78.5} top={42} w={18} tone={HUE.green} />
      <Path d="M40 13 L44 6 L49.5 11 L55 6 L59 13 Z" fill={HUE.gold.base} />
      <Spark x={86} y={18} r={5} color={INK.white} />
      <Spark x={12} y={22} r={3.8} color={INK.white} />
    </G>
  );
};

export const EMBLEM_ART: Record<string, ArtFn> = {
  uclu,
  ucle,
  soyunma,
  kantin,
  kariyer,
  penalti,
  kadro,
  savunma,
  slalom,
  sektir,
  eliteleague,
  gunun,
  kimbu,
  seri,
  tahmin,
  fantezi,
  tahminLigi,
  finalTahmin,
  kulupArenasi,
};

/* ═══════════════════════ BİLEŞENLER ═══════════════════════ */

/** Oyunun çizimi, saydam zeminde. */
export const EmblemArt = React.memo(function EmblemArt({ game, size }: { game: string; size: number }) {
  const g = useGid("emb");
  const art = EMBLEM_ART[game] ?? EMBLEM_ART.penalti;
  return <Canvas size={size}>{art(g)}</Canvas>;
});

type PatternKind = "rays" | "stripes" | "dots" | "rings";
const PATTERN: Record<string, PatternKind> = {
  uclu: "rays",
  ucle: "dots",
  soyunma: "stripes",
  kantin: "rings",
  kariyer: "rays",
  penalti: "stripes",
  kadro: "rings",
  savunma: "rays",
  slalom: "stripes",
  sektir: "dots",
  eliteleague: "rays",
  gunun: "dots",
  kimbu: "rings",
  seri: "stripes",
  tahmin: "dots",
  fantezi: "stripes",
  tahminLigi: "rings",
  finalTahmin: "rays",
  kulupArenasi: "dots",
};

/** Karo deseni (beyaz, çok açık; 100×100). */
export function Pattern({ kind, o = 1 }: { kind: PatternKind; o?: number }) {
  if (kind === "rays") {
    return (
      <G opacity={o}>
        {Array.from({ length: 12 }, (_, i) => {
          const a1 = ((i * 30 - 6) * Math.PI) / 180;
          const a2 = ((i * 30 + 6) * Math.PI) / 180;
          return <Polygon key={i} points={`50,50 ${50 + Math.cos(a1) * 90},${50 + Math.sin(a1) * 90} ${50 + Math.cos(a2) * 90},${50 + Math.sin(a2) * 90}`} fill={INK.pattern} />;
        })}
      </G>
    );
  }
  if (kind === "stripes") {
    return (
      <G opacity={o} transform="rotate(-30 50 50)">
        {[-40, -10, 20, 50, 80, 110].map((x) => (
          <Rect key={x} x={x} y={-40} width={13} height={180} fill={INK.pattern} />
        ))}
      </G>
    );
  }
  if (kind === "rings") {
    return (
      <G opacity={o}>
        {[16, 32, 48, 64].map((r) => (
          <Circle key={r} cx={50} cy={50} r={r} fill="none" stroke={INK.pattern} strokeWidth={7} />
        ))}
      </G>
    );
  }
  const dots: React.ReactNode[] = [];
  for (let y = 5; y < 100; y += 10) {
    for (let x = 5; x < 100; x += 10) {
      const d = Math.hypot(x - 92, y - 8);
      const r = 3.4 * (1 - d / 110);
      if (r > 0.5) dots.push(<Circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill={INK.patternStrong} />);
    }
  }
  return <G opacity={o}>{dots}</G>;
}

/**
 * Oyunun KAROSU: oyunun renginde yuvarlak kare, beyaz desen, ortada çizim.
 * `hue` verilirse oyunun rengi yerine o renk kullanılır.
 */
export const EmblemTile = React.memo(function EmblemTile({ game, size, rounded = 22, hue, inset = 0.1 }: { game: string; size: number; rounded?: number; hue?: HueName; inset?: number }) {
  const g = useGid("tile");
  const tone = HUE[hue ?? GAME_HUE[game] ?? "blue"];
  const art = EMBLEM_ART[game] ?? EMBLEM_ART.penalti;
  const r = (rounded / size) * 100;
  const k = 1 - inset * 2;
  return (
    <View pointerEvents="none" style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <ClipPath id={`${g}c`}>
            <Rect x={0} y={0} width={100} height={100} rx={r} />
          </ClipPath>
        </Defs>
        <G clipPath={`url(#${g}c)`}>
          <Rect x={0} y={0} width={100} height={100} fill={tone.base} />
          <Pattern kind={PATTERN[game] ?? "rays"} />
          <Rect x={0} y={84} width={100} height={16} fill={tone.shade} opacity={0.5} />
        </G>
        <G transform={`translate(${inset * 100} ${inset * 100}) scale(${k})`}>{art(g)}</G>
      </Svg>
    </View>
  );
});
