/**
 * PlayersPane — oyuncu sıralamaları (Lig merkezinin "Oyuncular" sekmesi).
 *
 * Eskiden alt çubukta kendi sekmesi olan ekranın gövdesidir. Kapsam (il · lig ·
 * sezon) Lig merkezinin başlığında seçilir; sıralama ölçütü burada,
 * listenin tepesindeki çiplerle değişir. Podyum ilk üçü, liste kalanını taşır.
 *
 * ARENA PODYUMU: üç oyuncu tek bir kartta, gerçek bir podyum gibi BASAMAK
 * üstünde durur — birinci ortada ve en yüksek basamakta. Basamaklar nötr
 * ikinci katman yüzeyidir (`surface2`); madalya rengi yalnız avatar
 * halkasında ve sıra rozetindedir. Birincinin rakamı büyük Archivo'dur.
 *
 * HÜKMEN KAYITLARI AYIKLANIR: sunucu hükmen maçlar için sistem oyuncuları
 * ("HÜKMEN 1") döndürüyor; ayıklanmazsa gol krallığını onlar kazanıyordu.
 *
 * TEK İSTEK, ANINDA SIRALAMA: `/api/oyuncu-listesi` hangi `sort` ile çağrılırsa
 * çağrılsın sezonun BÜTÜN oyuncularını aynı alanlarla döndürür (≈1 MB); `sort`
 * yalnız satır sırasını değiştirir. Eskiden her çip yeni bir 1 MB'lık istek
 * atıp iskelet gösteriyordu. Artık liste bir kez çekilir (Puan ve İstatistik
 * bölmeleriyle AYNI önbellek anahtarı) ve ölçüt değişince bellekte yeniden
 * dizilir; sıra kuralları sunucudaki `SORT_SQL` ile aynıdır. "Asist Krallığı"
 * (web'de var, sunucuda sıralaması yok) bu sayede eklenebildi.
 *
 * İKİNCİ TUR: ölçüt çipleri ikonludur; podyum koyu sahnede (madalyalı,
 * dönen rakam); liste satırının sonunda değer bir HAP içinde vurgulanır ve
 * adın altındaki ince imza çubuğu değeri lidere oranlar. Listenin üstünde
 * "Sıralama · 1.204 oyuncu" başlığı ve ölçütün birimi durur.
 *
 * YOĞUN SATIR: liste ortak `PlayerRow` (60px, 34px avatar, 15px ad) yerine bu
 * dosyadaki ince `RankRow`la çizilir — 42px satır, 24px avatar, 12px ad.
 * Sıralamada mevki ve forma numarası yoktur; ortak satırın o yükü burada
 * gereksizdi ve Lig sekmesinde ekrana iki kat oyuncu sığar.
 *
 * GRUPLAR: sezon gruplara bölünmüş ve "Her grup ayrı" istatistik ayarındaysa
 * ölçüt çiplerinin üstünde grup çipleri çıkar ("Genel" + gruplar). Grup
 * seçilince liste o grubun puan tablosuyla aynı maçlardan, yalnız gruba
 * eklenen takımların oyuncularıyla gelir. "Sezon geneli" ayarında çip çıkmaz.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";
import type { NativeScrollEvent, NativeSyntheticEvent, StyleProp, ViewStyle } from "react-native";

import {
  Avatar,
  EmptyState,
  ErrorState,
  Input,
  SkeletonListRow,
  Chip,
  ChipGroup,
  GradientBar,
  Touchable,
  refreshControlProps,
  useRefresh,
} from "@/components/ui";
import { getPlayerRankings } from "@/lib/api/players";
import { getSeasonOverview, seasonGroupKeys, statsGroupsOf } from "@/lib/api/seasonGroups";
import { formatDecimal, formatNumber } from "@/lib/format";
import { queryKeys } from "@/lib/queryKeys";
import type { PlayerRankRow, PlayerSort } from "@/lib/types";
import { useScope } from "@/providers/ScopeProvider";
import { colors, hairline, layout, space, textScale, type, upperTR, displayName } from "@/theme";
import { StatPill } from "./kit";
import { Podium } from "./Podium";
import { GROUP_RADIUS, JUNK_PLAYER } from "./shared";

/** Sunucu sayıları kimi uçlarda string döndürüyor; tek dönüştürücüden geçer. */
const num = (value: number | string | null | undefined) => Number(value ?? 0) || 0;

/** Bölmenin ölçütleri: sunucunun bildikleri + istemcide dizilen asist. */
type PaneSort = PlayerSort | "mostAssists";

interface SortDef {
  key: PaneSort;
  label: string;
  /** Sağdaki büyük rakam. */
  metric: (row: PlayerRankRow) => string;
  unit: string;
  icon: keyof typeof Ionicons.glyphMap;
  /** Sıra kuralı — sunucudaki SORT_SQL ile aynı öncelikler. */
  compare: (a: PlayerRankRow, b: PlayerRankRow) => number;
}

const by =
  (...keys: ((row: PlayerRankRow) => number)[]) =>
  (a: PlayerRankRow, b: PlayerRankRow) => {
    for (const key of keys) {
      const diff = key(b) - key(a);
      if (diff !== 0) return diff;
    }
    return a.id - b.id;
  };
const goals = (r: PlayerRankRow) => num(r.goals);
const assists = (r: PlayerRankRow) => num(r.assists);
const matches = (r: PlayerRankRow) => num(r.matches);
const points = (r: PlayerRankRow) => num(r.points);

/**
 * Sıralama ölçütleri — listenin tepesinde küçük (sm) çip şeridi. Lig
 * merkezinin başlığında sekmeler ve lig çipleri zaten iki gezinme katmanı
 * kuruyor; üçüncü bir sekme şeridi yerine küçük çipler, "bu listenin
 * sıralaması" olduğunu söyleyen daha sessiz bir dil.
 */
const SORTS: SortDef[] = [
  { key: "topScorers", label: "Gol Krallığı", icon: "football", metric: (r) => String(goals(r)), unit: "gol", compare: by(goals, assists, matches) },
  { key: "mostAssists", label: "Asist Krallığı", icon: "git-pull-request", metric: (r) => String(assists(r)), unit: "asist", compare: by(assists, goals, matches) },
  /* "En Değerliler" maç PUANI toplamıdır (ekranda yazan sayı); ₺ piyasa
     değeri oyuncu sayfasındadır. */
  { key: "mostValuable", label: "En Değerliler", icon: "diamond", metric: (r) => String(points(r)), unit: "puan", compare: by(points, goals, matches) },
  { key: "mostMatches", label: "En Çok Maç", icon: "calendar", metric: (r) => String(matches(r)), unit: "maç", compare: by(matches, goals) },
  { key: "pointsPerMatch", label: "Puan / Maç", icon: "trending-up", metric: (r) => formatDecimal(num(r.pointsPerMatch), 2), unit: "puan", compare: by((r) => num(r.pointsPerMatch), points, matches) },
  { key: "goalsPerMatch", label: "Gol / Maç", icon: "flash", metric: (r) => formatDecimal(num(r.goalsPerMatch), 2), unit: "gol", compare: by((r) => num(r.goalsPerMatch), goals, matches) },
  { key: "mostCards", label: "Kartlar", icon: "albums", metric: (r) => String(num(r.cards)), unit: "kart", compare: by((r) => num(r.cards), (r) => num(r.red), (r) => num(r.yellow)) },
];

const normalize = (value: string) => value.trim().toLocaleLowerCase("tr-TR");

const SKELETON_ROWS = ["s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8"] as const;

/** Satırlar arası ince ayraç; kartın yan kenarlığını da taşır ki çizgi kesilmesin. */
const GroupSeparator = () => <View style={styles.separator} />;

/* ══════════════════════════════════════════════════════════════════════════
   İnce sıralama satırı
   ══════════════════════════════════════════════════════════════════════════ */

/** Satır yüksekliği — `getItemLayout` bunu kullanır; stil ile aynı sabit. */
const RANK_ROW_HEIGHT = 60;
const RANK_AVATAR = 36;
/** Sağdaki değer hapının en küçük genişliği — başlıktaki birim de aynı hizada. */
const RANK_METRIC_W = 52;

/** Ekrandaki ondalık ("2,15") sayıya çevrilir — çubuk oranı için. */
const metricNumber = (text: string) => Number(String(text).replace(",", ".")) || 0;

/** [sıra] · [avatar] · [ad + bağlam + oran çubuğu] · [değer hapı] */
const RankRow = React.memo(function RankRow({
  playerId,
  rank,
  name,
  image,
  meta,
  metric,
  ratio,
  onPress,
  style,
}: {
  playerId: number;
  rank: number;
  name: string;
  image: string | null;
  meta: (string | null | undefined)[];
  metric: string;
  /** Değerin lidere oranı (0–1). */
  ratio: number;
  onPress: (playerId: number) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const handlePress = useCallback(() => onPress(playerId), [onPress, playerId]);
  const metaText = meta.filter(Boolean).join(" · ");
  return (
    <Touchable
      style={[styles.rankRow, style]}
      onPress={handlePress}
      feedback="row"
      haptic="selection"
      accessibilityLabel={`${rank}. ${name}, ${metric}`}
    >
      <Text style={styles.rankNum} numberOfLines={1} {...textScale.dense}>
        {rank}
      </Text>
      <Avatar name={name} image={image} size={RANK_AVATAR} />
      <View style={styles.rankBody}>
        <Text style={styles.rankName} numberOfLines={1} {...textScale.dense}>
          {displayName(name)}
        </Text>
        {metaText ? (
          <Text style={styles.rankMeta} numberOfLines={1} {...textScale.dense}>
            {metaText}
          </Text>
        ) : null}
        <GradientBar value={ratio} height={3} style={styles.rankBar} />
      </View>
      <StatPill value={metric} tone={rank <= 10 ? "brand" : "neutral"} minWidth={RANK_METRIC_W} />
    </Touchable>
  );
});

/** Sütun başlığı — "OYUNCU … <BİRİM>"; birim satırda değil burada bir kez yazılır. */
const RankHead = React.memo(function RankHead({ unit }: { unit: string }) {
  return (
    <View style={styles.rankHead}>
      <Text style={styles.headLabel} {...textScale.badge}>
        {upperTR("Oyuncu")}
      </Text>
      <Text style={[styles.headLabel, styles.headMetric]} {...textScale.badge}>
        {upperTR(unit)}
      </Text>
    </View>
  );
});

/* ══════════════════════════════════════════════════════════════════════════
   Ekran
   ══════════════════════════════════════════════════════════════════════════ */

const keyExtractor = (item: PlayerRankRow) => String(item.id);
/* Hücre = satır + ayraç: VirtualizedList ayracı satırla aynı hücreye koyar. */
const CELL_HEIGHT = RANK_ROW_HEIGHT + hairline;
const getItemLayout = (_data: ArrayLike<PlayerRankRow> | null | undefined, index: number) => ({
  length: CELL_HEIGHT,
  offset: CELL_HEIGHT * index,
  index,
});

export interface PlayersPaneProps {
  /** Lig merkezinin başlığını daraltan kaydırma bağlantısı. */
  scrollProps?: {
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
    scrollEventThrottle: number;
  };
  /** Açılıştaki sıralama ölçütü (İstatistik → "Tüm sıralama"). */
  initialSort?: PlayerSort;
  /** Listenin tepesindeki görünüm seçici (Oyuncular / Lig özeti). */
  lead?: React.ReactNode;
}

export function PlayersPane({ scrollProps, initialSort = "topScorers", lead }: PlayersPaneProps) {
  const scope = useScope();
  const router = useRouter();

  const [sort, setSort] = useState<PaneSort>(initialSort);
  const [search, setSearch] = useState("");
  const [selectedGroup, setSelectedGroup] = useState<number | null>(null);

  const active = SORTS.find((item) => item.key === sort) ?? SORTS[0];

  /* Sezonun grup kurgusu (Puan bölmesiyle ortak önbellek). Okunamazsa grup
     çipi çıkmaz, liste sezon geneli kalır. */
  const seasonId = scope.seasonId;
  const overviewQuery = useQuery({
    queryKey: seasonGroupKeys.overview(seasonId),
    queryFn: () => getSeasonOverview(seasonId as number),
    enabled: scope.ready && seasonId != null,
    staleTime: 60_000,
    retry: 1,
  });
  const groups = useMemo(() => statsGroupsOf(overviewQuery.data), [overviewQuery.data]);
  /* Seçim türetilir: sezon değişince ya da ayar "Sezon geneli"ne dönünce
     geçersiz kalan grup sessizce "Genel"e düşer. */
  const groupId = groups.some((group) => group.id === selectedGroup) ? selectedGroup : null;

  const scopeKey = {
    cityId: scope.cityId ?? undefined,
    leagueId: scope.leagueId ?? undefined,
    seasonId: scope.seasonId ?? undefined,
    groupId,
  };

  /* Tek istek: Puan / İstatistik bölmeleriyle ortak anahtar (bkz. dosya başı). */
  const query = useQuery({
    queryKey: queryKeys.playerRankings(scopeKey, "topScorers"),
    queryFn: () => getPlayerRankings(scopeKey, "topScorers"),
    enabled: scope.ready,
    staleTime: 60_000,
  });

  const refresh = useRefresh(query.refetch, { refreshing: query.isRefetching });

  const rows = useMemo(() => {
    const players = (query.data?.players ?? []).filter(
      (player) => player.name && !JUNK_PLAYER.test(player.name),
    );
    const term = normalize(search);
    const filtered = term
      ? players.filter(
          (player) =>
            normalize(player.name).includes(term) ||
            normalize(player.teamName ?? "").includes(term),
        )
      : players;
    return [...filtered].sort(active.compare);
  }, [active, query.data, search]);

  const openPlayer = useCallback(
    (playerId: number) => router.push(`/oyuncu/${playerId}`),
    [router],
  );

  const busy = query.isLoading || scope.loading;
  const searching = Boolean(search.trim());
  const showPodium = !searching && !busy && rows.length >= 3;

  /* Podyum çizildiyse ilk üç listeden düşülür; aksi hâlde aynı üç oyuncu
     ekranda iki kez görünür ve sıralama "1,2,3,1,2,3" gibi okunur. */
  const listData = useMemo(
    () => (showPodium ? rows.slice(3) : rows),
    [rows, showPodium],
  );
  const lastIndex = listData.length - 1;
  /* Çubukların ölçeği: ölçütün birincisi (podyumdaki lider dahil). */
  const leaderValue = useMemo(() => (rows[0] ? metricNumber(active.metric(rows[0])) : 0), [active, rows]);

  const renderItem = useCallback(
    ({ item, index }: { item: PlayerRankRow; index: number }) => (
      <RankRow
        playerId={item.id}
        rank={showPodium ? index + 4 : index + 1}
        name={item.name}
        image={item.image ?? null}
        /* META AKTİF ÖLÇÜTÜ TEKRAR ETMEZ: gol sıralamasındayken meta'da gol
           yazmaz — sağdaki sütun zaten onu söylüyor ve tekrar, satırı taşırıp
           oyuncu adını kırpan şeydi. */
        meta={[
          active.unit === "maç" ? null : `${num(item.matches)} maç`,
          active.unit === "gol" ? null : `${num(item.goals)} gol`,
          active.unit === "asist" ? null : `${num(item.assists)} asist`,
          /* Takım adı SONDA: satır taşarsa kırpılan şey en uzun ve en az
             bilgi taşıyan parça olsun, "2 as…" değil. */
          item.teamName || "Takımsız",
        ]}
        metric={active.metric(item)}
        ratio={leaderValue > 0 ? metricNumber(active.metric(item)) / leaderValue : 0}
        onPress={openPlayer}
        /* Son satır kartın tabanıdır: alt kenarlık ve alt köşeler onda. */
        style={index === lastIndex ? styles.groupRowLast : styles.groupRow}
      />
    ),
    [active, lastIndex, leaderValue, openPlayer, showPodium],
  );

  return (
    <>
      {!scope.ready && !scope.loading ? (
        <EmptyState
          icon="options-outline"
          title="Lig seçilmedi"
          body="Şehir, lig ve sezon seçince oyuncu sıralaması dolar."
          action={{ label: "Kapsam seç", onPress: () => scope.openScopeSheet("city") }}
        />
      ) : (
        <FlatList
          {...scrollProps}
          data={busy ? [] : listData}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          getItemLayout={getItemLayout}
          ItemSeparatorComponent={GroupSeparator}
          initialNumToRender={12}
          windowSize={8}
          removeClippedSubviews
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl {...refreshControlProps(refresh.refreshing, refresh.onRefresh)} />
          }
          ListHeaderComponent={
            <View style={styles.listHeader}>
              {lead}
              {groups.length ? (
                <ChipGroup style={styles.sortChips}>
                  <Chip
                    label="Genel"
                    icon="layers-outline"
                    selected={groupId == null}
                    size="sm"
                    onPress={() => setSelectedGroup(null)}
                  />
                  {groups.map((group) => (
                    <Chip
                      key={group.id}
                      label={group.group_name}
                      selected={group.id === groupId}
                      size="sm"
                      onPress={() => setSelectedGroup(group.id)}
                    />
                  ))}
                </ChipGroup>
              ) : null}
              <ChipGroup style={styles.sortChips}>
                {SORTS.map((item) => (
                  <Chip
                    key={item.key}
                    label={item.label}
                    icon={item.icon}
                    selected={item.key === sort}
                    size="sm"
                    onPress={() => setSort(item.key)}
                  />
                ))}
              </ChipGroup>
              <Input
                variant="search"
                size="sm"
                value={search}
                onChangeText={setSearch}
                placeholder="Oyuncu veya takım ara"
                autoCorrect={false}
              />

              {query.isError ? <ErrorState error={query.error} variant="banner" /> : null}

              {showPodium ? (
                <Podium
                  players={rows.slice(0, 3)}
                  metricOf={active.metric}
                  unit={active.unit}
                  onPress={openPlayer}
                />
              ) : null}

              {/* Sütun başlığı kartın TEPESİDİR: üst kenarlık ve üst köşeler onda. */}
              {!busy && listData.length > 0 ? (
                <View>
                  <View style={styles.listTitleRow}>
                    <Text style={styles.listTitle} {...textScale.dense}>
                      {searching ? "Arama sonuçları" : "Sıralama"}
                    </Text>
                    <Text style={styles.listMeta} {...textScale.dense}>
                      {`${formatNumber(rows.length)} oyuncu`}
                    </Text>
                  </View>
                  <View style={styles.groupHead}>
                    <RankHead unit={active.unit} />
                  </View>
                </View>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            busy ? (
              /* İskelet de kartta durur; yükleme bitince çerçeve zıplamaz. */
              <View style={styles.skeletonCard}>
                {SKELETON_ROWS.map((key) => (
                  <SkeletonListRow key={key} />
                ))}
              </View>
            ) : query.isError ? (
              <ErrorState error={query.error} onRetry={query.refetch} variant="inline" />
            ) : searching ? (
              <EmptyState
                icon="search-outline"
                title="Eşleşme yok"
                body="Aramaya uyan oyuncu bulunamadı."
                variant="inline"
              />
            ) : (
              <EmptyState
                icon="people-outline"
                title="Oyuncu listesi boş"
                body="Bu sezonda yayınlanmış maç kadrosu bulunmuyor."
                variant="inline"
              />
            )
          }
        />
      )}
    </>
  );
}

/* Kartın kabuğu: satır satır çizilir (bkz. dosya başlığı). */
const GROUP_SHELL = {
  backgroundColor: colors.surface1,
  borderColor: colors.border,
} as const;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  listContent: {
    paddingHorizontal: layout.screenPadding,
    paddingBottom: layout.tabBarHeight + space.xl,
  },
  sortChips: {
    marginHorizontal: -layout.screenPadding,
  },
  listHeader: {
    gap: space.md,
    paddingTop: space.sm,
  },

  /* — Satır grubu (tema.html ".group") — */
  groupHead: {
    ...GROUP_SHELL,
    borderWidth: hairline,
    borderTopLeftRadius: GROUP_RADIUS,
    borderTopRightRadius: GROUP_RADIUS,
    /* Başlığın kendi üst dolgusu ve alt çizgisi yok; kart tepesinde ikisi de gerekir. */
    paddingTop: space.m,
    borderBottomColor: colors.separator,
    overflow: "hidden",
  },
  groupRow: {
    ...GROUP_SHELL,
    borderLeftWidth: hairline,
    borderRightWidth: hairline,
  },
  groupRowLast: {
    ...GROUP_SHELL,
    borderLeftWidth: hairline,
    borderRightWidth: hairline,
    borderBottomWidth: hairline,
    borderBottomLeftRadius: GROUP_RADIUS,
    borderBottomRightRadius: GROUP_RADIUS,
    overflow: "hidden",
  },
  separator: {
    height: hairline,
    backgroundColor: colors.separator,
    borderLeftWidth: hairline,
    borderRightWidth: hairline,
    borderColor: colors.border,
  },
  skeletonCard: {
    borderWidth: hairline,
    borderColor: colors.border,
    borderRadius: GROUP_RADIUS,
    overflow: "hidden",
  },

  /* — Liste başlığı — */
  listTitleRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    paddingTop: space.sm,
    paddingBottom: space.sm,
    paddingHorizontal: space.xxs,
  },
  listTitle: {
    ...type.h2,
    color: colors.textPrimary,
  },
  listMeta: {
    ...type.caption,
    color: colors.textTertiary,
  },

  /* — Sıralama satırı — */
  rankRow: {
    height: RANK_ROW_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    gap: space.m,
    paddingHorizontal: space.md,
  },
  /* Sıra sabit genişlikte: "4" ile "140" avatar sütununu kaydırmaz. */
  rankNum: {
    ...type.tableNumStrong,
    width: 26,
    textAlign: "center",
    color: colors.textTertiary,
  },
  rankBody: {
    flex: 1,
    minWidth: 0,
  },
  rankName: {
    ...type.h4,
    color: colors.textPrimary,
  },
  rankMeta: {
    ...type.caption,
    color: colors.textTertiary,
  },
  rankBar: {
    marginTop: space.xs,
    width: "70%",
  },
  rankHead: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space.md,
    paddingBottom: space.s,
  },
  headLabel: {
    ...type.overline,
    letterSpacing: 0.8,
    color: colors.textTertiary,
  },
  headMetric: {
    marginLeft: "auto",
    minWidth: RANK_METRIC_W,
    textAlign: "center",
  },
});
