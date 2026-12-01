/**
 * GELİR / GİDER GRAFİĞİ — son aylar için çift çubuk (react-native-svg).
 *
 * Çubuklar soldan sağa sırayla büyür; dönem değişince (`replayKey`) yeniden
 * oynar. Bir aya dokununca o ay seçilir (`onSelect`), seçili ay arka planla
 * vurgulanır; seçili dönemin ayları tam, diğerleri sönük çizilir. Çubuk,
 * eksen çizgisi ve etiket renkleri temadan gelir. "Hareketi azalt" açıksa
 * çubuklar doğrudan tam boyda çizilir.
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, View, type GestureResponderEvent } from "react-native";
import Svg, { G, Line, Rect, Text as SvgText } from "react-native-svg";

import { useReduceMotion } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { compactMoney, shortMonth } from "@/lib/api/admin/accounting";
import { colors, fonts, radius } from "@/theme";

const APP = TOOL_APPS.muhasebe;
const AnimatedRect = Animated.createAnimatedComponent(Rect);

export interface TrendPoint {
  month: string;
  income: number;
  expense: number;
}

const HEIGHT = 168;
const TOP = 10;
const BOTTOM = 22;
const LEFT = 40;

/** Eksen için "yuvarlak" tepe değer: 1, 2, 2.5, 5 × 10^n. */
function niceMax(value: number): number {
  if (value <= 0) return 1000;
  const exp = Math.pow(10, Math.floor(Math.log10(value)));
  const f = value / exp;
  const step = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return step * exp;
}

export function TrendChart({
  data,
  active,
  selected,
  onSelect,
  replayKey,
}: {
  data: TrendPoint[];
  /** Seçili dönemin ay anahtarları ("YYYY-MM"); dışındakiler sönük. */
  active: string[];
  selected: string | null;
  onSelect: (month: string) => void;
  replayKey: string;
}) {
  const reduce = useReduceMotion();
  const [width, setWidth] = useState(0);
  const progress = useRef(new Animated.Value(reduce ? 1 : 0)).current;

  useEffect(() => {
    if (reduce) {
      progress.setValue(1);
      return undefined;
    }
    progress.setValue(0);
    const run = Animated.timing(progress, { toValue: 1, duration: 760, useNativeDriver: false, easing: (t) => 1 - Math.pow(1 - t, 3) });
    run.start();
    return () => run.stop();
  }, [replayKey, data.length, reduce, progress]);

  const max = useMemo(() => niceMax(Math.max(0, ...data.flatMap((d) => [d.income, d.expense]))), [data]);
  const plotH = HEIGHT - TOP - BOTTOM;
  const baseY = TOP + plotH;
  const plotW = Math.max(0, width - LEFT);
  const cell = data.length ? plotW / data.length : 0;
  const barW = Math.max(4, Math.min(12, cell * 0.3));
  const gap = Math.max(2, cell * 0.06);

  const pick = (e: GestureResponderEvent) => {
    if (!cell) return;
    const x = e.nativeEvent.locationX - LEFT;
    const i = Math.min(data.length - 1, Math.max(0, Math.floor(x / cell)));
    if (data[i]) onSelect(data[i].month);
  };

  const grid = [0, 0.5, 1];

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={styles.box}>
      {width > 0 && data.length ? (
        <Pressable onPress={pick} accessibilityRole="adjustable" accessibilityLabel="Aylık gelir ve gider grafiği; bir aya dokunarak değerlerini görün">
          <Svg width={width} height={HEIGHT}>
            {grid.map((g) => {
              const y = baseY - plotH * g;
              return (
                <G key={g}>
                  <Line x1={LEFT} x2={width} y1={y} y2={y} stroke={g === 0 ? colors.border : colors.separator} strokeWidth={1} strokeDasharray={g === 0 ? undefined : "3 4"} />
                  <SvgText x={LEFT - 8} y={y + 3.5} fontSize={10} fontFamily={fonts.medium} fill={colors.textTertiary} textAnchor="end">
                    {g === 0 ? "0" : compactMoney(max * g).replace(" ₺", "")}
                  </SvgText>
                </G>
              );
            })}
            {data.map((d, i) => {
              const x0 = LEFT + cell * i;
              const cx = x0 + cell / 2;
              const isSel = selected === d.month;
              const dim = active.length > 0 && !active.includes(d.month);
              const start = Math.min(0.5, i * 0.04);
              const ratio = progress.interpolate({ inputRange: [start, Math.min(1, start + 0.5)], outputRange: [0, 1], extrapolate: "clamp" });
              const hi = (d.income / max) * plotH;
              const he = (d.expense / max) * plotH;
              return (
                <G key={d.month} opacity={dim ? 0.38 : 1}>
                  {isSel ? <Rect x={x0 + 1} y={TOP - 4} width={Math.max(0, cell - 2)} height={plotH + 4} rx={radius.sm} fill={APP.accentSoft} /> : null}
                  <AnimatedRect
                    x={cx - gap / 2 - barW}
                    width={barW}
                    rx={Math.min(4, barW / 2)}
                    fill={colors.win}
                    y={ratio.interpolate({ inputRange: [0, 1], outputRange: [baseY, baseY - hi] })}
                    height={ratio.interpolate({ inputRange: [0, 1], outputRange: [0, hi] })}
                  />
                  <AnimatedRect
                    x={cx + gap / 2}
                    width={barW}
                    rx={Math.min(4, barW / 2)}
                    fill={colors.danger}
                    y={ratio.interpolate({ inputRange: [0, 1], outputRange: [baseY, baseY - he] })}
                    height={ratio.interpolate({ inputRange: [0, 1], outputRange: [0, he] })}
                  />
                  <SvgText
                    x={cx}
                    y={HEIGHT - 6}
                    fontSize={10}
                    fontFamily={isSel ? fonts.semibold : fonts.medium}
                    fill={isSel ? APP.accent : colors.textTertiary}
                    textAnchor="middle"
                  >
                    {shortMonth(d.month).split(" ")[0]}
                  </SvgText>
                </G>
              );
            })}
          </Svg>
        </Pressable>
      ) : (
        <View style={{ height: HEIGHT }} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: "100%" },
});
