/**
 * AKICI ALAN GRAFİĞİ — gelir / gider (iki seri) ya da bakiye çizgisi (tek seri).
 *
 * "Yılın Özeti"ndeki MonthArea dilinin ekran içi sürümü: yumuşak (Catmull-Rom →
 * Bezier) eğri, gradyan dolgu, soldan sağa çizilerek gelir (`replayKey` değişince
 * yeniden oynar). Dokununca / parmağı sürükleyince imleç o noktaya iner; üstteki
 * etiket seçili noktanın değerlerini TAM yazar ("82.350 ₺"). Eksen etiketleri yalnız
 * milyonda kısalır. "Hareketi azalt" açıksa grafik doğrudan tam çizilir.
 *
 * Dokunma: yalnız grafiğin kendisine konan şeffaf katman yanıt verir; dikey kaydırma
 * sayfaya devredilir (`onResponderTerminationRequest`).
 */

import React, { useId, useMemo, useState } from "react";
import { StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import Svg, { Circle, ClipPath, Defs, G, Line, LinearGradient as SvgGradient, Path, Rect, Stop, Text as SvgText } from "react-native-svg";

import { axisMoney, money } from "@/lib/api/admin/accounting";
import { colors, fonts, hairline, radius, space, textScale, type } from "@/theme";

import { useDraw } from "./motion";

export interface AreaSeries {
  key: string;
  label: string;
  color: string;
  values: number[];
}

const TOP = 10;
const BOTTOM = 24;
const DEFAULT_LEFT = 56;
const RIGHT = 10;
const TIP_H = 46;
const AXIS_FONT = type.micro.fontSize;

/** Eksen için "yuvarlak" üst sınır: 1, 2, 2.5, 5 × 10^n. */
function niceCeil(value: number): number {
  if (value <= 0) return 1000;
  const exp = 10 ** Math.floor(Math.log10(value));
  const f = value / exp;
  const step = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return step * exp;
}

type Pt = [number, number];

/** Yumuşak eğri; kontrol noktaları komşu değerlerin arasında kalır (taşma/çukur yok). */
function smooth(points: Pt[]): string {
  if (!points.length) return "";
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const lo = Math.min(p1[1], p2[1]);
    const hi = Math.max(p1[1], p2[1]);
    const c1y = Math.min(hi, Math.max(lo, p1[1] + (p2[1] - p0[1]) / 6));
    const c2y = Math.min(hi, Math.max(lo, p2[1] - (p3[1] - p1[1]) / 6));
    d += ` C ${p1[0] + (p2[0] - p0[0]) / 6} ${c1y}, ${p2[0] - (p3[0] - p1[0]) / 6} ${c2y}, ${p2[0]} ${p2[1]}`;
  }
  return d;
}

export function AreaChart({
  labels,
  series,
  selected,
  onSelect,
  active,
  replayKey,
  height = 190,
  tipTitles,
  accessibilityLabel,
  format = money,
  axisFormat = axisMoney,
  integerAxis = false,
  leftPad = DEFAULT_LEFT,
}: {
  labels: string[];
  series: AreaSeries[];
  selected: number | null;
  onSelect: (index: number) => void;
  /** Seçili dönemin noktaları: zemini hafifçe boyanır, etiketleri koyu yazılır. */
  active?: number[];
  replayKey: string | number;
  height?: number;
  /** Etiketin başlığı ("Aralık 2026"); verilmezse `labels[i]`. */
  tipTitles?: string[];
  accessibilityLabel?: string;
  /** Etiketteki değerin yazımı (varsayılan: para). Sayı grafiklerinde `(v) => String(v)`. */
  format?: (value: number) => string;
  /** Eksen etiketi yazımı (varsayılan: kısaltmalı para). */
  axisFormat?: (value: number) => string;
  /** Adet grafiği: eksen üst sınırı çift tam sayıdır (0 · 2 · 4 gibi), para yuvarlaması yapılmaz. */
  integerAxis?: boolean;
  /** Sol eksen etiketi için ayrılan genişlik (adet grafiğinde dar tutulur). */
  leftPad?: number;
}) {
  const LEFT = leftPad;
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [width, setWidth] = useState(0);
  const p = useDraw(replayKey, 120, 1100);
  const n = labels.length;
  const plotH = height - TOP - BOTTOM;
  const plotW = Math.max(0, width - LEFT - RIGHT);

  const domain = useMemo(() => {
    const all = series.flatMap((s) => s.values);
    const hi = Math.max(0, ...all);
    const lo = Math.min(0, ...all);
    if (integerAxis) return { min: 0, max: Math.max(4, Math.ceil(hi / 2) * 2) };
    const max = hi > 0 ? niceCeil(hi) : 0;
    const min = lo < 0 ? -niceCeil(-lo) : 0;
    if (max === min) return { min: 0, max: 1000 };
    return { min, max };
  }, [series, integerAxis]);

  const x = (i: number) => LEFT + (n > 1 ? (plotW * i) / (n - 1) : plotW / 2);
  const yOf = (v: number) => TOP + plotH * (1 - (v - domain.min) / (domain.max - domain.min));
  const zeroY = yOf(0);
  const baseY = TOP + plotH;
  // Çizim sırasında değerler sıfır çizgisinden yükselir (soldan sağa açılmayla birlikte).
  const rise = 0.55 + 0.45 * p;
  const grown = (v: number) => zeroY + (yOf(v) - zeroY) * rise;

  const paths = useMemo(
    () =>
      width > 0 && n > 1
        ? series.map((s) => {
            const pts: Pt[] = s.values.map((v, i) => [x(i), grown(v)]);
            const line = smooth(pts);
            return { key: s.key, line, area: `${line} L ${pts[pts.length - 1][0]} ${zeroY} L ${pts[0][0]} ${zeroY} Z`, pts };
          })
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [series, width, n, domain, p]
  );

  const ticks = domain.min < 0 ? [domain.min, 0, domain.max] : [0, domain.max / 2, domain.max];
  const spacing = n > 1 ? plotW / (n - 1) : plotW;
  const step = Math.max(1, Math.ceil(30 / Math.max(1, spacing)));

  const pick = (e: GestureResponderEvent) => {
    if (!plotW || n < 1) return;
    // Katman LEFT - 12 kadar içeriden başlar; x'i grafik eksenine çevir.
    const lx = e.nativeEvent.locationX - 12;
    const i = n > 1 ? Math.round((lx / plotW) * (n - 1)) : 0;
    onSelect(Math.min(n - 1, Math.max(0, i)));
  };

  const tipW = series.length > 1 ? 212 : 150;
  const tipLeft = selected != null && width ? Math.min(Math.max(0, x(selected) - tipW / 2), Math.max(0, width - tipW)) : 0;

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: height + TIP_H }} accessible accessibilityLabel={accessibilityLabel}>
      <View style={styles.tipRow} pointerEvents="none">
        {selected != null && selected < n ? (
          <View style={[styles.tip, { width: tipW, left: tipLeft }]}>
            <Text style={styles.tipTitle} numberOfLines={1} {...textScale.badge}>
              {tipTitles?.[selected] ?? labels[selected]}
            </Text>
            <View style={styles.tipValues}>
              {series.map((s) => (
                <View key={s.key} style={styles.tipItem}>
                  <View style={[styles.tipDot, { backgroundColor: s.color }]} />
                  <Text style={styles.tipValue} numberOfLines={1} {...textScale.badge}>
                    {format(s.values[selected] ?? 0)}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </View>

      {width > 0 && n > 1 ? (
        <View style={{ marginTop: TIP_H }}>
          <Svg width={width} height={height}>
            <Defs>
              {series.map((s) => (
                <SvgGradient key={s.key} id={`${uid}${s.key}`} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={s.color} stopOpacity={0.38} />
                  <Stop offset="1" stopColor={s.color} stopOpacity={0} />
                </SvgGradient>
              ))}
              <ClipPath id={`${uid}clip`}>
                <Rect x={0} y={0} width={LEFT + (plotW + RIGHT) * p} height={height} />
              </ClipPath>
            </Defs>

            {active?.length ? (
              <Rect
                x={Math.max(LEFT - 6, x(Math.min(...active)) - spacing / 2)}
                width={Math.min(width - RIGHT, x(Math.max(...active)) + spacing / 2) - Math.max(LEFT - 6, x(Math.min(...active)) - spacing / 2)}
                y={TOP - 4}
                height={plotH + 4}
                rx={radius.md}
                fill={colors.brandDim}
                opacity={0.7}
              />
            ) : null}

            {ticks.map((t) => {
              const y = yOf(t);
              return (
                <G key={t}>
                  <Line x1={LEFT} x2={width - RIGHT} y1={y} y2={y} stroke={t === 0 ? colors.border : colors.separator} strokeWidth={1} strokeDasharray={t === 0 ? undefined : "3 5"} />
                  <SvgText x={LEFT - 8} y={y + 3.5} fontSize={AXIS_FONT} fontFamily={fonts.medium} fill={colors.textTertiary} textAnchor="end">
                    {axisFormat(t)}
                  </SvgText>
                </G>
              );
            })}

            <G clipPath={`url(#${uid}clip)`}>
              {paths.map((s) => (
                <Path key={`a${s.key}`} d={s.area} fill={`url(#${uid}${s.key})`} />
              ))}
              {paths.map((s, i) => (
                <Path key={`l${s.key}`} d={s.line} stroke={series[i].color} strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
              ))}
            </G>

            {selected != null && selected < n && p > 0.2 ? (
              <G>
                <Line x1={x(selected)} x2={x(selected)} y1={TOP} y2={baseY} stroke={colors.textTertiary} strokeWidth={1} strokeDasharray="3 4" />
                {paths.map((s, i) => (
                  <G key={`c${s.key}`}>
                    <Circle cx={s.pts[selected][0]} cy={s.pts[selected][1]} r={9} fill={series[i].color} fillOpacity={0.22} />
                    <Circle cx={s.pts[selected][0]} cy={s.pts[selected][1]} r={4.5} fill={colors.surface1} stroke={series[i].color} strokeWidth={2.2} />
                  </G>
                ))}
              </G>
            ) : null}

            {labels.map((l, i) =>
              (n - 1 - i) % step === 0 ? (
                <SvgText
                  key={`${l}${i}`}
                  x={x(i)}
                  y={height - 6}
                  fontSize={AXIS_FONT}
                  fontFamily={selected === i || active?.includes(i) ? fonts.semibold : fonts.medium}
                  fill={selected === i ? colors.brandAccent : active?.includes(i) ? colors.textPrimary : colors.textTertiary}
                  textAnchor="middle"
                >
                  {l}
                </SvgText>
              ) : null
            )}
          </Svg>
          <View
            style={[StyleSheet.absoluteFill, { left: LEFT - 12 }]}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => false}
            onResponderGrant={pick}
            onResponderMove={pick}
            onResponderTerminationRequest={() => true}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tipRow: { position: "absolute", top: 0, left: 0, right: 0, height: TIP_H },
  tip: {
    position: "absolute",
    top: 0,
    gap: space.xxs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.md,
    backgroundColor: colors.surface2,
    borderWidth: hairline,
    borderColor: colors.border,
  },
  tipTitle: { ...type.micro, color: colors.textSecondary },
  tipValues: { flexDirection: "row", alignItems: "center", gap: space.md },
  tipItem: { flexDirection: "row", alignItems: "center", gap: space.xs },
  tipDot: { width: 8, height: 8, borderRadius: radius.pill },
  tipValue: { ...type.tableNumStrong, color: colors.textPrimary },
});
