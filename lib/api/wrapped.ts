import { get } from "../http";

/**
 * YILIN ÖZETİ ("ElitLig 2026") — GET /api/career/year-wrapped?year=2026
 * (elitlig-server services/career/yearWrapped.js).
 *
 * `player` yalnız oyuncu profili bağlı ve o yıl yayınlanmış maçı olan üyede
 * dolu gelir; `fan` herkese döner. Bir blok null ise istemci o kartı atlar —
 * hiçbir sayı uydurulmaz.
 */

export interface WrappedMonth {
  matches: number;
  goals: number;
  assists: number;
}

export interface WrappedPlayer {
  id: number;
  name: string;
  image: string | null;
  position: string | null;
  teams: string[];
  totals: { matches: number; goals: number; assists: number; saves: number; yellow: number; red: number; captain: number; rating: number | null };
  goalTypes: { right: number; left: number; head: number; penalty: number; freeKick: number; longRange: number };
  record: { wins: number; draws: number; losses: number; winRate: number | null };
  months: WrappedMonth[];
  bestMonth: ({ month: number } & WrappedMonth) | null;
  bestMatch: {
    matchId: number;
    date: string;
    home: string;
    away: string;
    homeScore: number | null;
    awayScore: number | null;
    side: "home" | "away" | null;
    result: "W" | "D" | "L" | null;
    goals: number;
    assists: number;
    rating: number | null;
  } | null;
  streak: number;
  opponents: number;
  favoriteVictim: { team: string; goals: number; matches: number } | null;
  awards: { motm: number; weekly: number; total: number };
  fanVoteWins: number;
  goalRank: { rank: number; of: number; topPercent: number } | null;
  /** Canlı yayında kaydedilen gol klipleri (Kasım 2026'dan beri), en yeni önce. */
  clips?: WrappedClip[];
}

export interface WrappedClip {
  id: number;
  matchId: number;
  minute: number | null;
  url: string;
  poster: string | null;
  durationMs: number | null;
  portrait: boolean;
  label: string | null;
  date: string | null;
}

export interface WrappedFan {
  active: boolean;
  predictions: { count: number; points: number; exact: number; hits: number; accuracy: number | null; scorerHits: number } | null;
  follows: { teams: { id: number; name: string; logo: string | null }[]; teamCount: number; matches: number };
  fanVotes: number;
  arena: { plays: number; games: number; favorite: string; favoritePlays: number; favoriteBest: number } | null;
}

export type WrappedPersonaKey =
  | "finisher"
  | "playmaker"
  | "wall"
  | "mvp"
  | "winner"
  | "marathon"
  | "teamPlayer"
  | "oracle"
  | "predictor"
  | "gamer"
  | "loyal"
  | "newcomer";

export interface YearWrapped {
  year: number;
  user: { name: string; firstName: string; image: string | null };
  player: WrappedPlayer | null;
  fan: WrappedFan;
  persona: { key: WrappedPersonaKey; title: string; line: string };
  empty: boolean;
}

export const getYearWrapped = (year: number) => get<YearWrapped>("/api/career/year-wrapped", { year }, { retry: false });

/* ───────────── Önizleme verisi (yalnız geliştirme: ?demo=oyuncu|taraftar) ───────────── */

const DEMO_PLAYER: YearWrapped = {
  year: 2026,
  user: { name: "Emre Kaya", firstName: "Emre", image: null },
  player: {
    id: 1,
    name: "Emre Kaya",
    image: null,
    position: "Forvet",
    teams: ["Kuzey Yıldızları"],
    totals: { matches: 27, goals: 31, assists: 12, saves: 0, yellow: 3, red: 0, captain: 9, rating: 8.1 },
    goalTypes: { right: 17, left: 6, head: 5, penalty: 3, freeKick: 2, longRange: 4 },
    record: { wins: 17, draws: 4, losses: 6, winRate: 63 },
    months: [
      { matches: 2, goals: 1, assists: 1 },
      { matches: 3, goals: 3, assists: 1 },
      { matches: 4, goals: 7, assists: 2 },
      { matches: 3, goals: 2, assists: 2 },
      { matches: 2, goals: 2, assists: 0 },
      { matches: 1, goals: 0, assists: 1 },
      { matches: 0, goals: 0, assists: 0 },
      { matches: 1, goals: 1, assists: 0 },
      { matches: 3, goals: 4, assists: 2 },
      { matches: 4, goals: 6, assists: 2 },
      { matches: 3, goals: 4, assists: 1 },
      { matches: 1, goals: 1, assists: 0 },
    ],
    bestMonth: { month: 3, matches: 4, goals: 7, assists: 2 },
    bestMatch: { matchId: 1, date: "2026-03-14", home: "Kuzey Yıldızları", away: "Liman Spor", homeScore: 6, awayScore: 2, side: "home", result: "W", goals: 4, assists: 1, rating: 9.6 },
    streak: 7,
    opponents: 14,
    favoriteVictim: { team: "Liman Spor", goals: 6, matches: 2 },
    awards: { motm: 6, weekly: 3, total: 9 },
    fanVoteWins: 5,
    goalRank: { rank: 4, of: 186, topPercent: 3 },
    // Önizleme klibi: geliştirmede public/demo altına konan yer tutucu (depoda yok; yoksa kare kapaksız açılır).
    clips: [
      { id: 1, matchId: 9, minute: 37, url: "/demo/clip.webm", poster: "/demo/poster.jpg", durationMs: 6000, portrait: true, label: "Kuzey Yıldızları – Atlas Gençlik", date: "2026-11-22" },
      { id: 2, matchId: 8, minute: 12, url: "/demo/clip.webm", poster: "/demo/poster.jpg", durationMs: 6000, portrait: true, label: "Bozkır United – Kuzey Yıldızları", date: "2026-11-15" },
      { id: 3, matchId: 7, minute: 58, url: "/demo/clip.webm", poster: "/demo/poster.jpg", durationMs: 6000, portrait: true, label: "Kuzey Yıldızları – Liman Spor", date: "2026-11-08" },
    ],
  },
  fan: {
    active: true,
    predictions: { count: 64, points: 212, exact: 9, hits: 37, accuracy: 58, scorerHits: 11 },
    follows: { teams: [{ id: 1, name: "Kuzey Yıldızları", logo: null }, { id: 2, name: "Bozkır United", logo: null }], teamCount: 2, matches: 41 },
    fanVotes: 23,
    arena: { plays: 148, games: 5, favorite: "penalti", favoritePlays: 61, favoriteBest: 2480 },
  },
  persona: { key: "finisher", title: "Bitirici", line: "Topu ağlarla buluşturmak senin işin. Kaleciler seni rüyasında gördü." },
  empty: false,
};

const DEMO_FAN: YearWrapped = {
  year: 2026,
  user: { name: "Zeynep", firstName: "Zeynep", image: null },
  player: null,
  fan: {
    active: true,
    predictions: { count: 88, points: 274, exact: 14, hits: 52, accuracy: 61, scorerHits: 8 },
    follows: { teams: [{ id: 1, name: "Bozkır United", logo: null }, { id: 2, name: "Atlas Gençlik", logo: null }, { id: 3, name: "Kuzey Yıldızları", logo: null }], teamCount: 3, matches: 57 },
    fanVotes: 34,
    arena: { plays: 96, games: 4, favorite: "kimbu", favoritePlays: 40, favoriteBest: 1320 },
  },
  persona: { key: "oracle", title: "Kâhin", line: "Skorları maçtan önce bildin. Bir sonraki maçı da sana soracağız." },
  empty: false,
};

export function demoWrapped(kind: string | undefined): YearWrapped | null {
  if (kind === "oyuncu") {
    // Yer tutucu klip yerel sunucudan (web önizleme); mutlak adres → mediaUrl dokunmaz.
    const origin = (globalThis as { location?: { origin?: string } }).location?.origin ?? "";
    const clips = DEMO_PLAYER.player?.clips?.map((c) => ({ ...c, url: origin + c.url, poster: c.poster ? origin + c.poster : null }));
    return { ...DEMO_PLAYER, player: DEMO_PLAYER.player ? { ...DEMO_PLAYER.player, clips } : null };
  }
  if (kind === "taraftar") return DEMO_FAN;
  return null;
}
