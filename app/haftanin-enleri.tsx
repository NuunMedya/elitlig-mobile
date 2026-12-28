/**
 * HAFTANIN ENLERİ — seçili ligin yayınlanmış haftalık ödülleri
 * (GET /api/weekly-awards/public; web'de lig ana sayfasındaki "Haftanın
 * Enleri" çubuğu ve haftanın kadrosu kartı).
 *
 * Kategoriler (kulvarlar) yönetimin tanımladığı listeden gelir: eski sabit
 * ödüllerin yanında "Haftanın Teknik Direktörü", "Haftanın Hakemi",
 * "Haftanın Golü" gibi yenileri de aynı ızgarada görünür. Açılışta ŞU AN
 * yayında olan hafta seçilir (yönetimin belirlediği süre içinde olan).
 *
 * KURGU:
 *   1. Lig seçici + hafta çipleri (son 8 yayın, "49. Hafta").
 *   2. HAFTANIN OYUNCUSU sahnesi (`StageCard`: mürekkep + aurora): altın
 *      halkalı büyük avatar, ad, takım ve haftanın sayıları (gol · asist ·
 *      reyting) dönen sayaçlarla.
 *   3. ÖDÜLLER: 2×2 ızgara — her ödülün kendi degrade ikon karosu (kaleci
 *      eldiven, defans kalkan, orta saha ağ, forvet şimşek, fair play el
 *      sıkışma, takım kupa), avatar/arma, ad ve istatistik satırı.
 *   4. HAFTANIN KADROSU sahada (`PitchView`): yuvalar ("GK1", "DEF2"…) hatta
 *      çevrilir, diziliş başlıkta; altında aynı kadronun ince listesi.
 *
 * Oyuncuya dokunmak profilini, takıma dokunmak takım sayfasını açar.
 * WEEKLY_AWARD_SET bildirimi buraya iner.
 */

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useMemo, useState } from "react";
import { Linking, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { LeaguePicker } from "@/components/LeaguePicker";
import {
  Avatar,
  Chip,
  ChipGroup,
  EmptyState,
  ErrorState,
  IconTile,
  PitchView,
  Reveal,
  ScreenHeader,
  SectionHeader,
  Skeleton,
  SkeletonCard,
  TeamLogo,
  Touchable,
  useHeaderScroll,
  useRefresh,
  type IconTileTone,
  type PitchPlayerView,
} from "@/components/ui";
import { StageCard, StageStat } from "@/components/league/kit";
import { WeeklyShare } from "@/components/share/ProfileShare";
import {
  getWeeklyAwards,
  honorItems,
  itemIcon,
  itemKind,
  itemLabel,
  itemView,
  lineupOf,
  rangeLabel,
  setName,
  shortWeek,
  type WeeklyAwardItem,
} from "@/lib/api/weeklyAwards";
import { formatDateShort, formatDecimal, mediaUrl } from "@/lib/format";
import { useScope } from "@/providers/ScopeProvider";
import { frame, colors, glowStyle, hairline, layout, radius, space, textScale, type, upperTR, displayName } from "@/theme";

/** Ödülün ikon karosu rengi — eski ödüller sabit renkte; yeni kategoriler türüne göre. */
const LEGACY_TONE: Record<string, IconTileTone> = {
  WEEKLY_PLAYER: "gold",
  WEEKLY_GOALKEEPER: "cyan",
  WEEKLY_DEFENDER: "mint",
  WEEKLY_MIDFIELDER: "violet",
  WEEKLY_FORWARD: "pink",
  WEEKLY_FAIR_PLAY: "red",
  WEEKLY_TEAM: "signature",
};
const KIND_TONE: Record<string, IconTileTone> = { PLAYER: "violet", TEAM: "signature", STAFF: "cyan", REFEREE: "mint", FREE: "pink" };
const toneOf = (item: WeeklyAwardItem): IconTileTone => LEGACY_TONE[item.award_type] ?? KIND_TONE[itemKind(item)] ?? "neutral";

/** Kadro yuvası ("GK1", "DEF2") → sahadaki hat (PitchView mevki metni). */
const SLOT_POSITION: Record<string, string> = {
  GK: "Kaleci",
  DEF: "Defans",
  MID: "Orta Saha",
  FWD: "Forvet",
};
const slotPosition = (item: WeeklyAwardItem) => {
  const slot = String(item.position_slot ?? "").replace(/\d+$/, "").toUpperCase();
  return SLOT_POSITION[slot] ?? item.player_position ?? null;
};

const statLine = (item: WeeklyAwardItem) => {
  const s = item.stats;
  if (!s) return null;
  return [
    s.goals ? `${s.goals} gol` : null,
    s.assists ? `${s.assists} asist` : null,
    s.rating ? `${formatDecimal(s.rating)} reyting` : null,
  ]
    .filter(Boolean)
    .join(" · ");
};

/* ═════════════════════════ ÖDÜL KAROSU ═════════════════════════ */

function AwardTile({ item, onPress }: { item: WeeklyAwardItem; onPress: (() => void) | null }) {
  const v = itemView(item);
  const label = itemLabel(item);
  const sub = [v.sub, v.kind === "PLAYER" ? statLine(item) : null].filter(Boolean).join(" · ");
  const body = (
    <>
      <View style={styles.tileTop}>
        <IconTile icon={itemIcon(item)} tone={toneOf(item)} size={28} glow={false} />
        <Text style={styles.tileLabel} numberOfLines={2} {...textScale.badge}>
          {upperTR(label)}
        </Text>
      </View>
      <View style={styles.tileWho}>
        {v.kind === "TEAM" ? (
          <TeamLogo name={v.name} logo={mediaUrl(v.img)} size={40} />
        ) : v.kind === "FREE" && !v.img ? null : (
          <Avatar name={v.name} image={mediaUrl(v.img)} size={40} />
        )}
        <View style={styles.flex}>
          <Text style={styles.tileName} numberOfLines={3} {...textScale.dense}>
            {displayName(v.name)}
          </Text>
        </View>
      </View>
      {sub ? (
        <Text style={styles.tileSub} numberOfLines={3} {...textScale.dense}>
          {sub}
        </Text>
      ) : null}
      {item.link_url ? (
        <Text style={styles.tileLink} {...textScale.dense}>
          İzle / aç ›
        </Text>
      ) : null}
    </>
  );
  if (!onPress) {
    return (
      <View style={styles.tile} accessible accessibilityLabel={`${label}: ${v.name}`}>
        {body}
      </View>
    );
  }
  return (
    <Touchable feedback="card" haptic="selection" onPress={onPress} style={styles.tile} accessibilityRole={item.link_url && !item.player_id && !item.team_id ? "link" : "button"} accessibilityLabel={`${label}: ${v.name}`}>
      {body}
    </Touchable>
  );
}

export default function WeeklyAwardsScreen() {
  const scope = useScope();
  const router = useRouter();
  const { scrollY, scrollProps } = useHeaderScroll();
  const { width } = useWindowDimensions();
  const [setId, setSetId] = useState<number | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  const query = useQuery({
    queryKey: ["weekly-awards", scope.cityId, scope.leagueId, scope.seasonId],
    queryFn: () => getWeeklyAwards({ cityId: scope.cityId, leagueId: scope.leagueId, seasonId: scope.seasonId }),
    enabled: scope.ready,
    staleTime: 10 * 60_000,
  });
  const refresh = useRefresh(query.refetch, { refreshing: query.isRefetching });

  const sets = useMemo(() => query.data ?? [], [query.data]);
  // Varsayılan: şu an yayında olan hafta (süresi dolmamış); yoksa en yenisi.
  const current = sets.find((item) => item.id === setId) ?? sets.find((item) => item.is_current) ?? sets[0] ?? null;

  const honors = useMemo(() => honorItems(current), [current]);
  const lineup = useMemo(() => lineupOf(current), [current]);
  const squad = useMemo(() => lineup?.players ?? [], [lineup]);

  /** Oyuncu → profil, takım / teknik direktör → takım, serbest içerik → bağlantı. */
  const openerOf = (item: WeeklyAwardItem): (() => void) | null => {
    const kind = itemKind(item);
    if (kind === "PLAYER" && item.player_id) return () => router.push(`/oyuncu/${item.player_id}`);
    if ((kind === "TEAM" || kind === "STAFF") && item.team_id) return () => router.push(`/takim/${item.team_id}`);
    if (item.player_id) return () => router.push(`/oyuncu/${item.player_id}`);
    if (item.link_url) return () => void Linking.openURL(item.link_url!);
    return null;
  };
  const openItem = (item: WeeklyAwardItem) => openerOf(item)?.();

  const weekLabel = (start: string | null, end: string | null) => rangeLabel(start, end) || [formatDateShort(start), formatDateShort(end)].filter(Boolean).join(" – ") || "Hafta";

  const star = honors.find((item) => item.award_type === "WEEKLY_PLAYER" && item.player_id) ?? null;
  const others = honors.filter((item) => item !== star);
  const pitchPlayers = useMemo<PitchPlayerView[]>(
    () =>
      squad.map((item) => ({
        key: String(item.id),
        name: item.player_name ?? "—",
        photo: mediaUrl(item.player_img),
        position: slotPosition(item),
        rating: item.stats?.rating ?? null,
        onPress: () => openItem(item),
      })),
    // openItem her çizimde yeni; kadro değişmedikçe saha yeniden kurulmaz.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [squad],
  );

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScreenHeader
        title="Haftanın enleri"
        back
        scrollY={scrollY}
        actions={
          current
            ? [{ icon: "share-outline", onPress: () => setShareOpen(true), accessibilityLabel: "Haftanın enlerini paylaş" }]
            : undefined
        }
      />
      <ScrollView {...scrollProps} contentContainerStyle={styles.content} refreshControl={refresh.control}>
        <LeaguePicker pinned={false} flush />
        {!scope.ready || query.isLoading ? (
          <View style={styles.skeleton}>
            <Skeleton height={28} width="60%" radius="pill" />
            <Skeleton height={220} radius="xxl" />
            <SkeletonCard lines={4} />
          </View>
        ) : query.isError ? (
          <ErrorState variant="inline" error={query.error} onRetry={query.refetch} />
        ) : !current ? (
          <EmptyState
            icon="trophy-outline"
            title="Bu ligde yayınlanmış ödül yok"
            body="Lig yönetimi haftanın enlerini yayınladığında burada görünür."
            variant="inline"
          />
        ) : (
          <>
            {sets.length > 1 ? (
              <ChipGroup contentPadding={0}>
                {sets.map((item) => (
                  <Chip
                    key={item.id}
                    size="sm"
                    icon={item.id === current.id ? "calendar" : undefined}
                    label={shortWeek(item)}
                    selected={item.id === current.id}
                    onPress={() => setSetId(item.id)}
                  />
                ))}
              </ChipGroup>
            ) : null}

            {star ? (
              <Reveal index={0} scaleFrom={0.97} replayKey={current.id}>
                <Touchable
                  feedback="card"
                  haptic="selection"
                  onPress={() => openItem(star)}
                  accessibilityRole="button"
                  accessibilityLabel={`${itemLabel(star)}: ${star.player_name ?? ""}`}
                >
                  <StageCard>
                    <View style={styles.hero}>
                      <View style={styles.heroTop}>
                        <Text style={styles.heroOver} {...textScale.badge}>
                          {upperTR(itemLabel(star))}
                        </Text>
                        <Text style={styles.heroWeek} numberOfLines={1} {...textScale.dense}>
                          {setName(current)}
                        </Text>
                      </View>
                      <View style={styles.heroWho}>
                        <View style={[styles.heroRing, glowStyle(colors.medalGold[1], 2)]}>
                          <Avatar name={star.player_name ?? "?"} image={mediaUrl(star.player_img)} size={76} />
                        </View>
                        <View style={styles.heroTrophy}>
                          <IconTile icon="trophy" tone="gold" size={28} />
                        </View>
                      </View>
                      <Text style={styles.heroName} numberOfLines={2} {...textScale.dense}>
                        {displayName(star.player_name ?? star.team_name ?? "—")}
                      </Text>
                      {star.player_team_name ? (
                        <View style={styles.heroTeam}>
                          <TeamLogo
                            name={star.player_team_name}
                            logo={mediaUrl(star.player_team_logo)}
                            size={18}
                          />
                          <Text style={styles.heroTeamText} numberOfLines={1} {...textScale.dense}>
                            {displayName(star.player_team_name)}
                          </Text>
                        </View>
                      ) : null}
                      <View style={styles.heroStats}>
                        <StageStat label="Gol" value={star.stats?.goals ?? 0} />
                        <View style={styles.heroDivider} />
                        <StageStat label="Asist" value={star.stats?.assists ?? 0} />
                        <View style={styles.heroDivider} />
                        <StageStat
                          label="Reyting"
                          value={star.stats?.rating ? formatDecimal(star.stats.rating) : "–"}
                          accent
                        />
                      </View>
                    </View>
                  </StageCard>
                </Touchable>
              </Reveal>
            ) : (
              <View>
                <Text style={styles.title} {...textScale.dense}>
                  {setName(current)}
                </Text>
                {current.title ? (
                  <Text style={styles.tileSub} {...textScale.dense}>
                    {current.title}
                  </Text>
                ) : null}
              </View>
            )}

            {others.length ? (
              <View>
                <SectionHeader title="Ödüller" meta={`${others.length} ödül`} inset="flush" size="group" />
                <View style={styles.grid}>
                  {others.map((item, index) => (
                    <Reveal key={item.id} index={index + 1} style={styles.gridCell} replayKey={current.id}>
                      <AwardTile item={item} onPress={openerOf(item)} />
                    </Reveal>
                  ))}
                </View>
              </View>
            ) : null}

            {squad.length ? (
              <View>
                <SectionHeader
                  title={lineup?.name ?? "Haftanın kadrosu"}
                  meta={current.formation ? `Diziliş ${current.formation}` : `${squad.length} oyuncu`}
                  inset="flush"
                  size="group"
                />
                <View style={styles.pitchCard}>
                  <PitchView
                    players={pitchPlayers}
                    width={width - layout.screenPadding * 2 - space.sm * 2}
                  />
                </View>
                <View style={styles.squadList}>
                  {squad.map((item, index) => (
                    <Touchable
                      key={item.id}
                      feedback="row"
                      onPress={() => openItem(item)}
                      style={[styles.squadRow, index > 0 ? styles.squadRowBorder : null]}
                      accessibilityRole="button"
                      accessibilityLabel={item.player_name ?? "Oyuncu"}
                    >
                      <View style={styles.slot}>
                        <Text style={styles.slotText} {...textScale.badge}>
                          {String(item.position_slot ?? item.player_position ?? "—").replace(/\d+$/, "")}
                        </Text>
                      </View>
                      <Avatar name={item.player_name ?? "?"} image={mediaUrl(item.player_img)} size={32} />
                      <View style={styles.flex}>
                        <Text style={styles.squadName} numberOfLines={1} {...textScale.dense}>
                          {displayName(item.player_name ?? "—")}
                        </Text>
                        {item.player_team_name ? (
                          <Text style={styles.squadMeta} numberOfLines={1} {...textScale.dense}>
                            {displayName(item.player_team_name)}
                          </Text>
                        ) : null}
                      </View>
                      <Ionicons name="chevron-forward" size={16} color={colors.textDisabled} />
                    </Touchable>
                  ))}
                </View>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
      {/* Paylaşım stüdyosu: haftanın oyuncusu, kadro sahası ve ödüller. */}
      <WeeklyShare
        visible={shareOpen}
        onClose={() => setShareOpen(false)}
        set={current}
        weekLabel={current ? weekLabel(current.start_date, current.end_date) : ""}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1, minWidth: 0 },
  content: { ...frame.page, paddingHorizontal: layout.screenPadding, paddingBottom: space.giant, paddingTop: space.md, gap: space.lg },
  skeleton: { gap: space.md },
  title: { ...type.h2, color: colors.textPrimary },

  /* — Haftanın oyuncusu sahnesi — */
  hero: { alignItems: "center", padding: space.lg, gap: space.xs },
  heroTop: { alignSelf: "stretch", flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: space.sm },
  heroOver: { ...type.overline, color: colors.brandOnDark },
  heroWeek: { ...type.caption, color: colors.onDarkMuted, flexShrink: 1 },
  heroWho: { marginTop: space.md, marginBottom: space.sm },
  heroRing: { padding: 3, borderRadius: radius.pill, borderWidth: 2, borderColor: colors.medalGold[0] },
  heroTrophy: { position: "absolute", right: -10, bottom: -4 },
  heroName: { ...type.display, color: colors.onDark, textAlign: "center" },
  heroTeam: { flexDirection: "row", alignItems: "center", gap: space.s },
  heroTeamText: { ...type.label, color: colors.onDarkMuted },
  heroStats: {
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    marginTop: space.md,
    paddingVertical: space.md,
    borderRadius: radius.lg,
    backgroundColor: colors.inkTile,
    borderWidth: hairline,
    borderColor: colors.inkTileBorder,
  },
  heroDivider: { width: hairline, alignSelf: "stretch", backgroundColor: colors.inkTileBorder },

  /* — Ödül ızgarası — */
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  gridCell: { width: "48.6%", flexGrow: 1 },
  tile: {
    flex: 1,
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surface1,
    borderWidth: hairline,
    borderColor: colors.border,
  },
  tileTop: { flexDirection: "row", alignItems: "center", gap: space.sm },
  tileLabel: { ...type.overline, color: colors.textTertiary, flex: 1 },
  tileWho: { flexDirection: "row", alignItems: "center", gap: space.sm },
  tileName: { ...type.h4, color: colors.textPrimary },
  tileSub: { ...type.caption, color: colors.textTertiary },
  tileLink: { ...type.caption, color: colors.brandAccent },

  /* — Haftanın kadrosu — */
  pitchCard: {
    padding: space.sm,
    borderRadius: radius.xxl,
    backgroundColor: colors.surface1,
    borderWidth: hairline,
    borderColor: colors.border,
  },
  squadList: {
    marginTop: space.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surface1,
    borderWidth: hairline,
    borderColor: colors.border,
    overflow: "hidden",
  },
  squadRow: { flexDirection: "row", alignItems: "center", gap: space.m, paddingHorizontal: space.md, minHeight: 56 },
  squadRowBorder: { borderTopWidth: hairline, borderTopColor: colors.separator },
  slot: {
    minWidth: 38,
    paddingHorizontal: space.xs,
    paddingVertical: space.xxs,
    borderRadius: radius.xs,
    alignItems: "center",
    backgroundColor: colors.brandDim,
  },
  slotText: { ...type.micro, color: colors.brandAccent },
  squadName: { ...type.h4, color: colors.textPrimary },
  squadMeta: { ...type.caption, color: colors.textTertiary },
});
