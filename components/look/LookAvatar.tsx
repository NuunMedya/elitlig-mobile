/**
 * TİPİM portresi: lib/look/look.ts lookLayers → aynı tuvalde (480×600) hizalı
 * saydam resimler üst üste. Resimler web sitesinden gelir
 * (WEB_BASE_URL/tipim/<sürüm>/…) ve telefonda önbelleğe alınır.
 *
 * frame: "bust" (omuzlarla), "head" ya da düzenleyici yakın planları
 * ("eyes", "mouth", "beard"): tuvalin o dikdörtgeni gösterilir.
 */
import React, { memo, useMemo } from "react";
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { WEB_BASE_URL } from "@/lib/config";
import { LOOK_ASSET_VERSION, LOOK_CANVAS, LOOK_FRAMES, lookLayers, type Look, type LookFrame } from "@/lib/look/look";

export const lookAssetUrl = (path: string) => `${WEB_BASE_URL}/tipim/${LOOK_ASSET_VERSION}/${path}`;

export const LookAvatar = memo(function LookAvatar({
  look,
  width,
  frame = "bust",
  style,
}: {
  look: Partial<Look> | null | undefined;
  width: number;
  frame?: LookFrame;
  style?: StyleProp<ViewStyle>;
}) {
  const layers = useMemo(() => lookLayers(look), [look]);
  const [fx, fy, fw, fh] = LOOK_FRAMES[frame];
  const k = width / fw;
  const inner = { width: LOOK_CANVAS.w * k, height: LOOK_CANVAS.h * k, left: -fx * k, top: -fy * k };
  return (
    <View style={[{ width, height: fh * k, overflow: "hidden" }, style]} pointerEvents="none">
      <View style={[styles.canvas, inner]}>
        {layers.map((p) => (
          <Image key={p.split("/")[0]} source={{ uri: lookAssetUrl(p) }} style={StyleSheet.absoluteFill} resizeMode="stretch" fadeDuration={0} />
        ))}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  canvas: { position: "absolute" },
});
