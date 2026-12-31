/**
 * BUGÜN PAYLAŞ — lig verisinden hazır öneriler (saf işlevler).
 *
 *   biten maç (son 2 gün)      → maç sonucu
 *   bugünün oynanmamış maçı    → maç günü
 *   yarının maçı               → maç günü ("Yarın")
 *   günde 2+ maç               → günün programı / sonuçları (tek görsel)
 *   yeni yayınlanan hafta      → haftanın enleri
 *   son 3 günde maç bitmişse   → puan durumu, gol krallığı
 *
 * Her önerinin sabit bir anahtarı vardır; "Paylaşıldı" işareti bu anahtarla
 * tutulur. Puan durumu ve krallık her maç gününden sonra yeniden önerilir
 * (anahtar son oynanan günü içerir).
 */

export interface SuggestMatch {
  id: number;
  day: string;
  time: string;
  leagueId: number | null;
  seasonId: number | null;
  leagueName: string;
  home: string;
  away: string;
  homeScore: number | null;
  awayScore: number | null;
  state: "finished" | "upcoming" | "live";
}

export type SuggestionKind = "result" | "match-day" | "day-results" | "day-fixtures" | "weekly" | "standings" | "players";

export interface Suggestion {
  key: string;
  kind: SuggestionKind;
  section: "sonuc" | "bugun" | "yarin" | "hafta";
  title: string;
  detail: string;
  match?: SuggestMatch;
  day?: string;
}

export const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
export const addDays = (key: string, days: number) => {
  const [y, m, d] = key.split("-").map(Number);
  return dayKey(new Date(y, m - 1, d + days));
};
/** Haftanın pazartesisi. */
export const weekStart = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return addDays(key, -((new Date(y, m - 1, d).getDay() + 6) % 7));
};

export interface SuggestInput {
  matches: SuggestMatch[];
  /** Seçili lig: tablo ve gün önerileri yalnız onun için (o verinin kapsamı tek ligdir). */
  leagueId: number | null;
  /** Seçili sezon: geçmiş sezon seçiliyken bu haftanın günleri o sezona ait sayılmaz. */
  seasonId?: number | null;
  leagueName?: string;
  weekly?: { id: number; label: string; publishedDay: string } | null;
  today: string;
}

const clock = (m: SuggestMatch) => m.time.slice(0, 5);
const byTime = (a: SuggestMatch, b: SuggestMatch) => (a.day + a.time).localeCompare(b.day + b.time);

export function buildSuggestions({ matches, leagueId, seasonId = null, leagueName = "", weekly, today }: SuggestInput): Suggestion[] {
  const out: Suggestion[] = [];
  const yesterday = addDays(today, -1);
  const tomorrow = addDays(today, 1);
  const own = leagueId == null ? [] : matches.filter((m) => m.leagueId === leagueId && (seasonId == null || m.seasonId === seasonId));

  const finished = matches.filter((m) => m.state === "finished" && m.homeScore != null && m.awayScore != null);
  for (const m of finished.filter((x) => x.day >= yesterday && x.day <= today).sort((a, b) => byTime(b, a))) {
    out.push({ key: `result:${m.id}`, kind: "result", section: "sonuc", title: `${m.home} ${m.homeScore} – ${m.awayScore} ${m.away}`, detail: [m.leagueName, m.day === today ? "Bugün" : "Dün"].filter(Boolean).join(" · "), match: m });
  }
  for (const day of [today, yesterday]) {
    const list = own.filter((m) => m.day === day);
    if (list.length > 1 && list.every((m) => m.state === "finished")) {
      out.push({ key: `day-results:${leagueId}:${day}`, kind: "day-results", section: "sonuc", title: day === today ? "Bugünün sonuçları" : "Dünün sonuçları", detail: `${leagueName ? `${leagueName} · ` : ""}${list.length} maç tek görselde`, day });
    }
  }
  for (const [day, section] of [[today, "bugun"], [tomorrow, "yarin"]] as const) {
    const waiting = matches.filter((m) => m.day === day && m.state === "upcoming").sort(byTime);
    for (const m of waiting) {
      out.push({ key: `match-day:${m.id}`, kind: "match-day", section, title: `${m.home} – ${m.away}`, detail: [m.leagueName, clock(m)].filter(Boolean).join(" · "), match: m });
    }
    const list = own.filter((m) => m.day === day);
    if (list.length > 1 && list.some((m) => m.state === "upcoming")) {
      out.push({ key: `day-fixtures:${leagueId}:${day}`, kind: "day-fixtures", section, title: day === today ? "Bugünün programı" : "Yarının programı", detail: `${leagueName ? `${leagueName} · ` : ""}${list.length} maç tek görselde`, day });
    }
  }
  if (weekly && weekly.publishedDay >= addDays(today, -7)) {
    out.push({ key: `weekly:${weekly.id}`, kind: "weekly", section: "hafta", title: "Haftanın enleri", detail: [leagueName, weekly.label].filter(Boolean).join(" · ") });
  }
  const lastPlayed = own.filter((m) => m.state === "finished" && m.day <= today).map((m) => m.day).sort().pop();
  if (lastPlayed && lastPlayed >= addDays(today, -3)) {
    out.push({ key: `standings:${leagueId}:${lastPlayed}`, kind: "standings", section: "hafta", title: "Puan durumu", detail: [leagueName, "Son maçlarla güncel"].filter(Boolean).join(" · ") });
    out.push({ key: `players:${leagueId}:${lastPlayed}`, kind: "players", section: "hafta", title: "Gol krallığı", detail: [leagueName, "Son maçlarla güncel"].filter(Boolean).join(" · ") });
  }
  return out;
}

export const SECTION_TITLES: Record<Suggestion["section"], string> = { sonuc: "Biten maçlar", bugun: "Bugünün maçları", yarin: "Yarının maçları", hafta: "Hafta" };
export const SECTION_ORDER: Suggestion["section"][] = ["sonuc", "bugun", "yarin", "hafta"];
