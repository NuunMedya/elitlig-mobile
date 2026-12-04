/**
 * MAÇ YÖNETİMİ — süzgeç ve sıralama kuralları (saf).
 * Web karşılığı: editor_pages/matchUi/matchListFilters.js (DATE_PRESETS, SORT_OPTIONS,
 * filterMatches, sortMatches). Kurallar webdekiyle aynıdır; "özel aralık" için
 * başlangıç dahil, bitiş dahil gün seçilir.
 */

import type { ApiMatch } from "@/lib/types";

export type DatePreset =
  | ""
  | "today"
  | "tomorrow"
  | "week"
  | "next7"
  | "last7"
  | "month"
  | "last30"
  | "last90"
  | "next90"
  | "past"
  | "upcoming"
  | "custom";

export type MatchSort = "default" | "date_desc" | "date_asc" | "nearest" | "created" | "updated" | "league" | "team";

export interface MatchFilters {
  venue: string | null;
  date: DatePreset;
  /** "YYYY-MM-DD" — yalnız date === "custom". */
  from: string | null;
  to: string | null;
  noStats: boolean;
  noScore: boolean;
  sort: MatchSort;
}

export const DEFAULT_MATCH_FILTERS: MatchFilters = { venue: null, date: "", from: null, to: null, noStats: false, noScore: false, sort: "default" };

export const DATE_PRESETS: { key: DatePreset; label: string }[] = [
  { key: "", label: "Tüm tarihler" },
  { key: "today", label: "Bugün" },
  { key: "tomorrow", label: "Yarın" },
  { key: "week", label: "Bu hafta" },
  { key: "next7", label: "Gelecek 7 gün" },
  { key: "last7", label: "Son 7 gün" },
  { key: "month", label: "Bu ay" },
  { key: "last30", label: "Son 30 gün" },
  { key: "last90", label: "Son 3 ay" },
  { key: "next90", label: "Gelecek 3 ay" },
  { key: "past", label: "Geçmiş maçlar" },
  { key: "upcoming", label: "Bugün ve sonrası" },
  { key: "custom", label: "Özel aralık" },
];

export const SORT_OPTIONS: { key: MatchSort; label: string }[] = [
  { key: "default", label: "Durum ve güne göre" },
  { key: "date_desc", label: "Tarih: yeniden eskiye" },
  { key: "date_asc", label: "Tarih: eskiden yeniye" },
  { key: "nearest", label: "Bugüne en yakın" },
  { key: "created", label: "Son eklenen" },
  { key: "updated", label: "Son güncellenen" },
  { key: "league", label: "Lig adına göre" },
  { key: "team", label: "Ev sahibi adına göre" },
];

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, d.getDate());

export const parseDay = (value?: string | null): Date | null => {
  const m = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};

/** Seçili tarih süzgecinin aralığı: from dahil, to hariç. */
export function resolveDateRange(f: Pick<MatchFilters, "date" | "from" | "to">, now = new Date()): { from: Date | null; to: Date | null } {
  const today = dayStart(now);
  switch (f.date) {
    case "custom": {
      const to = parseDay(f.to);
      return { from: parseDay(f.from), to: to ? addDays(to, 1) : null };
    }
    case "today":
      return { from: today, to: addDays(today, 1) };
    case "tomorrow":
      return { from: addDays(today, 1), to: addDays(today, 2) };
    case "week": {
      const monday = addDays(today, -((today.getDay() + 6) % 7));
      return { from: monday, to: addDays(monday, 7) };
    }
    case "next7":
      return { from: today, to: addDays(today, 7) };
    case "last7":
      return { from: addDays(today, -6), to: addDays(today, 1) };
    case "month":
      return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: new Date(now.getFullYear(), now.getMonth() + 1, 1) };
    case "last30":
      return { from: addDays(today, -29), to: addDays(today, 1) };
    case "last90":
      return { from: addMonths(today, -3), to: addDays(today, 1) };
    case "next90":
      return { from: today, to: addMonths(today, 3) };
    case "past":
      return { from: null, to: today };
    case "upcoming":
      return { from: today, to: null };
    default:
      return { from: null, to: null };
  }
}

const hasScore = (m: ApiMatch) => m.first_team_score != null && m.second_team_score != null;
export const statsMissing = (m: ApiMatch) => (m.is_it_fixture as unknown) === true || Number(m.is_it_fixture) === 1;

/** Tarihi geçmiş ama sonucu girilmemiş. */
export const scoreMissing = (m: ApiMatch, now = new Date()) => {
  const day = parseDay(m.date);
  return Boolean(day) && day! < dayStart(now) && !hasScore(m);
};

export const activeFilterCount = (f: MatchFilters) =>
  Number(Boolean(f.venue)) + Number(Boolean(f.date)) + Number(f.noStats) + Number(f.noScore) + Number(f.sort !== "default");

export function filterMatchList(list: ApiMatch[], f: MatchFilters, now = new Date()): ApiMatch[] {
  const range = resolveDateRange(f, now);
  return list.filter((m) => {
    if (f.venue && m.match_field !== f.venue) return false;
    if (f.noStats && !statsMissing(m)) return false;
    if (f.noScore && !scoreMissing(m, now)) return false;
    if (range.from || range.to) {
      const day = parseDay(m.date);
      if (!day) return false;
      if (range.from && day < range.from) return false;
      if (range.to && day >= range.to) return false;
    }
    return true;
  });
}

const startTime = (m: ApiMatch): number | null => {
  const day = parseDay(m.date);
  if (!day) return null;
  const t = String(m.time || "").match(/^(\d{1,2}):(\d{2})/);
  if (t) day.setHours(Number(t[1]), Number(t[2]));
  return day.getTime();
};
const stamp = (v?: string) => {
  const t = new Date(v || 0).getTime();
  return Number.isNaN(t) ? 0 : t;
};

/** Varsayılan dışındaki sıralamalar (web sortMatches). */
export function sortMatchList(list: ApiMatch[], sort: MatchSort, now = new Date()): ApiMatch[] {
  const byDate = (dir: 1 | -1) => (a: ApiMatch, b: ApiMatch) => {
    const ta = startTime(a);
    const tb = startTime(b);
    if (ta == null && tb == null) return 0;
    if (ta == null) return 1;
    if (tb == null) return -1;
    return dir * (ta - tb);
  };
  const out = [...list];
  switch (sort) {
    case "date_asc":
      return out.sort(byDate(1));
    case "nearest": {
      const ref = now.getTime();
      return out.sort((a, b) => {
        const ta = startTime(a);
        const tb = startTime(b);
        if (ta == null) return 1;
        if (tb == null) return -1;
        return Math.abs(ta - ref) - Math.abs(tb - ref);
      });
    }
    case "created":
      return out.sort((a, b) => stamp(b.createdAt) - stamp(a.createdAt));
    case "updated":
      return out.sort((a, b) => stamp(b.updatedAt) - stamp(a.updatedAt));
    case "league":
      return out.sort((a, b) => String(a.league_name || "").localeCompare(String(b.league_name || ""), "tr") || byDate(-1)(a, b));
    case "team":
      return out.sort((a, b) => String(a.first_team_name || "").localeCompare(String(b.first_team_name || ""), "tr"));
    case "date_desc":
      return out.sort(byDate(-1));
    default:
      return out;
  }
}

/** Sıralama tarihe göreyse aynı günler tek başlıkta toplanır. */
export const isDateSort = (s: MatchSort) => s === "date_desc" || s === "date_asc" || s === "nearest";
