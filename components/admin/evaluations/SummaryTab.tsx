/**
 * Özet sekmesi (GET /tables/summary) — web SummaryTab.js'in mobil karşılığı.
 *
 * Üstte dönem kartı (ortalama skor + önceki döneme göre değişim, form, maç,
 * aksayan, hakediş), altında form kapsaması (karoya dokun → Maçlar sekmesi o
 * durumla açılır), rol tablosu, kriter (kategori) başarıları, en çok aksayan
 * maddeler, skor dağılımı ve dönem seyri.
 */

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { CountTiles, MeterRow, StageStat, SysGroup, SysStage } from "@/components/admin/system/SysKit";
import { Chip, ChipGroup, EmptyState, ErrorState, GradientBar, SkeletonCard } from "@/components/ui";
import {
  csvNumber,
  formatDay,
  formatPct,
  formatTl,
  getTableSummary,
  tableKey,
  toCsv,
  type TableFilter,
  type TableSummary,
} from "@/lib/api/admin/evaluations";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { DeltaPill, levelGradient, ScoreDial, TrendColumns } from "./EvalParts";
import { shareCsv } from "./shareCsv";
import { CellText, DataTable, ScoreText, staffCardHref, TableBar, type Column } from "./TableKit";
import { MoneyText } from "./widgets";

type AreaRow = TableSummary["byArea"][number];

export function SummaryTab({
  filter,
  onOpenMatches,
  onOpenPending,
}: {
  filter: TableFilter;
  onOpenMatches: (status?: string) => void;
  onOpenPending: () => void;
}) {
  const router = useRouter();
  const query = useQuery({ queryKey: tableKey("summary", filter), queryFn: () => getTableSummary(filter) });
  const data = query.data;

  if (query.isLoading) return <SkeletonCard />;
  if (query.error || !data) return <ErrorState error={query.error} onRetry={query.refetch} variant="inline" />;

  const { cards, coverage } = data;
  const hasPayout = cards.baseFee > 0;
  const pending = coverage.pendingSlots + coverage.pendingWeeks;

  const areaColumns: Column<AreaRow>[] = [
    { key: "avg", label: "Ortalama", width: 78, align: "right", render: (r) => <ScoreText value={r.averageScore} strong /> },
    { key: "change", label: "Değişim", width: 74, align: "right", render: (r) => (r.change == null ? <Text style={styles.muted}>—</Text> : <DeltaPill value={r.change} />) },
    { key: "count", label: "Form", width: 56, align: "right", render: (r) => <CellText title={r.evaluationCount} sub={r.period === "week" ? `${r.weekCount} hafta` : `${r.matchCount} maç`} align="right" /> },
    { key: "range", label: "En düşük / yüksek", width: 104, align: "right", render: (r) => <CellText title={`${formatPct(r.minScore)} / ${formatPct(r.maxScore)}`} align="right" /> },
    { key: "fail", label: "Aksayan", width: 70, align: "right", render: (r) => <CellText title={formatPct(r.failRate)} sub={`${r.failCount} madde`} align="right" /> },
    { key: "pending", label: "Bekleyen", width: 70, align: "right", render: (r) => <CellText title={r.pendingSlots || "—"} align="right" /> },
    { key: "money", label: hasPayout ? "Hakediş" : "Net", width: 96, align: "right", render: (r) => (hasPayout ? <CellText title={formatTl(r.payout)} align="right" /> : <MoneyText value={r.net} />) },
  ];

  const exportCsv = () =>
    void shareCsv(
      `degerlendirme-ozeti-${data.range.from}-${data.range.to}.csv`,
      toCsv(
        ["Bölüm", "Ad", "Form", "Ortalama / başarı (%)", "Önceki (%)", "Değişim (puan)", "Aksayan madde", "Bekleyen form", "Net"],
        [
          ...data.byArea.map((r) => ["Rol", r.label, r.evaluationCount, csvNumber(r.averageScore), csvNumber(r.previousAverage), csvNumber(r.change), r.failCount, r.pendingSlots, csvNumber(r.net)]),
          ...data.byCategory.map((r) => ["Kriter", r.category, r.answered, csvNumber(r.successPct), csvNumber(r.previousSuccessPct), csvNumber(r.change), r.failCount, "", csvNumber(r.net)]),
        ]
      )
    );

  return (
    <View style={styles.wrap}>
      <SysStage eyebrow={`${formatDay(data.range.from, false)} – ${formatDay(data.range.to, false)}`} title="Dönemin özeti">
        <View style={styles.stageRow}>
          <View style={styles.dialWrap}>
            <ScoreDial value={cards.averageScore} size={100} caption="ortalama" onDark />
            <View style={styles.stageDelta}>
              <DeltaPill value={cards.change.averageScore} />
            </View>
          </View>
          <View style={styles.stageGrid}>
            <View style={styles.cell}><StageStat label="Form" value={cards.evaluationCount} icon="document-text" /></View>
            <View style={styles.cell}><StageStat label="Maç" value={cards.matchCount} icon="football" /></View>
            <View style={styles.cell}><StageStat label="Aksayan" value={formatPct(cards.failRate)} icon="warning" tone="warn" /></View>
            <View style={styles.cell}>
              <StageStat label={hasPayout ? "Hakediş" : "Net"} value={hasPayout ? formatTl(cards.payout) : formatTl(cards.net, true)} icon="cash" tone={cards.net >= 0 ? "win" : "danger"} />
            </View>
          </View>
        </View>
        <Text style={styles.stageNote} {...textScale.dense}>
          Önceki dönem ({formatDay(data.previousRange.from, false)} – {formatDay(data.previousRange.to, false)}): ort. {formatPct(cards.previous.averageScore)} · {cards.previous.evaluationCount} form
          {cards.staffCount ? ` · ${cards.staffCount} kişi` : ""}
        </Text>
      </SysStage>

      {coverage.matchCount > 0 || coverage.weekCount > 0 ? (
        <SysGroup
          title="Form kapsaması"
          icon="checkmark-done"
          tone={pending ? "gold" : "mint"}
          hint="Yalnız sorusu tanımlı roller ve oynanmış maçlar sayılır."
          action={pending ? { label: `Bekleyenler (${pending})`, onPress: onOpenPending } : undefined}
        >
          <View style={styles.coverageHead}>
            <Text style={styles.coverageValue} {...textScale.badge}>
              {formatPct(coverage.coveragePct)}
            </Text>
            <Text style={styles.muted} {...textScale.dense}>
              {coverage.done}/{coverage.slots} rol formu
              {coverage.weekCount > 0 ? ` · sosyal medya ${coverage.weeksDone}/${coverage.weekCount} hafta` : ""}
            </Text>
          </View>
          <GradientBar value={(coverage.coveragePct ?? 0) / 100} height={8} />
          <CountTiles
            items={[
              { key: "done", label: "Tamam", value: coverage.completeCount, tone: "win", icon: "checkmark-circle" },
              { key: "partial", label: "Eksik", value: coverage.partialCount, tone: "warn", icon: "ellipse-outline" },
              { key: "todo", label: "Bekliyor", value: coverage.todoCount, tone: "danger", icon: "alert-circle" },
              { key: "upcoming", label: "Oynanmadı", value: coverage.upcomingCount, tone: "info", icon: "time-outline" },
            ]}
            onChange={(key) => onOpenMatches(key ?? undefined)}
          />
          {coverage.truncated ? <Text style={styles.muted}>Dönemde çok maç var; kapsama ilk maçlardan hesaplandı. Dönemi daraltın.</Text> : null}
        </SysGroup>
      ) : null}

      {!cards.evaluationCount ? (
        <EmptyState icon="clipboard-outline" title="Bu dönemde değerlendirme yok" body="Bekleyenler sekmesinden eksik formları doldurabilirsin." action={{ label: "Bekleyenlere git", onPress: onOpenPending }} variant="inline" />
      ) : (
        <>
          <TableBar count={data.byArea.length} unit="rol" onCsv={exportCsv} />
          <DataTable<AreaRow>
            rows={data.byArea}
            rowKey={(r) => r.area}
            first={{ key: "label", label: "Rol", width: 112, render: (r) => <CellText title={r.label} sub={r.staffCount ? `${r.staffCount} kişi` : null} strong /> }}
            columns={areaColumns}
            rowLabel={(r) => `${r.label}: ortalama ${formatPct(r.averageScore)}, ${r.evaluationCount} form, ${r.pendingSlots} bekleyen`}
          />

          {data.byCategory.length ? (
            <SysGroup title="Kriterler · başarı" icon="pie-chart" tone="mint" hint="En zayıf kriter üstte; parantez içinde önceki döneme göre değişim.">
              {data.byCategory.map((r) => (
                <MeterRow
                  key={r.category}
                  label={r.category}
                  hint={`${r.answered} cevap · ${r.failCount} aksama${r.change != null ? ` · (${r.change > 0 ? "+" : ""}${String(r.change).replace(".", ",")})` : ""}`}
                  value={formatPct(r.successPct)}
                  ratio={(r.successPct ?? 0) / 100}
                  gradient={levelGradient(r.successPct)}
                />
              ))}
            </SysGroup>
          ) : null}

          {data.weakQuestions.length ? (
            <SysGroup title="En çok aksayan maddeler" icon="warning" tone="gold" flush>
              {data.weakQuestions.map((q, i) => (
                <View key={`${q.area}-${q.questionId}`} style={[styles.weak, i ? styles.rule : null]}>
                  <View style={styles.weakTop}>
                    <ScoreText value={q.successPct} strong />
                    <Text style={styles.weakText} numberOfLines={3} {...textScale.long}>
                      {q.text}
                    </Text>
                  </View>
                  <Text style={styles.muted} numberOfLines={1} {...textScale.dense}>
                    {q.areaLabel}
                    {q.category ? ` · ${q.category}` : ""} · {q.failCount} aksama / {q.answered} cevap
                  </Text>
                  {q.topFailers.length ? (
                    <ChipGroup scrollable contentPadding={0}>
                      {q.topFailers.map((f) => (
                        <Chip key={f.staffId} size="sm" icon="person-outline" label={`${f.name} ×${f.count}`} onPress={() => router.push(staffCardHref(f.staffId, data.range, filter))} />
                      ))}
                    </ChipGroup>
                  ) : null}
                </View>
              ))}
            </SysGroup>
          ) : null}

          <SysGroup title="Skor dağılımı" icon="stats-chart" tone="violet">
            {data.distribution.map((d) => (
              <MeterRow
                key={d.key}
                label={d.label}
                value={`${d.count}`}
                ratio={cards.evaluationCount ? d.count / cards.evaluationCount : 0}
                gradient={levelGradient(d.min + 5)}
              />
            ))}
          </SysGroup>

          {data.trend.items.length > 1 ? (
            <SysGroup title={data.trend.unit === "week" ? "Haftalık seyir" : "Aylık seyir"} icon="trending-up" tone="cyan" hint="Ortalama skor">
              <TrendColumns points={data.trend.items.map((p) => ({ label: p.label, value: p.averageScore, count: p.count }))} />
            </SysGroup>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  muted: { ...type.caption, color: colors.textTertiary },
  stageRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  dialWrap: { alignItems: "center", gap: space.xs, padding: space.xs, borderRadius: radius.pill, backgroundColor: colors.inkPill },
  stageDelta: { position: "absolute", bottom: -4 },
  stageGrid: { flex: 1, flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  cell: { width: "47%", flexGrow: 1, flexDirection: "row" },
  stageNote: { ...type.caption, color: colors.onDarkMuted },
  coverageHead: { flexDirection: "row", alignItems: "baseline", gap: space.sm, flexWrap: "wrap" },
  coverageValue: { ...type.scoreMd, color: colors.textPrimary },
  weak: { gap: space.xs, paddingHorizontal: space.lg, paddingVertical: space.md },
  weakTop: { flexDirection: "row", gap: space.sm, alignItems: "flex-start" },
  weakText: { ...type.label, color: colors.textPrimary, flex: 1 },
  rule: { borderTopWidth: hairline, borderTopColor: colors.separator },
});
