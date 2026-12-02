/**
 * YILIN ÖZETİ — GRAFİKLER.
 *
 * Hepsi SVG ve tuval biriminde (u) çizilir; paylaşılan PNG'de birebir aynı
 * görünür. Çizim animasyonu JS ilerlemesiyle (useProgress) yapılır: SVG
 * özelliklerinin yerel canlandırması web'de ve eski cihazlarda tutarsız,
 * bir karede tek grafik olduğu için JS maliyeti önemsiz.
 */

import React, { useContext, useEffect, useState } from "react";
import { Text, View } from "react-native";
import Svg, { Circle, Defs, G, Line, LinearGradient as SvgLinear, Path, Stop, Text as SvgText } from "react-native-svg";

import { useReduceMotion, withAlpha } from "@/components/ui";
import { font, type Unit } from "@/lib/share/canvas";
import { dark as P } from "@/theme";
import { progressAt, usePhase } from "./motion";

/** 0 → 1, `delay` sonra `duration` içinde (ease-out). Yakalama modunda 1. */
export function useProgress(delay = 300, duration = 1100): number {
  const ms = usePhase();
  const still = ms != null;
  const [p, setP] = useState(still ? 1 : 0);
  useEffect(() => {
    if (still) {
      setP(1);
      return;
    }
    let raf = 0;
    const began = Date.now() + delay;
    const step = () => {
      const x = Math.min(1, Math.max(0, (Date.now() - began) / duration));
      setP(1 - (1 - x) ** 3);
      if (x < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [still, delay, duration]);
  if (ms != null) return 1 - (1 - progressAt(ms, delay, duration)) ** 3;
  return p;
}

/* ───────────── Aylık alan grafiği ───────────── */

const INITIALS = ["O", "Ş", "M", "N", "M", "H", "T", "A", "E", "E", "K", "A"];

/** Yumuşak eğri (Catmull-Rom → Bezier). */
function smooth(points: [number, number][]): string {
  if (!points.length) return "";
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C ${c1[0]} ${c1[1]}, ${c2[0]} ${c2[1]}, ${p2[0]} ${p2[1]}`;
  }
  return d;
}

export function MonthArea({ u, values, highlight, color, deep, width = 316, height = 120 }: { u: Unit; values: number[]; highlight: number | null; color: string; deep: string; width?: number; height?: number }) {
  const p = useProgress(350, 1300);
  const W = u(width);
  const H = u(height);
  const pad = u(10);
  const max = Math.max(1, ...values);
  const step = (W - pad * 2) / (values.length - 1);
  const pts: [number, number][] = values.map((v, i) => [pad + i * step, H - u(18) - (v / max) * (H - u(34)) * p]);
  const line = smooth(pts);
  const area = `${line} L ${pts[pts.length - 1][0]} ${H - u(18)} L ${pts[0][0]} ${H - u(18)} Z`;
  return (
    <Svg width={W} height={H}>
      <Defs>
        <SvgLinear id="ma" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity={0.55} />
          <Stop offset="1" stopColor={deep} stopOpacity={0} />
        </SvgLinear>
      </Defs>
      {[0.33, 0.66].map((f) => (
        <Line key={f} x1={pad} x2={W - pad} y1={u(16) + (H - u(34)) * f} y2={u(16) + (H - u(34)) * f} stroke={P.onDark} strokeOpacity={0.08} strokeDasharray={`${u(2)} ${u(4)}`} />
      ))}
      <Path d={area} fill="url(#ma)" />
      <Path d={line} stroke={color} strokeWidth={u(2.6)} fill="none" strokeLinecap="round" />
      {pts.map(([x, y], i) =>
        highlight === i ? (
          <G key={i}>
            <Line x1={x} x2={x} y1={y} y2={H - u(18)} stroke={color} strokeOpacity={0.6} strokeDasharray={`${u(2)} ${u(3)}`} />
            <Circle cx={x} cy={y} r={u(9)} fill={color} fillOpacity={0.25} />
            <Circle cx={x} cy={y} r={u(4.5)} fill={P.onDark} stroke={color} strokeWidth={u(2)} />
          </G>
        ) : values[i] ? (
          <Circle key={i} cx={x} cy={y} r={u(2.2)} fill={P.onDark} fillOpacity={0.7} />
        ) : null,
      )}
      {INITIALS.map((m, i) => (
        <SvgLabel key={i} u={u} x={pad + i * step} y={H - u(4)} text={m} active={highlight === i} color={color} />
      ))}
    </Svg>
  );
}

function SvgLabel({ u, x, y, text, active, color }: { u: Unit; x: number; y: number; text: string; active: boolean; color: string }) {
  return (
    <SvgText x={x} y={y} fontSize={u(7)} fontFamily={font(u, "micro").fontFamily} fill={active ? color : P.onDark} fillOpacity={active ? 1 : 0.55} textAnchor="middle">
      {text}
    </SvgText>
  );
}

/* ───────────── Halka (çok dilimli) ───────────── */

export interface Slice {
  value: number;
  color: string;
}

/** Dilimli halka: dilimler sırayla çizilir; ortaya çocuk konur. */
export function Donut({ u, slices, size = 200, thickness = 18, gap = 5, children }: { u: Unit; slices: Slice[]; size?: number; thickness?: number; gap?: number; children?: React.ReactNode }) {
  const p = useProgress(300, 1300);
  const S = u(size);
  const r = (S - u(thickness)) / 2;
  const c = 2 * Math.PI * r;
  const total = Math.max(1, slices.reduce((a, s) => a + s.value, 0));
  let offset = 0;
  return (
    <View style={{ width: S, height: S, alignItems: "center", justifyContent: "center" }}>
      <Svg width={S} height={S} style={{ position: "absolute" }}>
        <Circle cx={S / 2} cy={S / 2} r={r} stroke={P.onDark} strokeOpacity={0.08} strokeWidth={u(thickness)} fill="none" />
        {slices.map((slice, i) => {
          if (!slice.value) return null;
          const full = (slice.value / total) * c;
          const len = Math.max(0, full * p - u(gap));
          const el = (
            <Circle
              key={i}
              cx={S / 2}
              cy={S / 2}
              r={r}
              stroke={slice.color}
              strokeWidth={u(thickness)}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={`${len} ${c}`}
              strokeDashoffset={-offset * p}
              transform={`rotate(-90 ${S / 2} ${S / 2})`}
            />
          );
          offset += full;
          return el;
        })}
      </Svg>
      {children}
    </View>
  );
}

/* ───────────── Yarım daire gösterge ───────────── */

export function Gauge({ u, value, color, deep, size = 240, children }: { u: Unit; value: number; color: string; deep: string; size?: number; children?: React.ReactNode }) {
  const p = useProgress(300, 1400);
  const S = u(size);
  const th = u(16);
  const r = (S - th) / 2;
  const half = Math.PI * r;
  const len = half * Math.max(0, Math.min(1, value / 100)) * p;
  const ticks = Array.from({ length: 11 }, (_, i) => i / 10);
  return (
    <View style={{ width: S, height: S / 2 + th, alignItems: "center", justifyContent: "flex-end" }}>
      <Svg width={S} height={S / 2 + th} style={{ position: "absolute", top: 0 }}>
        <Defs>
          <SvgLinear id="gg" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={deep} />
            <Stop offset="1" stopColor={color} />
          </SvgLinear>
        </Defs>
        <Path d={`M ${th / 2} ${S / 2} A ${r} ${r} 0 0 1 ${S - th / 2} ${S / 2}`} stroke={P.onDark} strokeOpacity={0.08} strokeWidth={th} fill="none" strokeLinecap="round" />
        <Path d={`M ${th / 2} ${S / 2} A ${r} ${r} 0 0 1 ${S - th / 2} ${S / 2}`} stroke="url(#gg)" strokeWidth={th} fill="none" strokeLinecap="round" strokeDasharray={`${len} ${half * 2}`} />
        {ticks.map((t) => {
          const a = Math.PI * (1 - t);
          const r1 = r - th / 2 - u(6);
          const r2 = r1 - u(t === 0.5 ? 9 : 5);
          return (
            <Line key={t} x1={S / 2 + Math.cos(a) * r1} y1={S / 2 - Math.sin(a) * r1} x2={S / 2 + Math.cos(a) * r2} y2={S / 2 - Math.sin(a) * r2} stroke={P.onDark} strokeOpacity={0.35} strokeWidth={u(1.2)} />
          );
        })}
      </Svg>
      {children}
    </View>
  );
}

/* ───────────── Haftalık ısı sütunları ───────────── */

const DAYS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];

export function WeekColumns({ u, values, color }: { u: Unit; values: number[]; color: string }) {
  const p = useProgress(350, 1000);
  const max = Math.max(1, ...values);
  const best = values.indexOf(max);
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: u(7), height: u(170) }}>
      {values.map((v, i) => {
        const h = Math.max(u(10), (v / max) * u(140) * p);
        const on = i === best;
        return (
          <View key={i} style={{ flex: 1, alignItems: "center", gap: u(7) }}>
            <Text style={[font(u, "numStrong", 0.95), { color: on ? color : P.onDarkMuted, opacity: v ? 1 : 0.5 }]}>{v}</Text>
            <View style={{ width: "100%", height: h, borderRadius: u(10), backgroundColor: on ? color : P.onDark, opacity: on ? 1 : v ? 0.22 : 0.08 }} />
            <Text style={[font(u, "label", 0.95), { color: on ? color : P.onDarkMuted }]}>{DAYS[i]}</Text>
          </View>
        );
      })}
    </View>
  );
}

/* ───────────── Yatay oran çubuğu (G/B/M) ───────────── */

export function SplitBar({ u, parts, height = 12 }: { u: Unit; parts: Slice[]; height?: number }) {
  const p = useProgress(500, 1000);
  const total = Math.max(1, parts.reduce((a, s) => a + s.value, 0));
  return (
    <View style={{ flexDirection: "row", height: u(height), borderRadius: u(height / 2), overflow: "hidden", backgroundColor: withAlpha(P.onDark, 0.08), gap: u(3), width: `${Math.max(4, p * 100)}%` }}>
      {parts.map((part, i) => (part.value ? <View key={i} style={{ flex: part.value / total, backgroundColor: part.color, borderRadius: u(height / 2) }} /> : null))}
    </View>
  );
}
