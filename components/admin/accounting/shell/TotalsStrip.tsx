/**
 * DÖNEM ÖZET ŞERİDİ — Gelir · Gider · Net (sayarak gelir) ve gelir/gider payı çubuğu.
 * Hareketler'in yapışkan üst bölümünde durur; dönem ya da süzgeç değişince rakamlar yeniden sayar.
 */

import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { CountMoney } from "@/components/admin/accounting/charts/CountText";
import { useDraw } from "@/components/admin/accounting/charts/motion";
import { colors, hairline, radius, space, textScale, type, upperTR } from "@/theme";

export function TotalsStrip({ income, expense, net, replayKey }: { income: number; expense: number; net: number; replayKey: string }) {
  const p = useDraw(replayKey, 100, 800);
  const sum = income + expense;
  const share = sum > 0 ? income / sum : 0.5;
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Cell label="Gelir" value={income} color={colors.win} />
        <View style={styles.divider} />
        <Cell label="Gider" value={expense} color={colors.danger} />
        <View style={styles.divider} />
        <Cell label={net >= 0 ? "Net kâr" : "Net zarar"} value={net} color={net >= 0 ? colors.win : colors.danger} />
      </View>
      <View style={styles.track}>
        {sum > 0 ? (
          <View style={[styles.fill, { width: `${p * 100}%` }]}>
            <View style={{ flex: share, backgroundColor: colors.win, borderRadius: radius.pill }} />
            <View style={{ flex: 1 - share, backgroundColor: colors.danger, borderRadius: radius.pill }} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

function Cell({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <View style={styles.cell} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={styles.label} numberOfLines={1} {...textScale.badge}>
        {upperTR(label)}
      </Text>
      <CountMoney value={value} style={[styles.value, { color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm, paddingTop: space.md, paddingBottom: space.md, paddingHorizontal: space.sm, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  row: { flexDirection: "row", alignItems: "center" },
  cell: { flex: 1, alignItems: "center", gap: space.xxs, paddingHorizontal: space.xs },
  label: { ...type.micro, color: colors.textTertiary },
  value: { ...type.metricSm },
  divider: { width: hairline, alignSelf: "stretch", backgroundColor: colors.separator },
  track: { height: 6, marginHorizontal: space.sm, borderRadius: radius.pill, backgroundColor: colors.surface3, overflow: "hidden" },
  fill: { flexDirection: "row", height: 6, gap: 3 },
});
