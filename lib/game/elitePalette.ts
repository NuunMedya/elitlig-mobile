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
