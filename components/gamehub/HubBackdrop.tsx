/**
 * OYUN DÜNYASI ZEMİNİ — 2026-12 v9.
 *
 * Gündüz ("Atölye"): tek, açık, nötr renk; canlılık kartlardan gelir.
 * Gece ("Gece Maçı"): lacivert-siyah zemin üstünde silik SAHA ÇİZGİLERİ
 * (orta saha çemberi, orta çizgi, ceza sahası). Çizgiler sabit durur, içerik
 * üstünden kayar: ekran bir gece maçının sahası gibi okunur. `world`
 * parametresi eski çağrılar için durur.
 */

import React from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";

import { WP } from "@/lib/game/worldPalette";

export type WorldKey = "puzzle" | "arcade" | "quiz" | "league" | "online";

/** Gece sahası çizgileri (gündüz çizilmez). `mid`: orta çizginin yüksekliği (0–1). */
export const PitchLines = React.memo(function PitchLines({ mid = 0.32 }: { mid?: number }) {
  const { width: w, height: h } = useWindowDimensions();
  if (!WP.night) return null;
  const y = Math.round(h * mid);
  const r = Math.min(120, w * 0.3);
  const boxW = Math.min(220, w * 0.52);
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Path d={`M0 ${y} H${w}`} stroke={WP.pitch} strokeWidth={2} />
      <Circle cx={w / 2} cy={y} r={r} stroke={WP.pitch} strokeWidth={2} fill="none" />
      <Circle cx={w / 2} cy={y} r={4} fill={WP.pitch} />
      <Rect x={(w - boxW) / 2} y={-2} width={boxW} height={Math.round(r * 0.6)} stroke={WP.pitch} strokeWidth={2} fill="none" />
      <Rect x={(w - boxW * 1.7) / 2} y={h - Math.round(r * 1.1)} width={boxW * 1.7} height={Math.round(r * 1.2)} stroke={WP.pitch} strokeWidth={2} fill="none" />
    </Svg>
  );
});

export const WorldBackdrop = React.memo(function WorldBackdrop(_props: { world: WorldKey }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: WP.bg }]}>
      <PitchLines />
    </View>
  );
});
