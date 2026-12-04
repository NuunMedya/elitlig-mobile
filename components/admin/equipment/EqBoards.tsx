/**
 * EKİPMAN → PANO, KİMDE NE VAR, REZERVASYON, BAKIM, HAREKETLER
 * (web equipment/sections.js). Her bölüm kendi sorgusunu çeker; iskelet,
 * boş ve hata durumları vardır. Yazma düğmeleri equipment.assign
 * yetkisine bağlıdır (sunucu da denetler).
 */

import { useQuery } from "@tanstack/react-query";
import React, { useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";

import { AdminList, InfoLine, Panel, RecordCard, StatRow, confirmAction, useAdminMutation } from "@/components/admin";
import { Badge, Button, Chip, ChipGroup, EmptyState, ErrorState, Skeleton, Touchable, refreshControlProps } from "@/components/ui";
import { formatDate, formatDateTime } from "@/lib/admin/format";
import {
  EVENT_ICONS, EVENT_LABELS, checkoutEqReservation, daysFrom, daysLabel, eqKeys, eqMoney, eqNum, getEqDashboard, getEqMaintenance,
  listEqEvents, listEqHolders, listEqReservations, listMyEqAssignments, localDay, returnEqGroup, seedEqCategories, updateEqMaintenance, updateEqReservation,
  type EqHolderGroup,
} from "@/lib/api/admin/equipment";
import { colors, layout, space, textScale, type } from "@/theme";

import { useEq } from "./EqKit";
import { useEqRefresh } from "./EqSheets";

/** Kaydırılan bölüm kabı: aşağı çekince yeniler. */
export function EqScroll({ children, onRefresh, refreshing }: { children: React.ReactNode; onRefresh: () => void; refreshing: boolean }) {
  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl {...refreshControlProps(refreshing, onRefresh)} />}
    >
      {children}
    </ScrollView>
  );
}

function Loading() {
  return (
    <View style={styles.gap}>
      <Skeleton height={86} />
      <Skeleton height={86} />
      <Skeleton height={86} />
    </View>
  );
}

function MiniRow({ title, sub, when, late, onPress }: { title: string; sub?: string; when?: string; late?: boolean; onPress?: () => void }) {
  return (
    <Touchable onPress={onPress} disabled={!onPress} style={styles.mini} accessibilityRole="button" accessibilityLabel={[title, sub, when].filter(Boolean).join(", ")}>
      <View style={styles.miniText}>
        <Text style={styles.miniTitle} numberOfLines={1} {...textScale.dense}>{title}</Text>
        {sub ? <Text style={styles.miniSub} numberOfLines={1} {...textScale.dense}>{sub}</Text> : null}
      </View>
      {when ? <Badge label={when} tone={late ? "danger" : "neutral"} size="sm" /> : null}
    </Touchable>
  );
}

/* ═══════════════════════════════════ PANO ═══════════════════════════════════ */

export function EqDashboardSection() {
  const eq = useEq();
  const refresh = useEqRefresh();
  const dash = useQuery({ queryKey: [...eqKeys.all, "dashboard"], queryFn: getEqDashboard });
  const mine = useQuery({ queryKey: [...eqKeys.all, "mine"], queryFn: listMyEqAssignments });
  const seed = useAdminMutation((_: void) => seedEqCategories(), {
    success: (r) => (r.added ? `${r.added} kategori eklendi.` : "Önerilen kategoriler zaten var."),
    onSuccess: () => void refresh(),
  });
  const d = dash.data;
  const t = d?.totals ?? {};
  const reload = () => {
    void dash.refetch();
    void mine.refetch();
  };

  return (
    <EqScroll onRefresh={reload} refreshing={dash.isRefetching}>
      {dash.isLoading ? <Loading /> : dash.error && !d ? <ErrorState error={dash.error} onRetry={() => dash.refetch()} variant="inline" /> : d ? (
        !t.items && !t.retired && !t.lost ? (
          <EmptyState
            icon="cube-outline"
            title="Envanter henüz boş"
            body="Organizasyonun tüm ekipmanını tek yerde izleyin: nerede, kimde, ne kadar değerli, bakımı ne zaman. Önce kategorileri hazırlayıp ilk ekipmanı ekleyin."
            action={eq.perms.manage ? { label: "Yeni ekipman", onPress: () => eq.edit(null) } : undefined}
            secondaryAction={eq.perms.manage && !eq.meta.categories.length ? { label: "Önerilen kategorileri ekle", onPress: () => seed.mutate() } : undefined}
            variant="inline"
          />
        ) : (
          <>
            <StatRow items={[
              { label: "Toplam ekipman", value: eqNum(t.items), tone: "brand", onPress: () => eq.goInventory({}) },
              { label: "Depoda", value: eqNum(t.in_stock), tone: "win", onPress: () => eq.goInventory({ status: ["in_stock"] }) },
              { label: "Zimmetli / kullanımda", value: `${t.assigned ?? 0} / ${t.in_use ?? 0}`, onPress: () => eq.goInventory({ holder: "any" }) },
            ]} />
            <StatRow items={[
              { label: "Geciken iade", value: eqNum(t.overdue_returns), tone: t.overdue_returns ? "danger" : "neutral", onPress: () => eq.goInventory({ alert: "overdue" }) },
              { label: "Bakımda / arızalı", value: `${t.maintenance ?? 0} / ${t.broken ?? 0}`, tone: t.broken ? "danger" : "neutral", onPress: () => eq.goInventory({ status: ["maintenance", "broken"] }) },
              { label: "Düşük stok", value: eqNum(t.low_stock), tone: t.low_stock ? "warn" : "neutral", onPress: () => eq.goInventory({ alert: "low_stock" }) },
            ]} />
            <Panel title="Değer">
              <InfoLine label="Alış değeri" value={eqMoney(t.purchase_value)} />
              <InfoLine label="Güncel değer" value={eqMoney(t.book_value)} />
              <InfoLine label="Amortisman" value={eqMoney(t.depreciation)} />
              <InfoLine label="Bu yıl bakım gideri" value={eqMoney(t.maintenance_cost_year)} />
              <InfoLine label="Bakım zamanı" value={`${t.maintenance_due ?? 0}${t.maintenance_overdue ? ` (${t.maintenance_overdue} gecikti)` : ""}`} tone={t.maintenance_overdue ? "danger" : undefined} />
              <InfoLine label="Garanti / sigorta (30 gün)" value={`${t.warranty_soon ?? 0} / ${t.insurance_soon ?? 0}`} />
              {t.lost || t.retired ? <InfoLine label="Kayıp / emekli" value={`${t.lost ?? 0} / ${t.retired ?? 0}`} /> : null}
            </Panel>

            {mine.data?.length ? (
              <Panel title={`Benim üzerimdeki ekipman (${mine.data.length})`} action={{ label: "Tutanak", onPress: () => eq.receipt(mine.data ?? []) }}>
                {mine.data.map((a) => (
                  <MiniRow key={a.id} title={a.item_name} sub={`${a.asset_tag} · ${a.kind_label ?? ""}${a.item_tracking === "bulk" ? ` · ${eqNum(a.quantity)} ${a.item_unit ?? ""}` : ""}`} when={a.due_at ? `iade ${formatDate(a.due_at, false)}` : "süresiz"} late={a.overdue} onPress={() => eq.openItem(a.item_id)} />
                ))}
              </Panel>
            ) : null}

            <Panel title="Geciken iadeler">
              {d.alerts.overdue_returns.length ? d.alerts.overdue_returns.slice(0, 6).map((a) => (
                <MiniRow key={a.id} title={a.item_name} sub={`${a.asset_tag} · ${a.holder_name}`} when={`${a.days_late} gün`} late onPress={() => eq.openItem(a.item_id)} />
              )) : <Text style={styles.muted} {...textScale.dense}>Geciken iade yok.</Text>}
            </Panel>
            <Panel title="Bakım takvimi" action={{ label: "Tümü", onPress: () => eq.go("bakim") }}>
              {d.alerts.maintenance.length ? d.alerts.maintenance.slice(0, 6).map((m) => (
                <MiniRow key={m.id} title={m.name} sub={`${m.asset_tag}${m.location_path ? ` · ${m.location_path}` : ""}`} when={daysLabel(m.days_left)} late={m.state === "overdue"} onPress={() => eq.openItem(m.id)} />
              )) : <Text style={styles.muted} {...textScale.dense}>Yaklaşan bakım yok.</Text>}
            </Panel>
            <Panel title="Garanti ve sigorta">
              {d.alerts.warranty.length || d.alerts.insurance.length ? (
                <>
                  {d.alerts.warranty.slice(0, 4).map((w) => <MiniRow key={`w${w.id}`} title={w.name} sub={`${w.asset_tag} · garanti`} when={daysLabel(w.days_left)} onPress={() => eq.openItem(w.id)} />)}
                  {d.alerts.insurance.slice(0, 4).map((w) => <MiniRow key={`i${w.id}`} title={w.name} sub={`${w.asset_tag} · sigorta`} when={daysLabel(w.days_left)} late={w.state === "expired"} onPress={() => eq.openItem(w.id)} />)}
                </>
              ) : <Text style={styles.muted} {...textScale.dense}>30 gün içinde biten garanti / sigorta yok.</Text>}
            </Panel>
            <Panel title="Düşük stok">
              {d.alerts.low_stock.length ? d.alerts.low_stock.slice(0, 6).map((s) => (
                <MiniRow key={s.id} title={s.name} sub={`${s.asset_tag} · minimum ${eqNum(s.min_quantity)} ${s.unit ?? ""}`} when={`${eqNum(s.available)} kaldı`} late onPress={() => eq.openItem(s.id)} />
              )) : <Text style={styles.muted} {...textScale.dense}>Minimum stok altında ürün yok.</Text>}
            </Panel>
            <Panel title="Açık arıza / servis" action={{ label: "Tümü", onPress: () => eq.go("bakim") }}>
              {d.alerts.faults.length ? d.alerts.faults.slice(0, 6).map((f) => (
                <MiniRow key={f.id} title={f.item_name} sub={f.title} when={formatDate(f.created_at, false)} late={f.status === "open"} onPress={() => eq.openItem(f.item_id)} />
              )) : <Text style={styles.muted} {...textScale.dense}>Açık arıza kaydı yok.</Text>}
            </Panel>
            <Panel title="Yaklaşan rezervasyonlar" action={{ label: "Tümü", onPress: () => eq.go("rezervasyon") }}>
              {d.reservations.length ? d.reservations.slice(0, 6).map((r) => (
                <MiniRow key={r.id} title={r.title} sub={r.item_name} when={formatDate(r.start_at, false)} onPress={() => eq.openItem(r.item_id)} />
              )) : <Text style={styles.muted} {...textScale.dense}>Rezervasyon yok.</Text>}
            </Panel>
            <Panel title="Kategoriye göre" >
              {d.by_category.length ? d.by_category.slice(0, 8).map((r) => (
                <MiniRow key={String(r.key)} title={r.label} sub={`${r.count} kalem`} when={eqMoney(r.value)} onPress={() => eq.goInventory({ category_id: r.key && r.key !== "none" ? String(r.key) : "none" })} />
              )) : <Text style={styles.muted} {...textScale.dense}>Veri yok.</Text>}
            </Panel>
            <Panel title="Konuma göre">
              {d.by_location.length ? d.by_location.slice(0, 8).map((r) => (
                <MiniRow key={String(r.key)} title={r.label} sub={`${r.count} kalem`} when={eqMoney(r.value)} onPress={() => eq.goInventory({ location_id: r.key && r.key !== "none" ? String(r.key) : "none" })} />
              )) : <Text style={styles.muted} {...textScale.dense}>Veri yok.</Text>}
            </Panel>
            <Panel title="Son hareketler" action={{ label: "Tümü", onPress: () => eq.go("gecmis") }}>
              {d.recent.length ? d.recent.slice(0, 8).map((e) => (
                <MiniRow key={e.id} title={`${e.item_name ?? ""}`} sub={`${e.summary} · ${e.user_name ?? ""}`} when={formatDateTime(e.created_at).slice(0, 11)} onPress={e.item_id ? () => eq.openItem(e.item_id as number) : undefined} />
              )) : <Text style={styles.muted} {...textScale.dense}>Henüz hareket yok.</Text>}
            </Panel>
          </>
        )
      ) : null}
    </EqScroll>
  );
}

/* ═══════════════════════════════ KİMDE NE VAR ═══════════════════════════════ */

export function EqHoldersSection() {
  const eq = useEq();
  const refresh = useEqRefresh();
  const [q, setQ] = useState("");
  const [onlyLate, setOnlyLate] = useState(false);
  const query = useQuery({ queryKey: [...eqKeys.all, "holders"], queryFn: listEqHolders });
  const returnGroup = useAdminMutation((gid: string) => returnEqGroup(gid, { condition: "good" }), { success: "İade alındı.", onSuccess: () => void refresh() });
  const fold = (v: string) => v.toLocaleLowerCase("tr-TR");
  const list = useMemo(
    () => (query.data ?? []).filter((h) => (!onlyLate || (h.overdue ?? 0) > 0) && (!q || fold(`${h.name} ${h.items.map((i) => `${i.item_name} ${i.asset_tag}`).join(" ")}`).includes(fold(q)))),
    [query.data, q, onlyLate]
  );
  const askGroup = async (h: EqHolderGroup, gid: string) => {
    const ok = await confirmAction({ title: "Tutanaktaki tümünü iade al", message: `${h.name} üzerindeki bu teslimdeki tüm kalemler "İyi" kondisyonla depoya alınacak. Hasarlı kalem varsa tek tek iade alın.`, confirmLabel: "İade al" });
    if (ok) returnGroup.mutate(gid);
  };

  return (
    <AdminList<EqHolderGroup>
      data={list}
      loading={query.isLoading}
      error={query.error}
      onRetry={() => void query.refetch()}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
      search={q}
      onSearch={setQ}
      searchPlaceholder="Kişi ya da ekipman ara"
      extraHeader={
        <ChipGroup scrollable contentPadding={0}>
          <Chip label="Yalnız gecikenler" icon="time-outline" size="sm" selected={onlyLate} onPress={() => setOnlyLate((v) => !v)} />
          {eq.perms.assign ? <Chip label="Depodan zimmetle" icon="person-add-outline" size="sm" onPress={() => eq.goInventory({ status: ["in_stock"] })} /> : null}
        </ChipGroup>
      }
      summary={query.data ? `${list.length} kişi · ${list.reduce((s, h) => s + h.count, 0)} kalem` : null}
      keyExtractor={(h) => h.key}
      emptyIcon="person-outline"
      emptyTitle={query.data?.length ? "Eşleşen kişi yok" : "Kimsede zimmetli ekipman yok"}
      emptyBody={query.data?.length ? "Aramayı değiştirin." : "Envanterden bir ekipman seçip Zimmetle ile kişiye teslim edin; burada kişi kişi listelenir."}
      contentStyle={styles.listPad}
      renderItem={({ item: h }) => {
        const groups = [...new Set(h.items.map((i) => i.group_id).filter(Boolean))] as string[];
        return (
          <Panel title={h.name} padded>
            <Text style={styles.muted} {...textScale.dense}>
              {h.holder_type === "user" ? "Yönetim" : h.holder_type === "staff" ? "Personel" : "Dış kişi"} · {h.count} kalem · {eqMoney(h.value)}{h.phone ? ` · ${h.phone}` : ""}
              {(h.overdue ?? 0) > 0 ? ` · ${h.overdue} gecikti` : ""}
            </Text>
            {h.items.map((a) => (
              <View key={a.id} style={styles.holderItem}>
                <MiniRow
                  title={`${a.item_name}${a.item_tracking === "bulk" ? ` · ${eqNum(a.quantity)} ${a.item_unit ?? ""}` : ""}`}
                  sub={`${a.asset_tag} · ${a.kind_label ?? ""} · ${formatDate(a.start_at, false)}${a.due_at ? ` → ${formatDate(a.due_at, false)}` : ""}`}
                  when={a.overdue ? daysLabel(daysFrom(a.due_at)) : undefined}
                  late={a.overdue}
                  onPress={() => eq.openItem(a.item_id)}
                />
                {eq.perms.assign ? (
                  <View style={styles.row}>
                    <Button label="İade al" size="sm" variant="secondary" onPress={() => eq.returnA(a)} />
                    <Button label="İade tarihi" size="sm" variant="ghost" icon="time-outline" onPress={() => eq.extend(a)} />
                  </View>
                ) : null}
              </View>
            ))}
            <View style={styles.row}>
              <Button label="Tutanak" size="sm" variant="ghost" icon="share-outline" onPress={() => eq.receipt(h.items)} />
              {eq.perms.assign && groups.length === 1 && h.items.length > 1 ? <Button label="Tümünü iade al" size="sm" variant="ghost" icon="arrow-undo-outline" onPress={() => void askGroup(h, groups[0])} /> : null}
            </View>
          </Panel>
        );
      }}
    />
  );
}

/* ═══════════════════════════════ REZERVASYON ═══════════════════════════════ */

type Range = "upcoming" | "past" | "all";
export function EqReservationsSection() {
  const eq = useEq();
  const refresh = useEqRefresh();
  const [range, setRange] = useState<Range>("upcoming");
  const query = useQuery({
    queryKey: [...eqKeys.all, "reservations", range],
    queryFn: () => listEqReservations(range === "past" ? { status: "all", to: localDay() } : range === "all" ? { status: "all" } : { status: "active", from: localDay() }),
  });
  const checkout = useAdminMutation((r: { id: number; holder: string }) => checkoutEqReservation(r.id, { holder_name: r.holder }), {
    success: "Çıkış yapıldı.",
    onSuccess: (res) => {
      void refresh();
      if (res?.items?.length) eq.receipt(res.items);
    },
  });
  const cancel = useAdminMutation((id: number) => updateEqReservation(id, { status: "cancelled" }), { success: "Rezervasyon iptal edildi.", onSuccess: () => void refresh() });
  const data = useMemo(() => {
    const rows = [...(query.data ?? [])].sort((a, b) => (range === "past" ? b.start_at.localeCompare(a.start_at) : a.start_at.localeCompare(b.start_at)));
    return rows;
  }, [query.data, range]);

  return (
    <AdminList
      data={data}
      loading={query.isLoading}
      error={query.error}
      onRetry={() => void query.refetch()}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
      filters={[{ key: "upcoming", label: "Yaklaşan" }, { key: "past", label: "Geçmiş" }, { key: "all", label: "Tümü" }]}
      filter={range}
      onFilter={(k) => setRange(k as Range)}
      extraHeader={eq.perms.assign ? <Button label="Yeni rezervasyon" icon="calendar-outline" size="sm" variant="secondary" onPress={() => eq.goInventory({})} /> : undefined}
      summary={query.data ? `${data.length} rezervasyon` : null}
      keyExtractor={(r) => String(r.id)}
      emptyIcon="calendar-outline"
      emptyTitle="Rezervasyon yok"
      emptyBody="Maç, turnuva ya da etkinlik için ekipmanı önceden ayırın; çakışmalar otomatik uyarılır. Envanterde ekipmanı açıp Rezerve et deyin."
      contentStyle={styles.listPad}
      renderItem={({ item: r }) => (
        <RecordCard
          title={r.title}
          subtitle={`${r.asset_tag} · ${r.item_name}${r.item_tracking === "bulk" ? ` · ${eqNum(r.quantity)} ${r.item_unit ?? ""}` : ""}`}
          meta={`${formatDateTime(r.start_at)} – ${formatDateTime(r.end_at)}${r.holder_name ? ` · ${r.holder_name}` : ""}${r.match_label ? ` · ${r.match_label}` : ""}${r.project_name ? ` · ${r.project_name}` : ""}`}
          icon="calendar-outline"
          iconTone={r.status === "active" ? "info" : "neutral"}
          badges={[{ label: r.status === "active" ? "Etkin" : r.status === "fulfilled" ? "Çıkış yapıldı" : "İptal", tone: r.status === "active" ? "info" : "warn" }]}
          onPress={() => eq.openItem(r.item_id)}
        >
          {eq.perms.assign && r.status === "active" ? (
            <View style={styles.row}>
              <Button label="Çıkış yap" size="sm" onPress={() => checkout.mutate({ id: r.id, holder: r.holder_name || r.title })} />
              <Button label="Düzenle" size="sm" variant="secondary" onPress={() => eq.reserve([{ id: r.item_id, name: r.item_name, asset_tag: r.asset_tag, tracking: r.item_tracking ?? "unit", unit: r.item_unit }], r)} />
              <Button
                label="İptal"
                size="sm"
                variant="ghost"
                onPress={async () => {
                  if (await confirmAction({ title: "Rezervasyonu iptal et", message: `${r.title} · ${r.item_name}`, confirmLabel: "İptal et", destructive: true })) cancel.mutate(r.id);
                }}
              />
            </View>
          ) : null}
        </RecordCard>
      )}
    />
  );
}

/* ═══════════════════════════════════ BAKIM ═══════════════════════════════════ */

const DAY_CHOICES = [14, 30, 60, 180, 365];
export function EqMaintenanceSection() {
  const eq = useEq();
  const refresh = useEqRefresh();
  const [days, setDays] = useState(60);
  const query = useQuery({ queryKey: [...eqKeys.all, "maintenance", days], queryFn: () => getEqMaintenance(days) });
  const setStatus = useAdminMutation((v: { id: number; status: string }) => updateEqMaintenance(v.id, { status: v.status }), {
    success: (_r, v) => (v.status === "in_progress" ? "Servise alındı." : "İptal edildi."),
    onSuccess: () => void refresh(),
  });
  const d = query.data;
  return (
    <EqScroll onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      {query.isLoading ? <Loading /> : query.error && !d ? <ErrorState error={query.error} onRetry={() => query.refetch()} variant="inline" /> : d ? (
        <>
          <ChipGroup scrollable contentPadding={0}>
            {DAY_CHOICES.map((n) => <Chip key={n} label={n === 180 ? "6 ay" : n === 365 ? "1 yıl" : `${n} gün`} size="sm" selected={days === n} onPress={() => setDays(n)} />)}
          </ChipGroup>
          <Panel title="Bakım takvimi">
            {d.due.length ? d.due.map((m) => (
              <View key={m.id} style={styles.holderItem}>
                <MiniRow
                  title={m.name}
                  sub={`${m.asset_tag}${m.interval_days ? ` · her ${m.interval_days} gün` : ""}${m.last_at ? ` · son ${formatDate(m.last_at, false)}` : ""}${m.holder ? ` · ${m.holder.name}` : ""}`}
                  when={`${formatDate(m.next_at, false)} · ${daysLabel(m.days_left)}`}
                  late={m.state === "overdue"}
                  onPress={() => eq.openItem(m.id)}
                />
                {eq.perms.assign ? <Button label="Yapıldı" size="sm" variant="secondary" onPress={() => eq.maintain({ id: m.id, name: m.name, asset_tag: m.asset_tag })} /> : null}
              </View>
            )) : <Text style={styles.muted} {...textScale.dense}>Bu aralıkta planlı bakım yok. Kartlara ya da kategorilere bakım aralığı (gün) girin.</Text>}
          </Panel>
          <Panel title={`Açık arıza ve servis${d.open.length ? ` (${d.open.length})` : ""}`}>
            {d.open.length ? d.open.map((m) => (
              <View key={m.id} style={styles.holderItem}>
                <MiniRow
                  title={m.title}
                  sub={`${m.asset_tag ?? ""} · ${m.item_name ?? ""} · ${m.kind_label ?? ""} · ${formatDate(m.created_at, false)}${m.reported_by_name ? ` · ${m.reported_by_name}` : ""}`}
                  when={m.status_label}
                  late={m.status === "open"}
                  onPress={() => eq.openItem(m.item_id)}
                />
                {eq.perms.assign ? (
                  <View style={styles.row}>
                    {m.status === "open" ? <Button label="Servise al" size="sm" variant="secondary" onPress={() => setStatus.mutate({ id: m.id, status: "in_progress" })} /> : null}
                    <Button label="Tamamla" size="sm" onPress={() => eq.maintain({ id: m.item_id, name: m.item_name ?? "", asset_tag: m.asset_tag ?? "" }, m, true)} />
                    <Button label="İptal" size="sm" variant="ghost" onPress={() => setStatus.mutate({ id: m.id, status: "cancelled" })} />
                  </View>
                ) : null}
              </View>
            )) : <Text style={styles.muted} {...textScale.dense}>Açık arıza kaydı yok.</Text>}
          </Panel>
          <Panel title="Son bakım kayıtları">
            <InfoLine label="Bu yıl gider" value={eqMoney(d.cost_year)} />
            {d.recent.length ? d.recent.map((m) => (
              <MiniRow key={m.id} title={m.title} sub={`${m.asset_tag ?? ""} ${m.item_name ?? ""} · ${m.kind_label ?? ""}${m.vendor ? ` · ${m.vendor}` : ""}`} when={m.cost != null ? eqMoney(m.cost) : formatDate(m.performed_at, false)} onPress={() => eq.openItem(m.item_id)} />
            )) : <Text style={styles.muted} {...textScale.dense}>Henüz tamamlanmış bakım yok.</Text>}
          </Panel>
        </>
      ) : null}
    </EqScroll>
  );
}

/* ═══════════════════════════════════ HAREKETLER ═══════════════════════════════════ */

export function EqHistorySection() {
  const eq = useEq();
  const [q, setQ] = useState("");
  const [action, setAction] = useState("");
  const query = useQuery({ queryKey: [...eqKeys.all, "events", action], queryFn: () => listEqEvents({ limit: 300, action: action || undefined }) });
  const list = useMemo(() => {
    const f = q.toLocaleLowerCase("tr-TR");
    return (query.data ?? []).filter((e) => !f || `${e.item_name} ${e.summary} ${e.user_name}`.toLocaleLowerCase("tr-TR").includes(f));
  }, [query.data, q]);
  return (
    <AdminList
      data={list}
      loading={query.isLoading}
      error={query.error}
      onRetry={() => void query.refetch()}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
      search={q}
      onSearch={setQ}
      searchPlaceholder="Ekipman, kişi ya da işlem ara"
      filters={[{ key: "", label: "Tümü" }, ...["assigned", "checkout", "returned", "reserved", "maintenance", "fault", "status", "created"].map((k) => ({ key: k, label: EVENT_LABELS[k] }))]}
      filter={action}
      onFilter={setAction}
      summary={query.data ? `${list.length} hareket` : null}
      keyExtractor={(e) => String(e.id)}
      emptyIcon="time-outline"
      emptyTitle="Hareket yok"
      contentStyle={styles.listPad}
      renderItem={({ item: e }) => (
        <RecordCard
          title={e.item_name || EVENT_LABELS[e.action] || e.action}
          subtitle={e.summary}
          meta={`${e.user_name ?? ""} · ${formatDateTime(e.created_at)}`}
          icon={EVENT_ICONS[e.action] ?? "ellipse-outline"}
          badges={[{ label: EVENT_LABELS[e.action] ?? e.action, tone: "neutral" }]}
          onPress={e.item_id ? () => eq.openItem(e.item_id as number) : undefined}
        />
      )}
    />
  );
}


const styles = StyleSheet.create({
  scroll: { paddingHorizontal: layout.screenPadding, paddingTop: space.md, paddingBottom: space.giant * 2, gap: space.md },
  gap: { gap: space.md },
  listPad: { paddingBottom: space.giant * 2 },
  muted: { ...type.bodySm, color: colors.textTertiary, paddingVertical: space.xs },
  mini: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 48, paddingVertical: space.xs },
  miniText: { flex: 1, gap: 1 },
  miniTitle: { ...type.h4, color: colors.textPrimary },
  miniSub: { ...type.caption, color: colors.textTertiary },
  holderItem: { gap: space.xs, paddingBottom: space.xs },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, paddingTop: space.xs },
});
