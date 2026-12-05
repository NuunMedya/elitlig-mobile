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

/** Sayarak gelen adet ("12"); `suffix` ile "12 iş" gibi. Ekran okuyucuya ham değer yazılır. */
export function CountNumber({ value, style, suffix = "", delay, replayKey }: { value: number; style?: StyleProp<TextStyle>; suffix?: string; delay?: number; replayKey?: string | number }) {
  const shown = useCountTo(value, { delay });
  void replayKey;
  return (
    <Text style={style} numberOfLines={1} accessibilityLabel={`${value}${suffix}`} {...textScale.badge}>
      {Math.abs(shown - value) < 1 ? value : Math.round(shown)}
      {suffix}
    </Text>
  );
}

/** Sayarak gelen, çağıranın biçimlediği değer (ör. ₺ biçimi); ekran okuyucuya ham biçim yazılır. */
export function CountFormatted({ value, format, style, delay }: { value: number; format: (v: number) => string; style?: StyleProp<TextStyle>; delay?: number }) {
  const shown = useCountTo(value, { delay });
  return (
    <Text style={style} numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={format(value)} {...textScale.badge}>
      {format(Math.abs(shown - value) < 1 ? value : Math.round(shown))}
    </Text>
  );
}
