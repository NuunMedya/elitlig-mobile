/**
 * EKİPMAN KARTI (web ItemDrawer.js) — koyu başlık (ad, etiket, durum, değer ve
 * zimmet göstergeleri), tek dokunuşluk ana eylem (zimmet ver / iade al) ve
 * ikincil eylem sırası; altında Genel, Zimmet, Rezervasyon, Bakım ve Hareket
 * sekmeleri. Hareketler dikey zaman çizelgesidir; Genel sekmesinde etiket
 * barkodu çizilir. Düğmeler yetkiye göre açılır (assign / manage) ve başka ilin
 * kaydında (`can_edit` yok) yalnız görüntüleme ve arıza bildirimi kalır.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useMemo, useRef, useState } from "react";
import { Image, Linking, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from "react-native";

import { ActionSheet, AdminScreen, InfoLine, Panel, RecordCard, confirmAction, useAdminMutation, type SheetAction } from "@/components/admin";
import { EqProvider, EQ_ROUTE, itemFlags, useEq, type EqApi } from "@/components/admin/equipment/EqKit";
import { useEqRefresh } from "@/components/admin/equipment/EqSheets";
import { EqBarcode, labelsText } from "@/components/admin/equipment/shell/barcode";
import { EqHead, TimelineRow } from "@/components/admin/equipment/shell/parts";
import { GrowBar } from "@/components/admin/tools/charts/MiniTrend";
import { STAGE_TONE } from "@/components/admin/tools/ToolKit";
import { Aurora, Badge, Button, EmptyState, ErrorState, Reveal, Skeleton, Tabs, Touchable, refreshControlProps } from "@/components/ui";
import { formatDate, formatDateTime } from "@/lib/admin/format";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import {
  CONDITIONS, CONDITION_TONES, LOCATION_KINDS, STATUS_META, daysLabel, duplicateEqItem, eqKeys, eqMoney, eqNum, eqQty, getEqItem, getEqMeta, removeEqItem,
  type EqEvent, type EqItemDetail,
} from "@/lib/api/admin/equipment";
import { ApiError } from "@/lib/http";
import { frame, colors, hairline, layout, radius, space, textScale, type, upperTR } from "@/theme";

type Tab = "info" | "assign" | "res" | "maint" | "log";
type IconName = keyof typeof Ionicons.glyphMap;
const APP = TOOL_APPS.ekipman;

export default function EquipmentItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const itemId = Number(id);
  const apiRef = useRef<EqApi | null>(null);
  const meta = useQuery({ queryKey: [...eqKeys.all, "meta"], queryFn: getEqMeta, retry: false });
  const forbidden = meta.error instanceof ApiError && meta.error.status === 403;

  return (
    <AdminScreen app="ekipman" title="Ekipman kartı" subtitle="Konum, zimmet, rezervasyon ve bakım" permission={["equipment.view"]} scroll={false}>
      {meta.isLoading ? (
        <View style={styles.pad}>
          <Skeleton height={236} />
          <Skeleton height={90} />
        </View>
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

/** Güne göre gruplanmış hareket zaman çizelgesi. */
function Timeline({ events }: { events: EqEvent[] }) {
  const groups = useMemo(() => {
    const out: { day: string; items: EqEvent[] }[] = [];
    events.forEach((e) => {
      const day = String(e.created_at).slice(0, 10);
      const last = out[out.length - 1];
      if (last && last.day === day) last.items.push(e);
      else out.push({ day, items: [e] });
    });
    return out;
  }, [events]);
  return (
    <View>
      {groups.map((g) => (
        <View key={g.day}>
          <EqHead title={formatDate(g.day)} />
          {g.items.map((e, i) => (
            <TimelineRow key={e.id} event={e} last={i === g.items.length - 1} />
          ))}
        </View>
      ))}
    </View>
  );
}

function QuickBtn({ icon, label, onPress, danger }: { icon: IconName; label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Touchable feedback="chip" haptic="light" onPress={onPress} style={styles.qbtn} accessibilityRole="button" accessibilityLabel={label}>
      <View style={[styles.qicon, danger ? { backgroundColor: colors.dangerDim } : null]}>
        <Ionicons name={icon} size={20} color={danger ? colors.danger : APP.accent} />
      </View>
      <Text style={styles.qlabel} numberOfLines={1} {...textScale.badge}>
        {label}
      </Text>
    </Touchable>
  );
}

function HeroStat({ label, value, color, divided, wide }: { label: string; value: string; color?: string; divided?: boolean; wide?: boolean }) {
  return (
    <View style={[styles.stat, wide ? styles.statWide : null, divided ? styles.statDivided : null]} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={[styles.statValue, color ? { color } : null]} numberOfLines={1} adjustsFontSizeToFit {...textScale.badge}>
        {value}
      </Text>
      <Text style={styles.statLabel} numberOfLines={1} {...textScale.badge}>
        {upperTR(label)}
      </Text>
    </View>
  );
}

function ItemBody({ id }: { id: number }) {
  const eq = useEq();
  const router = useRouter();
  const refresh = useEqRefresh();
  const [tab, setTab] = useState<Tab>("info");
  const [more, setMore] = useState(false);
  const query = useQuery({ queryKey: [...eqKeys.all, "item", id], queryFn: () => getEqItem(id), enabled: Number.isFinite(id) });
  const remove = useAdminMutation((_: void) => removeEqItem(id), { success: "Ekipman silindi.", onSuccess: () => { void refresh(); router.back(); } });
  const duplicate = useAdminMutation((_: void) => duplicateEqItem(id, 1), {
    success: (r) => `${r.items[0]?.asset_tag} olarak kopyalandı.`,
    onSuccess: (r) => { void refresh(); if (r.items[0]) eq.openItem(r.items[0].id); },
  });

  if (query.isLoading) return <View style={styles.pad}><Skeleton height={236} /><Skeleton height={90} /></View>;
  if (query.error || !query.data) return <ErrorState error={query.error ?? new Error("Ekipman bilgisi alınamadı.")} onRetry={() => query.refetch()} />;
  const data = query.data;
  const item = data.item;
  const canAssign = eq.perms.assign && item.can_edit;
  const canManage = eq.perms.manage && item.can_edit;
  const openAsg = data.assignments.filter((a) => a.status === "open");
  const available = item.tracking === "bulk" ? (item.available_quantity ?? 0) > 0 : item.status === "in_stock";
  const status = STATUS_META[item.status];
  const groupOf = (gid?: string | null, fallback = [] as typeof data.assignments) => (gid ? data.assignments.filter((x) => x.group_id === gid) : fallback);
  const flags = itemFlags(item);
  const category = item.category_path ? item.category_path.split(" › ").pop() : null;
  const statusColor = status.tone === "danger" ? STAGE_TONE.danger : status.tone === "warn" ? STAGE_TONE.warn : status.tone === "win" ? STAGE_TONE.win : STAGE_TONE.accent;
  const shareLabel = () => void Share.share({ message: labelsText([item]) });

  const counts: Record<Tab, number> = {
    info: 0, assign: data.assignments.length, res: data.reservations.filter((r) => r.status === "active").length, maint: data.maintenance.length, log: data.events.length,
  };

  const moreActions: SheetAction[] = [
    { label: "Etiketi paylaş", icon: "barcode-outline", onPress: shareLabel },
    { label: "Düzenle", icon: "create-outline", hidden: !canManage, onPress: () => eq.edit(item) },
    { label: "Kopyala", icon: "copy-outline", hidden: !canManage, onPress: () => duplicate.mutate() },
    {
      label: "Sil", icon: "trash-outline", danger: true, hidden: !canManage,
      onPress: async () => {
        const ok = await confirmAction({ title: "Ekipmanı sil", message: `${item.asset_tag} · ${item.name} kalıcı olarak silinsin mi? Zimmet, rezervasyon ve bakım kayıtları da silinir; hareket geçmişinde iz kalır. Kullanılmayan ekipman için "Emekli / hurda" durumu önerilir.`, confirmLabel: "Sil", destructive: true });
        if (ok) remove.mutate();
      },
    },
  ];

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl {...refreshControlProps(query.isRefetching, () => void query.refetch())} />}
    >
      <Reveal index={0}>
        <View style={styles.stage}>
          <LinearGradient colors={colors.gradientAdminStage} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
          <Aurora variant="stage" />
          <View style={styles.heroTop}>
            {item.photo_url ? (
              <Image source={{ uri: item.photo_url }} style={styles.photo} accessibilityIgnoresInvertColors />
            ) : (
              <View style={styles.heroIcon}>
                <Ionicons name={item.tracking === "bulk" ? "layers-outline" : status.icon} size={26} color={statusColor} />
              </View>
            )}
            <View style={styles.flex}>
              <Text style={styles.overline} numberOfLines={1} {...textScale.badge}>
                {upperTR(`${item.asset_tag}${category ? ` · ${category}` : ""}`)}
              </Text>
              <Text style={styles.name} numberOfLines={3} {...textScale.dense}>
                {item.name}
              </Text>
            </View>
          </View>
          <View style={styles.pills}>
            <View style={styles.pill}>
              <View style={[styles.dot, { backgroundColor: statusColor }]} />
              <Text style={styles.pillText} {...textScale.badge}>
                {status.label}
              </Text>
            </View>
            {item.condition ? (
              <View style={styles.pill}>
                <Text style={styles.pillText} {...textScale.badge}>
                  Kondisyon: {CONDITIONS[item.condition]}
                </Text>
              </View>
            ) : null}
            {item.location_path ? (
              <View style={styles.pill}>
                <Ionicons name="location-outline" size={12} color={colors.onDarkMuted} />
                <Text style={styles.pillText} numberOfLines={1} {...textScale.badge}>
                  {item.location_path}
                </Text>
              </View>
            ) : null}
          </View>
          <View style={styles.stats}>
            <HeroStat label="Güncel" value={eqMoney(item.book_value, item.currency)} />
            <HeroStat label="Alış" value={eqMoney(item.purchase_value, item.currency)} divided />
            <HeroStat
              label={item.tracking === "bulk" ? "Depoda" : "Kimde"}
              value={item.tracking === "bulk" ? `${eqNum(item.available_quantity)}/${eqQty(item)}` : openAsg[0] ? openAsg[0].holder_name : "Depoda"}
              color={openAsg[0]?.overdue ? STAGE_TONE.danger : undefined}
              divided
              wide
            />
            <HeroStat
              label="Bakım"
              value={item.maintenance?.next_at ? formatDate(item.maintenance.next_at, false) : "—"}
              color={item.maintenance?.state === "overdue" ? STAGE_TONE.danger : undefined}
              divided
            />
          </View>
        </View>
      </Reveal>

      {flags.length ? (
        <View style={styles.flags}>
          {flags.map((f) => (
            <Badge key={f.label} label={f.label} tone={f.tone} size="sm" />
          ))}
        </View>
      ) : null}

      <Reveal index={1}>
        <View style={styles.actions}>
          {canAssign && available ? <Button label="Zimmet ver" icon="person-add-outline" fullWidth onPress={() => eq.assign([item])} /> : null}
          {canAssign && openAsg.length === 1 ? <Button label="İade al" icon="arrow-undo-outline" fullWidth onPress={() => eq.returnA(openAsg[0])} /> : null}
          <View style={styles.qrow}>
            {canAssign ? <QuickBtn icon="calendar-outline" label="Rezerve" onPress={() => eq.reserve([item])} /> : null}
            {canAssign ? <QuickBtn icon="construct-outline" label="Bakım" onPress={() => eq.maintain(item)} /> : null}
            <QuickBtn icon="warning-outline" label="Arıza" danger onPress={() => eq.fault(item)} />
            <QuickBtn icon="barcode-outline" label="Etiket" onPress={shareLabel} />
            {canManage ? <QuickBtn icon="create-outline" label="Düzenle" onPress={() => eq.edit(item)} /> : null}
            <QuickBtn icon="ellipsis-horizontal" label="Diğer" onPress={() => setMore(true)} />
          </View>
        </View>
      </Reveal>
      {!item.can_edit ? <Text style={styles.hint} {...textScale.dense}>Bu ekipman başka bir ilin ya da genel envanterin kaydı; yalnız görüntüleyebilir ve arıza bildirebilirsiniz.</Text> : null}

      {openAsg.map((a) => (
        <RecordCard
          key={a.id}
          title={`${a.holder_name}${item.tracking === "bulk" ? ` · ${eqNum(a.quantity)} ${item.unit ?? ""}` : ""}`}
          subtitle={`${a.kind_label ?? ""} · ${formatDate(a.start_at, false)}${a.due_at ? ` → ${formatDate(a.due_at, false)}` : " · süresiz"}${a.holder_phone ? ` · ${a.holder_phone}` : ""}`}
          icon={a.kind === "checkout" ? "exit-outline" : "person-outline"}
          iconTone={a.overdue ? "danger" : "brand"}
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
        distribute="auto"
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
        data.events.length ? <Timeline events={data.events} /> : <EmptyState icon="time-outline" title="Hareket yok" body="Zimmet, iade, bakım ve durum değişiklikleri burada zaman çizelgesi olarak görünür." variant="inline" />
      ) : null}

      <ActionSheet visible={more} onClose={() => setMore(false)} title={`${item.asset_tag} · ${item.name}`} actions={moreActions} />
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
      {item.effective_life_years ? (
        <View style={styles.valueCard}>
          <View style={styles.valueRow}>
            <Text style={styles.valueTitle} {...textScale.dense}>
              Amortisman · {eqNum(item.effective_life_years)} yıl ömür
            </Text>
            <Text style={[styles.valuePct, item.fully_depreciated ? { color: colors.warn } : null]} {...textScale.badge}>
              %{eqNum(ratio)}
            </Text>
          </View>
          <GrowBar ratio={ratio / 100} color={item.fully_depreciated ? colors.warn : colors.brand} height={10} replayKey={`dep-${item.id}-${ratio}`} />
          <Text style={styles.hint} {...textScale.dense}>
            {item.fully_depreciated ? "Tam amortismana uğradı." : "Doğrusal amortismanla güncel değer hesaplanır."}
          </Text>
        </View>
      ) : (
        <Text style={styles.hint} {...textScale.dense}>Amortisman ömrü girilmemiş; güncel değer alış fiyatına eşit.</Text>
      )}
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
      <Panel title="Etiket barkodu">
        <EqBarcode value={item.asset_tag} />
      </Panel>
      <Text style={styles.hint} {...textScale.dense}>Eklendi {formatDateTime(item.created_at)} · son değişiklik {formatDateTime(item.updated_at)}</Text>
    </>
  );
}

const styles = StyleSheet.create({
  pad: { margin: layout.screenPadding, gap: space.md },
  flex: { flex: 1, minWidth: 0, gap: space.xs },
  scroll: { ...frame.page, paddingHorizontal: layout.screenPadding, paddingTop: space.md, paddingBottom: space.giant * 2, gap: space.md },
  stage: { borderRadius: radius.xxl, overflow: "hidden", backgroundColor: colors.adminBar, padding: space.lg, gap: space.md, borderWidth: hairline, borderColor: colors.inkTileBorder },
  heroTop: { flexDirection: "row", alignItems: "center", gap: space.md },
  heroIcon: { width: 56, height: 56, borderRadius: radius.lg, alignItems: "center", justifyContent: "center", backgroundColor: colors.inkPill, borderWidth: hairline, borderColor: colors.inkPillBorder },
  photo: { width: 56, height: 56, borderRadius: radius.lg, backgroundColor: colors.inkPill },
  overline: { ...type.overline, color: colors.onDarkMuted },
  name: { ...type.h1, color: colors.onDark },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  pill: { flexDirection: "row", alignItems: "center", gap: space.xs, maxWidth: "100%", paddingHorizontal: space.md, minHeight: 28, borderRadius: radius.pill, backgroundColor: colors.inkPill, borderWidth: hairline, borderColor: colors.inkPillBorder },
  dot: { width: 8, height: 8, borderRadius: radius.pill },
  pillText: { ...type.labelSm, color: colors.onDark, flexShrink: 1 },
  stats: { flexDirection: "row", borderRadius: radius.lg, backgroundColor: colors.inkTile, borderWidth: hairline, borderColor: colors.inkTileBorder },
  stat: { flex: 1, alignItems: "center", gap: space.xxs, paddingVertical: space.md, paddingHorizontal: space.xs, minHeight: 64, justifyContent: "center" },
  statWide: { flex: 1.6 },
  statDivided: { borderLeftWidth: hairline, borderLeftColor: colors.inkTileBorder },
  statValue: { ...type.tableNumStrong, color: colors.onDark },
  statLabel: { ...type.nano, color: colors.onDarkMuted },
  flags: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  actions: { gap: space.sm },
  qrow: { flexDirection: "row", gap: space.xs },
  qbtn: { flex: 1, minHeight: 64, alignItems: "center", justifyContent: "center", gap: space.xs },
  qicon: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: APP.accentSoft },
  qlabel: { ...type.labelXs, color: colors.textSecondary },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, paddingTop: space.xs },
  hint: { ...type.caption, color: colors.textTertiary },
  valueCard: { gap: space.sm, padding: space.lg, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  valueRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md },
  valueTitle: { ...type.h4, color: colors.textPrimary, flex: 1 },
  valuePct: { ...type.metricSm, color: colors.textPrimary },
});
