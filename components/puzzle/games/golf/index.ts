/**
 * FUTBOL GOLFÜ — Lig Yolu oyun modülü (yandan görünüm parkur golfü, WebView).
 *
 * Her bölüm bir delik: topu atış başından parkurun sonundaki mini kaleye en
 * az vuruşla sokarsın (par). Mahalle, park, çatılar, liman, sahil ve stadyum
 * parkurları; tepe, duvar, su, kum, çatı boşluğu, tente, rüzgâr, hareketli
 * bariyer ve köprü engelleri.
 * Oyun: games/golf.js (bölüm modu, docs/oyun-yenileme-2026-11.md §2).
 * Bölüm tablosu: lib/puzzle/levels/golf.ts (JS ile aynı; check:golf denetler).
 * Güçlendirici anahtarları sunucuyla birebir: durbun (bölüm öncesi),
 * tekrar_vur (oyun içi).
 */

import { goalSummary, LEVEL_COUNT } from "@/lib/puzzle/levels/golf";
import type { PuzzleGameModule } from "@/lib/puzzle/types";

import { GolfGame } from "./GolfGame";

export const golfModule: PuzzleGameModule = {
  key: "golf",
  title: "Futbol Golfü",
  tagline: `Topu en az vuruşla kaleye sok · ${LEVEL_COUNT} delik`,
  icon: "flag",
  tone: "win",
  boosters: [
    {
      key: "durbun",
      title: "Dürbün",
      description: "Bu delikte nişan yolu, topun ilk iki sekmesine kadar tam görünür.",
      icon: "eye",
      kind: "pre",
    },
    {
      key: "tekrar_vur",
      title: "Tekrar Vur",
      description: "Son vuruşunu geri al: top eski yerine döner, şut sayın geri gelir.",
      icon: "arrow-undo",
      kind: "live",
    },
  ],
  goalSummary,
  Game: GolfGame,
  fullBleed: true,
};
