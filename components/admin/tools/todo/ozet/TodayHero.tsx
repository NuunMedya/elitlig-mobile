/**
 * BUGÜN SAHNESİ — koyu sahne: ilerleme halkası (bugün tamamlanan / toplam),
 * sayarak gelen dört sayı (Bugün · Gecikmiş · Bu hafta · Tamamlanan) ve tek
 * cümlelik durum. Sayılara dokununca ilgili akıllı liste açılır.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { CountNumber } from "@/components/admin/tools/charts/CountText";
import { Ring } from "@/components/admin/tools/charts/Ring";
import { STAGE_TONE } from "@/components/admin/tools/ToolKit";
import { Aurora, Touchable } from "@/components/ui";
import { colors, hairline, radius, space, textScale, type, upperTR } from "@/theme";

import type { TodayStats } from "../stats";

export function TodayHero({ stats, dateText, onList }: { stats: TodayStats; dateText: string; onList: (key: string) => void }) {
  const left = Math.max(0, stats.total - stats.done);
  const share = stats.total ? stats.done / stats.total : 0;
  const allDone = stats.total > 0 && left === 0;
  const headline = allDone ? "Bugünün hepsi tamam" : left > 0 ? `${left} iş seni bekliyor` : "Bugün planlı iş yok";
  const caption = allDone
    ? "Güzel gün. Yarına bakmak için Plan'a geç."
    : left > 0
      ? [stats.late ? `${stats.late} gecikmiş` : null, stats.high ? `${stats.high} önemli` : null].filter(Boolean).join(" · ") || "Sırayla tamamla; her tik halkayı doldurur."
      : "(+) ile ilk işini ekle.";
  const accent = allDone ? STAGE_TONE.win : STAGE_TONE.accent;

  return (
    <View style={styles.stage}>
      <LinearGradient colors={colors.gradientAdminStage} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <Aurora variant="stage" />
      <Text style={styles.overline} numberOfLines={1} {...textScale.badge}>
        {upperTR(`Bugün · ${dateText}`)}
      </Text>
      <View style={styles.head}>
        <Ring
          value={share}
          size={116}
          stroke={13}
          color={accent}
          track={colors.inkPill}
          replayKey="hero"
          accessibilityLabel={`Bugün ${stats.total} işin ${stats.done} tanesi tamamlandı`}
        >
          {allDone ? (
            <Ionicons name="checkmark" size={40} color={STAGE_TONE.win} />
          ) : (
            <>
              <Text style={styles.ringValue} {...textScale.badge}>
                {stats.done}
                <Text style={styles.ringTotal}>/{stats.total}</Text>
              </Text>
              <Text style={styles.ringLabel} {...textScale.badge}>
                TAMAMLANDI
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
        <Stat label="Bugün" value={stats.dueToday} onPress={() => onList("today")} />
        <Stat label="Gecikmiş" value={stats.late} color={stats.late ? STAGE_TONE.danger : undefined} onPress={() => onList("late")} divided />
        <Stat label="Bu hafta" value={stats.week} onPress={() => onList("week")} divided />
        <Stat label="Biten" value={stats.doneRecent} color={STAGE_TONE.win} onPress={() => onList("done")} divided />
      </View>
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
});
