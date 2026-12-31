/**
 * ARAMA MASASI — saf mantık (ekran, ağ ve React yok; testi:
 * scripts/check-call-desk.mjs).
 *
 * İki sunucu biçimi (satış masası `/sales/desk`, eski `/call-desk`) tek bir
 * `DeskItem`'a iner; ekran hangisinin çalıştığını bilmek zorunda kalmaz.
 */

import type { DeskQueue, DeskResultInput, DeskSlot, FreeSlot } from "../api/admin/callDesk";
import type { InventoryItem, Prospect, SalesOutcome, SalesQueueItem, SalesResultInput } from "../api/admin/sales";

/* ═══════════════════════════ ZAMAN ═══════════════════════════ */

const pad = (n: number) => String(n).padStart(2, "0");
const DAYS = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
const DAYS_SHORT = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];
const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const dayDiff = (a: Date, b: Date) => Math.round((startOfDay(a) - startOfDay(b)) / 86_400_000);
const fromISO = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDaysISO = (iso: string, n: number) => {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return isoOf(d);
};
export const clockOf = (hour: number, minute = 0) => `${pad(Number(hour))}:${pad(Number(minute || 0))}`;

/** "Bugün, 31 Aralık Perşembe" · "Yarın, 1 Ocak Cuma" · "4 Ocak Pazartesi" */
export function dayTitle(iso: string, now = new Date()): string {
  const d = fromISO(iso);
  const text = `${d.getDate()} ${MONTHS[d.getMonth()]} ${DAYS[d.getDay()]}`;
  const diff = dayDiff(d, now);
  return diff === 0 ? `Bugün, ${text}` : diff === 1 ? `Yarın, ${text}` : text;
}

export interface SlotTime {
  date: string;
  hour: number;
  minute?: number;
  venue_name?: string;
  starts_at?: string | null;
  label?: string | null;
  /** Karar verilmişse (aşağıdaki isNight) yeniden hesaplanmaz. */
  night?: boolean;
}
/**
 * Saat, yazıldığı günün gecesi mi (takvimde ertesi gün mü)? Kararı sahanın
 * açılışı verir: önce başlangıç anının İstanbul tarihi, yoksa sunucunun saat
 * adı; ikisi de yoksa 00:00-05:59 gece sayılır.
 */
export function isNight(slot: SlotTime): boolean {
  if (typeof slot.night === "boolean") return slot.night;
  const start = slot.starts_at ? new Date(slot.starts_at).getTime() : NaN;
  if (!Number.isNaN(start)) return new Date(start + 3 * 3_600_000).toISOString().slice(0, 10) > slot.date.slice(0, 10);
  return slot.label ? slot.label.includes(" gecesi ") : Number(slot.hour) < 6;
}
const dayMonth = (iso: string) => {
  const d = fromISO(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
};
/** "4 Ocak Pazartesi 21:00" · gece: "1 Ocak Cuma gecesi 01:00 (2 Ocak)" */
export const slotText = (slot: SlotTime) => {
  const day = `${dayMonth(slot.date)} ${DAYS[fromISO(slot.date).getDay()]}`;
  const time = clockOf(slot.hour, slot.minute);
  return [isNight(slot) ? `${day} gecesi ${time} (${dayMonth(addDaysISO(slot.date, 1))})` : `${day} ${time}`, slot.venue_name].filter(Boolean).join(", ");
};

/** Saatin eki okunuşa göre: 19:00'da · 20:00'de · 15:00'te · 20:30'da */
export function atClock(d: Date): string {
  const [h, m] = [d.getHours(), d.getMinutes()];
  const n = m || h;
  const ones = ["", "de", "de", "te", "te", "te", "da", "de", "de", "da"];
  const tens = ["da", "da", "de", "da", "ta", "de"];
  return `${clockOf(h, m)}'${n % 10 ? ones[n % 10] : tens[n / 10]}`;
}
/** Bugün ileride aranacak kaydın zamanı: "Bugün 19:00'da" */
export function laterText(value: string | null | undefined, now = new Date()): string {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return "Bugün ileride";
  const diff = dayDiff(d, now);
  return `${diff <= 0 ? "Bugün" : diff === 1 ? "Yarın" : `${d.getDate()} ${MONTHS[d.getMonth()]}`} ${atClock(d)}`;
}

/** "Bugün 19:00" · "Cum 11:00" · "2 gün gecikti" */
export function dueText(value: string | null | undefined, now = new Date()): string {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return "";
  const time = clockOf(d.getHours(), d.getMinutes());
  const diff = dayDiff(d, now);
  if (d <= now) return diff === 0 ? `Bugün ${time}, gecikti` : diff === -1 ? "Dünden kaldı" : `${-diff} gün gecikti`;
  return diff === 0 ? `Bugün ${time}` : diff === 1 ? `Yarın ${time}` : diff < 7 ? `${DAYS_SHORT[d.getDay()]} ${time}` : `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)} ${time}`;
}

/** Geçmiş görüşmenin zamanı: "bugün 13:22" · "dün" · "5 gün önce" */
export function agoText(value: string | null | undefined, now = new Date()): string {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return "";
  const days = dayDiff(now, d);
  return days <= 0 ? `bugün ${clockOf(d.getHours(), d.getMinutes())}` : days === 1 ? "dün" : `${days} gün önce`;
}

/** Sonraki arama için hazır zamanlar; geçmişte kalan ve 20 dakikadan yakın olan gösterilmez. */
export function nextCallPresets(now = new Date()): { key: string; label: string; at: Date }[] {
  const at = (days: number, hour: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour, 0, 0, 0);
  const soon = new Date(now.getTime() + 3_600_000);
  return [
    { key: "hour", label: "1 saat sonra", at: soon },
    { key: "evening", label: "Bu akşam 19:00", at: at(0, 19) },
    { key: "tomorrow", label: "Yarın 11:00", at: at(1, 11) },
    { key: "tomorrow-evening", label: "Yarın 19:00", at: at(1, 19) },
    { key: "days", label: "3 gün sonra", at: at(3, 19) },
    { key: "week", label: "Haftaya", at: at(7, 19) },
  ].filter((p) => p.at.getTime() > now.getTime() + 20 * 60_000);
}

/* ═══════════════════════════ SÜRE ═══════════════════════════ */

export const durationText = (seconds: number) => {
  if (!seconds) return "Süre yok";
  if (seconds < 60) return `${seconds} sn`;
  const rest = seconds % 60;
  return `${Math.floor(seconds / 60)} dk${rest ? ` ${rest} sn` : ""}`;
};

/** Süre düğmeleri: bir dakikanın altında 15, üstünde 60 saniyelik adım. */
export const stepDuration = (seconds: number, dir: 1 | -1) => {
  const step = seconds + (dir < 0 ? -1 : 0) < 60 ? 15 : 60;
  return Math.max(0, Math.min(4 * 3600, seconds + dir * step));
};

/* ═══════════════════════════ SIRA ═══════════════════════════ */

export interface DeskItem {
  /** "team:12" · "prospect:4" */
  key: string;
  kind: "team" | "prospect";
  id: number;
  name: string;
  contactName: string;
  phone: string;
  whatsapp: string;
  logo: string;
  district: string;
  group: string;
  reason: string;
  note: string;
  attempts: number;
  /** Söz verilen arama zamanı. */
  nextAt: string | null;
  last: { label: string; note: string; at: string } | null;
  claimedBy: string;
  campaignId: number | null;
  campaignName: string;
  listId: string;
  /** Konuşma metninde ve WhatsApp'ta kullanılacak saat (takımın istediği / teyit edilen). */
  slot: DeskSlot | null;
}

export type GroupTone = "danger" | "warn" | "brand" | "win" | "info" | "neutral";

const GROUPS: Record<string, { label: string; tone: GroupTone }> = {
  due: { label: "Arama zamanı", tone: "danger" },
  hot: { label: "Sıcak", tone: "warn" },
  campaign: { label: "Kampanya", tone: "brand" },
  team: { label: "Takım", tone: "info" },
  overdue: { label: "Geciken", tone: "danger" },
  today: { label: "Bugün aranacak", tone: "warn" },
  new: { label: "Yeni", tone: "brand" },
  after: { label: "Maç sonrası", tone: "win" },
  lapsed: { label: "Kopan takım", tone: "warn" },
  list: { label: "Listeden", tone: "info" },
  waiting: { label: "Haber bekleyen", tone: "warn" },
  stale: { label: "Uzun süredir aranmadı", tone: "neutral" },
  prospect: { label: "Aday", tone: "brand" },
  later: { label: "Bugün ileride", tone: "neutral" },
};
export const groupMeta = (key: string) => GROUPS[key] ?? { label: "Sırada", tone: "neutral" as GroupTone };

export const itemKey = (kind: string, id: number) => `${kind}:${id}`;

const text = (value: unknown) => String(value ?? "").trim();

export function fromSalesQueue(queue: SalesQueueItem[] | undefined, now = new Date()): DeskItem[] {
  return (queue ?? []).map((q) => ({
    key: itemKey(q.kind, q.id),
    kind: q.kind,
    id: Number(q.id),
    name: text(q.name) || text(q.contact_name) || "Adsız kayıt",
    contactName: text(q.contact_name),
    phone: text(q.phone),
    whatsapp: text(q.whatsapp) || text(q.phone),
    logo: text(q.logo),
    district: text(q.district),
    group: q.group,
    reason: q.group === "later" ? `${laterText(q.next_call_at, now)} aranacak` : text(q.reason),
    note: text(q.note),
    attempts: Number(q.attempts) || 0,
    nextAt: q.next_call_at ?? null,
    last: q.last_call ? { label: text(q.last_call.label), note: text(q.last_call.note), at: q.last_call.at } : null,
    claimedBy: text(q.claimed_by),
    campaignId: q.campaign_id ?? null,
    campaignName: text(q.campaign_name),
    listId: "",
    slot: null,
  }));
}

/** Eski sunucunun sırası: takımlar, iletişim bilgisi ayrı haritadadır. */
export function fromDeskQueue(data: DeskQueue | undefined, now = new Date()): DeskItem[] {
  return (data?.items ?? []).map((q) => {
    const contact = data?.teams?.[q.team_id];
    const main = q.reasons?.[0];
    const list = q.reasons?.find((r) => r.type === "list");
    const phone = text(contact?.manager?.phone) || text(contact?.whatsapp);
    const reason =
      q.group === "overdue" || q.group === "today"
        ? dueText(q.at, now)
        : q.group === "after" && main?.match
          ? `${slotText(main.match.slot)} maçı bitti`
          : q.group === "lapsed" && main?.days_since
            ? `${main.days_since} gündür maç yapmadı`
            : q.group === "list"
              ? text(main?.list_name)
              : q.group === "stale" && !q.last_call
                ? "Hiç aranmadı"
                : "";
    return {
      key: itemKey("team", q.team_id),
      kind: "team" as const,
      id: Number(q.team_id),
      name: q.team_name,
      contactName: text(contact?.manager?.name),
      phone,
      whatsapp: text(contact?.whatsapp) || phone,
      logo: text(q.team_logo),
      district: "",
      group: q.group,
      reason,
      note: text(q.note),
      attempts: Number(list?.attempts) || 0,
      nextAt: null,
      last: q.last_call ? { label: text(q.last_call.outcome_label), note: text(q.last_call.note), at: q.last_call.created_at } : null,
      claimedBy: "",
      campaignId: null,
      campaignName: "",
      listId: text(list?.list_id),
      slot: q.slots?.[0] ?? null,
    };
  });
}

/**
 * Ekrandaki sıra: gönderilmeyi bekleyen kayıtlar ve az önce sonucu yazılanlar
 * düşer, "Sonraya bırak" denenler sona gider, Adaylar'dan seçilen en öne gelir.
 * Bugün ileri saate söz verilenler (later) atlananlardan da sonradır.
 */
export function visibleQueue(items: DeskItem[], opts: { hidden?: ReadonlySet<string>; skipped?: readonly string[]; pinned?: DeskItem | null }): DeskItem[] {
  const { hidden, skipped = [], pinned } = opts;
  const list = items.filter((i) => !hidden?.has(i.key) && i.key !== pinned?.key);
  const rank = (i: DeskItem) => skipped.indexOf(i.key);
  const now = list.filter((i) => i.group !== "later");
  const later = list.filter((i) => i.group === "later").sort((a, b) => (a.nextAt ?? "~").localeCompare(b.nextAt ?? "~"));
  const ordered = [...now.filter((i) => rank(i) < 0), ...now.filter((i) => rank(i) >= 0).sort((a, b) => rank(a) - rank(b)), ...later];
  return pinned && !hidden?.has(pinned.key) ? [pinned, ...ordered] : ordered;
}

/** Kart olarak gelecekler ile söz verilen saati bekleyenler ayrı durur. */
export const splitQueue = (items: DeskItem[], pinnedKey?: string | null) => ({
  ready: items.filter((i) => i.group !== "later" || i.key === pinnedKey),
  later: items.filter((i) => i.group === "later" && i.key !== pinnedKey),
});

/** Bilgisi azalmış kayıt (cihazda saklanan arama, reddedilen sonuç): yalnız kimlik ve ad. */
export const bareItem = (p: { kind: "team" | "prospect"; id: number; name: string; campaignId?: number | null; listId?: string }): DeskItem => ({
  key: itemKey(p.kind, p.id),
  kind: p.kind,
  id: p.id,
  name: p.name,
  contactName: "",
  phone: "",
  whatsapp: "",
  logo: "",
  district: "",
  group: "",
  reason: "",
  note: "",
  attempts: 0,
  nextAt: null,
  last: null,
  claimedBy: "",
  campaignId: p.campaignId ?? null,
  campaignName: "",
  listId: p.listId ?? "",
  slot: null,
});

/** Aday artık takımsa (maç aldı) takım olarak aranır; takımı bilinmiyorsa aranamaz (null). */
export function fromProspect(p: Prospect, now = new Date()): DeskItem | null {
  const won = p.status === "won";
  if (won && !p.team_id) return null;
  return {
    ...bareItem({ kind: won ? "team" : "prospect", id: won ? Number(p.team_id) : p.id, name: p.team_name }),
    contactName: text(p.contact_name),
    phone: text(p.phone),
    whatsapp: text(p.phone),
    district: text(p.district),
    group: won ? "team" : "prospect",
    reason: p.next_call_at ? dueText(p.next_call_at, now) : "",
    note: text(p.note),
    attempts: p.attempts ?? 0,
    nextAt: p.next_call_at ?? null,
  };
}

/* ═══════════════════════════ SONUÇLAR ═══════════════════════════ */

export const NOTE_MAX = 500;

export interface ResultDraft {
  outcome: string;
  note: string;
  reason?: string;
  at?: Date;
  slots: ShowSlot[];
  seconds: number;
  league?: { league_id: number; season_id: number } | null;
  teamId?: number;
  createAnyway?: boolean;
  cityId?: number;
}

/**
 * Sonucun gövdesi. Biçim aramanın yapıldığı sunucuya göredir (`sales`); aday
 * hiçbir koşulda takım ucuna yazılmaz: aynı numaralı takımın geçmişine düşerdi.
 */
export function resultBody(item: Pick<DeskItem, "kind" | "id" | "campaignId" | "listId">, sales: boolean, d: ResultDraft): SalesResultInput | DeskResultInput {
  const note = d.note.trim().slice(0, NOTE_MAX);
  if (sales) {
    const slot = d.slots[0];
    return {
      kind: item.kind,
      id: item.id,
      outcome: d.outcome as SalesOutcome,
      note: note || undefined,
      reason: d.reason,
      next_call_at: d.at?.toISOString(),
      slot: slot ? { venue_id: slot.venueId, date: slot.date, hour: slot.hour, minute: slot.minute } : undefined,
      duration_seconds: d.seconds || undefined,
      campaign_id: item.campaignId ?? undefined,
      city_id: d.cityId,
      league_id: d.league?.league_id,
      season_id: d.league?.season_id,
      team_id: d.teamId,
      create_anyway: d.createAnyway,
    };
  }
  if (item.kind !== "team") throw new Error("Aday sonucu bu bağlantıyla kaydedilemez. Sayfayı yenileyip yeniden deneyin.");
  return {
    teamId: item.id,
    outcome: d.outcome,
    note,
    reason: d.reason,
    callbackAt: d.at?.toISOString(),
    durationSeconds: d.seconds || undefined,
    listId: item.listId || undefined,
    options: d.slots.length ? d.slots.map((s) => ({ venueId: s.venuePublicId, date: s.date, hour: s.hour, minute: s.minute })) : undefined,
  };
}

/** Reddedilen kaydı düzeltmek için: gövdeden sayfanın alanları geri okunur. */
export function draftFromBody(body: Record<string, unknown>, sales: boolean) {
  const at = body[sales ? "next_call_at" : "callbackAt"];
  const one = body.slot as { venue_id: number; date: string; hour: number; minute: number } | undefined;
  const many = (body.options as { venueId: string; date: string; hour: number; minute: number }[] | undefined) ?? [];
  const same = (s: ShowSlot, x: { date: string; hour: number; minute: number }) => s.date === x.date && s.hour === Number(x.hour) && s.minute === Number(x.minute || 0);
  return {
    outcome: String(body.outcome ?? ""),
    note: String(body.note ?? ""),
    seconds: Number(body[sales ? "duration_seconds" : "durationSeconds"]) || 0,
    at: typeof at === "string" ? new Date(at) : null,
    league: body.league_id && body.season_id ? { league_id: Number(body.league_id), season_id: Number(body.season_id) } : null,
    hasSlot: Boolean(one || many.length),
    pick: (slots: ShowSlot[]) => slots.filter((s) => (one ? s.venueId === Number(one.venue_id) && same(s, one) : many.some((x) => s.venuePublicId === x.venueId && same(s, x)))),
  };
}

/** time: arama zamanı sorulur · slot: saat sorulur · reason: neden sorulur · confirm: emin misin */
export type OutcomeStep = "time" | "slot" | "reason" | "confirm";

export interface OutcomeDef {
  key: string;
  label: string;
  icon: string;
  tone: GroupTone;
  step?: OutcomeStep;
  /** Adım atlanabilir ("Zaman seçmeden kaydet"). */
  optional?: boolean;
}

/** Satış masası (başparmağa en yakın satır en sık kullanılanlardır). */
export const SALES_OUTCOMES: OutcomeDef[] = [
  { key: "declined", label: "İstemiyor", icon: "close-circle-outline", tone: "danger", step: "reason" },
  { key: "interested", label: "İlgileniyor", icon: "heart-outline", tone: "info", step: "time", optional: true },
  { key: "offered", label: "Teklif verdim", icon: "pricetag-outline", tone: "brand", step: "slot" },
  { key: "callback", label: "Geri ara", icon: "alarm-outline", tone: "warn", step: "time" },
  { key: "no_answer", label: "Cevap yok", icon: "call-outline", tone: "neutral" },
  { key: "booked", label: "Maç aldı", icon: "football-outline", tone: "win", step: "slot" },
];
export const SALES_MINOR: OutcomeDef[] = [
  { key: "busy", label: "Meşgul", icon: "remove-circle-outline", tone: "neutral" },
  { key: "wrong_number", label: "Yanlış numara", icon: "help-circle-outline", tone: "neutral" },
  { key: "dnc", label: "Aranmasın", icon: "ban-outline", tone: "danger", step: "confirm" },
];
/** Eski sunucu: call-desk/results sonuçları. */
export const DESK_OUTCOMES: OutcomeDef[] = [
  { key: "declined", label: "İstemiyor", icon: "close-circle-outline", tone: "danger", step: "reason" },
  { key: "messaged", label: "Mesaj attım", icon: "chatbubble-outline", tone: "brand" },
  { key: "thinking", label: "Düşünüyor", icon: "hourglass-outline", tone: "info" },
  { key: "callback", label: "Geri ara", icon: "alarm-outline", tone: "warn", step: "time" },
  { key: "no_answer", label: "Cevap yok", icon: "call-outline", tone: "neutral" },
  { key: "interested", label: "Maç istiyor", icon: "football-outline", tone: "win", step: "slot" },
];

export const DECLINE_REASONS = [
  { key: "squad", label: "Kadro eksik" },
  { key: "time", label: "Gün / saat uymadı" },
  { key: "price", label: "Ücret" },
  { key: "venue", label: "Saha uzak ya da uygun değil" },
  { key: "opponent", label: "Rakip uygun değil" },
  { key: "other_league", label: "Başka yerde oynuyor" },
  { key: "break", label: "Ara verdi" },
  { key: "other", label: "Diğer" },
];

/* ═══════════════════════════ VİTRİN ═══════════════════════════ */

export interface ShowSlot {
  key: string;
  venueId: number;
  /** Eski sunucuda saate takım yazmak için sahanın genel kimliği. */
  venuePublicId: string;
  venueName: string;
  district: string;
  date: string;
  hour: number;
  minute: number;
  night: boolean;
  half: boolean;
  opponent: { team_id: number; team_name: string } | null;
  fee: number | null;
  suitable: number | null;
  hold: InventoryItem["hold"];
}

export const fromInventory = (items: InventoryItem[] | undefined): ShowSlot[] =>
  (items ?? []).map((i) => ({
    key: i.key || `${i.venue_id}|${i.date}|${i.hour}|${i.minute}`,
    venueId: Number(i.venue_id),
    venuePublicId: text(i.venue_public_id),
    venueName: i.venue_name,
    district: text(i.district),
    date: i.date,
    hour: Number(i.hour),
    minute: Number(i.minute || 0),
    night: isNight(i),
    half: i.status === "half",
    opponent: i.opponent,
    fee: i.fee ?? null,
    suitable: i.suitable_teams == null && i.suitable_prospects == null ? null : (i.suitable_teams || 0) + (i.suitable_prospects || 0),
    hold: i.hold ?? null,
  }));

/** Eski sunucu yarım saatte bir verir; aynı sahada çakışan (60 dakikadan yakın) boş saatler tek satılır. */
function withoutOverlap(items: FreeSlot[]): FreeSlot[] {
  const taken = items.filter((i) => i.status === "awaiting");
  for (const slot of items.filter((i) => i.status !== "awaiting").sort((a, b) => order(a) - order(b))) {
    const clash = taken.some((t) => t.venue_id === slot.venue_id && t.date === slot.date && Math.abs(order(t) - order(slot)) < 60);
    if (!clash) taken.push(slot);
  }
  return taken;
}

export const fromFreeSlots = (items: FreeSlot[] | undefined): ShowSlot[] =>
  withoutOverlap(items ?? []).map((i) => ({
    key: `${i.venue_id}|${i.date}|${i.hour}|${i.minute}`,
    venueId: Number(i.venue_id),
    venuePublicId: i.venue_public_id,
    venueName: i.venue_name,
    district: "",
    date: i.date,
    hour: Number(i.hour),
    minute: Number(i.minute || 0),
    night: isNight(i),
    half: i.status === "awaiting",
    opponent: i.opponent,
    fee: null,
    suitable: null,
    hold: null,
  }));

/** Süresi dolan tutma yok sayılır. */
export const liveHolds = (slots: ShowSlot[], now = Date.now()): ShowSlot[] => slots.map((s) => (s.hold && new Date(s.hold.expires_at).getTime() <= now ? { ...s, hold: null } : s));
/** En yakın tutma bitişi (ms); tutma yoksa null. */
export const nextHoldEnd = (slots: ShowSlot[], now = Date.now()): number | null => {
  const ends = slots.map((s) => (s.hold ? new Date(s.hold.expires_at).getTime() : NaN)).filter((t) => t > now);
  return ends.length ? Math.min(...ends) : null;
};

/** Saat bu kişi için mi tutuluyor? */
export const heldFor = (slot: ShowSlot, who: { kind: string; id: number } | null) => Boolean(who && slot.hold?.mine && slot.hold.kind === who.kind && Number(slot.hold.ref_id) === who.id);

/** Konuşmada önerilecek saat: bu kişiye tutulan, sonra rakip bekleyen, sonra en yakın boş saat. Başkası için tutulan verilmez. */
export function suggestSlot(slots: ShowSlot[], who: { kind: string; id: number } | null = null): ShowSlot | null {
  const free = slots.filter((s) => (!s.hold || heldFor(s, who)) && !(s.half && who?.kind === "team" && s.opponent?.team_id === who.id));
  return free.find((s) => s.hold) ?? free.find((s) => s.half) ?? free[0] ?? null;
}

/** Gece saatleri yazıldığı günün sonuna düşer. */
function order(s: SlotTime) {
  return (isNight(s) ? Number(s.hour) + 24 : Number(s.hour)) * 60 + Number(s.minute || 0);
}

export interface ShowDay {
  date: string;
  half: ShowSlot[];
  venues: { id: number; name: string; district: string; slots: ShowSlot[] }[];
  openCount: number;
}

/** Gün gün: önce rakip bekleyen saatler, sonra saha saha boş saatler. */
export function groupShow(slots: ShowSlot[]): ShowDay[] {
  const map = new Map<string, ShowDay>();
  for (const slot of [...slots].sort((a, b) => (a.date === b.date ? order(a) - order(b) : a.date < b.date ? -1 : 1))) {
    let day = map.get(slot.date);
    if (!day) map.set(slot.date, (day = { date: slot.date, half: [], venues: [], openCount: 0 }));
    if (slot.half) {
      day.half.push(slot);
      continue;
    }
    day.openCount += 1;
    let venue = day.venues.find((v) => v.id === slot.venueId);
    if (!venue) day.venues.push((venue = { id: slot.venueId, name: slot.venueName, district: slot.district, slots: [] }));
    venue.slots.push(slot);
  }
  return [...map.values()];
}

/** Günün WhatsApp metni. Başkasının tuttuğu saat paylaşılmaz. */
export function shareDayText(day: ShowDay): string {
  const free = (s: ShowSlot) => !s.hold || s.hold.mine;
  const time = (s: ShowSlot) => (isNight(s) ? slotText(s) : clockOf(s.hour, s.minute));
  const lines = [`${dayTitle(day.date, new Date(0))} boş maç saatlerimiz:`];
  const half = day.half.filter(free);
  if (half.length) {
    lines.push("", "Rakip hazır:");
    half.forEach((s) => lines.push(`${time(s)}, ${s.venueName}${s.opponent ? ` (rakip: ${s.opponent.team_name})` : ""}`));
  }
  const venues = day.venues.map((v) => ({ ...v, slots: v.slots.filter(free) })).filter((v) => v.slots.length);
  if (venues.length) {
    lines.push("", half.length ? "Diğer saatler:" : "");
    venues.forEach((v) => lines.push(`${v.name}${v.district ? `, ${v.district}` : ""}: ${v.slots.map(time).join(", ")}`));
  }
  lines.push("", "Takımınız için uygun olan saati yazmanız yeterli.");
  return lines.join("\n").replace(/\n{3,}/g, "\n\n");
}

export function shareSlotText(s: ShowSlot): string {
  const when = slotText(s);
  const place = [s.venueName, s.district].filter(Boolean).join(", ");
  return s.half && s.opponent
    ? `Merhaba, ${when} için ${place} sahasında ${s.opponent.team_name} rakip arıyor. Oynamak ister misiniz?`
    : `Merhaba, ${when} için ${place} sahasında yerimiz var. Maç ister misiniz?`;
}

/* ═══════════════════════════ METİNLER ═══════════════════════════ */

const NAMES: Record<string, string> = { takim: "takım", ucret: "ücret", temsilci: "adınız", ben: "adınız" };

/**
 * {takim} {yetkili} {temsilci} {saat} {saha} {ucret} (ve eski {takım} {tarih}
 * {ben}). Yetkili adı bilinmiyorsa cümleden düşer; diğer eksikler "[saat]" gibi görünür.
 */
export function fillTalk(template: string, vars: { team?: string; contact?: string; agent?: string; slot?: SlotTime | null; fee?: string }): string {
  const first = text(vars.contact).split(/\s+/)[0] || "";
  const slot = vars.slot ?? null;
  const night = Boolean(slot && isNight(slot));
  const day = slot ? `${dayTitle(slot.date, new Date(0))}${night ? " gecesi" : ""}` : "";
  const clock = slot ? `${clockOf(slot.hour, slot.minute)}${night ? ` (${dayMonth(addDaysISO(slot.date, 1))})` : ""}` : "";
  const map: Record<string, string> = {
    takim: text(vars.team),
    temsilci: text(vars.agent).split(/\s+/)[0] || "",
    ben: text(vars.agent).split(/\s+/)[0] || "",
    tarih: day,
    gün: day,
    saat: clock,
    saha: text(slot?.venue_name),
    ucret: text(vars.fee),
  };
  // Satış metninde tarih ayrı yer tutucu değildir: {saat} günü de taşır.
  if (slot && !/\{(tarih|gün)\}/.test(template)) map.saat = `${day} ${map.saat}`;
  return String(template || "")
    .replace(/\s*\{(yetkili|kişi)\}/g, first ? ` ${first}` : "")
    .replace(/\{([^{}\n]{1,24})\}/g, (whole, raw: string) => {
      const key = raw.trim().replace("takım", "takim").replace("ücret", "ucret");
      return key in map ? map[key] || `[${NAMES[key] ?? key}]` : whole;
    })
    .replace(/^ /, "");
}
