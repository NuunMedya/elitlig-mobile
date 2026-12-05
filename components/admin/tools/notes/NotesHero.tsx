/**
 * NOT DEFTERİ GİRİŞ ÖZETİ — koyu sahne + dikkat şeridi.
 *
 * Sahne: açık görevlerin ilerleme halkası (metindeki `- [ ]` satırları ve liste
 * notlarının maddeleri), sayarak gelen dört sayı (Sabit · Bu hafta · Açık görev ·
 * Paylaşılan) ve son 14 günün düzenleme eğilimi. Sayılara dokununca ilgili akıllı
 * liste açılır. Dikkat şeridi: açık görevler, benimle paylaşılanlar, çöpteki
 * notlar ve son düzenlenen not; olmayan satır çizilmez.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { CountNumber } from "@/components/admin/tools/charts/CountText";
import { MiniTrend } from "@/components/admin/tools/charts/MiniTrend";
import { Ring } from "@/components/admin/tools/charts/Ring";
import { STAGE_TONE } from "@/components/admin/tools/ToolKit";
import { Aurora, Touchable } from "@/components/ui";
import type { ToolNote } from "@/lib/api/admin/tools";
import { colors, hairline, radius, space, textScale, type, upperTR } from "@/theme";

import { isMine, isShared, lastEdited, taskStats, type SmartList } from "./noteUtils";

const DAY = 86_400_000;

export interface NotesStats {
  total: number;
  pinned: number;
  recent: number;
  tasksOpen: number;
  tasksDone: number;
  notesWithTasks: number;
  shared: number;
  trash: number;
  /** Son 14 günde her gün düzenlenen not sayısı (eskiden yeniye). */
  trend: number[];
  latest: ToolNote | null;
}

export function notesStats(notes: ToolNote[], trashCount: number): NotesStats {
  const active = notes.filter((n) => !n.archived && !n.deleted_at);
  const now = Date.now();
  let tasksOpen = 0;
  let tasksDone = 0;
  let notesWithTasks = 0;
  for (const n of active) {
    const t = taskStats(n);
    tasksOpen += t.open;
    tasksDone += t.done;
    if (t.open > 0) notesWithTasks += 1;
  }
  const trend = new Array<number>(14).fill(0);
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  for (const n of active) {
    const age = Math.floor((today.getTime() - new Date(n.updatedAt || 0).getTime()) / DAY);
    if (age >= 0 && age < 14) trend[13 - age] += 1;
  }
  const latest = [...active].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))[0] ?? null;
  return {
    total: active.length,
    pinned: active.filter((n) => n.pinned).length,
    recent: active.filter((n) => now - new Date(n.updatedAt || 0).getTime() < 7 * DAY).length,
    tasksOpen,
    tasksDone,
    notesWithTasks,
    shared: active.filter((n) => !isMine(n)).length,
    trash: trashCount,
    trend,
    latest,
  };
}

export function NotesHero({ stats, dateText, onList }: { stats: NotesStats; dateText: string; onList: (key: SmartList) => void }) {
  const taskTotal = stats.tasksOpen + stats.tasksDone;
  const hasTasks = taskTotal > 0;
  const share = hasTasks ? stats.tasksDone / taskTotal : stats.total ? stats.recent / stats.total : 0;
  const allDone = hasTasks && stats.tasksOpen === 0;
  const headline = !stats.total ? "Henüz not yok" : allDone ? "Bütün görevler tamam" : hasTasks ? `${stats.tasksOpen} görev açık` : `${stats.total} not`;
  const caption = !stats.total
    ? "(+) ile ilk notunu saniyeler içinde yaz."
    : [`${stats.total} not`, stats.pinned ? `${stats.pinned} sabit` : null, stats.notesWithTasks ? `${stats.notesWithTasks} notta açık görev` : null, stats.shared ? `${stats.shared} paylaşılan` : null]
        .filter(Boolean)
        .join(" · ");
  const accent = allDone ? STAGE_TONE.win : STAGE_TONE.warn;
  const [trendWidth, setTrendWidth] = useState(0);
  const spark = useMemo(() => stats.trend, [stats.trend]);

  return (
    <View style={styles.stage}>
      <LinearGradient colors={colors.gradientAdminStage} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <Aurora variant="stage" />
      <Text style={styles.overline} numberOfLines={1} {...textScale.badge}>
        {upperTR(`Not defteri · ${dateText}`)}
      </Text>
      <View style={styles.head}>
        <Ring
          value={share}
          size={104}
          stroke={12}
          color={accent}
          track={colors.inkPill}
          replayKey="notes-hero"
          accessibilityLabel={hasTasks ? `${taskTotal} görevin ${stats.tasksDone} tanesi tamam` : `${stats.total} not`}
        >
          {allDone ? (
            <Ionicons name="checkmark" size={38} color={STAGE_TONE.win} />
          ) : hasTasks ? (
            <>
              <Text style={styles.ringValue} {...textScale.badge}>
                {stats.tasksDone}
                <Text style={styles.ringTotal}>/{taskTotal}</Text>
              </Text>
              <Text style={styles.ringLabel} {...textScale.badge}>
                GÖREV
              </Text>
            </>
          ) : (
            <>
              <CountNumber value={stats.total} style={styles.ringValue} />
              <Text style={styles.ringLabel} {...textScale.badge}>
                NOT
              </Text>
            </>
          )}
        </Ring>
        <View style={styles.flex}>
          <Text style={styles.headline} numberOfLines={2} {...textScale.dense}>
            {headline}
          </Text>
          <Text style={styles.caption} numberOfLines={3} {...textScale.dense}>
            {caption}
          </Text>
        </View>
      </View>
      <View style={styles.stats}>
        <Stat label="Sabit" value={stats.pinned} onPress={() => onList("pinned")} />
        <Stat label="Bu hafta" value={stats.recent} onPress={() => onList("recent")} divided />
        <Stat label="Açık görev" value={stats.tasksOpen} color={stats.tasksOpen ? STAGE_TONE.warn : undefined} onPress={() => onList("tasks")} divided />
        <Stat label="Paylaşılan" value={stats.shared} onPress={() => onList("shared")} divided />
      </View>
      {stats.total > 1 && spark.some((v) => v > 0) ? (
        <View style={styles.trend} onLayout={(e) => setTrendWidth(Math.round(e.nativeEvent.layout.width))} accessible accessibilityLabel={`Son 14 günde ${spark.reduce((a, b) => a + b, 0)} not düzenlendi`}>
          <Text style={styles.trendLabel} {...textScale.badge}>
            {upperTR("Son 14 gün")}
          </Text>
          <MiniTrend values={spark} color={accent} width={Math.max(0, trendWidth)} height={34} replayKey="notes-trend" />
        </View>
      ) : null}
    </View>
  );
}

function Stat({ label, value, color, onPress, divided }: { label: string; value: number; color?: string; onPress: () => void; divided?: boolean }) {
  return (
    <Touchable
      feedback="chip"
      haptic="selection"
      onPress={onPress}
      style={[styles.stat, divided ? styles.statDivided : null]}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
    >
      <CountNumber value={value} style={[styles.statValue, color ? { color } : null]} />
      <Text style={styles.statLabel} numberOfLines={1} {...textScale.badge}>
        {upperTR(label)}
      </Text>
    </Touchable>
  );
}

/* ═══════════════════════════ DİKKAT ŞERİDİ ═══════════════════════════ */

interface Row {
  key: string;
  icon: keyof typeof Ionicons.glyphMap;
  tint: string;
  soft: string;
  title: string;
  sub: string;
  onPress: () => void;
}

export function NotesAttention({ stats, onList, onOpen }: { stats: NotesStats; onList: (key: SmartList) => void; onOpen: (note: ToolNote) => void }) {
  const rows: Row[] = [];
  if (stats.tasksOpen) {
    rows.push({
      key: "tasks",
      icon: "checkbox",
      tint: colors.warn,
      soft: colors.warnDim,
      title: `${stats.notesWithTasks} notta ${stats.tasksOpen} açık görev`,
      sub: "Onay kutularını karttan tek dokunuşla işaretle",
      onPress: () => onList("tasks"),
    });
  }
  const sharedNew = stats.shared;
  if (sharedNew) {
    rows.push({ key: "shared", icon: "people", tint: colors.brandAccent, soft: colors.brandDim, title: `Seninle paylaşılan ${sharedNew} not`, sub: "Ekip arkadaşlarının notları", onPress: () => onList("shared") });
  }
  if (stats.trash) {
    rows.push({ key: "trash", icon: "trash", tint: colors.textSecondary, soft: colors.surface2, title: `Çöpte ${stats.trash} not`, sub: "30 gün içinde geri alabilirsin", onPress: () => onList("trash") });
  }
  if (stats.latest && !rows.length) {
    const note = stats.latest;
    rows.push({
      key: "latest",
      icon: "time",
      tint: colors.brandAccent,
      soft: colors.brandDim,
      title: note.title || "Başlıksız not",
      sub: `Son düzenlenen · ${lastEdited(note.updatedAt)}`,
      onPress: () => onOpen(note),
    });
  }
  if (!rows.length) return null;
  return (
    <View style={styles.card}>
      {rows.map((row, index) => (
        <Touchable
          key={row.key}
          feedback="row"
          haptic="selection"
          onPress={row.onPress}
          style={[styles.row, index > 0 ? styles.rowDivided : null]}
          accessibilityRole="button"
          accessibilityLabel={`${row.title}. ${row.sub}`}
        >
          <View style={[styles.rowIcon, { backgroundColor: row.soft }]}>
            <Ionicons name={row.icon} size={18} color={row.tint} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.rowTitle} numberOfLines={1} {...textScale.dense}>
              {row.title}
            </Text>
            <Text style={styles.rowSub} numberOfLines={1} {...textScale.dense}>
              {row.sub}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
        </Touchable>
      ))}
    </View>
  );
}

export { isShared };

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: space.xs },
  stage: { borderRadius: radius.xxl, overflow: "hidden", backgroundColor: colors.adminBar, padding: space.lg, gap: space.md, borderWidth: hairline, borderColor: colors.inkTileBorder },
  overline: { ...type.overline, color: colors.onDarkMuted },
  head: { flexDirection: "row", alignItems: "center", gap: space.lg },
  ringValue: { ...type.scoreLg, color: colors.onDark },
  ringTotal: { ...type.metricSm, color: colors.onDarkMuted },
  ringLabel: { ...type.nano, color: colors.onDarkMuted, marginTop: space.xxs },
  headline: { ...type.h1, color: colors.onDark },
  caption: { ...type.bodySm, color: colors.onDarkMuted },
  stats: { flexDirection: "row", borderRadius: radius.lg, backgroundColor: colors.inkTile, borderWidth: hairline, borderColor: colors.inkTileBorder },
  stat: { flex: 1, alignItems: "center", gap: space.xxs, paddingVertical: space.md, paddingHorizontal: space.xs },
  statDivided: { borderLeftWidth: hairline, borderLeftColor: colors.inkTileBorder },
  statValue: { ...type.metricSm, color: colors.onDark },
  statLabel: { ...type.micro, color: colors.onDarkMuted },
  trend: { gap: space.xs },
  trendLabel: { ...type.overline, color: colors.onDarkMuted },
  card: { borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 60, paddingHorizontal: space.lg, paddingVertical: space.sm },
  rowDivided: { borderTopWidth: hairline, borderTopColor: colors.separator },
  rowIcon: { width: 36, height: 36, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  rowTitle: { ...type.h3, color: colors.textPrimary },
  rowSub: { ...type.caption, color: colors.textSecondary },
});
