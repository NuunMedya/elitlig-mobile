/**
 * PLAN — önümüzdeki 14 günün şeridi (haftanın günü, ayın günü, o günün iş
 * yükü çubuğu) + seçilen günün işleri. "Gecikmiş" ve "Tarihsiz" şeridin
 * başında/sonunda ayrı hücrelerdir. Çubuklar soldan değil aşağıdan yukarı
 * büyür; bir güne dokununca altındaki liste o günü gösterir.
 */

import React, { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { useDraw } from "@/components/admin/tools/charts/motion";
import { EmptyState, Touchable } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import type { TodoTask } from "@/lib/api/todos";
import { colors, hairline, radius, space, textScale, type, upperTR } from "@/theme";

import { dueOf, isDelegated, isLate, sortRows, startOfDay } from "./boardUtils";

const APP = TOOL_APPS.gorevler;
const DAY = 24 * 60 * 60 * 1000;
const SPAN = 14;
const BAR = 30;

interface Cell {
  key: string;
  top: string;
  big: string;
  tasks: TodoTask[];
  tone?: "danger";
}

export function TodoPlan({ items, renderRow, onAdd }: { items: TodoTask[]; renderRow: (task: TodoTask, index: number) => React.ReactNode; onAdd: () => void }) {
  const cells = useMemo<Cell[]>(() => {
    const open = items.filter((t) => t.status !== "done" && !isDelegated(t));
    const today = startOfDay(new Date());
    const out: Cell[] = [];
    const late = open.filter(isLate);
    if (late.length) out.push({ key: "late", top: "Gecik.", big: String(late.length), tasks: late, tone: "danger" });
    for (let i = 0; i < SPAN; i++) {
      const d = new Date(today.getTime() + i * DAY);
      d.setHours(12);
      const tasks = open.filter((t) => {
        if (isLate(t)) return false;
        const iso = dueOf(t);
        if (!iso) return false;
        return Math.round((startOfDay(new Date(iso)).getTime() - today.getTime()) / DAY) === i;
      });
      out.push({ key: `d${i}`, top: i === 0 ? "Bugün" : d.toLocaleDateString("tr-TR", { weekday: "short" }), big: String(d.getDate()), tasks });
    }
    out.push({ key: "none", top: "Tarihsiz", big: "∞", tasks: open.filter((t) => !dueOf(t)) });
    return out;
  }, [items]);

  const [picked, setPicked] = useState<string | null>(null);
  const selectedKey = picked && cells.some((c) => c.key === picked) ? picked : cells.find((c) => c.key === "d0")?.key || cells[0].key;
  const selected = cells.find((c) => c.key === selectedKey) ?? cells[0];
  const max = Math.max(1, ...cells.map((c) => c.tasks.length));
  const rows = useMemo(() => sortRows(selected.tasks, selected.key), [selected]);
  const heading = selected.key === "late" ? "Gecikmiş işler" : selected.key === "none" ? "Tarihsiz işler" : selected.key === "d0" ? "Bugün" : `${selected.top} ${selected.big}`;

  return (
    <View style={styles.wrap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip} style={styles.stripScroller}>
        {cells.map((cell) => (
          <DayCell key={cell.key} cell={cell} max={max} selected={cell.key === selectedKey} onPress={() => setPicked(cell.key)} />
        ))}
      </ScrollView>
      <View style={styles.heading}>
        <Text style={styles.headingText} {...textScale.dense}>
          {heading}
        </Text>
        <Text style={styles.headingCount} {...textScale.badge}>
          {rows.length} iş
        </Text>
      </View>
      {rows.length ? (
        <View style={styles.list}>{rows.map((task, index) => renderRow(task, index))}</View>
      ) : (
        <EmptyState
          variant="inline"
          icon="calendar-outline"
          title="Bu gün boş"
          body="Bu güne planlı iş yok. (+) ile ekleyip tarih seçebilirsin."
          action={{ label: "İş ekle", onPress: onAdd }}
        />
      )}
    </View>
  );
}

function DayCell({ cell, max, selected, onPress }: { cell: Cell; max: number; selected: boolean; onPress: () => void }) {
  const p = useDraw(cell.key, 80, 700);
  const count = cell.tasks.length;
  const danger = cell.tone === "danger";
  const fg = selected ? APP.onAccent : danger ? colors.danger : colors.textPrimary;
  const bar = selected ? APP.onAccent : danger ? colors.danger : APP.accent;
  return (
    <Touchable
      feedback="chip"
      haptic="selection"
      onPress={onPress}
      style={[styles.cell, selected ? { backgroundColor: APP.accent, borderColor: APP.accent } : null]}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${cell.top} ${cell.big}: ${count} iş`}
    >
      <Text style={[styles.cellTop, { color: selected ? APP.onAccent : colors.textTertiary }]} numberOfLines={1} {...textScale.badge}>
        {upperTR(cell.top)}
      </Text>
      <Text style={[styles.cellBig, { color: fg }]} {...textScale.badge}>
        {cell.big}
      </Text>
      <View style={styles.barTrack}>
        <View style={{ height: Math.max(count ? 4 : 2, (count / max) * BAR * p), width: 6, borderRadius: radius.pill, backgroundColor: count ? bar : colors.border }} />
      </View>
      <Text style={[styles.cellCount, { color: selected ? APP.onAccent : colors.textSecondary }]} {...textScale.badge}>
        {count || ""}
      </Text>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  stripScroller: { flexGrow: 0 },
  strip: { flexDirection: "row", gap: space.sm },
  cell: {
    width: 58,
    alignItems: "center",
    gap: space.xxs,
    paddingVertical: space.sm,
    borderRadius: radius.xl,
    borderWidth: hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface1,
  },
  cellTop: { ...type.nano },
  cellBig: { ...type.metricSm },
  barTrack: { height: BAR, justifyContent: "flex-end" },
  cellCount: { ...type.numSmStrong, minHeight: 14 },
  heading: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" },
  headingText: { ...type.h2, color: colors.textPrimary },
  headingCount: { ...type.numSmStrong, color: colors.textTertiary },
  list: { gap: space.sm },
});
