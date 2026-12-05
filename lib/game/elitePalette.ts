/**
 * ELITELEAGUE menüsünün renk verisi (oyun dünyası; iki temada aynı).
 * Menü, arkada oynayan vitrin maçının üstüne biner: üstte başlık, altta
 * kartlar okunsun diye gece lacivertinden yarı saydam bir perde.
 */
export const ELITE_SCRIM = {
  colors: ["rgba(11, 16, 48, 0.88)", "rgba(11, 16, 48, 0.15)", "rgba(11, 16, 48, 0.25)", "rgba(11, 16, 48, 0.94)"] as [string, string, string, string],
  locations: [0, 0.3, 0.55, 0.85] as [number, number, number, number],
};

/** Kadro ekranındaki küçük saha (oyundaki çimle aynı tonlar). */
export const ELITE_PITCH = {
  grass: ["#2f9a46", "#278a3c"] as [string, string],
  line: "rgba(255, 255, 255, 0.55)",
  slotEdge: "rgba(255, 255, 255, 0.9)",
  slotPick: "#FFD23F",
  slotShadow: "rgba(6, 10, 24, 0.45)",
  nameBg: "rgba(6, 10, 24, 0.72)",
};

/**
 * Menü ve alt sayfaların koyu "oyun" teması (iki temada aynı): gece
 * lacivertinde paneller, beyaz metin, altın vurgular.
 */
export const ELITE_UI = {
  panel: "#141B45",
  panelHi: "#1E2766",
  ink: "#FFFFFF",
  muted: "rgba(255, 255, 255, 0.68)",
  soft: "rgba(255, 255, 255, 0.08)",
  pick: "rgba(63, 214, 116, 0.22)",
  line: "rgba(255, 255, 255, 0.1)",
  edge: "rgba(255, 210, 63, 0.35)",
  glow: "rgba(124, 77, 255, 0.55)",
  gold: "#FFD23F",
  /** Panel zemini: üstte bir tık açık, altta koyu. */
  panelGrad: ["#232C6E", "#121842"] as [string, string],
  /** Karşılaşma kartı. */
  vsGrad: ["#2A1A6E", "#141B45", "#0B1030"] as [string, string, string],
  /** Mod kutuları. */
  quickGrad: ["#8B5CF6", "#5B21B6"] as [string, string],
  seasonGrad: ["#F5B700", "#B45309"] as [string, string],
  friendGrad: ["#14B8A6", "#0F766E"] as [string, string],
};
