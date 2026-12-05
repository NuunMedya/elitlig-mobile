/**
 * ETİKET BARKODU — web equipmentUtils.js code39Bars ile aynı kodlama.
 *
 * Ekipman kartında etiket numarası Code 39 çubuk kodu olarak çizilir (saf
 * görünüm bileşeni, paket gerektirmez). Okuyucuların güvenle okuması için zemin
 * iki temada da beyaz, çubuklar koyudur. `labelsText` seçilen kalemlerin etiket
 * listesini paylaşılabilir metne çevirir (web "Etiket yazdır" karşılığı).
 */

import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import type { EqItem } from "@/lib/api/admin/equipment";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { EQ_ROUTE } from "../EqKit";

const CODE39: Record<string, string> = {
  "0": "000110100", "1": "100100001", "2": "001100001", "3": "101100000", "4": "000110001", "5": "100110000", "6": "001110000", "7": "000100101", "8": "100100100", "9": "001100100",
  A: "100001001", B: "001001001", C: "101001000", D: "000011001", E: "100011000", F: "001011000", G: "000001101", H: "100001100", I: "001001100", J: "000011100",
  K: "100000011", L: "001000011", M: "101000010", N: "000010011", O: "100010010", P: "001010010", Q: "000000111", R: "100000110", S: "001000110", T: "000010110",
  U: "110000001", V: "011000001", W: "111000000", X: "010010001", Y: "110010000", Z: "011010000", "-": "010000101", ".": "110000100", " ": "011000100",
  $: "010101000", "/": "010100010", "+": "010001010", "%": "000101010", "*": "010010100",
};
const TR_ASCII: Record<string, string> = { Ç: "C", Ğ: "G", İ: "I", Ö: "O", Ş: "S", Ü: "U" };

/** Barkoda yazılabilir metin (büyük harf, Türkçe harfler sadeleşir); yazılamıyorsa null. */
export function code39Text(value: string | null | undefined): string | null {
  const up = String(value ?? "").toLocaleUpperCase("tr-TR").replace(/[ÇĞİÖŞÜ]/g, (c) => TR_ASCII[c] ?? c).trim();
  if (!up || up.length > 40 || [...up].some((c) => c === "*" || !CODE39[c])) return null;
  return up;
}

/** Çubuk konumları: dar = 1 birim, geniş = 2,5 birim, karakter arası 1 birim. */
export function code39Bars(value: string, ratio = 2.5): { bars: { x: number; w: number }[]; width: number; text: string } | null {
  const text = code39Text(value);
  if (!text) return null;
  const bars: { x: number; w: number }[] = [];
  let x = 0;
  const chars = ["*", ...text, "*"];
  chars.forEach((ch, ci) => {
    [...CODE39[ch]].forEach((bit, i) => {
      const w = bit === "1" ? ratio : 1;
      if (i % 2 === 0) bars.push({ x, w });
      x += w;
    });
    if (ci < chars.length - 1) x += 1;
  });
  return { bars, width: x, text };
}

export function EqBarcode({ value }: { value: string }) {
  const [box, setBox] = useState(0);
  const enc = code39Bars(value);
  if (!enc) return <Text style={styles.hint} {...textScale.dense}>Etiket no barkoda uygun olmayan karakter içeriyor.</Text>;
  const quiet = 10;
  const unit = box ? Math.min(1.6, box / (enc.width + quiet * 2)) : 1;
  return (
    <View style={styles.card} onLayout={(e) => setBox(e.nativeEvent.layout.width - space.lg * 2)} accessible accessibilityLabel={`Barkod ${enc.text}`}>
      <View style={{ width: (enc.width + quiet * 2) * unit, height: 54, alignSelf: "center" }}>
        {enc.bars.map((b, i) => (
          <View key={i} style={[styles.bar, { left: (b.x + quiet) * unit, width: b.w * unit }]} />
        ))}
      </View>
      <Text style={styles.code} {...textScale.badge}>
        {value}
      </Text>
    </View>
  );
}

/** Seçilen kalemlerin etiket listesi: no, ad, konum ve kısa bağlantı. */
export function labelsText(items: Pick<EqItem, "asset_tag" | "name" | "location_path">[]): string {
  return [
    `Elitlig ekipman etiketleri (${items.length})`,
    "",
    ...items.map((i) => `${i.asset_tag} · ${i.name}${i.location_path ? ` · ${i.location_path}` : ""}\n${EQ_ROUTE}/${i.asset_tag}`),
  ].join("\n");
}

const styles = StyleSheet.create({
  card: { gap: space.xs, padding: space.lg, borderRadius: radius.lg, backgroundColor: colors.onDark, borderWidth: hairline, borderColor: colors.border, alignItems: "center" },
  bar: { position: "absolute", top: 0, bottom: 0, backgroundColor: colors.inkBlock },
  code: { ...type.tableNumStrong, color: colors.inkBlock, letterSpacing: 2 },
  hint: { ...type.caption, color: colors.textTertiary },
});
