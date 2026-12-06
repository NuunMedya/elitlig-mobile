/**
 * MatchFilterSheet — Maçlar ekranının AŞAMALI ÇOKLU SÜZGECİ.
 *
 *   1. İL     → birden çok il seçilebilir; hiçbiri = Tüm Türkiye.
 *   2. LİG    → yalnız seçili illerin ligleri, İL BAŞLIKLARI ALTINDA gruplu.
 *               Bir ilde lig seçilmezse o ilin bütün ligleri gelir.
 *   3. SEZON  → yalnız seçili liglerin sezonları, "İL · LİG" başlığı altında.
 *               Sezon seçilmezse lig gün gün (seçili günün maçları) gelir.
 *   4. GRUP   → yalnız grubu olan seçili sezonlar; "LİG · SEZON" başlığı altında.
 *
 * KARIŞMAZ: her seçenek kendi ebeveyninin başlığı altında durur; Ankara'nın
 * ligleri İzmir'inkilerle aynı listeye dökülmez. Bir ebeveyni kaldırmak
 * altındaki seçimleri de kaldırır (bkz. hooks/useMatchFilter).
 *
 * TASLAK: seçimler sayfa içinde taslakta birikir; "Uygula" ile ekrana geçer.
 * Çoklu seçimde her dokunuşta listeyi yeniden çekmek hem yavaş hem kafa
 * karıştırıcıydı. "Sıfırla" taslağı Tüm Türkiye'ye döndürür.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQueries, useQuery } from "@tanstack/react-query";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, StyleSheet, Text, View, type ListRenderItemInfo } from "react-native";

import { BottomSheet, Button, EmptyState, IconTile, Input, SkeletonListRow, Touchable, type IconTileTone } from "@/components/ui";
import {
  EMPTY_FILTER,
  filterCounts,
  type FilterCity,
  type FilterLeague,
  type FilterSeason,
  type MatchFilter,
} from "@/hooks/useMatchFilter";
import { getCities, getLeagues, getSeasonGroups, getSeasons } from "@/lib/api/meta";
import { queryKeys } from "@/lib/queryKeys";
import { colors, fonts, hairline, layout, radius, space, textScale, type, upperTR } from "@/theme";

type Step = "city" | "league" | "season" | "group";

const STEPS: { key: Step; label: string; icon: keyof typeof Ionicons.glyphMap; tone: IconTileTone }[] = [
  { key: "city", label: "İl", icon: "location", tone: "cyan" },
  { key: "league", label: "Lig", icon: "trophy", tone: "violet" },
  { key: "season", label: "Sezon", icon: "calendar", tone: "pink" },
  { key: "group", label: "Grup", icon: "grid", tone: "cyan" },
];

const SEARCH_THRESHOLD = 12;

const fold = (value: string) => value.trim().toLocaleLowerCase("tr");

/* ─────────────────────────────── satır modeli ─────────────────────────────── */

type Row =
  | { key: string; kind: "header"; label: string }
  | { key: string; kind: "all"; label: string; caption: string; checked: boolean; action: () => void }
  | {
      key: string;
      kind: "option";
      label: string;
      caption?: string;
      checked: boolean;
      archived?: boolean;
      action: () => void;
    };

/* ──────────────────────────── saf ağaç işlemleri ──────────────────────────── */

function toggleCity(filter: MatchFilter, id: number, label: string): MatchFilter {
  const exists = filter.cities.some((city) => city.id === id);
  return {
    cities: exists
      ? filter.cities.filter((city) => city.id !== id)
      : [...filter.cities, { id, label, leagues: [] }],
  };
}

function mapCity(filter: MatchFilter, cityId: number, fn: (city: FilterCity) => FilterCity): MatchFilter {
  return { cities: filter.cities.map((city) => (city.id === cityId ? fn(city) : city)) };
}

function mapLeague(
  filter: MatchFilter,
  cityId: number,
  leagueId: number,
  fn: (league: FilterLeague) => FilterLeague,
): MatchFilter {
  return mapCity(filter, cityId, (city) => ({
    ...city,
    leagues: city.leagues.map((league) => (league.id === leagueId ? fn(league) : league)),
  }));
}

function mapSeason(
  filter: MatchFilter,
  cityId: number,
  leagueId: number,
  seasonId: number,
  fn: (season: FilterSeason) => FilterSeason,
): MatchFilter {
  return mapLeague(filter, cityId, leagueId, (league) => ({
    ...league,
    seasons: league.seasons.map((season) => (season.id === seasonId ? fn(season) : season)),
  }));
}

/* ═══════════════════════════════════ SAYFA ═══════════════════════════════════ */

export function MatchFilterSheet({
  visible,
  value,
  onClose,
  onApply,
}: {
  visible: boolean;
  value: MatchFilter;
  onClose: () => void;
  onApply: (next: MatchFilter) => void;
}) {
  const [draft, setDraft] = useState<MatchFilter>(value);
  const [step, setStep] = useState<Step>("city");
  const [search, setSearch] = useState("");

  // Her açılışta taslak ekrandaki süzgeçten başlar; adım ilk boş katmana açılır.
  useEffect(() => {
    if (!visible) return;
    setDraft(value);
    setSearch("");
    const counts = filterCounts(value);
    setStep(counts.cities ? "league" : "city");
  }, [visible, value]);

  const goStep = useCallback((next: Step) => {
    setStep(next);
    setSearch("");
  }, []);

  /* ───────────────────────────── veri ───────────────────────────── */

  const citiesQuery = useQuery({
    queryKey: queryKeys.cities(),
    queryFn: getCities,
    staleTime: 30 * 60_000,
    enabled: visible,
  });

  const leagueQueries = useQueries({
    queries: draft.cities.map((city) => ({
      queryKey: queryKeys.leagues(city.id),
      queryFn: () => getLeagues(city.id),
      staleTime: 10 * 60_000,
      enabled: visible,
    })),
  });

  const selectedLeagues = useMemo(
    () => draft.cities.flatMap((city) => city.leagues.map((league) => ({ city, league }))),
    [draft],
  );

  const seasonQueries = useQueries({
    queries: selectedLeagues.map(({ city, league }) => ({
      queryKey: queryKeys.seasons(city.id, league.id),
      queryFn: () => getSeasons(city.id, league.id),
      staleTime: 10 * 60_000,
      enabled: visible,
    })),
  });

  const selectedSeasons = useMemo(
    () =>
      selectedLeagues.flatMap(({ city, league }) => league.seasons.map((season) => ({ city, league, season }))),
    [selectedLeagues],
  );

  const groupQueries = useQueries({
    queries: selectedSeasons.map(({ season }) => ({
      queryKey: queryKeys.seasonGroups(season.id),
      queryFn: () => getSeasonGroups(season.id),
      staleTime: 10 * 60_000,
      enabled: visible,
      retry: false,
    })),
  });

  /** Grubu olan seçili sezon var mı — Grup adımı yalnız o zaman açılır. */
  const anyGroups = groupQueries.some((query) => (query.data?.length ?? 0) > 0);

  /* ───────────────────────────── satırlar ───────────────────────────── */

  const rows = useMemo<Row[]>(() => {
    const list: Row[] = [];

    if (step === "city") {
      list.push({
        key: "all-country",
        kind: "all",
        label: "Tüm Türkiye",
        caption: "Bütün illerin maçları",
        checked: draft.cities.length === 0,
        action: () => setDraft(EMPTY_FILTER),
      });
      const selected = new Set(draft.cities.map((city) => city.id));
      const cities = citiesQuery.data ?? [];
      // Seçili iller üstte: çoklu seçimde ne seçildiği tek bakışta görünsün.
      const ordered = [...cities.filter((c) => selected.has(c.id)), ...cities.filter((c) => !selected.has(c.id))];
      for (const city of ordered) {
        list.push({
          key: `c-${city.id}`,
          kind: "option",
          label: city.label,
          checked: selected.has(city.id),
          action: () => setDraft((current) => toggleCity(current, city.id, city.label)),
        });
      }
      return list;
    }

    if (step === "league") {
      draft.cities.forEach((city, index) => {
        list.push({ key: `h-${city.id}`, kind: "header", label: city.label });
        list.push({
          key: `all-${city.id}`,
          kind: "all",
          label: "Tüm ligler",
          caption: `${city.label} ilinin bütün maçları`,
          checked: city.leagues.length === 0,
          action: () => setDraft((current) => mapCity(current, city.id, (c) => ({ ...c, leagues: [] }))),
        });
        const leagues = leagueQueries[index]?.data ?? [];
        const selected = new Set(city.leagues.map((league) => league.id));
        for (const league of leagues) {
          list.push({
            key: `l-${city.id}-${league.id}`,
            kind: "option",
            label: league.label,
            checked: selected.has(league.id),
            archived: Boolean(league.is_archived),
            action: () =>
              setDraft((current) =>
                mapCity(current, city.id, (c) => ({
                  ...c,
                  leagues: c.leagues.some((l) => l.id === league.id)
                    ? c.leagues.filter((l) => l.id !== league.id)
                    : [...c.leagues, { id: league.id, label: league.label, seasons: [] }],
                })),
              ),
          });
        }
      });
      return list;
    }

    if (step === "season") {
      selectedLeagues.forEach(({ city, league }, index) => {
        list.push({ key: `h-${city.id}-${league.id}`, kind: "header", label: `${city.label} · ${league.label}` });
        list.push({
          key: `all-${league.id}`,
          kind: "all",
          label: "Sezon ayrımı yok",
          caption: "Seçili günün bütün maçları",
          checked: league.seasons.length === 0,
          action: () =>
            setDraft((current) => mapLeague(current, city.id, league.id, (l) => ({ ...l, seasons: [] }))),
        });
        const seasons = seasonQueries[index]?.data ?? [];
        const selected = new Set(league.seasons.map((season) => season.id));
        for (const season of seasons) {
          list.push({
            key: `s-${league.id}-${season.id}`,
            kind: "option",
            label: season.label,
            caption: season.season_year ? String(season.season_year) : undefined,
            checked: selected.has(season.id),
            archived: Boolean(season.is_archived),
            action: () =>
              setDraft((current) =>
                mapLeague(current, city.id, league.id, (l) => ({
                  ...l,
                  seasons: l.seasons.some((s) => s.id === season.id)
                    ? l.seasons.filter((s) => s.id !== season.id)
                    : [...l.seasons, { id: season.id, label: season.label, groups: [] }],
                })),
              ),
          });
        }
      });
      return list;
    }

    // GRUP
    selectedSeasons.forEach(({ city, league, season }, index) => {
      const groups = groupQueries[index]?.data ?? [];
      if (!groups.length) return;
      list.push({ key: `h-${season.id}`, kind: "header", label: `${league.label} · ${season.label}` });
      list.push({
        key: `all-${season.id}`,
        kind: "all",
        label: "Tüm gruplar",
        caption: "Sezonun bütün maçları",
        checked: season.groups.length === 0,
        action: () =>
          setDraft((current) => mapSeason(current, city.id, league.id, season.id, (s) => ({ ...s, groups: [] }))),
      });
      const selected = new Set(season.groups.map((group) => group.id));
      for (const group of groups) {
        list.push({
          key: `g-${season.id}-${group.id}`,
          kind: "option",
          label: group.label,
          caption: group.group_kind === "etap" ? "Eleme etabı" : group.team_count ? `${group.team_count} takım` : undefined,
          checked: selected.has(group.id),
          action: () =>
            setDraft((current) =>
              mapSeason(current, city.id, league.id, season.id, (s) => ({
                ...s,
                groups: s.groups.some((g) => g.id === group.id)
                  ? s.groups.filter((g) => g.id !== group.id)
                  : [...s.groups, { id: group.id, label: group.label, teamIds: group.team_ids ?? undefined }],
              })),
            ),
        });
      }
    });
    return list;
    // Sorgu dizileri her render'da yenidir; veri damgaları yeterli.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    step,
    draft,
    citiesQuery.data,
    selectedLeagues,
    selectedSeasons,
    leagueQueries.map((q) => q.dataUpdatedAt).join(),
    seasonQueries.map((q) => q.dataUpdatedAt).join(),
    groupQueries.map((q) => q.dataUpdatedAt).join(),
  ]);

  const showSearch = rows.filter((row) => row.kind === "option").length >= SEARCH_THRESHOLD;
  const filtered = useMemo(() => {
    const needle = fold(search);
    if (!needle) return rows;
    return rows.filter((row) => row.kind !== "option" || fold(row.label).includes(needle));
  }, [rows, search]);

  const loading =
    step === "city"
      ? citiesQuery.isLoading
      : step === "league"
        ? leagueQueries.some((q) => q.isLoading)
        : step === "season"
          ? seasonQueries.some((q) => q.isLoading)
          : groupQueries.some((q) => q.isLoading);

  /* ───────────────────────────── adım kartları ───────────────────────────── */

  const counts = filterCounts(draft);
  const values: Record<Step, string> = {
    city: !counts.cities ? "Tüm Türkiye" : counts.cities === 1 ? draft.cities[0].label : `${counts.cities} il`,
    league: !counts.cities ? "—" : !counts.leagues ? "Tümü" : counts.leagues === 1 ? selectedLeagues[0].league.label : `${counts.leagues} lig`,
    season: !counts.leagues ? "—" : !counts.seasons ? "Tümü" : counts.seasons === 1 ? selectedSeasons[0].season.label : `${counts.seasons} sezon`,
    group: !counts.seasons ? "—" : !anyGroups ? "Yok" : !counts.groups ? "Tümü" : `${counts.groups} grup`,
  };
  const disabled: Record<Step, boolean> = {
    city: false,
    league: !counts.cities,
    season: !counts.leagues,
    group: !counts.seasons || !anyGroups,
  };

  const nextStep: Step | null =
    step === "city" && counts.cities
      ? "league"
      : step === "league" && counts.leagues
        ? "season"
        : step === "season" && counts.seasons && anyGroups
          ? "group"
          : null;

  const empty = (() => {
    if (step === "league" && !counts.cities) return { title: "Önce il seç", body: "Lig seçmek için en az bir il seç." };
    if (step === "season" && !counts.leagues)
      return { title: "Önce lig seç", body: "Sezon seçmek için en az bir lig seç. Lig seçmezsen ilin bütün maçları gelir." };
    if (step === "group")
      return { title: "Grup yok", body: "Seçili sezonlarda grup tanımlanmamış." };
    return { title: "Sonuç yok", body: "Aramanı değiştirmeyi dene." };
  })();

  /* ───────────────────────────── eylemler ───────────────────────────── */

  const apply = useCallback(() => {
    onApply(draft);
    onClose();
  }, [draft, onApply, onClose]);

  const reset = useCallback(() => {
    setDraft(EMPTY_FILTER);
    setStep("city");
  }, []);

  const renderItem = useCallback(({ item }: ListRenderItemInfo<Row>) => <FilterRow row={item} />, []);

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Maçları süz"
      snap="full"
      scrollable={false}
      footer={
        <View style={styles.footer}>
          <Button label="Sıfırla" variant="secondary" onPress={reset} haptic="light" style={styles.footerSide} />
          {nextStep ? (
            <Button
              label="Sonraki"
              variant="secondary"
              icon="chevron-forward"
              iconPosition="right"
              onPress={() => goStep(nextStep)}
              haptic="light"
              style={styles.footerSide}
            />
          ) : null}
          <Button label="Uygula" onPress={apply} haptic="light" style={styles.footerMain} />
        </View>
      }
    >
      <View style={styles.body}>
        <View style={styles.steps} accessibilityRole="tablist">
          {STEPS.map((item, i) => (
            <StepCard
              key={item.key}
              step={item.key}
              label={item.label}
              icon={item.icon}
              tone={item.tone}
              index={i + 1}
              value={values[item.key]}
              active={item.key === step}
              disabled={disabled[item.key]}
              onPress={goStep}
            />
          ))}
        </View>

        {showSearch ? (
          <Input
            variant="search"
            size="sm"
            value={search}
            onChangeText={setSearch}
            placeholder={step === "city" ? "İl ara" : step === "league" ? "Lig ara" : step === "season" ? "Sezon ara" : "Grup ara"}
            autoCorrect={false}
            containerStyle={styles.search}
            accessibilityLabel="Listede ara"
          />
        ) : null}

        {loading && !filtered.some((row) => row.kind === "option") ? (
          <View style={styles.loading}>
            <SkeletonListRow count={6} avatar={false} />
          </View>
        ) : (
          <FlatList
            data={filtered}
            renderItem={renderItem}
            keyExtractor={rowKey}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={<EmptyState icon="options-outline" title={empty.title} body={empty.body} compact />}
          />
        )}
      </View>
    </BottomSheet>
  );
}

const rowKey = (row: Row) => row.key;

/* ─────────────────────────────── parçalar ─────────────────────────────── */

const FilterRow = React.memo(function FilterRow({ row }: { row: Row }) {
  if (row.kind === "header") {
    return (
      <View style={styles.groupHead}>
        <Text style={styles.groupLabel} numberOfLines={1} {...textScale.badge}>
          {upperTR(row.label)}
        </Text>
        <View style={styles.groupRule} />
      </View>
    );
  }
  const all = row.kind === "all";
  return (
    <Touchable
      feedback="row"
      haptic="selection"
      onPress={row.action}
      style={[styles.row, row.checked && styles.rowSelected]}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: row.checked }}
      accessibilityLabel={row.label}
    >
      {all ? (
        <View style={[styles.allIcon, row.checked && styles.allIconOn]}>
          <Ionicons name="layers" size={14} color={row.checked ? colors.textOnBrand : colors.brandAccent} />
        </View>
      ) : null}
      <View style={styles.rowText}>
        <Text style={[styles.rowLabel, row.checked && styles.rowLabelSelected]} numberOfLines={1} {...textScale.dense}>
          {row.label}
        </Text>
        {row.caption ? (
          <Text style={styles.rowCaption} numberOfLines={1} {...textScale.dense}>
            {row.caption}
          </Text>
        ) : null}
      </View>
      {row.kind === "option" && row.archived ? <Text style={styles.archived}>Arşiv</Text> : null}
      <View style={styles.rowSpacer} />
      {all ? (
        <View style={[styles.radio, row.checked && styles.radioOn]}>
          {row.checked ? <View style={styles.radioDot} /> : null}
        </View>
      ) : (
        <View style={[styles.box, row.checked && styles.boxOn]}>
          {row.checked ? <Ionicons name="checkmark" size={14} color={colors.textOnBrand} /> : null}
        </View>
      )}
    </Touchable>
  );
});

const StepCard = React.memo(function StepCard({
  step,
  label,
  icon,
  tone,
  index,
  value,
  active,
  disabled,
  onPress,
}: {
  step: Step;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  tone: IconTileTone;
  index: number;
  value: string;
  active: boolean;
  disabled: boolean;
  onPress: (step: Step) => void;
}) {
  const handlePress = useCallback(() => onPress(step), [onPress, step]);
  return (
    <Touchable
      feedback="row"
      haptic="selection"
      onPress={handlePress}
      disabled={disabled}
      style={[styles.step, active && styles.stepActive, disabled && styles.stepDisabled]}
      accessibilityRole="tab"
      accessibilityState={{ selected: active, disabled }}
      accessibilityLabel={`${label}: ${value}`}
    >
      <View style={styles.stepHead}>
        <IconTile icon={icon} tone={disabled ? "neutral" : tone} size={18} glow={false} />
        <Text style={[styles.stepLabel, active && styles.stepLabelActive]} numberOfLines={1} {...textScale.badge}>
          {index}. {upperTR(label)}
        </Text>
      </View>
      <Text style={styles.stepValue} numberOfLines={1} {...textScale.dense}>
        {value}
      </Text>
    </Touchable>
  );
});

const styles = StyleSheet.create({
  body: { flex: 1, paddingHorizontal: space.lg, paddingTop: space.sm },
  steps: { flexDirection: "row", gap: space.xs, marginBottom: space.md },
  step: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: space.s,
    paddingVertical: space.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surface2,
    borderWidth: hairline,
    borderColor: colors.glassLine,
    gap: space.xs,
  },
  stepActive: { backgroundColor: colors.brandDim, borderColor: colors.brandBorder },
  stepDisabled: { opacity: 0.5 },
  stepHead: { flexDirection: "row", alignItems: "center", gap: space.xs },
  stepLabel: { ...type.overline, color: colors.textTertiary, flexShrink: 1 },
  stepLabelActive: { color: colors.brandAccent },
  stepValue: { ...type.caption, fontFamily: fonts.semibold, color: colors.textPrimary },
  search: { marginBottom: space.sm },
  loading: { flex: 1 },
  listContent: { paddingBottom: space.md },
  footer: { flexDirection: "row", gap: space.sm },
  footerSide: { flexShrink: 0 },
  footerMain: { flex: 1 },
  groupHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingTop: space.lg,
    paddingBottom: space.s,
    paddingHorizontal: space.xs,
  },
  groupRule: { flex: 1, height: hairline, backgroundColor: colors.separator },
  groupLabel: { ...type.overline, color: colors.brandAccent, flexShrink: 1 },
  row: {
    height: layout.listRowHeight,
    marginBottom: space.xxs,
    flexDirection: "row",
    alignItems: "center",
    gap: space.m,
    paddingHorizontal: space.md,
    borderRadius: radius.lg,
  },
  rowSelected: { backgroundColor: colors.brandDim },
  rowText: { flexShrink: 1, gap: 1 },
  rowLabel: { ...type.h3, color: colors.textPrimary, flexShrink: 1 },
  rowLabelSelected: { color: colors.brandAccent, fontFamily: fonts.semibold },
  rowCaption: { ...type.caption, color: colors.textTertiary },
  rowSpacer: { flex: 1 },
  archived: { ...type.caption, color: colors.textTertiary },
  allIcon: {
    width: 28,
    height: 28,
    borderRadius: radius.pill,
    backgroundColor: colors.brandDim,
    alignItems: "center",
    justifyContent: "center",
  },
  allIconOn: { backgroundColor: colors.brand },
  box: {
    width: 22,
    height: 22,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  boxOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  radio: {
    width: 22,
    height: 22,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  radioOn: { borderColor: colors.brand },
  radioDot: { width: 12, height: 12, borderRadius: radius.pill, backgroundColor: colors.brand },
});
