/**
 * Oyuncu kıyası ortak parçaları — `app/oyuncu-karsilastir.tsx` ve H2H ekranının
 * "Oyuncu kıyası" bölümü aynı metrik mantığını kullanır.
 */
import { get } from "@/lib/http";
import { duelWinner } from "@/components/teampage/ProfileKit";
import type { ApiPlayer, PlayerRankRow } from "@/lib/types";

/**
 * GET /api/players/:id/market-value — yalnız kullandığımız alan tiplenir.
 * Önbellek anahtarı oyuncu sayfasındakiyle AYNIDIR; iki ekran tek istek atar.
 */
export interface MarketValue {
  currentValue: number;
  currency: string;
}

export const getMarketValue = (playerId: number) =>
  get<MarketValue>(`/api/players/${playerId}/market-value`);

export const marketValueKey = (id: number) => ["players", "market-value", id] as const;


/** Sıralama ucu toplamları DİZE döndürür ("41", "1.95"); güvenli sayı. */
export function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

/** Tek ondalığa yuvarla — StatBar tam sayıyı ondalıksız, kalanı virgülle yazar. */
export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function ratio(part: number, whole: number): number {
  return whole > 0 ? round1(part / whole) : 0;
}

/** Piyasa değeri: oyuncu sayfasının ucu, yoksa oyuncu kaydındaki alan. */
export function marketOf(player: ApiPlayer | null | undefined, market: MarketValue | undefined): number | null {
  if (market && Number.isFinite(Number(market.currentValue))) return Number(market.currentValue);
  const raw = player?.market_value ?? player?.value;
  if (raw == null || raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Kıyas kartının tek satırı. */
export interface Metric {
  key: string;
  label: string;
  a: number;
  b: number;
  unit?: string;
  lowerIsBetter?: boolean;
  neutral?: boolean;
}

/** Kartın skoru: her taraf kaç metriği kazandı (nötr satırlar sayılmaz). */
export function tally(metrics: Metric[]): { a: number; b: number } {
  let a = 0;
  let b = 0;
  for (const m of metrics) {
    if (m.neutral) continue;
    const w = duelWinner(m.a, m.b, m.lowerIsBetter);
    if (w === "a") a += 1;
    else if (w === "b") b += 1;
  }
  return { a, b };
}

export function careerMetrics(
  playerA: ApiPlayer | null,
  playerB: ApiPlayer | null,
  marketA: number | null,
  marketB: number | null,
  currency: string,
): Metric[] {
  const a = careerOf(playerA);
  const b = careerOf(playerB);
  const list: Metric[] = [
    { key: "m", label: "Maç", a: a.matches, b: b.matches },
    { key: "g", label: "Gol", a: a.goals, b: b.goals },
    { key: "gpm", label: "Maç başı gol", a: ratio(a.goals, a.matches), b: ratio(b.goals, b.matches) },
    { key: "pts", label: "Ort. puan", a: ratio(a.points, a.matches), b: ratio(b.points, b.matches) },
    { key: "w", label: "Galibiyet", a: a.wins, b: b.wins },
  ];
  if (a.decided > 0 || b.decided > 0) {
    list.push({
      key: "wr",
      label: "Galibiyet oranı",
      a: a.decided > 0 ? Math.round((a.wins / a.decided) * 100) : 0,
      b: b.decided > 0 ? Math.round((b.wins / b.decided) * 100) : 0,
      unit: "%",
    });
  }
  list.push({ key: "y", label: "Sarı kart", a: a.yellow, b: b.yellow, lowerIsBetter: true });
  list.push({ key: "r", label: "Kırmızı kart", a: a.red, b: b.red, lowerIsBetter: true });
  if (marketA != null || marketB != null) {
    /* Büyük sayılar bar başlığına sığsın: milyon ya da bin birimine indirilir. */
    const max = Math.max(marketA ?? 0, marketB ?? 0);
    const div = max >= 1_000_000 ? 1_000_000 : max >= 1_000 ? 1_000 : 1;
    list.push({
      key: "mv",
      label: `Piyasa değeri (${currency === "TRY" ? "₺" : currency})`,
      a: round1((marketA ?? 0) / div),
      b: round1((marketB ?? 0) / div),
      unit: div === 1_000_000 ? " Mn" : div === 1_000 ? " bin" : "",
      neutral: marketA == null || marketB == null,
    });
  }
  return list;
}

export function scopeMetrics(rowA: PlayerRankRow, rowB: PlayerRankRow): Metric[] {
  return [
    { key: "m", label: "Maç", a: num(rowA.matches), b: num(rowB.matches) },
    { key: "g", label: "Gol", a: num(rowA.goals), b: num(rowB.goals) },
    { key: "as", label: "Asist", a: num(rowA.assists), b: num(rowB.assists) },
    { key: "gpm", label: "Maç başı gol", a: round1(num(rowA.goalsPerMatch)), b: round1(num(rowB.goalsPerMatch)) },
    { key: "ppm", label: "Maç başı puan", a: round1(num(rowA.pointsPerMatch)), b: round1(num(rowB.pointsPerMatch)) },
    { key: "c", label: "Kart", a: num(rowA.cards), b: num(rowB.cards), lowerIsBetter: true },
  ];
}

export function careerOf(player: ApiPlayer | null) {
  const wins = num(player?.wins);
  return {
    matches: num(player?.total_matches),
    goals: num(player?.total_goals),
    points: num(player?.total_points),
    wins,
    decided: wins + num(player?.draws) + num(player?.losses),
    yellow: num(player?.total_yellow_cards),
    red: num(player?.total_red_cards),
  };
}
