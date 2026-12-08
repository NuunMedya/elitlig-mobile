/**
 * OYUN DÜNYASI — 2026-12 v7 "AFİŞ" renkleri (veri).
 *
 * Kullanıcı v6'nın ışıklı, sisli, parlamalı dilini de beğenmedi: "çok daha
 * düzgün, çok daha net anlaşılır; gerekirse 2D ama renkleri canlı, dikkat
 * çeken" dedi ve oyun simgelerinin "çok daha özgün, özel çizimler" olmasını
 * istedi. v7 bir spor AFİŞİ gibi çizilir:
 *
 *   · DÜZ RENK: her renk 4 net tondur (light · base · shade · deep). Gradyan,
 *     bulanık ışıma, sis, ışık lekesi YOK. Hacim, keskin kenarlı açık ve koyu
 *     yüzlerle verilir (cel gölge).
 *   · Koyu dış kontur YOK (v4 kararı korunuyor); biçimler renk farkıyla ayrılır.
 *   · Zemin her kategoride tek, doygun bir renk + aynı rengin bir ton açığıyla
 *     çizilmiş büyük geometrik desen (bant, halka, nokta).
 *   · Kartlar ve paneller BEYAZ; yazı koyu mürekkep. Okunurluk önce.
 *
 * components/gamehub/* ve components/gamehome/* yalnız buradan renk okur.
 */

export interface Tone {
  light: string;
  base: string;
  shade: string;
  deep: string;
}

const t = (light: string, base: string, shade: string, deep: string): Tone => ({ light, base, shade, deep });

/** Ana renkler (doygun, düz). */
export const HUE = {
  red: t("#FF8A94", "#FF3B4E", "#D91F36", "#9E0F25"),
  orange: t("#FFB067", "#FF7A1A", "#E25A00", "#A63C00"),
  yellow: t("#FFE27A", "#FFC21A", "#F29F00", "#B36F00"),
  lime: t("#D2F76A", "#9BE31F", "#6CBF0B", "#417A05"),
  green: t("#6BEAA6", "#14C46D", "#0A9952", "#05683A"),
  teal: t("#72EDE2", "#17CDBB", "#0A9F94", "#066B66"),
  cyan: t("#86DDFF", "#22B6FF", "#0A88D8", "#055A99"),
  blue: t("#93AEFF", "#3F6DFF", "#2449E0", "#142B9E"),
  violet: t("#BCA1FF", "#7D4FFF", "#5A2BE0", "#36149A"),
  magenta: t("#FFA3E6", "#EC43C6", "#BC229E", "#7A0F66"),
  pink: t("#FFA3C6", "#FF4F93", "#E02A72", "#9E1149"),
  gold: t("#FFF0A8", "#FFCB3D", "#F4A21A", "#B86E00"),
  silver: t("#FFFFFF", "#E4E8F3", "#B9C1D8", "#7D87A6"),
  paper: t("#FFFFFF", "#F6F4FC", "#DCD8EE", "#B4AED0"),
  wood: t("#F2B27A", "#D9844A", "#B0612E", "#7A3E17"),
  grass: t("#7FE38A", "#3FC35A", "#2AA247", "#16742F"),
  night: t("#4A4880", "#2B2960", "#1B1945", "#100E2E"),
} as const;

export type HueName = keyof typeof HUE;

/** Mürekkep ve yüzeyler. */
export const INK = {
  /** Koyu mürekkep: başlık, rakam, çizgi içi detay. */
  ink: "#17133D",
  inkSoft: "#5E5A85",
  inkFaint: "#9C98BC",
  white: "#FFFFFF",
  /** Kart altı keskin gölge (düşen, bulanık değil). */
  drop: "rgba(16, 10, 60, 0.28)",
  /** Nesnenin zemine temas gölgesi (düz elips). */
  contact: "rgba(16, 10, 60, 0.18)",
  /** Beyaz cila yüzü (keskin kenarlı). */
  shine: "rgba(255, 255, 255, 0.55)",
  shineSoft: "rgba(255, 255, 255, 0.28)",
  /** Desen: zeminde aynı rengin açık tonu yerine beyaz bindirme. */
  pattern: "rgba(255, 255, 255, 0.10)",
  patternStrong: "rgba(255, 255, 255, 0.18)",
  patternDark: "rgba(16, 10, 60, 0.10)",
  /** Panel üstünde ince ayırıcı. */
  hair: "rgba(23, 19, 61, 0.08)",
  /** Beyaz yüzeyde soluk dolgu (sekme rayı, kapsül). */
  well: "#F0EEF8",
  /** Renkli zemin üstündeki yarı saydam beyaz ray. */
  rail: "rgba(255, 255, 255, 0.2)",
  railStrong: "rgba(255, 255, 255, 0.3)",
  scrim: "rgba(16, 10, 60, 0.22)",
} as const;

/**
 * Kategori dünyaları: düz zemin (üst · alt, çok yakın iki ton) + desen tonu.
 * Oyun Merkezi'nde sekme değişince bütün zemin bu renge akar; her oyunun
 * ana sayfası da kendi kategorisinin dünyasında açılır.
 */
export const WORLD = {
  puzzle: { top: "#6A3BFF", bottom: "#4E22E0", hue: "violet" as HueName },
  arcade: { top: "#2F5BFF", bottom: "#1E3FD6", hue: "blue" as HueName },
  quiz: { top: "#FF3D86", bottom: "#E01E6A", hue: "pink" as HueName },
  league: { top: "#10B868", bottom: "#08914F", hue: "green" as HueName },
  online: { top: "#FF7419", bottom: "#E85500", hue: "orange" as HueName },
} as const;

export type PosterWorld = keyof typeof WORLD;

/** Her oyunun amblem rengi (karo zemini). */
export const GAME_HUE: Record<string, HueName> = {
  uclu: "green",
  ucle: "violet",
  soyunma: "blue",
  kantin: "orange",
  kariyer: "teal",
  penalti: "pink",
  kadro: "lime",
  savunma: "red",
  slalom: "yellow",
  sektir: "cyan",
  eliteleague: "green",
  gunun: "orange",
  kimbu: "violet",
  seri: "red",
  tahmin: "teal",
  fantezi: "magenta",
  tahminLigi: "cyan",
  finalTahmin: "yellow",
  kulupArenasi: "orange",
};

/** Eylem rengi (Oyna, artı, onay). */
export const ACTION = {
  play: HUE.lime,
  playInk: "#1F3D00",
  gold: HUE.gold,
  goldInk: "#5A3300",
  alert: HUE.red,
} as const;
