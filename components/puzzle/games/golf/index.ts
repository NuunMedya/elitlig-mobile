/**
 * FUTBOL GOLFÜ — Lig Yolu oyun modülü (3B parkur golfü, WebView + three.js).
 *
 * Her bölüm bir delik: topu atış başından parkurun sonundaki bayraklı deliğe en
 * az vuruşla sokarsın (par). Kamera topun arkasında: üstte kaydırarak nişan,
 * altta geri çekip bırakarak vuruş; vuruş noktası (aşırtma, düz, yerden,
 * falso) sol alttaki toptan seçilir. Park, mahalle, sahil, liman, kır ve
 * stadyum parkurları; tepe, duvar, gölet, kum, ağaç, viraj, rüzgâr,
 * hareketli bariyer ve ada yeşili.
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
  tagline: `Topu en az vuruşla deliğe sok · ${LEVEL_COUNT} delik`,
  icon: "flag",
  tone: "win",
  boosters: [
    {
      key: "durbun",
      title: "Dürbün",
      description: "Bu delikte nişan yolu topun düşeceği ve duracağı yere kadar görünür; deliğe girecek mi, suya mı düşecek önceden bilirsin.",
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
