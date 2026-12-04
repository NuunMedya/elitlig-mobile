/**
 * EKİPMAN → ENVANTER (web Inventory.js): arama, alttan açılan süzgeç sayfası,
 * durum çipleri, seçerek toplu işlem (kartı uzun bas → seç), CSV dışa
 * aktarma. Excel'den içe aktarma telefonda sunulmaz (bkz. rapor): dosya
 * seçici ve tablo ayrıştırıcı paketi yok; toplu giriş masaüstünde yapılır.
 */

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { ActionSheet, AdminList, SelectField, confirmAction, useAdminMutation, type SheetAction } from "@/components/admin";
import { BottomSheet, Button, Chip, ChipGroup, useToast } from "@/components/ui";
import { shareCsv } from "@/components/admin/evaluations/shareCsv";
import { errorText } from "@/lib/admin/errors";
import {
  ALERTS, CONDITIONS, EMPTY_EQ_FILTER, SORTS, STATUS_META, bulkEqItems, eqActiveFilterCount, eqFilterParams, eqItemsCsv, eqKeys, listEqHolders, listEqItems,
  type EqFilter, type EqItem,
} from "@/lib/api/admin/equipment";
import { colors, layout, radius, space, textScale, type } from "@/theme";

import { ItemCard, useEq } from "./EqKit";
import { BulkValueSheet, useEqRefresh } from "./EqSheets";

const PAGE = 60;
const DEFAULT_STATUS_CHIPS = ["in_stock", "assigned", "in_use", "maintenance", "broken"] as const;

export function EqInventorySection({ preset, presetKey }: { preset: Partial<EqFilter> | null; presetKey: number }) {
  const eq = useEq();
  const toast = useToast();
  const refresh = useEqRefresh();
  const [filter, setFilter] = useState<EqFilter>(EMPTY_EQ_FILTER);
  const [sheet, setSheet] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [bulkMenu, setBulkMenu] = useState(false);
  const [bulkAction, setBulkAction] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (preset) setFilter({ ...EMPTY_EQ_FILTER, ...preset });
    // yalnız yeni bir hazır süzgeç geldiğinde
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetKey]);

  const params = useMemo(() => eqFilterParams(filter), [filter]);
  const query = useInfiniteQuery({
    queryKey: [...eqKeys.all, "items", params],
    queryFn: ({ pageParam }) => listEqItems({ ...params, page: pageParam, page_size: PAGE }),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (pages.flatMap((p) => p.items).length < last.total ? pages.length + 1 : undefined),
  });
  const items = useMemo(() => query.data?.pages.flatMap((p) => p.items) ?? [], [query.data]);
  const total = query.data?.pages[0]?.total ?? 0;
  const tags = query.data?.pages[0]?.tags ?? [];
  const picked = items.filter((i) => selected.includes(i.id));
  const selecting = selected.length > 0;
  const toggle = (id: number) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const runBulk = useAdminMutation((v: { action: string; value?: unknown }) => bulkEqItems({ ids: selected, action: v.action, value: v.value }), {
    onSuccess: (r, v) => {
      toast.show({ message: `${r.updated} ekipman güncellendi${r.skipped?.length ? `, ${r.skipped.length} atlandı (${r.skipped[0].message})` : ""}.`, tone: r.skipped?.length ? "warn" : "success" });
      if (v.action === "delete") setSelected([]);
      void refresh();
    },
  });

  const assignable = picked.filter((i) => i.can_edit && (i.tracking === "bulk" ? (i.available_quantity ?? 0) > 0 : i.status === "in_stock"));
  const bulkActions: SheetAction[] = [
    { label: `Zimmetle / çıkış (${assignable.length})`, icon: "person-add-outline", hidden: !eq.perms.assign || !assignable.length, onPress: () => eq.assign(assignable) },
    { label: "Rezerve et", icon: "calendar-outline", hidden: !eq.perms.assign, onPress: () => eq.reserve(picked) },
    { label: "Konum değiştir", icon: "location-outline", hidden: !eq.perms.manage, onPress: () => setBulkAction("location") },
    { label: "Durum değiştir", icon: "sync-outline", hidden: !eq.perms.manage, onPress: () => setBulkAction("status") },
    { label: "Kategori değiştir", icon: "layers-outline", hidden: !eq.perms.manage, onPress: () => setBulkAction("category") },
    { label: "Kondisyon değiştir", icon: "pulse-outline", hidden: !eq.perms.manage, onPress: () => setBulkAction("condition") },
    { label: "Etiket ekle", icon: "pricetag-outline", hidden: !eq.perms.manage, onPress: () => setBulkAction("tags_add") },
    {
      label: `${selected.length} ekipmanı sil`, icon: "trash-outline", danger: true, hidden: !eq.perms.manage,
      onPress: async () => {
        if (await confirmAction({ title: `${selected.length} ekipmanı sil`, message: "Seçilen kartlar kalıcı olarak silinir. Zimmetteki ekipman atlanır.", confirmLabel: "Sil", destructive: true })) runBulk.mutate({ action: "delete" });
      },
    },
  ];

  const exportCsv = async () => {
    setExporting(true);
    try {
      const data = await listEqItems({ ...params, export: 1 });
      await shareCsv(`ekipman-envanteri-${new Date().toISOString().slice(0, 10)}.csv`, eqItemsCsv(data.items));
    } catch (e) {
      toast.show({ message: errorText(e, "Dışa aktarılamadı."), tone: "danger" });
    } finally {
      setExporting(false);
    }
  };

  const activeCount = eqActiveFilterCount(filter);
  const set = (patch: Partial<EqFilter>) => setFilter((f) => ({ ...f, ...patch }));

  return (
    <>
      <AdminList<EqItem>
        data={items}
        loading={query.isLoading}
        error={query.error}
        onRetry={() => void query.refetch()}
        refreshing={query.isRefetching && !query.isFetchingNextPage}
        onRefresh={() => void query.refetch()}
        onEndReached={() => void query.fetchNextPage()}
        hasMore={query.hasNextPage}
        loadingMore={query.isFetchingNextPage}
        search={filter.q}
        onSearch={(q) => set({ q })}
        searchPlaceholder="Ad, etiket no, seri no, marka, kişi…"
        extraHeader={
          <View style={styles.head}>
            <ChipGroup scrollable contentPadding={0}>
              <Chip label={activeCount ? `Süzgeçler (${activeCount})` : "Süzgeçler"} icon="options-outline" size="sm" selected={activeCount > 0} onPress={() => setSheet(true)} />
              {DEFAULT_STATUS_CHIPS.map((s) => (
                <Chip
                  key={s}
                  label={STATUS_META[s].label}
                  size="sm"
                  selected={filter.status.includes(s)}
                  onPress={() => set({ status: filter.status.includes(s) ? filter.status.filter((x) => x !== s) : [...filter.status, s] })}
                />
              ))}
              {activeCount || filter.q ? <Chip label="Temizle" icon="close" size="sm" onPress={() => setFilter(EMPTY_EQ_FILTER)} /> : null}
              <Chip label={exporting ? "Hazırlanıyor…" : "CSV paylaş"} icon="share-outline" size="sm" disabled={exporting || !total} onPress={() => void exportCsv()} />
            </ChipGroup>
            {selecting ? (
              <View style={styles.bulkBar}>
                <Text style={styles.bulkText} {...textScale.dense}>{selected.length} seçildi</Text>
                <Button label="İşlem" size="sm" icon="ellipsis-horizontal" onPress={() => setBulkMenu(true)} />
                <Button label="Vazgeç" size="sm" variant="ghost" onPress={() => setSelected([])} />
              </View>
            ) : null}
          </View>
        }
        summary={query.data ? `${total} ekipman${selecting ? "" : " · seçmek için karta uzun bas"}` : null}
        keyExtractor={(i) => String(i.id)}
        emptyIcon="cube-outline"
        emptyTitle={activeCount || filter.q ? "Süzgeçlere uyan ekipman yok" : "Envanter boş"}
        emptyBody={activeCount || filter.q ? undefined : "Sağ üstteki + ile ilk ekipmanı ekleyin."}
        emptyAction={eq.perms.manage && !activeCount && !filter.q ? { label: "Yeni ekipman", onPress: () => eq.edit(null) } : undefined}
        contentStyle={styles.listPad}
        renderItem={({ item }) => (
          <ItemCard item={item} selected={selected.includes(item.id)} onPress={() => (selecting ? toggle(item.id) : eq.openItem(item.id))} onLongPress={() => toggle(item.id)} />
        )}
      />

      <FilterSheet visible={sheet} onClose={() => setSheet(false)} filter={filter} onChange={setFilter} tags={tags} />
      <ActionSheet visible={bulkMenu} onClose={() => setBulkMenu(false)} title={`${selected.length} ekipman`} actions={bulkActions} />
      <BulkValueSheet
        visible={bulkAction != null}
        onClose={() => setBulkAction(null)}
        action={bulkAction}
        meta={eq.meta}
        count={selected.length}
        onSubmit={async (value) => {
          await runBulk.mutateAsync({ action: bulkAction as string, value });
        }}
      />
    </>
  );
}

function FilterSheet({ visible, onClose, filter, onChange, tags }: { visible: boolean; onClose: () => void; filter: EqFilter; onChange: (f: EqFilter) => void; tags: string[] }) {
  const eq = useEq();
  const holders = useQuery({
    queryKey: [...eqKeys.all, "holder-options"],
    queryFn: async () => (await listEqHolders()).map((h) => ({ value: h.holder_user_id ? `u${h.holder_user_id}` : h.holder_staff_id ? `s${h.holder_staff_id}` : h.name, label: h.name })),
    enabled: visible,
  });
  const holderOptions = holders.data ?? [];
  const set = (patch: Partial<EqFilter>) => onChange({ ...filter, ...patch });
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Süzgeçler"
      snap="full"
      footer={
        <View style={styles.footer}>
          <Button label="Temizle" variant="ghost" onPress={() => onChange({ ...EMPTY_EQ_FILTER, q: filter.q })} />
          <Button label="Uygula" onPress={onClose} />
        </View>
      }
    >
      <View style={styles.sheetBody}>
        <SelectField<string>
          label="Kategori" clearable value={filter.category_id || null} onChange={(v) => set({ category_id: v ?? "" })}
          options={[{ value: "none", label: "Kategorisiz" }, ...eq.meta.categories.map((c) => ({ value: String(c.id), label: `${c.path}${c.item_count ? ` (${c.item_count})` : ""}` }))]}
        />
        <SelectField<string>
          label="Konum" clearable value={filter.location_id || null} onChange={(v) => set({ location_id: v ?? "" })}
          options={[{ value: "none", label: "Konumsuz" }, ...eq.meta.locations.map((l) => ({ value: String(l.id), label: l.path }))]}
        />
        <SelectField<string>
          label="Zimmet" clearable value={filter.holder || null} onChange={(v) => set({ holder: v ?? "" })}
          options={[{ value: "any", label: "Zimmette / çıkışta" }, { value: "none", label: "Kimsede değil" }, ...holderOptions]}
        />
        <SelectField<string> label="Uyarı" clearable value={filter.alert || null} onChange={(v) => set({ alert: v ?? "" })} options={Object.entries(ALERTS).map(([value, label]) => ({ value, label }))} />
        <SelectField<string> label="Kondisyon" clearable value={filter.condition || null} onChange={(v) => set({ condition: v ?? "" })} options={Object.entries(CONDITIONS).map(([value, label]) => ({ value, label }))} />
        <SelectField<string> label="Takip türü" clearable value={filter.tracking || null} onChange={(v) => set({ tracking: v ?? "" })} options={[{ value: "unit", label: "Tek tek" }, { value: "bulk", label: "Adetli stok" }]} />
        {tags.length ? <SelectField<string> label="Etiket" clearable value={filter.tag || null} onChange={(v) => set({ tag: v ?? "" })} options={tags.map((t) => ({ value: t, label: `#${t}` }))} /> : null}
        <SelectField<string> label="Sıralama" value={filter.sort} onChange={(v) => set({ sort: v ?? "tag" })} options={Object.entries(SORTS).map(([value, label]) => ({ value, label }))} />
        <Text style={styles.label} {...textScale.dense}>Durum</Text>
        <ChipGroup scrollable={false} contentPadding={0} style={styles.wrap}>
          {(Object.keys(STATUS_META) as (keyof typeof STATUS_META)[]).map((s) => (
            <Chip key={s} label={STATUS_META[s].label} size="sm" selected={filter.status.includes(s)} onPress={() => set({ status: filter.status.includes(s) ? filter.status.filter((x) => x !== s) : [...filter.status, s] })} />
          ))}
        </ChipGroup>
        <ChipGroup scrollable={false} contentPadding={0} style={styles.wrap}>
          <Chip label="Emekli / kayıp da gelsin" size="sm" selected={filter.include_retired} onPress={() => set({ include_retired: !filter.include_retired })} />
        </ChipGroup>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  head: { gap: space.sm },
  listPad: { paddingBottom: space.giant * 2 },
  bulkBar: { flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.sm, borderRadius: radius.lg, backgroundColor: colors.brandDim },
  bulkText: { ...type.h4, color: colors.textPrimary, flex: 1 },
  footer: { flexDirection: "row", justifyContent: "space-between", gap: space.md, paddingHorizontal: layout.screenPadding, paddingVertical: space.md },
  sheetBody: { gap: space.md, paddingBottom: space.xl },
  label: { ...type.label, color: colors.textSecondary },
  wrap: { flexWrap: "wrap" },
});
