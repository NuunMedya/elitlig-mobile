/**
 * ÇAĞRI MERKEZİ → KAYITLAR — çağrı merkezinin bütün hareketleri tek zaman
 * çizelgesinde (web: editor_pages/venues/ActivityLog.js).
 *
 * Kart hareketleri (açılış, notlar, durum / tür değişiklikleri, maçın
 * ayarlanması) ve takım görüşmeleri gün başlıklarıyla, en yeni üstte. Tür
 * çipleri (Tümü / Görüşmeler / Kart hareketleri / Ayarlanan maçlar) ekranda,
 * takım ve tarih aralığı alttan açılan sayfadadır; etkin süzgeçler çip olarak
 * görünür. Görüşme satırından takım aranır.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { FlatList, StyleSheet, Text, View, type FlatListProps } from "react-native";

import { DateField, SelectField } from "@/components/admin";
import { BottomSheet, Button, Chip, ChipGroup, EmptyState, ErrorState, Input, SkeletonCard, Touchable, toneColors, useRefresh } from "@/components/ui";
import { callCenterExtraKeys, getCalls, getTaskEvents, type CallLog, type TaskEvent } from "@/lib/api/admin/callCenter";
import { formatDateShort, formatDayHeading, timeAgo } from "@/lib/format";
import { colors, hairline, layout, radius, space, textScale, type } from "@/theme";

import { fold, outcomeMeta } from "./ccUtils";
import { useReachTeam } from "./useReachTeam";

type ScrollProps = Pick<FlatListProps<LogRow>, "onScroll" | "scrollEventThrottle">;

type LogType = "" | "calls" | "cards" | "matched";
const LOG_FILTERS: { key: LogType; label: string }[] = [
  { key: "", label: "Tümü" },
  { key: "calls", label: "Görüşmeler" },
  { key: "cards", label: "Kart hareketleri" },
  { key: "matched", label: "Ayarlanan maçlar" },
];

const EVENT_LABELS: Record<string, string> = {
  created: "Kart açıldı",
  note: "Süreç notu",
  stage: "Durum",
  kind: "Tür değişti",
  options: "Saat seçenekleri",
  matched: "Maç ayarlandı",
  reopened: "Yeniden açıldı",
};
const EVENT_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  created: "add-circle-outline",
  note: "chatbubble-outline",
  stage: "arrow-forward-circle-outline",
  kind: "shuffle-outline",
  options: "calendar-outline",
  matched: "football-outline",
  reopened: "refresh-circle-outline",
};

type LogRow =
  | (CallLog & { source: "call"; key: string; at: string | null })
  | (TaskEvent & { source: "card"; key: string; at: string | null });

const localDay = (value?: string | null) => {
  const d = new Date(value || 0);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function filterLog(rows: LogRow[], f: { type: LogType; teamId: number | null; from: string | null; to: string | null; query: string }): LogRow[] {
  const q = fold(f.query).trim();
  return rows.filter((row) => {
    if (f.type === "cards" && row.source !== "card") return false;
    if (f.type === "calls" && row.source !== "call") return false;
    if (f.type === "matched" && !(row.source === "card" && row.type === "matched")) return false;
    if (f.teamId && Number(row.team_id) !== f.teamId) return false;
    const day = localDay(row.at);
    if (f.from && day < f.from) return false;
    if (f.to && day > f.to) return false;
    if (!q) return true;
    const hay = fold(
      row.source === "call"
        ? [row.team_name, row.note, row.outcome_label].filter(Boolean).join(" ")
        : [row.team_name, row.text, row.task_title].filter(Boolean).join(" "),
    );
    return q.split(/\s+/).every((w) => hay.includes(w));
  });
}

type Item = { kind: "day"; key: string; label: string } | { kind: "row"; key: string; row: LogRow };

export function ActivityTab({ enabled, scrollProps }: { enabled: boolean; scrollProps?: ScrollProps }) {
  const reach = useReachTeam();
  const [type, setType] = useState<LogType>("");
  const [query, setQuery] = useState("");
  const [teamId, setTeamId] = useState<number | null>(null);
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);

  const logQuery = useQuery({
    queryKey: [...callCenterExtraKeys.events(), "merged"],
    queryFn: async (): Promise<LogRow[]> => {
      const [events, calls] = await Promise.all([getTaskEvents(200).catch(() => ({ items: [] as TaskEvent[] })), getCalls(null, 200)]);
      return [
        ...(events.items ?? []).map((e): LogRow => ({ ...e, source: "card", key: `e-${e.id}`, at: e.created_at })),
        ...(calls.items ?? []).map((c): LogRow => ({ ...c, source: "call", key: `c-${c.call_id}`, at: c.created_at })),
      ].sort((a, b) => new Date(b.at || 0).getTime() - new Date(a.at || 0).getTime());
    },
    enabled,
    staleTime: 20_000,
    retry: false,
  });
  const refresh = useRefresh(logQuery.refetch, { refreshing: logQuery.isRefetching });

  const all = useMemo(() => logQuery.data ?? [], [logQuery.data]);
  const teamOptions = useMemo(() => {
    const map = new Map<number, string>();
    all.forEach((r) => r.team_id && r.team_name && map.set(Number(r.team_id), r.team_name));
    return Array.from(map.entries())
      .sort((a, b) => a[1].localeCompare(b[1], "tr"))
      .map(([value, label]) => ({ value, label }));
  }, [all]);
  const visible = useMemo(() => filterLog(all, { type, teamId, from, to, query }), [all, type, teamId, from, to, query]);
  const items = useMemo<Item[]>(() => {
    const out: Item[] = [];
    let last = "";
    for (const row of visible) {
      const day = localDay(row.at);
      if (day !== last) {
        out.push({ kind: "day", key: `d-${day}-${row.key}`, label: formatDayHeading(row.at) });
        last = day;
      }
      out.push({ kind: "row", key: row.key, row });
    }
    return out;
  }, [visible]);

  const counts = { calls: all.filter((r) => r.source === "call").length, cards: all.filter((r) => r.source === "card").length };
  const teamName = teamOptions.find((t) => t.value === teamId)?.label;
  const active = Number(Boolean(teamId)) + Number(Boolean(from)) + Number(Boolean(to));
  const clear = () => {
    setTeamId(null);
    setFrom(null);
    setTo(null);
    setType("");
    setQuery("");
  };

  return (
    <View style={styles.flex}>
      {logQuery.isLoading ? (
        <View style={styles.skeleton}>
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </View>
      ) : logQuery.isError && !logQuery.data ? (
        <ErrorState error={logQuery.error} onRetry={logQuery.refetch} />
      ) : (
        <FlatList
          {...scrollProps}
          data={items}
          keyExtractor={(i) => i.key}
          contentContainerStyle={styles.list}
          refreshControl={refresh.control}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={12}
          renderItem={({ item }) =>
            item.kind === "day" ? (
              <Text style={styles.day} {...textScale.dense}>
                {item.label}
              </Text>
            ) : (
              <LogLine row={item.row} onCall={(id) => void reach(id, "call")} />
            )
          }
          ListHeaderComponent={
            <View style={styles.header}>
              <View style={styles.searchRow}>
                <View style={styles.flex}>
                  <Input variant="search" value={query} onChangeText={setQuery} placeholder="Takım, kart ya da notta ara" leadingIcon="search" returnKeyType="search" />
                </View>
                <Touchable feedback="icon" haptic="selection" onPress={() => setSheet(true)} accessibilityRole="button" accessibilityLabel="Süzgeçler" style={styles.filterButton}>
                  <Ionicons name="options-outline" size={20} color={active ? colors.brand : colors.textPrimary} />
                </Touchable>
              </View>
              <ChipGroup contentPadding={0}>
                {LOG_FILTERS.map((f) => (
                  <Chip
                    key={f.key || "all"}
                    label={f.label}
                    count={f.key === "calls" ? counts.calls : f.key === "cards" ? counts.cards : f.key === "" ? all.length : undefined}
                    selected={type === f.key}
                    onPress={() => setType(f.key)}
                  />
                ))}
              </ChipGroup>
              {active ? (
                <ChipGroup contentPadding={0}>
                  {teamId ? <Chip label={teamName || "Takım"} icon="shield-outline" selected onDismiss={() => setTeamId(null)} /> : null}
                  {from ? <Chip label={`Başlangıç ${formatDateShort(from)}`} icon="calendar-outline" selected onDismiss={() => setFrom(null)} /> : null}
                  {to ? <Chip label={`Bitiş ${formatDateShort(to)}`} icon="calendar-outline" selected onDismiss={() => setTo(null)} /> : null}
                </ChipGroup>
              ) : null}
              <Text style={styles.muted} {...textScale.dense}>
                Son {all.length} hareket · {counts.calls} görüşme · {counts.cards} kart hareketi
              </Text>
            </View>
          }
          ListEmptyComponent={
            <EmptyState
              variant="inline"
              icon="time-outline"
              title={all.length ? "Süzgece uyan kayıt yok" : "Henüz kayıt yok"}
              body={all.length ? "Aramayı ya da süzgeçleri temizleyin." : "Görüşmeler ve kart hareketleri burada birikir."}
              action={all.length ? { label: "Süzgeçleri temizle", onPress: clear } : undefined}
            />
          }
        />
      )}

      <BottomSheet visible={sheet} onClose={() => setSheet(false)} title="Kayıt süzgeçleri" snap="full">
        <View style={styles.sheet}>
          <SelectField<number> label="Takım" value={teamId} onChange={setTeamId} options={teamOptions} placeholder="Tüm takımlar" clearable icon="shield-outline" />
          <DateField label="Başlangıç tarihi" value={from} onChange={setFrom} clearable placeholder="Başlangıç yok" />
          <DateField label="Bitiş tarihi" value={to} onChange={setTo} clearable placeholder="Bitiş yok" />
          <Button label="Uygula" icon="checkmark" onPress={() => setSheet(false)} fullWidth />
          {active ? <Button label="Süzgeçleri temizle" variant="ghost" onPress={() => { setTeamId(null); setFrom(null); setTo(null); }} fullWidth /> : null}
        </View>
      </BottomSheet>
    </View>
  );
}

function LogLine({ row, onCall }: { row: LogRow; onCall: (teamId: number) => void }) {
  if (row.source === "call") {
    const meta = outcomeMeta(row.outcome);
    const t = toneColors(meta.tone);
    return (
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: t.dim }]}>
          <Ionicons name={meta.icon} size={18} color={t.fg} />
        </View>
        <View style={styles.body}>
          <Text style={styles.title} numberOfLines={2} {...textScale.dense}>
            {row.team_name || `Takım #${row.team_id}`} · <Text style={{ color: t.fg }}>{row.outcome_label || meta.label}</Text>
          </Text>
          {row.slot_label ? (
            <Text style={styles.muted} {...textScale.dense}>
              {row.venue_name ? `${row.venue_name} · ` : ""}
              {row.slot_label}
            </Text>
          ) : null}
          {row.note ? (
            <Text style={styles.note} {...textScale.long}>
              {row.note}
            </Text>
          ) : null}
          {row.callback_at ? (
            <Text style={styles.muted} {...textScale.dense}>
              Geri dönüş: {formatDateShort(row.callback_at)} {new Date(row.callback_at).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}
            </Text>
          ) : null}
        </View>
        <View style={styles.side}>
          <Text style={styles.muted} {...textScale.badge}>
            {timeAgo(row.at)}
          </Text>
          {row.team_id ? (
            <Touchable feedback="icon" haptic="light" onPress={() => onCall(Number(row.team_id))} accessibilityRole="button" accessibilityLabel={`${row.team_name || "Takım"} ara`} style={styles.callBtn}>
              <Ionicons name="call-outline" size={18} color={colors.win} />
            </Touchable>
          ) : null}
        </View>
      </View>
    );
  }
  const change = ["stage", "kind", "reopened"].includes(row.type) && row.to_label ? `: ${row.from_label} → ${row.to_label}` : "";
  return (
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: colors.surface3 }]}>
        <Ionicons name={EVENT_ICONS[row.type] ?? "ellipse-outline"} size={18} color={colors.textSecondary} />
      </View>
      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={2} {...textScale.dense}>
          {row.task_title || "Kart"}
        </Text>
        <Text style={styles.muted} {...textScale.dense}>
          {(EVENT_LABELS[row.type] ?? row.type) + change}
          {row.team_name ? ` · ${row.team_name}` : ""}
          {row.author ? ` · ${row.author}` : ""}
        </Text>
        {row.text ? (
          <Text style={styles.note} {...textScale.long}>
            {row.text}
          </Text>
        ) : null}
      </View>
      <View style={styles.side}>
        <Text style={styles.muted} {...textScale.badge}>
          {timeAgo(row.at)}
        </Text>
      </View>
    </View>
  );
}


const styles = StyleSheet.create({
  flex: { flex: 1 },
  skeleton: { paddingHorizontal: layout.screenPadding, paddingTop: space.sm, gap: space.sm },
  list: { paddingHorizontal: layout.screenPadding, paddingTop: space.sm, paddingBottom: space.giant * 2, flexGrow: 1 },
  header: { gap: space.md, marginBottom: space.sm },
  searchRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  filterButton: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
  },
  day: { ...type.labelSm, color: colors.textTertiary, marginTop: space.md, marginBottom: space.xs },
  row: { flexDirection: "row", gap: space.md, paddingVertical: space.md, borderBottomWidth: hairline, borderBottomColor: colors.border },
  icon: { width: 36, height: 36, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  body: { flex: 1, minWidth: 0, gap: space.xxs },
  side: { alignItems: "flex-end", gap: space.xs },
  title: { ...type.label, color: colors.textPrimary },
  note: { ...type.bodySm, color: colors.textSecondary },
  muted: { ...type.caption, color: colors.textTertiary },
  callBtn: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  sheet: { gap: space.md, paddingBottom: space.xl },
});
