/**
 * PROJE AYRINTISI — Genel bakış sahnesi: koyu zemin, sayarak dolan ilerleme
 * halkası, geri sayım, dört gösterge ve dikkat şeridi. Hero'daki her sayı ilgili
 * sekmeyi açar. "Hareketi azalt" açıksa son hâl doğrudan görünür.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { CountNumber } from "@/components/admin/tools/charts/CountText";
import { Ring } from "@/components/admin/tools/charts/Ring";
import { STAGE_TONE } from "@/components/admin/tools/ToolKit";
import { Aurora, Touchable } from "@/components/ui";
import { formatDate } from "@/lib/admin/format";
import { PROJECT_STATUS_META, dueLabel } from "@/lib/admin/projectUtils";
import { colors, hairline, radius, space, textScale, type, upperTR } from "@/theme";

import { useProject } from "../ProjectContext";

export function DetailHero() {
  const { data, stats, nav, project: p, canEdit, me } = useProject();
  const st = PROJECT_STATUS_META[p.status] || PROJECT_STATUS_META.active;
  const s = stats.steps;
  const openQuestions = data.questions.filter((q) => q.status === "open").length;
  const calls = stats.leads.due + stats.suppliers.due;
  const mine = me ? data.steps.filter((x) => x.assignee_id === me && x.status !== "done" && x.status !== "skipped").length : 0;
  const pct = s.progress / 100;
  const range = p.start_date || p.end_date ? `${p.start_date ? formatDate(p.start_date) : "…"} – ${p.end_date ? formatDate(p.end_date) : "…"}` : null;
  const end = p.end_date ? dueLabel(p.end_date) : null;

  const attention = [
    s.overdue ? { key: "late", icon: "alert-circle" as const, tint: colors.danger, soft: colors.dangerDim, title: `${s.overdue} geciken adım`, sub: "Süreç sekmesinde gecikenler", onPress: () => nav.go("surec") } : null,
    mine ? { key: "mine", icon: "person-circle" as const, tint: colors.brandAccent, soft: colors.brandDim, title: `Sana atanan ${mine} adım`, sub: "Açık işlerin", onPress: () => nav.go("surec") } : null,
    openQuestions ? { key: "q", icon: "help-circle" as const, tint: colors.warn, soft: colors.warnDim, title: `${openQuestions} yanıt bekleyen soru`, sub: "Cevaplar ekibin önünü açar", onPress: () => nav.go("sorular") } : null,
    calls ? { key: "calls", icon: "call" as const, tint: colors.warn, soft: colors.warnDim, title: `${calls} kişi aranacak`, sub: "Bugün ve geciken aramalar", onPress: () => nav.go("kisiler", { takip: true }) } : null,
  ].filter((x): x is NonNullable<typeof x> => Boolean(x));

  return (
    <View style={styles.gap}>
      <View style={styles.stage}>
        <LinearGradient colors={colors.gradientAdminStage} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
        <Aurora variant="stage" />
        <Text style={styles.overline} numberOfLines={1} {...textScale.badge}>
          {upperTR(`${st.label} · ilerleme`)}
        </Text>
        <View style={styles.head}>
          <Ring value={pct} size={108} stroke={12} color={pct >= 1 ? STAGE_TONE.win : p.color || STAGE_TONE.accent} track={colors.inkPill} replayKey={`detail-${p.id}`} accessibilityLabel={`Proje ilerlemesi yüzde ${s.progress}`}>
            <Text style={styles.ringValue} {...textScale.badge}>
              %{s.progress}
            </Text>
            <Text style={styles.ringLabel} {...textScale.badge}>
              {s.done}/{s.total}
            </Text>
          </Ring>
          <View style={styles.flex}>
            <Text style={styles.headline} numberOfLines={2} {...textScale.dense}>
              {s.total ? (s.progress >= 100 ? "Tüm adımlar tamam" : `${s.total - s.done} adım kaldı`) : "Süreci kur"}
            </Text>
            <Text style={styles.caption} numberOfLines={3} {...textScale.dense}>
              {[range, end ? `bitiş ${end}` : null, !canEdit ? "yalnız görüntüleme" : null].filter(Boolean).join(" · ") || "Tarih verilmedi"}
            </Text>
          </View>
        </View>
        <View style={styles.stats}>
          <HeroStat label="Geciken" value={s.overdue} color={s.overdue ? STAGE_TONE.danger : undefined} onPress={() => nav.go("surec")} />
          <HeroStat label="Bugün ara" value={calls} color={calls ? STAGE_TONE.warn : undefined} onPress={() => nav.go("kisiler", { takip: true })} divided />
          <HeroStat label="Açık soru" value={openQuestions} onPress={() => nav.go("sorular")} divided />
          <HeroStat label="Açık aday" value={stats.leads.open} color={STAGE_TONE.win} onPress={() => nav.go("kisiler")} divided />
        </View>
      </View>

      {attention.length ? (
        <View style={[styles.card, s.overdue ? styles.cardLate : null]}>
          {attention.map((row, index) => (
            <Touchable key={row.key} feedback="row" haptic="selection" onPress={row.onPress} style={[styles.row, index > 0 ? styles.rowDivided : null]} accessibilityRole="button" accessibilityLabel={`${row.title}. ${row.sub}`}>
              <View style={[styles.icon, { backgroundColor: row.soft }]}>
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
      ) : null}
    </View>
  );
}

function HeroStat({ label, value, color, onPress, divided }: { label: string; value: number; color?: string; onPress: () => void; divided?: boolean }) {
  return (
    <Touchable feedback="chip" haptic="selection" onPress={onPress} style={[styles.stat, divided ? styles.statDivided : null]} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`}>
      <CountNumber value={value} style={[styles.statValue, color ? { color } : null]} />
      <Text style={styles.statLabel} numberOfLines={1} {...textScale.badge}>
        {upperTR(label)}
      </Text>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.md },
  flex: { flex: 1, minWidth: 0, gap: space.xs },
  stage: { borderRadius: radius.xxl, overflow: "hidden", backgroundColor: colors.adminBar, padding: space.lg, gap: space.md, borderWidth: hairline, borderColor: colors.inkTileBorder },
  overline: { ...type.overline, color: colors.onDarkMuted },
  head: { flexDirection: "row", alignItems: "center", gap: space.lg },
  ringValue: { ...type.scoreLg, color: colors.onDark },
  ringLabel: { ...type.nano, color: colors.onDarkMuted, marginTop: space.xxs },
  headline: { ...type.h1, color: colors.onDark },
  caption: { ...type.bodySm, color: colors.onDarkMuted },
  stats: { flexDirection: "row", borderRadius: radius.lg, backgroundColor: colors.inkTile, borderWidth: hairline, borderColor: colors.inkTileBorder },
  stat: { flex: 1, alignItems: "center", gap: space.xxs, paddingVertical: space.md, paddingHorizontal: space.xs, minHeight: 64 },
  statDivided: { borderLeftWidth: hairline, borderLeftColor: colors.inkTileBorder },
  statValue: { ...type.metricSm, color: colors.onDark },
  statLabel: { ...type.micro, color: colors.onDarkMuted },
  card: { borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border, overflow: "hidden" },
  cardLate: { borderColor: colors.danger },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 60, paddingHorizontal: space.lg, paddingVertical: space.sm },
  rowDivided: { borderTopWidth: hairline, borderTopColor: colors.separator },
  icon: { width: 36, height: 36, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  rowTitle: { ...type.h3, color: colors.textPrimary },
  rowSub: { ...type.caption, color: colors.textSecondary },
});
