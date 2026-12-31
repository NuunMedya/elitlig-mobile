/**
 * BUGÜN PAYLAŞ — ilin maçlarından ve seçili ligin tablosundan hazır öneriler.
 * Dokun: verisi dolu önizleme açılır. Paylaşılan içerik işaretlenir ve
 * listenin altına iner; işaret elle de konup kaldırılır.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import React, { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Chip, ChipGroup, EmptyState, ErrorState, SectionHeader, SkeletonListRow, TeamLogo, IconTile, Touchable, type IconTileTone } from "@/components/ui";
import { Lines } from "@/components/admin/tools/ToolKit";
import { useTeamLogos } from "@/hooks/useTeamLogos";
import { markShared } from "@/lib/admin/contentPool/poolMemory";
import { addDays, buildSuggestions, dayKey, SECTION_ORDER, SECTION_TITLES, type Suggestion, type SuggestionKind } from "@/lib/admin/contentPool/suggestions";
import { getMatches } from "@/lib/api/matches";
import { rangeLabel } from "@/lib/api/weeklyAwards";
import type { ApiMatch } from "@/lib/types";
import { useScope } from "@/providers/ScopeProvider";
import { colors, layout, space, textScale, type } from "@/theme";

import { jobOfSuggestion, toSuggestMatch, type PoolJob } from "./poolJobs";
import { usePoolWeekly } from "./PoolShareHost";
import { updatePoolMemory, usePoolMemory } from "./usePoolMemory";

const ICONS: Record<SuggestionKind, { icon: keyof typeof Ionicons.glyphMap; tone: IconTileTone }> = {
  result: { icon: "football", tone: "mint" },
  "match-day": { icon: "calendar", tone: "violet" },
  "day-results": { icon: "list", tone: "mint" },
  "day-fixtures": { icon: "list", tone: "violet" },
  weekly: { icon: "star", tone: "gold" },
  standings: { icon: "podium", tone: "cyan" },
  players: { icon: "flame", tone: "red" },
};

/** Son bir hafta ve önümüzdeki günler; bütün ligler ya da yalnız seçili lig. */
export function usePoolWindow(allLeagues: boolean) {
  const scope = useScope();
  const today = dayKey(new Date());
  const query = useQuery({
    queryKey: ["admin", "contentPool", "window", scope.cityId, allLeagues ? "all" : scope.leagueId, today],
    queryFn: () =>
      getMatches({ cityId: scope.cityId ?? undefined, cityName: scope.cityLabel || undefined, leagueId: allLeagues ? undefined : scope.leagueId ?? undefined, dateFrom: addDays(today, -14), dateTo: addDays(today, 14), limit: 500 }),
    enabled: scope.cityId != null && (allLeagues || scope.leagueId != null),
    staleTime: 60_000,
  });
  return { ...query, scope, today };
}

export function useSuggestions() {
  const { memory, ready } = usePoolMemory();
  const window = usePoolWindow(memory.allLeagues);
  const weekly = usePoolWeekly(true);
  const { scope, today } = window;
  const suggestions = useMemo(
    () =>
      buildSuggestions({
        matches: (window.data ?? []).map(toSuggestMatch),
        leagueId: scope.leagueId,
        seasonId: scope.seasonId,
        leagueName: scope.leagueLabel,
        weekly: weekly.set ? { id: weekly.set.id, label: rangeLabel(weekly.set.start_date, weekly.set.end_date), publishedDay: String(weekly.set.published_at ?? "").slice(0, 10) } : null,
        today,
      }),
    [window.data, scope.leagueId, scope.seasonId, scope.leagueLabel, weekly.set, today],
  );
  const waiting = suggestions.filter((s) => !memory.shared[s.key]).length;
  return { suggestions, waiting, memory, memoryReady: ready, window, refetch: () => Promise.all([window.refetch(), weekly.refetch()]) };
}

export function TodayTab({ state, onOpen, onBatch }: { state: ReturnType<typeof useSuggestions>; onOpen: (job: PoolJob) => void; onBatch: () => void }) {
  const { suggestions, waiting, memory, memoryReady, window } = state;
  const { scope } = window;
  const teams = useTeamLogos();
  const byId = useMemo(() => new Map((window.data ?? []).map((m) => [m.id, m])), [window.data]);

  const sections = SECTION_ORDER.map((key) => ({
    key,
    items: suggestions.filter((s) => s.section === key).sort((a, b) => Number(Boolean(memory.shared[a.key])) - Number(Boolean(memory.shared[b.key]))),
  })).filter((s) => s.items.length);

  return (
    <View style={styles.root}>
      <ChipGroup style={styles.chips}>
        <Chip icon="location-outline" label={scope.cityLabel || "İl seç"} onPress={() => scope.openScopeSheet("city")} />
        <Chip icon="trophy-outline" label={[scope.leagueLabel, scope.seasonLabel].filter(Boolean).join(" · ") || "Lig seç"} onPress={() => scope.openScopeSheet("league")} />
        <Chip label="Bütün ligler" selected={memory.allLeagues} onPress={() => updatePoolMemory((m) => ({ ...m, allLeagues: !m.allLeagues }))} />
      </ChipGroup>

      {window.isError ? (
        <ErrorState variant="inline" error={window.error} onRetry={window.refetch} />
      ) : !memoryReady || scope.loading || window.isLoading ? (
        <View style={styles.gap}>
          <SkeletonListRow />
          <SkeletonListRow />
          <SkeletonListRow />
        </View>
      ) : !sections.length ? (
        <EmptyState
          icon="images-outline"
          title="Bugün için öneri yok"
          body={scope.cityId == null ? "Önce il ve lig seç." : "Dün ve bugün biten, bugün ve yarın oynanacak maçlar burada hazır gelir."}
          action={scope.cityId == null ? { label: "Lig seç", onPress: () => scope.openScopeSheet() } : { label: "Haftadan seç", onPress: onBatch }}
        />
      ) : (
        <>
          <Text style={styles.summary} {...textScale.dense}>
            {waiting ? `${waiting} içerik paylaşılmayı bekliyor` : "Hepsi paylaşıldı"}
          </Text>
          {sections.map((section) => {
            const matchCount = section.items.filter((s) => s.match).length;
            return (
              <View key={section.key} style={styles.gap}>
                <SectionHeader title={SECTION_TITLES[section.key]} inset="flush" action={matchCount > 1 ? { label: "Toplu hazırla", onPress: onBatch } : undefined} />
                <Lines inset={72}>
                  {section.items.map((s) => (
                    <SuggestionRow key={s.key} s={s} raw={s.match ? byId.get(s.match.id) : undefined} teams={teams} shared={Boolean(memory.shared[s.key])} onOpen={() => onOpen(jobOfSuggestion(s))} />
                  ))}
                </Lines>
              </View>
            );
          })}
        </>
      )}
    </View>
  );
}

function SuggestionRow({ s, raw, teams, shared, onOpen }: { s: Suggestion; raw?: ApiMatch; teams: ReturnType<typeof useTeamLogos>; shared: boolean; onOpen: () => void }) {
  const tile = ICONS[s.kind];
  return (
    <View style={styles.row}>
      <Touchable feedback="row" onPress={onOpen} style={styles.main} accessibilityRole="button" accessibilityLabel={`${s.title}. ${s.detail}${shared ? ". Paylaşıldı" : ""}`} accessibilityHint="Hazır görseli açar">
        {raw ? (
          <View style={styles.logos}>
            <TeamLogo logo={teams.logoFor(raw.home_team_id, raw.first_team_name)} name={raw.first_team_name} size={24} />
            <TeamLogo logo={teams.logoFor(raw.away_team_id, raw.second_team_name)} name={raw.second_team_name} size={24} />
          </View>
        ) : (
          <IconTile icon={tile.icon} tone={tile.tone} size={40} glow={false} />
        )}
        <View style={styles.texts}>
          <Text style={[styles.title, shared ? styles.titleDone : null]} numberOfLines={2} {...textScale.dense}>
            {s.title}
          </Text>
          <Text style={styles.detail} numberOfLines={1} {...textScale.dense}>
            {[s.kind === "result" ? "Maç sonucu" : s.kind === "match-day" ? "Maç günü" : null, s.detail].filter(Boolean).join(" · ")}
          </Text>
        </View>
      </Touchable>
      <Touchable
        feedback="icon"
        haptic="selection"
        onPress={() => updatePoolMemory((m) => markShared(m, s.key, !shared))}
        style={styles.check}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: shared }}
        accessibilityLabel={`${s.title} paylaşıldı`}
      >
        <Ionicons name={shared ? "checkmark-circle" : "ellipse-outline"} size={24} color={shared ? colors.win : colors.textTertiary} />
      </Touchable>
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { marginHorizontal: -layout.screenPadding },
  root: { gap: space.md },
  gap: { gap: space.sm },
  summary: { ...type.bodySm, color: colors.textSecondary },
  row: { flexDirection: "row", alignItems: "center" },
  main: { flex: 1, minWidth: 0, minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, paddingLeft: layout.screenPadding, paddingVertical: space.sm },
  logos: { width: 40, flexDirection: "row", justifyContent: "space-between", },
  texts: { flex: 1, minWidth: 0, gap: space.xxs },
  title: { ...type.label, color: colors.textPrimary },
  titleDone: { color: colors.textTertiary },
  detail: { ...type.caption, color: colors.textTertiary },
  check: { width: 52, minHeight: 52, alignItems: "center", justifyContent: "center" },
});
