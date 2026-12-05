/**
 * EKİPMAN → ENVANTER (web Inventory.js): arama, alttan açılan süzgeç sayfası,
 * durum çipleri, toplam satırı (kalem · birim · alış · güncel değer), kalem
 * kartında tek dokunuş zimmet ver / iade al, kaydırarak iade / bakım, basılı
 * tutarak çoklu seçim ve alt çubuğun yerini alan toplu işlem çubuğu.
 *
 * Süzgeç durumu ekranda (index) tutulur: Pano'daki sayılar, halka dilimleri ve
 * menü aynı süzgeci doğrudan kurar. Excel'den içe aktarma telefonda sunulmaz:
 * dosya seçici ve tablo ayrıştırıcı yerel paket gerektirir; toplu giriş web'de.
 */

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import React, { useEffect, useMemo, useState } from "react";
import { Share, StyleSheet, Text, View } from "react-native";

import { ActionSheet, AdminList, SelectField, confirmAction, useAdminMutation, type SheetAction } from "@/components/admin";
import { BottomSheet, Button, Chip, ChipGroup, Reveal, useToast } from "@/components/ui";
import {
  ALERTS, CONDITIONS, EMPTY_EQ_FILTER, SORTS, STATUS_META, bulkEqItems, eqActiveFilterCount, eqFilterParams, eqKeys, eqMoney, eqNum, listEqHolders, listEqItems,
  type EqFilter, type EqItem,
} from "@/lib/api/admin/equipment";
import { colors, layout, space, textScale, type } from "@/theme";

import { useEq } from "./EqKit";
import { BulkValueSheet, useEqRefresh } from "./EqSheets";
import { EqItemRow, isAvailable, useQuickReturn } from "./shell/EqItemRow";
import { useEqBulk, type EqBulkSpec } from "./shell/EqSelectionBar";
import { labelsText } from "./shell/barcode";
import { eqStyles } from "./shell/parts";

const PAGE = 60;
const DEFAULT_STATUS_CHIPS = ["in_stock", "assigned", "in_use", "maintenance", "broken"] as const;

export function EqInventorySection({
  filter,
  setFilter,
  filterSignal,
  publishBulk,
}: {
  filter: EqFilter;
  setFilter: (next: EqFilter | ((cur: EqFilter) => EqFilter)) => void;
  /** Her artışta süzgeç sayfası açılır (menü → "Süzgeçler"). */
  filterSignal: number;
  publishBulk: (spec: EqBulkSpec | null) => void;
}) {
  const eq = useEq();
  const toast = useToast();
  const refresh = useEqRefresh();
  const quickReturn = useQuickReturn();
  const [sheet, setSheet] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [bulkAction, setBulkAction] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<EqItem | null>(null);

  useEffect(() => {
    if (filterSignal > 0) setSheet(true);
  }, [filterSignal]);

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
  const totals = query.data?.pages[0]?.totals ?? null;
  const picked = items.filter((i) => selected.includes(i.id));
  const selecting = selected.length > 0;
  const toggle = (id: number) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const clear = () => setSelected([]);

  // Yenilenen listede olmayan kalemler seçimden düşer.
  useEffect(() => {
    if (query.data) setSelected((s) => (s.length ? s.filter((id) => items.some((i) => i.id === id)) : s));
  }, [items, query.data]);

  const runBulk = useAdminMutation((v: { action: string; value?: unknown }) => bulkEqItems({ ids: selected, action: v.action, value: v.value }), {
    onSuccess: (r) => {
      toast.show({ message: `${r.updated} ekipman güncellendi${r.skipped?.length ? `, ${r.skipped.length} atlandı (${r.skipped[0].message})` : ""}.`, tone: r.skipped?.length ? "warn" : "success" });
      clear();
      void refresh();
    },
  });

  const assignable = picked.filter((i) => i.can_edit !== false && isAvailable(i));
  const pickedValue = picked.reduce((s, i) => s + Number(i.book_value ?? 0), 0);

  const bulk: EqBulkSpec | null = selecting
    ? {
        count: selected.length,
        summary: pickedValue ? `güncel değer ${eqMoney(pickedValue)}` : undefined,
        busy: runBulk.isPending,
        onClose: clear,
        onAll: () => setSelected(items.map((i) => i.id)),
        actions: [
          ...(eq.perms.assign && assignable.length
            ? [{ key: "assign", icon: "person-add-outline" as const, label: `Zimmetle${assignable.length !== selected.length ? ` (${assignable.length})` : ""}`, primary: true, onPress: () => { eq.assign(assignable); clear(); } }]
            : []),
          ...(eq.perms.assign ? [{ key: "reserve", icon: "calendar-outline" as const, label: "Rezerve et", onPress: () => { eq.reserve(picked); clear(); } }] : []),
          ...(eq.perms.manage
            ? [
                { key: "location", icon: "location-outline" as const, label: "Konum", onPress: () => setBulkAction("location") },
                { key: "status", icon: "sync-outline" as const, label: "Durum", onPress: () => setBulkAction("status") },
                { key: "category", icon: "layers-outline" as const, label: "Kategori", onPress: () => setBulkAction("category") },
                { key: "condition", icon: "pulse-outline" as const, label: "Kondisyon", onPress: () => setBulkAction("condition") },
                { key: "tags", icon: "pricetag-outline" as const, label: "Etiket ekle", onPress: () => setBulkAction("tags_add") },
              ]
            : []),
          { key: "labels", icon: "barcode-outline" as const, label: "Etiketleri paylaş", onPress: () => void Share.share({ title: "Ekipman etiketleri", message: labelsText(picked) }) },
          ...(eq.perms.manage
            ? [
                {
                  key: "delete", icon: "trash-outline" as const, label: "Sil", danger: true,
                  onPress: async () => {
                    if (await confirmAction({ title: `${selected.length} ekipmanı sil`, message: "Seçilen kartlar kalıcı olarak silinir. Zimmetteki ekipman atlanır.", confirmLabel: "Sil", destructive: true })) runBulk.mutate({ action: "delete" });
                  },
                },
              ]
            : []),
        ],
      }
    : null;
  useEqBulk(bulk, publishBulk);

  const activeCount = eqActiveFilterCount(filter);
  const set = (patch: Partial<EqFilter>) => setFilter((f) => ({ ...f, ...patch }));

  const menuActions = (item: EqItem): SheetAction[] => {
    const canAssign = eq.perms.assign && item.can_edit !== false;
    const canManage = eq.perms.manage && item.can_edit !== false;
    return [
      { label: "Kartı aç", icon: "arrow-forward", onPress: () => eq.openItem(item.id) },
      { label: "Zimmet ver", icon: "person-add-outline", hidden: !canAssign || !isAvailable(item), onPress: () => eq.assign([item]) },
      { label: "İade al", icon: "arrow-undo-outline", hidden: !canAssign || item.tracking !== "unit" || !item.holder, onPress: () => void quickReturn(item) },
      { label: "Rezerve et", icon: "calendar-outline", hidden: !canAssign, onPress: () => eq.reserve([item]) },
      { label: "Bakım kaydı", icon: "construct-outline", hidden: !canAssign, onPress: () => eq.maintain(item) },
      { label: "Arıza bildir", icon: "warning-outline", onPress: () => eq.fault(item) },
      { label: "Etiketi paylaş", icon: "barcode-outline", onPress: () => void Share.share({ message: labelsText([item]) }) },
      { label: "Seç", icon: "checkmark-circle-outline", onPress: () => toggle(item.id) },
      { label: "Düzenle", icon: "create-outline", hidden: !canManage, onPress: () => eq.edit(item) },
    ];
  };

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
            </ChipGroup>
            {totals && query.data ? (
              <Text style={styles.totals} {...textScale.dense} accessibilityLiveRegion="polite">
                <Text style={styles.totalsStrong}>{eqNum(total)}</Text> kalem · <Text style={styles.totalsStrong}>{eqNum(totals.units)}</Text> birim · alış {eqMoney(totals.purchase_value)} · güncel <Text style={styles.totalsStrong}>{eqMoney(totals.book_value)}</Text>
              </Text>
            ) : null}
          </View>
        }
        summary={query.data ? (selecting ? `${selected.length} seçili` : "Basılı tut: seç · sağa kaydır: iade · sola: bakım") : null}
        keyExtractor={(i) => String(i.id)}
        emptyIcon="cube-outline"
        emptyTitle={activeCount || filter.q ? "Süzgeçlere uyan ekipman yok" : "Envanter boş"}
        emptyBody={activeCount || filter.q ? undefined : "Alt çubuktaki + ile ilk ekipmanı ekleyin."}
        emptyAction={eq.perms.manage && !activeCount && !filter.q ? { label: "Yeni ekipman", onPress: () => eq.edit(null) } : undefined}
        contentStyle={eqStyles.listPad}
        renderItem={({ item, index }) => (
          <Reveal index={Math.min(index, 6)}>
            <EqItemRow item={item} selecting={selecting} selected={selected.includes(item.id)} onOpen={() => eq.openItem(item.id)} onToggle={() => toggle(item.id)} onMore={() => setMenuFor(item)} />
          </Reveal>
        )}
        ListFooterComponent={
          !filter.include_retired && query.data && !query.hasNextPage ? (
            <View style={styles.foot}>
              <Button label="Kayıp ve emekli olanları da göster" variant="ghost" size="sm" onPress={() => set({ include_retired: true })} />
            </View>
          ) : null
        }
      />

      <FilterSheet visible={sheet} onClose={() => setSheet(false)} filter={filter} onChange={setFilter} tags={tags} count={total} />
      <ActionSheet visible={menuFor != null} onClose={() => setMenuFor(null)} title={menuFor ? `${menuFor.asset_tag} · ${menuFor.name}` : undefined} actions={menuFor ? menuActions(menuFor) : []} />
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

function FilterSheet({ visible, onClose, filter, onChange, tags, count }: { visible: boolean; onClose: () => void; filter: EqFilter; onChange: (f: EqFilter) => void; tags: string[]; count: number }) {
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
          <Button label={`${count} ekipmanı göster`} onPress={onClose} />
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
  totals: { ...type.caption, color: colors.textSecondary },
  totalsStrong: { ...type.label, color: colors.textPrimary },
  foot: { alignItems: "center", paddingTop: space.md },
  footer: { flexDirection: "row", justifyContent: "space-between", gap: space.md, paddingHorizontal: layout.screenPadding, paddingVertical: space.md },
  sheetBody: { gap: space.md, paddingBottom: space.xl },
  label: { ...type.label, color: colors.textSecondary },
  wrap: { flexWrap: "wrap" },
});
