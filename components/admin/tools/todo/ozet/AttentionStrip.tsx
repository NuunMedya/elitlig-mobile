/**
 * DİKKAT ŞERİDİ — gecikmiş işler, bugün son günü olanlar ve bana atanan yeni
 * görevler. Her satır tek dokunuşla ilgili listeyi açar; hiçbiri yoksa yer kaplamaz.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { Touchable } from "@/components/ui";
import type { TodoTask } from "@/lib/api/todos";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { dueOf, isLate } from "../boardUtils";
import type { TodayStats } from "../stats";

type IconName = keyof typeof Ionicons.glyphMap;

interface Item {
  key: string;
  list: string;
  icon: IconName;
  tint: string;
  soft: string;
  title: string;
  sub: string;
}

const dayText = (iso: string | null) => {
  if (!iso) return "";
  const days = Math.round((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return days <= 0 ? "bugün" : `${days} gün`;
};

export function AttentionStrip({ stats, items, fresh, onList }: { stats: TodayStats; items: TodoTask[]; fresh: TodoTask[]; onList: (key: string) => void }) {
  const rows: Item[] = [];
  if (stats.late) {
    const oldest = items.filter((t) => isLate(t) && !(t.source === "assigned_by_me" && !t.permissions?.isOwner)).sort((a, b) => new Date(dueOf(a) || 0).getTime() - new Date(dueOf(b) || 0).getTime())[0];
    rows.push({
      key: "late",
      list: "late",
      icon: "alert-circle",
      tint: colors.danger,
      soft: colors.dangerDim,
      title: `${stats.late} gecikmiş iş`,
      sub: oldest ? `En eskisi: ${oldest.title} (${dayText(dueOf(oldest))})` : "Son tarihi geçmiş işler",
    });
  }
  if (stats.dueToday) {
    rows.push({ key: "today", list: "today", icon: "time", tint: colors.warn, soft: colors.warnDim, title: `Bugün son günü olan ${stats.dueToday} iş`, sub: "Gün bitmeden tamamla ya da ertele" });
  }
  if (fresh.length) {
    const first = fresh[0];
    rows.push({
      key: "new",
      list: "assigned_to_me",
      icon: "file-tray",
      tint: colors.brandAccent,
      soft: colors.brandDim,
      title: `Sana atanan ${fresh.length} yeni görev`,
      sub: `${first.assignedBy?.name ? `${first.assignedBy.name}: ` : ""}${first.title}`,
    });
  }
  if (!rows.length) return null;
  return (
    <View style={[styles.card, stats.late ? styles.cardLate : null]}>
      {rows.map((row, index) => (
        <Touchable
          key={row.key}
          feedback="row"
          haptic="selection"
          onPress={() => onList(row.list)}
          style={[styles.row, index > 0 ? styles.rowDivided : null]}
          accessibilityRole="button"
          accessibilityLabel={`${row.title}. ${row.sub}`}
        >
          <View style={[styles.icon, { backgroundColor: row.soft }]}>
            <Ionicons name={row.icon} size={18} color={row.tint} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.title} numberOfLines={1} {...textScale.dense}>
              {row.title}
            </Text>
            <Text style={styles.sub} numberOfLines={1} {...textScale.dense}>
              {row.sub}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
        </Touchable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: space.xxs },
  card: { borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border, overflow: "hidden" },
  cardLate: { borderColor: colors.danger },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 60, paddingHorizontal: space.lg, paddingVertical: space.sm },
  rowDivided: { borderTopWidth: hairline, borderTopColor: colors.separator },
  icon: { width: 36, height: 36, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  title: { ...type.h3, color: colors.textPrimary },
  sub: { ...type.caption, color: colors.textSecondary },
});
