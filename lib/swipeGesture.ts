/**
 * Yatay kaydırma jestleri için ortak karar.
 *
 * Sorun: satır kaydırma (tamamla/sil/ertele), takvim sayfa çevirme ve
 * mesaj yanıtlama jestleri en ufak yatay kıpırtıda dokunuşu sahipleniyor,
 * dikey liste kaydırması kopuyordu; ayrıca ekran kenarından yapılan
 * "geri" çekmesiyle yarışıyorlardı.
 *
 * Kural:
 *   - Ekranın sol kenarından (EDGE_ZONE) başlayan hareket yalnız GERİ
 *     içindir; satır/sayfa jestleri oradan başlayanı almaz.
 *   - Yatay jest ancak hareket açıkça yataysa (yeterli mesafe ve dikeye göre
 *     belirgin baskınlık) sahiplenilir. Aksi hâlde dokunuş dikey kaydırmada kalır.
 */
import type { PanResponderGestureState } from "react-native";

/** Geri çekmesinin başlayabildiği sol kenar şeridi (pt). */
export const EDGE_ZONE = 24;

/** Dokunuş sol kenar şeridinde mi başladı? */
export const startsAtEdge = (g: PanResponderGestureState) => g.x0 <= EDGE_ZONE;

/**
 * Hareket kesin bir yatay kaydırma mı? (mesafe ve yön baskınlığı)
 * `min`: en az yatay yol; dikey sapma 12pt'yi geçtiyse artık dikey kaydırmadır.
 */
export function isHorizontalSwipe(g: PanResponderGestureState, min = 20): boolean {
  const ax = Math.abs(g.dx);
  const ay = Math.abs(g.dy);
  return ax > min && ay < 12 && ax > ay * 2.5;
}

/** Satır/sayfa jestleri için: kenardan başlamayan, kesin yatay hareket. */
export const wantsRowSwipe = (g: PanResponderGestureState, min = 20) => !startsAtEdge(g) && isHorizontalSwipe(g, min);
