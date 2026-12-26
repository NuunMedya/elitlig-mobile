/** Yılbaşı Çekilişi — uygulama içi dönem ve sayaç yardımcıları. */

/** Bilet alımının kapandığı an (İstanbul gece yarısı). Asıl kural sunucudadır. */
const ENDS_AT = Date.parse("2027-01-01T00:00:00+03:00");
/** Giriş şeridi kapanıştan sonra bir süre daha durur: üye biletlerine baksın. */
const HIDE_AT = ENDS_AT + 14 * 24 * 60 * 60 * 1000;

export type NewYearPhase = "open" | "ended" | "hidden";

export function newYearPhase(now = Date.now()): NewYearPhase {
  if (now < ENDS_AT) return "open";
  return now < HIDE_AT ? "ended" : "hidden";
}

/** Kalan süre: "4 gün 03:12:45" · "03:12:45". */
export function countdownLabel(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const days = Math.floor(total / 86400);
  const clock = [Math.floor((total % 86400) / 3600), Math.floor((total % 3600) / 60), total % 60]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
  return days > 0 ? `${days} gün ${clock}` : clock;
}
