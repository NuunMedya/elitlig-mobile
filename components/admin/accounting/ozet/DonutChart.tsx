/**
 * HALKA GRAFİK — kategori dağılımı (react-native-svg).
 *
 * Dilimler saat yönünde sırayla çizilir (stroke-dasharray, `useGrow` ilerlemesi);
 * dilime ya da listedeki satıra dokununca seçilir, ortada adı + tutarı yazılır.
 * Renkler IconTile tonlarından gelir; yüzde ve tutar her zaman metin olarak da
 * listededir (renk tek başına anlam taşımaz).
 */

import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, G } from "react-native-svg";

import { colors, fonts, space, textScale, type } from "@/theme";

import { useGrow } from "./useGrow";

export const DONUT_COLORS = [
  colors.tileTones.mint[0],
  colors.tileTones.cyan[0],
  colors.tileTones.gold[0],
  colors.tileTones.pink[0],
  colors.tileTones.violet[0],
  colors.tileTones.red[0],
  colors.tileTones.signature[0],
] as const;
export const sliceColor = (i: number) => DONUT_COLORS[i % DONUT_COLORS.length];

export interface Slice {
  name: string;
  value: number;
}

const SIZE = 184;
const STROKE = 26;

export function DonutChart({
  slices,
  selected,
  onSelect,
  centerTop,
  centerBottom,
  replayKey,
}: {
  slices: Slice[];
  selected: number | null;
  onSelect: (index: number) => void;
  centerTop: string;
  centerBottom: string;
  replayKey: string;
}) {
  const p = useGrow(replayKey);
  const total = slices.reduce((s, x) => s + x.value, 0) || 1;
  const r = (SIZE - STROKE) / 2;
  const C = 2 * Math.PI * r;
  let acc = 0;
  return (
    <View style={styles.wrap}>
      <Svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
        <G rotation={-90} origin={`${SIZE / 2}, ${SIZE / 2}`}>
          <Circle cx={SIZE / 2} cy={SIZE / 2} r={r} stroke={colors.surface3} strokeWidth={STROKE} fill="none" />
          {slices.map((s, i) => {
            const frac = s.value / total;
            const start = acc;
            acc += frac;
            const len = Math.max(0, frac * C - (slices.length > 1 ? 3 : 0)) * p;
            return (
              <Circle
                key={s.name}
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={r}
                stroke={sliceColor(i)}
                strokeWidth={selected === i ? STROKE + 6 : STROKE}
                strokeOpacity={selected == null || selected === i ? 1 : 0.4}
                strokeDasharray={`${len} ${C}`}
                strokeDashoffset={-start * C * 1}
                fill="none"
                onPress={() => onSelect(i)}
              />
            );
          })}
        </G>
      </Svg>
      <Pressable style={styles.center} onPress={() => selected != null && onSelect(selected)} accessibilityRole="text">
        <Text style={styles.top} numberOfLines={1} {...textScale.badge}>
          {centerTop}
        </Text>
        <Text style={styles.bottom} numberOfLines={1} adjustsFontSizeToFit {...textScale.badge}>
          {centerBottom}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: SIZE, height: SIZE, alignSelf: "center", alignItems: "center", justifyContent: "center" },
  center: { position: "absolute", width: SIZE - STROKE * 2 - space.lg, alignItems: "center", gap: space.xxs },
  top: { ...type.caption, color: colors.textSecondary },
  bottom: { ...type.metricSm, color: colors.textPrimary, fontFamily: fonts.bold },
});
