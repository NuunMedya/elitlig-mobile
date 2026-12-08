/**
 * OYUN DÜNYASI v11 — 3B GÖRSELLER + PARLAK OYUN ARAYÜZÜ (2026-12).
 *
 * Kullanıcı Royal Match / Tiny Feast kalitesinde bir oyun arayüzü istedi;
 * kodla çizilmiş SVG simgeler bu kaliteye ulaşamadı. v11'de bütün nesneler
 * üretilmiş 3B görsellerdir (assets/game3d, ElitLig'e özgü, futbol temalı),
 * arayüz parçaları (panel, düğme, kapsül, şerit) ise dikey parlak
 * gradyan + üst ışık çizgisi + alt dudak ile kurulur. Gece/gündüz ayrımı
 * yoktur: oyun dünyası tek bir parlak sürümdür.
 */

import type { ImageSourcePropType } from "react-native";

/** Bir arayüz parçasının tonu: gradyan (üst → alt), üst ışık, alt dudak, yazı konturu. */
export interface ToonTone {
  grad: readonly [string, string];
  hi: string;
  lip: string;
  ink: string;
}

const tone = (top: string, bottom: string, hi: string, lip: string, ink: string): ToonTone => ({ grad: [top, bottom] as const, hi, lip, ink });

export const TOON = {
  /** Yazı konturu (lacivert). */
  outline: "#1B2A55",
  white: "#FFFFFF",
  blue: tone("#4F7BF0", "#2A4FB8", "#8FB0FF", "#1A3480", "#1B2A55"),
  navy: tone("#24356F", "#1A2754", "#3A4E94", "#101A3C", "#101A3C"),
  green: tone("#62D96D", "#27A243", "#A6F0AE", "#147629", "#0F5A1F"),
  orange: tone("#FFA046", "#F26A10", "#FFC896", "#A8430A", "#7A2E05"),
  yellow: tone("#FFE45C", "#FFC21A", "#FFF6B8", "#E09A00", "#B86F00"),
  purple: tone("#B36BFF", "#7A2FE0", "#DCB6FF", "#43108C", "#3A0E78"),
  red: tone("#FF6A6A", "#E0262F", "#FFB0B0", "#9C1018", "#7A0C12"),
  /** Ödül kaidesi (radyal): altın ve mavi. */
  plateGold: ["#FFF7D6", "#FFD76A", "#E9A316", "#B27806"] as const,
  plateBlue: ["#E3F0FF", "#8FC1FF", "#3F7FE0", "#2A5BB0"] as const,
  /** İlerleme çubuğu dolgusu. */
  fill: ["#FFE066", "#FFB300"] as const,
  track: "#152660",
  /** Sahnenin üstünde karartma (pencere arkası). */
  scrim: "rgba(10,18,45,0.55)",
  /** Bölüm taşının ışıması. */
  glow: "rgba(190,120,255,0.45)",
  shadow: "rgba(0,0,0,0.3)",
  /** Pencere gövdesi (krem). */
  cream: tone("#FFF4DC", "#FBE3B5", "#FFFFFF", "#D9B57A", "#5A3A0A"),
  /** Kilitli düğüm (arduvaz). */
  stone: tone("#C3CCDD", "#8F9BB5", "#EEF2F9", "#5F6A84", "#3F4860"),
  /** Harita yolu: kenar, dolgu, gölge. */
  roadEdge: "#C9A266",
  roadFill: "#F6E2B8",
  roadShade: "rgba(40,60,20,0.22)",
  roadDash: "rgba(255,255,255,0.9)",
} as const;

export type ToonToneKey = "blue" | "navy" | "green" | "orange" | "yellow" | "purple" | "red" | "cream";

/* ═══════════════════════ GÖRSELLER ═══════════════════════ */

export const ART3D = {
  stadium: require("../../assets/game3d/stadium.webp"),
  gift: require("../../assets/game3d/gift.webp"),
  wheel: require("../../assets/game3d/wheel.webp"),
  chest: require("../../assets/game3d/chest.webp"),
  goal: require("../../assets/game3d/goal.webp"),
  trophy: require("../../assets/game3d/trophy.webp"),
  starchest: require("../../assets/game3d/starchest.webp"),
  heart: require("../../assets/game3d/heart.webp"),
  coins: require("../../assets/game3d/coins.webp"),
  bolt: require("../../assets/game3d/bolt.webp"),
  star: require("../../assets/game3d/star.webp"),
  gear: require("../../assets/game3d/gear.webp"),
  lock: require("../../assets/game3d/lock.webp"),
  rocket: require("../../assets/game3d/rocket.webp"),
  hourglass: require("../../assets/game3d/hourglass.webp"),
  grass: require("../../assets/game3d/grass.webp"),
} satisfies Record<string, ImageSourcePropType>;

export type Art3DKey = keyof typeof ART3D;

/** Her oyunun 3B amblemi (oyun anahtarı → görsel). */
export const GAME_ART3D: Record<string, ImageSourcePropType> = {
  uclu: require("../../assets/game3d/g-uclu.webp"),
  ucle: require("../../assets/game3d/g-ucle.webp"),
  soyunma: require("../../assets/game3d/g-soyunma.webp"),
  kantin: require("../../assets/game3d/g-kantin.webp"),
  kariyer: require("../../assets/game3d/g-kariyer.webp"),
  penalti: require("../../assets/game3d/g-penalti.webp"),
  kadro: require("../../assets/game3d/g-kadro.webp"),
  savunma: require("../../assets/game3d/g-savunma.webp"),
  golf: require("../../assets/game3d/g-golf.webp"),
  slalom: require("../../assets/game3d/g-slalom.webp"),
  sektir: require("../../assets/game3d/g-sektir.webp"),
  eliteleague: require("../../assets/game3d/g-eliteleague.webp"),
  gunun: require("../../assets/game3d/g-gunun.webp"),
  kimbu: require("../../assets/game3d/g-kimbu.webp"),
  seri: require("../../assets/game3d/g-seri.webp"),
  tahmin: require("../../assets/game3d/g-tahmin.webp"),
  fantezi: require("../../assets/game3d/g-fantezi.webp"),
  tahminLigi: require("../../assets/game3d/g-tahminLigi.webp"),
  finalTahmin: require("../../assets/game3d/g-finalTahmin.webp"),
  kulupArenasi: require("../../assets/game3d/g-kulupArenasi.webp"),
};

/** Oyunun amblemi; bilinmeyen oyunda kupa. */
export const gameArt3d = (key: string | null | undefined): ImageSourcePropType => GAME_ART3D[key ?? ""] ?? ART3D.trophy;

/** Harita dekoru (yolun boş yanına). */
export const MAP_DECOR: ImageSourcePropType[] = [
  require("../../assets/game3d/d-tree.webp"),
  require("../../assets/game3d/d-bush.webp"),
  require("../../assets/game3d/d-flag.webp"),
  require("../../assets/game3d/d-bench.webp"),
  require("../../assets/game3d/d-cones.webp"),
  require("../../assets/game3d/d-balls.webp"),
  require("../../assets/game3d/d-goal.webp"),
  require("../../assets/game3d/d-crate.webp"),
];

/** Oyunun kartı/taşı için ton (kategori rengine yakın). */
const GAME_TONE: Record<string, ToonToneKey> = {
  uclu: "green",
  ucle: "purple",
  soyunma: "blue",
  kantin: "orange",
  kariyer: "green",
  penalti: "red",
  kadro: "green",
  savunma: "red",
  slalom: "orange",
  sektir: "blue",
  eliteleague: "green",
  gunun: "orange",
  kimbu: "purple",
  seri: "blue",
  tahmin: "blue",
  fantezi: "purple",
  tahminLigi: "blue",
  finalTahmin: "yellow",
  kulupArenasi: "orange",
};

export const gameTone = (key: string | null | undefined): ToonTone => TOON[GAME_TONE[key ?? ""] ?? "purple"];
