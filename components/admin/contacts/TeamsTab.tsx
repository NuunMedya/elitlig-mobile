/**
 * Rehber → TAKIMLAR (web RehberTeams.js liste görünümü).
 *
 * Sunucu süzgeçli ve sayfalı (GET /api/tools/contacts/teams): arama, il,
 * sıralama, "iletişimi olanlar". Süzgeç sayfası ve etkin süzgeç çipleri;
 * il seçilmemişken yüklü takımlardan il sayıları çip olarak çıkar; son
 * bakılan takımlar üstte. Takım kartında başkana Ara · WhatsApp · Mesaj · Not
 * tek dokunuş; kartı kaydır: ara / WhatsApp; basılı tut: çoklu seçim.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useFocusEffect, useRouter } from "expo-router";
import React, { forwardRef, useCallback, useImperativeHandle, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { OptionSheet, ToggleField } from "@/components/admin";
import { CountStrip } from "@/components/admin/team/ManageKit";
import { BottomSheet, Button, Chip, ChipGroup, EmptyState, ErrorState, Reveal, SkeletonListRow, TeamLogo, Touchable } from "@/components/ui";
import { listDirectoryTeams, TEAM_SORTS, type DirectoryTeam, type TeamSort } from "@/lib/api/admin/contacts";
import { mediaUrl } from "@/lib/format";
import { colors, hairline, radius, space, textScale, type, upperTR } from "@/theme";

import { teamToPerson, type Person } from "./person";
import { readRecentTeams, type RecentTeam } from "./recentTeams";
import { LetterList } from "./shell/LetterList";
import { ListControls } from "./shell/ListControls";
import type { Selection } from "./shell/useSelection";
import { TeamDirectoryCard } from "./TeamDirectoryCard";
import type { ContactActions } from "./useContactActions";

const PAGE_SIZE = 60;

export interface TeamsTabHandle {
  rows: () => Person[];
}

export const TeamsTab = forwardRef<TeamsTabHandle, { actions: ContactActions; selection: Selection; bottomInset: number }>(function TeamsTab(
  { actions, selection, bottomInset },
  ref
) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [city, setCity] = useState<string | null>(null);
  const [sort, setSort] = useState<TeamSort>("name");
  const [hasContact, setHasContact] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [picker, setPicker] = useState<"city" | null>(null);
  const [recent, setRecent] = useState<RecentTeam[]>([]);

  // Karttan dönünce son bakılanlar tazelensin.
  useFocusEffect(
    useCallback(() => {
      void readRecentTeams().then(setRecent);
    }, [])
  );

  const query = useInfiniteQuery({
    queryKey: ["admin", "contacts", "teams", { q, city, sort, hasContact }],
    queryFn: ({ pageParam }) => listDirectoryTeams({ q, city, sort, has_contact: hasContact, page: pageParam, page_size: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
  });

  const items = useMemo(() => query.data?.pages.flatMap((p) => p?.items ?? []) ?? [], [query.data]);
  const first = query.data?.pages[0];
  const cities = first?.cities ?? [];

  useImperativeHandle(ref, () => ({ rows: () => items.map(teamToPerson).filter((p): p is Person => Boolean(p)) }), [items]);

  // İl sayıları (yüklü takımlardan), çoktan aza.
  const cityCounts = useMemo(() => {
    const map = new Map<string, number>();
    items.forEach((t) => {
      if (t.city) map.set(t.city, (map.get(t.city) || 0) + 1);
    });
    return [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "tr")).slice(0, 12);
  }, [items]);

  const open = useCallback((id: number) => router.push(`/yonetim/araclar/rehber/takim/${id}` as never), [router]);
  const noCaptain = items.filter((t) => !t.captains?.length).length;
  const reachable = items.filter((t) => t.contact_count > 0).length;
  const filterCount = (city ? 1 : 0) + (hasContact ? 1 : 0) + (sort !== "name" ? 1 : 0);
  const reset = () => {
    setCity(null);
    setHasContact(false);
    setSort("name");
  };

  const chips = filterCount ? (
    <View style={styles.chips}>
      {city ? <Chip label={city} icon="location-outline" size="sm" selected onDismiss={() => setCity(null)} /> : null}
      {hasContact ? <Chip label="İletişimi olanlar" icon="call-outline" size="sm" selected onDismiss={() => setHasContact(false)} /> : null}
      {sort !== "name" ? <Chip label={TEAM_SORTS.find((s) => s.key === sort)?.label ?? ""} icon="swap-vertical-outline" size="sm" selected onDismiss={() => setSort("name")} /> : null}
    </View>
  ) : null;

  const header = (
    <View style={styles.header}>
      {first ? (
        <CountStrip
          items={[
            { key: "total", label: "Takım", value: first.total, icon: "shield-outline" },
            { key: "contact", label: "Ulaşılır", value: reachable, tone: "info", icon: "call-outline", selected: hasContact, onPress: () => setHasContact((v) => !v) },
            { key: "nocap", label: "Başkansız", value: noCaptain, tone: noCaptain ? "warn" : undefined, icon: "alert-circle-outline" },
          ]}
        />
      ) : null}
      <ListControls
        search={q}
        onSearch={setQ}
        placeholder="Takım adı ara"
        filterCount={filterCount}
        onFilters={() => setSheet(true)}
        chips={chips}
        summary={first ? `${items.length} / ${first.total} takım` : null}
        delay={350}
      />
      {!city && cityCounts.length > 1 ? (
        <ChipGroup scrollable contentPadding={0}>
          {cityCounts.map(([name, count]) => (
            <Chip key={name} label={name} count={count} size="sm" onPress={() => setCity(name)} />
          ))}
        </ChipGroup>
      ) : null}
      {recent.length && !q && !city ? (
        <View style={styles.recent}>
          <View style={styles.recentHead}>
            <Ionicons name="time-outline" size={12} color={colors.textTertiary} />
            <Text style={styles.recentTitle} {...textScale.dense}>
              SON BAKILANLAR
            </Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recentRow}>
            {recent.map((t) => (
              <Touchable key={t.team_id} onPress={() => open(t.team_id)} style={styles.recentItem} feedback="chip" accessibilityLabel={`${t.team_name} takım kartı`}>
                <TeamLogo name={t.team_name} logo={mediaUrl(t.logo)} size={22} />
                <Text style={styles.recentName} numberOfLines={1} {...textScale.dense}>
                  {t.team_name}
                </Text>
              </Touchable>
            ))}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );

  const empty = query.isLoading ? (
    <View style={styles.pad}>
      <SkeletonListRow count={4} />
    </View>
  ) : query.error ? (
    <View style={styles.pad}>
      <ErrorState error={query.error} onRetry={() => void query.refetch()} variant="inline" />
    </View>
  ) : (
    <View style={styles.pad}>
      <EmptyState
        variant="inline"
        icon="shield-outline"
        title={q || city || hasContact ? "Süzgece uyan takım yok" : "Takım yok"}
        body="Arama ya da il süzgecini değiştir."
        action={q || filterCount ? { label: "Süzgeçleri temizle", onPress: () => { setQ(""); reset(); } } : undefined}
      />
    </View>
  );

  return (
    <>
      <LetterList<DirectoryTeam>
        data={items}
        nameOf={(t) => t.team_name}
        keyOf={(t) => String(t.team_id)}
        rail={sort === "name" && items.length > 14}
        bottomInset={bottomInset}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        refreshing={query.isRefetching && !query.isFetchingNextPage}
        onRefresh={() => void query.refetch()}
        onEndReached={() => query.hasNextPage && void query.fetchNextPage()}
        onEndReachedThreshold={0.6}
        ListFooterComponent={query.isFetchingNextPage ? <SkeletonListRow count={2} /> : null}
        initialNumToRender={8}
        renderItem={(t, i) => {
          const person = teamToPerson(t);
          return (
            <Reveal index={Math.min(i, 6)}>
              <TeamDirectoryCard
                team={t}
                actions={actions}
                onPress={() => open(t.team_id)}
                selecting={selection.active}
                selected={Boolean(person && selection.has(person.id))}
                onSelect={person ? () => (selection.active ? selection.toggle(person) : selection.start(person)) : undefined}
              />
            </Reveal>
          );
        }}
      />

      <BottomSheet
        visible={sheet}
        onClose={() => setSheet(false)}
        title="Süzgeç ve sıralama"
        snap="content"
        footer={
          <View style={styles.footer}>
            <Button label="Temizle" variant="ghost" onPress={reset} disabled={!filterCount} />
            <View style={styles.flexOne} />
            <Button label={first ? `${first.total} takımı göster` : "Göster"} onPress={() => setSheet(false)} />
          </View>
        }
      >
        <Text style={styles.overline} {...textScale.badge}>{upperTR("İl")}</Text>
        <View style={styles.wrap}>
          <Chip label={city ?? "Tüm iller"} icon="location-outline" selected={Boolean(city)} onPress={() => setPicker("city")} onDismiss={city ? () => setCity(null) : undefined} />
        </View>
        <Text style={styles.overline} {...textScale.badge}>{upperTR("Sıralama")}</Text>
        <View style={styles.wrap}>
          {TEAM_SORTS.map((s) => (
            <Chip key={s.key} label={s.label} selected={sort === s.key} onPress={() => setSort(s.key)} />
          ))}
        </View>
        <View style={styles.toggles}>
          <ToggleField label="Yalnız iletişimi olanlar" value={hasContact} onChange={setHasContact} />
        </View>
      </BottomSheet>

      <OptionSheet<string>
        visible={picker === "city"}
        onClose={() => setPicker(null)}
        title="İl"
        options={cities.map((c) => ({ value: c, label: c }))}
        value={city}
        clearable
        searchable
        onSelect={(v) => {
          setCity((v as string | null) ?? null);
          setPicker(null);
        }}
      />
    </>
  );
});

const styles = StyleSheet.create({
  flexOne: { flex: 1 },
  header: { gap: space.sm, paddingBottom: space.xs, paddingRight: space.lg },
  pad: { paddingRight: space.lg, paddingTop: space.md },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  overline: { ...type.overline, color: colors.textTertiary, marginTop: space.lg, marginBottom: space.sm },
  toggles: { marginTop: space.md },
  footer: { flexDirection: "row", alignItems: "center", gap: space.sm },
  recent: { gap: space.xs },
  recentHead: { flexDirection: "row", alignItems: "center", gap: space.xs },
  recentTitle: { ...type.overline, color: colors.textTertiary },
  recentRow: { gap: space.s },
  recentItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    minHeight: 44,
    paddingVertical: space.xs,
    paddingHorizontal: space.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
    borderWidth: hairline,
    borderColor: colors.glassLine,
    maxWidth: 180,
  },
  recentName: { ...type.labelSm, color: colors.textPrimary, flexShrink: 1 },
});
