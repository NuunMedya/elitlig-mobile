/**
 * Piyasa değeri uçları — routes/marketValues.js
 *
 * NE: her oyuncunun sunucuda hesaplanan piyasa değeri (Türk lirası, ₺) ve
 * son hesaplamaya göre değişimi. Değer TAMAMEN sunucuda üretilir
 * (services/marketValue/valuation.js, "tl-v2"): tipik oyuncu tabanı × kriter
 * çarpanları (performans, oynanan maç, takım, lig, yaş, ödül, disiplin,
 * aktiflik); aktif oyuncu ortalaması hedef değere (5 Mn ₺) ayarlanır.
 * İstemci hiçbir bileşeni yeniden hesaplamaz; yalnız açıklamayı gösterir.
 *
 * NEDEN LİSTE UCU: kadro ekranı 20 oyuncu gösteriyor; oyuncu başına ayrı
 * istek atmak (N+1) hem yavaş hem gereksiz. `teamId` süzgeciyle tek çağrıda
 * takımın tamamı gelir ve `playerId → değer` haritasına çevrilir. Web paneli
 * de aynı yolu kullanır (src/hooks/useMarketValues.js).
 */

import { get } from "../http";

export interface MarketValueItem {
  playerId: number;
  playerName: string;
  playerImg: string | null;
  teamId: number | null;
  position: string | null;
  currentValue: number;
  previousValue: number | null;
  /** Bir önceki hesaplamaya göre fark; önceki değer yoksa 0. */
  changeAmount: number;
  changePercentage: number;
  globalRank: number | null;
  cityRank: number | null;
  positionRank: number | null;
  currency: string;
}

export interface MarketValueListResponse {
  total: number;
  limit: number;
  offset: number;
  items: MarketValueItem[];
}

export const getMarketValues = (query: { teamId?: number; cityId?: number; limit?: number } = {}) =>
  get<MarketValueListResponse>("/api/market-values", {
    teamId: query.teamId,
    cityId: query.cityId,
    limit: query.limit ?? 500,
  });

export const getTeamMarketValue = (teamId: number) => get<TeamMarketValue>(`/api/teams/${teamId}/market-value`);

/** GET /api/teams/:id/market-value — kadro toplam değeri. */
export interface TeamMarketValue {
  teamId: number;
  players: number;
  totalValue: number;
  averageValue: number;
  topValue: number;
  changeAmount: number;
  changePercentage: number;
  currency?: string;
}

/* ───────────── "Neden bu değer?" açıklaması (value_breakdown) ───────────── */

export interface MarketValueContribution {
  key: string;
  label: string;
  /** Çarpan (1 = etkisiz). */
  factor: number;
  /** "+%12" gibi kısa etki metni. */
  effect?: string;
  /** Bu kriterin değere TL katkısı (eksi olabilir). */
  amount: number;
  note?: string;
}

export interface MarketValueExplanation {
  model?: string;
  base: number;
  formulaValue: number;
  targetAverage?: number;
  contributions: MarketValueContribution[];
  stats?: { matches?: number; averageRating?: number | null; goals?: number; assists?: number; saves?: number; mvp?: number };
}

/** GET /api/players/:id/market-value — services/marketValue/read.js. */
export interface PlayerMarketValueDetail {
  playerId: number;
  currentValue: number;
  previousValue: number | null;
  changeAmount: number;
  changePercentage: number;
  trend?: "UP" | "DOWN" | "SAME";
  valueChangedAt?: string | null;
  formulaValue?: number | null;
  manualValue?: number | null;
  manualNote?: string | null;
  isManual?: boolean;
  explanation?: MarketValueExplanation | null;
  marketScore?: number;
  globalRank: number | null;
  cityRank: number | null;
  positionRank: number | null;
  percentile: number | null;
  positionGroup: string | null;
  lastCalculatedAt: string | null;
  currency: string;
}

export const FACTOR_LABELS: Record<string, string> = {
  performance: "Performans",
  reliability: "Oynanan maç",
  team: "Takım başarısı",
  league: "Lig seviyesi",
  age: "Yaş",
  awards: "Ödüller",
  discipline: "Disiplin",
  activity: "Aktiflik",
  rounding: "Yuvarlama",
};

/* ───────────── TL biçimleri (web src/api/marketValueApi.js ile aynı) ───────────── */

export const CURRENCY_SYMBOL = "₺";
const isNum = (value: unknown) => value != null && value !== "" && Number.isFinite(Number(value));

/** Tam biçim: "5.200.000 ₺". */
export function formatTl(value: unknown): string {
  if (!isNum(value)) return "—";
  return `${Math.round(Number(value)).toLocaleString("tr-TR")} ${CURRENCY_SYMBOL}`;
}

/** Kısa biçim: "5,2 Mn ₺" · "850 bin ₺" · "1,1 Mr ₺". */
export function formatTlCompact(value: unknown): string {
  if (!isNum(value)) return "—";
  const n = Number(value);
  const abs = Math.abs(n);
  const sign = n < 0 ? "−" : "";
  const one = (x: number) => (Math.round(x * 10) / 10).toLocaleString("tr-TR");
  if (abs >= 1e9) return `${sign}${one(abs / 1e9)} Mr ${CURRENCY_SYMBOL}`;
  if (abs >= 1e6) return `${sign}${one(abs / 1e6)} Mn ${CURRENCY_SYMBOL}`;
  if (abs >= 1e3) return `${sign}${Math.round(abs / 1e3).toLocaleString("tr-TR")} bin ${CURRENCY_SYMBOL}`;
  return `${sign}${Math.round(abs).toLocaleString("tr-TR")} ${CURRENCY_SYMBOL}`;
}

/** İşaretli değişim: "+350 bin ₺" / "−1,2 Mn ₺". */
export function formatTlChange(value: unknown): string {
  if (!isNum(value)) return "—";
  const n = Number(value);
  if (n === 0) return `0 ${CURRENCY_SYMBOL}`;
  return `${n > 0 ? "+" : ""}${formatTlCompact(n)}`;
}

/** Geriye uyumluluk: eski çağrılar TL biçimini alır (ETL birimi kaldırıldı). */
export const formatEtl = formatTl;
export const formatEtlShort = formatTlCompact;

/* ───────────── Halka açık sıralama (web: pages/MarketValueRankings.js) ───────────── */

export type MarketValuePosition = "" | "GOALKEEPER" | "DEFENDER" | "MIDFIELDER" | "FORWARD";
export type MarketValueSort = "marketValue" | "marketValueChange" | "marketScore" | "goals" | "matches";

export interface MarketValueRankingQuery {
  position?: MarketValuePosition;
  search?: string;
  sort?: MarketValueSort;
  teamId?: number;
  limit?: number;
  offset?: number;
}

export interface MarketValueRankingItem extends MarketValueItem {
  cityId?: number | null;
  marketScore?: number | null;
}

export interface MarketValueRankingResponse {
  total: number;
  limit: number;
  offset: number;
  items: MarketValueRankingItem[];
}

/** GET /api/market-values — web ile aynı süzgeç adları (mevki, arama, ölçüt, sayfa). */
export const getMarketValueRanking = (query: MarketValueRankingQuery = {}) =>
  get<MarketValueRankingResponse>("/api/market-values", {
    position: query.position || undefined,
    search: query.search?.trim() || undefined,
    sort: query.sort ?? "marketValue",
    teamId: query.teamId,
    limit: query.limit ?? 50,
    offset: query.offset ?? 0,
  });
