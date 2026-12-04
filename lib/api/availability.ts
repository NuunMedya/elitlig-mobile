import { get, post, put } from "../http";
import type { DayStatus, HourRow, TimeRange } from "../availabilityWeek";

/**
 * Takım müsaitlik takvimi — routes/teamAvailability.js
 * (services/teamAvailabilityService.js).
 *
 * Her saha için bir TERCİH (yes: oynarız · maybe: zorda kalırsak · no: uymaz)
 * ve oynanabilir sahalarda haftalık SAAT tablosu. Hücre anahtarı
 * "<gün 1..7>:<SS>:<DD>"; işaretsiz hücre "uygun değil" sayılır.
 * `submit: true` takvimi yönetime gönderir (yönetim kutusuna kart düşer).
 */

export type Preference = "yes" | "maybe" | "no";
export type SlotState = "yes" | "maybe";

export interface AvailabilityVenue {
  id: number;
  name: string;
  location: string;
  city: string;
  open_label: string;
  close_label: string;
  preference: Preference | null;
  slots: Record<string, SlotState>;
  submitted_at: string | null;
  weekly: {
    days: { weekday: number; label: string }[];
    times: { hour: number; minute: number; label: string; key: string }[];
  };
}

export interface AvailabilityResponse {
  team: { id: number; name: string } | null;
  venues: AvailabilityVenue[];
  submitted_at: string | null;
}

export const getMyAvailability = () => get<AvailabilityResponse>("/api/team-availability/mine");

export const saveMyAvailability = (body: {
  venues: { venue_id: number; preference: Preference | null; slots: Record<string, SlotState> }[];
  submit?: boolean;
}) => put<{ message: string; submitted_at: string | null }>("/api/team-availability/mine", body);

/* ═══════════════════ HAFTALIK (TARİHE BAĞLI) MÜSAİTLİK ═══════════════════
 * Asıl kayıt artık takım × tarih: her hafta ayrı doldurulur. Yukarıdaki
 * uçlar saha tercihi + varsayılan şablon olarak kalır (eski sürümler de
 * kullanır). Hafta doldurulmamışsa yönetim şablonu tahmin olarak görür.
 *   GET/PUT /api/team-availability/mine/week · PUT /mine/template
 *   GET /api/team-availability/admin/week · POST /admin/week/remind
 */

export interface WeekNavItem {
  start: string;
  end: string;
  label: string;
  is_past?: boolean;
  is_current?: boolean;
  filled?: boolean;
}

export interface WeekDayInfo {
  date: string;
  weekday: number;
  label: string;
  short: string;
  date_label: string;
  past: boolean;
  today: boolean;
}

export interface MyWeekDay extends WeekDayInfo {
  editable: boolean;
  status: DayStatus | null;
  ranges: TimeRange[];
  note: string;
  source: string | null;
}

export interface MyWeekResponse {
  team: { id: number; name: string } | null;
  today: string;
  week_start: string;
  week_end: string;
  label: string;
  is_past: boolean;
  editable: boolean;
  filled: boolean;
  saved_at: string | null;
  reminded_at: string | null;
  days: MyWeekDay[];
  previous: { week_start: string; label: string; filled: boolean; days: { date: string; weekday: number; status: DayStatus | null; ranges: TimeRange[]; note: string }[] };
  template: { source: "custom" | "venues" | null; days: Record<string, TimeRange[]>; updated_at: string | null };
  hours: HourRow[];
  weeks: WeekNavItem[];
  limits?: { weeks_ahead: number; max_note: number; max_ranges: number };
}

export interface WeekDayInput {
  date: string;
  status: DayStatus | null;
  ranges: TimeRange[];
  note: string;
  source?: "manual" | "template" | "copy";
}

export const getMyWeek = (week?: string) =>
  get<MyWeekResponse>(`/api/team-availability/mine/week${week ? `?week=${encodeURIComponent(week)}` : ""}`);

export const saveMyWeek = (body: { week_start: string; days: WeekDayInput[] }) =>
  put<{ message: string; week_start: string; saved_at: string; first_fill: boolean }>("/api/team-availability/mine/week", body);

export const saveMyTemplate = (body: { days: Record<string, TimeRange[]> } | { reset: true }) =>
  put<{ message: string; template: MyWeekResponse["template"] }>("/api/team-availability/mine/template", body);

export interface AdminWeekTeam {
  team: { id: number; name: string; logo?: string | null; city?: string | null };
  has_manager: boolean;
  filled: boolean;
  source: "week" | "template" | "venues" | "none";
  saved_at: string | null;
  reminded_at: string | null;
  venue_prefs: Record<string, Preference>;
  days: Record<string, { status: DayStatus | null; ranges: TimeRange[]; note: string; estimated: boolean }>;
}

export interface AdminWeekResponse {
  today: string;
  week_start: string;
  week_end: string;
  label: string;
  is_past: boolean;
  days: WeekDayInfo[];
  hours: HourRow[];
  weeks: WeekNavItem[];
  venues: { id: number; name: string; city?: string }[];
  teams: AdminWeekTeam[];
  totals: { teams: number; filled: number; missing: number; reminded: number };
  can_manage: boolean;
  generated_at: string;
}

export const getAdminWeek = (week?: string) =>
  get<AdminWeekResponse>(`/api/team-availability/admin/week${week ? `?week=${encodeURIComponent(week)}` : ""}`);

export const remindAdminWeek = (body: { week_start: string; team_ids?: number[] }) =>
  post<{ message: string; sent: { id: number; name: string }[]; skipped: { id: number; name: string }[]; no_manager: { id: number; name: string }[] }>(
    "/api/team-availability/admin/week/remind",
    body,
  );
