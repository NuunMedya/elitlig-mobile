/**
 * Maçlar sekmesi (GET /tables/matches) — maç maç değerlendirme tablosu.
 *
 * Kart görünümü: her maç bir kart; rol çiplerinde skor ya da durum yazar,
 * çipe dokununca form o rolde açılır. Tablo görünümü: maç sütunu sabit, roller
 * ve toplamlar sağa kayar; başlığa dokununca sıralar. Durum çipleri ve arama
 * (maç, takım, saha, görevli adı) listeyi daraltır. CSV paylaşılır.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { OptionSheet } from "@/components/admin";
import { Chip, ChipGroup, EmptyState, ErrorState, Input, SkeletonCard, toneColors, Touchable } from "@/components/ui";
import {
  csvNumber,
  formatDay,
  formatPct,
  formatTl,
  getMatchTable,
  scoreLevel,
  tableKey,
  toCsv,
  type MatchCell,
  type MatchTableRow,
  type TableFilter,
} from "@/lib/api/admin/evaluations";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { areaIcon } from "./EvalParts";
import { shareCsv } from "./shareCsv";
import {
  CellText,
  DataTable,
  matchFormHref,
  ScoreText,
  sortRows,
  StatePill,
  TableBar,
  usePaged,
  ViewToggle,
  type Column,
  type SortValue,
  type ViewMode,
} from "./TableKit";
import { MoneyText } from "./widgets";

const STATUS = [
  { key: "", label: "Tümü" },
  { key: "pending", label: "Bekleyen" },
  { key: "todo", label: "Hiç doldurulmamış" },
  { key: "partial", label: "Eksik" },
  { key: "done", label: "Tamam" },
  { key: "upcoming", label: "Oynanmadı" },
] as const;

const SORTS: { value: SortValue; label: string }[] = [
  { value: "day:desc", label: "Tarih (yeni → eski)" },
  { value: "day:asc", label: "Tarih (eski → yeni)" },
  { value: "avg:desc", label: "Ortalama (yüksek → düşük)" },
  { value: "avg:asc", label: "Ortalama (düşük → yüksek)" },
  { value: "pending:desc", label: "Bekleyen rol sayısı" },
  { value: "fail:desc", label: "Aksayan madde sayısı" },
  { value: "net:desc", label: "Net tutar" },
];

const GETTERS: Record<string, (r: MatchTableRow) => string | number | null> = {
  match: (r) => r.label,
  day: (r) => `${r.day ?? ""} ${r.time ?? ""}`,
  state: (r) => ({ todo: 0, partial: 1, done: 2, upcoming: 3, none: 4 })[r.state],
  avg: (r) => r.averageScore,
  pending: (r) => r.pendingCount,
  fail: (r) => r.failCount,
  net: (r) => r.net,
  payout: (r) => r.payout,
};

function cellText(cell: MatchCell | undefined) {
  if (!cell) return "—";
  if (cell.status === "done") return formatPct(cell.scorePct);
  if (cell.status === "pending") return "Bekliyor";
  if (cell.status === "upcoming") return "Oynanmadı";
  return "—";
}

function RoleCell({ cell }: { cell: MatchCell | undefined }) {
  if (!cell) return <Text style={styles.muted}>—</Text>;
  if (cell.status === "done") {
    return (
      <View style={styles.roleCell}>
        <ScoreText value={cell.scorePct} strong />
        <Text style={styles.cellSub} numberOfLines={1} {...textScale.dense}>
          {cell.staffName ?? ""}
          {cell.failCount ? ` · ${cell.failCount} aksama` : ""}
        </Text>
      </View>
    );
  }
  if (cell.status === "pending") {
    return (
      <View style={styles.roleCell}>
        <Text style={[styles.cellStrong, { color: toneColors("danger").fg }]} {...textScale.dense}>
          Bekliyor
        </Text>
        <Text style={styles.cellSub} numberOfLines={1} {...textScale.dense}>
          {cell.assignedStaffName ?? "Görevli yok"}
        </Text>
      </View>
    );
  }
  return <Text style={styles.muted}>{cell.status === "upcoming" ? "Oynanmadı" : "—"}</Text>;
}

export function MatchTableTab({
  filter,
  initialStatus,
  showCity,
  canSubmit,
}: {
  filter: TableFilter;
  initialStatus?: string;
  showCity?: boolean;
  canSubmit: boolean;
}) {
  const router = useRouter();
  const [view, setView] = useState<ViewMode>("cards");
  const [status, setStatus] = useState<string>(initialStatus ?? "");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortValue>("day:desc");
  const [sortOpen, setSortOpen] = useState(false);

  const query = useQuery({ queryKey: tableKey("matches", filter, status), queryFn: () => getMatchTable({ ...filter, status }) });
  const data = query.data;

  const rows = useMemo(() => {
    if (!data) return [];
    const needle = q.trim().toLocaleLowerCase("tr-TR");
    const list = needle
      ? data.items.filter((r) =>
          [r.label, r.field, r.league, r.city, ...Object.values(r.cells).flatMap((c) => [c.staffName, c.assignedStaffName])]
            .filter(Boolean)
            .join(" ")
            .toLocaleLowerCase("tr-TR")
            .includes(needle)
        )
      : data.items;
    return sortRows(list, sort, GETTERS);
  }, [data, q, sort]);
  const paged = usePaged(rows);

  if (query.isLoading) return <SkeletonCard />;
  if (query.error || !data) return <ErrorState error={query.error} onRetry={query.refetch} variant="inline" />;

  const hasPayout = data.items.some((r) => r.payout !== r.net);
  const openCell = (row: MatchTableRow, area?: string) => {
    if (!canSubmit || row.upcoming) return;
    router.push(matchFormHref(row.id, area, rows.filter((r) => !r.upcoming).map((r) => r.id)));
  };

  const exportCsv = () =>
    void shareCsv(
      `mac-degerlendirme-tablosu-${data.range.from}-${data.range.to}.csv`,
      toCsv(
        ["Tarih", "Saat", "Maç", "Lig", "İl", "Durum", "Tamamlanan", "Beklenen", ...data.columns.flatMap((c) => [`${c.label} (%)`, `${c.label} kişi`]), "Ortalama (%)", "Aksayan madde", "Net", "Hakediş"],
        rows.map((r) => [
          r.day,
          r.time,
          r.label,
          r.league,
          r.city,
          r.state,
          r.doneCount,
          r.expectedCount,
          ...data.columns.flatMap((c) => {
            const cell = r.cells[c.key];
            return [cell?.status === "done" ? csvNumber(cell.scorePct) : cellText(cell), cell?.staffName ?? cell?.assignedStaffName ?? ""];
          }),
          csvNumber(r.averageScore),
          r.failCount,
          csvNumber(r.net),
          csvNumber(r.payout),
        ])
      )
    );

  const columns: Column<MatchTableRow>[] = [
    { key: "state", label: "Durum", width: 104, sortDir: "asc", render: (r) => <StatePill state={r.state} done={r.doneCount} expected={r.expectedCount} /> },
    ...data.columns.map<Column<MatchTableRow>>((c) => ({
      key: `area_${c.key}`,
      label: c.label,
      width: 96,
      sortable: false,
      render: (r) => <RoleCell cell={r.cells[c.key]} />,
    })),
    { key: "avg", label: "Ortalama", width: 76, align: "right", render: (r) => <ScoreText value={r.averageScore} strong /> },
    { key: "fail", label: "Aksayan", width: 64, align: "right", render: (r) => <CellText title={r.failCount || "—"} align="right" /> },
    {
      key: hasPayout ? "payout" : "net",
      label: hasPayout ? "Hakediş" : "Net",
      width: 92,
      align: "right",
      render: (r) => (r.filledCount ? hasPayout ? <CellText title={formatTl(r.payout)} align="right" /> : <MoneyText value={r.net} /> : <Text style={styles.muted}>—</Text>),
    },
  ];

  const s = data.summary;

  return (
    <View style={styles.wrap}>
      <Text style={styles.summary} {...textScale.long}>
        {s.matchCount} maç · {s.done}/{s.slots} rol formu ({formatPct(s.coveragePct)}) · {s.completeCount} tamam · {s.partialCount + s.todoCount} eksik
        {s.upcomingCount ? ` · ${s.upcomingCount} oynanmadı` : ""}
      </Text>
      <ChipGroup scrollable contentPadding={0}>
        {STATUS.map((item) => (
          <Chip key={item.key || "all"} size="sm" label={item.label} selected={status === item.key} onPress={() => setStatus(item.key)} />
        ))}
      </ChipGroup>
      <Input variant="search" leadingIcon="search" value={q} onChangeText={setQ} placeholder="Maç, takım, saha ya da görevli ara" autoCorrect={false} />
      <ViewToggle value={view} onChange={setView} />
      <TableBar count={rows.length} unit="maç" onCsv={rows.length ? exportCsv : undefined}>
        {view === "cards" ? <Chip size="sm" icon="swap-vertical-outline" label={SORTS.find((x) => x.value === sort)?.label ?? "Sırala"} onPress={() => setSortOpen(true)} /> : null}
      </TableBar>

      {!rows.length ? (
        <EmptyState icon="football-outline" title="Maç yok" body="Bu süzgeçlerle dönemde maç bulunamadı." variant="inline" />
      ) : view === "table" ? (
        <DataTable<MatchTableRow>
          rows={paged.visible}
          rowKey={(r) => r.id}
          first={{
            key: "day",
            label: "Maç",
            width: 150,
            sortDir: "desc",
            render: (r) => <CellText title={r.label} sub={[formatDay(r.day, false), r.time, showCity ? r.city : r.league].filter(Boolean).join(" · ")} strong lines={2} />,
          }}
          columns={columns}
          sort={sort}
          onSort={setSort}
          onRowPress={canSubmit ? (r) => openCell(r, Object.values(r.cells).find((c) => c.status === "pending")?.area) : undefined}
          rowLabel={(r) => `${r.label}, ${formatDay(r.day)}, ${r.doneCount}/${r.expectedCount} form, ortalama ${formatPct(r.averageScore)}`}
          rowHeight={76}
        />
      ) : (
        paged.visible.map((r) => (
          <View key={r.id} style={styles.card}>
            <View style={styles.cardHead}>
              <View style={styles.flex}>
                <Text style={styles.cardTitle} numberOfLines={2} {...textScale.dense}>
                  {r.label}
                </Text>
                <Text style={styles.muted} numberOfLines={1} {...textScale.dense}>
                  {[formatDay(r.day, false), r.time, showCity ? r.city : null, r.league, r.field].filter(Boolean).join(" · ")}
                </Text>
              </View>
              <View style={styles.cardRight}>
                <StatePill state={r.state} done={r.doneCount} expected={r.expectedCount} />
                {r.averageScore != null ? <ScoreText value={r.averageScore} strong /> : null}
              </View>
            </View>
            <View style={styles.roles}>
              {data.columns.map((c) => {
                const cell = r.cells[c.key];
                if (!cell || (cell.status === "optional" && !cell.evaluationId)) return null;
                const tone = cell.status === "done" ? scoreLevel(cell.scorePct).tone : cell.status === "pending" ? "danger" : "neutral";
                const fg = tone === "neutral" ? colors.textTertiary : toneColors(tone).fg;
                const pressable = canSubmit && !r.upcoming;
                return (
                  <Touchable
                    key={c.key}
                    feedback="chip"
                    disabled={!pressable}
                    onPress={() => openCell(r, c.key)}
                    style={[styles.role, cell.status === "pending" ? styles.rolePending : null]}
                    accessibilityRole={pressable ? "button" : undefined}
                    accessibilityLabel={`${c.label}: ${cellText(cell)}${cell.staffName ? `, ${cell.staffName}` : cell.assignedStaffName ? `, görevli ${cell.assignedStaffName}` : ""}`}
                  >
                    <Ionicons name={areaIcon(c.key)} size={13} color={fg} />
                    <Text style={[styles.roleText, { color: fg }]} numberOfLines={1} {...textScale.badge}>
                      {c.label} · {cellText(cell)}
                    </Text>
                  </Touchable>
                );
              })}
            </View>
            {r.filledCount ? (
              <Text style={styles.muted} numberOfLines={1} {...textScale.dense}>
                {r.failCount ? `${r.failCount} aksayan madde · ` : ""}net {formatTl(r.net, true)}
                {hasPayout ? ` · hakediş ${formatTl(r.payout)}` : ""}
              </Text>
            ) : null}
          </View>
        ))
      )}
      {paged.more}
      {data.truncated ? <Text style={styles.muted}>Dönemde çok maç var; ilk 1000 maç gösteriliyor. Dönemi daraltın.</Text> : null}

      <OptionSheet<string>
        visible={sortOpen}
        onClose={() => setSortOpen(false)}
        title="Sıralama"
        options={SORTS.map((x) => ({ value: x.value, label: x.label }))}
        value={sort}
        onSelect={(v) => {
          if (v) setSort(v as SortValue);
          setSortOpen(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  flex: { flex: 1, minWidth: 0, gap: 2 },
  muted: { ...type.caption, color: colors.textTertiary },
  summary: { ...type.bodySm, color: colors.textSecondary },
  cellStrong: { ...type.labelSm },
  cellSub: { ...type.meta, color: colors.textTertiary },
  roleCell: { gap: 1 },
  card: { gap: space.sm, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  cardHead: { flexDirection: "row", gap: space.sm, alignItems: "flex-start" },
  cardTitle: { ...type.h4, color: colors.textPrimary },
  cardRight: { alignItems: "flex-end", gap: space.xs },
  roles: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  role: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minHeight: 32,
    paddingHorizontal: space.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
    borderWidth: hairline,
    borderColor: colors.border,
  },
  rolePending: { borderColor: toneColors("danger").fg, borderStyle: "dashed" },
  roleText: { ...type.labelXs },
});
