/**
 * TASARLA — bütün içerik türleri. Dokununca doğrudan üretime gider:
 *   "Hızlı" türler      telefonun kendi çizimi (maç seç → önizleme → paylaş)
 *   diğerleri           uygulama içi stüdyo (maç isteyenlerde önce maç seçilir)
 * Sık ve son kullanılan türler en üstte durur.
 */

import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { AdminList, type FilterOption } from "@/components/admin";
import { TemplateCard } from "@/components/admin/broadcast/PoolParts";
import { usePoolMatches } from "@/components/admin/broadcast/PoolMatchShare";
import { Button, Chip, ChipGroup, MatchCard } from "@/components/ui";
import { useTeamLogos } from "@/hooks/useTeamLogos";
import { frequentIds, markUsed } from "@/lib/admin/contentPool/poolMemory";
import { CONTENT_TEMPLATES, TEMPLATE_CATEGORY_LABELS, TEMPLATE_CATEGORY_ORDER, templateById, type ContentTemplate, type TemplateCategory } from "@/lib/api/admin/contentPool";
import { matchState } from "@/lib/match";
import type { ApiMatch } from "@/lib/types";
import { colors, layout, space, textScale, type } from "@/theme";

import { FINISHED_FIRST, matchSharedKey, NATIVE_TEMPLATE, STUDIO_FIRST, STUDIO_NEEDS_MATCH, studioRoute, UPCOMING_ONLY, type PoolJob } from "./poolJobs";
import { updatePoolMemory, usePoolMemory } from "./usePoolMemory";

const fold = (text: string) => text.toLocaleLowerCase("tr-TR");
const LEAGUE_TABS = { standings: "puan", players: "oyuncular", fixtures: "fikstur" } as const;

/** Galeri kartı: stüdyoda açılan türde "Hızlı" rozeti çizilmez. */
const CARDS: ContentTemplate[] = CONTENT_TEMPLATES.map((t) => (STUDIO_FIRST.has(t.id) ? { ...t, native: undefined } : t));

export function TypesTab({ onOpen }: { onOpen: (job: PoolJob) => void }) {
  const router = useRouter();
  const teams = useTeamLogos();
  const { memory } = usePoolMemory();
  const [category, setCategory] = useState<TemplateCategory | "">("");
  const [q, setQ] = useState("");
  const [picking, setPicking] = useState<ContentTemplate | null>(null);
  const [matchQ, setMatchQ] = useState("");
  const pool = usePoolMatches(picking != null);

  const start = (t: ContentTemplate) => {
    updatePoolMemory((m) => markUsed(m, t.id));
    if (STUDIO_NEEDS_MATCH.has(t.id) || t.native === "match") {
      setMatchQ("");
      setPicking(t);
    } else if (!t.native || STUDIO_FIRST.has(t.id)) router.push(studioRoute({ sablon: t.id }) as never);
    else if (t.native === "player-compare") router.push("/oyuncu-karsilastir");
    else if (t.native === "team-compare") router.push("/h2h");
    else if (t.native === "weekly") onOpen({ kind: "weekly", template: NATIVE_TEMPLATE[t.id], webTemplate: t.id });
    else onOpen({ kind: "league", tab: LEAGUE_TABS[t.native as keyof typeof LEAGUE_TABS], webTemplate: t.id });
  };

  const pick = (m: ApiMatch) => {
    if (!picking) return;
    if (STUDIO_NEEDS_MATCH.has(picking.id)) return router.push(studioRoute({ sablon: picking.id, mac: m.id }) as never);
    const finished = matchState(m) === "finished";
    onOpen({ kind: "match", matchId: m.id, finished, template: NATIVE_TEMPLATE[picking.id], sharedKey: matchSharedKey(m.id, finished), webTemplate: picking.id });
  };

  const templates = useMemo(() => {
    const needle = fold(q.trim());
    return CARDS.filter((t) => (!category || t.category === category) && (!needle || fold(`${t.name} ${t.description}`).includes(needle)));
  }, [category, q]);
  const filters: FilterOption[] = [
    { key: "", label: "Tümü", count: CARDS.length },
    ...TEMPLATE_CATEGORY_ORDER.map((key) => ({ key, label: TEMPLATE_CATEGORY_LABELS[key], count: CARDS.filter((t) => t.category === key).length })),
  ];
  const frequent = frequentIds(memory).map(templateById).filter((t): t is ContentTemplate => t != null);

  const matches = useMemo(() => {
    const needle = fold(matchQ.trim());
    return pool.matches.filter((m) => {
      const state = matchState(m);
      if (picking && FINISHED_FIRST.has(picking.id) && state !== "finished") return false;
      if (picking && UPCOMING_ONLY.has(picking.id) && state === "finished") return false;
      return !needle || fold(`${m.first_team_name} ${m.second_team_name} ${m.match_field ?? ""}`).includes(needle);
    });
  }, [matchQ, pool.matches, picking]);

  if (picking) {
    return (
      <AdminList<ApiMatch>
        key="matches"
        data={matches}
        loading={pool.isLoading || !pool.scope.ready}
        error={pool.error}
        onRetry={pool.refetch}
        refreshing={pool.isRefetching}
        onRefresh={pool.refetch}
        search={matchQ}
        onSearch={setMatchQ}
        searchPlaceholder="Takım ya da saha ara"
        extraHeader={
          <View style={styles.pickHead}>
            <Button label="Türler" icon="chevron-back" variant="ghost" size="sm" onPress={() => setPicking(null)} />
            <View style={styles.pickText}>
              <Text style={styles.title} numberOfLines={1} {...textScale.dense}>
                {picking.name}: maçı seç
              </Text>
            </View>
            <Chip icon="trophy-outline" label={pool.scope.leagueLabel || "Lig seç"} onPress={() => pool.scope.openScopeSheet("league")} />
          </View>
        }
        keyExtractor={(m) => String(m.id)}
        emptyIcon="football-outline"
        emptyTitle="Uygun maç yok"
        emptyBody={matchQ ? `“${matchQ}” için eşleşen maç yok.` : FINISHED_FIRST.has(picking.id) ? "Bu ligde biten maç yok." : UPCOMING_ONLY.has(picking.id) ? "Bu ligde oynanacak maç yok." : "Bu ligde maç yok."}
        renderItem={({ item }) => (
          <MatchCard
            match={item}
            variant="compact"
            showDate
            homeLogo={teams.logoFor(item.home_team_id, item.first_team_name)}
            awayLogo={teams.logoFor(item.away_team_id, item.second_team_name)}
            onPress={() => pick(item)}
          />
        )}
      />
    );
  }

  return (
    <AdminList<ContentTemplate>
      key="types"
      data={templates}
      search={q}
      onSearch={setQ}
      searchPlaceholder="İçerik türü ara"
      filters={filters}
      filter={category}
      onFilter={(key) => setCategory(key as TemplateCategory | "")}
      keyExtractor={(t) => t.id}
      emptyIcon="images-outline"
      emptyTitle="Sonuç bulunamadı"
      emptyBody={q ? `“${q}” için eşleşen içerik türü yok.` : undefined}
      extraHeader={
        frequent.length && !q ? (
          <View style={styles.frequent}>
            <Text style={styles.meta} {...textScale.dense}>
              Sık kullandıkların
            </Text>
            <ChipGroup style={styles.chips}>
              {frequent.map((t) => (
                <Chip key={t.id} label={t.name} onPress={() => start(t)} />
              ))}
            </ChipGroup>
          </View>
        ) : null
      }
      renderItem={({ item }) => <TemplateCard item={item} onPress={() => start(item)} />}
    />
  );
}

const styles = StyleSheet.create({
  chips: { marginHorizontal: -layout.screenPadding },
  pickHead: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm },
  pickText: { flex: 1, minWidth: 140 },
  title: { ...type.h3, color: colors.textPrimary },
  meta: { ...type.caption, color: colors.textTertiary },
  frequent: { gap: space.xs },
});
