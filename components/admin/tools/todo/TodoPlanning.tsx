/**
 * KART AYRINTISI — hatırlatma, tekrar ve etkinlik geçmişi (web
 * todos/TodoPlanning.js karşılığı).
 *
 * Hatırlatma: kartın sahibi ya da içeriği düzenleyebilen kişi kurar; o anda
 * kartın sahibine bildirim gider. Tekrar: not / hatırlatma / görev kartında,
 * içeriği düzenleyebilen kişi ayarlar; kart tamamlanınca sonraki kart açılır.
 * Geçmiş: kim neyi ne zaman değiştirdi (kartı görebilen herkes görür).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { FieldLabel } from "@/components/admin";
import { Chip, ChipGroup, Touchable } from "@/components/ui";
import { getTodoActivity, todoKeys, type TodoPatch, type TodoRepeatEvery, type TodoTask } from "@/lib/api/todos";
import { colors, hairline, space, textScale, type } from "@/theme";

import { formatDue } from "./boardUtils";

export const REPEAT_OPTIONS: { key: "" | TodoRepeatEvery; label: string }[] = [
  { key: "", label: "Tekrar yok" },
  { key: "day", label: "Her gün" },
  { key: "weekday", label: "Hafta içi" },
  { key: "week", label: "Her hafta" },
  { key: "month", label: "Her ay" },
];

const REPEATABLE = ["note", "reminder", "task"];

/** Hızlı hatırlatma seçenekleri (geçmişte kalanlar çıkarılır). */
export function reminderPresets(task: Pick<TodoTask, "dueAt">, now = new Date()): { key: string; label: string; at: string }[] {
  const inHour = new Date(now.getTime() + 60 * 60 * 1000);
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 0, 0, 0);
  const list = [
    { key: "hour", label: "1 saat sonra", at: inHour },
    { key: "tomorrow", label: "Yarın 09:00", at: tomorrow },
  ];
  if (task.dueAt) {
    const due = new Date(task.dueAt);
    const before = due.getHours() === 23 && due.getMinutes() === 59
      ? new Date(due.getFullYear(), due.getMonth(), due.getDate(), 9, 0, 0, 0)
      : new Date(due.getTime() - 60 * 60 * 1000);
    if (before.getTime() > now.getTime()) list.push({ key: "due", label: "Son günden önce", at: before });
  }
  return list.map((entry) => ({ ...entry, at: entry.at.toISOString() }));
}

const ago = (iso: string | null) => {
  if (!iso) return "";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};

export function TodoPlanning({ task, busy, onPatch }: { task: TodoTask; busy: boolean; onPatch: (payload: TodoPatch) => void }) {
  const canRemind = Boolean(task.permissions?.canRemind ?? (task.permissions?.isOwner || task.permissions?.canEdit));
  const canRepeat = Boolean(task.permissions?.canRepeat ?? task.permissions?.canEdit) && REPEATABLE.includes(task.kind);
  if (!canRemind && !canRepeat && !task.remindAt && !task.repeat) return null;
  const repeatKey = task.repeat?.every ?? "";
  return (
    <View style={styles.block}>
      {canRemind || task.remindAt ? (
        <>
          <FieldLabel label="Hatırlatma" />
          {task.remindAt ? (
            <Text style={styles.now} {...textScale.dense}>
              <Ionicons name="alarm-outline" size={14} color={colors.accentText} /> {formatDue(task.remindAt) || ago(task.remindAt)}
            </Text>
          ) : null}
          {canRemind ? (
            <ChipGroup scrollable contentPadding={0}>
              {reminderPresets(task).map((preset) => (
                <Chip key={preset.key} label={preset.label} icon="alarm-outline" size="sm" disabled={busy} onPress={() => onPatch({ remind_at: preset.at })} />
              ))}
              {task.remindAt ? <Chip label="Kaldır" icon="close" size="sm" disabled={busy} onPress={() => onPatch({ remind_at: null })} /> : null}
            </ChipGroup>
          ) : null}
        </>
      ) : null}
      {canRepeat ? (
        <>
          <FieldLabel label="Tekrar" />
          <ChipGroup scrollable contentPadding={0}>
            {REPEAT_OPTIONS.map((option) => (
              <Chip
                key={option.key || "none"}
                label={option.label}
                size="sm"
                selected={repeatKey === option.key}
                disabled={busy}
                onPress={() => option.key !== repeatKey && onPatch({ repeat: option.key ? { every: option.key } : null })}
              />
            ))}
          </ChipGroup>
          {task.repeat ? (
            <Text style={styles.muted} {...textScale.dense}>
              Tamamlayınca sonraki kart kendiliğinden açılır.
            </Text>
          ) : null}
        </>
      ) : task.repeat ? (
        <Text style={styles.muted} {...textScale.dense}>
          Tekrar: {task.repeat.label}
        </Text>
      ) : null}
    </View>
  );
}

export function TodoActivity({ task }: { task: TodoTask }) {
  const [open, setOpen] = useState(false);
  const query = useQuery({ queryKey: todoKeys.activity(task.id), queryFn: () => getTodoActivity(task.id), enabled: open, staleTime: 10_000 });
  const items = query.data ?? [];
  return (
    <View style={styles.block}>
      <Touchable
        feedback="row"
        onPress={() => setOpen((value) => !value)}
        style={styles.toggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel="Geçmiş"
      >
        <Ionicons name="time-outline" size={16} color={colors.textSecondary} />
        <Text style={styles.toggleText} {...textScale.dense}>
          Geçmiş
        </Text>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={16} color={colors.textTertiary} />
      </Touchable>
      {open ? (
        query.isLoading ? (
          <Text style={styles.muted}>Yükleniyor…</Text>
        ) : query.isError ? (
          <Text style={styles.muted}>Geçmiş yüklenemedi.</Text>
        ) : items.length ? (
          <View style={styles.list}>
            {items.map((entry) => (
              <View key={entry.id} style={styles.row}>
                <View style={styles.dot} />
                <Text style={styles.rowText} {...textScale.long}>
                  {entry.text}
                  <Text style={styles.muted}>{entry.at ? `  ·  ${ago(entry.at)}` : ""}</Text>
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.muted}>Henüz kayıt yok.</Text>
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: space.sm },
  now: { ...type.labelSm, color: colors.accentText },
  muted: { ...type.caption, color: colors.textTertiary },
  toggle: { flexDirection: "row", alignItems: "center", gap: space.xs, minHeight: 44 },
  toggleText: { ...type.labelSm, color: colors.textSecondary, flex: 1 },
  list: { gap: space.sm, borderLeftWidth: hairline, borderLeftColor: colors.separator, paddingLeft: space.md },
  row: { flexDirection: "row", gap: space.sm, alignItems: "flex-start" },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 7, marginLeft: -space.md - 3, backgroundColor: colors.brandAccent },
  rowText: { ...type.bodySm, color: colors.textPrimary, flex: 1 },
});
