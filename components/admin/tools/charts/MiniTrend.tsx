/**
 * MİNİK EĞİLİM + DOLULUK ÇUBUĞU — hesap kartları ve kategori satırları için.
 *
 *   MiniTrend  eksensiz, soldan sağa çizilen yumuşak çizgi + hafif dolgu; son noktada nokta.
 *   GrowBar    soldan dolan yatay çubuk (oran 0–1); `delay` ile sıralı girer.
 */

import React, { useId } from "react";
import { View } from "react-native";
import Svg, { Circle, ClipPath, Defs, LinearGradient as SvgGradient, Path, Rect, Stop } from "react-native-svg";

import { colors, radius } from "@/theme";

import { useDraw } from "./motion";

export function MiniTrend({ values, color, width, height = 36, replayKey = "" }: { values: number[]; color: string; width: number; height?: number; replayKey?: string | number }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const p = useDraw(replayKey, 150, 900);
  const pad = 4;
  if (width <= 0) return null;
  if (values.length < 2) {
    return (
      <View style={{ width, height, justifyContent: "center" }}>
        <View style={{ height: 2, borderRadius: radius.pill, backgroundColor: colors.border }} />
      </View>
    );
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [pad + ((width - pad * 2) * i) / (values.length - 1), pad + (height - pad * 2) * (1 - (v - min) / span)] as const);
  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i - 1] ?? pts[i];
    const b = pts[i];
    const c = pts[i + 1];
    const e = pts[i + 2] ?? c;
    const lo = Math.min(b[1], c[1]);
    const hi = Math.max(b[1], c[1]);
    const y1 = Math.min(hi, Math.max(lo, b[1] + (c[1] - a[1]) / 6));
    const y2 = Math.min(hi, Math.max(lo, c[1] - (e[1] - b[1]) / 6));
    d += ` C ${b[0] + (c[0] - a[0]) / 6} ${y1}, ${c[0] - (e[0] - b[0]) / 6} ${y2}, ${c[0]} ${c[1]}`;
  }
  const last = pts[pts.length - 1];
  const area = `${d} L ${last[0]} ${height} L ${pts[0][0]} ${height} Z`;
  return (
    <Svg width={width} height={height}>
      <Defs>
        <SvgGradient id={`${uid}g`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity={0.3} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </SvgGradient>
        <ClipPath id={`${uid}c`}>
          <Rect x={0} y={0} width={width * p} height={height} />
        </ClipPath>
      </Defs>
      <Path d={area} fill={`url(#${uid}g)`} clipPath={`url(#${uid}c)`} />
      <Path d={d} stroke={color} strokeWidth={2.2} strokeLinecap="round" fill="none" clipPath={`url(#${uid}c)`} />
      {p > 0.97 ? <Circle cx={last[0]} cy={last[1]} r={3.2} fill={color} /> : null}
    </Svg>
  );
}

export function GrowBar({ ratio, color, height = 8, delay = 150, replayKey = "", track = colors.surface3 }: { ratio: number; color: string; height?: number; delay?: number; replayKey?: string | number; track?: string }) {
  const p = useDraw(replayKey, delay, 800);
  const w = Math.max(0, Math.min(1, ratio)) * p * 100;
  return (
    <View style={{ height, borderRadius: radius.pill, backgroundColor: track, overflow: "hidden" }}>
      <View style={{ width: `${w}%`, height, borderRadius: radius.pill, backgroundColor: color }} />
    </View>
  );
}
