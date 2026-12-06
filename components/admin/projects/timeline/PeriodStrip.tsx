/**
 * Proje içi mini çizgi: dönemler tek satırda, genişliğe sığar (kaydırma yok).
 * Altta başlangıç, bugün ve bitiş tarihleri.
 */

import React, { useState } from "react";
import { LayoutChangeEvent, StyleSheet, Text, View } from "react-native";
import Svg, { Line } from "react-native-svg";

import { dayLabel, dayNum, todayNum } from "@/lib/admin/projectTimeline";
import type { Period } from "@/lib/api/admin/projectTimeline";
import { colors, space, textScale, type } from "@/theme";

import { PeriodLines } from "./PeriodLines";

const H = 30;

export function PeriodStrip({ periods }: { periods: Period[] }) {
  const [w, setW] = useState(0);
  if (!periods.length) return null;
  const from = Math.min(...periods.map((p) => dayNum(p.start_date)));
  const to = Math.max(...periods.map((p) => dayNum(p.end_date)));
  const total = Math.max(1, to - from + 1);
  const PAD = 12;
  const px = w > 0 ? Math.max(0.5, (w - PAD * 2) / total) : 1;
  const x = (d: number) => PAD + (d - from) * px;
  const today = todayNum();
  const todayIn = today >= from && today <= to;
  const first = periods.reduce((m, p) => (p.start_date < m ? p.start_date : m), periods[0].start_date);
  const last = periods.reduce((m, p) => (p.end_date > m ? p.end_date : m), periods[0].end_date);
  return (
    <View onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} accessible accessibilityLabel={`Tarih çizgisi: ${dayLabel(first, true)} ile ${dayLabel(last, true)} arası, ${periods.length} kalem`}>
      {w > 0 ? (
        <Svg width={w} height={H}>
          <PeriodLines periods={periods} x={x} cy={H / 2} px={px} />
          {todayIn ? <Line x1={x(today) + px / 2} x2={x(today) + px / 2} y1={1} y2={H - 1} stroke={colors.danger} strokeWidth={1.5} /> : null}
        </Svg>
      ) : (
        <View style={{ height: H }} />
      )}
      <View style={styles.ends}>
        <Text style={styles.end} {...textScale.badge}>{dayLabel(first, true)}</Text>
        {todayIn ? <Text style={[styles.end, { color: colors.danger }]} {...textScale.badge}>Bugün</Text> : null}
        <Text style={styles.end} {...textScale.badge}>{dayLabel(last, true)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ends: { flexDirection: "row", justifyContent: "space-between", marginTop: space.xxs },
  end: { ...type.nano, color: colors.textTertiary },
});
