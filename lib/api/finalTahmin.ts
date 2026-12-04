/**
 * FİNAL TAHMİN KUPONU — routes/finalTahmin (web: pages/FinalTahminPage.jsx,
 * services/finalTahminApi.js, utils/finalTahminCoupon.js).
 *
 * Ankara finali için oran listesinden 4–6 tahminlik kupon kurulur, sunucuya
 * kaydedilir ve görsel olarak paylaşılır. Kupon mantığı (tekil kategoride
 * değiştirme, oyuncu başına tek seçim, üst sınır) web ile AYNIDIR; iki yerde
 * ayrışmaması için burada saf fonksiyon olarak durur.
 *
 * Bu, app/tahmin.tsx ("Kim Kazandı?") ve Tahmin Ligi'nden BAĞIMSIZ bir oyundur.
 */

import { get, post } from "../http";

export type FinalCategory = "GOAL_SCORER" | "CARD" | "SCORE" | "TOTAL_GOALS" | "BTTS" | "FIRST_HALF" | "MATCH_RESULT";

export interface FinalOdd {
  id: number;
  category_key: FinalCategory;
  selection_key?: string;
  selection_label: string;
  odds: number | string;
  player_id?: number | null;
  /** Kupona eklenirken doldurulur (oyuncu satırından). */
  player_name?: string;
  team_name?: string;
}

export interface FinalPlayer {
  id: number;
  player_name: string;
  team_key: string;
  team_name: string;
  odds?: FinalOdd[];
}

export interface FinalOptions {
  players: FinalPlayer[];
  generalOdds: FinalOdd[];
}

export interface FinalCouponItem {
  odds_id?: number;
  id?: number;
  category_key?: string;
  team_key?: string;
  team_name?: string;
  player_name?: string;
  player_name_snapshot?: string;
  selection_label?: string;
  selection_label_snapshot?: string;
  odds?: number | string;
  odds_snapshot?: number | string;
}

export interface FinalCoupon {
  couponNo: string;
  items: FinalCouponItem[];
  totalOdds: number;
  stakeAmount: number;
  potentialWinnings: number;
  createdAt: string | null;
}

export const FINAL_CATEGORY_TITLES: Record<FinalCategory, string> = {
  GOAL_SCORER: "Gol atar",
  CARD: "Kart görür",
  SCORE: "Skor tahmini",
  TOTAL_GOALS: "2,5 Alt / Üst",
  BTTS: "Karşılıklı gol",
  FIRST_HALF: "İlk yarı",
  MATCH_RESULT: "Maç sonu",
};

/** Web sayfasındaki sabit final eşleşmesi. */
export const FINAL_HOME = "İSİMSİZLER FK";
export const FINAL_AWAY = "ORHAN ASPAVA FK";
export const COUPON_STAKE = 20;
export const MIN_SELECTIONS = 4;
export const MAX_SELECTIONS = 6;

const SINGLE = new Set<string>(["SCORE", "TOTAL_GOALS", "BTTS", "FIRST_HALF", "MATCH_RESULT"]);
const MULTI = new Set<string>(["GOAL_SCORER", "CARD"]);

export async function getFinalTahminOptions(): Promise<FinalOptions> {
  const res = await get<Partial<FinalOptions>>("/api/final-tahmin/options");
  return {
    players: Array.isArray(res?.players) ? res.players : [],
    generalOdds: Array.isArray(res?.generalOdds) ? res.generalOdds : [],
  };
}

export const createFinalTahminCoupon = (oddsIds: number[]) =>
  post<Record<string, unknown>>("/api/final-tahmin/coupons", { oddsIds });

/** "2,40" — iki ondalık, Türkçe. */
export function formatOdds(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Eski "Alt Biter / Üst Biter" etiketleri açık baremle yazılır. */
export function formatSelectionLabel(categoryKey: string | undefined, label = ""): string {
  if (categoryKey !== "TOTAL_GOALS") return label;
  const n = label.toLocaleLowerCase("tr-TR");
  if (n.includes("alt")) return "2,5 Alt";
  if (n.includes("üst")) return "2,5 Üst";
  return label;
}

export const multiplyOdds = (items: FinalOdd[]) => items.reduce((p, item) => p * Number(item.odds), 1);

export function addOddToCoupon(coupon: FinalOdd[], odd: FinalOdd): { coupon: FinalOdd[]; error: string } {
  if (coupon.some((item) => item.id === odd.id)) return { coupon, error: "" };
  const at = coupon.findIndex((item) =>
    SINGLE.has(odd.category_key)
      ? item.category_key === odd.category_key
      : MULTI.has(odd.category_key) && item.category_key === odd.category_key && item.player_id === odd.player_id
  );
  if (at >= 0) return { coupon: coupon.map((item, i) => (i === at ? odd : item)), error: "" };
  if (coupon.length >= MAX_SELECTIONS) return { coupon, error: `Kupona en fazla ${MAX_SELECTIONS} tahmin ekleyebilirsin.` };
  return { coupon: [...coupon, odd], error: "" };
}

export const isCouponSubmittable = (coupon: FinalOdd[]) => coupon.length >= MIN_SELECTIONS && coupon.length <= MAX_SELECTIONS;

/** Sunucu yanıtını görselin tek kaynağı olacak biçime çevirir; eksikse hata fırlatır. */
export function normalizeCouponResponse(result: Record<string, unknown>): FinalCoupon {
  const couponNo = String(result?.couponNo ?? "");
  if (!couponNo) throw new Error("Kupon numarası alınamadı.");
  const items = Array.isArray(result?.items) ? (result.items as FinalCouponItem[]) : [];
  const totalOdds = Number(result?.totalOdds);
  const stakeAmount = Number(result?.stakeAmount);
  const potentialWinnings = Number(result?.potentialWinnings);
  if (!items.length || !Number.isFinite(totalOdds) || !Number.isFinite(stakeAmount) || !Number.isFinite(potentialWinnings)) {
    throw new Error("Sunucu eksik kupon bilgisi döndürdü.");
  }
  return { couponNo, items, totalOdds, stakeAmount, potentialWinnings, createdAt: (result?.createdAt as string) || null };
}

export function mapCouponItem(item: FinalCouponItem, teamNames: Record<string, string> = {}) {
  return {
    key: String(item.odds_id ?? item.id ?? Math.random()),
    categoryKey: item.category_key ?? "",
    teamName: item.team_key ? teamNames[item.team_key] || "" : item.team_name || "",
    playerName: item.player_name_snapshot ?? item.player_name ?? "",
    selectionLabel: item.selection_label_snapshot ?? item.selection_label ?? "",
    odds: item.odds_snapshot ?? item.odds,
  };
}
