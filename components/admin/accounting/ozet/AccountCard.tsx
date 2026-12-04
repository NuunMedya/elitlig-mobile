/**
 * HESAP KARTI — iki yerleşim:
 *   rail  Özet'in yatay rayı: ikon + ad, sayarak gelen bakiye, altta animasyonlu eğilim çizgisi.
 *   row   Hesaplar listesi: tam genişlik kart; bakiye, eğilim ve toplam içindeki pay çubuğu.
 *
 * Eğilim, hesap ekstresinin yürüyen bakiyesinden gelir (ekstre yoksa düz çizgi).
 * Renk hesabın kendi rengidir (yoksa marka rengi): kimlik taşıdığı için kabul edilir.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import React, { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { CountMoney } from "@/components/admin/accounting/charts/CountText";
import { sliceColor } from "@/components/admin/accounting/charts/Donut";
import { GrowBar, MiniTrend } from "@/components/admin/accounting/charts/MiniTrend";
import { Badge, Touchable, withAlpha } from "@/components/ui";
import { KIND_ICON, SCOPE_LABEL, accountStatement, compactMoney, money, type FinanceAccount } from "@/lib/api/admin/accounting";
import { colors, hairline, radius, space, textScale, type, upperTR } from "@/theme";

/** Hesabın kimlik rengi: kendi rengi, yoksa listedeki sırasına göre dilim rengi. */
export function accountTint(a: FinanceAccount, all: FinanceAccount[]): string {
  if (a.color) return a.color;
  const i = all.findIndex((x) => x.id === a.id);
  return sliceColor(i < 0 ? 0 : i);
}

export function useAccountSeries(id: number) {
  const q = useQuery({ queryKey: ["admin", "finance", "statement", id, "deck"], queryFn: () => accountStatement(id), staleTime: 60_000, retry: false });
  const series = useMemo(() => (q.data ? [q.data.opening, ...q.data.items.slice(-30).map((l) => l.balance)] : []), [q.data]);
  return { series, loading: q.isLoading };
}

export function AccountCard({
  account: a,
  layout,
  share,
  tint,
  onPress,
  replayKey = "",
}: {
  account: FinanceAccount;
  tint: string;
  layout: "rail" | "row";
  /** 0–1: toplam pozitif bakiye içindeki pay (yalnız `row`). */
  share?: number;
  onPress: () => void;
  replayKey?: string | number;
}) {
  const { series } = useAccountSeries(a.id);
  const [w, setW] = useState(0);
  const restricted = a.visibility === "restricted" || a.scope === "shared";
  const pending = a.pending && (a.pending.income || a.pending.expense) ? a.pending : null;
  const rail = layout === "rail";
  return (
    <Touchable
      feedback="card"
      onPress={onPress}
      style={[styles.card, rail ? styles.rail : styles.row]}
      accessibilityRole="button"
      accessibilityLabel={`${a.name}, ${SCOPE_LABEL[a.scope]}: ${money(a.balance)}`}
    >
      <LinearGradient colors={[withAlpha(tint, 0.2), withAlpha(tint, 0.03)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <View style={styles.head}>
        <View style={[styles.icon, { backgroundColor: tint }]}>
          <Ionicons name={KIND_ICON[a.kind] || "wallet-outline"} size={18} color={colors.onDark} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.name} numberOfLines={1} {...textScale.dense}>
            {a.name}
          </Text>
          <Text style={styles.scope} numberOfLines={1} {...textScale.badge}>
            {upperTR(SCOPE_LABEL[a.scope])}
            {a.city_name ? ` · ${a.city_name}` : ""}
          </Text>
        </View>
        {restricted && !rail ? <Badge label="Kısıtlı" icon="lock-closed-outline" tone="warn" size="xs" /> : null}
        {!rail ? <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} /> : null}
      </View>

      <CountMoney key={replayKey} value={a.balance} style={[styles.balance, a.balance < 0 ? { color: colors.danger } : null]} />

      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={styles.trend}>
        <MiniTrend values={series} color={tint} width={w} height={rail ? 34 : 40} replayKey={`${replayKey}-${series.length}`} />
      </View>

      {!rail && share != null ? <GrowBar ratio={share} color={tint} replayKey={replayKey} /> : null}

      <Text style={[styles.meta, pending ? { color: colors.warn } : null]} numberOfLines={1} {...textScale.badge}>
        {pending
          ? `Bekleyen ${pending.income ? `+${compactMoney(pending.income)}` : ""}${pending.income && pending.expense ? " / " : ""}${pending.expense ? `−${compactMoney(pending.expense)}` : ""}`
          : !rail && share != null
            ? `Toplamın %${Math.round(share * 100)}'i`
            : a.linked_method
              ? "Defterle bağlı"
              : "Doğrudan hareketler"}
      </Text>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: { gap: space.sm, padding: space.lg, borderRadius: radius.xxl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1, overflow: "hidden" },
  rail: { width: 210 },
  row: {},
  head: { flexDirection: "row", alignItems: "center", gap: space.md },
  icon: { width: 38, height: 38, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  name: { ...type.h3, color: colors.textPrimary },
  scope: { ...type.nano, color: colors.textSecondary },
  balance: { ...type.metric, color: colors.textPrimary },
  trend: { width: "100%" },
  meta: { ...type.micro, color: colors.textTertiary },
});
