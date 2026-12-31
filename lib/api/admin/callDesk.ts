import { del, get, post, put } from "../../http";

/**
 * ARAMA MASASI — çağrı merkezinin her sunucuda bulunan uçları
 * (elitlig-server routes/matchRequests.js, services/callCenter/*).
 *
 *   GET    /admin/call-desk?after=1&smart=1    arama sırası (her takım bir kez)
 *   POST   /admin/call-desk/results            görüşme sonucu
 *   DELETE /admin/call-desk/results/:callId    geri al (30 dk, kendi kaydı)
 *   GET    /admin/call-desk/free-slots?days=   boş ve rakip bekleyen saatler
 *   GET    /admin/call-desk/control            teyit edilecek maçlar, haftanın durumu
 *   POST   /admin/call-desk/confirmations      confirmed | no_answer | messaged | clear
 *   POST   /admin/call-desk/cancellations      maçı nedeniyle iptal et
 *   GET    /admin/call-desk/day                gün sonu özeti
 *   GET    /admin/call-desk/texts              konuşma metinleri
 *
 * Satış uçları (aday, vitrin, hedef) ayrı dosyadadır: ./sales.ts. Eski
 * sunucuda onlar yoktur; ekran o zaman buradaki sırayla çalışır.
 */

const BASE = "/api/match-requests/admin";

export interface DeskSlot {
  venue_id?: number;
  venue_public_id: string;
  venue_name: string;
  date: string;
  hour: number;
  minute: number;
  label?: string;
  starts_at?: string;
  /** Yalnız uygulama içi: gece kararı (lib/admin/callDesk isNight). */
  night?: boolean;
}

export interface DeskContact {
  team_id: number;
  team_name: string;
  team_logo?: string;
  city?: string;
  manager?: { name?: string; phone?: string } | null;
  whatsapp?: string;
}

export interface DeskReason {
  type: string;
  at?: string | null;
  note?: string;
  list_id?: string;
  list_name?: string;
  attempts?: number;
  days_since?: number;
  match?: { slot: DeskSlot; opponent_name?: string };
}

export interface DeskQueueItem {
  team_id: number;
  team_name: string;
  team_logo?: string;
  city?: string;
  group: string;
  at: string | null;
  reasons: DeskReason[];
  slots: DeskSlot[];
  note: string;
  assigned_name?: string;
  last_call: { outcome: string; outcome_label: string; note: string; created_at: string } | null;
}

export interface DeskQueue {
  items: DeskQueueItem[];
  counts: Record<string, number>;
  teams: Record<string, DeskContact | undefined>;
  today: string;
}

export interface DeskResultInput {
  teamId: number;
  outcome: string;
  note?: string;
  reason?: string;
  callbackAt?: string;
  durationSeconds?: number;
  listId?: string;
  options?: { venueId: string; date: string; hour: number; minute: number }[];
  client_id?: string;
}

export interface FreeSlot extends DeskSlot {
  status: "open" | "awaiting";
  candidates: number;
  opponent: { team_id: number; team_name: string } | null;
}

export type ConfirmStatus = "confirmed" | "no_answer" | "messaged";

export interface ConfirmTeam {
  team_id: number;
  team_name: string;
  confirmation: { status: ConfirmStatus; note: string; attempts: number; at: string; by: string; call_id?: string | null } | null;
  reliability?: { level: string; label: string } | null;
}

export interface ConfirmMatch {
  slot: DeskSlot;
  can_cancel: boolean;
  teams: ConfirmTeam[];
}

export interface DeskControl {
  today: string;
  settings: { weekly_target: number | null; confirm_days: number };
  reasons: { cancelled: { key: string; label: string }[]; declined: { key: string; label: string }[] };
  week: { booked: number; half: number; open: number; target: number | null; missing: number | null };
  matches: ConfirmMatch[];
  counts: Record<string, number>;
  teams: Record<string, DeskContact | undefined>;
}

export interface ConfirmInput {
  venueId: string;
  date: string;
  hour: number;
  minute: number;
  teamId: number;
  status: ConfirmStatus | "clear";
  durationSeconds?: number;
  note?: string;
  /** Yeni sunucu: önceki durumu arama kaydı yazmadan geri koyar. */
  restore?: boolean;
  /** Geri alırken: geri alınan teyidin arama kaydı. */
  call_id?: string;
  client_id?: string;
}

export interface ConfirmSaved {
  message: string;
  status: string | null;
  call_id?: string | null;
  /** Az önceki yanıtın aynısı: yeni kayıt oluşmadı, geri alınacak bir şey yok. */
  repeated?: boolean;
  undone?: boolean;
}

export interface CancelInput {
  venueId: string;
  date: string;
  hour: number;
  minute: number;
  by: "team" | "venue";
  teamId: number;
  reason: string;
  note?: string;
  keepOpponent: boolean;
}

export interface PersonCalls {
  user_id: number;
  name: string;
  calls: number;
  reached: number;
  reach_rate: number;
  matches: number;
}

export interface DeskDay {
  date: string;
  matches: { slot: DeskSlot; teams: { team_id: number; team_name: string }[] }[];
  calls: { totals: Omit<PersonCalls, "user_id" | "name">; people: PersonCalls[]; cancelled: number; recovered: number };
  tomorrow: { date: string; matches: number; confirmed: number; half: number; open: number; callbacks: number };
  left: { overdue: number; today: number; new: number; after: number; lapsed: number } | null;
}

export interface DeskText {
  id: string;
  title: string;
  text: string;
}

export const deskKeys = {
  all: ["admin", "call-desk"] as const,
  queue: () => ["admin", "call-desk", "queue"] as const,
  free: () => ["admin", "call-desk", "free"] as const,
  control: () => ["admin", "call-desk", "control"] as const,
  day: () => ["admin", "call-desk", "day"] as const,
  texts: () => ["admin", "call-desk", "texts"] as const,
};

const once = { retry: false } as const;

export const getDeskQueue = () => get<DeskQueue>(`${BASE}/call-desk`, { after: 1, smart: 1 }, once);
export const saveDeskResult = (body: DeskResultInput) =>
  post<{ message: string; item: { call_id: string }; undone?: boolean }>(`${BASE}/call-desk/results`, body);
export const undoDeskResult = (callId: string) => del<{ message: string; hold_kept?: boolean }>(`${BASE}/call-desk/results/${encodeURIComponent(callId)}`);
export const getFreeSlots = (days = 10) => get<{ items: FreeSlot[]; today: string }>(`${BASE}/call-desk/free-slots`, { days }, once);
export const getDeskControl = () => get<DeskControl>(`${BASE}/call-desk/control`, undefined, once);
export const saveConfirmation = (body: ConfirmInput) => post<ConfirmSaved>(`${BASE}/call-desk/confirmations`, body);
export const cancelDeskMatch = (body: CancelInput) => post<{ message: string; kept_opponent: boolean }>(`${BASE}/call-desk/cancellations`, body);
export const getDeskDay = () => get<DeskDay>(`${BASE}/call-desk/day`, undefined, once);
export const getDeskTexts = () => get<{ scripts: DeskText[]; messages: DeskText[] }>(`${BASE}/call-desk/texts`, undefined, once);

/** Saate takım yaz: tek takım = rakip bekliyor, iki takım = maç alındı. */
export const bookSlotTeams = (
  venuePublicId: string,
  body: { date: string; hour: number; minute: number; homeTeamId: number; awayTeamId: number | null; leagueId?: number | null; seasonId?: number | null }
) =>
  put<{ message: string; fixture_pending: boolean; fixture_error?: string | null }>(`${BASE}/venues/${encodeURIComponent(venuePublicId)}/slots/teams`, body);
