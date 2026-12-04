/**
 * ÖZEL LİG SAYFALARI (Junior Cup vb.) — halka açık liste.
 *
 * Sunucu: GET /api/league-portals → { portals: LeaguePortal[] } (yalnız etkin
 * sayfalar; web: src/portal/PortalContext.js). Yönetim uçları ayrıdır
 * (lib/api/admin/portals.ts); tipler oradan paylaşılır.
 */

import { get } from "../http";
import type { LeaguePortal } from "./admin/portals";

export type { LeaguePortal, PortalLeague } from "./admin/portals";

export const PORTALS_QUERY_KEY = ["league-portals"] as const;

export async function getLeaguePortals(): Promise<LeaguePortal[]> {
  const res = await get<{ portals?: LeaguePortal[] }>("/api/league-portals");
  return Array.isArray(res?.portals) ? res.portals : [];
}

/** Adres parçasından portal (web: findPortalBySlug). */
export function findPortalBySlug(portals: LeaguePortal[] | undefined, slug: string | undefined | null) {
  const key = String(slug ?? "").trim().toLocaleLowerCase("tr-TR");
  if (!key) return null;
  return (portals ?? []).find((portal) => portal.slug === key) ?? null;
}
