/**
 * HABERLER — haber ve yazı yönetimi listesi (web /editor/haberler, NewsManager.js).
 *
 * NE: durum çipleri (Tümü / Yayında / Taslak / Sabit), kategori şeridi,
 * başlıkta arama (sunucu), sayfalı sonsuz liste. Karta dokunmak düzenleyiciyi
 * açar (/yonetim/haberler/[id]); uzun basmak hızlı işlemler: yayınla / taslağa
 * al, sabitle, önizle, bağlantıyı paylaş, sil. Köşe yazıları da haber olarak
 * buradan yayınlanır (web'deki "Yazı ekle" aynı formu açar).
 *
 * "Sabit" süzgeci sunucuda yoktur; sabit haberler sıralamada en üstte durduğu
 * için yüklenen sayfalardan süzülür.
 */

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useRouter, type Href } from "expo-router";
import React, { useMemo, useState } from "react";
import { Alert, Share, StyleSheet, View } from "react-native";

import { ActionSheet, AdminList, AdminScreen, confirmAction, useAdminMutation, type FilterOption } from "@/components/admin";
import { NewsCard, newsCategoryTile, useNewsScope } from "@/components/admin/news/NewsParts";
import {
  EMPTY_NEWS_FILTERS,
  NEWS_PERIODS,
  NewsFilterSheet,
  WeeklyDraftSheet,
  activeNewsFilterCount,
  applyNewsFilters,
  type NewsListFilters,
  type WeeklyForm,
} from "@/components/admin/news/NewsFilterSheets";
import { CountTiles } from "@/components/admin/system/SysKit";
import { Chip, ChipGroup, FAB, useToast } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { hasAnyPermission } from "@/lib/admin/access";
import {
  createWeeklyDraft,
  deleteNews,
  getScopeCatalog,
  listAdminNews,
  NEWS_CATEGORY_LABELS,
  updateNews,
  type AdminNews,
  type NewsCategory,
} from "@/lib/api/admin/news";
import { webNewsUrl } from "@/lib/links";
import { useAuth } from "@/providers/AuthProvider";
import { space } from "@/theme";

type StatusFilter = "" | "published" | "draft" | "pinned";

const FILTERS: FilterOption<StatusFilter>[] = [
  { key: "", label: "Tümü" },
  { key: "published", label: "Yayında" },
  { key: "draft", label: "Taslak" },
  { key: "pinned", label: "Sabit" },
];

const PAGE = 30;

export default function NewsListScreen() {
  const auth = useAuth();
  const router = useRouter();
  const scope = useNewsScope(auth.user);
  const [status, setStatus] = useState<StatusFilter>("");
  const [category, setCategory] = useState<NewsCategory | "">("");
  const [q, setQ] = useState("");
  const [menu, setMenu] = useState<AdminNews | null>(null);
  const toast = useToast();
  const [filters, setFilters] = useState<NewsListFilters>(EMPTY_NEWS_FILTERS);
  const [filterOpen, setFilterOpen] = useState(false);
  const [newMenu, setNewMenu] = useState(false);
  const [weeklyOpen, setWeeklyOpen] = useState(false);
  const [weeklyBusy, setWeeklyBusy] = useState(false);
  const catalog = useQuery({ queryKey: ["admin", "news", "scope-catalog"], queryFn: getScopeCatalog, staleTime: 10 * 60_000 });

  const canCreate = hasAnyPermission(auth.user, ["news.create"]);
  const canUpdate = hasAnyPermission(auth.user, ["news.update"]);
  const canPublish = hasAnyPermission(auth.user, ["news.publish"]);
  const canDelete = hasAnyPermission(auth.user, ["news.delete"]);

  const query = useInfiniteQuery({
    queryKey: ["admin", "news", "list", status, category, q],
    queryFn: ({ pageParam }) =>
      listAdminNews({
        status: status === "pinned" ? undefined : status || undefined,
        category: category || undefined,
        search: q || undefined,
        page: pageParam,
        limit: status === "pinned" ? 100 : PAGE,
      }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.totalPages && status !== "pinned" ? last.page + 1 : undefined),
    enabled: canUpdate,
  });

  const items = useMemo(() => {
    const all = query.data?.pages.flatMap((p) => p.items) ?? [];
    return applyNewsFilters(status === "pinned" ? all.filter((n) => n.pinned) : all, filters);
  }, [query.data, status, filters]);
  const filterCount = activeNewsFilterCount(filters);
  const total = query.data?.pages[0]?.total;

  const quick = useAdminMutation(
    ({ item, patch }: { item: AdminNews; patch: Partial<Pick<AdminNews, "status" | "pinned">> }) => updateNews(item.id, patch),
    {
      success: (_r, { patch }) =>
        patch.status === "published" ? "Haber yayına alındı." : patch.status === "draft" ? "Haber taslağa alındı." : patch.pinned ? "Haber sabitlendi." : "Sabitleme kaldırıldı.",
      invalidate: [["admin", "news"]],
    }
  );
  const remove = useAdminMutation((item: AdminNews) => deleteNews(item.id), {
    success: "Haber silindi. Çöp kutusundan geri alınabilir.",
    invalidate: [["admin", "news"]],
  });

  const askDelete = async (item: AdminNews) => {
    const ok = await confirmAction({ title: "Haber silinsin mi?", message: `“${item.title}” silinecek.`, confirmLabel: "Sil", destructive: true });
    if (ok) remove.mutate(item);
  };

  const generateWeekly = async (form: WeeklyForm) => {
    setWeeklyBusy(true);
    try {
      const data = await createWeeklyDraft({ city_id: form.cityId, league_id: form.leagueId, season_id: form.seasonId, days: form.days, tone: form.tone });
      setWeeklyOpen(false);
      void query.refetch();
      toast.show({ message: data?.message || "Haftalık özet taslak olarak kaydedildi. Okuyup düzenledikten sonra yayına alın.", tone: "success" });
      if (data?.item?.id) router.push(`/yonetim/haberler/${encodeURIComponent(data.item.id)}` as Href);
    } catch (error) {
      // Alt sayfa açıkken Toast Modal'ın altında kalır: hata Alert ile söylenir.
      Alert.alert("Taslak oluşturulamadı", errorText(error));
    } finally {
      setWeeklyBusy(false);
    }
  };

  const editable = (item: AdminNews) => canUpdate && scope.canEditItem(item);

  return (
    <AdminScreen
      title="Haberler"
      subtitle={scope.nationwide ? "Türkiye geneli ve il haberleri" : `${scope.ownCityName ?? "İlin"} haberleri`}
      permission={["news.create", "news.update"]}
      scroll={false}
      overlay={
        canCreate ? (
          <FAB icon="add" label="Yeni" extended onPress={() => setNewMenu(true)} accessibilityLabel="Yeni haber menüsü" />
        ) : null
      }
    >
      <AdminList<AdminNews>
        data={canUpdate ? items : []}
        loading={query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        refreshing={query.isRefetching && !query.isFetchingNextPage}
        onRefresh={query.refetch}
        onEndReached={() => void query.fetchNextPage()}
        hasMore={query.hasNextPage}
        loadingMore={query.isFetchingNextPage}
        search={q}
        onSearch={setQ}
        searchPlaceholder="Başlıkta ara"
        filters={FILTERS}
        filter={status}
        onFilter={(key) => setStatus(key as StatusFilter)}
        extraHeader={
          <View style={styles.header}>
            {canUpdate && query.data ? (
              <CountTiles<StatusFilter>
                value={status || null}
                onChange={(key) => setStatus(key ?? "")}
                items={[
                  { key: "published", label: "Yayında", value: items.filter((n) => n.status === "published").length, icon: "radio-button-on", tone: "win" },
                  { key: "draft", label: "Taslak", value: items.filter((n) => n.status !== "published").length, icon: "document-outline", tone: "neutral" },
                  { key: "pinned", label: "Sabit", value: items.filter((n) => n.pinned).length, icon: "pin", tone: "brand" },
                ]}
              />
            ) : null}
            <ChipGroup scrollable contentPadding={0}>
              <Chip label={filterCount ? `Süzgeçler · ${filterCount}` : "Süzgeçler"} icon="options-outline" selected={filterCount > 0} onPress={() => setFilterOpen(true)} size="sm" />
              <Chip label="Tüm kategoriler" icon="apps-outline" selected={!category} onPress={() => setCategory("")} size="sm" />
              {(Object.keys(NEWS_CATEGORY_LABELS) as NewsCategory[]).map((key) => (
                <Chip key={key} label={NEWS_CATEGORY_LABELS[key]} icon={newsCategoryTile(key).icon} selected={category === key} onPress={() => setCategory(key)} size="sm" />
              ))}
            </ChipGroup>
            {filterCount ? (
              <ChipGroup scrollable contentPadding={0}>
                {filters.cityId != null ? (
                  <Chip
                    label={filters.cityId === 0 ? "Türkiye geneli" : catalog.data?.cities.find((c) => c.id === filters.cityId)?.city_name ?? "İl"}
                    icon="location-outline"
                    size="sm"
                    selected
                    onDismiss={() => setFilters((f) => ({ ...f, cityId: null, leagueId: null, seasonId: null }))}
                  />
                ) : null}
                {filters.leagueId != null ? (
                  <Chip label={catalog.data?.leagues.find((l) => l.id === filters.leagueId)?.league_name ?? "Lig"} icon="trophy-outline" size="sm" selected onDismiss={() => setFilters((f) => ({ ...f, leagueId: null, seasonId: null }))} />
                ) : null}
                {filters.seasonId != null ? (
                  <Chip label={catalog.data?.seasons.find((x) => x.id === filters.seasonId)?.season_name ?? "Sezon"} icon="calendar-outline" size="sm" selected onDismiss={() => setFilters((f) => ({ ...f, seasonId: null }))} />
                ) : null}
                {filters.period ? <Chip label={NEWS_PERIODS.find((p) => p.value === filters.period)?.label ?? ""} icon="time-outline" size="sm" selected onDismiss={() => setFilters((f) => ({ ...f, period: "" }))} /> : null}
                {filters.noCover ? <Chip label="Kapaksız" icon="image-outline" size="sm" selected onDismiss={() => setFilters((f) => ({ ...f, noCover: false }))} /> : null}
                {filters.pinned ? <Chip label="Sabitlenenler" icon="pin" size="sm" selected onDismiss={() => setFilters((f) => ({ ...f, pinned: false }))} /> : null}
              </ChipGroup>
            ) : null}
          </View>
        }
        summary={total != null && status !== "pinned" ? `${total} haber` : status === "pinned" && query.data ? `${items.length} sabit haber` : null}
        keyExtractor={(n) => n.id}
        emptyIcon="newspaper-outline"
        emptyTitle={canUpdate ? "Bu filtrede haber yok" : "Listeyi görme yetkin yok"}
        emptyBody={canUpdate ? "“Yeni haber” ile ilk haberi ya da yazıyı ekle." : "Yeni haber yazabilirsin; listeyi görmek için news.update yetkisi gerekir."}
        emptyAction={canCreate ? { label: "Yeni haber", onPress: () => router.push("/yonetim/haberler/yeni" as Href) } : undefined}
        renderItem={({ item }) => (
          <NewsCard
            item={item}
            scope={scope.scopeLabel(item)}
            locked={!scope.canEditItem(item)}
            onPress={() => (editable(item) ? router.push(`/yonetim/haberler/${encodeURIComponent(item.id)}` as Href) : router.push(`/haber/${encodeURIComponent(item.id)}` as Href))}
            onLongPress={() => setMenu(item)}
          />
        )}
      />

      <NewsFilterSheet visible={filterOpen} value={filters} catalog={catalog.data} nationwide={scope.nationwide} onClose={() => setFilterOpen(false)} onApply={(next) => { setFilters(next); setFilterOpen(false); }} />
      <WeeklyDraftSheet visible={weeklyOpen} catalog={catalog.data} nationwide={scope.nationwide} ownCityId={scope.ownCityId} busy={weeklyBusy} onClose={() => setWeeklyOpen(false)} onCreate={(form) => void generateWeekly(form)} />
      <ActionSheet
        visible={newMenu}
        onClose={() => setNewMenu(false)}
        title="Yeni"
        actions={[
          { label: "Yeni haber", hint: "Boş bir haber ya da yazı aç", icon: "create-outline", onPress: () => router.push("/yonetim/haberler/yeni" as Href) },
          { label: "Yapay zekâ ile haftalık özet taslağı", hint: "Seçili kapsamdaki maçlardan taslak yazar", icon: "sparkles-outline", onPress: () => setWeeklyOpen(true) },
        ]}
      />
      <ActionSheet
        visible={menu != null}
        onClose={() => setMenu(null)}
        title={menu?.title}
        actions={
          menu
            ? [
                { label: "Düzenle", icon: "create-outline", hidden: !editable(menu), onPress: () => router.push(`/yonetim/haberler/${encodeURIComponent(menu.id)}` as Href) },
                {
                  label: menu.status === "published" ? "Taslağa al" : "Yayınla",
                  icon: menu.status === "published" ? "eye-off-outline" : "paper-plane-outline",
                  hidden: !editable(menu) || (menu.status !== "published" && !canPublish),
                  onPress: () => quick.mutate({ item: menu, patch: { status: menu.status === "published" ? "draft" : "published" } }),
                },
                {
                  label: menu.pinned ? "Sabitlemeyi kaldır" : "Listenin başına sabitle",
                  icon: menu.pinned ? "pin-outline" : "pin",
                  hidden: !editable(menu),
                  onPress: () => quick.mutate({ item: menu, patch: { pinned: !menu.pinned } }),
                },
                { label: "Önizle", icon: "eye-outline", onPress: () => router.push(`/haber/${encodeURIComponent(menu.id)}` as Href) },
                {
                  label: "Bağlantıyı paylaş",
                  icon: "share-social-outline",
                  hidden: menu.status !== "published",
                  onPress: () => void Share.share({ message: `${menu.title}\n${webNewsUrl(menu)}` }),
                },
                { label: "Sil", icon: "trash-outline", danger: true, hidden: !canDelete || !scope.canEditItem(menu), onPress: () => void askDelete(menu) },
              ]
            : []
        }
      />
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  header: { gap: space.md },
});
