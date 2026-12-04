/**
 * Bekleyenler sekmesi (GET /tables/pending) — doldurulmamış formlar.
 *
 * Oynanmış maçlarda sorusu tanımlı ama formu doldurulmamış her rol bir
 * satırdır; en uzun bekleyen önce. Rol çipleri listeyi daraltır. "Doldur"
 * formu o maçın o rolünde açar ve sıradaki bekleyen maçlara geçişi hazırlar.
 * Altta doldurulmamış sosyal medya haftaları.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { SysGroup, SysRow } from "@/components/admin/system/SysKit";
import { Button, Chip, ChipGroup, EmptyState, ErrorState, SkeletonCard, toneColors } from "@/components/ui";
import { formatDay, getPendingList, tableKey, toCsv, type PendingItem, type TableFilter } from "@/lib/api/admin/evaluations";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { areaIcon } from "./EvalParts";
import { shareCsv } from "./shareCsv";
import { matchFormHref, TableBar, usePaged } from "./TableKit";

const waitTone = (days: number | null) => (days == null ? "neutral" : days >= 7 ? "danger" : days >= 3 ? "warn" : "info");

export function PendingTab({ filter, showCity, canSubmit }: { filter: TableFilter; showCity?: boolean; canSubmit: boolean }) {
  const router = useRouter();
  const [area, setArea] = useState("");
  const query = useQuery({ queryKey: tableKey("pending", filter), queryFn: () => getPendingList(filter) });
  const data = query.data;

  const rows = useMemo(() => (data ? (area ? data.items.filter((r) => r.area === area) : data.items) : []), [data, area]);
  const paged = usePaged(rows);

  if (query.isLoading) return <SkeletonCard />;
  if (query.error || !data) return <ErrorState error={query.error} onRetry={query.refetch} variant="inline" />;

  const { summary } = data;
  if (!summary.slotCount && !data.weeks.length) {
    return <EmptyState icon="checkmark-done-outline" title="Bekleyen değerlendirme yok" body="Bu süzgeçlerle tüm formlar doldurulmuş." variant="inline" />;
  }

  // Formda "sonraki maç" sırası: bekleyen maçlar, en eski önce.
  const queue = [...new Set(rows.map((r) => r.matchId))];
  const open = (r: PendingItem) => router.push(matchFormHref(r.matchId, r.area, queue));

  const exportCsv = () =>
    void shareCsv(
      `bekleyen-degerlendirmeler-${data.range.from}-${data.range.to}.csv`,
      toCsv(
        ["Maç günü", "Saat", "Maç", "Lig", "İl", "Rol", "Görevli", "Bekleyen gün"],
        rows.map((r) => [r.day, r.time, r.label, r.league, r.city, r.areaLabel, r.assignedStaffName ?? "Görevli atanmamış", r.waitingDays ?? ""])
      )
    );

  return (
    <View style={styles.wrap}>
      <View style={styles.summary} accessible accessibilityRole="summary">
        <Text style={styles.summaryMain} {...textScale.long}>
          <Text style={styles.strong}>{summary.slotCount}</Text> rol formu, <Text style={styles.strong}>{summary.matchCount}</Text> maçta bekliyor
        </Text>
        <Text style={styles.muted} {...textScale.long}>
          {[
            summary.oldestDays != null ? `en eskisi ${summary.oldestDays} gün önce` : null,
            summary.needsStaffCount ? `${summary.needsStaffCount} rolde görevli atanmamış` : null,
            summary.weekCount ? `${summary.weekCount} sosyal medya haftası` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      </View>

      {summary.slotCount > 0 ? (
        <>
          <ChipGroup scrollable contentPadding={0}>
            <Chip size="sm" label="Tümü" count={summary.slotCount} selected={!area} onPress={() => setArea("")} />
            {data.byArea.map((a) => (
              <Chip key={a.area} size="sm" icon={areaIcon(a.area)} label={a.label} count={a.count} selected={area === a.area} onPress={() => setArea(area === a.area ? "" : a.area)} />
            ))}
          </ChipGroup>
          <TableBar count={rows.length} unit="bekleyen form" onCsv={exportCsv} />
          <SysGroup flush>
            {paged.visible.map((r, i) => {
              const tone = toneColors(waitTone(r.waitingDays));
              return (
                <View key={r.key} style={[styles.row, i ? styles.rule : null]}>
                  <View style={[styles.wait, { backgroundColor: tone.dim }]}>
                    <Text style={[styles.waitValue, { color: tone.fg }]} {...textScale.badge}>
                      {r.waitingDays === 0 ? "Bugün" : r.waitingDays ?? "—"}
                    </Text>
                    {r.waitingDays ? (
                      <Text style={[styles.waitUnit, { color: tone.fg }]} {...textScale.badge}>
                        gün
                      </Text>
                    ) : null}
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.title} numberOfLines={2} {...textScale.dense}>
                      {r.label}
                    </Text>
                    <View style={styles.metaRow}>
                      <Ionicons name={areaIcon(r.area)} size={12} color={colors.textSecondary} />
                      <Text style={styles.meta} numberOfLines={1} {...textScale.dense}>
                        {r.areaLabel} · {[formatDay(r.day, false), r.time, showCity ? r.city : r.league].filter(Boolean).join(" · ")}
                      </Text>
                    </View>
                    <Text style={[styles.meta, r.needsStaff ? { color: toneColors("warn").fg } : null]} numberOfLines={1} {...textScale.dense}>
                      {r.assignedStaffName ?? "Görevli atanmamış — formda kişi seçilir"}
                    </Text>
                  </View>
                  {canSubmit ? (
                    <Button label="Doldur" icon="create-outline" size="sm" onPress={() => open(r)} accessibilityLabel={`${r.label} ${r.areaLabel} formunu doldur`} />
                  ) : null}
                </View>
              );
            })}
          </SysGroup>
          {paged.more}
        </>
      ) : null}

      {data.weeks.length ? (
        <SysGroup title="Sosyal medya haftaları" icon="share-social" tone="cyan" hint="Formu doldurulmamış haftalar." flush>
          {data.weeks.map((w, i) => (
            <SysRow
              key={w.weekStart}
              first={i === 0}
              icon="calendar"
              tone={w.current ? "info" : "warn"}
              title={w.label}
              meta={w.current ? "Bu hafta (sürüyor)" : "Doldurulmadı"}
              onPress={canSubmit ? () => router.push({ pathname: "/yonetim/degerlendirmeler/hafta/[week]", params: { week: w.weekStart } }) : undefined}
            />
          ))}
        </SysGroup>
      ) : null}
      {data.truncated ? <Text style={styles.muted}>Dönemde çok maç var; ilk maçlar tarandı. Dönemi daraltın.</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  flex: { flex: 1, minWidth: 0, gap: 2 },
  muted: { ...type.caption, color: colors.textTertiary },
  summary: { gap: 2, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  summaryMain: { ...type.body, color: colors.textPrimary },
  strong: { ...type.label, color: colors.textPrimary },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
  rule: { borderTopWidth: hairline, borderTopColor: colors.separator },
  wait: { width: 50, minHeight: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  waitValue: { ...type.numSmStrong },
  waitUnit: { ...type.meta },
  title: { ...type.h4, color: colors.textPrimary },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  meta: { ...type.caption, color: colors.textSecondary, flexShrink: 1 },
});
