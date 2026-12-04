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
