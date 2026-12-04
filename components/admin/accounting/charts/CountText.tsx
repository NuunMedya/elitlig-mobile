/**
 * SAYAN TUTAR — değer değişince (ya da ilk açılışta) rakamlar sayarak gelir.
 * Biçim `money` ile aynıdır ("82.350 ₺"); ham değer ekran okuyucuya tam yazılır.
 */

import React from "react";
import { Text, type StyleProp, type TextStyle } from "react-native";

import { money } from "@/lib/api/admin/accounting";
import { textScale } from "@/theme";

import { useCountTo } from "./motion";

export function CountMoney({ value, style, signed, replayKey, delay }: { value: number; style?: StyleProp<TextStyle>; signed?: boolean; replayKey?: string | number; delay?: number }) {
  const shown = useCountTo(value, { delay });
  // `replayKey` yalnız yeniden oynatmayı tetikler (bileşen anahtarıyla birlikte kullanılır).
  void replayKey;
  return (
    <Text style={style} numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={money(value, { signed })} {...textScale.badge}>
      {money(Math.abs(shown - value) < 1 ? value : Math.round(shown), { signed })}
    </Text>
  );
}
