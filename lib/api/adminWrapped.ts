import { get } from "../http";

/**
 * 2026 WRAPPED ANALİZİ (Yılın Özeti) — yönetim raporu, analytics.view.
 * GET /api/admin/wrapped/stats?year=2026 (web: pages/management/analytics/wrapped).
 *
 * Üyenin kendi özeti `lib/api/wrapped.ts` içindedir; bu dosya yalnız
 * yönetim tarafındaki toplu istatistikleri okur.
 */

export interface WrappedStatsTotals {
  viewers: number;
  opens: number;
  completers: number;
  /** 0-100 tam sayı. */
  completionRate: number;
  imageSharers: number;
  imageShares: number;
  videoSharers: number;
  videoShares: number;
  playerViewers: number;
  fanViewers: number;
  /** 0-100 tam sayı. */
  shareRate: number;
}

export interface WrappedStats {
  year: number;
  totals: WrappedStatsTotals;
  daily: { date: string; viewers: number; shares: number }[];
  slides: { key: string; viewers: number; shares: number }[];
  platforms: { platform: string; viewers: number }[];
  video: { requested: number; ready: number };
}

export const WRAPPED_FIRST_YEAR = 2026;

/** 2026'dan bu yıla kadar (yeniden eskiye). */
export function wrappedYears(now = new Date()): number[] {
  const last = Math.max(WRAPPED_FIRST_YEAR, now.getFullYear());
  return Array.from({ length: last - WRAPPED_FIRST_YEAR + 1 }, (_, i) => last - i);
}

/** Hikâyedeki kareler, gösterim sırasıyla. */
export const WRAPPED_SLIDE_ORDER = [
  "intro", "pitch", "goals", "clip", "month", "moments", "match", "team", "duo", "record",
  "calendar", "rivals", "awards", "rank", "predict", "stands", "persona", "final",
];

export const WRAPPED_SLIDE_LABELS: Record<string, string> = {
  intro: "Açılış",
  pitch: "Sahada",
  goals: "Goller",
  clip: "Gol kamerası",
  month: "En parlak ay",
  match: "Yılın maçı",
  team: "Takımın",
  duo: "En iyi ikili",
  record: "Skor tabelası",
  awards: "Vitrin",
  rank: "Gol krallığı",
  predict: "Tahmin Ligi",
  stands: "Tribünde",
  persona: "Tipin",
  final: "Kapanış kartı",
  rivals: "Rakipler",
  calendar: "Takvim",
  moments: "Anlar",
};

/** Bilinmeyen kare anahtarı olduğu gibi yazılır. */
export const wrappedSlideLabel = (key: string) => WRAPPED_SLIDE_LABELS[key] ?? String(key ?? "");

/** Kareleri hikâye sırasına dizer; bilinmeyenler sunucu sırasıyla sona eklenir. */
export function orderWrappedSlides<T extends { key: string }>(slides: T[] | null | undefined): T[] {
  const rank = (key: string) => {
    const i = WRAPPED_SLIDE_ORDER.indexOf(key);
    return i === -1 ? WRAPPED_SLIDE_ORDER.length : i;
  };
  return (slides ?? [])
    .map((slide, index) => ({ slide, index }))
    .sort((a, b) => rank(a.slide.key) - rank(b.slide.key) || a.index - b.index)
    .map((x) => x.slide);
}

const PLATFORMS: Record<string, string> = { ios: "iOS", android: "Android", web: "Web", unknown: "Bilinmiyor" };
export const wrappedPlatformLabel = (key: string) => PLATFORMS[String(key || "unknown").toLowerCase()] ?? String(key);

export const getWrappedStats = (year: number) =>
  get<WrappedStats>("/api/admin/wrapped/stats", { year }, { timeout: 60_000 });

export const adminWrappedKeys = {
  stats: (year: number) => ["admin", "wrapped-stats", year] as const,
};
