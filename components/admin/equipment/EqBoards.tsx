/**
 * EKİPMAN → KİMDE NE VAR, REZERVASYON, BAKIM, HAREKETLER (web
 * equipment/sections.js). Pano `shell/EqPano.tsx` içindedir. Her bölüm kendi
 * sorgusunu çeker; iskelet, boş ve hata durumları vardır. Yazma düğmeleri
 * equipment.assign yetkisine bağlıdır (sunucu da denetler). Kaydırma kısayoldur,
 * her eylemin düğmesi de satırda durur.
 */

import { useQuery } from "@tanstack/react-query";
import React, { useMemo, useState } from "react";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Linking, StyleSheet, Text, View } from "react-native";

import { AdminList, Panel, InfoLine, RecordCard, confirmAction, useAdminMutation } from "@/components/admin";
import { SwipeRow } from "@/components/admin/tools/SwipeRow";
import { Avatar, Badge, Button, Chip, ChipGroup, ErrorState, Touchable } from "@/components/ui";
import { formatDate, formatDateTime } from "@/lib/admin/format";
import {
  EVENT_LABELS, checkoutEqReservation, daysFrom, daysLabel, eqKeys, eqMoney, eqNum, getEqMaintenance, listEqEvents, listEqHolders, listEqReservations, localDay, returnEqGroup,
  updateEqMaintenance, updateEqReservation, type EqHolderGroup, type EqReservation,
} from "@/lib/api/admin/equipment";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { useEq } from "./EqKit";
import { useEqRefresh } from "./EqSheets";
import { EqHead, EqLoading, EqScroll, MiniRow, TimelineRow, eqStyles } from "./shell/parts";

export { EqDashboardSection } from "./shell/EqPano";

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
  const lateTotal = (query.data ?? []).reduce((s, h) => s + (h.overdue ?? 0), 0);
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
          <Chip label={lateTotal ? `Yalnız gecikenler (${lateTotal})` : "Yalnız gecikenler"} icon="time-outline" size="sm" selected={onlyLate} onPress={() => setOnlyLate((v) => !v)} />
          {eq.perms.assign ? <Chip label="Depodan zimmetle" icon="person-add-outline" size="sm" onPress={() => eq.goInventory({ status: ["in_stock"] })} /> : null}
        </ChipGroup>
      }
      summary={query.data ? `${list.length} kişi · ${list.reduce((s, h) => s + h.count, 0)} kalem · sağa kaydır: iade al, sola: iade tarihi` : null}
      keyExtractor={(h) => h.key}
      emptyIcon="person-outline"
      emptyTitle={query.data?.length ? "Eşleşen kişi yok" : "Kimsede zimmetli ekipman yok"}
      emptyBody={query.data?.length ? "Aramayı değiştirin." : "Envanterden bir kalem seçip Zimmet ver ile kişiye teslim edin; burada kişi kişi listelenir."}
      emptyAction={!query.data?.length && eq.perms.assign ? { label: "Zimmet ver", onPress: () => eq.goInventory({ status: ["in_stock"] }) } : undefined}
      contentStyle={eqStyles.listPad}
      renderItem={({ item: h }) => {
        const groups = [...new Set(h.items.map((i) => i.group_id).filter(Boolean))] as string[];
        return (
          <View style={styles.holder}>
            <View style={styles.holderHead}>
              <Avatar name={h.name} size={42} />
              <View style={styles.holderText}>
                <Text style={styles.holderName} numberOfLines={1} {...textScale.dense}>
                  {h.name}
                </Text>
                <Text style={styles.holderSub} numberOfLines={2} {...textScale.dense}>
                  {h.holder_type === "user" ? "Yönetim" : h.holder_type === "staff" ? "Personel" : "Dış kişi"} · {h.count} kalem · {eqMoney(h.value)}
                </Text>
              </View>
              {(h.overdue ?? 0) > 0 ? <Badge label={`${h.overdue} gecikti`} tone="danger" size="sm" /> : null}
              {h.phone ? (
                <Touchable feedback="icon" haptic="light" onPress={() => void Linking.openURL(`tel:${h.phone?.replace(/\s/g, "")}`)} style={styles.call} accessibilityRole="button" accessibilityLabel={`${h.name} ara`}>
                  <Ionicons name="call" size={18} color={colors.brandAccent} />
                </Touchable>
              ) : null}
            </View>
            {h.items.map((a) => {
              const row = (
                <View style={[styles.assignment, styles.assignmentRow]}>
                  <View style={styles.flex}>
                    <MiniRow
                      title={`${a.item_name}${a.item_tracking === "bulk" ? ` · ${eqNum(a.quantity)} ${a.item_unit ?? ""}` : ""}`}
                      sub={`${a.asset_tag} · ${a.kind_label ?? ""} · ${formatDate(a.start_at, false)}${a.due_at ? ` → ${formatDate(a.due_at, false)}` : ""}${a.purpose ? ` · ${a.purpose}` : ""}`}
                      when={a.overdue ? daysLabel(daysFrom(a.due_at)) : undefined}
                      late={a.overdue}
                      onPress={() => eq.openItem(a.item_id)}
                    />
                  </View>
                  {eq.perms.assign ? (
                    <>
                      <Touchable feedback="icon" haptic="light" onPress={() => eq.extend(a)} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel={`${a.item_name} iade tarihini değiştir`}>
                        <Ionicons name="time-outline" size={20} color={colors.textSecondary} />
                      </Touchable>
                      <Touchable feedback="icon" haptic="medium" onPress={() => eq.returnA(a)} style={[styles.iconBtn, styles.iconBtnOn]} accessibilityRole="button" accessibilityLabel={`${a.item_name} iade al`}>
                        <Ionicons name="arrow-undo-outline" size={20} color={colors.brandAccent} />
                      </Touchable>
                    </>
                  ) : null}
                </View>
              );
              return eq.perms.assign ? (
                <SwipeRow key={a.id} right={{ label: "İade al", icon: "arrow-undo-outline", color: colors.win, onTrigger: () => eq.returnA(a) }} left={{ label: "İade tarihi", icon: "time-outline", color: colors.warn, onTrigger: () => eq.extend(a) }}>
                  {row}
                </SwipeRow>
              ) : (
                <React.Fragment key={a.id}>{row}</React.Fragment>
              );
            })}
            <View style={eqStyles.row}>
              <Button label="Tutanak" size="sm" variant="ghost" icon="share-outline" onPress={() => eq.receipt(h.items)} />
              {eq.perms.assign && groups.length === 1 && h.items.length > 1 ? <Button label="Tümünü iade al" size="sm" variant="ghost" icon="arrow-undo-outline" onPress={() => void askGroup(h, groups[0])} /> : null}
            </View>
          </View>
        );
      }}
    />
  );
}

/* ═══════════════════════════════ REZERVASYON ═══════════════════════════════ */

type Range = "upcoming" | "past" | "all";
type ResRow = { kind: "day"; key: string; day: string } | { kind: "res"; key: string; r: EqReservation };

const dayTitle = (day: string) => {
  const d = new Date(`${day}T00:00:00`);
  if (Number.isNaN(d.getTime())) return day;
  const diff = daysFrom(day);
  const long = new Intl.DateTimeFormat("tr-TR", { weekday: "long", day: "numeric", month: "long" }).format(d);
  return diff === 0 ? `Bugün · ${long}` : diff === 1 ? `Yarın · ${long}` : long;
};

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
  const askCancel = async (r: EqReservation) => {
    if (await confirmAction({ title: "Rezervasyonu iptal et", message: `${r.title} · ${r.item_name}`, confirmLabel: "İptal et", destructive: true })) cancel.mutate(r.id);
  };
  const rows = useMemo<ResRow[]>(() => {
    const sorted = [...(query.data ?? [])].sort((a, b) => (range === "past" ? b.start_at.localeCompare(a.start_at) : a.start_at.localeCompare(b.start_at)));
    const out: ResRow[] = [];
    let lastDay = "";
    sorted.forEach((r) => {
      const day = String(r.start_at).slice(0, 10);
      if (day !== lastDay) {
        out.push({ kind: "day", key: `d${day}`, day });
        lastDay = day;
      }
      out.push({ kind: "res", key: `r${r.id}`, r });
    });
    return out;
  }, [query.data, range]);

  return (
    <AdminList<ResRow>
        columns={1}
      data={rows}
      loading={query.isLoading}
      error={query.error}
      onRetry={() => void query.refetch()}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
      filters={[{ key: "upcoming", label: "Yaklaşan" }, { key: "past", label: "Geçmiş" }, { key: "all", label: "Tümü" }]}
      filter={range}
      onFilter={(k) => setRange(k as Range)}
      summary={query.data ? `${query.data.length} rezervasyon${eq.perms.assign ? " · sağa kaydır: çıkış yap, sola: iptal" : ""}` : null}
      keyExtractor={(r) => r.key}
      emptyIcon="calendar-outline"
      emptyTitle="Rezervasyon yok"
      emptyBody="Maç, turnuva ya da etkinlik için ekipmanı önceden ayırın; çakışmalar otomatik uyarılır. Alttaki + ile kalem seçip rezerve edin."
      emptyAction={eq.perms.assign ? { label: "Rezerve et", onPress: () => eq.goInventory({}) } : undefined}
      contentStyle={eqStyles.listPad}
      renderItem={({ item: row }) => {
        if (row.kind === "day") return <EqHead title={dayTitle(row.day)} />;
        const r = row.r;
        const card = (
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
              <View style={eqStyles.row}>
                <Button label="Çıkış yap" size="sm" onPress={() => checkout.mutate({ id: r.id, holder: r.holder_name || r.title })} />
                <Button label="Düzenle" size="sm" variant="secondary" onPress={() => eq.reserve([{ id: r.item_id, name: r.item_name, asset_tag: r.asset_tag, tracking: r.item_tracking ?? "unit", unit: r.item_unit }], r)} />
                <Button label="İptal" size="sm" variant="ghost" onPress={() => void askCancel(r)} />
              </View>
            ) : null}
          </RecordCard>
        );
        return eq.perms.assign && r.status === "active" ? (
          <SwipeRow rounded right={{ label: "Çıkış yap", icon: "exit-outline", color: colors.win, onTrigger: () => checkout.mutate({ id: r.id, holder: r.holder_name || r.title }) }} left={{ label: "İptal et", icon: "close-circle-outline", color: colors.danger, onTrigger: () => void askCancel(r) }}>
            {card}
          </SwipeRow>
        ) : (
          card
        );
      }}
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
      {query.isLoading ? <EqLoading /> : query.error && !d ? <ErrorState error={query.error} onRetry={() => query.refetch()} variant="inline" /> : d ? (
        <>
          <ChipGroup scrollable contentPadding={0}>
            {DAY_CHOICES.map((n) => <Chip key={n} label={n === 180 ? "6 ay" : n === 365 ? "1 yıl" : `${n} gün`} size="sm" selected={days === n} onPress={() => setDays(n)} />)}
          </ChipGroup>
          <EqHead title="Bakım takvimi" count={d.due.length} />
          <Panel>
            {d.due.length ? d.due.map((m) => {
              const row = (
                <View style={styles.assignment}>
                  <MiniRow
                    title={m.name}
                    sub={`${m.asset_tag}${m.interval_days ? ` · her ${m.interval_days} gün` : ""}${m.last_at ? ` · son ${formatDate(m.last_at, false)}` : ""}${m.holder ? ` · ${m.holder.name}` : ""}`}
                    when={`${formatDate(m.next_at, false)} · ${daysLabel(m.days_left)}`}
                    late={m.state === "overdue"}
                    onPress={() => eq.openItem(m.id)}
                  />
                  {eq.perms.assign ? <Button label="Yapıldı" size="sm" variant="secondary" icon="checkmark" onPress={() => eq.maintain({ id: m.id, name: m.name, asset_tag: m.asset_tag })} /> : null}
                </View>
              );
              return eq.perms.assign ? (
                <SwipeRow key={m.id} right={{ label: "Yapıldı", icon: "checkmark-circle-outline", color: colors.win, onTrigger: () => eq.maintain({ id: m.id, name: m.name, asset_tag: m.asset_tag }) }}>
                  {row}
                </SwipeRow>
              ) : (
                <React.Fragment key={m.id}>{row}</React.Fragment>
              );
            }) : <Text style={eqStyles.muted} {...textScale.dense}>Bu aralıkta planlı bakım yok. Kartlara ya da kategorilere bakım aralığı (gün) girin.</Text>}
          </Panel>
          <EqHead title="Açık arıza ve servis" count={d.open.length} />
          <Panel>
            {d.open.length ? d.open.map((m) => (
              <View key={m.id} style={styles.assignment}>
                <MiniRow
                  title={m.title}
                  sub={`${m.asset_tag ?? ""} · ${m.item_name ?? ""} · ${m.kind_label ?? ""} · ${formatDate(m.created_at, false)}${m.reported_by_name ? ` · ${m.reported_by_name}` : ""}`}
                  when={m.status_label}
                  late={m.status === "open"}
                  onPress={() => eq.openItem(m.item_id)}
                />
                {eq.perms.assign ? (
                  <View style={eqStyles.row}>
                    {m.status === "open" ? <Button label="Servise al" size="sm" variant="secondary" onPress={() => setStatus.mutate({ id: m.id, status: "in_progress" })} /> : null}
                    <Button label="Tamamla" size="sm" onPress={() => eq.maintain({ id: m.item_id, name: m.item_name ?? "", asset_tag: m.asset_tag ?? "" }, m, true)} />
                    <Button label="İptal" size="sm" variant="ghost" onPress={() => setStatus.mutate({ id: m.id, status: "cancelled" })} />
                  </View>
                ) : null}
              </View>
            )) : <Text style={eqStyles.muted} {...textScale.dense}>Açık arıza kaydı yok.</Text>}
          </Panel>
          <EqHead title="Son bakım kayıtları" />
          <Panel>
            <InfoLine label="Bu yıl gider" value={eqMoney(d.cost_year)} />
            {d.recent.length ? d.recent.map((m) => (
              <MiniRow key={m.id} title={m.title} sub={`${m.asset_tag ?? ""} ${m.item_name ?? ""} · ${m.kind_label ?? ""}${m.vendor ? ` · ${m.vendor}` : ""}`} when={m.cost != null ? eqMoney(m.cost) : formatDate(m.performed_at, false)} onPress={() => eq.openItem(m.item_id)} />
            )) : <Text style={eqStyles.muted} {...textScale.dense}>Henüz tamamlanmış bakım yok.</Text>}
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
        columns={1}
      data={list}
      loading={query.isLoading}
      error={query.error}
      onRetry={() => void query.refetch()}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
      search={q}
      onSearch={setQ}
      searchPlaceholder="Ekipman, kişi ya da işlem ara"
      filters={[{ key: "", label: "Tümü" }, ...Object.entries(EVENT_LABELS).map(([k, label]) => ({ key: k, label }))]}
      filter={action}
      onFilter={setAction}
      summary={query.data ? `${list.length} hareket` : null}
      keyExtractor={(e) => String(e.id)}
      emptyIcon="time-outline"
      emptyTitle="Hareket yok"
      emptyBody="Zimmet, iade, bakım ve durum değişiklikleri burada zaman çizelgesi olarak görünür."
      contentStyle={eqStyles.listPad}
      gap={0}
      renderItem={({ item: e, index }) => <TimelineRow event={e} showItem last={index === list.length - 1} onPress={e.item_id ? () => eq.openItem(e.item_id as number) : undefined} />}
    />
  );
}

const styles = StyleSheet.create({
  holder: { gap: space.xs, padding: space.md, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  holderHead: { flexDirection: "row", alignItems: "center", gap: space.md },
  holderText: { flex: 1, minWidth: 0, gap: 1 },
  holderName: { ...type.h3, color: colors.textPrimary },
  holderSub: { ...type.caption, color: colors.textSecondary },
  call: { minWidth: 44, minHeight: 44, paddingHorizontal: space.sm, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.brandDim },
  assignment: { gap: space.xs, paddingBottom: space.xs, backgroundColor: colors.surface1 },
  assignmentRow: { flexDirection: "row", alignItems: "center", gap: space.xs },
  flex: { flex: 1, minWidth: 0 },
  iconBtn: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  iconBtnOn: { backgroundColor: colors.brandDim },
});
