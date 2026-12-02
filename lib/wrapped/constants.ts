/** Yılın Özeti — yıl ve cihaz anahtarları (ekran, Skorlar şeridi ve Menü kartı ortak). */
export const WRAPPED_YEAR = 2026;

/** Kullanıcı özetini en az bir kez açtı mı. */
export const WRAPPED_SEEN_KEY = `elitlig.wrapped.${WRAPPED_YEAR}.seen`;

/** Skorlar'daki şerit kapatıldı mı. */
export const WRAPPED_BANNER_HIDDEN_KEY = `elitlig.wrapped.${WRAPPED_YEAR}.banner-hidden`;

/** Özetin uygulamada öne çıkarıldığı dönem: 1 Aralık – 31 Ocak. */
export function wrappedSeason(now = new Date()): boolean {
  const y = now.getFullYear();
  const m = now.getMonth();
  return (y === WRAPPED_YEAR && m === 11) || (y === WRAPPED_YEAR + 1 && m === 0);
}
