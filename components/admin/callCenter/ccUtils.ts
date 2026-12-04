/**
 * ÇAĞRI MERKEZİ — saf yardımcılar (durumlar, tarihli saatler, arama, sıralama).
 *
 * Web karşılığı: elitlig-client src/editor_pages/venues/planListUtils.js.
 * Durum adları ve sırası web ile aynıdır; renkler sunucudan (`colors`) gelir,
 * gelmezse buradaki varsayılanlar kullanılır.
 */

import type Ionicons from "@expo/vector-icons/Ionicons";

import type { Tone } from "@/components/ui";
import type { CallOutcome, LeadSlot, LeadStatus, PlanLead } from "@/lib/api/admin/callCenter";

export interface StatusMeta {
  key: LeadStatus;
  label: string;
  short: string;
  icon: keyof typeof Ionicons.glyphMap;
  tone: Tone;
  hint: string;
}

/** Ekrandaki sıra = iş akışı sırası (web CONVERSATION_STATUSES). */
export const LEAD_STATUSES: StatusMeta[] = [
  { key: "new", label: "Yeni", short: "Yeni", icon: "mail-unread-outline", tone: "accent", hint: "Talep geldi, henüz görüşülmedi" },
  { key: "callback", label: "Geri dönülecek", short: "Geri dön", icon: "call-outline", tone: "warn", hint: "Tekrar aranacak ya da dönecek" },
  { key: "waiting", label: "Haber bekleniyor", short: "Bekleniyor", icon: "hourglass-outline", tone: "neutral", hint: "Görüşüldü, takımdan haber bekleniyor" },
  { key: "candidate", label: "Aday", short: "Aday", icon: "star-outline", tone: "warn", hint: "Saatin havuzunda aday" },
  { key: "ready", label: "Eşleşmeye hazır", short: "Hazır", icon: "git-compare-outline", tone: "info", hint: "Seçtiği saatte rakip var" },
  { key: "scheduled", label: "Maç ayarlandı", short: "Maç", icon: "checkmark-circle-outline", tone: "win", hint: "Maç yazıldı" },
  { key: "declined", label: "Olumsuz", short: "Olumsuz", icon: "close-circle-outline", tone: "danger", hint: "Oynamayacak / kapandı" },
];

export const statusMeta = (key: string | null | undefined): StatusMeta =>
  LEAD_STATUSES.find((s) => s.key === key) ?? LEAD_STATUSES[3];

/** Açık iş sayılan durumlar ("Sonuçlanan" dışındakiler). */
export const OPEN_STATUSES: LeadStatus[] = ["new", "callback", "waiting", "candidate", "ready"];

export interface OutcomeMeta {
  key: CallOutcome;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  tone: Tone;
  /** "required": zaman şart, "optional": isteğe bağlı. */
  time?: "required" | "optional";
  /** Bu sonuç seçilince satırın önerilen yeni durumu. */
  next?: LeadStatus;
}

export const CALL_OUTCOMES: OutcomeMeta[] = [
  { key: "interested", label: "Oynamak istiyor", icon: "checkmark-circle-outline", tone: "win", next: "candidate" },
  { key: "other_slot", label: "Başka gün / saat", icon: "calendar-outline", tone: "info", next: "waiting" },
  { key: "will_return", label: "Geri dönecek", icon: "return-down-back-outline", tone: "info", time: "optional", next: "waiting" },
  { key: "thinking", label: "Düşünüp haber verecek", icon: "hourglass-outline", tone: "warn", time: "optional", next: "waiting" },
  { key: "callback", label: "Tekrar aranacak", icon: "alarm-outline", tone: "warn", time: "required", next: "callback" },
  { key: "no_answer", label: "Ulaşılamadı", icon: "call-outline", tone: "neutral", next: "callback" },
  { key: "messaged", label: "Mesaj gönderildi", icon: "chatbubble-outline", tone: "accent", next: "waiting" },
  { key: "declined", label: "Oynamayacak", icon: "close-circle-outline", tone: "danger", next: "declined" },
  { key: "note", label: "Yalnız not", icon: "document-text-outline", tone: "neutral" },
];

export const outcomeMeta = (key: string): OutcomeMeta =>
  CALL_OUTCOMES.find((o) => o.key === key) ?? { key: "note", label: key || "Görüşme", icon: "headset-outline", tone: "neutral" };

/* ─────────────────────────── tarih / saat ─────────────────────────── */

const pad = (n: number) => String(n).padStart(2, "0");
const DAY_SHORT = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];

export const toISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromISO = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};
export const addDays = (iso: string, days: number) => {
  const d = fromISO(iso);
  d.setDate(d.getDate() + days);
  return toISO(d);
};
export const todayISO = (now = new Date()) => toISO(now);

export const timeLabel = (slot: { hour: number; minute?: number }) => `${pad(Number(slot.hour))}:${pad(Number(slot.minute || 0))}`;
export const dayLabel = (iso: string, now = new Date()) => {
  const today = todayISO(now);
  if (iso === today) return "Bugün";
  if (iso === addDays(today, 1)) return "Yarın";
  if (iso === addDays(today, -1)) return "Dün";
  const d = fromISO(iso);
  return `${DAY_SHORT[d.getDay()]} ${pad(d.getDate())}.${pad(d.getMonth() + 1)}`;
};
export const slotLabel = (slot: LeadSlot, now = new Date()) => `${dayLabel(slot.date, now)} ${timeLabel(slot)}`;
export const slotKey = (slot: { date: string; hour: number; minute?: number }) => `${slot.date}-${Number(slot.hour)}-${Number(slot.minute || 0)}`;

/** Saatin gerçek zamanı: gece saati (00–05) ertesi takvim gününe düşer. */
export function slotTime(slot: { date: string; hour: number; minute?: number }): number {
  const d = fromISO(slot.date);
  if (Number(slot.hour) < 6) d.setDate(d.getDate() + 1);
  d.setHours(Number(slot.hour), Number(slot.minute || 0), 0, 0);
  return d.getTime();
}

/** "21", "21:30", "2130", "21.30" → { hour, minute }; geçersizse null. */
export function parseTime(text: string): { hour: number; minute: number } | null {
  const raw = text.trim().replace(/[.,\s]/g, ":");
  const m = /^(\d{1,2})(?::?(\d{2}))?$/.exec(raw);
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2] || 0);
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

/** Önümüzdeki `count` gün (bugünden): tarih seçici çipleri. */
export const nextDays = (count = 14, now = new Date()) => Array.from({ length: count }, (_, i) => addDays(todayISO(now), i));

/** Satırın sıradaki (gelecekteki) saati; yoksa null. */
export function nextSlot(lead: PlanLead, now = Date.now()): LeadSlot | null {
  let best: LeadSlot | null = null;
  let bestAt = Infinity;
  for (const slot of lead.slots || []) {
    const at = slotTime(slot);
    // Maç saatinden 2 saat sonrasına kadar "sıradaki" sayılır.
    if (at >= now - 2 * 3600_000 && at < bestAt) {
      best = slot;
      bestAt = at;
    }
  }
  return best;
}

/* ─────────────────────────── arama / süzme ─────────────────────────── */

export const fold = (text: string) =>
  String(text || "")
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i")
    .replace(/ş/g, "s")
    .replace(/ç/g, "c")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ö/g, "o");

export function matchesLead(lead: PlanLead, query: string): boolean {
  const q = fold(query).trim();
  if (!q) return true;
  const hay = fold([lead.team_name, lead.note, lead.venue_name, lead.contact?.name, lead.contact?.phone, ...(lead.slots || []).map((s) => s.venue_name)].filter(Boolean).join(" "));
  return q.split(/\s+/).every((word) => hay.includes(word));
}

export type LeadFilter = LeadStatus | "open" | "all";

export function filterLeads(leads: PlanLead[], filter: LeadFilter, query: string): PlanLead[] {
  return leads.filter((lead) => {
    if (filter === "open" && !OPEN_STATUSES.includes(lead.status)) return false;
    if (filter !== "open" && filter !== "all" && lead.status !== filter) return false;
    return matchesLead(lead, query);
  });
}

/** Önce sıradaki saati yakın olanlar, saati olmayanlar sonra (kendi sıralarıyla). */
export function sortLeads(leads: PlanLead[], now = Date.now()): PlanLead[] {
  const rank = (lead: PlanLead) => {
    const next = nextSlot(lead, now);
    return next ? slotTime(next) : Infinity;
  };
  return [...leads]
    .map((lead, index) => ({ lead, index, at: rank(lead) }))
    .sort((a, b) => (a.at === b.at ? a.index - b.index : a.at - b.at))
    .map((entry) => entry.lead);
}

export function countByStatus(leads: PlanLead[]): Record<LeadFilter, number> {
  const counts = { all: leads.length, open: 0 } as Record<LeadFilter, number>;
  for (const s of LEAD_STATUSES) counts[s.key] = 0;
  for (const lead of leads) {
    counts[lead.status] = (counts[lead.status] || 0) + 1;
    if (OPEN_STATUSES.includes(lead.status)) counts.open += 1;
  }
  return counts;
}

/** Telefonu görünür biçime getirir: "05321112233" → "0532 111 22 33". */
export function prettyPhone(phone: string): string {
  const digits = String(phone || "").replace(/\D/g, "");
  const local = digits.startsWith("90") && digits.length === 12 ? `0${digits.slice(2)}` : digits;
  if (local.length === 11 && local.startsWith("0")) {
    return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7, 9)} ${local.slice(9)}`;
  }
  return phone;
}
