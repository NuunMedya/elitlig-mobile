/**
 * ÇAĞRI MERKEZİ → TAKIMLAR — "kimi arayalım?" için hazır takım listeleri
 * (web: editor_pages/venues/TeamLists.js).
 *
 * Dokuz liste (Tüm takımlar, Yeni kayıtlar, Son görüşülenler, Son maç alanlar,
 * Çok maç alanlar, Azalanlar, Güne göre, Esnek, Uzun süredir yok) çip şeridinde
 * sayaçlarıyla durur. İl, lig / sezon ve sıralama ALTTAN AÇILAN sayfadadır;
 * etkin süzgeçler çip olarak görünür ve çipten kaldırılır. Her satırda tek
 * dokunuşla Ara / WhatsApp / Görüşme kaydı bulunur. Satırlar 60'ar yüklenir.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import { Alert, FlatList, StyleSheet, Text, View, type FlatListProps } from "react-native";

import { SelectField } from "@/components/admin";
import {
  BottomSheet,
  Button,
  Chip,
  ChipGroup,
  EmptyState,
  ErrorState,
  Input,
  SkeletonCard,
  TeamLogo,
  Touchable,
  useRefresh,
  useToast,
  withAlpha,
} from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { leagueOptionsLoader, seasonOptionsLoader } from "@/lib/api/admin/lookups";
import {
  callCenterExtraKeys,
  callCenterKeys,
  getTeamLists,
  logCall,
  type CallInput,
  type PlanLead,
  type TeamListRow,
} from "@/lib/api/admin/callCenter";
import { formatDateShort, mediaUrl, timeAgo } from "@/lib/format";
import { useAuth } from "@/providers/AuthProvider";
import { colors, hairline, layout, radius, space, textScale, type } from "@/theme";

import { CallLogSheet } from "./LeadSheets";
import {
  DAYS,
  TEAM_LISTS,
  TEAM_SORTS,
  ageText,
  dayDistance,
  matchDateText,
  matchesTeamQuery,
  mostMatchesRows,
  sortTeamRows,
  todayDayValue,
  topSeasonText,
  type TeamListId,
  type TeamSort,
} from "./teamListUtils";
import { useReachTeam } from "./useReachTeam";

type ScrollProps = Pick<FlatListProps<TeamListRow>, "onScroll" | "scrollEventThrottle">;

const PAGE = 60;

export interface TeamListsTabProps {
  enabled: boolean;
  canManage: boolean;
  scrollProps?: ScrollProps;
  /** Satırdan yeni görüşme kartı açılsın (Görüşmeler sekmesine geçiş). */
  onOpenTeam?: (teamId: number) => void;
}

export function TeamListsTab({ enabled, canManage, scrollProps, onOpenTeam }: TeamListsTabProps) {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const reach = useReachTeam();

  const [list, setList] = useState<TeamListId>("all");
  const [day, setDay] = useState<number>(todayDayValue());
  const [query, setQuery] = useState("");
  const [city, setCity] = useState<string | null>(null);
  const [leagueId, setLeagueId] = useState<number | null>(null);
  const [seasonId, setSeasonId] = useState<number | null>(null);
  const [scopeLabel, setScopeLabel] = useState<string>("");
  const [sort, setSort] = useState<TeamSort>("default");
  const [limit, setLimit] = useState(PAGE);
  const [sheet, setSheet] = useState(false);
  const [logFor, setLogFor] = useState<PlanLead | null>(null);

  const scopeKey = seasonId ? `s:${seasonId}` : leagueId ? `l:${leagueId}` : "";
  const dataQuery = useQuery({
    queryKey: callCenterExtraKeys.teamLists(scopeKey),
    queryFn: () => getTeamLists(seasonId ? { seasonId: String(seasonId) } : leagueId ? { leagueId: String(leagueId) } : {}),
    enabled,
    staleTime: 30_000,
    retry: false,
  });
  const refresh = useRefresh(dataQuery.refetch, { refreshing: dataQuery.isRefetching });

  const lists = useMemo(() => {
    const base = dataQuery.data?.lists ?? {};
    return { ...base, most_matches: mostMatchesRows(base.all) };
  }, [dataQuery.data]);

  const cities = useMemo(
    () => Array.from(new Set((lists.all ?? []).map((r) => r.city).filter((c): c is string => Boolean(c)))).sort((a, b) => a.localeCompare(b, "tr")),
    [lists],
  );
  const inCity = useCallback((row: TeamListRow) => !city || (row.registered_city || row.city) === city, [city]);
  const rowsOf = useCallback(
    (key: TeamListId): TeamListRow[] => {
      const raw = key === "by_day" ? lists.by_day?.[String(day)] : (lists as unknown as Record<string, TeamListRow[] | undefined>)[key];
      return (raw ?? []).filter(inCity);
    },
    [day, inCity, lists],
  );

  const visible = useMemo(
    () => sortTeamRows(rowsOf(list).filter((row) => matchesTeamQuery(row, query)), sort),
    [list, query, rowsOf, sort],
  );
  const shown = visible.slice(0, limit);
  const meta = TEAM_LISTS.find((m) => m.key === list) ?? TEAM_LISTS[0];
  const activeFilters = Number(Boolean(city)) + Number(Boolean(scopeKey)) + Number(sort !== "default");

  const resetPage = () => setLimit(PAGE);

  const logMutation = useMutation({
    mutationFn: (call: CallInput) => logCall(call),
    onSuccess: (result) => {
      setLogFor(null);
      void queryClient.invalidateQueries({ queryKey: callCenterKeys.all });
      void queryClient.invalidateQueries({ queryKey: ["todos"] });
      toast.show({ message: result.message || "Görüşme kaydedildi.", tone: "success" });
    },
    onError: (error) => Alert.alert("Görüşme kaydedilemedi", errorText(error)),
  });

  const openLog = useCallback((row: TeamListRow) => {
    // Takım satırı bir görüşme kartı değildir: salt-okunur "program" satırı gibi davranır (durum önerisi yok).
    setLogFor({
      id: `team-${row.team_id}`,
      source: "program",
      team_id: row.team_id,
      team_name: row.team_name,
      venue_id: null,
      venue_name: null,
      status: "candidate",
      slots: [],
      note: "",
    });
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: TeamListRow }) => (
      <TeamRowCard
        row={item}
        isNew={list === "new_teams"}
        canManage={canManage}
        onCall={() => void reach(item.team_id, "call").then((ok) => ok && canManage && openLog(item))}
        onWhatsApp={() => void reach(item.team_id, "wa").then((ok) => ok && canManage && openLog(item))}
        onLog={() => openLog(item)}
        onOpen={onOpenTeam ? () => onOpenTeam(item.team_id) : undefined}
      />
    ),
    [canManage, list, onOpenTeam, openLog, reach],
  );

  return (
    <View style={styles.flex}>
      {dataQuery.isLoading ? (
        <View style={styles.skeleton}>
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </View>
      ) : dataQuery.isError && !dataQuery.data ? (
        <ErrorState error={dataQuery.error} onRetry={dataQuery.refetch} />
      ) : (
        <FlatList
          {...scrollProps}
          data={shown}
          keyExtractor={(item) => String(item.team_id)}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={refresh.control}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          initialNumToRender={8}
          onEndReachedThreshold={0.6}
          onEndReached={() => shown.length < visible.length && setLimit((v) => v + PAGE)}
          ItemSeparatorComponent={Separator}
          ListHeaderComponent={
            <View style={styles.header}>
              <View style={styles.searchRow}>
                <View style={styles.flex}>
                  <Input
                    variant="search"
                    value={query}
                    onChangeText={(v) => {
                      setQuery(v);
                      resetPage();
                    }}
                    placeholder="Takım, il ya da sezon ara"
                    leadingIcon="search"
                    returnKeyType="search"
                  />
                </View>
                <Touchable
                  feedback="icon"
                  haptic="selection"
                  onPress={() => setSheet(true)}
                  accessibilityRole="button"
                  accessibilityLabel={`Süzgeçler${activeFilters ? `, ${activeFilters} etkin` : ""}`}
                  style={styles.filterButton}
                >
                  <Ionicons name="options-outline" size={20} color={activeFilters ? colors.brand : colors.textPrimary} />
                  {activeFilters ? (
                    <View style={styles.filterDot}>
                      <Text style={styles.filterDotText} {...textScale.badge}>
                        {activeFilters}
                      </Text>
                    </View>
                  ) : null}
                </Touchable>
              </View>

              <ChipGroup contentPadding={0}>
                {TEAM_LISTS.map((m) => (
                  <Chip
                    key={m.key}
                    label={m.label}
                    icon={m.icon}
                    count={dataQuery.data ? rowsOf(m.key).length : undefined}
                    selected={list === m.key}
                    onPress={() => {
                      setList(m.key);
                      resetPage();
                    }}
                  />
                ))}
              </ChipGroup>

              {list === "by_day" ? (
                <ChipGroup contentPadding={0}>
                  {DAYS.map((d) => (
                    <Chip
                      key={d.value}
                      label={d.short}
                      count={(lists.by_day?.[String(d.value)] ?? []).filter(inCity).length}
                      selected={day === d.value}
                      onPress={() => {
                        setDay(d.value);
                        resetPage();
                      }}
                    />
                  ))}
                </ChipGroup>
              ) : null}

              {activeFilters ? (
                <ChipGroup contentPadding={0}>
                  {city ? <Chip label={city} icon="location-outline" selected onDismiss={() => setCity(null)} /> : null}
                  {scopeKey ? (
                    <Chip
                      label={scopeLabel || (seasonId ? "Sezon" : "Lig")}
                      icon="trophy-outline"
                      selected
                      onDismiss={() => {
                        setLeagueId(null);
                        setSeasonId(null);
                        setScopeLabel("");
                      }}
                    />
                  ) : null}
                  {sort !== "default" ? (
                    <Chip label={TEAM_SORTS.find((s) => s.key === sort)?.label ?? ""} icon="swap-vertical-outline" selected onDismiss={() => setSort("default")} />
                  ) : null}
                </ChipGroup>
              ) : null}

              <Text style={styles.hint} {...textScale.long}>
                {meta.hint}
              </Text>
            </View>
          }
          ListFooterComponent={
            visible.length > shown.length ? (
              <View style={styles.more}>
                <Text style={styles.hint} {...textScale.dense}>
                  {shown.length} / {visible.length} takım gösteriliyor
                </Text>
                <Button label={`${Math.min(PAGE, visible.length - shown.length)} takım daha`} variant="secondary" icon="chevron-down" onPress={() => setLimit((v) => v + PAGE)} />
              </View>
            ) : visible.length ? (
              <Text style={[styles.hint, styles.footCount]} {...textScale.dense}>
                {visible.length} takım
              </Text>
            ) : null
          }
          ListEmptyComponent={
            <EmptyState
              variant="inline"
              icon="people-outline"
              title={query ? "Aramaya uyan takım yok" : "Bu listede takım yok"}
              body={activeFilters ? "Seçilen il / lig / sezonda bu listeye giren takım yok." : "Başka bir liste seçin."}
              action={activeFilters ? { label: "Süzgeçleri temizle", onPress: () => { setCity(null); setLeagueId(null); setSeasonId(null); setScopeLabel(""); setSort("default"); } } : undefined}
            />
          }
        />
      )}

      <BottomSheet visible={sheet} onClose={() => setSheet(false)} title="Takım süzgeçleri" snap="full">
        <View style={styles.sheet}>
          <SelectField<string>
            label="İl"
            value={city}
            onChange={(v) => {
              setCity(v);
              resetPage();
            }}
            options={cities.map((c) => ({ value: c, label: c }))}
            placeholder="Tüm iller"
            clearable
            icon="location-outline"
          />
          <SelectField<number>
            label="Lig"
            value={leagueId}
            onChange={(v, option) => {
              setLeagueId(v);
              setSeasonId(null);
              setScopeLabel(v ? option?.label ?? "Lig" : "");
              resetPage();
            }}
            loadOptions={leagueOptionsLoader(user)}
            queryKey={["cc", "leagues"]}
            placeholder="Tüm ligler"
            clearable
            icon="trophy-outline"
          />
          <SelectField<number>
            label="Sezon"
            value={seasonId}
            onChange={(v, option) => {
              setSeasonId(v);
              setScopeLabel(v ? option?.label ?? "Sezon" : leagueId ? scopeLabel : "");
              resetPage();
            }}
            loadOptions={seasonOptionsLoader(user, { leagueId })}
            queryKey={["cc", "seasons", leagueId ?? 0]}
            placeholder="Tüm sezonlar"
            clearable
            icon="calendar-outline"
            hint="Lig / sezon seçilince son maçlar yalnız o kapsamdan hesaplanır."
          />
          <Text style={styles.sheetLabel} {...textScale.dense}>
            SIRALA
          </Text>
          <ChipGroup contentPadding={0}>
            {TEAM_SORTS.map((s) => (
              <Chip
                key={s.key}
                label={s.label}
                selected={sort === s.key}
                onPress={() => {
                  setSort(s.key);
                  resetPage();
                }}
              />
            ))}
          </ChipGroup>
          <Button label="Uygula" icon="checkmark" onPress={() => setSheet(false)} fullWidth />
        </View>
      </BottomSheet>

      <CallLogSheet lead={logFor} busy={logMutation.isPending} onClose={() => setLogFor(null)} onSave={(_lead, call) => logMutation.mutate(call)} />
    </View>
  );
}

function Separator() {
  return <View style={styles.sep} />;
}

/* ───────────────────────────── satır ───────────────────────────── */

function MatchLine({ icon, label, match }: { icon: keyof typeof Ionicons.glyphMap; label: string; match: NonNullable<TeamListRow["last_match"]> }) {
  return (
    <View style={styles.matchLine}>
      <Ionicons name={icon} size={13} color={colors.textTertiary} />
      <Text style={styles.matchText} numberOfLines={2} {...textScale.dense}>
        {label}: <Text style={styles.matchStrong}>{matchDateText(match)}</Text> ({dayDistance(match.date)})
        {match.opponent_name ? ` · Rakip: ${match.opponent_name}` : ""}
      </Text>
    </View>
  );
}

function TeamRowCard({
  row,
  isNew,
  canManage,
  onCall,
  onWhatsApp,
  onLog,
  onOpen,
}: {
  row: TeamListRow;
  isNew: boolean;
  canManage: boolean;
  onCall: () => void;
  onWhatsApp: () => void;
  onLog: () => void;
  onOpen?: () => void;
}) {
  const last = row.last_match;
  const taken = row.last_taken;
  const upcoming = taken?.date && (!last || taken.date > last.date) && taken.match_id !== last?.match_id ? taken : null;
  const city = isNew ? row.registered_city || row.city || "İl belirtilmedi" : row.city || "İl yok";

  return (
    <View style={[styles.card, row.inactive ? styles.cardInactive : null]}>
      <Touchable feedback="row" disabled={!onOpen} onPress={onOpen} accessibilityRole="button" accessibilityLabel={`${row.team_name}, takım kartı`} style={styles.top}>
        <TeamLogo name={row.team_name} logo={mediaUrl(row.team_logo || "")} size={40} />
        <View style={styles.titles}>
          <Text style={styles.title} numberOfLines={2} {...textScale.dense}>
            {row.team_name}
            {row.inactive ? "  · Pasif" : ""}
          </Text>
          <Text style={styles.meta} numberOfLines={1} {...textScale.dense}>
            {city}
            {isNew ? ` · ${ageText(row.created_at) || row.metric || ""}` : ""}
          </Text>
        </View>
        <View style={styles.total}>
          <Text style={styles.totalNum} {...textScale.dense}>
            {Number(row.total_matches) || 0}
          </Text>
          <Text style={styles.meta} {...textScale.badge}>
            maç
          </Text>
        </View>
      </Touchable>

      {row.top_season ? (
        <View style={styles.matchLine}>
          <Ionicons name="trophy-outline" size={13} color={colors.textTertiary} />
          <Text style={styles.matchText} numberOfLines={2} {...textScale.dense}>
            En çok: {topSeasonText(row.top_season)}
            {row.season_count ? ` · ${row.season_count} sezon` : ""}
          </Text>
        </View>
      ) : null}
      {last ? <MatchLine icon="football-outline" label="Son maç" match={last} /> : null}
      {upcoming ? <MatchLine icon="calendar-outline" label="Aldığı maç" match={upcoming} /> : null}
      {!last && !upcoming ? (
        <Text style={styles.meta} {...textScale.dense}>
          Oynadığı maç yok
        </Text>
      ) : null}

      {!isNew && (row.metric || row.summary) ? (
        <Text style={styles.summary} numberOfLines={2} {...textScale.long}>
          {[row.metric, row.summary].filter(Boolean).join(" · ")}
        </Text>
      ) : null}

      <Text style={styles.contact} numberOfLines={1} {...textScale.dense}>
        {row.last_contact_at
          ? `${row.last_contact_label ? `${row.last_contact_label} · ` : ""}${timeAgo(row.last_contact_at) || formatDateShort(row.last_contact_at)}`
          : "Görüşülmedi"}
      </Text>

      <View style={styles.actions}>
        <RowButton icon="call" label="Ara" onPress={onCall} win />
        <RowButton icon="logo-whatsapp" label="WhatsApp" onPress={onWhatsApp} win />
        {canManage ? <RowButton icon="create-outline" label="Görüşme" onPress={onLog} /> : null}
      </View>
    </View>
  );
}

function RowButton({ icon, label, onPress, win }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; win?: boolean }) {
  return (
    <Touchable
      feedback="icon"
      haptic="light"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.action, win ? { backgroundColor: withAlpha(colors.win, 0.12), borderColor: withAlpha(colors.win, 0.35) } : null]}
    >
      <Ionicons name={icon} size={18} color={win ? colors.win : colors.textPrimary} />
      <Text style={[styles.actionText, { color: win ? colors.win : colors.textPrimary }]} numberOfLines={1} {...textScale.badge}>
        {label}
      </Text>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  skeleton: { paddingHorizontal: layout.screenPadding, paddingTop: space.sm, gap: space.sm },
  list: { paddingHorizontal: layout.screenPadding, paddingTop: space.sm, paddingBottom: space.giant * 2, flexGrow: 1 },
  header: { gap: space.md, marginBottom: space.md },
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
  filterDot: {
    position: "absolute",
    top: 4,
    right: 4,
    minWidth: 16,
    height: 16,
    borderRadius: radius.pill,
    backgroundColor: colors.brand,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.xs,
  },
  filterDotText: { ...type.micro, color: colors.textOnBrand },
  hint: { ...type.caption, color: colors.textTertiary },
  footCount: { textAlign: "center", marginTop: space.md },
  more: { alignItems: "center", gap: space.sm, paddingTop: space.md },
  sep: { height: space.sm },
  sheet: { gap: space.md, paddingBottom: space.xl },
  sheetLabel: { ...type.labelSm, color: colors.textTertiary },
  card: {
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.surface1,
    borderWidth: hairline,
    borderColor: colors.glassLine,
  },
  cardInactive: { opacity: 0.7 },
  top: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 44 },
  titles: { flex: 1, minWidth: 0, gap: space.xxs },
  title: { ...type.h3, color: colors.textPrimary },
  meta: { ...type.caption, color: colors.textTertiary },
  total: { alignItems: "center", minWidth: 40 },
  totalNum: { ...type.h3, color: colors.textPrimary },
  matchLine: { flexDirection: "row", alignItems: "flex-start", gap: space.xs },
  matchText: { ...type.caption, color: colors.textSecondary, flex: 1 },
  matchStrong: { color: colors.textPrimary },
  summary: { ...type.bodySm, color: colors.textSecondary },
  contact: { ...type.caption, color: colors.textTertiary },
  actions: { flexDirection: "row", gap: space.sm, marginTop: space.xs },
  action: {
    flex: 1,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
    paddingHorizontal: space.sm,
  },
  actionText: { ...type.labelSm },
});
