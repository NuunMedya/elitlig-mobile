import { del, get, post, put, type QueryParams } from "../../http";

/**
 * RAPOR UÇLARI — web services/{sessionAdminApi, panelActivityApi,
 * careerReportApi, cityEconomyApi}.js ile birebir.
 *
 *   /api/admin/sessions…            açık oturumlar (yalnız admin; 403 ADMIN_ONLY)
 *   /api/admin/panel-activity…      panel hareketleri (yalnız admin)
 *   /api/admin/career…              görev ve XP raporu (career.view; yazma career.manage)
 *   /api/admin/city2…               Elit Lira raporları (career.view; düzeltme career.manage)
 */

export const reportKeys = {
  sessions: ["admin", "sessions"] as const,
  panel: ["admin", "panel-activity"] as const,
  career: ["admin", "career"] as const,
  city: ["admin", "city2"] as const,
};

const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

/* ═════════════════════════════ AÇIK OTURUMLAR ═════════════════════════════ */

export interface SessionUser {
  id: number | string;
  fullName?: string | null;
  username?: string | null;
  role?: string | null;
  city?: string | null;
}
export interface AdminSession {
  sid: string;
  user?: SessionUser;
  client?: "web" | "mobile" | "desktop" | string;
  device_type?: string | null;
  device_name?: string | null;
  ip?: string | null;
  last_ip?: string | null;
  state: "active" | string;
  is_current?: boolean;
  created_at?: string | null;
  last_seen_at?: string | null;
  revoked_at?: string | null;
  expires_at?: string | null;
  end_reason?: string | null;
}
export interface SessionList {
  items: AdminSession[];
  nextCursor: string | number | null;
}
export interface SessionSummary {
  active: number;
  users: number;
  byClient: Record<string, number>;
}
export interface SessionFilters {
  q?: string;
  client?: string;
  role?: string;
  userId?: string;
}

export const SESSION_CLIENTS = [
  { key: "web", label: "Web tarayıcısı", short: "Web" },
  { key: "mobile", label: "Mobil uygulama", short: "Mobil" },
  { key: "desktop", label: "Mac uygulaması", short: "Mac" },
];
export const clientLabel = (client?: string | null) => SESSION_CLIENTS.find((c) => c.key === client)?.label ?? client ?? "—";

const END_REASONS: Record<string, string> = {
  admin: "Admin sonlandırdı",
  admin_all: "Admin tüm cihazlardan çıkış yaptırdı",
  logout: "Kullanıcı çıkış yaptı",
  password_change: "Şifre değişikliğiyle kapandı",
  account_blocked: "Hesap erişime kapatıldı",
  expired: "Süresi doldu",
};
export const endReasonLabel = (reason?: string | null) => (reason && END_REASONS[reason]) || "Sonlandırıldı";
export const isRevocable = (s: AdminSession) => s.state === "active" && !s.is_current;
export const sessionUserName = (u?: SessionUser) => u?.fullName || u?.username || (u?.id != null ? `Kullanıcı #${u.id}` : "Bilinmeyen kullanıcı");

export function groupSessionsByUser(items: AdminSession[]): { user: SessionUser; sessions: AdminSession[] }[] {
  const groups = new Map<string, { user: SessionUser; sessions: AdminSession[] }>();
  for (const item of items) {
    const id = String(item.user?.id ?? "?");
    if (!groups.has(id)) groups.set(id, { user: item.user ?? { id }, sessions: [] });
    groups.get(id)!.sessions.push(item);
  }
  return [...groups.values()];
}

export async function getSessions(status: "active" | "ended", filters: SessionFilters, cursor: string | number | null): Promise<SessionList> {
  const query: QueryParams = { status, limit: 100, q: filters.q, client: filters.client, role: filters.role, user_id: filters.userId, before: cursor ?? undefined };
  const data = await get<Partial<SessionList>>("/api/admin/sessions", query);
  return { items: arr(data?.items), nextCursor: data?.nextCursor ?? null };
}
export const getSessionSummary = () => get<SessionSummary>("/api/admin/sessions/summary");
export const revokeSessions = (sids: string[]) => post<{ revoked?: number }>("/api/admin/sessions/revoke", { sids });
export const revokeUserSessions = (userId: number | string) =>
  post<{ revoked?: number; allTokensInvalidated?: boolean }>("/api/admin/sessions/revoke-user", { user_id: userId });

/* ═════════════════════════════ PANEL HAREKETLERİ ═════════════════════════════ */

export const PANEL_PERIODS = [
  { key: "today", label: "Bugün", days: 1, offset: 0 },
  { key: "yesterday", label: "Dün", days: 1, offset: 1 },
  { key: "7", label: "Son 7 gün", days: 7, offset: 0 },
  { key: "30", label: "Son 30 gün", days: 30, offset: 0 },
  { key: "90", label: "Son 90 gün", days: 90, offset: 0 },
  { key: "custom", label: "Tarih seç", days: 0, offset: 0 },
];
const pad = (n: number) => String(n).padStart(2, "0");
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function periodRange(key: string, custom: { from?: string; to?: string } = {}, now = new Date()) {
  if (key === "custom") return { from: custom.from || dayKey(now), to: custom.to || dayKey(now) };
  const p = PANEL_PERIODS.find((x) => x.key === key) ?? PANEL_PERIODS[2];
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() - p.offset);
  const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - (p.days - 1));
  return { from: dayKey(start), to: dayKey(end) };
}

export interface PanelUser {
  user_id: number;
  fullName?: string | null;
  username?: string | null;
  role?: string | null;
  city?: string | null;
  online?: boolean;
  activeMinutes: number;
  activeDays: number;
  sessions: number;
  pageViews: number;
  distinctPages: number;
  actions: number;
  deletes: number;
  failed: number;
  lastSeen?: string | null;
  lastPage?: string | null;
  topPages: { route: string; views: number }[];
}
export interface PanelOverview {
  totals: { activeUsers: number; activeMinutes: number; sessions: number; pageViews: number; distinctPages: number; actions: number; deletes: number; failed: number };
  users: PanelUser[];
  inactiveUsers: PanelUser[];
  topPages: { route: string; views: number; visitors: number; avgSeconds: number }[];
  topActions: { action: string; count: number; users: number; deletes?: number }[];
  daily: { day: string; pageViews: number; actions: number; users: number }[];
  truncated?: boolean;
}
export interface PanelEvent {
  id: number | string;
  kind: string;
  at: string;
  route?: string;
  url?: string;
  action?: string;
  method?: string;
  status_code?: number | null;
  entity_id?: string | number | null;
  dwellSeconds?: number | null;
}
export interface PanelUserDetail {
  user?: PanelUser;
  totals: { activeMinutes: number; pageViews: number; distinctPages: number; actions: number; sessions: number };
  pages: { route: string; views: number; totalSeconds: number }[];
  sessions: { startAt: string; endAt: string; minutes: number; pageViews: number; actions: number; events: PanelEvent[] }[];
  truncated?: boolean;
}
export interface PanelPageDetail {
  totals: { views: number; visitors: number; avgSeconds: number; totalSeconds: number };
  visitors: { user_id: number; fullName?: string | null; username?: string | null; role?: string | null; city?: string | null; views: number; lastAt: string }[];
  recent: { id: number | string; at: string; username?: string | null; user_id: number; dwellSeconds?: number | null }[];
}
export interface PanelQuery extends Record<string, string | undefined> {
  from: string;
  to: string;
  scope: string;
  role?: string;
}
export const getPanelOverview = async (q: PanelQuery): Promise<PanelOverview> => {
  const data = await get<Partial<PanelOverview>>("/api/admin/panel-activity/overview", q);
  if (!data?.totals) throw new Error("Panel hareketleri yüklenemedi. Tekrar deneyin.");
  return { ...(data as PanelOverview), users: arr(data.users), inactiveUsers: arr(data.inactiveUsers), topPages: arr(data.topPages), topActions: arr(data.topActions), daily: arr(data.daily) };
};
export const getPanelUser = (userId: number, q: PanelQuery) => get<PanelUserDetail>(`/api/admin/panel-activity/users/${encodeURIComponent(String(userId))}`, q);
export const getPanelPage = (route: string, q: PanelQuery) => get<PanelPageDetail>("/api/admin/panel-activity/pages", { ...q, route });

/* ═════════════════════════════ GÖREV VE XP RAPORU ═════════════════════════════ */

export const CAREER_KINDS = [
  { key: "", label: "Tüm üyeler" },
  { key: "player", label: "Oyuncular" },
  { key: "fan", label: "Taraftarlar" },
  { key: "president", label: "Takım başkanları" },
];
export const TIER_LABELS: Record<number, string> = { 1: "Kolay", 2: "Orta", 3: "Zor" };
export const LAYER_LABELS: Record<string, string> = { saha: "Saha", tribun: "Seyirci", arena: "Oyunlar" };
export const MIN_QUESTS = [0, 1, 5, 10, 20, 30, 40];

export interface CareerWeek {
  key: string;
  starts_at: string;
  ends_at: string;
  current?: boolean;
  finished?: boolean;
}
export interface CareerLeader {
  user_id: number;
  name: string;
  team_name?: string | null;
  city?: string | null;
  value: number;
}
export interface CareerOverview {
  week?: CareerWeek;
  weeks: CareerWeek[];
  cities: { id: number; name: string }[];
  last_sync_at?: string | null;
  kpis: Record<string, number> & { bonuses?: Record<string, number> };
  layers?: Record<string, number>;
  sources?: { key: string; label: string; xp: number; users: number; count: number }[];
  quest_distribution?: { key: string; label: string; count: number }[];
  level_distribution?: { key: string; label: string; count: number }[];
  leaders?: Record<string, CareerLeader[]>;
  rules?: { quest_bonus?: Record<string, number> };
}
export interface CareerUserRow {
  user_id: number;
  name: string;
  username?: string;
  team_name?: string | null;
  city?: string | null;
  phone?: string | null;
  email?: string | null;
  is_player?: boolean;
  is_president?: boolean;
  is_management?: boolean;
  level: number;
  total_xp: number;
  total_rank?: number | null;
  week_rank?: number | null;
  week: { xp: number; quests_done: number; quest_xp: number; bonus_xp: number; active_days: number; bonuses: number[]; layers: Record<string, number>; team_quests?: number; matches?: number; arena_days?: number; predictions?: number };
}
export interface CareerUsersPage {
  rows: CareerUserRow[];
  total: number;
  has_more?: boolean;
  week?: CareerWeek;
}
export interface CareerQuestRow {
  code: string;
  title: string;
  description?: string;
  category_label: string;
  tier?: number | null;
  xp?: number | null;
  completions: number;
  share: number;
  users?: { user_id: number; name: string; team_name?: string | null; city?: string | null; week_xp: number }[];
}
export interface CareerQuestsReport {
  categories: { key: string; label: string; completions: number; quests: number }[];
  questers: number;
  pool: number;
  rows: CareerQuestRow[];
}
export interface CareerQuestView {
  title: string;
  description?: string;
  target: number;
  tier: number;
  xp: number;
  xp_custom?: boolean;
}
export interface QuestPoolRow {
  code: string;
  category: string;
  category_label: string;
  audience: string;
  custom?: boolean;
  pending?: boolean;
  enabled_now: boolean;
  enabled_next: boolean;
  base?: CareerQuestView;
  current?: CareerQuestView | null;
  next?: CareerQuestView | null;
}
export interface QuestPool {
  rows: QuestPoolRow[];
  templates: { code: string; title: string; description: string; target: number; category_label: string; audience: string }[];
  counts: { key: string; label: string; quests: number; quota: number; low?: boolean }[];
  tier_xp: Record<string, number>;
  current_week: CareerWeek;
  next_week: CareerWeek;
  pending_count: number;
  applies?: boolean;
}
export interface CareerUserDetail {
  user: { id: number; name: string; username?: string; team_name?: string | null; city?: string | null; phone?: string | null; email?: string | null; is_management?: boolean; membership?: string; player?: { position?: string } };
  week: CareerWeek;
  level: { level: number };
  total_xp: number;
  layers: Record<string, number>;
  week_stats: { xp: number; active_days: number; quests_done: number; quest_xp: number; bonus_xp: number; bonuses: number[]; layers: Record<string, number>; sources: { key: string; label: string; count: number; xp: number }[] };
  weekly_quests?: {
    done_count: number;
    total: number;
    locked?: number;
    completed: CareerQuestItem[];
    active: CareerQuestItem[];
    bonuses: { at: number; xp: number; earned: boolean }[];
    categories?: { key: string; label: string; done: number; total: number }[];
  } | null;
  completed_quests: CareerQuestItem[];
  ledger: { id?: number; source: string; source_label: string; label?: string; layer: string; xp: number; earned_at: string }[];
  history: { key: string; xp: number; quests_done: number }[];
  achievements: { code: string; title: string }[];
  sync_error?: string | null;
}
export interface CareerQuestItem {
  code: string;
  title: string;
  description?: string;
  category_label: string;
  tier?: number | null;
  xp?: number | null;
  target?: number | null;
  progress?: number | null;
  completed_at?: string | null;
}

const career = <T,>(path: string, params?: QueryParams) => get<T>(`/api/admin/career/${path}`, params, { timeout: 60_000 });
export const getCareerOverview = (scope: QueryParams) => career<CareerOverview>("overview", scope).then((d) => ({ ...d, weeks: arr<CareerWeek>(d?.weeks), cities: arr<{ id: number; name: string }>(d?.cities), kpis: d?.kpis ?? {} }));
export const getCareerUsers = (params: QueryParams) => career<CareerUsersPage>("users", params).then((d) => ({ ...d, rows: arr<CareerUserRow>(d?.rows), total: d?.total ?? 0 }));
export const getCareerQuests = (params: QueryParams) => career<CareerQuestsReport>("quests", params).then((d) => ({ ...d, categories: arr<CareerQuestsReport["categories"][number]>(d?.categories), rows: arr<CareerQuestRow>(d?.rows) }));
export const getCareerUser = (id: number, week?: string) => career<CareerUserDetail>(`users/${id}`, { week });
export const getQuestPool = () => career<QuestPool>("quest-pool");
export const updateQuest = (code: string, body: Record<string, unknown>) => put<QuestPool>(`/api/admin/career/quest-pool/${encodeURIComponent(code)}`, body);
export const createQuest = (body: Record<string, unknown>) => post<QuestPool>("/api/admin/career/quest-pool", body);
export const revertQuest = (code: string) => del<QuestPool>(`/api/admin/career/quest-pool/${encodeURIComponent(code)}/pending`);

/** Defterleri parti parti eşitler; her partiden sonra onProgress çağrılır. */
export async function syncCareerLedgers(onProgress?: (t: { total: number; processed: number; synced: number; failed: number }) => void) {
  let afterId = 0;
  let totals = { total: 0, processed: 0, synced: 0, failed: 0 };
  for (let guard = 0; guard < 2000; guard += 1) {
    const data = await post<{ total?: number; processed?: number; synced?: number; failed?: number; done?: boolean; next_after_id?: number }>("/api/admin/career/sync", { after_id: afterId, limit: 15 }, { timeout: 60_000 });
    totals = { total: data?.total || 0, processed: data?.processed || 0, synced: totals.synced + (data?.synced || 0), failed: totals.failed + (data?.failed || 0) };
    onProgress?.(totals);
    if (data?.done || !((data?.next_after_id ?? 0) > afterId)) break;
    afterId = data.next_after_id as number;
  }
  return totals;
}

/** Üye tablosunu ödül listesi için CSV'ye çevirir (web EXPORT_COLUMNS). */
export function careerUsersCsv(rows: CareerUserRow[]): string {
  const cols: [string, (r: CareerUserRow) => unknown][] = [
    ["Hafta sırası", (r) => r.week_rank ?? ""], ["Ad soyad", (r) => r.name], ["Kullanıcı adı", (r) => r.username], ["Telefon", (r) => r.phone ?? ""], ["E-posta", (r) => r.email ?? ""],
    ["İl", (r) => r.city ?? ""], ["Takım", (r) => r.team_name ?? ""], ["Tür", (r) => (r.is_player ? "Oyuncu" : "Taraftar") + (r.is_president ? " · Başkan" : "")], ["Seviye", (r) => r.level],
    ["Hafta XP", (r) => r.week.xp], ["Saha XP", (r) => r.week.layers.saha], ["Seyirci XP", (r) => r.week.layers.tribun], ["Oyunlar XP", (r) => r.week.layers.arena],
    ["Tamamlanan görev", (r) => r.week.quests_done], ["Bonus eşikleri", (r) => r.week.bonuses.join(" / ")], ["Görev XP (bonus dahil)", (r) => r.week.quest_xp + r.week.bonus_xp],
    ["Aktif gün", (r) => r.week.active_days], ["Toplam XP", (r) => r.total_xp],
  ];
  return toCsv(cols.map(([h]) => h), rows.map((r) => cols.map(([, f]) => f(r))));
}

const cell = (v: unknown) => {
  const s = String(v ?? "");
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export function toCsv(headers: string[], rows: unknown[][]): string {
  return `﻿${[headers.map(cell).join(";"), ...rows.map((r) => r.map(cell).join(";"))].join("\r\n")}`;
}

/* ═════════════════════════════ ELİT LİRA RAPORLARI ═════════════════════════════ */

export const CITY_TABS = [
  { key: "kampanya", label: "Kampanya", icon: "gift-outline" },
  { key: "ekonomi", label: "Ekonomi", icon: "stats-chart-outline" },
  { key: "akademi", label: "Akademi", icon: "school-outline" },
  { key: "supheli", label: "Şüpheli", icon: "warning-outline" },
] as const;
export type CityTab = (typeof CITY_TABS)[number]["key"];

export const RANGE_PRESETS = [
  { key: "week", label: "Bu hafta" },
  { key: "month", label: "Bu ay" },
  { key: "last30", label: "Son 30 gün" },
  { key: "last7", label: "Son 7 gün" },
  { key: "custom", label: "Özel" },
];
const addDays = (key: string, n: number) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
/** Türkiye takvim günü. */
export const trToday = (now = new Date()) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Istanbul" }).format(now);
export function presetRange(key: string, now = new Date()): { from: string; to: string } {
  const today = trToday(now);
  if (key === "week") {
    const [y, m, d] = today.split("-").map(Number);
    const weekday = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
    const from = addDays(today, -weekday);
    return { from, to: addDays(from, 6) };
  }
  if (key === "month") {
    const [y, m] = today.split("-").map(Number);
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return { from: `${today.slice(0, 7)}-01`, to: `${today.slice(0, 7)}-${pad(last)}` };
  }
  if (key === "last7") return { from: addDays(today, -6), to: today };
  return { from: addDays(today, -29), to: today };
}
export const THRESHOLD_PRESETS = [1000, 5000, 10000, 20000, 50000];
export const CAMPAIGN_SORTS = [
  { key: "earned", label: "Kazanılan EL" },
  { key: "first_reached", label: "Eşiğe ilk ulaşan" },
  { key: "balance", label: "Bakiye" },
  { key: "rung", label: "Basamak" },
  { key: "last_active", label: "Son etkinlik" },
  { key: "name", label: "Ad" },
];
export const MEMBER_KINDS = [
  { key: "", label: "Tüm üyeler" },
  { key: "player", label: "Oyuncu kartı bağlı" },
  { key: "fan", label: "Taraftar" },
];
export const KIND_LABELS: Record<string, string> = {
  production: "Üretim", bonus: "Bonus", transfer: "Oyuncu satışı", expense: "Gider (maaş + bakım)", spend: "Yükseltme harcaması", admin: "Yönetici düzeltmesi", other: "Diğer",
};
export const SEVERITY: Record<number, { label: string; tone: "danger" | "warn" | "neutral" | "info" }> = {
  3: { label: "Yüksek", tone: "danger" }, 2: { label: "Orta", tone: "warn" }, 1: { label: "Düşük", tone: "neutral" }, 0: { label: "Bilgi", tone: "info" },
};
const nf = new Intl.NumberFormat("tr-TR");
export const fmtNum = (v: unknown) => (v == null || v === "" ? "—" : nf.format(Number(v) || 0));
export const fmtEl = (v: unknown) => (v == null ? "—" : `${fmtNum(v)} EL`);
export const fmtSigned = (v: unknown) => (v == null ? "—" : `${Number(v) > 0 ? "+" : ""}${fmtNum(v)}`);

export interface CampaignRow {
  user_id: number;
  name: string;
  username?: string;
  team_name?: string | null;
  city?: string | null;
  phone?: string | null;
  earned: number;
  production: number;
  transfer?: number;
  bonus?: number;
  balance: number;
  step?: { label: string; title: string } | null;
  reached_day?: string | null;
  reached_at?: string | null;
  reach_rank?: number | null;
  last_active_at?: string | null;
}
export interface CampaignReport {
  rows: CampaignRow[];
  total: number;
  pages: number;
  note?: string;
  cities?: string[];
  summary: { members: number; earned: number; players: number; fans: number; with_phone: number; reached?: number };
}
export const getCampaign = (params: QueryParams) => get<CampaignReport>("/api/admin/city2/campaign", params, { timeout: 90_000 }).then((d) => ({ ...d, rows: arr<CampaignRow>(d?.rows), summary: d?.summary ?? ({} as CampaignReport["summary"]) }));
/** Sunucunun ürettiği kampanya CSV'si (UTF-8 BOM, ";"). Sunucu dışa aktarımı işlem kaydına yazar. */
export const getCampaignCsv = (params: QueryParams) => get<string>("/api/admin/city2/campaign.csv", params, { timeout: 120_000 });

export interface EconomyReport {
  from: string;
  to: string;
  days?: number;
  totals: Record<string, number>;
  daily: { day: string; production: number; transfer: number; bonus: number; expense: number; spend: number; admin: number; net: number; users: number; spent_stars?: number }[];
  cities: { active: number; collectors: number; el_started: number; sellers: number; spenders: number; total: number };
  averages: { earned_per_active_day?: number; earned_per_city?: number };
  buildings?: { key: string; title: string; amount: number; users: number }[];
  stars?: { range?: Record<string, number>; all_time?: Record<string, number> };
}
export const getEconomy = (params: QueryParams) => get<EconomyReport>("/api/admin/city2/economy", params, { timeout: 90_000 });

export interface AcademyReport {
  range: { sales: number; transfer_el: number; sellers: number; avg_sale: number; max_sale: number; daily_cap_hits: number };
  daily_sale_cap?: number;
  now: { academies: number; squad?: number; a_team?: number; listed?: number; injured?: number };
  totals_all_time: { generated?: number; sold?: number; promoted?: number; released?: number; retired?: number; transfer_el?: number; best_sale?: number };
  offers: { accepted: number; rejected: number; expired: number; pending_now: number; note?: string };
  privacy: { opt_out: number; deleted: number; label?: string };
  top_sellers: { user_id: number; name: string; city?: string | null; team_name?: string | null; sales: number; amount: number; best?: number }[];
}
export const getAcademy = (params: QueryParams) => get<AcademyReport>("/api/admin/city2/academy", params, { timeout: 90_000 });

export interface SuspiciousReport {
  total: number;
  checked_balances: number;
  notes?: string[];
  reasons: Record<string, string>;
  by_code?: Record<string, number>;
  rows: { user_id: number; name?: string; username?: string; city?: string | null; team_name?: string | null; severity: number; balance?: number; step?: { label: string } | null; reasons: { code: string; label: string; severity?: number; day?: string; value?: number; limit?: number; expected?: number; diff?: number; count?: number }[]; more?: number; codes?: string[] }[];
}
export const getSuspicious = (params: QueryParams) => get<SuspiciousReport>("/api/admin/city2/suspicious", params, { timeout: 90_000 });

export interface ElMemberDetail {
  el: { balance: number; earned_total: number };
  ledger: { id: number; at: string; kind: string; amount: number; balance_after: number; building_title?: string; data?: { note?: string } }[];
}
export const getElMember = (id: number) => get<ElMemberDetail>(`/api/admin/city2/users/${id}`, { limit: 10 }, { timeout: 90_000 });
export const adjustEl = (body: { user_id: number; amount: number; kind: "admin" | "bonus"; reason: string }) =>
  post<{ amount: number; requested: number; balance: number; kind: string }>("/api/admin/city2/adjust", body);
