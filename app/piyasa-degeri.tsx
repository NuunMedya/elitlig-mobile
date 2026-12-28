/**
 * PİYASA DEĞERİ SIRALAMASI — halka açık oyuncu değeri listesi.
 *
 * WEB: /piyasa-degeri (pages/MarketValueRankings.js). Aynı uç ve aynı süzgeçler:
 * oyuncu arama, mevki, sıralama ölçütü; 50'şer sayfa. Değer TAMAMEN sunucuda
 * hesaplanır (₺); ekran yalnız gösterir.
 *
 * AÇILIŞ: Menü ▸ Lig ▸ "Piyasa değeri"; takım sayfası ▸ Kadro ▸ kadro değeri kutusu
 * (`?teamId=&teamName=` ile o takımın oyuncularına daraltılır).
 *
 * DURUMLAR: iskelet · boş · hata (bayat veri ekranda kalır) · sonsuz kaydırma.
 * Giriş gerekmez; uç halka açıktır.
 */

import { useInfiniteQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { GroupSeparator, groupRowStyle } from "@/components/league/shared";
import {
  BottomSheet,
  Button,
  Chip,
  ChipGroup,
  EmptyState,
  ErrorState,
  Input,
  PlayerRow,
  ScreenHeader,
  SectionHeader,
  SkeletonListRow,
  SkeletonListFooter,
  refreshControlProps,
  useHeaderScroll,
  useRefresh,
} from "@/components/ui";
import {
  formatTlChange,
  formatTlCompact,
  getMarketValueRanking,
  type MarketValuePosition,
  type MarketValueRankingItem,
  type MarketValueSort,
} from "@/lib/api/marketValue";
import { formatNumber } from "@/lib/format";
import { frame, colors, layout, space, type, displayName } from "@/theme";

const PAGE = 50;

const POSITIONS: { key: MarketValuePosition; label: string }[] = [
  { key: "", label: "Tümü" },
  { key: "GOALKEEPER", label: "Kaleci" },
  { key: "DEFENDER", label: "Defans" },
  { key: "MIDFIELDER", label: "Orta saha" },
  { key: "FORWARD", label: "Forvet" },
];

const SORTS: { key: MarketValueSort; label: string }[] = [
  { key: "marketValue", label: "Piyasa değeri" },
  { key: "marketValueChange", label: "Değişim" },
  { key: "marketScore", label: "Performans skoru" },
  { key: "goals", label: "Gol" },
  { key: "matches", label: "Maç" },
];

const POSITION_LABEL: Record<string, string> = {
  GOALKEEPER: "Kaleci",
  DEFENDER: "Defans",
  MIDFIELDER: "Orta saha",
  FORWARD: "Forvet",
};

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default function MarketValueRankingScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ teamId?: string; teamName?: string }>();
  const { scrollY, scrollProps } = useHeaderScroll();

  const teamIdRaw = Number(firstParam(params.teamId));
  const teamId = Number.isInteger(teamIdRaw) && teamIdRaw > 0 ? teamIdRaw : undefined;
  const teamName = firstParam(params.teamName);

  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [position, setPosition] = useState<MarketValuePosition>("");
  const [sort, setSort] = useState<MarketValueSort>("marketValue");
  const [sheet, setSheet] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => setDebounced(search.trim()), 350);
    return () => clearTimeout(id);
  }, [search]);

  const query = useInfiniteQuery({
    queryKey: ["market-values", "ranking", { teamId, position, sort, q: debounced }] as const,
    queryFn: ({ pageParam }) =>
      getMarketValueRanking({ teamId, position, sort, search: debounced, limit: PAGE, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last, all) => {
      const loaded = all.reduce((sum, page) => sum + page.items.length, 0);
      return loaded < last.total && last.items.length > 0 ? loaded : undefined;
    },
    staleTime: 5 * 60_000,
  });

  const items = useMemo(() => query.data?.pages.flatMap((page) => page.items) ?? [], [query.data]);
  const total = query.data?.pages[0]?.total ?? 0;

  const refresh = useRefresh(query.refetch, { refreshing: query.isRefetching && !query.isFetchingNextPage });
  const refreshControl = useMemo(
    () => <RefreshControl {...refreshControlProps(refresh.refreshing, refresh.onRefresh)} />,
    [refresh.refreshing, refresh.onRefresh]
  );

  const openPlayer = useCallback((playerId: number) => router.push(`/oyuncu/${playerId}`), [router]);

  const filtered = position !== "" || sort !== "marketValue";
  const resetFilters = useCallback(() => {
    setPosition("");
    setSort("marketValue");
  }, []);

  const renderItem = useCallback(
    ({ item, index }: { item: MarketValueRankingItem; index: number }) => {
      const change = item.changeAmount ? formatTlChange(item.changeAmount) : null;
      return (
        <PlayerRow
          playerId={item.playerId}
          rank={item.globalRank ?? index + 1}
          name={item.playerName}
          image={item.playerImg}
          meta={[item.position ? POSITION_LABEL[item.position] ?? item.position : null, change]}
          metric={formatTlCompact(item.currentValue)}
          onPress={openPlayer}
          style={groupRowStyle(index, items.length, false)}
        />
      );
    },
    [items.length, openPlayer]
  );

  const header = (
    <View style={styles.listHeader}>
      <View style={styles.searchRow}>
        <Input
          variant="search"
          placeholder="Oyuncu ara"
          value={search}
          onChangeText={setSearch}
          autoCorrect={false}
          returnKeyType="search"
          containerStyle={styles.search}
          accessibilityLabel="Oyuncu ara"
        />
        <Button
          label={filtered ? "Süzgeç •" : "Süzgeç"}
          icon="options-outline"
          variant={filtered ? "primary" : "secondary"}
          onPress={() => setSheet(true)}
        />
      </View>
      <Text style={styles.lead}>
        Değerler Türk lirası cinsindendir ve oyuncuların maç performansına göre her maçtan sonra güncellenir. Ortalama oyuncu yaklaşık 5 milyon ₺ değerindedir.
      </Text>
      {items.length > 0 ? (
        <SectionHeader
          title={SORTS.find((s) => s.key === sort)?.label ?? "Sıralama"}
          meta={`${formatNumber(items.length)} / ${formatNumber(total)} oyuncu`}
          inset="flush"
        />
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScreenHeader
        title="Piyasa değeri"
        overline={teamName ? displayName(teamName) : "OYUNCU SIRALAMASI"}
        subtitle={teamName ? "Takım oyuncuları" : "Tüm oyuncular"}
        back
        scrollY={scrollY}
      />

      {query.isLoading ? (
        <View style={styles.loading}>
          <SkeletonListRow count={8} />
        </View>
      ) : query.isError && items.length === 0 ? (
        <ErrorState error={query.error} onRetry={query.refetch} />
      ) : (
        <FlatList
          {...scrollProps}
          data={items}
          keyExtractor={(item) => String(item.playerId)}
          renderItem={renderItem}
          ItemSeparatorComponent={GroupSeparator}
          ListHeaderComponent={header}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={refreshControl}
          onEndReachedThreshold={0.5}
          onEndReached={() => {
            if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
          }}
          ListFooterComponent={query.isFetchingNextPage ? <SkeletonListFooter /> : null}
          ListEmptyComponent={
            <EmptyState
              icon="diamond-outline"
              title="Kayıt bulunamadı"
              body="Bu süzgeçle eşleşen oyuncu yok. Aramayı ya da süzgeci değiştirebilirsin."
              variant="inline"
              action={filtered ? { label: "Süzgeci temizle", onPress: resetFilters } : undefined}
            />
          }
        />
      )}

      <BottomSheet
        visible={sheet}
        onClose={() => setSheet(false)}
        title="Süzgeç"
        footer={<Button label="Uygula" onPress={() => setSheet(false)} />}
      >
        <View style={styles.sheetBody}>
          <Text style={styles.sheetLabel}>MEVKİ</Text>
          <ChipGroup>
            {POSITIONS.map((p) => (
              <Chip key={p.key || "all"} label={p.label} selected={position === p.key} onPress={() => setPosition(p.key)} />
            ))}
          </ChipGroup>
          <Text style={styles.sheetLabel}>SIRALAMA ÖLÇÜTÜ</Text>
          <ChipGroup>
            {SORTS.map((s) => (
              <Chip key={s.key} label={s.label} selected={sort === s.key} onPress={() => setSort(s.key)} />
            ))}
          </ChipGroup>
        </View>
      </BottomSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  loading: { padding: layout.screenPadding, gap: space.md },
  list: { ...frame.page, paddingHorizontal: layout.screenPadding, paddingBottom: space.xxl },
  listHeader: { gap: space.md, paddingTop: space.sm, paddingBottom: space.sm },
  searchRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  search: { flex: 1 },
  lead: { ...type.bodySm, color: colors.textSecondary },
  sheetBody: { gap: space.md, paddingBottom: space.md },
  sheetLabel: { ...type.overline, color: colors.textTertiary },
});

