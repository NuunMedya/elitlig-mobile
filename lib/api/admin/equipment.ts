import type Ionicons from "@expo/vector-icons/Ionicons";

import type { Tone } from "@/components/ui";

import { del, get, patch, post } from "../../http";

/**
 * EKİPMAN ARACI uçları — elitlig-server /api/tools/equipment (web
 * services/equipmentApi.js ile birebir). Yetki: equipment.view /
 * equipment.assign / equipment.manage; kapsam il ile belirlenir. Sunucu
 * `meta.permissions` içinde kullanıcının üç yetkisini de döndürür; ekran
 * düğmeleri ona göre gizler (asıl denetim sunucuda).
 */

const BASE = "/api/tools/equipment";

/* ═══════════════════════════ ETİKET SÖZLÜKLERİ ═══════════════════════════ */

export type EqStatus = "in_stock" | "in_use" | "assigned" | "maintenance" | "broken" | "lost" | "retired";
export type EqCondition = "new" | "good" | "fair" | "poor";

export const STATUS_META: Record<EqStatus, { label: string; tone: Tone; icon: keyof typeof Ionicons.glyphMap }> = {
  in_stock: { label: "Depoda", tone: "win", icon: "file-tray-stacked-outline" },
  in_use: { label: "Kullanımda", tone: "info", icon: "walk-outline" },
  assigned: { label: "Zimmetli", tone: "brand", icon: "person-outline" },
  maintenance: { label: "Bakımda", tone: "warn", icon: "construct-outline" },
  broken: { label: "Arızalı", tone: "danger", icon: "warning-outline" },
  lost: { label: "Kayıp", tone: "danger", icon: "help-circle-outline" },
  retired: { label: "Emekli / hurda", tone: "neutral", icon: "archive-outline" },
};
export const MANUAL_STATUSES: EqStatus[] = ["in_stock", "maintenance", "broken", "lost", "retired"];
export const CONDITIONS: Record<EqCondition, string> = { new: "Yeni", good: "İyi", fair: "Orta", poor: "Kötü" };
export const CONDITION_TONES: Record<EqCondition, Tone> = { new: "win", good: "info", fair: "warn", poor: "danger" };
export const LOCATION_KINDS: Record<string, string> = {
  city: "Şehir", warehouse: "Depo", office: "Ofis", room: "Oda / bölüm", shelf: "Raf / dolap", vehicle: "Araç", venue: "Saha / tesis", other: "Diğer",
};
export const MAINTENANCE_KINDS: Record<string, string> = {
  maintenance: "Periyodik bakım", repair: "Onarım", inspection: "Kontrol", calibration: "Kalibrasyon", cleaning: "Temizlik", fault: "Arıza bildirimi",
};
export const MAINTENANCE_STATUSES: Record<string, string> = { open: "Bildirildi", in_progress: "Serviste", done: "Tamamlandı", cancelled: "İptal" };
export const UNITS = ["adet", "takım", "çift", "kutu", "paket", "metre", "rulo", "kg", "litre"];
export const ALERTS: Record<string, string> = {
  overdue: "İadesi geciken",
  maintenance: "Bakımı yaklaşan / geciken",
  warranty: "Garantisi bitiyor",
  insurance: "Sigortası bitiyor",
  low_stock: "Düşük stok",
  reserved: "Rezervasyonu olan",
  no_location: "Konumu girilmemiş",
  no_price: "Fiyatı girilmemiş",
};
export const SORTS: Record<string, string> = {
  tag: "Etiket no", name: "Ada göre", value_desc: "Değer (yüksek)", newest: "En yeni", updated: "Son değişen", category: "Kategori", location: "Konum", status: "Durum",
};
export const EVENT_LABELS: Record<string, string> = {
  created: "Eklendi", updated: "Güncellendi", status: "Durum", location: "Konum", assigned: "Zimmet", checkout: "Çıkış", returned: "İade", lost: "Kayıp",
  extended: "Süre uzatıldı", reserved: "Rezervasyon", reservation_cancelled: "Rezervasyon iptal", maintenance: "Bakım", fault: "Arıza", deleted: "Silindi",
};
export const EVENT_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  created: "add-circle-outline", updated: "create-outline", status: "sync-outline", location: "location-outline", assigned: "person-outline",
  checkout: "exit-outline", returned: "arrow-undo-outline", lost: "help-circle-outline", extended: "time-outline", reserved: "calendar-outline",
  reservation_cancelled: "calendar-clear-outline", maintenance: "construct-outline", fault: "warning-outline", deleted: "trash-outline",
};

/* ═══════════════════════════════ TİPLER ═══════════════════════════════ */

export interface EqPermissions {
  view: boolean;
  assign: boolean;
  manage: boolean;
}

export interface EqCategory {
  id: number;
  name: string;
  path: string;
  depth: number;
  parent_id?: number | null;
  color?: string | null;
  life_years?: number | null;
  maintenance_days?: number | null;
  item_count?: number;
}

export interface EqLocation {
  id: number;
  name: string;
  path: string;
  depth: number;
  parent_id?: number | null;
  kind?: string;
  address?: string | null;
  active?: boolean;
  can_edit?: boolean;
  item_count?: number;
}

export interface EqMeta {
  permissions: EqPermissions;
  scope?: { nationwide?: boolean; city_name?: string | null };
  categories: EqCategory[];
  locations: EqLocation[];
}

export interface EqHolderRef {
  name: string;
  due_at?: string | null;
  overdue?: boolean;
  quantity?: number;
}

export interface EqItem {
  id: number;
  asset_tag: string;
  name: string;
  brand?: string | null;
  model?: string | null;
  serial_no?: string | null;
  barcode?: string | null;
  status: EqStatus;
  condition?: EqCondition | null;
  tracking: "unit" | "bulk";
  quantity?: number;
  available_quantity?: number;
  assigned_quantity?: number;
  min_quantity?: number | null;
  unit?: string | null;
  category_id?: number | null;
  category_path?: string | null;
  location_id?: number | null;
  location_path?: string | null;
  parent_id?: number | null;
  child_count?: number;
  photo_url?: string | null;
  category_color?: string | null;
  holder?: EqHolderRef | null;
  holders?: EqHolderRef[];
  low_stock?: boolean;
  can_edit?: boolean;
  purchase_date?: string | null;
  purchase_price?: number | null;
  purchase_value?: number | null;
  book_value?: number | null;
  currency?: string | null;
  supplier?: string | null;
  invoice_no?: string | null;
  warranty_until?: string | null;
  warranty?: { state?: string; days_left?: number | null };
  insurance_policy?: string | null;
  insurance_company?: string | null;
  insurance_until?: string | null;
  insurance?: { state?: string; days_left?: number | null };
  maintenance?: { state?: string; days_left?: number | null; interval_days?: number | null; next_at?: string | null };
  last_maintenance_at?: string | null;
  life_years?: number | null;
  effective_life_years?: number | null;
  salvage_value?: number | null;
  depreciation_ratio?: number | null;
  fully_depreciated?: boolean;
  next_reservation?: unknown;
  tags?: string[];
  links?: { label?: string; url: string }[];
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface EqAssignment {
  id: number;
  item_id: number;
  item_name: string;
  asset_tag: string;
  item_tracking?: "unit" | "bulk";
  item_unit?: string | null;
  quantity?: number;
  kind?: "assignment" | "checkout";
  kind_label?: string;
  status?: string;
  holder_name: string;
  holder_phone?: string | null;
  start_at?: string | null;
  due_at?: string | null;
  returned_at?: string | null;
  overdue?: boolean;
  days_late?: number;
  group_id?: string | null;
  purpose?: string | null;
  match_label?: string | null;
  project_name?: string | null;
  condition_out?: EqCondition | null;
  condition_in?: EqCondition | null;
  note_out?: string | null;
  note_in?: string | null;
  created_by_name?: string | null;
}

export interface EqReservation {
  id: number;
  item_id: number;
  item_name: string;
  asset_tag: string;
  item_tracking?: "unit" | "bulk";
  item_unit?: string | null;
  quantity?: number;
  title: string;
  status: "active" | "fulfilled" | "cancelled";
  start_at: string;
  end_at: string;
  holder_name?: string | null;
  match_label?: string | null;
  project_name?: string | null;
  project_id?: number | null;
  match_id?: number | null;
  note?: string | null;
}

export interface EqMaintenance {
  id: number;
  item_id: number;
  item_name?: string;
  asset_tag?: string;
  kind: string;
  kind_label?: string;
  status: string;
  status_label?: string;
  title: string;
  description?: string | null;
  performed_at?: string | null;
  created_at?: string;
  cost?: number | null;
  vendor?: string | null;
  reported_by_name?: string | null;
}

export interface EqEvent {
  id: number;
  item_id?: number;
  item_name?: string;
  action: string;
  summary: string;
  user_name?: string | null;
  created_at: string;
}

export interface EqHolderGroup {
  key: string;
  name: string;
  holder_type?: "user" | "staff" | "other";
  phone?: string | null;
  count: number;
  value?: number;
  overdue?: number;
  holder_user_id?: number | null;
  holder_staff_id?: number | null;
  items: EqAssignment[];
}

export interface EqDashboard {
  totals: Record<string, number>;
  alerts: {
    overdue_returns: { id: number; item_id: number; item_name: string; asset_tag: string; holder_name: string; days_late: number }[];
    maintenance: { id: number; name: string; asset_tag: string; location_path?: string; days_left: number; state?: string }[];
    warranty: { id: number; name: string; asset_tag: string; days_left: number }[];
    insurance: { id: number; name: string; asset_tag: string; days_left: number; state?: string }[];
    low_stock: { id: number; name: string; asset_tag: string; min_quantity: number; unit?: string; available: number }[];
    faults: { id: number; item_id: number; item_name: string; title: string; created_at: string; status: string }[];
  };
  by_category: { key: string | number; label: string; count: number; value: number }[];
  by_location: { key: string | number; label: string; count: number; value: number }[];
  reservations: { id: number; item_id: number; title: string; item_name: string; start_at: string }[];
  recent: EqEvent[];
}

export interface EqPerson {
  key: string;
  type: "user" | "staff";
  id: number;
  name: string;
  subtitle?: string;
  phone?: string | null;
}

export interface EqItemDetail {
  item: EqItem;
  assignments: EqAssignment[];
  reservations: EqReservation[];
  maintenance: EqMaintenance[];
  events: EqEvent[];
  parent?: { id: number; name: string; asset_tag: string } | null;
  children: { id: number; name: string; asset_tag: string; serial_no?: string | null; status: EqStatus }[];
}

export interface EqConflict {
  id?: number;
  item_id?: number;
  asset_tag?: string;
  item_name?: string;
  label: string;
  start_at?: string;
  end_at?: string;
}

export interface EqListParams {
  q?: string;
  category_id?: string;
  location_id?: string;
  status?: string;
  condition?: string;
  holder?: string;
  tracking?: string;
  alert?: string;
  tag?: string;
  sort?: string;
  include_retired?: string;
  page?: number;
  page_size?: number;
  export?: number;
}

/* ═══════════════════════════════ ÇAĞRILAR ═══════════════════════════════ */

const arr = <T,>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);

export const eqKeys = { all: ["admin", "equipment"] as const };

export async function getEqMeta(): Promise<EqMeta> {
  const data = await get<Partial<EqMeta>>(`${BASE}/meta`);
  return {
    ...(data as EqMeta),
    categories: arr(data?.categories),
    locations: arr(data?.locations),
    permissions: data?.permissions ?? { view: false, assign: false, manage: false },
  };
}

export async function getEqDashboard(): Promise<EqDashboard> {
  const data = await get<Partial<EqDashboard>>(`${BASE}/dashboard`);
  const alerts = (data?.alerts ?? {}) as Partial<EqDashboard["alerts"]>;
  return {
    totals: data?.totals ?? {},
    alerts: {
      overdue_returns: arr(alerts.overdue_returns),
      maintenance: arr(alerts.maintenance),
      warranty: arr(alerts.warranty),
      insurance: arr(alerts.insurance),
      low_stock: arr(alerts.low_stock),
      faults: arr(alerts.faults),
    },
    by_category: arr(data?.by_category),
    by_location: arr(data?.by_location),
    reservations: arr(data?.reservations),
    recent: arr(data?.recent),
  };
}

/** Liste yanıtındaki toplamlar (web "kart · birim · alış · güncel" satırı). */
export interface EqListTotals {
  units?: number;
  purchase_value?: number;
  book_value?: number;
}

export async function listEqItems(params: EqListParams) {
  const data = await get<{ items?: EqItem[]; total?: number; tags?: string[]; totals?: EqListTotals } | EqItem[]>(`${BASE}/items`, params as Record<string, string | number>);
  const list = Array.isArray(data) ? { items: data } : data ?? {};
  const totals = (list as { totals?: EqListTotals }).totals;
  return { items: arr<EqItem>(list.items), total: Number((list as { total?: number }).total ?? 0), tags: arr<string>((list as { tags?: string[] }).tags), totals: totals ?? null };
}

export const getEqItem = async (id: number): Promise<EqItemDetail> => {
  const data = await get<Partial<EqItemDetail>>(`${BASE}/items/${id}`);
  if (!data?.item) throw new Error("Ekipman bilgisi alınamadı.");
  return {
    item: data.item,
    assignments: arr(data.assignments),
    reservations: arr(data.reservations),
    maintenance: arr(data.maintenance),
    events: arr(data.events),
    parent: data.parent ?? null,
    children: arr(data.children),
  };
};
export const lookupEqItem = (code: string) => get<{ id: number }>(`${BASE}/lookup`, { code });
export const createEqItem = (body: Record<string, unknown>) => post<{ item: EqItem }>(`${BASE}/items`, body);
export const updateEqItem = (id: number, body: Record<string, unknown>) => patch<{ item: EqItem }>(`${BASE}/items/${id}`, body);
export const removeEqItem = (id: number) => del<unknown>(`${BASE}/items/${id}`);
export const duplicateEqItem = (id: number, count = 1) => post<{ items: EqItem[] }>(`${BASE}/items/${id}/duplicate`, { count });
export const bulkEqItems = (body: { ids: number[]; action: string; value?: unknown }) =>
  post<{ updated: number; skipped?: { message: string }[] }>(`${BASE}/items/bulk`, body);

export const assignEq = (body: Record<string, unknown>) =>
  post<{ items?: EqAssignment[]; group_id?: string }>(`${BASE}/assign`, body);
export const updateEqAssignment = (id: number, body: Record<string, unknown>) => patch<unknown>(`${BASE}/assignments/${id}`, body);
export const returnEqAssignment = (id: number, body: Record<string, unknown>) => post<unknown>(`${BASE}/assignments/${id}/return`, body);
export const returnEqGroup = (groupId: string, body: Record<string, unknown>) => post<unknown>(`${BASE}/groups/${groupId}/return`, body);
export const listEqHolders = async (): Promise<EqHolderGroup[]> => {
  const data = await get<{ items?: EqHolderGroup[] } | EqHolderGroup[]>(`${BASE}/holders`);
  const list = Array.isArray(data) ? data : data?.items ?? [];
  return list.filter(Boolean).map((h, i) => ({ ...h, key: h.key ?? `h${i}`, items: arr(h.items) }));
};
export const listMyEqAssignments = async (): Promise<EqAssignment[]> => {
  const data = await get<{ items?: EqAssignment[] }>(`${BASE}/mine`);
  return arr(data?.items);
};
export const searchEqPeople = async (q: string): Promise<EqPerson[]> => {
  const data = await get<{ items?: EqPerson[] }>(`${BASE}/people`, { q });
  return arr(data?.items);
};
export const getEqLinks = async () => {
  const data = await get<{ projects?: { id: number; name: string }[]; matches?: { id: number; date: string; time: string; label: string }[] }>(`${BASE}/links`);
  return { projects: arr<{ id: number; name: string }>(data?.projects), matches: arr<{ id: number; date: string; time: string; label: string }>(data?.matches) };
};
export const listEqReservations = async (params: { status?: string; from?: string; to?: string }): Promise<EqReservation[]> => {
  const data = await get<{ items?: EqReservation[] }>(`${BASE}/reservations`, params);
  return arr(data?.items);
};
export const checkEqAvailability = async (params: Record<string, string>) => {
  const data = await get<{ items?: { name: string; ok: boolean; conflicts: EqConflict[] }[] }>(`${BASE}/availability`, params);
  return arr<{ name: string; ok: boolean; conflicts: EqConflict[] }>(data?.items);
};
export const reserveEq = (body: Record<string, unknown>) => post<unknown>(`${BASE}/reservations`, body);
export const updateEqReservation = (id: number, body: Record<string, unknown>) => patch<unknown>(`${BASE}/reservations/${id}`, body);
export const checkoutEqReservation = (id: number, body: Record<string, unknown>) =>
  post<{ items?: EqAssignment[] }>(`${BASE}/reservations/${id}/checkout`, body);

export interface EqMaintenanceBoard {
  due: { id: number; name: string; asset_tag: string; interval_days?: number | null; last_at?: string | null; next_at: string; days_left: number; state?: string; holder?: { name: string } | null }[];
  open: EqMaintenance[];
  recent: EqMaintenance[];
  cost_year: number;
}
export const getEqMaintenance = async (days: number): Promise<EqMaintenanceBoard> => {
  const data = await get<Partial<EqMaintenanceBoard>>(`${BASE}/maintenance`, { days });
  return { due: arr(data?.due), open: arr(data?.open), recent: arr(data?.recent), cost_year: data?.cost_year ?? 0 };
};
export const addEqMaintenance = (itemId: number, body: Record<string, unknown>) => post<unknown>(`${BASE}/items/${itemId}/maintenance`, body);
export const reportEqFault = (itemId: number, description: string) => post<unknown>(`${BASE}/items/${itemId}/fault`, { description });
export const updateEqMaintenance = (id: number, body: Record<string, unknown>) => patch<unknown>(`${BASE}/maintenance/${id}`, body);

export const listEqEvents = async (params: { limit?: number; action?: string }): Promise<EqEvent[]> => {
  const data = await get<{ items?: EqEvent[] }>(`${BASE}/events`, params);
  return arr(data?.items);
};

export const seedEqCategories = () => post<{ added: number }>(`${BASE}/categories/defaults`);
export const createEqCategory = (body: Record<string, unknown>) => post<unknown>(`${BASE}/categories`, body);
export const updateEqCategory = (id: number, body: Record<string, unknown>) => patch<unknown>(`${BASE}/categories/${id}`, body);
export const removeEqCategory = (id: number) => del<unknown>(`${BASE}/categories/${id}`);
export const createEqLocation = (body: Record<string, unknown>) => post<unknown>(`${BASE}/locations`, body);
export const updateEqLocation = (id: number, body: Record<string, unknown>) => patch<unknown>(`${BASE}/locations/${id}`, body);
export const removeEqLocation = (id: number) => del<unknown>(`${BASE}/locations/${id}`);

/* ═══════════════════════════ BİÇİM YARDIMCILARI ═══════════════════════════ */

const moneyFmt = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 0 });
const numFmt = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 });
export const eqMoney = (v: unknown, currency?: string | null): string => {
  if (v == null || v === "") return "—";
  if (currency && currency !== "TRY") {
    try {
      return new Intl.NumberFormat("tr-TR", { style: "currency", currency, maximumFractionDigits: 0 }).format(Number(v) || 0);
    } catch {
      /* bilinmeyen para birimi */
    }
  }
  return moneyFmt.format(Number(v) || 0);
};
export const eqNum = (v: unknown): string => numFmt.format(Number(v) || 0);
export const eqQty = (item: Pick<EqItem, "tracking" | "unit" | "quantity">, q = item.quantity): string =>
  item.tracking === "bulk" ? `${eqNum(q)} ${item.unit || "adet"}` : "1 adet";

const pad = (n: number) => String(n).padStart(2, "0");
export const localDay = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** "YYYY-MM-DDTHH:mm" yerel değer (DateField biçimi). */
export const localInput = (value?: string | Date | null): string => {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? "" : `${localDay(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const toIso = (local?: unknown): string | null => {
  const text = String(local ?? "");
  if (!text) return null;
  const d = new Date(text);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};
export const daysLabel = (days: number | null | undefined): string => {
  if (days == null) return "";
  if (days === 0) return "bugün";
  if (days === 1) return "yarın";
  if (days === -1) return "dün";
  return days > 0 ? `${days} gün sonra` : `${-days} gün geçti`;
};
export const daysFrom = (value?: string | null): number | null => {
  if (!value) return null;
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  const a = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const b = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((b - a) / 86_400_000);
};
/** "1.250,5" / "1250.5" → sayı; boş → null; geçersiz → NaN. */
export const parseAmount = (v: unknown): number | null => {
  const text = String(v ?? "").trim().replace(/\s/g, "");
  if (!text) return null;
  const normalized = text.includes(",") ? text.replace(/\./g, "").replace(",", ".") : text;
  return Number(normalized);
};

/** Liste süzgeçlerinden sorgu parametreleri (boşlar atılır). */
export interface EqFilter {
  q: string;
  category_id: string;
  location_id: string;
  status: string[];
  condition: string;
  holder: string;
  tracking: string;
  alert: string;
  tag: string;
  sort: string;
  include_retired: boolean;
}
export const EMPTY_EQ_FILTER: EqFilter = {
  q: "", category_id: "", location_id: "", status: [], condition: "", holder: "", tracking: "", alert: "", tag: "", sort: "tag", include_retired: false,
};
export const eqFilterParams = (f: EqFilter): EqListParams =>
  Object.fromEntries(
    Object.entries({
      q: f.q.trim(), category_id: f.category_id, location_id: f.location_id, status: f.status.join(","), condition: f.condition, holder: f.holder,
      tracking: f.tracking, alert: f.alert, tag: f.tag, sort: f.sort, include_retired: f.include_retired ? "1" : "",
    }).filter(([, v]) => v != null && v !== "")
  ) as EqListParams;

export const eqActiveFilterCount = (f: EqFilter): number =>
  (["category_id", "location_id", "holder", "alert", "tag", "condition", "tracking"] as const).filter((k) => f[k]).length + f.status.length + (f.include_retired ? 1 : 0);

const csvCell = (v: unknown) => {
  const s = String(v ?? "");
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** Envanter dışa aktarımı: Excel'in Türkçe sürümünün okuduğu ";" ayraçlı UTF-8 CSV. */
export function eqItemsCsv(items: EqItem[]): string {
  const cols: [string, (i: EqItem) => unknown][] = [
    ["Etiket no", (i) => i.asset_tag], ["Ekipman adı", (i) => i.name], ["Kategori", (i) => i.category_path], ["Marka", (i) => i.brand],
    ["Model", (i) => i.model], ["Seri no", (i) => i.serial_no], ["Barkod", (i) => i.barcode], ["Adet", (i) => (i.tracking === "bulk" ? i.quantity : 1)],
    ["Birim", (i) => i.unit || "adet"], ["Durum", (i) => STATUS_META[i.status]?.label ?? i.status], ["Kondisyon", (i) => (i.condition ? CONDITIONS[i.condition] : "")],
    ["Konum", (i) => i.location_path], ["Zimmetli", (i) => i.holder?.name || (i.holders ?? []).map((h) => `${h.name} (${eqNum(h.quantity)})`).join(", ")],
    ["Alış tarihi", (i) => i.purchase_date], ["Alış fiyatı", (i) => i.purchase_price], ["Güncel değer", (i) => i.book_value], ["Tedarikçi", (i) => i.supplier],
    ["Fatura no", (i) => i.invoice_no], ["Garanti bitişi", (i) => i.warranty_until], ["Sonraki bakım", (i) => i.maintenance?.next_at], ["Notlar", (i) => i.notes],
  ];
  const lines = [cols.map(([h]) => csvCell(h)).join(";"), ...items.map((i) => cols.map(([, f]) => csvCell(f(i))).join(";"))];
  return `﻿${lines.join("\r\n")}`;
}
