/**
 * ÖZEL LİG SAYFASI (Junior Cup vb.) — web: /:portalSlug (src/portal/PortalPage).
 *
 * Sitede bir portal, seçilen ligleri ve bu liglerin sezonlarını kendi adı ve
 * logosuyla kısa bir adreste toplar. Uygulamada aynı içerik Arena diliyle:
 * sahne başlığı (portal kimliği) + lig/sezon seçimi + dört sekme
 * (Özet · Maçlar · Puan · Oyuncular). Haber ve disiplin, Lig sekmesi ile
 * Disiplin ekranına kapı olarak açılır (uçları kapsam bazlıdır).
 *
 * DERİN BAĞLANTI (lib/webPaths.ts site adresini buraya çevirir):
 *   /portal/juniorcup
 *   /portal/juniorcup?lig=105&sezon=150&sayfa=puan   (sayfa: ozet|maclar|puan|oyuncular)
 *
 * Portal listesi uçtan gelir (`/api/league-portals`); olmayan ya da kapalı
 * portal "bulunamadı" durumunu gösterir. Giriş gerekmez.
 *
 * Portal renk teması uygulanmaz: Arena kâğıt/sahne dili tüm ekranlarda aynı.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { GroupSeparator, groupRowStyle, groupStyles } from "@/components/league/shared";
import {
  Avatar,
  BottomSheet,
  Chip,
  ChipGroup,
  EmptyState,
  ErrorState,
  ListRow,
  MatchCard,
  PlayerRow,
  ScreenHeader,
  SectionHeader,
  SegmentedControl,
  Skeleton,
  SkeletonListRow,
  TeamRow,
  TeamRowHead,
  Tabs,
  refreshControlProps,
  useHeaderScroll,
  useRefresh,
  type SegmentedItem,
  type TabItem,
} from "@/components/ui";
import { getFixtures, getResults } from "@/lib/api/matches";
import { getPlayerRankings } from "@/lib/api/players";
import { findPortalBySlug, getLeaguePortals, PORTALS_QUERY_KEY, type LeaguePortal, type PortalLeague } from "@/lib/api/portals";
import { getStandings } from "@/lib/api/standings";
import { mediaUrl } from "@/lib/format";
import type { ApiMatch, PlayerSort, StandingRow } from "@/lib/types";
import { frame, colors, layout, space, type } from "@/theme";

type PortalTab = "ozet" | "maclar" | "puan" | "oyuncular";

const TAB_ITEMS: TabItem<PortalTab>[] = [
  { key: "ozet", label: "Özet" },
  { key: "maclar", label: "Maçlar" },
  { key: "puan", label: "Puan" },
  { key: "oyuncular", label: "Oyuncular" },
];

/** Sitedeki sayfa adları (anasayfa, maclar, puan-durumu, oyuncular) da kabul edilir. */
const TAB_ALIAS: Record<string, PortalTab> = {
  ozet: "ozet",
  anasayfa: "ozet",
  maclar: "maclar",
  puan: "puan",
  "puan-durumu": "puan",
  oyuncular: "oyuncular",
};

const PLAYER_ITEMS: SegmentedItem<PlayerSort>[] = [
  { key: "topScorers", label: "Gol krallığı" },
  { key: "mostValuable", label: "En değerli" },
];

const firstParam = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const asId = (value: string | undefined) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
};

const positionOf = (index: number, total: number) =>
  total <= 1 ? "single" : index === 0 ? "first" : index === total - 1 ? "last" : "middle";

export default function PortalScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ slug?: string; lig?: string; sezon?: string; sayfa?: string }>();
  const { scrollY, scrollProps } = useHeaderScroll();

  const portalsQuery = useQuery({ queryKey: PORTALS_QUERY_KEY, queryFn: getLeaguePortals, staleTime: 5 * 60_000 });
  const portal = useMemo(
    () => findPortalBySlug(portalsQuery.data, firstParam(params.slug)),
    [portalsQuery.data, params.slug]
  );

  const routeTab = TAB_ALIAS[String(firstParam(params.sayfa) ?? "").toLowerCase()] ?? "ozet";
  const [tab, setTab] = useState<PortalTab>(routeTab);
  useEffect(() => setTab(routeTab), [routeTab]);

  const [leagueId, setLeagueId] = useState<number | null>(null);
  const [seasonId, setSeasonId] = useState<number | null>(null);
  const [seasonSheet, setSeasonSheet] = useState(false);

  /* Kapsam: adresteki lig/sezon → portalın varsayılanı → ilk lig. */
  const routeLeague = asId(firstParam(params.lig));
  const routeSeason = asId(firstParam(params.sezon));
  useEffect(() => {
    if (!portal) return;
    const leagues = portal.leagues ?? [];
    const wanted = routeLeague ?? portal.defaultLeagueId ?? leagues[0]?.id ?? null;
    const league = leagues.find((l) => l.id === wanted) ?? leagues[0] ?? null;
    setLeagueId(league?.id ?? null);
    setSeasonId(
      routeSeason ??
        (league && league.id === portal.defaultLeagueId ? portal.defaultSeasonId : null) ??
        league?.defaultSeasonId ??
        league?.seasons[0]?.id ??
        null
    );
  }, [portal, routeLeague, routeSeason]);

  const league: PortalLeague | null = useMemo(
    () => portal?.leagues?.find((l) => l.id === leagueId) ?? null,
    [portal, leagueId]
  );
  const season = league?.seasons.find((s) => s.id === seasonId) ?? null;

  const pickLeague = useCallback(
    (next: PortalLeague) => {
      setLeagueId(next.id);
      setSeasonId(
        next.id === portal?.defaultLeagueId && portal.defaultSeasonId ? portal.defaultSeasonId : next.defaultSeasonId ?? next.seasons[0]?.id ?? null
      );
    },
    [portal]
  );

  const ready = leagueId != null && seasonId != null;
  const cityId = (league?.cityId ?? 0) as number;
  const scope = useMemo(() => ({ cityId, leagueId: leagueId ?? 0, seasonId: seasonId ?? 0 }), [cityId, leagueId, seasonId]);

  const standingsQuery = useQuery({
    queryKey: ["portal", "standings", scope] as const,
    queryFn: () => getStandings(scope),
    enabled: ready,
    staleTime: 60_000,
  });
  const resultsQuery = useQuery({
    queryKey: ["portal", "results", scope] as const,
    queryFn: () => getResults({ leagueId: scope.leagueId, seasonId: scope.seasonId, limit: 60 }),
    enabled: ready && (tab === "ozet" || tab === "maclar"),
    staleTime: 60_000,
  });
  const fixturesQuery = useQuery({
    queryKey: ["portal", "fixtures", scope] as const,
    queryFn: () => getFixtures({ leagueId: scope.leagueId, seasonId: scope.seasonId, limit: 60 }),
    enabled: ready && (tab === "ozet" || tab === "maclar"),
    staleTime: 60_000,
  });

  const [playerSort, setPlayerSort] = useState<PlayerSort>("topScorers");
  const playersQuery = useQuery({
    queryKey: ["portal", "players", scope, playerSort] as const,
    queryFn: () => getPlayerRankings(scope, playerSort),
    enabled: ready && (tab === "ozet" || tab === "oyuncular"),
    staleTime: 5 * 60_000,
  });

  const standings = useMemo(() => [...(standingsQuery.data ?? [])], [standingsQuery.data]);
  const logos = useMemo(() => {
    const byId = new Map<number, string | null>();
    const byName = new Map<string, string | null>();
    for (const row of standings) {
      byId.set(row.team_id, mediaUrl(row.logo));
      byName.set(row.team_name.trim().toLocaleLowerCase("tr-TR"), mediaUrl(row.logo));
    }
    return (name: string) => byName.get(name.trim().toLocaleLowerCase("tr-TR")) ?? null;
  }, [standings]);

  const results = useMemo(() => [...(resultsQuery.data ?? [])].sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`)), [resultsQuery.data]);
  const fixtures = useMemo(() => [...(fixturesQuery.data ?? [])].sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)), [fixturesQuery.data]);
  const players = useMemo(
    () => (playersQuery.data?.players ?? []).filter((p) => p.name && !/hükmen|hukmen|antpl/i.test(p.name)),
    [playersQuery.data]
  );

  const refresh = useRefresh(
    async () => {
      await Promise.all([
        portalsQuery.refetch(),
        ready ? standingsQuery.refetch() : null,
        ready && (tab === "ozet" || tab === "maclar") ? Promise.all([resultsQuery.refetch(), fixturesQuery.refetch()]) : null,
        ready && (tab === "ozet" || tab === "oyuncular") ? playersQuery.refetch() : null,
      ]);
    },
    { refreshing: false }
  );
  const refreshControl = useMemo(
    () => <RefreshControl {...refreshControlProps(refresh.refreshing, refresh.onRefresh)} />,
    [refresh.refreshing, refresh.onRefresh]
  );

  const openMatch = useCallback((id: number) => router.push(`/mac/${id}`), [router]);
  const openTeam = useCallback((id: number) => router.push(`/takim/${id}`), [router]);
  const openPlayer = useCallback((id: number) => router.push(`/oyuncu/${id}`), [router]);
  const openLeagueTab = useCallback(
    (leagueTab: "haberler" | "puan") =>
      router.push({
        pathname: "/(tabs)/ligler",
        params: { tab: leagueTab, leagueId: String(leagueId), ...(cityId ? { cityId: String(cityId) } : {}) },
      }),
    [router, leagueId, cityId]
  );

  const renderMatches = (list: ApiMatch[], max: number) => {
    const slice = list.slice(0, max);
    return (
      <View style={styles.stack}>
        {slice.map((match) => (
          <MatchCard
            key={match.id}
            match={match}
            homeLogo={logos(match.first_team_name)}
            awayLogo={logos(match.second_team_name)}
            variant="compact"
            position="single"
            showVenue
            onPress={() => openMatch(match.id)}
          />
        ))}
      </View>
    );
  };

  const renderStandings = (rows: StandingRow[], max?: number) => {
    const slice = max ? rows.slice(0, max) : rows;
    return (
      <View>
        <View style={groupStyles.head}>
          <TeamRowHead density="table" columns="short" />
        </View>
        {slice.map((row, index) => (
          <React.Fragment key={row.team_id}>
            {index > 0 ? <GroupSeparator /> : null}
            <TeamRow
              teamId={row.team_id}
              rank={index + 1}
              name={row.team_name}
              logo={mediaUrl(row.logo)}
              played={row.played}
              goalDiff={row.goal_diff}
              points={row.display_points}
              density="table"
              columns="short"
              onPress={openTeam}
              style={groupRowStyle(index, slice.length, true)}
            />
          </React.Fragment>
        ))}
      </View>
    );
  };

  const renderPlayers = (max: number) => {
    const slice = players.slice(0, max);
    return (
      <View>
        {slice.map((player, index) => (
          <React.Fragment key={player.id}>
            {index > 0 ? <GroupSeparator /> : null}
            <PlayerRow
              playerId={player.id}
              rank={index + 1}
              name={player.name}
              image={player.image ?? null}
              meta={[player.teamName]}
              metric={String(playerSort === "topScorers" ? Number(player.goals) || 0 : Number(player.points) || 0)}
              onPress={openPlayer}
              style={groupRowStyle(index, slice.length, false)}
            />
          </React.Fragment>
        ))}
      </View>
    );
  };

  /* ───────────── Durumlar ───────────── */

  if (portalsQuery.isLoading) {
    return (
      <SafeAreaView style={styles.screen} edges={["top"]}>
        <ScreenHeader title="Lig sayfası" back scrollY={scrollY} />
        <View style={styles.loading}>
          <Skeleton height={72} radius="xl" />
          <SkeletonListRow count={5} />
        </View>
      </SafeAreaView>
    );
  }

  if (portalsQuery.isError && !portal) {
    return (
      <SafeAreaView style={styles.screen} edges={["top"]}>
        <ScreenHeader title="Lig sayfası" back scrollY={scrollY} />
        <ErrorState error={portalsQuery.error} onRetry={portalsQuery.refetch} />
      </SafeAreaView>
    );
  }

  if (!portal) {
    return (
      <SafeAreaView style={styles.screen} edges={["top"]}>
        <ScreenHeader title="Lig sayfası" back scrollY={scrollY} />
        <EmptyState
          icon="trophy-outline"
          title="Lig sayfası bulunamadı"
          body="Bu adreste yayında bir lig sayfası yok. Ligler sekmesinden diğer sayfalara bakabilirsin."
          action={{ label: "Ligler", onPress: () => router.replace("/(tabs)/ligler") }}
        />
      </SafeAreaView>
    );
  }

  const leagues = portal.leagues ?? [];
  const scopeBand = (
    <View style={styles.band}>
      {leagues.length > 1 ? (
        <ChipGroup>
          {leagues.map((l) => (
            <Chip key={l.id} label={l.label} selected={l.id === leagueId} onPress={() => pickLeague(l)} />
          ))}
        </ChipGroup>
      ) : null}
      {league && league.seasons.length > 1 ? (
        <ChipGroup>
          <Chip
            label={season?.label ?? "Sezon seç"}
            icon="calendar-outline"
            selected
            onPress={() => setSeasonSheet(true)}
          />
        </ChipGroup>
      ) : null}
    </View>
  );

  const hero = (
    <View style={styles.hero}>
      <Avatar name={portal.shortName || portal.name} image={mediaUrl(portal.logoUrl)} size={44} />
      <View style={styles.heroText}>
        <Text style={styles.heroTitle} numberOfLines={1}>
          {portal.name}
        </Text>
        <Text style={styles.heroMeta} numberOfLines={1}>
          {[league?.label, season?.label].filter(Boolean).join(" · ") || "Lig sayfası"}
        </Text>
      </View>
    </View>
  );

  const sectionError = (query: { isError: boolean; error: unknown; refetch: () => unknown }) =>
    query.isError ? <ErrorState error={query.error} onRetry={() => void query.refetch()} variant="banner" /> : null;

  const loadingBlock = <SkeletonListRow count={4} />;
  const emptyBlock = (title: string, body: string, icon: keyof typeof Ionicons.glyphMap) => (
    <EmptyState icon={icon} title={title} body={body} variant="inline" />
  );

  let body: React.ReactNode;
  if (!league || !ready) {
    body = emptyBlock("Henüz lig yok", "Bu sayfaya atanmış bir lig ya da sezon bulunmuyor.", "trophy-outline");
  } else if (tab === "ozet") {
    const live = fixtures[0];
    body = (
      <View style={styles.sections}>
        <View>
          <SectionHeader title="Sıradaki maç" inset="flush" />
          {fixturesQuery.isLoading ? loadingBlock : live ? renderMatches([live], 1) : emptyBlock("Maç planlanmadı", "Yeni fikstür yayınlanınca burada görünür.", "calendar-outline")}
        </View>
        <View>
          <SectionHeader title="Son sonuçlar" action={results.length > 3 ? { label: "Tümü", onPress: () => setTab("maclar") } : undefined} inset="flush" />
          {resultsQuery.isLoading ? loadingBlock : results.length ? renderMatches(results, 3) : emptyBlock("Sonuç yok", "Oynanan maçlar burada listelenir.", "football-outline")}
        </View>
        <View>
          <SectionHeader title="Puan durumu" action={standings.length > 5 ? { label: "Tümü", onPress: () => setTab("puan") } : undefined} inset="flush" />
          {sectionError(standingsQuery)}
          {standingsQuery.isLoading ? loadingBlock : standings.length ? renderStandings(standings, 5) : emptyBlock("Tablo boş", "İlk maçlardan sonra puan durumu oluşur.", "podium-outline")}
        </View>
        <View>
          <SectionHeader title="Gol krallığı" action={players.length > 5 ? { label: "Tümü", onPress: () => setTab("oyuncular") } : undefined} inset="flush" />
          {playersQuery.isLoading ? loadingBlock : players.length ? renderPlayers(5) : emptyBlock("İstatistik yok", "İstatistikler ilk maçlardan sonra burada.", "stats-chart-outline")}
        </View>
        <View style={groupStyles.card}>
          <ListRow title="Haberler ve duyurular" subtitle="Bu lige ait haberler Lig sekmesinde" leading={{ icon: "newspaper-outline" }} onPress={() => openLeagueTab("haberler")} position="first" />
          <ListRow title="Disiplin kararları" subtitle="Cezalar, incelemeler ve başvurular" leading={{ icon: "hammer-outline" }} onPress={() => router.push("/cezalar")} position="last" />
        </View>
      </View>
    );
  } else if (tab === "maclar") {
    body = (
      <View style={styles.sections}>
        {sectionError(fixturesQuery)}
        <View>
          <SectionHeader title="Fikstür" meta={fixtures.length ? String(fixtures.length) : undefined} inset="flush" />
          {fixturesQuery.isLoading ? loadingBlock : fixtures.length ? renderMatches(fixtures, 20) : emptyBlock("Fikstür boş", "Planlanmış maç bulunmuyor.", "calendar-outline")}
        </View>
        <View>
          <SectionHeader title="Sonuçlar" meta={results.length ? String(results.length) : undefined} inset="flush" />
          {resultsQuery.isLoading ? loadingBlock : results.length ? renderMatches(results, 30) : emptyBlock("Sonuç yok", "Oynanan maçlar burada listelenir.", "football-outline")}
        </View>
      </View>
    );
  } else if (tab === "puan") {
    body = standingsQuery.isLoading ? (
      loadingBlock
    ) : standingsQuery.isError && standings.length === 0 ? (
      <ErrorState error={standingsQuery.error} onRetry={standingsQuery.refetch} />
    ) : standings.length ? (
      renderStandings(standings)
    ) : (
      emptyBlock("Tablo boş", "İlk maçlardan sonra puan durumu oluşur.", "podium-outline")
    );
  } else {
    body = (
      <View style={styles.sections}>
        <SegmentedControl items={PLAYER_ITEMS} value={playerSort} onChange={setPlayerSort} size="sm" />
        {playersQuery.isLoading ? (
          loadingBlock
        ) : playersQuery.isError && players.length === 0 ? (
          <ErrorState error={playersQuery.error} onRetry={playersQuery.refetch} />
        ) : players.length ? (
          renderPlayers(50)
        ) : (
          emptyBlock("İstatistik yok", "İstatistikler ilk maçlardan sonra burada.", "stats-chart-outline")
        )}
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScreenHeader
        title={portal.name}
        overline="LİG SAYFASI"
        back
        scrollY={scrollY}
        hero={hero}
        tabs={<Tabs items={TAB_ITEMS} value={tab} onChange={setTab} distribute="auto" />}
        bottom={leagues.length > 1 || (league?.seasons.length ?? 0) > 1 ? scopeBand : undefined}
      />
      <ScrollView
        {...scrollProps}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={refreshControl}
      >
        {body}
      </ScrollView>

      <BottomSheet visible={seasonSheet} onClose={() => setSeasonSheet(false)} title="Sezon seç">
        <View style={styles.sheet}>
          {(league?.seasons ?? []).map((s) => (
            <ListRow
              key={s.id}
              title={s.label}
              subtitle={s.isArchived ? "Arşiv" : undefined}
              trailing={s.id === seasonId ? <Ionicons name="checkmark" size={20} color={colors.brand} /> : undefined}
              onPress={() => {
                setSeasonId(s.id);
                setSeasonSheet(false);
              }}
            />
          ))}
        </View>
      </BottomSheet>
    </SafeAreaView>
  );
}

export type { LeaguePortal };

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  loading: { padding: layout.screenPadding, gap: space.md },
  content: { ...frame.page, padding: layout.screenPadding, paddingBottom: space.xxl },
  sections: { gap: layout.sectionGap },
  stack: { gap: space.sm },
  band: { paddingHorizontal: layout.screenPadding, paddingBottom: space.xs, gap: space.xs },
  hero: { flexDirection: "row", alignItems: "center", gap: space.md },
  heroText: { flex: 1, minWidth: 0 },
  heroTitle: { ...type.h1, color: colors.onDark },
  heroMeta: { ...type.bodySm, color: colors.onDarkMuted },
  sheet: { paddingBottom: space.md },
});
