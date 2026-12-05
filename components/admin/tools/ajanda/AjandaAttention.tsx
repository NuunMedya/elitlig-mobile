/**
 * DİKKAT ŞERİDİ — bugünün çakışan etkinlikleri, bugün son günü olan
 * Yapılacaklar ve hatırlatması olduğu halde bildirimi kapalı etkinlikler.
 * Her satır tek dokunuşla ilgili yeri açar; hiçbiri yoksa yer kaplamaz.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { Touchable } from "@/components/ui";
import type { AgendaOccurrence } from "@/lib/api/admin/tools";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { itemsOnDay } from "../agendaUtils";
import { isTimed } from "./ajandaStats";

type IconName = keyof typeof Ionicons.glyphMap;

interface Row {
  key: string;
  icon: IconName;
  tint: string;
  soft: string;
  title: string;
  sub: string;
  onPress: () => void;
}

/** Bugün zamanı kesişen ilk iki saatli etkinlik (bitişi olmayanlar kıyaslanmaz). */
export function findConflict(items: AgendaOccurrence[], now: Date): [AgendaOccurrence, AgendaOccurrence] | null {
  const timed = itemsOnDay(items, now).filter((item) => isTimed(item) && item.occurrence_end);
  for (let i = 0; i < timed.length; i += 1) {
    for (let j = i + 1; j < timed.length; j += 1) {
      const a = timed[i];
      const b = timed[j];
      if (new Date(a.occurrence_start) < new Date(b.occurrence_end!) && new Date(b.occurrence_start) < new Date(a.occurrence_end!)) return [a, b];
    }
  }
  return null;
}

export function AjandaAttention({
  todayItems,
  notify,
  now,
  onOpen,
  onTodos,
  onEnableNotify,
}: {
  todayItems: AgendaOccurrence[];
  notify: boolean;
  now: Date;
  onOpen: (item: AgendaOccurrence) => void;
  onTodos: () => void;
  onEnableNotify: () => void;
}) {
  const rows: Row[] = [];
  const conflict = findConflict(todayItems, now);
  if (conflict) {
    rows.push({
      key: "conflict",
      icon: "git-compare-outline",
      tint: colors.danger,
      soft: colors.dangerDim,
      title: "Bugün çakışan etkinlik var",
      sub: `${conflict[0].title} ve ${conflict[1].title}`,
      onPress: () => onOpen(conflict[0]),
    });
  }
  const dueTodos = todayItems.filter((item) => item.source === "todo" && new Date(item.occurrence_start).getTime() >= new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime());
  if (dueTodos.length) {
    rows.push({
      key: "todos",
      icon: "checkbox-outline",
      tint: colors.warn,
      soft: colors.warnDim,
      title: `Bugün son günü olan ${dueTodos.length} iş`,
      sub: dueTodos[0].title,
      onPress: onTodos,
    });
  }
  const reminders = todayItems.filter((item) => item.source === "event" && item.remind_minutes != null && new Date(item.occurrence_start) > now);
  if (!notify && reminders.length) {
    rows.push({
      key: "notify",
      icon: "notifications-off-outline",
      tint: colors.brandAccent,
      soft: colors.brandDim,
      title: `${reminders.length} hatırlatma için bildirim kapalı`,
      sub: "Dokun: bu telefona bildirim olarak gelsin",
      onPress: onEnableNotify,
    });
  }
  if (!rows.length) return null;
  return (
    <View style={[styles.card, conflict ? styles.cardAlert : null]}>
      {rows.map((row, index) => (
        <Touchable key={row.key} feedback="row" haptic="selection" onPress={row.onPress} style={[styles.row, index > 0 ? styles.rowDivided : null]} accessibilityRole="button" accessibilityLabel={`${row.title}. ${row.sub}`}>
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
  cardAlert: { borderColor: colors.danger },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 60, paddingHorizontal: space.lg, paddingVertical: space.sm },
  rowDivided: { borderTopWidth: hairline, borderTopColor: colors.separator },
  icon: { width: 36, height: 36, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  title: { ...type.h3, color: colors.textPrimary },
  sub: { ...type.caption, color: colors.textSecondary },
});
