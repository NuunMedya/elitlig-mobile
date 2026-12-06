/**
 * Bir projenin dönemlerini TEK yatay çizgi üzerinde çizen SVG parçası.
 *
 *   dönem        renkli parça (yuvarlak uçlu)
 *   çakışma      iki dönemin ortak aralığı KESİKLİ çizgi (strokeDasharray):
 *                kalın kesikler birinci dönemin, aradaki ince kesikler ikincinin rengi
 *   kilometre taşı  çizgi üzerinde elmas
 *
 * Hem ortak takvim (ProjectGantt) hem proje içi mini çizgi (PeriodStrip) kullanır.
 */

import React from "react";
import { G, Line, Path, Rect } from "react-native-svg";

import { overlapsOf, dayNum, presetColor, todayNum } from "@/lib/admin/projectTimeline";
import type { Period } from "@/lib/api/admin/projectTimeline";
import { colors } from "@/theme";

export const LINE_THICK = 12;
const MIN_W = 6;

export function PeriodLines({ periods, x, cy, thick = LINE_THICK, px, cover = colors.surface1 }: { periods: Period[]; x: (day: number) => number; cy: number; thick?: number; px: number; cover?: string }) {
  const today = todayNum();
  const ranged = periods.filter((p) => p.kind !== "milestone");
  const marks = periods.filter((p) => p.kind === "milestone");
  const overlaps = overlapsOf(periods);
  const top = cy - thick / 2;
  return (
    <G>
      {/* hat: dönem yokken de çizgi görünsün */}
      {ranged.map((p) => {
        const x1 = x(dayNum(p.start_date));
        const w = Math.max(MIN_W, x(dayNum(p.end_date) + 1) - x1 - 1);
        const past = dayNum(p.end_date) < today;
        return <Rect key={`p${p.id}`} x={x1} y={top} width={w} height={thick} rx={thick / 2.5} fill={presetColor(p.preset, p.color)} opacity={past ? 0.6 : 1} />;
      })}
      {overlaps.map((o, i) => {
        const x1 = x(o.start);
        const x2 = Math.max(x1 + MIN_W, x(o.end + 1) - 1);
        const dash = Math.max(4, Math.min(9, px * 1.4));
        return (
          <G key={`o${o.a.id}-${o.b.id}-${i}`}>
            <Rect x={x1} y={top} width={x2 - x1} height={thick} fill={cover} />
            <Line x1={x1} x2={x2} y1={cy} y2={cy} stroke={presetColor(o.a.preset, o.a.color)} strokeWidth={thick} strokeDasharray={`${dash} ${dash}`} />
            <Line x1={x1} x2={x2} y1={cy} y2={cy} stroke={presetColor(o.b.preset, o.b.color)} strokeWidth={thick / 3} strokeDasharray={`${dash} ${dash}`} strokeDashoffset={dash} />
          </G>
        );
      })}
      {marks.map((m) => {
        const cx = x(dayNum(m.start_date)) + px / 2;
        const r = thick * 0.8;
        return <Path key={`m${m.id}`} d={`M ${cx} ${cy - r} L ${cx + r} ${cy} L ${cx} ${cy + r} L ${cx - r} ${cy} Z`} fill={presetColor(m.preset, m.color)} stroke={cover} strokeWidth={1.5} />;
      })}
    </G>
  );
}
