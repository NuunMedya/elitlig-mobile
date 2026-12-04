/**
 * Personel sekmesi (GET /tables/staff) — kişi bazında dönem tablosu.
 *
 * Kart görünümü: sıralama kartı (sıra, ad, roller, ortalama, değişim, seyir).
 * Tablo görünümü: kişi sütunu sabit; maç, ortalama, en düşük / en yüksek,
 * değişim, aksayan, her kriter bir sütun, net / hakediş ve son form sağa
 * kayar; başlığa dokununca sıralar. Kişiye dokununca karnesi açılır.
 */

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { OptionSheet } from "@/components/admin";
import { Chip, EmptyState, ErrorState, Input, Reveal, SkeletonCard, Sparkline } from "@/components/ui";
import {
  csvNumber,
  formatDay,
  formatPct,
  formatTl,
  getStaffTable,
  tableKey,
  toCsv,
  type StaffTableRow,
  type TableFilter,
} from "@/lib/api/admin/evaluations";
import { colors, space, textScale, type } from "@/theme";

import { DeltaPill, RankCard } from "./EvalParts";
import { shareCsv } from "./shareCsv";
import { CellText, DataTable, ScoreText, sortRows, staffCardHref, TableBar, usePaged, ViewToggle, type Column, type SortValue, type ViewMode } from "./TableKit";
import { MoneyText } from "./widgets";

const BASE_GETTERS: Record<string, (r: StaffTableRow) => string | number | null> = {
  rank: (r) => r.rank,
  name: (r) => r.name,
  matches: (r) => r.matchCount + r.weekCount,
  avg: (r) => r.averageScore,
  min: (r) => r.minScore,
  max: (r) => r.maxScore,
  change: (r) => r.change,
  fail: (r) => r.failRate,
  net: (r) => r.net,
  payout: (r) => r.payout,
  last: (r) => r.lastDate,
};

const SORTS: { value: SortValue; label: string }[] = [
  { value: "avg:desc", label: "Ortalama (yüksek → düşük)" },
  { value: "avg:asc", label: "Ortalama (düşük → yüksek)" },
  { value: "change:desc", label: "En çok yükselen" },
  { value: "change:asc", label: "En çok düşen" },
  { value: "matches:desc", label: "Maç sayısı" },
  { value: "fail:desc", label: "Aksayan oranı" },
  { value: "net:desc", label: "Net tutar" },
  { value: "name:asc", label: "Ada göre" },
];

export function StaffTableTab({ filter }: { filter: TableFilter }) {
  const router = useRouter();
  const [view, setView] = useState<ViewMode>("cards");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortValue>("avg:desc");
  const [sortOpen, setSortOpen] = useState(false);

  const query = useQuery({ queryKey: tableKey("staff", filter), queryFn: () => getStaffTable(filter) });
  const data = query.data;
  const categories = useMemo(() => data?.categories ?? [], [data]);

  const rows = useMemo(() => {
    if (!data) return [];
    const needle = q.trim().toLocaleLowerCase("tr-TR");
    const list = needle ? data.items.filter((r) => r.name.toLocaleLowerCase("tr-TR").includes(needle)) : data.items;
    const getters = { ...BASE_GETTERS, ...Object.fromEntries(categories.map((c) => [`cat_${c}`, (r: StaffTableRow) => r.categories[c]])) };
    return sortRows(list, sort, getters);
  }, [data, q, sort, categories]);
  const paged = usePaged(rows);

  if (query.isLoading) return <SkeletonCard />;
  if (query.error || !data) return <ErrorState error={query.error} onRetry={query.refetch} variant="inline" />;

  const hasPayout = data.totals.baseFee > 0;
  const open = (r: StaffTableRow) => router.push(staffCardHref(r.staffId, data.range, filter));

  const exportCsv = () =>
    void shareCsv(
      `personel-degerlendirme-tablosu-${data.range.from}-${data.range.to}.csv`,
      toCsv(
        ["Sıra", "Kişi", "Roller", "Maç", "Hafta", "Form", "Ortalama (%)", "En düşük (%)", "En yüksek (%)", "Önceki dönem (%)", "Değişim (puan)", "Aksayan madde (%)", ...categories.map((c) => `${c} (%)`), "Bonus", "Kesinti", "Net", "Hakediş", "Son form"],
        rows.map((r) => [
          r.rank ?? "",
          r.name,
          r.areas.map((a) => a.label).join(", "),
          r.matchCount,
          r.weekCount,
          r.evaluationCount,
          csvNumber(r.averageScore),
          csvNumber(r.minScore),
          csvNumber(r.maxScore),
          csvNumber(r.previousAverage),
          csvNumber(r.change),
          csvNumber(r.failRate),
          ...categories.map((c) => csvNumber(r.categories[c])),
          csvNumber(r.bonus),
          csvNumber(r.deduction),
          csvNumber(r.net),
          csvNumber(r.payout),
          r.lastDate ?? "",
        ])
      )
    );

  const columns: Column<StaffTableRow>[] = [
    { key: "matches", label: "Maç", width: 58, align: "right", render: (r) => <CellText title={r.matchCount + r.weekCount} sub={`${r.evaluationCount} form`} align="right" /> },
    { key: "avg", label: "Ortalama", width: 76, align: "right", render: (r) => <ScoreText value={r.averageScore} strong /> },
    { key: "min", label: "En düşük", width: 70, align: "right", render: (r) => <ScoreText value={r.minScore} /> },
    { key: "max", label: "En yüksek", width: 72, align: "right", render: (r) => <ScoreText value={r.maxScore} /> },
    { key: "change", label: "Değişim", width: 74, align: "right", render: (r) => (r.change == null ? <Text style={styles.muted}>—</Text> : <DeltaPill value={r.change} />) },
    { key: "fail", label: "Aksayan", width: 70, align: "right", render: (r) => <CellText title={formatPct(r.failRate)} sub={`${r.failCount} madde`} align="right" /> },
    ...categories.map<Column<StaffTableRow>>((c) => ({
      key: `cat_${c}`,
      label: c,
      width: 84,
      align: "right",
      render: (r) => (
        <View style={styles.right}>
          <ScoreText value={r.categories[c]} />
          {r.categoryFails[c] ? (
            <Text style={styles.sub} {...textScale.dense}>
              {r.categoryFails[c]} aksama
            </Text>
          ) : null}
        </View>
      ),
    })),
    {
      key: "trend",
      label: "Seyir",
      width: 76,
      sortable: false,
      render: (r) => {
        const values = r.trend.filter((v): v is number => v != null);
        return values.length > 1 ? <Sparkline values={values} width={60} height={24} /> : <Text style={styles.muted}>—</Text>;
      },
    },
    { key: hasPayout ? "payout" : "net", label: hasPayout ? "Hakediş" : "Net", width: 92, align: "right", render: (r) => (hasPayout ? <CellText title={formatTl(r.payout)} align="right" /> : <MoneyText value={r.net} />) },
    { key: "last", label: "Son form", width: 84, render: (r) => <CellText title={r.lastDate ? formatDay(r.lastDate, false) : "—"} /> },
  ];

  return (
    <View style={styles.wrap}>
      <Text style={styles.summary} {...textScale.long}>
        {data.totals.staffCount} kişi · {data.totals.evaluationCount} form · ortalama {formatPct(data.totals.averageScore)}
        {categories.length ? " · kriter sütunlarında başarı yüzdesi" : ""}
      </Text>
      <Input variant="search" leadingIcon="search" value={q} onChangeText={setQ} placeholder="Kişi ara" autoCorrect={false} />
      <ViewToggle value={view} onChange={setView} />
      <TableBar count={rows.length} unit="kişi" onCsv={rows.length ? exportCsv : undefined}>
        {view === "cards" ? <Chip size="sm" icon="swap-vertical-outline" label={SORTS.find((x) => x.value === sort)?.label ?? "Sırala"} onPress={() => setSortOpen(true)} /> : null}
      </TableBar>

      {!rows.length ? (
        <EmptyState icon="people-outline" title="Kişi yok" body="Bu süzgeçlerle dönemde değerlendirilmiş kimse yok." variant="inline" />
      ) : view === "table" ? (
        <DataTable<StaffTableRow>
          rows={paged.visible}
          rowKey={(r) => r.staffId}
          first={{
            key: "name",
            label: "Kişi",
            width: 140,
            sortDir: "asc",
            render: (r) => <CellText title={`${r.rank ? `${r.rank}. ` : ""}${r.name}`} sub={r.areas.map((a) => `${a.label} ${a.evaluationCount}`).join(" · ")} strong />,
          }}
          columns={columns}
          sort={sort}
          onSort={setSort}
          onRowPress={open}
          rowLabel={(r) => `${r.name}, ortalama ${formatPct(r.averageScore)}, ${r.evaluationCount} form. Karneyi aç`}
        />
      ) : (
        paged.visible.map((r, i) => (
          <Reveal key={r.staffId} index={Math.min(i, 12)}>
            <RankCard
              rank={r.rank ?? 0}
              name={r.name}
              areas={r.areas}
              score={r.averageScore}
              change={r.change}
              meta={[
                `${r.matchCount + r.weekCount} maç · ${r.evaluationCount} form`,
                `aksayan ${formatPct(r.failRate)}`,
                r.minScore != null ? `${formatPct(r.minScore)}–${formatPct(r.maxScore)}` : null,
                hasPayout ? formatTl(r.payout) : formatTl(r.net, true),
              ]
                .filter(Boolean)
                .join(" · ")}
              onPress={() => open(r)}
            />
          </Reveal>
        ))
      )}
      {paged.more}

      <OptionSheet<string>
        visible={sortOpen}
        onClose={() => setSortOpen(false)}
        title="Sıralama"
        options={[...SORTS, ...categories.map((c) => ({ value: `cat_${c}:asc` as SortValue, label: `${c} (zayıf önce)` }))].map((x) => ({ value: x.value, label: x.label }))}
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
  muted: { ...type.caption, color: colors.textTertiary },
  summary: { ...type.bodySm, color: colors.textSecondary },
  right: { alignItems: "flex-end" },
  sub: { ...type.meta, color: colors.textTertiary },
});
