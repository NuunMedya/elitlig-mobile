/**
 * OYUN ÇİZİMİ — v9. `lib/game/gameArt` SVG metnini çizer (oyunun renginin
 * tonlarıyla, mekaniğini anlatan sahne). Metin oyun + renk başına bir kez
 * üretilir.
 */

import React, { useMemo } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { SvgXml } from "react-native-svg";

import { gameArtXml } from "@/lib/game/gameArt";
import { gameColor } from "@/lib/game/worldPalette";
import { fonts } from "@/theme";

const cache = new Map<string, string>();
const xmlOf = (game: string, color: string) => {
  const k = `${game}|${color}`;
  let x = cache.get(k);
  if (!x) {
    x = gameArtXml(game, color, { bold: fonts.game, black: fonts.gameBlack });
    cache.set(k, x);
  }
  return x;
};

export const Illustration = React.memo(function Illustration({ game, size, color, style }: { game: string; size: number; color?: string; style?: StyleProp<ViewStyle> }) {
  const c = color ?? gameColor(game);
  const xml = useMemo(() => xmlOf(game, c), [game, c]);
  return (
    <View pointerEvents="none" style={[{ width: size, height: size }, style]}>
      <SvgXml xml={xml} width={size} height={size} />
    </View>
  );
});
