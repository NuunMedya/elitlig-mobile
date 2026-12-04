import { del, get, patch, post } from "../../http";

/**
 * ÇAĞRI MERKEZİ — görüşme listesi ve arama kayıtları (web: /yonetim/araclar/cagri-merkezi).
 *
 * Sunucu: elitlig-server routes/matchRequests.js
 *   GET    /api/match-requests/admin/plan-list            → { items, program, colors, statuses }
 *   POST   /api/match-requests/admin/plan-list            → { item }
 *   PATCH  /api/match-requests/admin/plan-list/:publicId  → { item }
 *   DELETE /api/match-requests/admin/plan-list/:publicId
 *   GET    /api/match-requests/admin/calls?teamId=&limit= → { items }
 *   POST   /api/match-requests/admin/calls                → { item, task, message }
 *   GET    /api/match-requests/admin/teams/:teamId/summary → takım kartı (iletişim)
 *
 * Saatler TARİHLİDİR: { date: "YYYY-MM-DD", hour, minute }. 00:00–05:59 arası
 * saat, yazıldığı günün gecesine aittir (web planListUtils ile aynı kural).
 */

export type LeadStatus = "new" | "callback" | "waiting" | "candidate" | "ready" | "scheduled" | "declined";

export interface LeadSlot {
  date: string;
  hour: number;
  minute: number;
  venue_id?: string | null;
  venue_name?: string | null;
}

export interface LeadContact {
  name: string;
  phone: string;
  whatsapp: string;
  logo?: string;
}

export interface PlanLead {
  id: string;
  /** "list" = görüşme satırı (düzenlenebilir); "program" = Program'dan gelen (salt okunur). */
  source: "list" | "program";
  kind?: "pool" | "match";
  team_id: number | null;
  team_name: string;
  venue_id: string | null;
  venue_name: string | null;
  status: LeadStatus;
  slots: LeadSlot[];
  pooled?: string[];
  note: string;
  /** Eski sunucular göndermez. */
  contact?: LeadContact | null;
  sort_order?: number;
  created_at?: string | null;
  updated_at?: string | null;
  match_id?: number | null;
}

export interface PlanListResponse {
  items: PlanLead[];
  program: PlanLead[];
  colors: Partial<Record<LeadStatus, string>>;
  statuses: LeadStatus[];
}

export interface LeadInput {
  teamId?: number | null;
  teamName?: string;
  venueId?: string | null;
  status?: LeadStatus;
  slots?: { date: string; hour: number; minute: number }[];
  note?: string;
}

export type CallOutcome =
  | "interested"
  | "other_slot"
  | "will_return"
  | "thinking"
  | "callback"
  | "no_answer"
  | "messaged"
  | "declined"
  | "note";

export interface CallLog {
  call_id: string;
  team_id: number;
  team_name?: string;
  venue_name?: string;
  slot_label?: string;
  outcome: CallOutcome;
  outcome_label: string;
  note: string;
  callback_at: string | null;
  done: boolean;
  created_at: string | null;
}

export interface CallInput {
  teamId: number;
  outcome: CallOutcome;
  note?: string;
  /** ISO zaman; "Tekrar aranacak" için zorunlu. */
  callbackAt?: string;
}

const BASE = "/api/match-requests/admin";

export const callCenterKeys = {
  all: ["admin", "call-center"] as const,
  leads: () => ["admin", "call-center", "leads"] as const,
  calls: (teamId: number | null) => ["admin", "call-center", "calls", teamId ?? "all"] as const,
  contact: (teamId: number) => ["admin", "call-center", "contact", teamId] as const,
};

export const getPlanList = () => get<PlanListResponse>(`${BASE}/plan-list`, undefined, { retry: false });
export const createLead = (input: LeadInput) => post<{ item: PlanLead; message?: string }>(`${BASE}/plan-list`, input);
export const updateLead = (id: string, input: LeadInput) =>
  patch<{ item: PlanLead; message?: string }>(`${BASE}/plan-list/${encodeURIComponent(id)}`, input);
export const deleteLead = (id: string) => del<{ message?: string }>(`${BASE}/plan-list/${encodeURIComponent(id)}`);

export const getCalls = (teamId?: number | null, limit = 30) =>
  get<{ items: CallLog[] }>(`${BASE}/calls`, { teamId: teamId ?? undefined, limit }, { retry: false });
export const logCall = (input: CallInput) => post<{ item: CallLog; message: string }>(`${BASE}/calls`, input);

/** Takım kartından yalnız iletişim: yetkili adı, telefon, WhatsApp. */
export async function getTeamContact(teamId: number): Promise<LeadContact | null> {
  const data = await get<{ team?: { manager?: { name?: string; phone?: string } | null; whatsapp?: string; team_logo?: string } }>(
    `${BASE}/teams/${encodeURIComponent(String(teamId))}/summary`,
    undefined,
    { retry: false }
  );
  const team = data?.team;
  if (!team) return null;
  const phone = String(team.manager?.phone || "").trim();
  const whatsapp = String(team.whatsapp || "").trim() || phone;
  const name = String(team.manager?.name || "").trim();
  if (!phone && !whatsapp && !name) return null;
  return { name, phone, whatsapp, logo: team.team_logo || "" };
}

/* ───────────── Takım listeleri · öneriler · kayıtlar · çalışma alanı ─────────────
 * Web: editor_pages/venues/{TeamLists,SuggestionFeed,ActivityLog,Workspace}.js
 *   GET  /admin/planning/team-lists?leagueId=&seasonId=
 *   GET  /admin/planning/insights                 → { tasks, teams, horizon }
 *   POST /admin/tasks            (öneriyi karta çevir)
 *   POST /admin/tasks/dismiss    (öneriyi gizle)
 *   POST /admin/venues/:publicId/pool (öneriyi saate ekle)
 *   GET  /admin/tasks/events     (kart hareketleri)
 *   GET  /admin/plan-list/layout (çalışma alanı düzeni)
 */

export interface MatchBrief {
  date: string;
  time?: string;
  match_id?: number | null;
  opponent_name?: string;
}

export interface TeamListRow {
  team_id: number;
  team_name: string;
  team_logo?: string;
  metric?: string;
  summary?: string;
  played?: number;
  days_since?: number | null;
  next_date?: string | null;
  last_contact_at: string | null;
  last_contact_label?: string;
  created_at?: string | null;
  inactive?: boolean;
  last_match?: MatchBrief | null;
  last_taken?: MatchBrief | null;
  city?: string | null;
  registered_city?: string | null;
  top_season?: { name: string; league?: string; played: number } | null;
  total_matches?: number;
  season_count?: number;
}

export type TeamListKey = "all" | "new_teams" | "recent_contacts" | "last_taken" | "declining" | "by_day" | "flexible" | "idle";

export interface TeamListsResponse {
  lists: Partial<Record<Exclude<TeamListKey, "by_day">, TeamListRow[]>> & { by_day?: Record<string, TeamListRow[]> };
  teams?: Record<string, { phone?: string; whatsapp?: string; account_manager?: { name?: string; phone?: string } | null } | undefined>;
  today?: string;
}

export const getTeamLists = (params: { leagueId?: string; seasonId?: string } = {}) =>
  get<TeamListsResponse>(`${BASE}/planning/team-lists`, params, { retry: false });

export interface SuggestionPerson {
  team_id: number;
  team_name: string;
  level?: "high" | "medium" | "low";
  reasons?: string[];
  warnings?: string[];
}

export type SuggestionType = "awaiting" | "ready_to_pair" | "stranded" | "find_opponent" | "idle_team" | "open_slot";

export interface SuggestionItem {
  id: string;
  type: SuggestionType | string;
  title: string;
  subtitle?: string;
  label?: string;
  venue_name?: string;
  venue_public_id?: string;
  date?: string;
  hour?: number;
  minute?: number;
  days_until?: number;
  team_id?: number | null;
  holder?: { team_id?: number } | null;
  pool?: SuggestionPerson[];
  suggestions?: SuggestionPerson[];
  reasons?: string[];
}

export interface InsightsResponse {
  tasks: SuggestionItem[];
  teams?: TeamListsResponse["teams"];
  horizon?: { days?: number };
}

export const getInsights = () => get<InsightsResponse>(`${BASE}/planning/insights`, undefined, { retry: false });

export interface TaskInput {
  kind: "match_request" | "contact" | "personal";
  title?: string;
  note?: string | null;
  teamId?: number | null;
  priority?: "high" | "normal";
  sourceKey?: string;
  options?: { venueId: string; date: string; hour: number; minute: number }[];
  venueId?: string;
  date?: string;
  hour?: number;
  minute?: number;
}

export const createTask = (body: TaskInput) => post<{ item?: unknown; message?: string }>(`${BASE}/tasks`, body);
export const dismissSuggestion = (body: { sourceKey: string; title?: string }) =>
  post<{ message?: string }>(`${BASE}/tasks/dismiss`, body);
export const addToPool = (venuePublicId: string, body: { date: string; hour: number; minute: number; teamId: number }) =>
  post<{ message?: string }>(`${BASE}/venues/${encodeURIComponent(venuePublicId)}/pool`, body);

export interface TaskEvent {
  id: number | string;
  task_id?: string;
  task_title?: string;
  task_kind?: string;
  type: string;
  text?: string;
  from_label?: string;
  to_label?: string;
  author?: string;
  team_id?: number | null;
  team_name?: string;
  created_at: string | null;
}

export const getTaskEvents = (limit = 200) => get<{ items: TaskEvent[] }>(`${BASE}/tasks/events`, { limit }, { retry: false });

export interface LayoutWidget {
  id?: string;
  type: string;
  [key: string]: unknown;
}
export const getPlanLayout = () => get<{ layout?: { widgets?: LayoutWidget[] } | LayoutWidget[] | null }>(`${BASE}/plan-list/layout`, undefined, { retry: false });

export const callCenterExtraKeys = {
  teamLists: (scope: string) => ["admin", "call-center", "team-lists", scope] as const,
  insights: () => ["admin", "call-center", "insights"] as const,
  events: () => ["admin", "call-center", "events"] as const,
  layout: () => ["admin", "call-center", "layout"] as const,
};
