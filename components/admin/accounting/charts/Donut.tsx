/**
 * AÇILAN HALKA — kategori dağılımı.
 *
 * Dilimler saat yönünde, tek bir süpürmeyle açılır (yuvarlak uçlu, aralıklı);
 * dilime ya da listedeki satıra dokununca seçilir: dilim kalınlaşır, diğerleri söner,
 * ortada adı + tutarı yazılır. Yüzde ve tutar her zaman listede metin olarak da vardır.
 */

import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, G } from "react-native-svg";

import { colors, fonts, space, textScale, type } from "@/theme";

import { useDraw } from "./motion";

export const SLICE_COLORS = [
  colors.tileTones.mint[0],
  colors.tileTones.cyan[0],
  colors.tileTones.gold[0],
  colors.tileTones.pink[0],
  colors.tileTones.violet[0],
  colors.tileTones.red[0],
  colors.tileTones.signature[0],
] as const;
export const sliceColor = (i: number) => SLICE_COLORS[i % SLICE_COLORS.length];

export interface DonutSlice {
  name: string;
  value: number;
}

export function Donut({
  slices,
  selected,
  onSelect,
  centerTop,
  centerBottom,
  replayKey,
  size = 208,
  stroke = 26,
}: {
  slices: DonutSlice[];
  selected: number | null;
  onSelect: (index: number) => void;
  centerTop: string;
  centerBottom: string;
  replayKey: string;
  size?: number;
  stroke?: number;
}) {
  const p = useDraw(replayKey, 100, 1200);
  const total = slices.reduce((s, x) => s + x.value, 0) || 1;
  const r = (size - stroke - 8) / 2;
  const C = 2 * Math.PI * r;
  const gap = slices.length > 1 ? stroke * 0.32 : 0;
  const covered = p * C;
  let acc = 0;
  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <Svg width={size} height={size}>
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.surface3} strokeWidth={stroke} fill="none" />
          {slices.map((s, i) => {
            const full = (s.value / total) * C;
            const start = acc;
            acc += full;
            const shown = Math.min(full, Math.max(0, covered - start));
            const len = Math.max(0, shown - gap);
            if (len <= 0.5) return null;
            return (
              <Circle
                key={s.name}
                cx={size / 2}
                cy={size / 2}
                r={r}
                stroke={sliceColor(i)}
                strokeWidth={selected === i ? stroke + 8 : stroke}
                strokeOpacity={selected == null || selected === i ? 1 : 0.35}
                strokeLinecap="round"
                strokeDasharray={`${len} ${C}`}
                strokeDashoffset={-(start + gap / 2)}
                fill="none"
                onPress={() => onSelect(i)}
              />
            );
          })}
        </G>
      </Svg>
      <Pressable style={[styles.center, { width: size - stroke * 2 - space.xl }]} onPress={() => selected != null && onSelect(selected)} accessibilityRole="text">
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
  wrap: { alignSelf: "center", alignItems: "center", justifyContent: "center" },
  center: { position: "absolute", alignItems: "center", gap: space.xxs },
  top: { ...type.caption, color: colors.textSecondary },
  bottom: { ...type.metricSm, color: colors.textPrimary, fontFamily: fonts.bold },
});
