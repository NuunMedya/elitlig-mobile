/**
 * EKİPMAN KARTI (web ItemDrawer.js) — özet, değer ve amortisman, zimmet,
 * rezervasyon, bakım ve hareket geçmişi; zimmetle / iade al / rezerve et /
 * bakım / arıza. Düğmeler yetkiye göre açılır (assign / manage) ve başka
 * ilin kaydında (`can_edit` yok) yalnız görüntüleme ve arıza bildirimi kalır.
 */

import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useRef, useState } from "react";
import { Linking, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from "react-native";

import { AdminScreen, InfoLine, Panel, RecordCard, StatRow, confirmAction, useAdminMutation } from "@/components/admin";
import { EqProvider, EQ_ROUTE, itemFlags, useEq, type EqApi } from "@/components/admin/equipment/EqKit";
import { useEqRefresh } from "@/components/admin/equipment/EqSheets";
import { Badge, Button, EmptyState, ErrorState, Skeleton, Tabs, refreshControlProps } from "@/components/ui";
import { formatDate, formatDateTime } from "@/lib/admin/format";
import {
  CONDITIONS, CONDITION_TONES, EVENT_ICONS, EVENT_LABELS, LOCATION_KINDS, STATUS_META, daysLabel, duplicateEqItem, eqKeys, eqMoney, eqNum, eqQty, getEqItem, getEqMeta, removeEqItem,
  type EqItemDetail,
} from "@/lib/api/admin/equipment";
import { ApiError } from "@/lib/http";
import { colors, layout, space, textScale, type } from "@/theme";

type Tab = "info" | "assign" | "res" | "maint" | "log";

export default function EquipmentItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const itemId = Number(id);
  const apiRef = useRef<EqApi | null>(null);
  const meta = useQuery({ queryKey: [...eqKeys.all, "meta"], queryFn: getEqMeta, retry: false });
  const forbidden = meta.error instanceof ApiError && meta.error.status === 403;

  return (
    <AdminScreen app="ekipman" title="Ekipman kartı" subtitle="Konum, zimmet, rezervasyon ve bakım" permission={["equipment.view"]} scroll={false}>
      {meta.isLoading ? (
        <Skeleton height={140} style={styles.pad} />
      ) : forbidden ? (
        <EmptyState icon="lock-closed-outline" title="Ekipman aracına erişiminiz yok" />
      ) : meta.error || !meta.data ? (
        <ErrorState error={meta.error} onRetry={() => meta.refetch()} />
      ) : (
        <EqProvider meta={meta.data} apiRef={apiRef}>
          <ItemBody id={itemId} />
        </EqProvider>
      )}
    </AdminScreen>
  );
}

function ItemBody({ id }: { id: number }) {
  const eq = useEq();
  const router = useRouter();
  const refresh = useEqRefresh();
  const [tab, setTab] = useState<Tab>("info");
  const query = useQuery({ queryKey: [...eqKeys.all, "item", id], queryFn: () => getEqItem(id), enabled: Number.isFinite(id) });
  const remove = useAdminMutation((_: void) => removeEqItem(id), { success: "Ekipman silindi.", onSuccess: () => { void refresh(); router.back(); } });
  const duplicate = useAdminMutation((_: void) => duplicateEqItem(id, 1), {
    success: (r) => `${r.items[0]?.asset_tag} olarak kopyalandı.`,
    onSuccess: (r) => { void refresh(); if (r.items[0]) eq.openItem(r.items[0].id); },
  });

  if (query.isLoading) return <Skeleton height={200} style={styles.pad} />;
  if (query.error || !query.data) return <ErrorState error={query.error ?? new Error("Ekipman bilgisi alınamadı.")} onRetry={() => query.refetch()} />;
  const data = query.data;
  const item = data.item;
  const canAssign = eq.perms.assign && item.can_edit;
  const canManage = eq.perms.manage && item.can_edit;
  const openAsg = data.assignments.filter((a) => a.status === "open");
  const available = item.tracking === "bulk" ? (item.available_quantity ?? 0) > 0 : item.status === "in_stock";
  const status = STATUS_META[item.status];
  const groupOf = (gid?: string | null, fallback = [] as typeof data.assignments) => (gid ? data.assignments.filter((x) => x.group_id === gid) : fallback);

  const counts: Record<Tab, number> = {
    info: 0, assign: data.assignments.length, res: data.reservations.filter((r) => r.status === "active").length, maint: data.maintenance.length, log: data.events.length,
  };

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl {...refreshControlProps(query.isRefetching, () => void query.refetch())} />}
    >
      <RecordCard
        title={item.name}
        subtitle={`${item.asset_tag}${item.tracking === "bulk" ? ` · ${eqNum(item.available_quantity)} / ${eqQty(item)} depoda` : ""}`}
        meta={[item.category_path, item.location_path].filter(Boolean).join(" · ") || null}
        icon={status.icon}
        iconTone={status.tone}
        badges={[{ label: status.label, tone: status.tone }, item.condition ? { label: CONDITIONS[item.condition], tone: CONDITION_TONES[item.condition] } : null, ...itemFlags(item)]}
        numberOfLines={3}
      />

      <View style={styles.actions}>
        {canAssign && available ? <Button label="Zimmetle / çıkış" icon="person-add-outline" size="sm" onPress={() => eq.assign([item])} /> : null}
        {canAssign && openAsg.length === 1 ? <Button label="İade al" icon="arrow-undo-outline" size="sm" onPress={() => eq.returnA(openAsg[0])} /> : null}
        {canAssign ? <Button label="Rezerve et" icon="calendar-outline" size="sm" variant="secondary" onPress={() => eq.reserve([item])} /> : null}
        {canAssign ? <Button label="Bakım kaydı" icon="construct-outline" size="sm" variant="secondary" onPress={() => eq.maintain(item)} /> : null}
        <Button label="Arıza bildir" icon="warning-outline" size="sm" variant="secondary" onPress={() => eq.fault(item)} />
        <Button label="Etiketi paylaş" icon="share-outline" size="sm" variant="ghost" onPress={() => void Share.share({ message: `${item.asset_tag} · ${item.name}\n${EQ_ROUTE}/${item.asset_tag}` })} />
        {canManage ? <Button label="Düzenle" icon="create-outline" size="sm" variant="ghost" onPress={() => eq.edit(item)} /> : null}
        {canManage ? <Button label="Kopyala" icon="copy-outline" size="sm" variant="ghost" onPress={() => duplicate.mutate()} /> : null}
        {canManage ? (
          <Button
            label="Sil"
            icon="trash-outline"
            size="sm"
            variant="danger"
            onPress={async () => {
              const ok = await confirmAction({ title: "Ekipmanı sil", message: `${item.asset_tag} · ${item.name} kalıcı olarak silinsin mi? Zimmet, rezervasyon ve bakım kayıtları da silinir; hareket geçmişinde iz kalır. Kullanılmayan ekipman için "Emekli / hurda" durumu önerilir.`, confirmLabel: "Sil", destructive: true });
              if (ok) remove.mutate();
            }}
          />
        ) : null}
      </View>
      {!item.can_edit ? <Text style={styles.hint} {...textScale.dense}>Bu ekipman başka bir ilin ya da genel envanterin kaydı; yalnız görüntüleyebilir ve arıza bildirebilirsiniz.</Text> : null}

      {openAsg.map((a) => (
        <RecordCard
          key={a.id}
          title={`${a.holder_name}${item.tracking === "bulk" ? ` · ${eqNum(a.quantity)} ${item.unit ?? ""}` : ""}`}
          subtitle={`${a.kind_label ?? ""} · ${formatDate(a.start_at, false)}${a.due_at ? ` → ${formatDate(a.due_at, false)}` : " · süresiz"}${a.holder_phone ? ` · ${a.holder_phone}` : ""}`}
          icon={a.kind === "checkout" ? "exit-outline" : "person-outline"}
          iconTone="brand"
          badges={[a.overdue ? { label: "İade gecikti", tone: "danger" } : null]}
          onPress={a.holder_phone ? () => void Linking.openURL(`tel:${a.holder_phone}`) : undefined}
        >
          <View style={styles.row}>
            <Button label="Tutanak" size="sm" variant="ghost" icon="share-outline" onPress={() => eq.receipt(groupOf(a.group_id, [a]))} />
            {canAssign && openAsg.length > 1 ? <Button label="İade al" size="sm" variant="secondary" onPress={() => eq.returnA(a)} /> : null}
            {canAssign ? <Button label="İade tarihi" size="sm" variant="ghost" icon="time-outline" onPress={() => eq.extend(a)} /> : null}
          </View>
        </RecordCard>
      ))}

      <Tabs
        items={(
          [["info", "Genel"], ["assign", "Zimmet"], ["res", "Rezerv."], ["maint", "Bakım"], ["log", "Hareket"]] as [Tab, string][]
        ).map(([key, label]) => ({ key, label, badge: counts[key] || undefined }))}
        value={tab}
        onChange={setTab}
        surface={colors.bg}
        distribute="equal"
      />

      {tab === "info" ? <InfoTab data={data} /> : null}
      {tab === "assign" ? (
        data.assignments.length ? data.assignments.map((a) => (
          <RecordCard
            key={a.id}
            title={`${a.holder_name}${item.tracking === "bulk" ? ` · ${eqNum(a.quantity)} ${item.unit ?? ""}` : ""}`}
            subtitle={`${a.kind_label ?? ""} · ${formatDateTime(a.start_at)} → ${a.returned_at ? formatDateTime(a.returned_at) : a.due_at ? `beklenen ${formatDate(a.due_at, false)}` : "süresiz"}`}
            meta={[a.created_by_name && `veren ${a.created_by_name}`, a.purpose, a.match_label, a.project_name, a.note_out && `Teslim: ${a.note_out}`, a.note_in && `İade: ${a.note_in}`].filter(Boolean).join(" · ") || null}
            icon="person-outline"
            badges={[
              { label: a.status === "open" ? (a.overdue ? "Gecikti" : "Açık") : a.status === "lost" ? "Kayıp" : "İade edildi", tone: a.status === "open" ? (a.overdue ? "danger" : "info") : a.status === "lost" ? "danger" : "win" },
              a.condition_out || a.condition_in ? { label: `${a.condition_out ? CONDITIONS[a.condition_out] : "—"} → ${a.condition_in ? CONDITIONS[a.condition_in] : "—"}`, tone: "neutral" } : null,
            ]}
            onPress={() => eq.receipt(groupOf(a.group_id, [a]))}
          />
        )) : <EmptyState icon="person-outline" title="Henüz zimmet ya da çıkış yok" variant="inline" />
      ) : null}
      {tab === "res" ? (
        <>
          {canAssign ? <Button label="Yeni rezervasyon" icon="calendar-outline" size="sm" variant="secondary" onPress={() => eq.reserve([item])} /> : null}
          {data.reservations.length ? data.reservations.map((r) => (
            <RecordCard
              key={r.id}
              title={r.title}
              subtitle={`${formatDateTime(r.start_at)} – ${formatDateTime(r.end_at)}${item.tracking === "bulk" ? ` · ${eqNum(r.quantity)} ${item.unit ?? ""}` : ""}`}
              meta={[r.holder_name, r.match_label, r.project_name].filter(Boolean).join(" · ") || null}
              icon="calendar-outline"
              badges={[{ label: r.status === "active" ? "Etkin" : r.status === "fulfilled" ? "Çıkış yapıldı" : "İptal", tone: r.status === "active" ? "info" : "warn" }]}
            />
          )) : <EmptyState icon="calendar-outline" title="Rezervasyon yok" variant="inline" />}
        </>
      ) : null}
      {tab === "maint" ? (
        <>
          {canAssign ? <Button label="Bakım / onarım kaydı" icon="add" size="sm" variant="secondary" onPress={() => eq.maintain(item)} /> : null}
          {data.maintenance.length ? data.maintenance.map((m) => (
            <RecordCard
              key={m.id}
              title={m.title}
              subtitle={`${m.kind_label ?? ""} · ${formatDate(m.performed_at ?? m.created_at, false)}${m.vendor ? ` · ${m.vendor}` : ""}${m.reported_by_name ? ` · ${m.reported_by_name}` : ""}`}
              meta={m.description}
              icon="construct-outline"
              value={m.cost != null ? eqMoney(m.cost) : null}
              badges={[{ label: m.status_label ?? m.status, tone: m.status === "done" ? "win" : m.status === "cancelled" ? "neutral" : "warn" }]}
              onPress={canAssign && ["open", "in_progress"].includes(m.status) ? () => eq.maintain(item, m, true) : undefined}
            />
          )) : <EmptyState icon="construct-outline" title="Bakım kaydı yok" variant="inline" />}
        </>
      ) : null}
      {tab === "log" ? (
        data.events.length ? data.events.map((e) => (
          <RecordCard
            key={e.id}
            title={EVENT_LABELS[e.action] ?? e.action}
            subtitle={e.summary}
            meta={`${e.user_name ?? ""} · ${formatDateTime(e.created_at)}`}
            icon={EVENT_ICONS[e.action] ?? "ellipse-outline"}
          />
        )) : <EmptyState icon="time-outline" title="Hareket yok" variant="inline" />
      ) : null}
    </ScrollView>
  );
}

function InfoTab({ data }: { data: EqItemDetail }) {
  const eq = useEq();
  const item = data.item;
  const ratio = Math.max(0, Math.min(100, item.depreciation_ratio ?? 0));
  const loc = eq.meta.locations.find((l) => l.id === item.location_id);
  return (
    <>
      <StatRow items={[
        { label: "Güncel değer", value: eqMoney(item.book_value, item.currency) },
        { label: "Alış değeri", value: eqMoney(item.purchase_value, item.currency) },
        ...(item.effective_life_years ? [{ label: `Ömür ${eqNum(item.effective_life_years)} yıl`, value: `%${eqNum(ratio)}`, tone: item.fully_depreciated ? ("warn" as const) : ("neutral" as const) }] : []),
      ]} />
      <Panel title="Ayrıntılar">
        <InfoLine label="Kategori" value={item.category_path || "—"} />
        <InfoLine label="Konum" value={item.location_path ? `${item.location_path}${loc?.kind ? ` · ${LOCATION_KINDS[loc.kind] ?? ""}` : ""}` : "—"} />
        <InfoLine label="Marka / model" value={[item.brand, item.model].filter(Boolean).join(" ") || "—"} />
        <InfoLine label="Seri no" value={item.serial_no || "—"} />
        <InfoLine label="Barkod" value={item.barcode || "—"} />
        {item.tracking === "bulk" ? <InfoLine label="Miktar" value={`${eqQty(item)} · zimmette ${eqNum(item.assigned_quantity)} · depoda ${eqNum(item.available_quantity)}${item.min_quantity != null ? ` · min ${eqNum(item.min_quantity)}` : ""}`} /> : null}
        <InfoLine label="Alış tarihi" value={item.purchase_date ? formatDate(item.purchase_date) : "—"} />
        <InfoLine label={item.tracking === "bulk" ? "Birim fiyat" : "Alış fiyatı"} value={item.purchase_price != null ? eqMoney(item.purchase_price, item.currency) : "—"} />
        <InfoLine label="Tedarikçi" value={item.supplier || "—"} />
        <InfoLine label="Fatura no" value={item.invoice_no || "—"} />
        <InfoLine label="Garanti" value={item.warranty_until ? `${formatDate(item.warranty_until)} (${daysLabel(item.warranty?.days_left)})` : "—"} tone={item.warranty?.state === "soon" ? "warn" : undefined} />
        <InfoLine label="Sigorta" value={item.insurance_policy || item.insurance_until ? `${[item.insurance_company, item.insurance_policy].filter(Boolean).join(" · ")}${item.insurance_until ? ` · ${formatDate(item.insurance_until)} (${daysLabel(item.insurance?.days_left)})` : ""}` : "—"} />
        <InfoLine label="Bakım planı" value={item.maintenance?.interval_days || item.maintenance?.next_at ? `${item.maintenance.interval_days ? `Her ${item.maintenance.interval_days} gün` : "Planlı"}${item.last_maintenance_at ? ` · son ${formatDate(item.last_maintenance_at, false)}` : ""}${item.maintenance.next_at ? ` · sonraki ${formatDate(item.maintenance.next_at, false)}` : ""}` : "—"} tone={item.maintenance?.state === "overdue" ? "danger" : undefined} />
        {item.tags?.length ? <InfoLine label="Etiketler" value={item.tags.map((t) => `#${t}`).join(" ")} /> : null}
        {item.notes ? <InfoLine label="Notlar" value={item.notes} /> : null}
      </Panel>
      {item.links?.length ? (
        <Panel title="Belgeler">
          {item.links.map((l, i) => (
            <Button key={i} label={l.label || l.url} variant="ghost" size="sm" icon="attach-outline" onPress={() => void Linking.openURL(l.url)} />
          ))}
        </Panel>
      ) : null}
      {data.parent || data.children.length ? (
        <Panel title={data.parent ? "Bağlı olduğu ana ekipman" : `Kit / aksesuarlar (${data.children.length})`}>
          {data.parent ? <RecordCard title={data.parent.name} subtitle={data.parent.asset_tag} icon="cube-outline" onPress={() => eq.openItem(data.parent!.id)} /> : null}
          {data.children.map((c) => (
            <RecordCard key={c.id} title={c.name} subtitle={`${c.asset_tag}${c.serial_no ? ` · SN ${c.serial_no}` : ""}`} icon={STATUS_META[c.status]?.icon ?? "cube-outline"} iconTone={STATUS_META[c.status]?.tone} onPress={() => eq.openItem(c.id)} />
          ))}
        </Panel>
      ) : null}
      <Text style={styles.hint} {...textScale.dense}>Eklendi {formatDateTime(item.created_at)} · son değişiklik {formatDateTime(item.updated_at)}</Text>
      <View style={styles.row}><Badge label={item.asset_tag} tone="neutral" /></View>
    </>
  );
}

const styles = StyleSheet.create({
  pad: { margin: layout.screenPadding },
  scroll: { paddingHorizontal: layout.screenPadding, paddingTop: space.md, paddingBottom: space.giant * 2, gap: space.md },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, paddingTop: space.xs },
  hint: { ...type.caption, color: colors.textTertiary },
});
