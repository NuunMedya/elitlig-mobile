/**
 * OYUN MERKEZİ — oyun-içi renkler (veri; iki temada da aynı gece-stadyum
 * dünyası). Bileşenler bu dosyayı içe aktarır; components/ ve app/ altında
 * çıplak hex yazılmaz.
 */

export const HUB = {
  /** Ekran zemini: üstten alta derin gece moru. */
  bg: ["#2A1468", "#1A0E45", "#0E0828"] as [string, string, string],
  /** Şehir kartının gökyüzü (alacakaranlık). */
  sky: ["#5B3DF5", "#B04AD8", "#FF8A5B"] as [string, string, string],
  skyline: "#2A1A6E",
  skylineFar: "#4A2E9E",
  window: "#FFD86B",
  stadium: "#FFFFFF",
  stadiumShade: "#CFC8F5",
  arch: "#FFE45C",
  grass: ["#5BE36B", "#1FA83A"] as [string, string],
  beam: "rgba(255, 244, 196, 0.35)",

  white: "#FFFFFF",
  ink: "#1F2333",
  inkShadow: "rgba(0, 0, 0, 0.45)",
  muted: "rgba(255, 255, 255, 0.72)",
  faint: "rgba(255, 255, 255, 0.5)",
  card: "rgba(255, 255, 255, 0.08)",
  cardEdge: "rgba(255, 255, 255, 0.14)",
  cardPress: "rgba(255, 255, 255, 0.14)",
  chip: "rgba(0, 0, 0, 0.28)",

  gold: ["#FFE45C", "#F5A300"] as [string, string],
  goldLip: "#B07800",
  goldInk: "#4A2E00",
  star: "#FFD23F",
  heart: "#FF4D6D",
  green: "#5BE36B",
  track: "rgba(255, 255, 255, 0.16)",

  /** Kategori kurdeleleri. */
  ribbon: {
    quiz: ["#2F80ED", "#1A4FA6"] as [string, string],
    puzzle: ["#FF7AA8", "#C2185B"] as [string, string],
    arcade: ["#FFB547", "#E8650C"] as [string, string],
    endless: ["#FFE45C", "#E09A00"] as [string, string],
    league: ["#22B33A", "#147A26"] as [string, string],
    board: ["#8B5CF6", "#5A2FC8"] as [string, string],
    career: ["#14B8C4", "#0A7A85"] as [string, string],
  },

  /** Penaltı Düellosu tanıtımı: kırmızı ↔ mor çarpışma (iki rakip). */
  duel: ["#FF4D6D", "#C2185B", "#5A2FC8"] as [string, string, string],
  duelGlow: "rgba(255, 77, 109, 0.55)",
  duelChip: "rgba(255, 255, 255, 0.18)",

  /** Oyun ikon kareleri (açık → koyu). */
  game: {
    gunun: ["#7EC8FF", "#2F80ED"],
    kimbu: ["#C9A2FF", "#7C4DFF"],
    seri: ["#FF9F5A", "#F0601A"],
    tahmin: ["#5EE6A8", "#16A86A"],
    uclu: ["#6BEA62", "#22B33A"],
    ucle: ["#B79CFF", "#7C4DFF"],
    soyunma: ["#7EC8FF", "#1C78D6"],
    kantin: ["#FFB547", "#E8650C"],
    kariyer: ["#5EE6D8", "#0E9E92"],
    penalti: ["#FF7AA8", "#D9306E"],
    slalom: ["#FFE45C", "#E09A00"],
    sektir: ["#8FB4FF", "#3D5AFE"],
    savunma: ["#FF8A8A", "#E02D3C"],
    kadro: ["#9BE15D", "#4C9A1A"],
    fantezi: ["#C9A2FF", "#5A2FC8"],
    tahminLigi: ["#7FD6FF", "#0B8BC4"],
    kulupArenasi: ["#FFA77A", "#D9541E"],
    eliteleague: ["#5EE6A8", "#0E8F6A"],
    finalTahmin: ["#FFD86B", "#E09A00"],
  } as Record<string, [string, string]>,

  /**
   * 2026-12 v4 "GÜNDÜZ PARKI" — Oyun Merkezi'nin yeni dünyası. Uygulamanın
   * gece temasından bilerek ayrışır: içeri girince parlak gökyüzü, yeşil
   * tepeler ve stadyum; üstünde tombul, kalın konturlu, parlak oyun
   * parçaları (kraliyet mavisi paneller, altın çerçeve, yeşil OYNA).
   */
  park: {
    sky: ["#2EA8FF", "#6CCBFF", "#B8EBFF"] as [string, string, string],
    sun: "#FFF6C2",
    sunGlow: "rgba(255, 246, 194, 0.5)",
    cloud: "#FFFFFF",
    cloudShade: "#D6EEFF",
    hillFar: "#9BE07A",
    hillMid: "#6CCF52",
    grass: ["#5CC94A", "#2F9E33"] as [string, string],
    grassStripe: "rgba(255, 255, 255, 0.1)",
    stand: "#FF7A59",
    standShade: "#D9543A",
    standRoof: "#FFFFFF",
    flag: ["#FFD23F", "#FF4D6D", "#7C4DFF", "#2F80ED"] as [string, string, string, string],
    pole: "#E8EEF8",

    /** Kalın koyu kontur (her oyun parçasının dış çizgisi) ve yazı gölgesi. */
    edge: "#132456",
    textShadow: "#0E1F5C",
    rays: "rgba(255, 255, 255, 0.16)",
    gloss: "rgba(255, 255, 255, 0.32)",
    glossClear: "rgba(255, 255, 255, 0)",
    rim: "rgba(255, 255, 255, 0.4)",
    shade: "rgba(8, 18, 60, 0.28)",

    /** Kraliyet mavisi panel (şerit, sekme çubuğu, alt menü). */
    panel: ["#3B8CF5", "#1F5CCB"] as [string, string],
    panelDeep: "#16449E",
    panelSoft: "rgba(14, 40, 110, 0.5)",
    band: "rgba(10, 22, 70, 0.55)",

    /** Altın çerçeve ve altın düğme. */
    gold: ["#FFE878", "#FFB21E"] as [string, string],
    goldEdge: "#B86E00",
    goldInk: "#5A3300",

    /** Yeşil OYNA. */
    play: ["#8BEA5A", "#2EB33C"] as [string, string],
    playEdge: "#16702A",

    /** Kategori sekmeleri: etkin altın, edilgen yarı saydam lacivert. */
    tabOff: "rgba(14, 40, 110, 0.55)",
    tabOffEdge: "rgba(255, 255, 255, 0.35)",

    /** Öne çıkan kartlar (kaydırmalı vitrin). */
    feature: {
      gunun: ["#FFB03B", "#FF5E7E"] as [string, string],
      duel: ["#FF5D7C", "#7C3AED"] as [string, string],
      eliteleague: ["#3BD66B", "#0E8F6A"] as [string, string],
    },
    dotOn: "#FFFFFF",
    dotOff: "rgba(255, 255, 255, 0.45)",

    /** Rozet ve çip yüzeyleri. */
    chip: "rgba(10, 22, 70, 0.62)",
    badge: ["#FF7A8A", "#E0203F"] as [string, string],
    claim: ["#FFE878", "#FFB21E"] as [string, string],
  },
} as const;
