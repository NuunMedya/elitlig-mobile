/**
 * OYUN DÜNYASI RENKLERİ — 2026-12 v9 (veri).
 *
 * Kullanıcı v8 "Sade"yi (düz blok + tek simge) "çok basit" buldu; üç yeni yön
 * çizildi ve şunu seçti: "Gündüz modu 1 (Atölye), gece modu 3 (Gece Maçı)".
 *
 *   GÜNDÜZ · ATÖLYE   açık, hafif mor-gri zemin; beyaz haplar; oyun kartları
 *                     oyunun renginde, tonlu çizim kenardan taşar; koyu
 *                     mürekkep OYNA, seçili sekme beyaz dilim.
 *   GECE · GECE MAÇI  lacivert-siyah zemin üstünde silik SAHA ÇİZGİLERİ;
 *                     kartın üstü renkli çizim, altı koyu panel + ilerleme
 *                     çubuğu; vurgu NEON sarı-yeşil (seçili sekme, OYNA,
 *                     sıradaki bölüm); harita bir taktik tahtası.
 *
 * Uygulamanın teması açılışta seçilir (`isDark`); tema değişince uygulama
 * yeniden yüklenir. Bu yüzden palet modül yüklenirken bir kez seçilir.
 */


import { mix } from "./gameArt";

const DAY = {
  night: false,
  bg: "#F4F2F7",
  surface: "#FFFFFF",
  well: "#EAE7F0",
  ink: "#16131F",
  soft: "#7B7790",
  faint: "#A29EB4",
  line: "#ECE9F2",
  /** Üst şerit hapları. */
  chip: "#FFFFFF",
  chipInk: "#16131F",
  /** Sekmeler: gündüz beyaz dilim (zemin `well`). */
  tabOn: "#FFFFFF",
  tabOnInk: "#16131F",
  tabOff: "#7B7790",
  /** Ana düğme (OYNA, Başla …): gündüz koyu mürekkep. */
  accent: "#16131F",
  accentInk: "#FFFFFF",
  /** Alt menü. */
  nav: "rgba(255, 255, 255, 0.96)",
  navOn: "#16131F",
  navOff: "#A29EB4",
  /** Harita. */
  road: "#E6E2EE",
  dash: "#CBC6D8",
  locked: "#ECE9F2",
  lockedEdge: "#DCD8E4",
  lockedInk: "#B2AEC2",
  /** Sıradaki bölüm: gündüz boş (oyunun rengi), gece neon. */
  current: "",
  currentInk: "#FFFFFF",
  pin: "#16131F",
  pitch: "rgba(255, 255, 255, 0)",
  /** Pencereler. */
  sheet: "#FFFFFF",
  sheetRow: "#F4F2F7",
  scrim: "rgba(22, 19, 31, 0.45)",
  fadeTop: ["rgba(244, 242, 247, 1)", "rgba(244, 242, 247, 0)"] as [string, string],
  fadeBottom: ["rgba(244, 242, 247, 0)", "rgba(244, 242, 247, 1)"] as [string, string],
  /** Renkli kart üstünde koyu hap (bölüm, can). */
  onColorChip: "rgba(0, 0, 0, 0.22)",
  onColorSoft: "rgba(255, 255, 255, 0.82)",
  white: "#FFFFFF",
  coin: "#FDB022",
  coinInner: "#FEC84B",
  star: "#FDB022",
  heart: "#F04461",
  badge: "#F04461",
};

/** v9 gece paleti (v11'den beri kullanılmıyor; geri dönüş için duruyor). */
export const NIGHT: typeof DAY = {
  night: true,
  bg: "#0C0E1A",
  surface: "#171A2C",
  well: "#1A1D30",
  ink: "#FFFFFF",
  soft: "#8D92B0",
  faint: "#5D627E",
  line: "#23273D",
  chip: "#1A1D30",
  chipInk: "#FFFFFF",
  tabOn: "#C6F432",
  tabOnInk: "#0C0E1A",
  tabOff: "#8D92B0",
  accent: "#C6F432",
  accentInk: "#0C0E1A",
  nav: "rgba(12, 14, 26, 0.96)",
  navOn: "#C6F432",
  navOff: "#5D627E",
  road: "#1D2136",
  dash: "#3A3F60",
  locked: "#1A1D30",
  lockedEdge: "#2C3150",
  lockedInk: "#5D627E",
  current: "#C6F432",
  currentInk: "#0C0E1A",
  pin: "#FFFFFF",
  pitch: "rgba(255, 255, 255, 0.07)",
  sheet: "#171A2C",
  sheetRow: "#1F2338",
  scrim: "rgba(0, 0, 0, 0.6)",
  fadeTop: ["rgba(12, 14, 26, 1)", "rgba(12, 14, 26, 0)"],
  fadeBottom: ["rgba(12, 14, 26, 0)", "rgba(12, 14, 26, 1)"],
  onColorChip: "rgba(8, 10, 20, 0.6)",
  onColorSoft: "rgba(255, 255, 255, 0.82)",
  white: "#FFFFFF",
  coin: "#FDB022",
  coinInner: "#FEC84B",
  star: "#FDB022",
  heart: "#F04461",
  badge: "#F04461",
};

/** Etkin oyun dünyası paleti. */
// v11: oyun dünyası tek parlak sürüm (gece/gündüz ayrımı yok).
export const WP: WorldPalette = DAY;
export type WorldPalette = typeof DAY;

/** Her oyunun rengi (kart, çizim, OYNA dairesi, harita yolu). */
export const GAME_COLOR: Record<string, string> = {
  uclu: "#12B76A",
  ucle: "#7A5AF8",
  soyunma: "#2E7BFA",
  kantin: "#FF7A1A",
  kariyer: "#0BA5A0",
  penalti: "#F63D68",
  kadro: "#4CAF1A",
  savunma: "#E8453C",
  slalom: "#F59E0B",
  sektir: "#12A3E8",
  eliteleague: "#10A85A",
  gunun: "#FF5A36",
  kimbu: "#9B4DFF",
  seri: "#E8453C",
  tahmin: "#0CB3A6",
  fantezi: "#D63FB8",
  tahminLigi: "#12A3E8",
  finalTahmin: "#F59E0B",
  kulupArenasi: "#FF7A1A",
};

export const gameColor = (key: string | null | undefined) => GAME_COLOR[key ?? ""] ?? GAME_COLOR.penalti;

/** Günlük ödül ve araç renkleri. */
export const TOOL_COLOR = {
  gift: "#F63D68",
  wheel: "#7A5AF8",
  chest: "#FF7A1A",
  penalty: "#2E7BFA",
  board: "#F59E0B",
  shop: "#0CB3A6",
  more: "#6E6A82",
} as const;

/** Oyun renginin koyu tonu (düğme dudağı, kupa düğümü). */
export const gameDeep = (key: string | null | undefined) => mix(gameColor(key), "#000000", 0.2);
