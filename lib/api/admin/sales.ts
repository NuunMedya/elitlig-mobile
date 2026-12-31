import { ApiError, del, get, patch, post, put } from "../../http";

/**
 * MAÇ SATIŞ MASASI — /api/match-requests/admin/sales (yetki: venues.view / venues.manage).
 *
 * Kapsam her zaman TEK ildir; `city` verilmezse sunucu Ankara'yı (il
 * yetkilisinde kendi ilini) açar. `city` yalnız ülke geneli yetkilide gönderilir. Yazmalar `client_id` taşır: aynı kimlikle ikinci istek
 * yeni kayıt açmaz (çevrimdışı kuyruk, lib/admin/callOutbox.ts).
 *
 * ESKİ SUNUCU: bu uçlar yoksa `GET /meta` kodsuz 404 döner → `salesMeta()`
 * null verir ve ekran call-desk sırasına düşer.
 */

const BASE = "/api/match-requests/admin/sales";

export interface SalesKeyLabel {
  key: string;
  label: string;
}

export interface SalesMeta {
  city: { id: number; name: string } | null;
  /** Yalnız ülke geneli yetkilide: seçilebilen iller. */
  cities?: { id: number; name: string }[];
  districts: string[];
  reasons: SalesKeyLabel[];
  sources: (string | SalesKeyLabel)[];
  levels: (string | SalesKeyLabel)[];
  me?: number | { id: number; name?: string } | null;
  can?: { manage?: boolean; create_team?: boolean };
  venues?: { id: number; public_id?: string; name: string; district?: string | null }[];
}

export type SalesOutcome =
  | "no_answer" | "busy" | "callback" | "interested" | "offered" | "booked" | "declined" | "wrong_number" | "dnc";

export interface SalesSlot {
  venue_id: number;
  date: string;
  hour: number;
  minute: number;
  venue_name?: string;
  district?: string | null;
  label?: string;
}

export interface SalesQueueItem {
  kind: "team" | "prospect";
  id: number;
  name: string;
  logo?: string | null;
  contact_name?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  district?: string | null;
  group: string;
  reason?: string | null;
  note?: string | null;
  next_call_at?: string | null;
  attempts?: number;
  last_call?: { outcome: string; label: string; at: string; note?: string | null } | null;
  assigned_name?: string | null;
  campaign_id?: number | null;
  campaign_name?: string | null;
  claimed_by?: string | null;
}

export interface SalesToday {
  calls: number;
  reached: number;
  offers: number;
  matches: number;
  target?: { calls?: number | null; reached?: number | null; matches?: number | null } | null;
}

export interface SalesDesk {
  queue: SalesQueueItem[];
  counts: Record<string, number>;
  today: SalesToday;
  call_window?: { open: boolean; from: number; to: number } | null;
  city?: { id: number; name: string } | null;
}

export interface SalesResultInput {
  kind: "team" | "prospect";
  id: number;
  outcome: SalesOutcome;
  reason?: string;
  note?: string;
  next_call_at?: string;
  slot?: { venue_id: number; date: string; hour: number; minute: number };
  duration_seconds?: number;
  campaign_id?: number;
  client_id?: string;
  city_id?: number;
  league_id?: number;
  season_id?: number;
  team_id?: number;
  create_anyway?: boolean;
}

export interface SalesResultResponse {
  message: string;
  result: { id: number | string; label: string; can_undo_until?: string };
  slot_state?: "half" | "booked" | null;
  today?: SalesToday;
  replayed?: boolean;
  undone?: boolean;
}

export interface SalesHistory {
  history: { id: number | string; label: string; note?: string | null; at: string; by?: string | null }[];
  preferred?: { day: number; hour: number }[];
  /** Numara başka bir ilde "aranmasın" listesinde. */
  do_not_call_elsewhere?: boolean;
}

export interface InventoryItem extends SalesSlot {
  key: string;
  venue_public_id?: string;
  venue_name: string;
  label: string;
  status: "half" | "open";
  opponent: { team_id: number; team_name: string } | null;
  fee: number | null;
  priority?: number;
  suitable_teams?: number;
  suitable_prospects?: number;
  hold: { id: number | string; by: string; mine: boolean; expires_at: string; for_name?: string | null; kind?: "team" | "prospect" | null; ref_id?: number | null } | null;
}

export type ProspectStatus = "new" | "calling" | "interested" | "offered" | "won" | "lost" | "dnc";

export interface Prospect {
  id: number;
  team_name: string;
  contact_name?: string | null;
  phone: string;
  district?: string | null;
  source?: string | null;
  level?: string | null;
  note?: string | null;
  status: ProspectStatus;
  status_label?: string;
  lost_reason?: string | null;
  assigned_name?: string | null;
  next_call_at?: string | null;
  last_call_at?: string | null;
  attempts?: number;
  team_id?: number | null;
}

export interface ProspectInput {
  team_name?: string;
  contact_name?: string;
  phone?: string;
  district?: string | null;
  source?: string | null;
  level?: string | null;
  note?: string;
  status?: ProspectStatus;
  lost_reason?: string;
  client_id?: string;
  city_id?: number;
}

export interface ProspectPage {
  items: Prospect[];
  total: number;
  page: number;
  pages: number;
  counts: Partial<Record<ProspectStatus, number>>;
}

export interface Playbook {
  opening: string;
  needs: string[];
  pitch: string;
  objections: { key: string; label: string; answer: string }[];
  closing: string;
  whatsapp_templates: { key: string; title: string; text: string }[];
}

export interface SalesBoard {
  agents: { user_id?: number; id?: number; name: string; calls: number; reached: number; offers?: number; matches: number }[];
}

export interface SalesCampaign {
  id: number;
  name: string;
  status: "active" | "paused" | "done";
  /** Doluysa konuşma kartında genel teklifin yerine okunur. */
  offer_text?: string | null;
}

export interface LeagueOption {
  league_id: number;
  season_id: number;
  league_name: string;
  season_name: string;
}
export interface LeagueOptions {
  needed: boolean;
  suggested: { league_id: number; season_id: number; reason: string } | null;
  items: LeagueOption[];
}

type City = number | undefined;
export const salesKeys = {
  all: ["admin", "sales"] as const,
  meta: (city: City) => ["admin", "sales", "meta", city ?? 0] as const,
  desk: (city: City, campaign: number | null) => ["admin", "sales", "desk", city ?? 0, campaign ?? 0] as const,
  history: (city: City, kind: string, id: number) => ["admin", "sales", "history", city ?? 0, kind, id] as const,
  inventory: (city: City) => ["admin", "sales", "inventory", city ?? 0] as const,
  league: (city: City, slot: string, who: string) => ["admin", "sales", "league", city ?? 0, slot, who] as const,
  campaigns: (city: City) => ["admin", "sales", "campaigns", city ?? 0] as const,
  prospects: (city: City, status: string, q: string) => ["admin", "sales", "prospects", city ?? 0, status, q] as const,
  playbook: (city: City) => ["admin", "sales", "playbook", city ?? 0] as const,
  board: (city: City) => ["admin", "sales", "board", city ?? 0] as const,
};

/** Uç hiç tanımlı değil (eski sunucu): kodsuz 404. Kodlu 404 gerçek bir "kayıt yok"tur. */
export const isMissingEndpoint = (error: unknown) => error instanceof ApiError && error.status === 404 && !error.code;

const once = { retry: false } as const;

const inCity = (path: string, city: City) => (city ? `${path}?city_id=${city}` : path);

/** Satış masası yoksa null. */
export async function salesMeta(city?: number): Promise<SalesMeta | null> {
  try {
    return await get<SalesMeta>(`${BASE}/meta`, { city_id: city }, once);
  } catch (error) {
    if (isMissingEndpoint(error)) return null;
    throw error;
  }
}

export const getSalesDesk = (city: City, campaign: number | null) => get<SalesDesk>(`${BASE}/desk`, { city_id: city, campaign: campaign ?? undefined }, once);
export const claimContact = (kind: string, id: number, city: City) => post<{ ok: boolean; claimed_by: string | null }>(`${BASE}/claims`, { kind, id, city_id: city }, { timeout: 2500 });
export const getSalesHistory = (kind: string, id: number, city: City) => get<SalesHistory>(`${BASE}/contacts/${kind}/${id}`, { city_id: city }, once);
export const saveSalesResult = (body: SalesResultInput) => post<SalesResultResponse>(`${BASE}/results`, body);
export const undoSalesResult = (id: number | string, city: City) => del<{ message: string }>(inCity(`${BASE}/results/${encodeURIComponent(String(id))}`, city));

export const getInventory = (from: string, to: string, city: City) => get<{ items: InventoryItem[]; city?: { id: number; name: string } | null }>(`${BASE}/inventory`, { from, to, city_id: city }, once);
export const holdSlot = (body: { venue_id: number; date: string; hour: number; minute: number; kind?: string; id?: number; minutes?: number; city_id?: number }) =>
  post<{ hold: NonNullable<InventoryItem["hold"]> }>(`${BASE}/holds`, body);
export const releaseHold = (id: number | string, city: City) => del<unknown>(inCity(`${BASE}/holds/${encodeURIComponent(String(id))}`, city));
/** Lig önerisi; uç yoksa null. */
export async function getLeagueOptions(params: { venue_id: number; date: string; hour: number; minute: number; kind?: string; id?: number; city_id?: number }): Promise<LeagueOptions | null> {
  try {
    return await get<LeagueOptions>(`${BASE}/league-options`, params, once);
  } catch (error) {
    if (isMissingEndpoint(error)) return null;
    throw error;
  }
}
export const getSalesCampaigns = (city: City) => get<{ items: SalesCampaign[] }>(`${BASE}/campaigns`, { status: "active", city_id: city }, once);

export const getProspects = (params: { status?: string; q?: string; page?: number; city_id?: number }) => get<ProspectPage>(`${BASE}/prospects`, params, once);
export const createProspect = (body: ProspectInput) => post<{ item: Prospect }>(`${BASE}/prospects`, body);
export const updateProspect = (id: number, body: ProspectInput) => patch<{ item: Prospect }>(`${BASE}/prospects/${id}`, body);
export const markDoNotCall = (phone: string, city: City) => put<unknown>(`${BASE}/dnc`, { phone, city_id: city });

export const getPlaybook = (city: City) => get<Playbook>(`${BASE}/playbook`, { city_id: city }, once);
export const getSalesBoard = (city: City) => get<SalesBoard>(`${BASE}/board`, { days: 1, city_id: city }, once);

/** Hata gövdesindeki `details` (ör. TEAM_EXISTS → aynı adlı takımlar). */
export function salesDetails<T>(error: unknown): T[] {
  const details = error instanceof ApiError ? (error.detail as { details?: unknown } | null)?.details : null;
  return Array.isArray(details) ? (details as T[]) : [];
}
