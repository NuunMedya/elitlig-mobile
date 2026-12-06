/**
 * PROJELER GİRİŞİ — koyu sahne (Hero), dikkat şeridi ve animasyonlu portföy
 * grafikleri. Muhasebe Özet ve Yapılacaklar Bugün ile aynı dil: halka sayarak
 * dolar, sayılar sayarak gelir, çubuklar soldan büyür; "hareketi azalt" açıksa
 * doğrudan son hâl.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { CountNumber } from "@/components/admin/tools/charts/CountText";
import { Donut, sliceColor } from "@/components/admin/tools/charts/Donut";
import { GrowBar } from "@/components/admin/tools/charts/MiniTrend";
import { Ring } from "@/components/admin/tools/charts/Ring";
import { STAGE_TONE } from "@/components/admin/tools/ToolKit";
import { Aurora, HelpTip, Touchable, withAlpha } from "@/components/ui";
import { GLOSSARY } from "@/lib/admin/projectGlossary";
import { formatMoney } from "@/lib/admin/format";
import { PROJECT_STATUSES, PROJECT_STATUS_META } from "@/lib/admin/projectUtils";
import type { Project } from "@/lib/api/admin/projects";
import { colors, fonts, hairline, radius, space, textScale, type, upperTR } from "@/theme";

import { SectionTitle, SoftCard } from "./HomeKit";
import type { PortfolioStats } from "./portfolioStats";

type IconName = keyof typeof Ionicons.glyphMap;

/* --------------------------------- Hero --------------------------------- */

export function ListHero({ stats, onStat }: { stats: PortfolioStats; onStat: (key: "active" | "overdue" | "ending" | "leads") => void }) {
  const pct = Math.round(stats.share * 100);
  const headline = stats.active ? `${stats.active} aktif proje` : stats.live.length ? "Aktif proje yok" : "İlk projeni aç";
  const caption = stats.overdue
    ? `${stats.overdue} adım gecikti${stats.calls ? ` · ${stats.calls} kişi aranacak` : ""}`
    : stats.stepsTotal
      ? `${stats.stepsDone}/${stats.stepsTotal} adım tamam${stats.won ? ` · kazanılan ${formatMoney(stats.won, true)}` : ""}`
      : "(+) ile yeni proje başlat; şablon aşamaları hazır gelir.";
  return (
    <View style={styles.stage}>
      <LinearGradient colors={colors.gradientAdminStage} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <LinearGradient colors={[withAlpha(colors.brand, 0.42), withAlpha(colors.brand, 0)]} start={{ x: 1, y: 0 }} end={{ x: 0.2, y: 0.8 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <Aurora variant="stage" />
      <View style={styles.topLine} pointerEvents="none" />
      <View style={styles.overlineRow}>
        <Text style={styles.overline} numberOfLines={1} {...textScale.badge}>
          {upperTR("Portföy ilerlemesi")}
        </Text>
        <HelpTip term={GLOSSARY.portfolio.term} body={GLOSSARY.portfolio.body} accent={colors.tileTones.violet[0]} onAccent={colors.onDark} style={styles.heroHelp} />
      </View>
      <View style={styles.head}>
        <Ring value={stats.share} size={108} stroke={12} color={stats.share >= 1 ? STAGE_TONE.win : STAGE_TONE.accent} track={colors.inkPill} replayKey="list-hero" accessibilityLabel={`Portföy ilerlemesi yüzde ${pct}`}>
          <Text style={styles.ringValue} {...textScale.badge}>
            %{pct}
          </Text>
          <Text style={styles.ringLabel} {...textScale.badge}>
            ADIM
          </Text>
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
        <HeroStat icon="flash-outline" label="Aktif" value={stats.active} onPress={() => onStat("active")} />
        <HeroStat icon="alert-circle-outline" label="Geciken" value={stats.overdue} color={stats.overdue ? STAGE_TONE.danger : undefined} onPress={() => onStat("overdue")} divided />
        <HeroStat icon="calendar-outline" label="Bu hafta" value={stats.endingWeek} onPress={() => onStat("ending")} divided />
        <HeroStat icon="people-outline" label="Açık aday" value={stats.openLeads} color={STAGE_TONE.win} onPress={() => onStat("leads")} divided />
      </View>
    </View>
  );
}

function HeroStat({ icon, label, value, color, onPress, divided }: { icon: IconName; label: string; value: number; color?: string; onPress: () => void; divided?: boolean }) {
  return (
    <Touchable feedback="chip" haptic="selection" onPress={onPress} style={[styles.stat, divided ? styles.statDivided : null]} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`}>
      <CountNumber value={value} style={[styles.statValue, color ? { color } : null]} />
      <View style={styles.statLabelRow}>
        <Ionicons name={icon} size={11} color={color ?? colors.onDarkMuted} />
        <Text style={styles.statLabel} numberOfLines={1} {...textScale.badge}>
          {upperTR(label)}
        </Text>
      </View>
    </Touchable>
  );
}

/* ----------------------------- dikkat şeridi ----------------------------- */

interface Row {
  key: string;
  icon: IconName;
  tint: string;
  soft: string;
  title: string;
  sub: string;
  onPress: () => void;
}

export function ListAttention({
  stats,
  questions,
  onProject,
  onFollow,
}: {
  stats: PortfolioStats;
  /** Takip verisinden yanıt bekleyen soru sayısı (yoksa projelerden toplanır). */
  questions: number | null;
  onProject: (id: number, extra?: Record<string, string>) => void;
  onFollow: () => void;
}) {
  const rows: Row[] = [];
  if (stats.overdue) {
    const top = stats.overdueProjects[0];
    rows.push({
      key: "late",
      icon: "alert-circle",
      tint: colors.danger,
      soft: colors.dangerDim,
      title: `${stats.overdue} geciken adım · ${stats.overdueProjects.length} projede`,
      sub: top ? `En çok: ${top.name} (${top.stats?.steps?.overdue})` : "Tarihi geçmiş adımlar",
      onPress: () => (top ? onProject(top.id, { sekme: "surec" }) : onFollow()),
    });
  }
  if (stats.mine) {
    rows.push({ key: "mine", icon: "person-circle", tint: colors.brandAccent, soft: colors.brandDim, title: `Sana atanan ${stats.mine} adım`, sub: stats.mineProjects.slice(0, 2).map((p) => p.name).join(" · "), onPress: onFollow });
  }
  const q = questions ?? stats.openQuestions;
  if (q) {
    rows.push({ key: "q", icon: "help-circle", tint: colors.warn, soft: colors.warnDim, title: `${q} yanıt bekleyen soru`, sub: "Cevaplar ekibin önünü açar", onPress: onFollow });
  }
  if (stats.calls) {
    rows.push({ key: "calls", icon: "call", tint: colors.warn, soft: colors.warnDim, title: `${stats.calls} kişi aranacak`, sub: "Bugün ve geciken aramalar", onPress: onFollow });
  }
  if (!rows.length) return null;
  return (
    <View style={styles.attention}>
      <SectionTitle icon="flash" title="Dikkat gerekenler" count={rows.length} />
      <SoftCard padded={false} tint={stats.overdue ? colors.danger : undefined}>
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
          <View style={[styles.icon, { backgroundColor: row.soft }]}>
            <Ionicons name={row.icon} size={18} color={row.tint} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.rowTitle} numberOfLines={1} {...textScale.dense}>
              {row.title}
            </Text>
            {row.sub ? (
              <Text style={styles.rowSub} numberOfLines={1} {...textScale.dense}>
                {row.sub}
              </Text>
            ) : null}
          </View>
          <View style={styles.chev}>
            <Ionicons name="chevron-forward" size={14} color={colors.textSecondary} />
          </View>
        </Touchable>
      ))}
      </SoftCard>
    </View>
  );
}

/* -------------------------------- grafikler -------------------------------- */

/** Durum dağılımı (açılan halka) + en çok dikkat isteyen projelerin ilerleme çubukları. */
export function PortfolioCharts({ stats, onProject }: { stats: PortfolioStats; onProject: (id: number) => void }) {
  const [selected, setSelected] = useState<number | null>(null);
  const slices = PROJECT_STATUSES.map((k) => ({ key: k, name: PROJECT_STATUS_META[k].label, value: stats.byStatus[k] || 0 })).filter((s) => s.value > 0);
  if (!stats.live.length) return null;
  const sel = selected != null ? slices[selected] : null;
  const ranked = [...stats.live]
    .filter((p) => p.status !== "cancelled")
    .sort((a, b) => (b.stats?.steps?.overdue || 0) - (a.stats?.steps?.overdue || 0) || (a.stats?.steps?.progress || 0) - (b.stats?.steps?.progress || 0))
    .slice(0, 6);
  return (
    <SoftCard>
      <SectionTitle icon="pie-chart" title="Durum ve ilerleme" />
      <Text style={styles.rowSub} numberOfLines={1} {...textScale.dense}>
        {stats.live.length} proje · halkaya dokunarak durum seç
      </Text>
      <View style={styles.donutRow}>
        <Donut slices={slices} selected={selected} onSelect={(i) => setSelected(selected === i ? null : i)} centerTop={sel ? sel.name : "Proje"} centerBottom={String(sel ? sel.value : stats.live.length)} replayKey={`donut-${stats.live.length}`} size={150} stroke={20} />
        <View style={styles.legend}>
          {slices.map((s, i) => (
            <Touchable key={s.key} feedback="chip" haptic="selection" onPress={() => setSelected(selected === i ? null : i)} style={styles.legendRow} accessibilityRole="button" accessibilityLabel={`${s.name}: ${s.value}`}>
              <View style={[styles.swatch, { backgroundColor: sliceColor(i) }]} />
              <Text style={[styles.legendText, selected === i ? styles.legendOn : null]} numberOfLines={1} {...textScale.dense}>
                {s.name}
              </Text>
              <Text style={styles.legendNum} {...textScale.badge}>
                {s.value}
              </Text>
            </Touchable>
          ))}
        </View>
      </View>
      <View style={styles.bars}>
        {ranked.map((p, i) => {
          const steps = p.stats?.steps;
          const progress = (steps?.progress || 0) / 100;
          return (
            <Touchable key={p.id} feedback="row" haptic="selection" onPress={() => onProject(p.id)} style={styles.barRow} accessibilityRole="button" accessibilityLabel={`${p.name}: yüzde ${steps?.progress || 0}`}>
              <View style={styles.barHead}>
                <View style={[styles.barDot, { backgroundColor: p.color || colors.brand }]} />
                <Text style={styles.barName} numberOfLines={1} {...textScale.dense}>
                  {p.name}
                </Text>
                {steps?.overdue ? (
                  <Text style={styles.barLate} {...textScale.badge}>
                    {steps.overdue} geciken
                  </Text>
                ) : null}
                <Text style={styles.barPct} {...textScale.badge}>
                  %{steps?.progress || 0}
                </Text>
              </View>
              <GrowBar ratio={progress} color={p.color || colors.brand} height={8} delay={150 + i * 80} replayKey={`bar-${p.id}-${steps?.progress || 0}`} />
            </Touchable>
          );
        })}
      </View>
    </SoftCard>
  );
}

/** Proje listesi için yardımcı: bir projenin ilerleme yüzdesi. */
export const progressOf = (p: Project) => p.stats?.steps?.progress || 0;

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: space.xs },
  stage: { borderRadius: radius.xxl, overflow: "hidden", backgroundColor: colors.adminBar, padding: space.lg, gap: space.md, borderWidth: hairline, borderColor: colors.inkTileBorder },
  overlineRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  overline: { ...type.overline, color: colors.onDarkMuted },
  heroHelp: { backgroundColor: colors.inkPill },
  topLine: { position: "absolute", top: 0, left: space.xl, right: space.xl, height: 1, backgroundColor: colors.inkTileBorder },
  head: { flexDirection: "row", alignItems: "center", gap: space.lg },
  ringValue: { ...type.scoreLg, color: colors.onDark },
  ringLabel: { ...type.nano, color: colors.onDarkMuted, marginTop: space.xxs },
  headline: { ...type.h1, color: colors.onDark },
  caption: { ...type.bodySm, color: colors.onDarkMuted },
  stats: { flexDirection: "row", borderRadius: radius.lg, backgroundColor: colors.inkTile, borderWidth: hairline, borderColor: colors.inkTileBorder },
  stat: { flex: 1, alignItems: "center", gap: space.xxs, paddingVertical: space.md, paddingHorizontal: space.xs, minHeight: 64 },
  statDivided: { borderLeftWidth: hairline, borderLeftColor: colors.inkTileBorder },
  statValue: { ...type.metricSm, color: colors.onDark },
  statLabelRow: { flexDirection: "row", alignItems: "center", gap: space.xxs },
  statLabel: { ...type.micro, color: colors.onDarkMuted },
  attention: { gap: space.sm },
  chev: { width: 26, height: 26, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 60, paddingHorizontal: space.lg, paddingVertical: space.sm },
  rowDivided: { borderTopWidth: hairline, borderTopColor: colors.separator },
  icon: { width: 40, height: 40, borderRadius: radius.lg, alignItems: "center", justifyContent: "center" },
  rowTitle: { ...type.h3, color: colors.textPrimary },
  rowSub: { ...type.caption, color: colors.textSecondary },
  barDot: { width: 8, height: 8, borderRadius: radius.pill },
  donutRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  legend: { flex: 1, gap: space.xxs },
  legendRow: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 36 },
  swatch: { width: 10, height: 10, borderRadius: radius.pill },
  legendText: { ...type.bodySm, color: colors.textSecondary, flex: 1 },
  legendOn: { color: colors.textPrimary, fontFamily: fonts.semibold },
  legendNum: { ...type.tableNumStrong, color: colors.textPrimary },
  bars: { gap: space.xs },
  barRow: { gap: space.xs, minHeight: 44, justifyContent: "center" },
  barHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
  barName: { ...type.label, color: colors.textPrimary, flex: 1 },
  barLate: { ...type.labelXs, color: colors.danger },
  barPct: { ...type.tableNumStrong, color: colors.textSecondary },
});
