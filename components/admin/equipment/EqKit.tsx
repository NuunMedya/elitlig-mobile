/**
 * EKİPMAN ARACI ORTAK PARÇALAR — sağlayıcı (formlar tek yerde açılır),
 * satır kartı, uyarı rozetleri ve zimmet tutanağı metni.
 *
 * NEDEN SAĞLAYICI: envanter, zimmet, bakım ve kart ekranlarının hepsi aynı
 * formları (zimmetle, iade al, rezerve et, bakım, arıza) açar. Formlar bir
 * kez burada kurulur; ekranlar `useEq()` ile yalnız "aç" der.
 */

import { useRouter } from "expo-router";
import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { Share } from "react-native";

import { RecordCard, type BadgeSpec } from "@/components/admin";
import { CONDITIONS, CONDITION_TONES, STATUS_META, daysLabel, eqMoney, eqNum, eqQty, type EqAssignment, type EqItem, type EqMaintenance, type EqMeta, type EqPermissions, type EqReservation } from "@/lib/api/admin/equipment";
import { formatDateTime } from "@/lib/admin/format";

import { AssignSheet, ExtendSheet, FaultSheet, ItemFormSheet, MaintenanceSheet, ReserveSheet, ReturnSheet } from "./EqSheets";

export const EQ_APP = "ekipman" as const;
export const EQ_ROUTE = "/yonetim/araclar/ekipman";

export interface EqApi {
  meta: EqMeta;
  perms: EqPermissions;
  openItem: (id: number) => void;
  edit: (item: EqItem | null) => void;
  assign: (items: EqItem[], kind?: "assignment" | "checkout") => void;
  returnA: (assignment: EqAssignment) => void;
  extend: (assignment: EqAssignment) => void;
  reserve: (items: Pick<EqItem, "id" | "name" | "asset_tag" | "tracking" | "unit">[], reservation?: EqReservation | null) => void;
  maintain: (item: Pick<EqItem, "id" | "name" | "asset_tag">, record?: EqMaintenance | null, closing?: boolean) => void;
  fault: (item: Pick<EqItem, "id" | "name" | "asset_tag">) => void;
  receipt: (assignments: EqAssignment[]) => void;
  go: (section: string) => void;
  goInventory: (filter: Record<string, unknown>) => void;
}

const Ctx = createContext<EqApi | null>(null);
export const useEq = (): EqApi => {
  const value = useContext(Ctx);
  if (!value) throw new Error("useEq yalnız EqProvider içinde kullanılır.");
  return value;
};

/** Zimmet tutanağı: web'deki yazdırılan form telefonda paylaşılabilir metin olur. */
export function receiptText(assignments: EqAssignment[]): string {
  const first = assignments[0];
  if (!first) return "";
  const title = first.kind === "checkout" ? "ÇIKIŞ / TESLİM FORMU" : "ZİMMET TUTANAĞI";
  const total = assignments.reduce((sum, a) => sum + (a.item_tracking === "bulk" ? Number(a.quantity ?? 0) : 1), 0);
  const lines = assignments.map(
    (a, i) => `${i + 1}. ${a.asset_tag} · ${a.item_name}${a.item_tracking === "bulk" ? ` · ${eqNum(a.quantity)} ${a.item_unit ?? "adet"}` : ""}${a.condition_out ? ` · ${CONDITIONS[a.condition_out]}` : ""}${a.note_out ? ` (${a.note_out})` : ""}`
  );
  return [
    `${title} — Elitlig`,
    `Teslim alan: ${first.holder_name}${first.holder_phone ? ` (${first.holder_phone})` : ""}`,
    `Teslim tarihi: ${formatDateTime(first.start_at)}`,
    `Beklenen iade: ${first.due_at ? formatDateTime(first.due_at) : "Süresiz"}`,
    ...(first.purpose ? [`Amaç: ${first.purpose}`] : []),
    "",
    ...lines,
    "",
    `Toplam ${assignments.length} kalem (${total} adet)`,
    "Yukarıdaki ekipmanı eksiksiz ve belirtilen kondisyonda teslim aldım; belirtilen tarihte iade edeceğimi, kayıp ya da özensiz kullanımda sorumluluğun bende olduğunu kabul ederim.",
  ].join("\n");
}

export function EqProvider({ meta, children, apiRef, onGo, onGoInventory }: { meta: EqMeta; children: React.ReactNode; apiRef?: React.MutableRefObject<EqApi | null>; onGo?: (section: string) => void; onGoInventory?: (filter: Record<string, unknown>) => void }) {
  const router = useRouter();
  type Sheet =
    | { type: "form"; item: EqItem | null }
    | { type: "assign"; items: EqItem[]; kind: "assignment" | "checkout" }
    | { type: "return"; assignment: EqAssignment }
    | { type: "extend"; assignment: EqAssignment }
    | { type: "reserve"; items: Pick<EqItem, "id" | "name" | "asset_tag" | "tracking" | "unit">[]; reservation: EqReservation | null }
    | { type: "maint"; item: Pick<EqItem, "id" | "name" | "asset_tag">; record: EqMaintenance | null; closing: boolean }
    | { type: "fault"; item: Pick<EqItem, "id" | "name" | "asset_tag"> };
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [last, setLast] = useState<Sheet | null>(null);
  const show = useCallback((next: Sheet) => {
    setLast(next);
    setSheet(next);
  }, []);
  const close = useCallback(() => setSheet(null), []);

  const api = useMemo<EqApi>(
    () => ({
      meta,
      perms: meta.permissions,
      openItem: (id) => router.push({ pathname: `${EQ_ROUTE}/kalem/[id]`, params: { id: String(id) } } as never),
      edit: (item) => show({ type: "form", item }),
      assign: (items, kind = "assignment") => show({ type: "assign", items, kind }),
      returnA: (assignment) => show({ type: "return", assignment }),
      extend: (assignment) => show({ type: "extend", assignment }),
      reserve: (items, reservation = null) => show({ type: "reserve", items, reservation }),
      maintain: (item, record = null, closing = false) => show({ type: "maint", item, record, closing }),
      fault: (item) => show({ type: "fault", item }),
      receipt: (assignments) => void Share.share({ title: "Zimmet tutanağı", message: receiptText(assignments) }),
      go: (section) => onGo?.(section),
      goInventory: (filter) => onGoInventory?.(filter),
    }),
    [meta, router, show, onGo, onGoInventory]
  );

  if (apiRef) apiRef.current = api;

  // Kapanış animasyonu sırasında içerik kaybolmasın: son sayfa tipi korunur.
  const cur = sheet ?? last;
  const open = (type: Sheet["type"]) => Boolean(sheet && sheet.type === type);
  return (
    <Ctx.Provider value={api}>
      {children}
      <ItemFormSheet visible={open("form")} onClose={close} item={cur?.type === "form" ? cur.item : null} meta={meta} />
      <AssignSheet
        visible={open("assign")}
        onClose={close}
        items={cur?.type === "assign" ? cur.items : []}
        defaultKind={cur?.type === "assign" ? cur.kind : "assignment"}
        onDone={(done) => done.length && api.receipt(done)}
      />
      <ReturnSheet visible={open("return")} onClose={close} assignment={cur?.type === "return" ? cur.assignment : null} meta={meta} />
      <ExtendSheet visible={open("extend")} onClose={close} assignment={cur?.type === "extend" ? cur.assignment : null} />
      <ReserveSheet visible={open("reserve")} onClose={close} items={cur?.type === "reserve" ? cur.items : []} reservation={cur?.type === "reserve" ? cur.reservation : null} />
      <MaintenanceSheet
        visible={open("maint")}
        onClose={close}
        item={cur?.type === "maint" ? cur.item : null}
        record={cur?.type === "maint" ? cur.record : null}
        closing={cur?.type === "maint" ? cur.closing : false}
      />
      <FaultSheet visible={open("fault")} onClose={close} item={cur?.type === "fault" ? cur.item : null} />
    </Ctx.Provider>
  );
}

/** Kart ve satırdaki uyarı rozetleri (web ItemFlags). */
export function itemFlags(item: EqItem): BadgeSpec[] {
  const flags: BadgeSpec[] = [];
  if (item.holder?.overdue) flags.push({ label: "İade gecikti", tone: "danger" });
  if (item.low_stock) flags.push({ label: "Düşük stok", tone: "warn" });
  if (item.maintenance?.state === "overdue") flags.push({ label: "Bakım gecikti", tone: "danger" });
  else if (item.maintenance?.state === "due_soon") flags.push({ label: `Bakım ${item.maintenance.days_left} gün`, tone: "warn" });
  if (item.warranty?.state === "soon") flags.push({ label: "Garanti bitiyor", tone: "warn" });
  if (item.insurance?.state === "expired") flags.push({ label: "Sigorta bitti", tone: "danger" });
  else if (item.insurance?.state === "soon") flags.push({ label: "Sigorta bitiyor", tone: "warn" });
  if (item.next_reservation) flags.push({ label: "Rezerve", tone: "info" });
  return flags;
}

export function holderText(item: EqItem): string | null {
  if (item.holder) return `${item.holder.name}${item.holder.due_at ? ` · iade ${formatDateTime(item.holder.due_at).slice(0, 10)}` : ""}`;
  if (item.holders?.length) return item.holders.slice(0, 2).map((h) => `${h.name} (${eqNum(h.quantity)})`).join(", ") + (item.holders.length > 2 ? ` +${item.holders.length - 2}` : "");
  return null;
}

export function ItemCard({ item, onPress, onLongPress, selected }: { item: EqItem; onPress: () => void; onLongPress?: () => void; selected?: boolean }) {
  const status = STATUS_META[item.status];
  const holder = holderText(item);
  const meta = [item.category_path, item.location_path].filter(Boolean).join(" · ");
  return (
    <RecordCard
      title={item.name}
      subtitle={`${item.asset_tag}${item.serial_no ? ` · SN ${item.serial_no}` : ""}${holder ? ` · ${holder}` : ""}`}
      meta={meta || null}
      icon={selected ? "checkmark-circle" : item.tracking === "bulk" ? "layers-outline" : status.icon}
      iconTone={selected ? "brand" : status.tone}
      badges={[
        { label: status.label, tone: status.tone },
        item.condition ? { label: CONDITIONS[item.condition], tone: CONDITION_TONES[item.condition] } : null,
        ...itemFlags(item),
      ]}
      value={item.tracking === "bulk" ? `${eqNum(item.available_quantity)} / ${eqQty(item)}` : item.book_value != null ? eqMoney(item.book_value, item.currency) : null}
      onPress={onPress}
      onLongPress={onLongPress}
    />
  );
}

export const dueText = (days: number | null | undefined) => daysLabel(days);
