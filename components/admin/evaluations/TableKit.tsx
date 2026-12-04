/**
 * Değerlendirme tablolarının ortak parçaları (mobil).
 *
 *   DataTable      yatay kaydırmalı tablo: ilk sütun (maç / kişi) sabit
 *                  durur, diğer sütunlar sağa kayar; başlığa dokununca sıralar.
 *                  Satır yüksekliği sabittir, iki taraf hizalı kalır.
 *   ScoreText      "%86" + seviye rengi (renk tek başına anlam taşımaz)
 *   StatePill      maç durumu rozeti (Tamam / Eksik 2/4 / Bekliyor / Oynanmadı)
 *   ViewToggle     Kart / Tablo görünüm seçici
 *   sortRows       boş değerleri her yönde sona atan sıralama
 *
 * Web karşılığı: pages/management/evaluations/TableParts.js + tableUtils.js.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { Button, SegmentedControl, toneColors, Touchable } from "@/components/ui";
import { formatPct, scoreLevel, type FilterScope, type MatchState } from "@/lib/api/admin/evaluations";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

/* ─────────────────────────── sıralama ─────────────────────────── */

export type SortValue = `${string}:${"asc" | "desc"}`;
type Getter<T> = (row: T) => string | number | null | undefined;

export function sortRows<T>(rows: T[], sort: SortValue, getters: Record<string, Getter<T>>): T[] {
  const [key, dir] = sort.split(":") as [string, "asc" | "desc"];
  const get = getters[key];
  if (!get) return rows;
  const sign = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = get(a);
    const y = get(b);
    const xe = x == null || x === "";
    const ye = y == null || y === "";
    if (xe || ye) return xe === ye ? 0 : xe ? 1 : -1;
    if (typeof x === "number" && typeof y === "number") return (x - y) * sign;
    return String(x).localeCompare(String(y), "tr") * sign;
  });
}

/** Aynı başlığa ikinci dokunuş yönü çevirir; yeni başlık varsayılan yönüyle başlar. */
export function nextSort(current: SortValue, key: string, defaultDir: "asc" | "desc" = "desc"): SortValue {
  const [k, dir] = current.split(":");
  if (k === key) return `${key}:${dir === "asc" ? "desc" : "asc"}`;
  return `${key}:${defaultDir}`;
}

/* ─────────────────────────── bağlantılar ─────────────────────────── */

export const staffCardHref = (staffId: number, range: { from: string; to: string }, scope: FilterScope) => ({
  pathname: "/yonetim/degerlendirmeler/personel/[id]" as const,
  params: { id: String(staffId), from: range.from, to: range.to, cityId: scope.cityId ?? "", leagueId: scope.leagueId ?? "", seasonId: scope.seasonId ?? "" },
});

export const matchFormHref = (matchId: number, area?: string | null, ids?: number[]) => ({
  pathname: "/yonetim/degerlendirmeler/mac/[id]" as const,
  params: { id: String(matchId), area: area ?? "", ids: ids?.length ? ids.join(",") : "" },
});

/* ─────────────────────────── hücreler ─────────────────────────── */

export function ScoreText({ value, strong }: { value: number | null | undefined; strong?: boolean }) {
  const level = scoreLevel(value);
  const fg = level.tone === "neutral" ? colors.textTertiary : toneColors(level.tone).fg;
  return (
    <Text style={[strong ? styles.scoreStrong : styles.score, { color: fg }]} numberOfLines={1} {...textScale.badge}>
      {formatPct(value)}
    </Text>
  );
}

const STATES: Record<MatchState, { label: string; icon: keyof typeof Ionicons.glyphMap; tone: "win" | "warn" | "danger" | "info" | "neutral" }> = {
  done: { label: "Tamam", icon: "checkmark-circle", tone: "win" },
  partial: { label: "Eksik", icon: "ellipse-outline", tone: "warn" },
  todo: { label: "Bekliyor", icon: "alert-circle", tone: "danger" },
  upcoming: { label: "Oynanmadı", icon: "time-outline", tone: "info" },
  none: { label: "Beklenmiyor", icon: "remove", tone: "neutral" },
};

export function StatePill({ state, done, expected }: { state: MatchState; done?: number; expected?: number }) {
  const item = STATES[state] ?? STATES.none;
  const tone = toneColors(item.tone);
  const count = state === "partial" || state === "todo" ? ` ${done ?? 0}/${expected ?? 0}` : "";
  return (
    <View style={[styles.pill, { backgroundColor: tone.dim }]} accessible accessibilityLabel={`${item.label}${count}`}>
      <Ionicons name={item.icon} size={12} color={tone.fg} />
      <Text style={[styles.pillText, { color: tone.fg }]} numberOfLines={1} {...textScale.badge}>
        {item.label}
        {count}
      </Text>
    </View>
  );
}

export type ViewMode = "cards" | "table";

export function ViewToggle({ value, onChange }: { value: ViewMode; onChange: (v: ViewMode) => void }) {
  return (
    <SegmentedControl<ViewMode>
      items={[
        { key: "cards", label: "Kart", icon: "albums-outline" },
        { key: "table", label: "Tablo", icon: "grid-outline" },
      ]}
      value={value}
      onChange={onChange}
      size="sm"
    />
  );
}

/** Sayaç + işlemler satırı (CSV paylaş). */
export function TableBar({ count, unit, onCsv, children }: { count: number; unit: string; onCsv?: () => void; children?: React.ReactNode }) {
  return (
    <View style={styles.bar}>
      <Text style={styles.barCount} {...textScale.dense}>
        {count.toLocaleString("tr-TR")} {unit}
      </Text>
      <View style={styles.barTools}>
        {children}
        {onCsv ? <Button label="CSV" icon="share-outline" size="sm" variant="ghost" onPress={onCsv} accessibilityLabel="Tabloyu CSV olarak paylaş" /> : null}
      </View>
    </View>
  );
}

/** Uzun listelerde ilk N satır; "Daha fazla" ile açılır. */
export function usePaged<T>(rows: T[], step = 40) {
  const [limit, setLimit] = useState(step);
  const more = rows.length > limit ? (
    <Button label={`Daha fazla göster (${rows.length - limit})`} variant="ghost" size="sm" onPress={() => setLimit((v) => v + step)} />
  ) : null;
  return { visible: rows.slice(0, limit), more, reset: () => setLimit(step) };
}

/* ─────────────────────────── tablo ─────────────────────────── */

export interface Column<T> {
  key: string;
  label: string;
  width: number;
  align?: "left" | "right" | "center";
  /** Sıralanabilir sütunlarda ilk dokunuş yönü. */
  sortDir?: "asc" | "desc";
  sortable?: boolean;
  render: (row: T) => React.ReactNode;
}

export function DataTable<T>({
  rows,
  rowKey,
  first,
  columns,
  sort,
  onSort,
  onRowPress,
  rowLabel,
  rowHeight = 58,
}: {
  rows: T[];
  rowKey: (row: T) => string | number;
  /** Sabit sol sütun. */
  first: Column<T>;
  columns: Column<T>[];
  sort?: SortValue;
  onSort?: (v: SortValue) => void;
  onRowPress?: (row: T) => void;
  /** Ekran okuyucu için satır özeti. */
  rowLabel?: (row: T) => string;
  rowHeight?: number;
}) {
  const [sortKey, sortDir] = (sort ?? ":").split(":");

  const head = (col: Column<T>, isFirst = false) => {
    const active = sortKey === col.key;
    const can = col.sortable !== false && onSort && sort;
    const align = col.align === "right" ? "flex-end" : col.align === "center" ? "center" : "flex-start";
    const content = (
      <>
        <Text style={[styles.th, active ? styles.thOn : null]} numberOfLines={2} {...textScale.badge}>
          {col.label}
        </Text>
        {active ? <Ionicons name={sortDir === "asc" ? "arrow-up" : "arrow-down"} size={11} color={colors.textPrimary} /> : null}
      </>
    );
    const style = [styles.thCell, { width: col.width, justifyContent: align } as const, isFirst ? styles.firstCol : null];
    return can ? (
      <Touchable
        key={col.key}
        feedback="row"
        onPress={() => onSort!(nextSort(sort!, col.key, col.sortDir ?? "desc"))}
        style={style}
        accessibilityRole="button"
        accessibilityLabel={`${col.label} sütununa göre sırala${active ? (sortDir === "asc" ? ", artan" : ", azalan") : ""}`}
      >
        {content}
      </Touchable>
    ) : (
      <View key={col.key} style={style}>
        {content}
      </View>
    );
  };

  const cell = (col: Column<T>, row: T) => (
    <View
      key={col.key}
      style={[styles.td, { width: col.width, height: rowHeight, alignItems: col.align === "right" ? "flex-end" : col.align === "center" ? "center" : "flex-start" }]}
    >
      {col.render(row)}
    </View>
  );

  const scrollWidth = columns.reduce((sum, col) => sum + col.width, 0);

  return (
    <View style={styles.table}>
      <View style={styles.fixed}>
        {head(first, true)}
        {rows.map((row, i) => {
          const body = cell(first, row);
          return onRowPress ? (
            <Touchable
              key={rowKey(row)}
              feedback="row"
              onPress={() => onRowPress(row)}
              style={[styles.rowFirst, i % 2 ? styles.zebra : null]}
              accessibilityRole="button"
              accessibilityLabel={rowLabel?.(row)}
            >
              {body}
            </Touchable>
          ) : (
            <View key={rowKey(row)} style={[styles.rowFirst, i % 2 ? styles.zebra : null]} accessible={Boolean(rowLabel)} accessibilityLabel={rowLabel?.(row)}>
              {body}
            </View>
          );
        })}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator bounces={false} style={styles.flex}>
        <View style={{ width: scrollWidth }}>
          <View style={styles.headRow}>{columns.map((col) => head(col))}</View>
          {rows.map((row, i) => (
            <View key={rowKey(row)} style={[styles.row, i % 2 ? styles.zebra : null]} importantForAccessibility={rowLabel ? "no-hide-descendants" : "auto"} accessibilityElementsHidden={Boolean(rowLabel)}>
              {columns.map((col) => cell(col, row))}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

/** Tablo hücresinde iki satırlık metin (üst kalın, alt soluk). */
export function CellText({ title, sub, strong, align, lines = 1 }: { title: React.ReactNode; sub?: string | null; strong?: boolean; align?: "left" | "right"; lines?: number }) {
  /* Hücre genişliğine sabitlenir: aksi hâlde uzun metin sütunu taşıp
     üç noktasız kesiliyordu ("Eryaman Spor – Batıkent"). */
  return (
    <View style={[styles.cellBox, align === "right" ? styles.cellRight : null]}>
      <Text style={strong ? styles.cellStrong : styles.cell} numberOfLines={lines} {...textScale.dense}>
        {title}
      </Text>
      {sub ? (
        <Text style={styles.cellSub} numberOfLines={1} {...textScale.dense}>
          {sub}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  score: { ...type.numSmStrong },
  scoreStrong: { ...type.tableNumStrong },
  pill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: space.sm, paddingVertical: 3, borderRadius: radius.pill, alignSelf: "flex-start" },
  pillText: { ...type.labelXs },
  bar: { flexDirection: "row", alignItems: "center", gap: space.sm, flexWrap: "wrap" },
  barCount: { ...type.label, color: colors.textSecondary, flexShrink: 1 },
  barTools: { flexDirection: "row", alignItems: "center", gap: space.xs, marginLeft: "auto" },
  table: {
    flexDirection: "row",
    borderRadius: radius.xl,
    borderWidth: hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface1,
    overflow: "hidden",
  },
  fixed: { borderRightWidth: hairline, borderRightColor: colors.separator, backgroundColor: colors.surface1, zIndex: 1 },
  firstCol: { paddingLeft: space.md },
  headRow: { flexDirection: "row" },
  thCell: {
    height: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: space.sm,
    backgroundColor: colors.surface2,
    borderBottomWidth: hairline,
    borderBottomColor: colors.separator,
  },
  th: { ...type.labelXs, color: colors.textTertiary, flexShrink: 1 },
  thOn: { color: colors.textPrimary },
  row: { flexDirection: "row", borderBottomWidth: hairline, borderBottomColor: colors.separator },
  rowFirst: { borderBottomWidth: hairline, borderBottomColor: colors.separator, paddingLeft: space.xs },
  zebra: { backgroundColor: colors.surface2 },
  td: { justifyContent: "center", paddingHorizontal: space.sm },
  cellBox: { alignSelf: "stretch" },
  cell: { ...type.bodySm, color: colors.textPrimary },
  cellStrong: { ...type.labelSm, color: colors.textPrimary },
  cellSub: { ...type.meta, color: colors.textTertiary },
  cellRight: { alignItems: "flex-end" },
});
