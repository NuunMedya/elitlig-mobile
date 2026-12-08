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
    golf: ["#7BEA9A", "#1FA457"],
    fantezi: ["#C9A2FF", "#5A2FC8"],
    tahminLigi: ["#7FD6FF", "#0B8BC4"],
    kulupArenasi: ["#FFA77A", "#D9541E"],
    eliteleague: ["#5EE6A8", "#0E8F6A"],
    finalTahmin: ["#FFD86B", "#E09A00"],
  } as Record<string, [string, string]>,

  /**
   * 2026-12 v5 "IŞIK" — Oyun Merkezi'nin dünyası. v4'ün konturlu çizgi film
   * dili (kalın koyu çizgi, çıkartma ikon, düz tepe çizimi) kullanıcı
   * tarafından reddedildi: "çizgi efekti istemiyorum, canlı parlak olsun".
   * Şimdi hiçbir parçada koyu kontur yok; hacim IŞIKLA verilir:
   *   · zemin: doygun mavi gradyan + renkli ışık lekeleri + solan ışık hüzmeleri
   *   · yüzeyler: 3 duraklı gradyan, üstte parlak cila, ince açık kenar,
   *     altta kendi renginde yumuşak ışıma (renkli gölge)
   *   · ikonlar: inci gibi parlak küre + oyunun koyu renginde glif
   */
  /**
   * 2026-12 v6 "VİTRİN" — kategori DÜNYALARI. Oyun Merkezi'nde sekme
   * değişince bütün zemin o dünyanın rengine akar; oyun ana sayfası da
   * kendi kategorisinin dünyasında açılır. Her dünya: 3 duraklı gökyüzü
   * (üst → dip) + iki renkli ışık lekesi.
   */
  world: {
    puzzle: { sky: ["#9A4BFF", "#5B21E0", "#250C82"], glow: ["#FF5CD6", "#3DD9FF"] },
    arcade: { sky: ["#22B0FF", "#1457F0", "#0A1F86"], glow: ["#3DFFD0", "#FFD045"] },
    quiz: { sky: ["#FF5CAA", "#C21D8F", "#470E7E"], glow: ["#FFB23D", "#7A5CFF"] },
    league: { sky: ["#1EDCA0", "#0B9B83", "#063F5C"], glow: ["#C9FF5C", "#3DB8FF"] },
    online: { sky: ["#FF9A3D", "#F0386B", "#64105E"], glow: ["#FFE03D", "#9B5CFF"] },
  } as Record<"puzzle" | "arcade" | "quiz" | "league" | "online", { sky: readonly [string, string, string]; glow: readonly [string, string] }>,

  /** v6 koleksiyon kartı ve açık paneller. */
  album: {
    /** Koleksiyon kartının inci çerçevesi (üst → alt). */
    frame: ["#FFFFFF", "#F4F2FF", "#DCD8F2"] as [string, string, string],
    ink: "#1C1846",
    soft: "#6B6896",
    /** Sahne penceresinin zemindeki temas gölgesi. */
    floor: "rgba(10, 6, 48, 0.35)",
    floorClear: "rgba(10, 6, 48, 0)",
    spot: "rgba(255, 255, 255, 0.55)",
    spotClear: "rgba(255, 255, 255, 0)",
    /** Alt menü: koyu, neredeyse opak cam (içerik altından okunmasın). */
    nav: ["rgba(24, 14, 78, 0.9)", "rgba(10, 6, 40, 0.97)"] as [string, string],
  },

  park: {
    sky: ["#1238E8", "#1C7BFF", "#25C4F5"] as [string, string, string],
    /** Zemin ışık lekeleri (merkezden saydama). */
    blobs: ["#FF4FD8", "#FFC93C", "#7C4DFF", "#3DFFC2", "#FF7A45"] as readonly string[],
    beam: "#FFFFFF",
    sparkle: "#FFFFFF",

    white: "#FFFFFF",
    /** Yazı gölgesi (yumuşak, kontur değil). */
    textShadow: "rgba(4, 20, 80, 0.45)",
    gloss: "rgba(255, 255, 255, 0.5)",
    glossSoft: "rgba(255, 255, 255, 0.18)",
    glossClear: "rgba(255, 255, 255, 0)",
    rim: "rgba(255, 255, 255, 0.55)",
    shadeClear: "rgba(0, 10, 50, 0)",
    shade: "rgba(0, 10, 50, 0.32)",
    /** Kürelerin düşen gölgesi (yumuşak, saydamlığı gradyanda). */
    shadowInk: "#000A3C",

    /** İnci küre: ışık → gövde → kenar. */
    pearl: ["#FFFFFF", "#F1F6FF", "#C9D8F5"] as [string, string, string],

    /** Cam yüzey (HUD kapsülü, sekme rayı, çip). */
    glass: "rgba(255, 255, 255, 0.2)",
    glassDeep: "rgba(6, 24, 92, 0.32)",
    glassRim: "rgba(255, 255, 255, 0.45)",

    /** Mavi yüzey (şehir şeridi, alt menü). */
    panel: ["#5B6CFF", "#3A3FE0", "#2A22B8"] as [string, string, string],
    panelGlow: "#5B4BFF",
    nav: ["#2F6BFF", "#1E45D8", "#1631A8"] as [string, string, string],

    gold: ["#FFF3A6", "#FFC93C", "#FF9A1F"] as [string, string, string],
    goldGlow: "#FFB21E",
    goldInk: "#7A3E00",

    play: ["#B6FF7A", "#3FD957", "#16A845"] as [string, string, string],
    playGlow: "#2BD957",

    tabOnInk: "#2340D8",
    tabIcon: "rgba(255, 255, 255, 0.9)",

    /** Öne çıkan kartlar (kaydırmalı vitrin): 3 durak. */
    feature: {
      gunun: ["#FFB020", "#FF5A4E", "#E0206E"] as [string, string, string],
      duel: ["#FF5FA2", "#B03CFF", "#5A2BE0"] as [string, string, string],
      eliteleague: ["#5CFFB0", "#14C27A", "#0B8A7A"] as [string, string, string],
    },
    dotOn: "#FFFFFF",
    dotOff: "rgba(255, 255, 255, 0.4)",

    chip: "rgba(0, 18, 70, 0.34)",
    badge: ["#FF8A9A", "#FF2D55"] as [string, string],
    badgeGlow: "#FF2D55",
    heart: "#FF4D6D",
    star: "#FFD23F",

    /** Ödül küreleri (glif rengi). */
    reward: { gift: "#F0478A", wheel: "#8B3DFF", chest: "#E07A12", penalty: "#1E9BE0", board: "#E09A00", shop: "#0EA89A", more: "#4A5BD8" },
    /** Zorluk etiketi: zor (kırmızı-turuncu), süper zor (mor). */
    hard: ["#FF9A6B", "#FF3D6E"] as [string, string],
    superHard: ["#C08BFF", "#7A2BFF"] as [string, string],
  },
} as const;
