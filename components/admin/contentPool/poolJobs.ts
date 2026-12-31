/** Havuz ekranlarının ortak dili: bir "iş" = üretilecek tek içerik ve stüdyo adresi. */

import type { SuggestMatch, Suggestion } from "@/lib/admin/contentPool/suggestions";
import { matchState } from "@/lib/match";
import type { ApiMatch } from "@/lib/types";

export type PoolJob =
  | { kind: "match"; matchId: number; finished: boolean; template?: string; sharedKey: string; webTemplate: string }
  | { kind: "league"; tab: "puan" | "oyuncular" | "fikstur"; day?: string; sharedKey?: string; webTemplate: string }
  | { kind: "weekly"; template?: string; sharedKey?: string; webTemplate: string };

/** Stüdyo türü → telefondaki tasarımın anahtarı (components/share/templates). */
export const NATIVE_TEMPLATE: Record<string, string> = {
  "match-day": "afis",
  countdown: "geri-sayim",
  "match-poster": "karsi",
  result: "sade",
  goal: "golcu",
  "match-stats": "istatistik",
  mvp: "yildiz",
  "team-of-week": "kadro",
  "weekly-player": "oyuncu",
  "weekly-positions": "oduller",
};

/** Biten maç isteyen türler: maç seçicide bitenler öne gelir. */
export const FINISHED_FIRST = new Set(["result", "goal", "match-stats", "mvp", "match-timeline", "match-news"]);
/** Stüdyoda tek maçla dolan türler: maç uygulamada seçilir, stüdyo dolu açılır. */
export const STUDIO_NEEDS_MATCH = new Set(["live-score", "derby", "youtube-cover", "match-timeline", "match-lineups", "match-news"]);

export const toSuggestMatch = (m: ApiMatch): SuggestMatch => {
  const state = matchState(m);
  return {
    id: m.id,
    day: String(m.date ?? "").slice(0, 10),
    time: String(m.time ?? ""),
    leagueId: m.league_id != null ? Number(m.league_id) : null,
    seasonId: m.season_id != null ? Number(m.season_id) : null,
    leagueName: m.league_name ?? "",
    home: m.first_team_name,
    away: m.second_team_name,
    homeScore: m.first_team_score ?? null,
    awayScore: m.second_team_score ?? null,
    state: state === "finished" ? "finished" : state === "live" ? "live" : "upcoming",
  };
};

export function jobOfSuggestion(s: Suggestion): PoolJob {
  switch (s.kind) {
    case "result":
      return { kind: "match", matchId: s.match!.id, finished: true, sharedKey: s.key, webTemplate: "result" };
    case "match-day":
      return { kind: "match", matchId: s.match!.id, finished: false, sharedKey: s.key, webTemplate: "match-day" };
    case "weekly":
      return { kind: "weekly", sharedKey: s.key, webTemplate: "weekly-carousel" };
    case "standings":
      return { kind: "league", tab: "puan", sharedKey: s.key, webTemplate: "standings" };
    case "players":
      return { kind: "league", tab: "oyuncular", sharedKey: s.key, webTemplate: "top-scorers" };
    default:
      return { kind: "league", tab: "fikstur", day: s.day, sharedKey: s.key, webTemplate: "matches" };
  }
}

/** Telefonun kendi çizimiyle en iyi çıkmayan türler: canlı skor ve 5 sayfalık seri stüdyoda. */
export const STUDIO_FIRST = new Set(["live-score", "weekly-carousel"]);
/** Yalnız oynanmamış maçla anlamlı türler. */
export const UPCOMING_ONLY = new Set(["match-day", "countdown", "match-poster", "derby"]);

export const matchSharedKey = (matchId: number, finished: boolean) => `${finished ? "result" : "match-day"}:${matchId}`;

export interface StudioParams {
  sablon?: string;
  hazir?: number;
  project?: number;
  mac?: number;
  boyut?: string;
  [key: string]: string | number | undefined;
}
export const studioRoute = (params: StudioParams) => {
  const q = Object.entries(params)
    .filter(([, v]) => v != null && v !== "")
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join("&");
  return `/yonetim/araclar/icerik-havuzu/studyo${q ? `?${q}` : ""}`;
};

