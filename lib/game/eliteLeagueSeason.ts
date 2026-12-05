/**
 * ELITELEAGUE SEZONU — cihazda tutulan tek devreli lig (saf mantık).
 *
 * Kullanıcının takımı + ligin en çok 7 takımı (toplam en çok 8). Fikstür
 * daire yöntemiyle: her takım her takımla bir kez oynar; her haftada
 * kullanıcının maçını o oynar, diğer maçlar takım gücüne göre canlandırılır
 * (Poisson). Puan: galibiyet 3, beraberlik 1. Sıralama: puan, averaj, atılan.
 */

import type { EliteLeagueTeam } from "@/lib/api/arena";

export interface SeasonRow {
  p: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
}

export interface SeasonFixture {
  home: number;
  away: number;
  hs: number | null;
  as: number | null;
}

export interface Season {
  v: 1;
  myTeamId: number;
  teamIds: number[];
  /** Haftalara bölünmüş fikstür. */
  rounds: SeasonFixture[][];
  round: number;
  table: Record<string, SeasonRow>;
  done: boolean;
}

export const SEASON_SIZE = 8;

const emptyRow = (): SeasonRow => ({ p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 });

/** Daire yöntemi (tek sayıda takımda "bay" = -1). */
export function roundRobin(ids: number[]): [number, number][][] {
  const list = ids.length % 2 ? [...ids, -1] : [...ids];
  const n = list.length;
  const rounds: [number, number][][] = [];
  for (let r = 0; r < n - 1; r += 1) {
    const games: [number, number][] = [];
    for (let i = 0; i < n / 2; i += 1) {
      const a = list[i];
      const b = list[n - 1 - i];
      if (a !== -1 && b !== -1) games.push(r % 2 ? [b, a] : [a, b]);
    }
    rounds.push(games);
    list.splice(1, 0, list.pop() as number);
  }
  return rounds;
}

/**
 * Yeni sezon: kullanıcının takımı ve güç sıralamasına yayılmış rakipler
 * (en güçlüler, ortalar ve zayıflar birlikte).
 */
export function newSeason(myTeamId: number, teams: EliteLeagueTeam[]): Season {
  const others = teams.filter((t) => t.id !== myTeamId).sort((a, b) => b.overall - a.overall);
  const want = Math.min(SEASON_SIZE - 1, others.length);
  const picks: EliteLeagueTeam[] = [];
  for (let i = 0; i < want; i += 1) picks.push(others[Math.round((i * (others.length - 1)) / Math.max(1, want - 1))]);
  const teamIds = [myTeamId, ...Array.from(new Set(picks.map((t) => t.id)))];
  const table: Record<string, SeasonRow> = {};
  for (const id of teamIds) table[id] = emptyRow();
  const rounds = roundRobin(teamIds).map((games) => games.map(([home, away]) => ({ home, away, hs: null, as: null })));
  return { v: 1, myTeamId, teamIds, rounds, round: 0, table, done: rounds.length === 0 };
}

/** Bu haftanın kullanıcı maçı (yoksa — bay haftası — null). */
export function myFixture(season: Season): SeasonFixture | null {
  const games = season.rounds[season.round];
  return games?.find((g) => g.home === season.myTeamId || g.away === season.myTeamId) ?? null;
}

function poisson(lambda: number, rand: () => number): number {
  const l = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k += 1;
    p *= rand();
  } while (p > l && k < 12);
  return k - 1;
}

/** Güce göre canlandırılmış skor (halı saha: maç başına ~5 gol). */
export function simulateScore(homeOverall: number, awayOverall: number, rand: () => number = Math.random): [number, number] {
  const diff = (homeOverall - awayOverall) / 12;
  const lh = Math.min(5, Math.max(0.6, 2.6 * Math.exp(diff * 0.5) + 0.2));
  const la = Math.min(5, Math.max(0.6, 2.4 * Math.exp(-diff * 0.5)));
  return [poisson(lh, rand), poisson(la, rand)];
}

function apply(table: Record<string, SeasonRow>, fx: SeasonFixture) {
  if (fx.hs == null || fx.as == null) return;
  const h = (table[fx.home] ??= emptyRow());
  const a = (table[fx.away] ??= emptyRow());
  h.p += 1;
  a.p += 1;
  h.gf += fx.hs;
  h.ga += fx.as;
  a.gf += fx.as;
  a.ga += fx.hs;
  if (fx.hs > fx.as) {
    h.w += 1;
    a.l += 1;
  } else if (fx.hs < fx.as) {
    a.w += 1;
    h.l += 1;
  } else {
    h.d += 1;
    a.d += 1;
  }
}

/**
 * Haftayı kapatır: kullanıcının skoru (kendi takımı açısından gf–ga) yazılır,
 * haftanın diğer maçları canlandırılır, tablo güncellenir. Yeni nesne döner.
 */
export function playRound(season: Season, gf: number, ga: number, overallOf: (id: number) => number, rand: () => number = Math.random): Season {
  const next: Season = JSON.parse(JSON.stringify(season));
  const games = next.rounds[next.round] ?? [];
  for (const fx of games) {
    if (fx.home === next.myTeamId) {
      fx.hs = gf;
      fx.as = ga;
    } else if (fx.away === next.myTeamId) {
      fx.hs = ga;
      fx.as = gf;
    } else {
      [fx.hs, fx.as] = simulateScore(overallOf(fx.home), overallOf(fx.away), rand);
    }
    apply(next.table, fx);
  }
  next.round += 1;
  next.done = next.round >= next.rounds.length;
  return next;
}

/** Bay haftası: yalnız diğer maçlar oynanır. */
export function skipRound(season: Season, overallOf: (id: number) => number, rand: () => number = Math.random): Season {
  return playRound(season, 0, 0, overallOf, rand);
}

export interface StandingRow extends SeasonRow {
  id: number;
  pts: number;
  avg: number;
}

export function standings(season: Season): StandingRow[] {
  return season.teamIds
    .map((id) => {
      const r = season.table[id] ?? emptyRow();
      return { id, ...r, pts: r.w * 3 + r.d, avg: r.gf - r.ga };
    })
    .sort((a, b) => b.pts - a.pts || b.avg - a.avg || b.gf - a.gf || a.id - b.id);
}

/** Kayıtlı sezon hâlâ geçerli mi (takımlar listede, biçim doğru). */
export function seasonValid(season: unknown, teams: EliteLeagueTeam[]): season is Season {
  const s = season as Season | null;
  if (!s || s.v !== 1 || !Array.isArray(s.teamIds) || !Array.isArray(s.rounds)) return false;
  const ids = new Set(teams.map((t) => t.id));
  return s.teamIds.every((id) => ids.has(id));
}
