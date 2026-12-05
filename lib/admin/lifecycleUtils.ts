/**
 * Projeler → künye, yaşam döngüsü, maliyet ve akış için saf yardımcılar
 * (web lifecycleUtils.js ile aynı kurallar; ekrana bağımlılığı yok).
 */

import type { Brief, CostItem, CostSummary, PostKind } from "@/lib/api/admin/projectLifecycle";

export const STAGE_COLORS: Record<string, string> = { idea: "#8b5cf6", planning: "#2563eb", preparation: "#0891b2", execution: "#ea580c", closing: "#16a34a" };
export const RISK_COLORS = { low: "#16a34a", medium: "#d97706", high: "#dc2626" } as const;
export const RISK_LABELS = { low: "Düşük", medium: "Orta", high: "Yüksek" } as const;
export const RISK_STATUS_LABELS = { open: "Açık", watching: "İzleniyor", closed: "Kapandı" } as const;
export const POST_KIND_META: Record<PostKind, { label: string; color: string; icon: "megaphone-outline" | "refresh-outline" | "document-text-outline" | "chatbubble-outline" }> = {
  announcement: { label: "Duyuru", color: "#db2777", icon: "megaphone-outline" },
  update: { label: "Güncelleme", color: "#2563eb", icon: "refresh-outline" },
  note: { label: "Not", color: "#64748b", icon: "document-text-outline" },
  comment: { label: "Yorum", color: "#64748b", icon: "chatbubble-outline" },
};
export const COST_STATUS_COLORS: Record<string, string> = { draft: "#64748b", quoted: "#2563eb", approved: "#7c3aed", paid: "#16a34a", cancelled: "#94a3b8" };

const moneyFmt = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 0 });
const money2Fmt = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const numFmt = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 });

/** Tutar: tam sayıysa kuruşsuz, değilse iki hane. */
export const money = (v: unknown) => (v == null || v === "" ? "—" : (Math.abs(Number(v) % 1) > 0.004 ? money2Fmt : moneyFmt).format(Number(v) || 0));
export const num = (v: unknown) => (v == null || v === "" ? "—" : numFmt.format(Number(v) || 0));
export const pct = (v: unknown) => (v == null ? "—" : `%${numFmt.format(Number(v) || 0)}`);

export const formatDay = (iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" }) => {
  if (!iso) return "";
  const d = new Date(`${String(iso).slice(0, 10)}T12:00:00`);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("tr-TR", opts);
};
export const shortDay = (iso: string | null | undefined) => formatDay(iso, { day: "numeric", month: "short" });

/** Gün farkı (bugünden). */
export const daysFrom = (iso: string | null | undefined, today = new Date()): number | null => {
  if (!iso) return null;
  const a = new Date(`${String(iso).slice(0, 10)}T00:00:00`);
  const b = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((a.getTime() - b.getTime()) / 86400000);
};
export const countdownText = (days: number | null) => {
  if (days == null) return "";
  if (days === 0) return "Bugün";
  if (days === 1) return "Yarın";
  if (days === -1) return "Dün";
  return days > 0 ? `${days} gün kaldı` : `${-days} gün önce`;
};

/** Ölçütün "Tamamla" hedefi: { type: "brief" | "tab", key }. */
export const targetOf = (target: string | null | undefined) => {
  const [type, key] = String(target || "").split(":");
  return type && key ? { type, key } : null;
};

export const kpiProgress = (k: { target: unknown; actual: unknown }) =>
  k && Number(k.target) ? Math.max(0, Math.min(100, Math.round(((Number(k.actual) || 0) / Number(k.target)) * 100))) : 0;

export interface TimelinePoint { key: string; label: string; date: string; kind: "start" | "milestone" | "event" | "end"; done?: boolean }

/** Proje tarih şeridi: başlangıç → (önemli tarihler) → etkinlik → bitiş, sıralı. */
export function timeline(brief: Partial<Brief> = {}): TimelinePoint[] {
  const out: TimelinePoint[] = [];
  if (brief.start_date) out.push({ key: "start", label: "Başlangıç", date: brief.start_date, kind: "start" });
  (brief.key_dates || []).forEach((k) => k.date && out.push({ key: k.id, label: k.label, date: k.date, kind: "milestone", done: k.done }));
  if (brief.event_date) out.push({ key: "event", label: "Etkinlik", date: brief.event_date, kind: "event" });
  if (brief.end_date) out.push({ key: "end", label: "Bitiş", date: brief.end_date, kind: "end" });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Şeritteki yerleşim (%), bugün işaretiyle. */
export function timelineLayout(points: TimelinePoint[], today = new Date()) {
  if (!points.length) return { points: [] as (TimelinePoint & { at: number })[], today: null as number | null };
  const t = (iso: string) => new Date(`${iso}T12:00:00`).getTime();
  const min = t(points[0].date);
  const max = t(points[points.length - 1].date);
  const span = Math.max(1, max - min);
  const now = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12).getTime();
  return {
    points: points.map((p) => ({ ...p, at: points.length === 1 ? 50 : ((t(p.date) - min) / span) * 100 })),
    today: now >= min && now <= max && points.length > 1 ? ((now - min) / span) * 100 : null,
  };
}

/** Maliyet kaleminin hesap satırı: "4 gün × 10.000 ₺ × katılımcı (120)". */
export function costLine(item: CostItem, summary: Pick<CostSummary, "participants" | "teams"> | undefined) {
  const q = Number(item.quantity) || 0;
  const parts = [`${num(q)}${item.unit ? ` ${item.unit}` : ""} × ${money(item.unit_price)}`];
  if (item.basis === "per_participant") parts.push(`× ${num(summary?.participants || 0)} katılımcı`);
  if (item.basis === "per_team") parts.push(`× ${num(summary?.teams || 0)} takım`);
  parts.push(item.vat_included ? `KDV %${num(item.vat_rate)} dahil` : `+ KDV %${num(item.vat_rate)}`);
  return parts.join(" ");
}

/** Maliyet sayısı girişi: "3.000" ve "1.250,50" Türkçe biçim, "12.5" ondalık. */
export const parseNum = (v: unknown): number | null => {
  if (v == null || v === "") return null;
  const s = String(v).trim().replace(/\s|₺/g, "");
  const n = Number(s.includes(",") || /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, "").replace(",", ".") : s);
  return Number.isFinite(n) ? n : null;
};

/* ------------------------------- akış metni ------------------------------- */

/** İmlecin önündeki @arama (bahsetme önerisi). */
export function mentionQuery(text: string, caret?: number) {
  const before = String(text || "").slice(0, caret ?? String(text || "").length);
  const m = before.match(/(^|\s)@([\p{L}\d._-]{0,30})$/u);
  return m ? { query: m[2], start: before.length - m[2].length - 1 } : null;
}
export function insertMention(text: string, name: string, caret?: number) {
  const at = caret ?? text.length;
  const q = mentionQuery(text, at);
  if (!q) return text;
  return `${text.slice(0, q.start)}@${name} ${text.slice(at)}`;
}

export type Token = { type: "text" | "url" | "mention"; text: string };
/** Gönderi metnini parçalara ayırır: düz metin, @bahsetme (ekip adları), bağlantı. */
export function tokenize(text: string, names: string[] = []): Token[] {
  const src = String(text || "");
  const sorted = [...new Set(names.filter(Boolean))].sort((a, b) => b.length - a.length);
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(https?:\\/\\/[^\\s<]+)|@(${[...sorted.map(escape), "herkes", "ekip"].join("|")})`, "giu");
  const out: Token[] = [];
  let last = 0;
  src.replace(pattern, (match: string, url: string | undefined, mention: string | undefined, offset: number) => {
    if (offset > last) out.push({ type: "text", text: src.slice(last, offset) });
    out.push(url ? { type: "url", text: url } : { type: "mention", text: `@${mention}` });
    last = offset + match.length;
    return match;
  });
  if (last < src.length) out.push({ type: "text", text: src.slice(last) });
  return out;
}

/** Künye alanı → editör bölümü (sunucu: services/projectBrief.js FIELDS). */
export type BriefSection = "identity" | "dates" | "place" | "audience" | "goals" | "budget" | "team" | "risks" | "closing";
export const BRIEF_SECTIONS: { key: BriefSection; label: string; icon: "id-card-outline" | "calendar-outline" | "location-outline" | "people-outline" | "flag-outline" | "cash-outline" | "person-add-outline" | "warning-outline" | "checkmark-done-outline" }[] = [
  { key: "identity", label: "Kimlik", icon: "id-card-outline" },
  { key: "dates", label: "Tarih ve takvim", icon: "calendar-outline" },
  { key: "place", label: "Mekân", icon: "location-outline" },
  { key: "audience", label: "Hedef kitle", icon: "people-outline" },
  { key: "goals", label: "Hedefler ve KPI", icon: "flag-outline" },
  { key: "budget", label: "Bütçe ve gelir", icon: "cash-outline" },
  { key: "team", label: "Ekip ve paydaşlar", icon: "person-add-outline" },
  { key: "risks", label: "Riskler", icon: "warning-outline" },
  { key: "closing", label: "Kapanış", icon: "checkmark-done-outline" },
];
const FIELD_SECTION: Record<string, BriefSection> = {
  summary: "identity", start_date: "dates", end_date: "dates", event_date: "dates", venue: "place", city: "place", audience: "audience", segments: "audience",
  age_range: "audience", expected_count: "audience", expected_teams: "audience", kpis: "goals", success_criteria: "goals", budget_limit: "budget",
  revenue_target: "budget", sponsorship_target: "budget", stakeholders: "team", risks: "risks", review: "closing",
};
export const sectionOfField = (key: string): BriefSection => FIELD_SECTION[key] || "identity";

export const uid = (prefix: string) => `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
