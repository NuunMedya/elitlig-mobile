/**
 * DÜZ ÇİZİM ARAÇLARI — 2026-12 v7 "AFİŞ".
 *
 * Oyun dünyasının bütün çizimleri (Objects, Emblems) bu küçük parçalarla
 * kurulur. Kurallar (lib/game/posterPalette.ts):
 *   · her yüzey DÜZ renktir; hacim keskin kenarlı açık/koyu yüzlerle verilir,
 *   · ışık sol üstten gelir: açık yüz solda/üstte, koyu yüz sağda/altta,
 *   · koyu dış kontur yok, gradyan yok, bulanık ışıma yok,
 *   · bütün çizimler 100×100 tuvaldedir; `size` yalnız ölçekler.
 */

import React from "react";
import { View } from "react-native";
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Path, Polygon, Rect } from "react-native-svg";

import { HUE, INK, type Tone } from "@/lib/game/posterPalette";

/** n köşeli düzgün çokgen noktaları (rot: ilk köşenin açısı, derece). */
export function poly(cx: number, cy: number, r: number, rot: number, n = 5) {
  const out: string[] = [];
  for (let i = 0; i < n; i += 1) {
    const a = ((rot + (360 / n) * i) * Math.PI) / 180;
    out.push(`${(cx + Math.cos(a) * r).toFixed(2)},${(cy + Math.sin(a) * r).toFixed(2)}`);
  }
  return out.join(" ");
}

/** Yıldız köşeleri (10 nokta). */
export function starPoints(cx: number, cy: number, R: number, inner = 0.5, rot = -90) {
  return Array.from({ length: 10 }, (_, i) => {
    const a = ((rot + 36 * i) * Math.PI) / 180;
    const rr = i % 2 ? R * inner : R;
    return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr] as const;
  });
}

/** Çizim tuvali. Web'de katman sırası için kendi kutusunda. */
export function Canvas({ size, children, viewBox = "0 0 100 100" }: { size: number; children: React.ReactNode; viewBox?: string }) {
  return (
    <View pointerEvents="none" style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox={viewBox}>
        {children}
      </Svg>
    </View>
  );
}

/** Zemine temas gölgesi: düz, saydam elips (bulanık değil). */
export function Contact({ cx = 50, cy = 91, rx = 30, ry = 4.5 }: { cx?: number; cy?: number; rx?: number; ry?: number }) {
  return <Ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={INK.contact} />;
}

/** Keskin kenarlı beyaz cila şeridi (yuvarlak uçlu, eğik). */
export function Shine({ x, y, w, h, rot = -35, o = 0.6 }: { x: number; y: number; w: number; h: number; rot?: number; o?: number }) {
  return <Rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx={Math.min(w, h) / 2} fill={INK.white} opacity={o} transform={`rotate(${rot} ${x} ${y})`} />;
}

/** Dört kollu ışıltı (düz). */
export function Spark({ x, y, r, color = INK.white, o = 1 }: { x: number; y: number; r: number; color?: string; o?: number }) {
  const k = r * 0.2;
  return <Path d={`M${x} ${y - r} Q${x + k} ${y - k} ${x + r} ${y} Q${x + k} ${y + k} ${x} ${y + r} Q${x - k} ${y + k} ${x - r} ${y} Q${x - k} ${y - k} ${x} ${y - r} Z`} fill={color} opacity={o} />;
}

/**
 * Yontulmuş yıldız: her kol iki yüz; ışığa bakan yüz açık, öteki koyu.
 * Köşeler kendi renginde yuvarlatılır.
 */
export function FacetStar({ cx, cy, R, tone = HUE.gold, inner = 0.5 }: { cx: number; cy: number; R: number; tone?: Tone; inner?: number }) {
  const pts = starPoints(cx, cy, R, inner);
  const outline = pts.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(" ");
  const L = [-0.55, -0.83];
  return (
    <G>
      <Polygon points={outline} fill={tone.shade} stroke={tone.shade} strokeWidth={R * 0.18} strokeLinejoin="round" />
      {pts.map((p, i) => {
        const q = pts[(i + 1) % 10];
        const nx = q[1] - p[1];
        const ny = -(q[0] - p[0]);
        const len = Math.hypot(nx, ny) || 1;
        const b = (nx * L[0] + ny * L[1]) / len;
        const fill = b > 0.2 ? tone.light : b > -0.4 ? tone.base : tone.shade;
        return <Path key={i} d={`M${cx} ${cy} L${p[0].toFixed(2)} ${p[1].toFixed(2)} L${q[0].toFixed(2)} ${q[1].toFixed(2)} Z`} fill={fill} />;
      })}
    </G>
  );
}

/**
 * Futbol topu: beyaz küre, sağ altta keskin gölge hilali, lacivert yamalar.
 * `id` aynı tuvalde birden çok top için tekil olmalı.
 */
export function Ball({ id, cx, cy, r, patch = HUE.night.base }: { id: string; cx: number; cy: number; r: number; patch?: string }) {
  const outer = [0, 1, 2, 3, 4].map((k) => {
    const a = ((-90 + 72 * k) * Math.PI) / 180;
    return poly(cx + Math.cos(a) * r * 0.95, cy + Math.sin(a) * r * 0.95, r * 0.3, -90 + 72 * k + 180);
  });
  return (
    <G>
      <Defs>
        <ClipPath id={`${id}c`}>
          <Circle cx={cx} cy={cy} r={r} />
        </ClipPath>
      </Defs>
      <Circle cx={cx} cy={cy} r={r} fill={HUE.paper.shade} />
      <G clipPath={`url(#${id}c)`}>
        <Circle cx={cx - r * 0.12} cy={cy - r * 0.12} r={r * 0.94} fill={INK.white} />
        <Polygon points={poly(cx, cy, r * 0.34, -90)} fill={patch} />
        {outer.map((p, i) => (
          <Polygon key={i} points={p} fill={patch} />
        ))}
      </G>
      <Shine x={cx - r * 0.42} y={cy - r * 0.5} w={r * 0.42} h={r * 0.16} o={0.9} />
    </G>
  );
}

/** Kişi silüeti (baş + omuz) — yüzsüz, düz. Taban ortası (x, y). */
export function Person({ x, y, s, body, head, number }: { x: number; y: number; s: number; body: Tone; head: string; number?: React.ReactNode }) {
  const w = 26 * s;
  const h = 18 * s;
  return (
    <G>
      <Path d={`M${x - w / 2} ${y} L${x - w / 2} ${y - h * 0.45} Q${x - w / 2} ${y - h} ${x - w * 0.18} ${y - h} L${x + w * 0.18} ${y - h} Q${x + w / 2} ${y - h} ${x + w / 2} ${y - h * 0.45} L${x + w / 2} ${y} Z`} fill={body.base} />
      <Path d={`M${x + w * 0.12} ${y - h} L${x + w * 0.18} ${y - h} Q${x + w / 2} ${y - h} ${x + w / 2} ${y - h * 0.45} L${x + w / 2} ${y} L${x + w * 0.22} ${y} Z`} fill={body.shade} />
      <Circle cx={x} cy={y - h - 8 * s} r={8 * s} fill={head} />
      {number}
    </G>
  );
}
