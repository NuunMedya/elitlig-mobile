/**
 * EKRAN SINIFI — telefon, tablet ve geniş tablet kararının tek yeri.
 *
 *   tablet : pencerenin KISA kenarı ≥ 600 (Android'in sw600dp kuralı). Yatay
 *            tutulan telefon tablet sayılmaz.
 *   wide   : tablet ve genişlik ≥ 900: liste + ayrıntı yan yana sığar.
 *
 * Pencere ölçüsü kullanılır: bölünmüş ekranda dar kalan uygulama telefon
 * düzenine döner. Yalnız ekran YÖNÜ kararı cihazın kendisine bakar
 * (`isTabletDevice`), çünkü o karar pencereye göre değişmemelidir.
 */

import { Dimensions, useWindowDimensions } from "react-native";

export const TABLET_MIN = 600;
export const WIDE_MIN = 900;

export function useLayout() {
  const { width, height } = useWindowDimensions();
  const tablet = Math.min(width, height) >= TABLET_MIN;
  return { width, height, tablet, wide: tablet && width >= WIDE_MIN, landscape: width > height };
}

export function isTabletDevice(): boolean {
  const { width, height } = Dimensions.get("screen");
  return Math.min(width, height) >= TABLET_MIN;
}
