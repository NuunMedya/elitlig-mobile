/**
 * OLAY KODU AİLELERİ — sunucudaki constants/matchEvents.js sayım listelerinin
 * aynısı. Veritabanında iki nesil kod bir arada durur: reji panelinin
 * GOAL_RIGHT_FOOT gibi kodları ve eski editörlerin gol, kafa_gol,
 * kendi_kalesine gibi kodları. Karşılaştırma büyük / küçük harf ayırmaz.
 * Bağımlılığı yoktur (scripts/check-content-pool.mjs).
 */

export const eventCode = (value: unknown) => String(value ?? "").trim().toUpperCase();

export const GOAL_CODES: readonly string[] = [
  "GOAL",
  "PEN_GOAL",
  "GOAL_RIGHT_FOOT",
  "GOAL_LEFT_FOOT",
  "GOAL_HEADER",
  "GOAL_PENALTY",
  "GOAL_FREEKICK",
  "GOAL_LONG_RIGHT",
  "GOAL_LONG_LEFT",
  "GOL",
  "PENALTI_GOL",
  "KAFA_GOL",
];
/** GOAL_OWN: reji panelinin (canlı yayın) kullandığı kod. */
export const OWN_GOAL_CODES: readonly string[] = ["OG", "OWN_GOAL", "GOAL_OWN", "KENDI_KALESINE"];
export const ASSIST_CODES: readonly string[] = ["ASSIST", "ASIST", "GOAL_ASSIST"];
export const YELLOW_CODES: readonly string[] = ["YELLOW", "YELLOW_CARD", "SARI_KART"];
export const RED_CODES: readonly string[] = ["RED", "RED_CARD", "KIRMIZI_KART"];

/** Golün yazıldığı taraf: kendi kalesine golde rakip. Takımı bilinmeyen gol yazılmaz. */
export function creditedSide(event: { olay_kodu?: unknown; takim_id?: unknown }, homeTeamId: unknown, awayTeamId: unknown): "home" | "away" | null {
  const code = eventCode(event.olay_kodu);
  const own = OWN_GOAL_CODES.includes(code);
  if (!own && !GOAL_CODES.includes(code)) return null;
  const team = Number(event.takim_id);
  if (!team) return null;
  const side = team === Number(homeTeamId) ? "home" : team === Number(awayTeamId) ? "away" : null;
  if (!side || !own) return side;
  return side === "home" ? "away" : "home";
}
