/**
 * Yönetim modül grubu → IconTile tonu. Tüm sayfalar (/yonetim/tum) ve ana
 * ekrandaki "Sabitlediklerim" şeridi aynı sözlüğü kullanır: bir sayfa iki
 * yerde de aynı renkte görünür (Lig yönetimi ekranıyla aynı renk dili).
 */

import type { IconTileTone } from "@/components/ui";

export const GROUP_TONE: Record<string, IconTileTone> = {
  "is-akisi": "gold",
  maclar: "violet",
  ligler: "signature",
  takimlar: "cyan",
  oyuncular: "mint",
  disiplin: "red",
  icerik: "gold",
  uyeler: "pink",
  yonetim: "neutral",
  araclar: "cyan",
};

/** Modül rotası → tonu (bir rota birden çok grupta ise ilk grubunki). */
export function moduleToneMap(groups: { key: string; modules: { route: string }[] }[]): Map<string, IconTileTone> {
  const map = new Map<string, IconTileTone>();
  for (const g of groups) for (const m of g.modules) if (!map.has(m.route)) map.set(m.route, GROUP_TONE[g.key] ?? "violet");
  return map;
}
