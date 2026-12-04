/**
 * EKİPMAN FORMLARI (web equipment/dialogs.js) — telefonda alttan açılan
 * FormSheet'ler: kart, zimmet / çıkış, iade, iade tarihi, rezervasyon,
 * bakım, arıza, toplu değer ve etiket girişi. Sunucu çakışma bildirirse
 * (RESERVATION_CONFLICT) çakışmalar listelenir ve "yine de" ile devam edilir.
 */

import { useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useMemo } from "react";

import { confirmAction, FormSheet, type FieldDef, type FormValues, type Option } from "@/components/admin";
import { useToast } from "@/components/ui";
import {
  CONDITIONS, LOCATION_KINDS, MAINTENANCE_KINDS, MANUAL_STATUSES, STATUS_META, UNITS, addEqMaintenance, assignEq, createEqCategory,
  createEqItem, createEqLocation, eqKeys, getEqLinks, listEqItems, localDay, localInput, parseAmount, reportEqFault, reserveEq, returnEqAssignment, searchEqPeople,
  toIso, updateEqAssignment, updateEqCategory, updateEqItem, updateEqLocation, updateEqMaintenance, updateEqReservation, type EqAssignment, type EqConflict, type EqItem,
  type EqMaintenance, type EqMeta, type EqReservation,
} from "@/lib/api/admin/equipment";
import { ApiError } from "@/lib/http";

const conditionOptions: Option<string>[] = Object.entries(CONDITIONS).map(([value, label]) => ({ value, label }));

/** Mutasyondan sonra tüm ekipman sorgularını tazeler. */
export function useEqRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: eqKeys.all });
}

const conflictsOf = (error: unknown): EqConflict[] | null => {
  if (error instanceof ApiError && error.code === "RESERVATION_CONFLICT") {
    const detail = error.detail as { details?: { conflicts?: EqConflict[] } } | undefined;
    return detail?.details?.conflicts ?? [];
  }
  return null;
};

const conflictText = (list: EqConflict[]) =>
  list
    .slice(0, 8)
    .map((c) => `${c.asset_tag ? `${c.asset_tag} · ` : ""}${c.item_name ? `${c.item_name}: ` : ""}${c.label}`)
    .join("\n");

/** Çakışmada kullanıcıya sorar; onay verirse `retry` çağrılır. */
async function resolveConflict(error: unknown, retry: () => Promise<unknown>): Promise<unknown> {
  const list = conflictsOf(error);
  if (!list) throw error;
  const go = await confirmAction({ title: "Çakışma var", message: `${conflictText(list)}\n\nYine de devam edilsin mi?`, confirmLabel: "Yine de devam et", destructive: true });
  if (!go) throw new Error("Çakışma nedeniyle işlem yapılmadı.");
  return retry();
}

/* ───────────────────────── etiket / barkod girişi ───────────────────────── */

export function TagSheet({ visible, onClose, onSubmit }: { visible: boolean; onClose: () => void; onSubmit: (code: string) => Promise<unknown> | unknown }) {
  const fields: FieldDef[] = [
    { key: "code", label: "Etiket no, barkod ya da seri no", kind: "text", required: true, placeholder: "ör. EQ-0042", icon: "barcode-outline" },
  ];
  return (
    <FormSheet
      visible={visible}
      onClose={onClose}
      title="Etiket / barkod ile aç"
      intro="Ekipmanın üzerindeki etiket numarasını (EQ-0042), barkodu ya da seri numarasını yazın. Etiketteki bağlantı da doğrudan kartı açar."
      fields={fields}
      initial={{ code: "" }}
      submitLabel="Kartı aç"
      snap="content"
      onSubmit={(v) => onSubmit(String(v.code).trim())}
    />
  );
}

/* ───────────────────────────── ekipman kartı ───────────────────────────── */

const ITEM_KEYS = [
  "name", "category_id", "asset_tag", "brand", "model", "serial_no", "barcode", "tracking", "quantity", "unit", "min_quantity", "status", "condition", "location_id",
  "parent_id", "photo_url", "purchase_date", "purchase_price", "currency", "supplier", "invoice_no", "warranty_until", "life_years", "salvage_value",
  "insurance_policy", "insurance_company", "insurance_until", "maintenance_days", "last_maintenance_at", "next_maintenance_at", "tags", "notes",
] as const;

function itemInitial(item: EqItem | null): FormValues {
  const blank: FormValues = Object.fromEntries(ITEM_KEYS.map((k) => [k, ""]));
  Object.assign(blank, { tracking: "unit", quantity: "1", unit: "adet", status: "in_stock", condition: "good", currency: "TRY" });
  if (!item) return blank;
  const src = item as unknown as Record<string, unknown>;
  const next: FormValues = { ...blank };
  for (const k of ITEM_KEYS) {
    const v = src[k];
    if (v != null) next[k] = typeof v === "number" ? String(v).replace(".", ",") : v;
  }
  next.quantity = String(item.quantity ?? 1);
  next.tags = (item.tags ?? []).join(", ");
  next.maintenance_days = item.maintenance?.interval_days != null ? String(item.maintenance.interval_days) : "";
  next.next_maintenance_at = item.maintenance?.next_at ?? "";
  next.category_id = item.category_id ?? "";
  next.location_id = item.location_id ?? "";
  next.parent_id = item.parent_id ?? "";
  return next;
}

export function ItemFormSheet({ visible, onClose, item, meta }: { visible: boolean; onClose: () => void; item: EqItem | null; meta: EqMeta }) {
  const refresh = useEqRefresh();
  const toast = useToast();
  const editing = Boolean(item?.id);
  const locked = editing && item && ["assigned", "in_use"].includes(item.status);
  const bulk = (v: FormValues) => v.tracking === "bulk";
  const fields: FieldDef[] = [
    { key: "name", label: "Ekipman adı", kind: "text", required: true, placeholder: "ör. Sony PXW-Z190 kamera, Maç topu", group: "Temel bilgiler" },
    { key: "category_id", label: "Kategori", kind: "select", clearable: true, options: meta.categories.map((c) => ({ value: c.id, label: c.path })) },
    { key: "asset_tag", label: "Etiket / demirbaş no", kind: "text", placeholder: "Otomatik (EQ-0042)", hint: editing ? undefined : "Boş bırakılırsa otomatik verilir." },
    { key: "brand", label: "Marka", kind: "text" },
    { key: "model", label: "Model", kind: "text" },
    { key: "serial_no", label: "Seri no", kind: "text" },
    { key: "barcode", label: "Barkod", kind: "text" },
    { key: "tracking", label: "Takip türü", kind: "segment", disabled: editing, options: [{ value: "unit", label: "Tek tek" }, { value: "bulk", label: "Adetli stok" }], group: "Miktar ve konum" },
    { key: "quantity", label: "Miktar", kind: "number", hidden: (v) => !bulk(v) },
    { key: "unit", label: "Birim", kind: "select", options: UNITS.map((u) => ({ value: u, label: u })), hidden: (v) => !bulk(v) },
    { key: "min_quantity", label: "Minimum stok", kind: "number", hidden: (v) => !bulk(v), hint: "Altına inince \"düşük stok\" uyarısı verilir." },
    { key: "location_id", label: "Konum", kind: "select", clearable: true, options: meta.locations.filter((l) => l.active !== false).map((l) => ({ value: l.id, label: l.path })) },
    {
      key: "status", label: "Durum", kind: "select", disabled: Boolean(locked), hint: locked ? "Zimmet / çıkış durumu iade alınınca değişir." : undefined,
      options: MANUAL_STATUSES.map((s) => ({ value: s, label: STATUS_META[s].label })),
    },
    { key: "condition", label: "Kondisyon", kind: "select", options: conditionOptions },
    {
      key: "parent_id", label: "Bağlı olduğu ana ekipman", kind: "select", clearable: true, queryKey: ["eq", "parents"],
      hint: "Kit / aksesuar ilişkisi (ör. kamera çantası → kamera).",
      loadOptions: async (q) => (await listEqItems({ q, tracking: "unit", page_size: 30 })).items.filter((i) => !i.parent_id && i.id !== item?.id).map((i) => ({ value: i.id, label: `${i.asset_tag} · ${i.name}` })),
      valueLabel: () => (item?.parent_id ? `#${item.parent_id}` : null),
    },
    { key: "photo_url", label: "Fotoğraf bağlantısı", kind: "url", placeholder: "https://…" },
    { key: "purchase_date", label: "Alış tarihi", kind: "date", clearable: true, group: "Satın alma ve değer" },
    { key: "purchase_price", label: "Alış fiyatı (birim başına)", kind: "money" },
    { key: "currency", label: "Para birimi", kind: "select", options: ["TRY", "USD", "EUR"].map((c) => ({ value: c, label: c })) },
    { key: "supplier", label: "Tedarikçi", kind: "text" },
    { key: "invoice_no", label: "Fatura no", kind: "text" },
    { key: "warranty_until", label: "Garanti bitişi", kind: "date", clearable: true },
    { key: "life_years", label: "Amortisman ömrü (yıl)", kind: "number", hint: "Boşsa kategorinin ömrü kullanılır." },
    { key: "salvage_value", label: "Hurda değeri", kind: "money" },
    { key: "insurance_policy", label: "Sigorta poliçe no", kind: "text", group: "Sigorta ve bakım" },
    { key: "insurance_company", label: "Sigorta şirketi", kind: "text" },
    { key: "insurance_until", label: "Sigorta bitişi", kind: "date", clearable: true },
    { key: "maintenance_days", label: "Bakım aralığı (gün)", kind: "number" },
    { key: "last_maintenance_at", label: "Son bakım", kind: "date", clearable: true },
    { key: "next_maintenance_at", label: "Sonraki bakım", kind: "date", clearable: true },
    { key: "tags", label: "Etiketler", kind: "text", placeholder: "virgülle ayırın", group: "Notlar" },
    { key: "notes", label: "Notlar", kind: "multiline", placeholder: "Aksesuarlar, kullanım notu, eksikler…" },
  ];

  return (
    <FormSheet
      visible={visible}
      onClose={onClose}
      title={editing && item ? `${item.asset_tag} · Düzenle` : "Yeni ekipman"}
      fields={fields}
      initial={itemInitial(item)}
      submitLabel={editing ? "Kaydet" : "Ekle"}
      onSubmit={async (v) => {
        const payload: Record<string, unknown> = {
          ...v,
          category_id: v.category_id || null,
          location_id: v.location_id || null,
          parent_id: v.parent_id || null,
          quantity: v.tracking === "bulk" ? v.quantity : 1,
        };
        if (editing && item) {
          delete payload.status;
          if ((MANUAL_STATUSES as string[]).includes(String(v.status)) && v.status !== item.status) payload.status = v.status;
          const { item: saved } = await updateEqItem(item.id, payload);
          toast.show({ message: `${saved?.asset_tag ?? item.asset_tag} kaydedildi.`, tone: "success" });
        } else {
          const { item: saved } = await createEqItem(payload);
          toast.show({ message: `${saved.asset_tag} eklendi.`, tone: "success" });
        }
        await refresh();
      }}
    />
  );
}

/* ───────────────────────────── zimmet / çıkış ───────────────────────────── */

const peopleCache = new Map<string, { id: number; type: "user" | "staff"; name: string; phone?: string | null }>();

export function AssignSheet({ visible, onClose, items, defaultKind = "assignment", onDone }: { visible: boolean; onClose: () => void; items: EqItem[]; defaultKind?: "assignment" | "checkout"; onDone?: (assignments: EqAssignment[]) => void }) {
  const refresh = useEqRefresh();
  const toast = useToast();
  const links = useQuery({ queryKey: [...eqKeys.all, "links"], queryFn: getEqLinks, enabled: visible, staleTime: 60_000 });
  const bulkItems = items.filter((i) => i.tracking === "bulk");
  const fields: FieldDef[] = useMemo(
    () => [
      { key: "kind", label: "Teslim türü", kind: "segment", options: [{ value: "assignment", label: "Zimmet" }, { value: "checkout", label: "Çıkış (etkinlik)" }], group: "Teslim" },
      {
        key: "person", label: "Teslim alan", kind: "select", clearable: true, queryKey: ["eq", "people"],
        hint: "Yönetim ekibi ya da personel; listede yoksa aşağıya serbest ad yazın.",
        loadOptions: async (q) => {
          const people = await searchEqPeople(q);
          people.forEach((p) => peopleCache.set(p.key, p));
          return people.map((p) => ({ value: p.key, label: p.name, hint: p.subtitle }));
        },
        valueLabel: (v) => peopleCache.get(String(v.person))?.name ?? null,
      },
      { key: "free_name", label: "Serbest ad (listede yoksa)", kind: "text", hidden: (v) => Boolean(v.person) },
      { key: "phone", label: "Telefon", kind: "phone" },
      { key: "start_at", label: "Teslim tarihi", kind: "datetime" },
      { key: "due_at", label: "Beklenen iade / dönüş", kind: "datetime", clearable: true, hint: "Çıkışta zorunlu; zimmette boşsa süresiz." },
      { key: "condition", label: "Teslim kondisyonu", kind: "select", clearable: true, options: conditionOptions, hint: "Boşsa karttaki kondisyon." },
      ...bulkItems.map<FieldDef>((i) => ({ key: `qty_${i.id}`, label: `Miktar · ${i.name} (depoda ${i.available_quantity ?? 0} ${i.unit ?? ""})`, kind: "number" })),
      { key: "purpose", label: "Amaç / etkinlik", kind: "text", placeholder: "ör. Final maçı yayını", group: "Bağlantı" },
      { key: "project_id", label: "Proje", kind: "select", clearable: true, options: (links.data?.projects ?? []).map((p) => ({ value: p.id, label: p.name })) },
      { key: "match_id", label: "Maç", kind: "select", clearable: true, options: (links.data?.matches ?? []).map((m) => ({ value: m.id, label: `${m.date} ${m.time} · ${m.label}` })) },
      { key: "note", label: "Teslim notu", kind: "multiline", placeholder: "Çantası, şarj aleti ve 2 batarya ile teslim edildi…" },
    ],
    [bulkItems, links.data]
  );
  const initial: FormValues = useMemo(
    () => ({
      kind: defaultKind, person: null, free_name: "", phone: "", start_at: localInput(new Date()), due_at: "", condition: "", purpose: "", note: "", project_id: null, match_id: null,
      ...Object.fromEntries(bulkItems.map((i) => [`qty_${i.id}`, "1"])),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [visible, defaultKind]
  );

  return (
    <FormSheet
      visible={visible}
      onClose={onClose}
      title={defaultKind === "checkout" ? "Çıkış yap" : "Zimmetle / çıkış"}
      intro={items.map((i) => `${i.asset_tag} · ${i.name}`).join("\n")}
      fields={fields}
      initial={initial}
      submitLabel="Teslim et"
      onSubmit={async (v) => {
        const person = v.person ? peopleCache.get(String(v.person)) : null;
        const freeName = String(v.free_name ?? "").trim();
        if (!person && !freeName) throw new Error("Teslim alan kişiyi seçin ya da adını yazın.");
        if (v.kind === "checkout" && !v.due_at) throw new Error("Çıkış için dönüş tarihini girin.");
        const phone = String(v.phone ?? "") || undefined;
        const holder = person
          ? person.type === "user" ? { holder_type: "user", holder_user_id: person.id, holder_phone: phone } : { holder_type: "staff", holder_staff_id: person.id, holder_phone: phone }
          : { holder_type: "other", holder_name: freeName, holder_phone: phone };
        const send = (allow: boolean) =>
          assignEq({
            item_ids: items.map((i) => i.id), kind: v.kind, ...holder, start_at: toIso(v.start_at) ?? undefined, due_at: toIso(v.due_at), condition: v.condition || undefined,
            purpose: v.purpose, note: v.note, project_id: v.project_id || null, match_id: v.match_id || null,
            quantities: Object.fromEntries(bulkItems.map((i) => [i.id, parseAmount(v[`qty_${i.id}`])])), include_children: true, allow_conflict: allow,
          });
        const result = (await send(false).catch((e) => resolveConflict(e, () => send(true)))) as { items?: EqAssignment[] };
        toast.show({ message: `${result?.items?.length ?? items.length} kalem teslim edildi.`, tone: "success" });
        await refresh();
        onDone?.(result?.items ?? []);
      }}
    />
  );
}

/* ──────────────────────────────── iade ──────────────────────────────── */

export function ReturnSheet({ visible, onClose, assignment, meta }: { visible: boolean; onClose: () => void; assignment: EqAssignment | null; meta: EqMeta }) {
  const refresh = useEqRefresh();
  const toast = useToast();
  const bulk = assignment?.item_tracking === "bulk";
  const fields: FieldDef[] = [
    { key: "status", label: "Sonuç", kind: "segment", options: [{ value: "returned", label: "İade alındı" }, { value: "lost", label: "Kayıp" }] },
    { key: "condition", label: "İade kondisyonu", kind: "select", options: conditionOptions, hidden: (v) => v.status === "lost" },
    { key: "quantity", label: "İade miktarı", kind: "number", hidden: () => !bulk },
    {
      key: "to_status", label: "İade sonrası durum", kind: "select", hidden: (v) => bulk || v.status === "lost",
      options: MANUAL_STATUSES.filter((s) => s !== "lost" && s !== "retired").map((s) => ({ value: s, label: STATUS_META[s].label })),
    },
    { key: "location_id", label: "Konum", kind: "select", clearable: true, options: meta.locations.filter((l) => l.active !== false).map((l) => ({ value: l.id, label: l.path })), hidden: (v) => v.status === "lost" },
    { key: "note", label: "İade notu", kind: "multiline", placeholder: "Eksik, hasar ya da açıklama" },
  ];
  return (
    <FormSheet
      visible={visible && Boolean(assignment)}
      onClose={onClose}
      title="İade al"
      intro={assignment ? `${assignment.asset_tag} · ${assignment.item_name}\n${assignment.holder_name}` : undefined}
      fields={fields}
      initial={{ status: "returned", condition: assignment?.condition_out ?? "good", quantity: bulk ? String(assignment?.quantity ?? 1) : "", to_status: "in_stock", location_id: null, note: "" }}
      submitLabel="Kaydet"
      onSubmit={async (v) => {
        if (!assignment) return;
        await returnEqAssignment(assignment.id, {
          status: v.status, condition: v.condition, note: v.note, quantity: bulk ? parseAmount(v.quantity) : undefined, location_id: v.location_id || undefined, to_status: bulk ? undefined : v.to_status,
        });
        toast.show({ message: v.status === "lost" ? "Kayıp olarak işlendi." : "İade kaydedildi.", tone: "success" });
        await refresh();
      }}
    />
  );
}

export function ExtendSheet({ visible, onClose, assignment }: { visible: boolean; onClose: () => void; assignment: EqAssignment | null }) {
  const refresh = useEqRefresh();
  const toast = useToast();
  return (
    <FormSheet
      visible={visible && Boolean(assignment)}
      onClose={onClose}
      title="İade tarihini değiştir"
      intro={assignment ? `${assignment.asset_tag} · ${assignment.item_name} · ${assignment.holder_name}` : undefined}
      fields={[{ key: "due_at", label: "Beklenen iade", kind: "datetime", clearable: true, hint: "Boş bırakırsanız süresiz olur." }]}
      initial={{ due_at: localInput(assignment?.due_at) }}
      snap="content"
      onSubmit={async (v) => {
        if (!assignment) return;
        await updateEqAssignment(assignment.id, { due_at: toIso(v.due_at) });
        toast.show({ message: "İade tarihi güncellendi.", tone: "success" });
        await refresh();
      }}
    />
  );
}

/* ───────────────────────────── rezervasyon ───────────────────────────── */

export function ReserveSheet({ visible, onClose, items, reservation = null }: { visible: boolean; onClose: () => void; items: Pick<EqItem, "id" | "name" | "asset_tag" | "tracking" | "unit">[]; reservation?: EqReservation | null }) {
  const refresh = useEqRefresh();
  const toast = useToast();
  const editing = Boolean(reservation?.id);
  const links = useQuery({ queryKey: [...eqKeys.all, "links"], queryFn: getEqLinks, enabled: visible, staleTime: 60_000 });
  const bulkItems = items.filter((i) => i.tracking === "bulk");
  const initial: FormValues = useMemo(() => {
    const tomorrow = new Date(Date.now() + 86_400_000);
    tomorrow.setHours(9, 0, 0, 0);
    return {
      title: reservation?.title ?? "", start_at: localInput(reservation?.start_at ?? tomorrow), end_at: localInput(reservation?.end_at ?? new Date(tomorrow.getTime() + 10 * 3_600_000)),
      holder_name: reservation?.holder_name ?? "", note: reservation?.note ?? "", project_id: reservation?.project_id ?? null, match_id: reservation?.match_id ?? null,
      ...Object.fromEntries(bulkItems.map((i) => [`qty_${i.id}`, String(reservation?.quantity ?? 1)])),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, reservation?.id]);
  const fields: FieldDef[] = [
    { key: "title", label: "Etkinlik / amaç", kind: "text", required: true, placeholder: "ör. Ankara Süper Lig finali yayını" },
    { key: "start_at", label: "Başlangıç", kind: "datetime", required: true },
    { key: "end_at", label: "Bitiş", kind: "datetime", required: true },
    ...bulkItems.map<FieldDef>((i) => ({ key: `qty_${i.id}`, label: `Miktar · ${i.name}`, kind: "number" })),
    { key: "project_id", label: "Proje", kind: "select", clearable: true, options: (links.data?.projects ?? []).map((p) => ({ value: p.id, label: p.name })) },
    { key: "match_id", label: "Maç", kind: "select", clearable: true, options: (links.data?.matches ?? []).map((m) => ({ value: m.id, label: `${m.date} ${m.time} · ${m.label}` })) },
    { key: "holder_name", label: "Sorumlu / teslim alacak", kind: "text" },
    { key: "note", label: "Not", kind: "text" },
  ];
  return (
    <FormSheet
      visible={visible}
      onClose={onClose}
      title={editing ? "Rezervasyonu düzenle" : "Rezerve et"}
      intro={items.map((i) => `${i.asset_tag} · ${i.name}`).join("\n")}
      fields={fields}
      initial={initial}
      onSubmit={async (v) => {
        const start = toIso(v.start_at);
        const end = toIso(v.end_at);
        if (!start || !end || new Date(end) <= new Date(start)) throw new Error("Bitiş başlangıçtan sonra olmalıdır.");
        const base = { title: v.title, holder_name: v.holder_name, note: v.note, start_at: start, end_at: end, project_id: v.project_id || null, match_id: v.match_id || null };
        const send = (allow: boolean) =>
          editing && reservation
            ? updateEqReservation(reservation.id, { ...base, allow_conflict: allow, quantity: bulkItems[0] ? parseAmount(v[`qty_${bulkItems[0].id}`]) : undefined })
            : reserveEq({ ...base, allow_conflict: allow, item_ids: items.map((i) => i.id), quantities: Object.fromEntries(bulkItems.map((i) => [i.id, parseAmount(v[`qty_${i.id}`])])) });
        await send(false).catch((e) => resolveConflict(e, () => send(true)));
        toast.show({ message: editing ? "Rezervasyon güncellendi." : "Rezervasyon kaydedildi.", tone: "success" });
        await refresh();
      }}
    />
  );
}

/* ─────────────────────────────── bakım / arıza ─────────────────────────────── */

export function MaintenanceSheet({ visible, onClose, item, record = null, closing = false }: { visible: boolean; onClose: () => void; item: Pick<EqItem, "id" | "name" | "asset_tag"> | null; record?: EqMaintenance | null; closing?: boolean }) {
  const refresh = useEqRefresh();
  const toast = useToast();
  const fields: FieldDef[] = [
    { key: "kind", label: "Tür", kind: "select", options: Object.entries(MAINTENANCE_KINDS).map(([value, label]) => ({ value, label })) },
    { key: "status", label: "Durum", kind: "segment", options: [{ value: "done", label: "Tamamlandı" }, { value: "in_progress", label: "Serviste" }] },
    { key: "title", label: "İş / başlık", kind: "text", required: true, placeholder: "ör. Lens temizliği, batarya değişimi" },
    { key: "description", label: "Açıklama", kind: "multiline" },
    { key: "performed_at", label: "Yapıldığı tarih", kind: "date", clearable: true },
    { key: "cost", label: "Maliyet", kind: "money" },
    { key: "vendor", label: "Servis / firma", kind: "text" },
    { key: "invoice_no", label: "Fatura no", kind: "text" },
    { key: "next_maintenance_at", label: "Sonraki bakım", kind: "date", clearable: true, hint: "Girilirse bakım takvimine yazılır." },
    { key: "condition", label: "Bakım sonrası kondisyon", kind: "select", clearable: true, options: conditionOptions },
  ];
  return (
    <FormSheet
      visible={visible && Boolean(item)}
      onClose={onClose}
      title={closing ? "Bakımı tamamla" : record ? "Bakım kaydı" : "Bakım / onarım kaydı"}
      intro={item ? `${item.asset_tag} · ${item.name}` : undefined}
      fields={fields}
      initial={{
        kind: record?.kind ?? "maintenance", status: closing ? "done" : record?.status === "in_progress" ? "in_progress" : "done", title: record?.title ?? "", description: record?.description ?? "",
        performed_at: record?.performed_at?.slice(0, 10) ?? localDay(), cost: record?.cost != null ? String(record.cost).replace(".", ",") : "", vendor: record?.vendor ?? "", invoice_no: "",
        next_maintenance_at: "", condition: null,
      }}
      onSubmit={async (v) => {
        if (!item) return;
        const body = {
          ...v, cost: v.cost === "" ? null : parseAmount(v.cost), next_maintenance_at: v.next_maintenance_at || undefined, condition: v.condition || undefined,
          performed_at: v.status === "done" ? v.performed_at : v.performed_at || null,
        };
        if (record?.id) await updateEqMaintenance(record.id, body);
        else await addEqMaintenance(item.id, body);
        toast.show({ message: "Bakım kaydedildi.", tone: "success" });
        await refresh();
      }}
    />
  );
}

export function FaultSheet({ visible, onClose, item }: { visible: boolean; onClose: () => void; item: Pick<EqItem, "id" | "name" | "asset_tag"> | null }) {
  const refresh = useEqRefresh();
  const toast = useToast();
  return (
    <FormSheet
      visible={visible && Boolean(item)}
      onClose={onClose}
      title="Arıza bildir"
      intro={item ? `${item.asset_tag} · ${item.name}\nDepodaysa "Arızalı"ya alınır; sorumlular bakım listesinde görür.` : undefined}
      fields={[{ key: "description", label: "Arıza", kind: "multiline", required: true, placeholder: "Ne oldu? Hangi parça? Ne zaman fark edildi?" }]}
      initial={{ description: "" }}
      submitLabel="Bildir"
      onSubmit={async (v) => {
        if (!item) return;
        await reportEqFault(item.id, String(v.description).trim());
        toast.show({ message: "Arıza bildirildi.", tone: "success" });
        await refresh();
      }}
    />
  );
}

/* ───────────────────────────── toplu değer ───────────────────────────── */

export function BulkValueSheet({ visible, onClose, action, meta, count, onSubmit }: { visible: boolean; onClose: () => void; action: string | null; meta: EqMeta; count: number; onSubmit: (value: unknown) => Promise<unknown> }) {
  const titles: Record<string, string> = { location: "Konum değiştir", status: "Durum değiştir", category: "Kategori değiştir", condition: "Kondisyon değiştir", tags_add: "Etiket ekle" };
  const field: FieldDef | null = !action
    ? null
    : action === "location"
      ? { key: "value", label: "Konum", kind: "select", clearable: true, options: meta.locations.filter((l) => l.active !== false).map((l) => ({ value: l.id, label: l.path })) }
      : action === "category"
        ? { key: "value", label: "Kategori", kind: "select", clearable: true, options: meta.categories.map((c) => ({ value: c.id, label: c.path })) }
        : action === "status"
          ? { key: "value", label: "Durum", kind: "select", options: MANUAL_STATUSES.map((s) => ({ value: s, label: STATUS_META[s].label })) }
          : action === "condition"
            ? { key: "value", label: "Kondisyon", kind: "select", options: conditionOptions }
            : { key: "value", label: "Etiketler", kind: "text", placeholder: "virgülle ayırın" };
  if (!field || !action) return null;
  return (
    <FormSheet
      visible={visible}
      onClose={onClose}
      title={`${titles[action]} · ${count} ekipman`}
      intro={action === "status" ? "Zimmetteki / çıkıştaki ekipman atlanır; önce iade alınmalıdır." : undefined}
      fields={[field]}
      initial={{ value: action === "status" ? "in_stock" : action === "condition" ? "good" : action === "tags_add" ? "" : null }}
      submitLabel="Uygula"
      snap="content"
      onSubmit={(v) => onSubmit(action === "location" || action === "category" ? v.value || null : v.value)}
    />
  );
}

/* ───────────────────────── kategori ve konum ───────────────────────── */

export function CategorySheet({ visible, onClose, meta, category }: { visible: boolean; onClose: () => void; meta: EqMeta; category: EqMeta["categories"][number] | null }) {
  const refresh = useEqRefresh();
  const editing = Boolean(category);
  return (
    <FormSheet
      visible={visible}
      onClose={onClose}
      title={editing ? "Kategoriyi düzenle" : "Yeni kategori"}
      intro="Amortisman ömrü ve bakım aralığı kategoriye girilirse alt kategoriler ve kartlar devralır."
      fields={[
        { key: "name", label: "Ad", kind: "text", required: true },
        { key: "parent_id", label: "Üst kategori", kind: "select", clearable: true, options: meta.categories.filter((c) => c.id !== category?.id).map((c) => ({ value: c.id, label: c.path })) },
        { key: "life_years", label: "Amortisman ömrü (yıl)", kind: "number" },
        { key: "maintenance_days", label: "Bakım aralığı (gün)", kind: "number" },
      ]}
      initial={{ name: category?.name ?? "", parent_id: category?.parent_id ?? null, life_years: category?.life_years != null ? String(category.life_years) : "", maintenance_days: category?.maintenance_days != null ? String(category.maintenance_days) : "" }}
      snap="content"
      onSubmit={async (v) => {
        const body = { ...v, parent_id: v.parent_id || null };
        if (category) await updateEqCategory(category.id, body);
        else await createEqCategory(body);
        await refresh();
      }}
    />
  );
}

export function LocationSheet({ visible, onClose, meta, location }: { visible: boolean; onClose: () => void; meta: EqMeta; location: EqMeta["locations"][number] | null }) {
  const refresh = useEqRefresh();
  return (
    <FormSheet
      visible={visible}
      onClose={onClose}
      title={location ? "Konumu düzenle" : "Yeni konum"}
      intro="Şehir › depo › raf gibi iç içe konumlar kurun; araçlar ve sahalar da konum olabilir."
      fields={[
        { key: "name", label: "Ad", kind: "text", required: true, placeholder: "ör. Ankara Depo, Raf B3, Yayın aracı" },
        { key: "parent_id", label: "Üst konum", kind: "select", clearable: true, options: meta.locations.filter((l) => l.id !== location?.id).map((l) => ({ value: l.id, label: l.path })) },
        { key: "kind", label: "Tür", kind: "select", options: Object.entries(LOCATION_KINDS).map(([value, label]) => ({ value, label })) },
        { key: "address", label: "Adres", kind: "text" },
      ]}
      initial={{ name: location?.name ?? "", parent_id: location?.parent_id ?? null, kind: location?.kind ?? "warehouse", address: location?.address ?? "" }}
      snap="content"
      onSubmit={async (v) => {
        const body = { ...v, parent_id: v.parent_id || null };
        if (location) await updateEqLocation(location.id, body);
        else await createEqLocation(body);
        await refresh();
      }}
    />
  );
}

