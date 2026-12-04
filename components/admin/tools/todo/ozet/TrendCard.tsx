/**
 * SON 14 GÜN — tamamlama trendi: tek animasyonlu alan grafiği (soldan çizilir,
 * dokununca günün sayısı), üstte toplam ve önceki 14 güne göre değişim.
 */

import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { AreaChart } from "@/components/admin/tools/charts/AreaChart";
import { CountNumber } from "@/components/admin/tools/charts/CountText";
import { Delta } from "@/components/admin/tools/ToolKit";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import type { TrendDay } from "../stats";

export function TrendCard({ days, total, previous }: { days: TrendDay[]; total: number; previous: number }) {
  const [selected, setSelected] = useState<number | null>(null);
  const idx = selected ?? days.length - 1;
  const delta = previous > 0 ? ((total - previous) / previous) * 100 : null;
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.flex}>
          <Text style={styles.title} {...textScale.dense}>
            Tamamlama trendi
          </Text>
          <Text style={styles.sub} numberOfLines={1} {...textScale.dense}>
            Son 14 gün
          </Text>
        </View>
        <View style={styles.right}>
          <CountNumber value={total} suffix=" iş" style={styles.total} />
          {delta != null ? <Delta value={delta} text={`%${Math.abs(Math.round(delta))}`} /> : <Text style={styles.sub} {...textScale.dense}>önceki dönem yok</Text>}
        </View>
      </View>
      {total === 0 ? (
        <Text style={styles.hint} {...textScale.long}>
          İşleri tamamladıkça grafik dolacak. Her gün küçük bir tik yeter.
        </Text>
      ) : null}
      <AreaChart
        labels={days.map((d) => d.label)}
        tipTitles={days.map((d) => d.title)}
        series={[{ key: "biten", label: "Tamamlanan", color: colors.win, values: days.map((d) => d.count) }]}
        selected={idx}
        onSelect={setSelected}
        replayKey="trend"
        height={150}
        integerAxis
        leftPad={30}
        format={(v) => `${v} iş`}
        axisFormat={(v) => String(Math.round(v))}
        accessibilityLabel="Son 14 günde günlük tamamlanan iş sayısı; bir güne dokunarak sayısını görün"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: space.sm, padding: space.lg, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  head: { flexDirection: "row", alignItems: "center", gap: space.md },
  title: { ...type.h3, color: colors.textPrimary },
  sub: { ...type.caption, color: colors.textSecondary },
  right: { alignItems: "flex-end", gap: space.xxs },
  total: { ...type.metricSm, color: colors.textPrimary },
  hint: { ...type.caption, color: colors.textSecondary },
});
