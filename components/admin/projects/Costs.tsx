/**
 * MALİYET HESABI (web Costs.js): kalem bazlı gider / gelir tablosu (miktar ×
 * birim fiyat, KDV, sabit / katılımcı / takım başı, tedarikçi, tahmini ↔
 * gerçekleşen, durum), hesap ayarları, satış fiyatı, başabaş noktası, senaryolar
 * ve kategori dağılımı. Kalemler "Muhasebeye işle" ile projenin bütçesine
 * yazılır; ödenince gerçekleşen kendiliğinden gelir.
 *
 * SATIR: sağa kaydır = Ödendi / Tahsil edildi, sola kaydır = Sil (onaylı),
 * durum rozetine dokun = durum seç, basılı tut = çoklu seçim (toplu durum,
 * muhasebeye işle, sil). Alt çubuktaki (+) gider kalemi ekler.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { ActionSheet, FormSheet, OptionSheet, confirmAction, type FieldDef, type FormValues, type SheetAction } from "@/components/admin";
import { CountFormatted } from "@/components/admin/tools/charts/CountText";
import { Donut, sliceColor } from "@/components/admin/tools/charts/Donut";
import { GrowBar } from "@/components/admin/tools/charts/MiniTrend";
import { SwipeRow } from "@/components/admin/tools/SwipeRow";
import { EmptyState, ErrorState, SegmentedControl, SkeletonCard, Touchable, withAlpha } from "@/components/ui";
import { COST_STATUS_COLORS, costLine, money, num, parseNum, pct } from "@/lib/admin/lifecycleUtils";
import { toCsv } from "@/lib/admin/projectUtils";
import {
  createCost,
  importCostSuppliers,
  postAllCosts,
  postCost,
  removeCost,
  saveCosting,
  updateCost,
  type CostItem,
  type CostKind,
  type CostStatus,
  type CostsView,
} from "@/lib/api/admin/projectLifecycle";
import { getProjectFinance, projectKeys } from "@/lib/api/admin/projects";
import { errorText } from "@/lib/admin/errors";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { useProject } from "./ProjectContext";
import { SelectMark, useBulkBar, useSelection } from "./shell/useBulkBar";
import { useCosts } from "./useLifecycle";
import { Help, Muted, shareCsv } from "./ui";

export function Costs() {
  const { data: project, canEdit, notify, nav, compose } = useProject();
  const pid = project.item.id;
  const { data, loading, error, reload, run } = useCosts(pid);
  const [filter, setFilter] = useState<"all" | CostKind>("all");
  const [form, setForm] = useState<{ item?: CostItem; kind: CostKind } | null>(null);
  const [posting, setPosting] = useState<CostItem | null>(null);
  const [statusFor, setStatusFor] = useState<CostItem | null>(null);
  const [menuFor, setMenuFor] = useState<CostItem | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [bulkStatus, setBulkStatus] = useState(false);
  const [busy, setBusy] = useState(false);
  const selection = useSelection<number>();

  // Alt çubuktaki (+): gider kalemi formu.
  useEffect(() => {
    if (compose?.kind === "cost" || compose?.kind === "revenue") setForm({ kind: compose.kind });
  }, [compose?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const editable = canEdit && data?.can_edit !== false;
  const shownItems = useMemo(() => (data ? data.items.filter((i) => filter === "all" || i.kind === filter) : []), [data, filter]);
  const shownIds = useMemo(() => shownItems.map((i) => i.id), [shownItems]);

  const call = async (fn: () => Promise<CostsView>, ok?: string | ((r: CostsView) => string)) => {
    try {
      const res = await run(fn);
      if (ok) notify(typeof ok === "function" ? ok(res) : ok);
      return res;
    } catch (err) {
      notify(errorText(err, "İşlem yapılamadı."), "danger");
      return null;
    }
  };

  const runBulk = async (label: string, fn: (item: CostItem) => Promise<unknown>) => {
    if (!data || !selection.sel) return;
    const ids = [...selection.sel];
    setBusy(true);
    let okCount = 0;
    for (const id of ids) {
      const item = data.items.find((x) => x.id === id);
      if (!item) continue;
      try {
        await fn(item);
        okCount += 1;
      } catch (err) {
        notify(errorText(err, `${item.name}: işlem yapılamadı.`), "danger");
      }
    }
    await reload();
    setBusy(false);
    selection.clear();
    if (okCount) notify(`${okCount} kalem ${label}.`);
  };

  useBulkBar(
    selection.active && data
      ? {
          count: selection.sel?.size || 0,
          busy,
          onClose: selection.clear,
          onAll: () => selection.setAll(shownIds),
          actions: [
            { key: "paid", icon: "checkmark-circle", label: "Ödendi", primary: true, onPress: () => void runBulk("ödendi yapıldı", (i) => updateCost(pid, i.id, { status: "paid" })) },
            { key: "status", icon: "swap-horizontal-outline", label: "Durum", onPress: () => setBulkStatus(true) },
            { key: "post", icon: "receipt-outline", label: "Muhasebeye işle", onPress: () => void runBulk("muhasebeye işlendi", (i) => postCost(pid, i.id, { status: i.status === "paid" ? "paid" : "planned" })) },
            {
              key: "del",
              icon: "trash-outline",
              label: "Sil",
              danger: true,
              onPress: async () => {
                const ok = await confirmAction({ title: `${selection.sel?.size} kalem silinsin mi?`, message: "Muhasebeye işlenmiş kayıtlar bütçede kalır; yalnız maliyet kalemleri silinir.", confirmLabel: "Sil", destructive: true });
                if (ok) void runBulk("silindi", (i) => removeCost(pid, i.id));
              },
            },
          ],
        }
      : null
  );

  if (!data) {
    if (loading) return <><SkeletonCard /><SkeletonCard /></>;
    return <ErrorState error={error} onRetry={() => void reload()} variant="inline" />;
  }

  const { summary: s, meta, costing } = data;
  const statusLabel = (i: CostItem) => {
    const st = meta.statuses.find((x) => x.key === i.status);
    return (i.kind === "revenue" ? st?.revenue_label : st?.label) || i.status;
  };
  const basisLabel = (key: string) => meta.bases.find((b) => b.key === key)?.label || key;
  const pending = data.suppliers.filter((x) => !x.linked && x.value != null);
  const unposted = data.items.filter((i) => !i.entry_id && i.status !== "cancelled" && i.gross > 0).length;
  const be = s.break_even;
  const groups: [CostKind, string, number][] = [
    ["cost", "Giderler", s.cost.gross],
    ["revenue", "Gelirler", s.revenue.gross],
  ];
  const cats = s.by_category.filter((x) => x.kind !== "revenue");
  const slices = cats.map((x) => ({ name: x.category, value: x.planned })).filter((x) => x.value > 0);
  const maxCat = Math.max(1, ...s.by_category.map((x) => Math.max(x.planned, x.actual)));

  const exportCsv = () =>
    void shareCsv(
      `${project.item.name} - maliyet`,
      toCsv(
        [
          ["Tür", (i: CostItem) => (i.kind === "revenue" ? "Gelir" : "Gider")],
          ["Kategori", (i) => i.category],
          ["Kalem", (i) => i.name],
          ["Taban", (i) => basisLabel(i.basis)],
          ["Miktar", (i) => i.quantity],
          ["Birim", (i) => i.unit],
          ["Birim fiyat", (i) => i.unit_price ?? ""],
          ["KDV %", (i) => i.vat_rate],
          ["KDV hariç", (i) => i.net],
          ["KDV", (i) => i.vat],
          ["Tahmini (KDV dahil)", (i) => i.gross],
          ["Gerçekleşen", (i) => i.actual ?? ""],
          ["Fark", (i) => i.variance ?? ""],
          ["Durum", (i) => statusLabel(i)],
          ["Tedarikçi", (i) => i.supplier || ""],
          ["Muhasebe", (i) => (i.entry_id ? "İşlendi" : "")],
          ["Not", (i) => i.note],
        ],
        data.items
      )
    );

  const markPaid = async (i: CostItem) => {
    if (!editable || i.status === "paid") return;
    const res = await call(() => updateCost(pid, i.id, { status: "paid" }));
    if (res) notify(`${i.name}: ${i.kind === "revenue" ? "tahsil edildi" : "ödendi"}.`, "success", { label: "Geri al", onPress: () => void call(() => updateCost(pid, i.id, { status: i.status })) });
  };
  const removeOne = async (i: CostItem) => {
    const ok = await confirmAction({
      title: "Kalem silinsin mi?",
      message: i.entry_id ? "Muhasebeye işlenmiş kayıt proje bütçesinde ve hesapta kalır; yalnız maliyet kalemi silinir." : `"${i.name}" kalemi silinecek.`,
      confirmLabel: "Sil",
      destructive: true,
    });
    if (ok) void call(() => removeCost(pid, i.id), "Kalem silindi.");
  };

  const itemActions = (i: CostItem): SheetAction[] => [
    { label: "Düzenle", icon: "create-outline", hidden: !editable, onPress: () => setForm({ item: i, kind: i.kind }) },
    { label: "Durumu değiştir", icon: "swap-horizontal-outline", hidden: !editable, onPress: () => setStatusFor(i) },
    { label: i.entry_id ? "Muhasebe kaydını güncelle" : "Muhasebeye işle", icon: "receipt-outline", hidden: !editable, onPress: () => setPosting(i) },
    { label: "Çoklu seçim", icon: "checkbox-outline", hidden: !editable, onPress: () => selection.start(i.id) },
    { label: "Sil", icon: "trash-outline", danger: true, hidden: !editable, onPress: () => void removeOne(i) },
  ];

  return (
    <View style={styles.wrap}>
      <SegmentedControl
        items={[
          { key: "all", label: `Tümü ${data.items.length}` },
          { key: "cost", label: "Giderler" },
          { key: "revenue", label: "Gelirler" },
        ]}
        value={filter}
        onChange={(v) => setFilter(v as "all" | CostKind)}
        size="sm"
      />

      {/* göstergeler */}
      <View style={styles.kpis}>
        <Kpi hero label="Planlanan maliyet" value={s.cost.total} hint={`KDV dahil${s.cost.contingency ? ` · ${money(s.cost.contingency)} beklenmeyen pay` : ""}`} />
        <Kpi label="Gerçekleşen" value={s.actual.cost} hint={s.actual.variance ? `${s.actual.variance > 0 ? "+" : ""}${money(s.actual.variance)} fark` : `${money(s.remaining_to_pay)} kalan ödeme`} tone={s.actual.variance > 0 ? "danger" : undefined} />
        <Kpi label="Planlanan gelir" value={s.revenue.total} hint={`${money(s.actual.revenue)} tahsil edildi`} />
        <Kpi label="Kâr / zarar" value={s.profit} hint={`Marj ${pct(s.margin)}`} tone={s.profit < 0 ? "danger" : "win"} />
        <Kpi label="Katılımcı başı" value={s.per_participant} hint={`${num(s.participants)} katılımcı`} />
        <Kpi label="Takım başı" value={s.per_team} hint={`${num(s.teams)} takım`} />
      </View>

      {/* grafik: planlanan ↔ gerçekleşen */}
      {s.by_category.length ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle} {...textScale.dense}>
            Kategori dağılımı
          </Text>
          {slices.length > 1 ? (
            <DonutBlock slices={slices} total={s.cost.total} />
          ) : null}
          {s.by_category.map((x, i) => (
            <View key={`${x.kind}-${x.category}`} style={styles.catRow}>
              <View style={styles.catHead}>
                <Text style={styles.catName} numberOfLines={1} {...textScale.dense}>
                  {x.category}
                  {x.kind === "revenue" ? "  · gelir" : ""}
                </Text>
                <Text style={styles.catNum} {...textScale.badge}>
                  {money(x.planned)}
                </Text>
              </View>
              <GrowBar ratio={x.planned / maxCat} color={x.kind === "revenue" ? colors.win : colors.brandAccent} height={7} delay={100 + i * 50} replayKey={`cat-${x.category}-${x.planned}`} />
              {x.actual > 0 ? <GrowBar ratio={x.actual / maxCat} color={x.actual > x.planned ? colors.danger : colors.textTertiary} height={4} delay={200 + i * 50} replayKey={`catA-${x.category}-${x.actual}`} /> : null}
            </View>
          ))}
          <View style={styles.legendRow}>
            <View style={[styles.swatch, { backgroundColor: colors.brandAccent }]} />
            <Text style={styles.muted} {...textScale.badge}>Planlanan</Text>
            <View style={[styles.swatch, { backgroundColor: colors.textTertiary }]} />
            <Text style={styles.muted} {...textScale.badge}>Gerçekleşen</Text>
          </View>
        </View>
      ) : null}

      {/* kalemler */}
      {!data.items.length ? (
        <EmptyState
          variant="inline"
          icon="calculator-outline"
          title="Henüz kalem yok"
          body="Saha, ekipman, ödül, personel… her kalemi miktar × birim fiyat olarak girin; katılım ücreti ve sponsorluk gibi gelirleri de ekleyin."
          action={editable ? { label: "İlk kalemi ekle", onPress: () => setForm({ kind: "cost" }) } : undefined}
        />
      ) : (
        groups
          .filter(([k]) => filter === "all" || filter === k)
          .map(([kind, title, total]) => {
            const rows = shownItems.filter((i) => i.kind === kind);
            return (
              <View key={kind} style={styles.group}>
                <View style={styles.groupHead}>
                  <Ionicons name={kind === "cost" ? "trending-down" : "trending-up"} size={16} color={kind === "cost" ? colors.danger : colors.win} />
                  <Text style={styles.groupTitle} {...textScale.dense}>
                    {title} · {rows.length}
                  </Text>
                  {kind === "cost" ? <Help k="cost_items" /> : null}
                  <View style={styles.flex} />
                  <Text style={styles.groupTotal} {...textScale.badge}>
                    {money(total)}
                  </Text>
                </View>
                {!rows.length ? <Muted>Kalem yok.</Muted> : null}
                {rows.map((i) => {
                  const done = i.status === "paid";
                  const content = (
                    <Touchable
                      feedback="card"
                      onPress={() => (selection.active ? selection.toggle(i.id) : editable ? setForm({ item: i, kind: i.kind }) : undefined)}
                      onLongPress={editable ? () => (selection.active ? selection.toggle(i.id) : selection.start(i.id)) : undefined}
                      style={[styles.item, i.status === "cancelled" ? styles.dim : null, selection.has(i.id) ? styles.itemOn : null]}
                      accessibilityRole="button"
                      accessibilityLabel={`${i.name}, ${money(i.gross)}, ${statusLabel(i)}`}
                      accessibilityHint="Basılı tutarak çoklu seçim"
                    >
                      {selection.active ? <SelectMark on={selection.has(i.id)} /> : null}
                      <View style={styles.flex}>
                        <Text style={[styles.itemName, i.status === "cancelled" ? styles.strike : null]} numberOfLines={2} {...textScale.dense}>
                          {i.name}
                        </Text>
                        <Text style={styles.muted} numberOfLines={1} {...textScale.dense}>
                          {[i.category, i.supplier].filter(Boolean).join(" · ") || "Kategorisiz"}
                        </Text>
                        <Text style={styles.calc} numberOfLines={2} {...textScale.badge}>
                          {costLine(i, s)}
                        </Text>
                        <View style={styles.itemFoot}>
                          <Touchable
                            onPress={() => editable && !selection.active && setStatusFor(i)}
                            disabled={!editable || selection.active}
                            style={[styles.status, { backgroundColor: withAlpha(COST_STATUS_COLORS[i.status] || colors.textTertiary, 0.14) }]}
                            accessibilityRole="button"
                            accessibilityLabel={`Durum: ${statusLabel(i)}`}
                          >
                            <Text style={[styles.statusText, { color: COST_STATUS_COLORS[i.status] || colors.textSecondary }]} {...textScale.badge}>
                              {statusLabel(i)}
                            </Text>
                          </Touchable>
                          {i.entry_id ? (
                            <View style={styles.posted}>
                              <Ionicons name="link-outline" size={12} color={colors.textTertiary} />
                              <Text style={styles.muted} {...textScale.badge}>Muhasebede</Text>
                            </View>
                          ) : null}
                        </View>
                      </View>
                      <View style={styles.amounts}>
                        <Text style={styles.gross} numberOfLines={1} adjustsFontSizeToFit {...textScale.badge}>
                          {money(i.gross)}
                        </Text>
                        {i.actual != null ? (
                          <Text style={[styles.actual, i.variance != null && i.variance > 0 ? { color: colors.danger } : { color: colors.textSecondary }]} {...textScale.badge}>
                            {money(i.actual)}
                          </Text>
                        ) : null}
                        {i.variance ? (
                          <Text style={[styles.variance, { color: i.variance > 0 ? colors.danger : colors.win }]} {...textScale.badge}>
                            {i.variance > 0 ? "+" : ""}
                            {money(i.variance)}
                          </Text>
                        ) : null}
                      </View>
                      {editable && !selection.active ? (
                        <Touchable feedback="icon" onPress={() => setMenuFor(i)} style={styles.more} accessibilityRole="button" accessibilityLabel={`${i.name} işlemleri`}>
                          <Ionicons name="ellipsis-horizontal" size={20} color={colors.textSecondary} />
                        </Touchable>
                      ) : null}
                    </Touchable>
                  );
                  if (!editable || selection.active) return <View key={i.id}>{content}</View>;
                  return (
                    <SwipeRow
                      key={i.id}
                      rounded
                      right={done ? undefined : { label: kind === "revenue" ? "Tahsil" : "Ödendi", icon: "checkmark-circle", onTrigger: () => void markPaid(i) }}
                      left={{ label: "Sil", icon: "trash-outline", onTrigger: () => void removeOne(i) }}
                    >
                      {content}
                    </SwipeRow>
                  );
                })}
              </View>
            );
          })
      )}

      {/* hesap ayarları, fiyat, başabaş, senaryo */}
      <View style={styles.card}>
        <View style={styles.cardHead}>
          <Text style={styles.cardTitle} {...textScale.dense}>
            Hesap ayarları
          </Text>
          {editable ? (
            <Touchable onPress={() => setSettingsOpen(true)} style={styles.linkBtn} accessibilityRole="button" accessibilityLabel="Hesap ayarlarını düzenle">
              <Text style={styles.link} {...textScale.dense}>Düzenle</Text>
            </Touchable>
          ) : null}
        </View>
        <View style={styles.setGrid}>
          <SetItem label="Katılımcı" value={costing.participants != null ? num(costing.participants) : data.defaults.participants != null ? `${num(data.defaults.participants)} (künye)` : "—"} />
          <SetItem label="Takım" value={costing.teams != null ? num(costing.teams) : data.defaults.teams != null ? `${num(data.defaults.teams)} (künye)` : "—"} />
          <SetItem label="Hedef marj" value={`%${num(costing.margin_pct)}`} />
          <SetItem label="Beklenmeyen pay" value={`%${num(costing.contingency_pct)}`} />
          <SetItem label="Sponsor paketi" value={costing.sponsor_price != null ? money(costing.sponsor_price) : be.sponsors?.price ? money(be.sponsors.price) : "—"} />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle} {...textScale.dense}>
          Satış fiyatı
        </Text>
        <Text style={styles.big} {...textScale.badge}>
          {s.pricing.price_per_team != null ? `${money(s.pricing.price_per_team)} / takım` : s.pricing.price_per_participant != null ? `${money(s.pricing.price_per_participant)} / katılımcı` : "—"}
        </Text>
        <Text style={styles.muted} {...textScale.long}>
          %{num(s.pricing.margin_pct)} kâr marjı için gereken gelir {money(s.pricing.required_revenue)}
          {s.pricing.other_revenue ? ` (sabit gelirler ${money(s.pricing.other_revenue)} düşüldü)` : ""}.
          {s.pricing.price_per_team != null && s.pricing.price_per_participant != null ? ` Katılımcı başı: ${money(s.pricing.price_per_participant)}.` : ""}
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle} {...textScale.dense}>
          Başabaş noktası
        </Text>
        {be.participants ? <BeRow label="Katılımcı" units={be.participants.units} note={be.participants.units != null ? `birim katkı ${money(be.participants.unit_revenue - be.participants.unit_cost)}` : be.participants.reason} /> : null}
        {be.teams ? <BeRow label="Takım" units={be.teams.units} note={be.teams.units != null ? `birim katkı ${money(be.teams.unit_revenue - be.teams.unit_cost)}` : be.teams.reason} /> : null}
        {be.sponsors ? <BeRow label="Sponsor" units={be.sponsors.units} note={`${money(be.sponsors.price)} paketle ${money(be.sponsors.gap)} açık`} /> : null}
        {!be.participants && !be.teams && !be.sponsors ? <Muted>Katılımcı / takım başı gelir ya da sponsorluk kalemi ekleyince hesaplanır.</Muted> : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle} {...textScale.dense}>
          Senaryolar
        </Text>
        {s.scenarios.map((sc) => (
          <View key={sc.key} style={styles.scen}>
            <View style={styles.flex}>
              <Text style={styles.itemName} {...textScale.dense}>{sc.label}</Text>
              {sc.key !== "realistic" ? (
                <Text style={styles.muted} {...textScale.badge}>
                  maliyet %{num(sc.cost_pct)} · katılım %{num(sc.participants_pct)}
                </Text>
              ) : null}
            </View>
            <View style={styles.amounts}>
              <Text style={[styles.gross, { color: sc.profit < 0 ? colors.danger : colors.win }]} {...textScale.badge}>
                {money(sc.profit)}
              </Text>
              {sc.margin != null ? <Text style={styles.muted} {...textScale.badge}>marj %{num(sc.margin)}</Text> : null}
            </View>
          </View>
        ))}
      </View>

      <Text style={styles.foot} {...textScale.dense}>
        Muhasebeye işlenen kalemler Bütçe sekmesinde görünür. Bütçedeki tüm kayıtlar: gider {money(data.finance.estimate_expense)} · gelir {money(data.finance.estimate_income)} · ödenen {money(data.finance.paid_expense)}.
      </Text>
      <View style={styles.footBtns}>
        <Touchable onPress={() => nav.go("butce")} style={styles.linkBtn} accessibilityRole="button">
          <Text style={styles.link} {...textScale.dense}>Bütçe sekmesine git</Text>
        </Touchable>
        <Touchable onPress={() => setMoreOpen(true)} style={styles.linkBtn} accessibilityRole="button">
          <Text style={styles.link} {...textScale.dense}>Maliyet işlemleri</Text>
        </Touchable>
      </View>

      <ActionSheet
        visible={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="Maliyet işlemleri"
        actions={[
          { label: `Tedarik tekliflerinden ekle${pending.length ? ` (${pending.length})` : ""}`, hint: "Kişiler → tedarik görüşmelerindeki fiyatlar", icon: "hand-left-outline", hidden: !editable, disabled: !pending.length, onPress: () => void call(() => importCostSuppliers(pid), (r) => `${(r as CostsView & { created?: number }).created ?? 0} kalem eklendi.`) },
          { label: `Tümünü muhasebeye işle${unposted ? ` (${unposted})` : ""}`, hint: "Tahmin olarak proje bütçesine", icon: "receipt-outline", hidden: !editable, disabled: !unposted, onPress: () => void call(() => postAllCosts(pid), (r) => `${(r as CostsView & { posted?: number }).posted ?? 0} kalem muhasebeye işlendi.`) },
          { label: "Gider kalemi ekle", icon: "remove-circle-outline", hidden: !editable, onPress: () => setForm({ kind: "cost" }) },
          { label: "Gelir kalemi ekle", icon: "add-circle-outline", hidden: !editable, onPress: () => setForm({ kind: "revenue" }) },
          { label: "CSV olarak paylaş", icon: "share-outline", disabled: !data.items.length, onPress: exportCsv },
        ]}
      />
      <ActionSheet visible={menuFor != null} onClose={() => setMenuFor(null)} title={menuFor?.name} actions={menuFor ? itemActions(menuFor) : []} />
      <OptionSheet<string>
        visible={statusFor != null || bulkStatus}
        onClose={() => {
          setStatusFor(null);
          setBulkStatus(false);
        }}
        title="Kalem durumu"
        value={statusFor?.status}
        options={meta.statuses.map((st) => ({ value: st.key, label: (statusFor?.kind || "cost") === "revenue" ? st.revenue_label : st.label }))}
        onSelect={(v) => {
          const target = statusFor;
          const bulk = bulkStatus;
          setStatusFor(null);
          setBulkStatus(false);
          if (typeof v !== "string") return;
          if (bulk) void runBulk("güncellendi", (i) => updateCost(pid, i.id, { status: v as CostStatus }));
          else if (target && v !== target.status) void call(() => updateCost(pid, target.id, { status: v as CostStatus }));
        }}
      />
      <CostForm
        form={form}
        data={data}
        onClose={() => setForm(null)}
        onSubmit={async (body) => {
          const editing = form?.item;
          await run(() => (editing ? updateCost(pid, editing.id, body) : createCost(pid, body)));
          notify(editing ? "Kalem güncellendi." : "Kalem eklendi.");
        }}
      />
      <PostSheet item={posting} pid={pid} onClose={() => setPosting(null)} onPost={async (item, body) => {
        const res = await run(() => postCost(pid, item.id, body));
        notify(res?.entry?.account_name ? `Muhasebeye işlendi: ${res.entry.account_name}` : "Proje bütçesine işlendi.");
      }} />
      <SettingsSheet open={settingsOpen} data={data} onClose={() => setSettingsOpen(false)} onSave={async (body) => { await run(() => saveCosting(pid, body)); notify("Hesap ayarları kaydedildi."); }} />
    </View>
  );
}

/* ------------------------------ parçalar ------------------------------ */

function Kpi({ label, value, hint, tone, hero }: { label: string; value: number | null; hint?: string; tone?: "danger" | "win"; hero?: boolean }) {
  return (
    <View style={[styles.kpi, hero ? styles.kpiHero : null]} accessible accessibilityLabel={`${label}: ${value == null ? "yok" : money(value)}. ${hint || ""}`}>
      <Text style={[styles.kpiLabel, hero ? { color: colors.onDarkMuted } : null]} numberOfLines={1} {...textScale.badge}>
        {label.toLocaleUpperCase("tr-TR")}
      </Text>
      {value == null ? (
        <Text style={styles.kpiValue} {...textScale.badge}>—</Text>
      ) : (
        <CountFormatted value={value} format={money} style={[styles.kpiValue, hero ? { color: colors.onDark } : null, tone === "danger" ? { color: colors.danger } : tone === "win" ? { color: colors.win } : null]} />
      )}
      {hint ? (
        <Text style={[styles.kpiHint, hero ? { color: colors.onDarkMuted } : null]} numberOfLines={2} {...textScale.dense}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

function DonutBlock({ slices, total }: { slices: { name: string; value: number }[]; total: number }) {
  const [sel, setSel] = useState<number | null>(null);
  const cur = sel != null ? slices[sel] : null;
  return (
    <View style={styles.donutRow}>
      <Donut slices={slices} selected={sel} onSelect={(i) => setSel(sel === i ? null : i)} centerTop={cur ? cur.name : "Gider"} centerBottom={money(cur ? cur.value : total)} replayKey={`costdonut-${slices.length}-${total}`} size={160} stroke={22} />
      <View style={styles.flex}>
        {slices.slice(0, 6).map((sl, i) => (
          <Touchable key={sl.name} feedback="chip" haptic="selection" onPress={() => setSel(sel === i ? null : i)} style={styles.dLegend} accessibilityRole="button" accessibilityLabel={`${sl.name}: ${money(sl.value)}`}>
            <View style={[styles.swatch, { backgroundColor: sliceColor(i) }]} />
            <Text style={styles.dLegendText} numberOfLines={1} {...textScale.dense}>{sl.name}</Text>
          </Touchable>
        ))}
      </View>
    </View>
  );
}

function SetItem({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.setItem}>
      <Text style={styles.kpiLabel} {...textScale.badge}>{label.toLocaleUpperCase("tr-TR")}</Text>
      <Text style={styles.itemName} numberOfLines={1} {...textScale.dense}>{value}</Text>
    </View>
  );
}

function BeRow({ label, units, note }: { label: string; units: number | null; note?: string }) {
  return (
    <View style={styles.scen}>
      <View style={styles.flex}>
        <Text style={styles.itemName} {...textScale.dense}>{label}</Text>
        {note ? <Text style={styles.muted} {...textScale.badge}>{note}</Text> : null}
      </View>
      <Text style={styles.gross} {...textScale.badge}>{units != null ? num(units) : "—"}</Text>
    </View>
  );
}

/* ------------------------------ formlar ------------------------------ */

function CostForm({ form, data, onClose, onSubmit }: { form: { item?: CostItem; kind: CostKind } | null; data: CostsView; onClose: () => void; onSubmit: (body: Record<string, unknown>) => Promise<void> }) {
  const { meta } = data;
  const item = form?.item;
  const revenue = (item?.kind || form?.kind) === "revenue";
  const cats = revenue ? meta.revenue_categories : meta.cost_categories;
  const fields: FieldDef[] = [
    { key: "kind", label: "Tür", kind: "segment", options: meta.kinds.map((k) => ({ value: k.key, label: k.label })) },
    { key: "name", label: "Kalem", kind: "text", required: true, placeholder: revenue ? "ör. Takım katılım ücreti" : "ör. Saha kirası", maxLength: 160 },
    { key: "category", label: "Kategori", kind: "select", clearable: true, placeholder: "Seçin", options: [...new Set([...cats, ...(item?.category ? [item.category] : [])])].map((c) => ({ value: c, label: c })) },
    { key: "basis", label: "Hesap tabanı", kind: "select", options: meta.bases.map((b) => ({ value: b.key, label: b.label })) },
    { key: "quantity", label: "Miktar", kind: "number" },
    { key: "unit", label: "Birim", kind: "text", placeholder: "adet, gün, saat…", maxLength: 30 },
    { key: "unit_price", label: "Birim fiyat (₺)", kind: "money" },
    { key: "vat_rate", label: "KDV oranı", kind: "select", options: [...new Set([...meta.vat_rates, Number(item?.vat_rate ?? 20)])].map((r) => ({ value: r, label: `%${r}` })) },
    { key: "vat_included", label: "Fiyata KDV dahil", kind: "toggle" },
    { key: "status", label: "Durum", kind: "select", options: meta.statuses.map((st) => ({ value: st.key, label: revenue ? st.revenue_label : st.label })) },
    { key: "actual", label: revenue ? "Tahsil edilen (₺)" : "Gerçekleşen (₺)", kind: "money", hint: "KDV dahil" },
    {
      key: "lead_id",
      label: "Tedarikçi (görüşmelerden)",
      kind: "select",
      clearable: true,
      placeholder: "Bağlı değil",
      hidden: (v) => v.kind === "revenue",
      options: data.suppliers.map((sp) => ({ value: sp.id, label: `${sp.company || sp.name}${sp.item ? ` · ${sp.item}` : ""}${sp.value != null ? ` · ${money(sp.value)}` : ""}` })),
    },
    { key: "note", label: "Not", kind: "multiline" },
  ];
  const initial: FormValues = item
    ? { ...item, unit_price: item.unit_price == null ? "" : String(item.unit_price).replace(".", ","), actual: item.actual == null ? "" : String(item.actual).replace(".", ","), lead_id: item.lead_id || null }
    : { kind: form?.kind || "cost", basis: "fixed", quantity: 1, vat_rate: 20, vat_included: false, status: "draft" };
  return (
    <FormSheet
      visible={form != null}
      onClose={onClose}
      title={item ? "Kalemi düzenle" : revenue ? "Gelir kalemi ekle" : "Gider kalemi ekle"}
      fields={fields}
      initial={initial}
      onSubmit={async (v) => {
        const name = String(v.name || "").trim();
        if (!name) throw new Error("Kalem adı zorunludur.");
        await onSubmit({
          kind: v.kind || "cost",
          name,
          category: v.category || null,
          basis: v.basis || "fixed",
          quantity: parseNum(v.quantity) ?? 1,
          unit: String(v.unit || ""),
          unit_price: parseNum(v.unit_price),
          vat_rate: Number(v.vat_rate) || 0,
          vat_included: Boolean(v.vat_included),
          status: v.status || "draft",
          actual: parseNum(v.actual),
          lead_id: v.kind === "revenue" ? null : v.lead_id ? Number(v.lead_id) : null,
          note: String(v.note || ""),
        });
      }}
    />
  );
}

function PostSheet({ item, pid, onClose, onPost }: { item: CostItem | null; pid: number; onClose: () => void; onPost: (item: CostItem, body: { status: string; account_id: number | null }) => Promise<void> }) {
  const finance = useQuery({ queryKey: projectKeys.finance(pid), queryFn: () => getProjectFinance(pid), enabled: item != null });
  const accounts = finance.data?.accounts || [];
  const revenue = item?.kind === "revenue";
  return (
    <FormSheet
      visible={item != null}
      onClose={onClose}
      title="Muhasebeye işle"
      intro={item ? `${item.name} · ${money(item.actual ?? item.gross)} projenin bütçesine ${revenue ? "gelir" : "gider"} kaydı olarak ${item.entry_id ? "güncellenir" : "yazılır"}.` : undefined}
      submitLabel={item?.entry_id ? "Kaydı güncelle" : "İşle"}
      snap="content"
      fields={[
        {
          key: "status",
          label: "Durum",
          kind: "select",
          options: [
            { value: "planned", label: "Tahmin / planlandı" },
            { value: "pending", label: "Bekliyor" },
            { value: "paid", label: revenue ? "Tahsil edildi" : "Ödendi" },
          ],
        },
        { key: "account_id", label: "Hesap", kind: "select", clearable: true, placeholder: "Hesapsız (yalnız proje bütçesi)", hint: "ödenince bakiyeye yansır", options: accounts.map((a) => ({ value: a.id, label: a.name })) },
      ]}
      initial={{ status: item?.status === "paid" ? "paid" : item?.status === "approved" ? "pending" : "planned", account_id: finance.data?.default_account_id || null }}
      onSubmit={async (v) => {
        if (item) await onPost(item, { status: String(v.status || "planned"), account_id: v.account_id ? Number(v.account_id) : null });
      }}
    />
  );
}

function SettingsSheet({ open, data, onClose, onSave }: { open: boolean; data: CostsView; onClose: () => void; onSave: (body: Record<string, unknown>) => Promise<void> }) {
  const { costing, summary } = data;
  const scen = summary.scenarios.filter((x) => x.key !== "realistic");
  const fields: FieldDef[] = [
    { key: "participants", label: "Katılımcı sayısı", kind: "number", hint: data.defaults.participants != null ? `Boşsa künyeden: ${num(data.defaults.participants)}` : "Boşsa künyedeki beklenen değer", group: "Hesap" },
    { key: "teams", label: "Takım sayısı", kind: "number", hint: data.defaults.teams != null ? `Boşsa künyeden: ${num(data.defaults.teams)}` : "Boşsa künyedeki beklenen değer" },
    { key: "margin_pct", label: "Hedef kâr marjı (%)", kind: "number" },
    { key: "contingency_pct", label: "Beklenmeyen gider payı (%)", kind: "number" },
    { key: "sponsor_price", label: "Sponsor paketi fiyatı (₺)", kind: "money" },
    ...scen.flatMap<FieldDef>((sc, i) => [
      { key: `${sc.key}_cost`, label: `${sc.label}: maliyet değişimi (%)`, kind: "number", group: i === 0 ? "Senaryolar" : undefined },
      { key: `${sc.key}_part`, label: `${sc.label}: katılım değişimi (%)`, kind: "number" },
    ]),
  ];
  const initial: FormValues = {
    participants: costing.participants ?? "",
    teams: costing.teams ?? "",
    margin_pct: costing.margin_pct,
    contingency_pct: costing.contingency_pct,
    sponsor_price: costing.sponsor_price == null ? "" : String(costing.sponsor_price).replace(".", ","),
    ...Object.fromEntries(scen.flatMap((sc) => [[`${sc.key}_cost`, sc.cost_pct], [`${sc.key}_part`, sc.participants_pct]])),
  };
  return (
    <FormSheet
      visible={open}
      onClose={onClose}
      title="Hesap ayarları"
      fields={fields}
      initial={initial}
      onSubmit={async (v) => {
        const n = (x: unknown) => (x === "" || x == null ? null : Number(String(x).replace(",", ".")));
        await onSave({
          participants: n(v.participants),
          teams: n(v.teams),
          margin_pct: n(v.margin_pct) ?? 0,
          contingency_pct: n(v.contingency_pct) ?? 0,
          sponsor_price: parseNum(v.sponsor_price),
          scenarios: Object.fromEntries(scen.map((sc) => [sc.key, { cost_pct: n(v[`${sc.key}_cost`]) ?? 0, participants_pct: n(v[`${sc.key}_part`]) ?? 0 }])),
        });
      }}
    />
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  flex: { flex: 1, minWidth: 0 },
  muted: { ...type.caption, color: colors.textSecondary },
  foot: { ...type.caption, color: colors.textTertiary, textAlign: "center" },
  footBtns: { flexDirection: "row", justifyContent: "center", gap: space.lg },
  link: { ...type.label, color: colors.brandAccent },
  linkBtn: { minHeight: 44, justifyContent: "center", paddingHorizontal: space.sm },
  kpis: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  kpi: { flexBasis: "47%", flexGrow: 1, gap: space.xxs, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  kpiHero: { backgroundColor: colors.adminBar, borderColor: colors.inkTileBorder },
  kpiLabel: { ...type.nano, color: colors.textTertiary },
  kpiValue: { ...type.metric, color: colors.textPrimary },
  kpiHint: { ...type.caption, color: colors.textSecondary },
  card: { gap: space.sm, padding: space.lg, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  cardTitle: { ...type.h3, color: colors.textPrimary },
  donutRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  dLegend: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 32 },
  dLegendText: { ...type.bodySm, color: colors.textSecondary, flex: 1 },
  swatch: { width: 10, height: 10, borderRadius: radius.pill },
  legendRow: { flexDirection: "row", alignItems: "center", gap: space.xs },
  catRow: { gap: space.xxs },
  catHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
  catName: { ...type.label, color: colors.textPrimary, flex: 1 },
  catNum: { ...type.tableNumStrong, color: colors.textSecondary },
  group: { gap: space.sm },
  groupHead: { flexDirection: "row", alignItems: "center", gap: space.sm, marginTop: space.xs },
  groupTitle: { ...type.h3, color: colors.textPrimary },
  groupTotal: { ...type.tableNumStrong, color: colors.textPrimary },
  item: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border, minHeight: 72 },
  itemOn: { borderColor: colors.brandAccent, backgroundColor: colors.brandDim },
  dim: { opacity: 0.55 },
  itemName: { ...type.h4, color: colors.textPrimary },
  strike: { textDecorationLine: "line-through" },
  calc: { ...type.meta, color: colors.textTertiary },
  itemFoot: { flexDirection: "row", alignItems: "center", gap: space.sm, marginTop: space.xs },
  status: { paddingHorizontal: space.sm, minHeight: 28, justifyContent: "center", borderRadius: radius.pill },
  statusText: { ...type.labelXs },
  posted: { flexDirection: "row", alignItems: "center", gap: space.xxs },
  amounts: { alignItems: "flex-end", gap: space.xxs, maxWidth: 110 },
  gross: { ...type.tableNumStrong, color: colors.textPrimary },
  actual: { ...type.numSm },
  variance: { ...type.labelXs },
  more: { width: 44, height: 44, alignItems: "center", justifyContent: "center", marginRight: -space.sm },
  setGrid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  setItem: { flexBasis: "30%", flexGrow: 1, gap: space.xxs, padding: space.sm, borderRadius: radius.md, backgroundColor: colors.surface2 },
  big: { ...type.metric, color: colors.textPrimary },
  scen: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 44 },
});
