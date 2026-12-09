/**
 * TİPİM gerçekçi portresi (lib/look/look.ts → SVG metni → react-native-svg SvgXml).
 * frame: "bust" (omuzlarla, 200×250), "head" (184×222) ya da düzenleyici
 * yakın planları ("eyes", "mouth", "beard").
 */
import React, { memo, useMemo } from "react";
import { type StyleProp, type ViewStyle } from "react-native";
import { SvgXml } from "react-native-svg";

import { LOOK_FRAMES, lookSvg, type Look, type LookFrame } from "@/lib/look/look";

let seq = 0;

export const LookAvatar = memo(function LookAvatar({
  look,
  width,
  frame = "bust",
  kit,
  style,
}: {
  look: Partial<Look> | null | undefined;
  width: number;
  frame?: LookFrame;
  kit?: { p: string; s: string };
  style?: StyleProp<ViewStyle>;
}) {
  const uid = useMemo(() => `lk${(seq++).toString(36)}`, []);
  const xml = useMemo(() => lookSvg(look, { uid, frame, kit }), [look, uid, frame, kit]);
  const [, , vw, vh] = LOOK_FRAMES[frame].split(" ").map(Number);
  return <SvgXml xml={xml} width={width} height={(width * vh) / vw} style={style} />;
});
