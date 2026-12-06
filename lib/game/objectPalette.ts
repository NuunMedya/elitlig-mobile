/**
 * OYUN NESNELERİ — malzeme renkleri (veri).
 *
 * 2026-12 v6 "VİTRİN": Oyun Merkezi ve oyun ana sayfalarındaki her ikon,
 * düz glif yerine ışıkla modellenmiş bir NESNEDİR (kupa, top, çay bardağı,
 * forma, çark …). Hepsi aynı ışık düzenini paylaşır: anahtar ışık sol
 * üstten, sağ altta renkli dönüş ışığı, altta yumuşak temas gölgesi. Koyu
 * kontur YOKTUR; biçim ton geçişleriyle okunur.
 *
 * Her malzeme dört tondur: hi (parlama) → base (gövde) → mid (dönüş) → dark
 * (gölgede kalan yüz). components/gamehub/Objects.tsx yalnız buradan okur.
 */

export interface Mat {
  hi: string;
  base: string;
  mid: string;
  dark: string;
}

const m = (hi: string, base: string, mid: string, dark: string): Mat => ({ hi, base, mid, dark });

export const MAT = {
  gold: m("#FFF8D1", "#FFD045", "#F59E0B", "#A8530A"),
  silver: m("#FFFFFF", "#E6ECF5", "#A9B6CC", "#5E6B85"),
  white: m("#FFFFFF", "#F5F7FC", "#D3DAEA", "#97A3C0"),
  navy: m("#6B7AB8", "#2B3570", "#1A2152", "#0B0F2E"),
  red: m("#FFB3BE", "#FF3B5C", "#D61F45", "#7E0B2A"),
  coral: m("#FFC6A8", "#FF6B4A", "#E5432B", "#8A1D14"),
  orange: m("#FFD9A0", "#FF9A1F", "#EA6A0A", "#8C3505"),
  yellow: m("#FFF6B8", "#FFE03D", "#F5B400", "#996A00"),
  green: m("#C9FFB0", "#3FD957", "#17A847", "#0B5C2C"),
  mint: m("#C8FFF0", "#2FE0B4", "#10AE8C", "#075C4E"),
  teal: m("#B8F6FF", "#22C7E8", "#0A8FC2", "#06476B"),
  blue: m("#BFD9FF", "#3D8BFF", "#1F5FE0", "#0D2C85"),
  violet: m("#E2CCFF", "#9B5CFF", "#6D2EF0", "#33148A"),
  pink: m("#FFD0EA", "#FF5CB4", "#E0318E", "#7A0F4C"),
  amber: m("#FFE2A6", "#E99A2C", "#B8640E", "#5C2A04"),
  glass: m("#FFFFFF", "#EAF6FF", "#B9DDF5", "#7FB2D6"),
} as const;

export type MatName = keyof typeof MAT;

export const OBJ = {
  white: "#FFFFFF",
  /** Temas gölgesi ve derin gölgeler (saydamlık gradyanda). */
  ink: "#0A0630",
  /** Top yamaları. */
  patch: ["#5B6696", "#1B2148", "#0B0F2E"] as readonly string[],
  /** Çayın kehribar tonları (üst → dip). */
  tea: ["#FFB35C", "#D9480F", "#7A1F05"] as readonly string[],
  /** Kristal küre içindeki büyülü ışık. */
  aura: ["#FFFFFF", "#C7A6FF", "#7A3DFF"] as readonly string[],
  /** Alev (sıcak → uç). */
  flame: ["#FFF6C2", "#FFC530", "#FF6A1F", "#E0204A"] as readonly string[],
  /** Kâğıt / sayfa. */
  paper: ["#FFFFFF", "#F3F5FB", "#D9DFEE"] as readonly string[],
  /** Sayfa üzerindeki koyu yazı. */
  printInk: "#2B2F55",
  /** Ağ (file) çizgileri. */
  net: "rgba(255, 255, 255, 0.55)",
  /** Çarkın dilimleri. */
  wheel: ["#FF3B5C", "#FFD045", "#3D8BFF", "#3FD957", "#9B5CFF", "#FF9A1F", "#FF5CB4", "#22C7E8"] as readonly string[],
} as const;
