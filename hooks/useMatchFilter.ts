/**
 * MAÇ SÜZGECİ — Maçlar ekranının çoklu il · lig · sezon · grup seçimi.
 *
 * NEDEN AYRI DURUM: genel kapsam (`useScope`) Lig sekmesinin, puan durumunun,
 * oyuncu listesinin TEK lig omurgasıdır. Maçlar ise birden çok il, lig, sezon
 * ve grubu bir arada gösterebilir; ikisini aynı durumda tutmak Lig sekmesini
 * bozardı. Süzgeç cihazda saklanır, yalnız Maçlar okur.
 *
 * AĞAÇ MODELİ — seçimler birbirine karışmaz, her dal kendi ebeveyninin
 * altında yaşar:
 *
 *   il ─┬─ (lig seçilmediyse)  → ilin BÜTÜN ligleri
 *       └─ lig ─┬─ (sezon yok) → ligin seçili gün penceresindeki maçları
 *               └─ sezon ─┬─ (grup yok) → sezonun tamamı
 *                         └─ grup      → yalnız o grupların maçları
 *
 * Hiç il seçilmemişse süzgeç boştur = TÜM TÜRKİYE. Bir ili kaldırmak altındaki
 * lig/sezon/grup seçimlerini de götürür; Ankara'nın ligleri İzmir'inkilerle
 * aynı listeye dökülmez.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useMemo, useState } from "react";

import type { ApiMatch } from "@/lib/types";

export interface FilterGroup {
  id: number;
  label: string;
  /** Grubun takımları — maçta `group_id` yoksa yedek eşleme. */
  teamIds?: number[];
}

export interface FilterSeason {
  id: number;
  label: string;
  /** Boş → sezonun bütün grupları. */
  groups: FilterGroup[];
}

export interface FilterLeague {
  id: number;
  label: string;
  /** Boş → sezon ayrımı yok (gün penceresi). */
  seasons: FilterSeason[];
}

export interface FilterCity {
  id: number;
  label: string;
  /** Boş → ilin bütün ligleri. */
  leagues: FilterLeague[];
}

export interface MatchFilter {
  /** Boş → Tüm Türkiye. */
  cities: FilterCity[];
}

export const EMPTY_FILTER: MatchFilter = { cities: [] };

const STORAGE_KEY = "elitlig.matchFilter.v1";

/* ───────────────────────────── yardımcılar ───────────────────────────── */

const fold = (value: unknown) =>
  String(value ?? "")
    .trim()
    .toLocaleLowerCase("tr");

function isValidFilter(value: unknown): value is MatchFilter {
  if (!value || typeof value !== "object") return false;
  const cities = (value as MatchFilter).cities;
  return (
    Array.isArray(cities) &&
    cities.every(
      (city) =>
        Number.isInteger(city?.id) &&
        Array.isArray(city.leagues) &&
        city.leagues.every(
          (league) =>
            Number.isInteger(league?.id) &&
            Array.isArray(league.seasons) &&
            league.seasons.every((season) => Number.isInteger(season?.id) && Array.isArray(season.groups)),
        ),
    )
  );
}

/** Seçili il / lig / sezon / grup sayıları. */
export function filterCounts(filter: MatchFilter) {
  let leagues = 0;
  let seasons = 0;
  let groups = 0;
  for (const city of filter.cities) {
    leagues += city.leagues.length;
    for (const league of city.leagues) {
      seasons += league.seasons.length;
      for (const season of league.seasons) groups += season.groups.length;
    }
  }
  return { cities: filter.cities.length, leagues, seasons, groups };
}

/**
 * Hap etiketi: başlık + alt satır.
 *   boş                → "Tüm Türkiye" / "Tüm iller"
 *   1 il               → "Ankara" / "Tüm ligler"
 *   1 il, 1 lig        → "FREELİG" / "Ankara · Tüm sezonlar"
 *   1 lig, 1 sezon     → "FREELİG" / "15. Sezon"  (+ " · A Grubu")
 *   çoklu              → "3 il · 5 lig" / "Ankara, İzmir, …"
 */
export function filterSummary(filter: MatchFilter): { title: string; subtitle: string; wide: boolean } {
  const { cities, leagues, seasons, groups } = filterCounts(filter);
  if (!cities) return { title: "Tüm Türkiye", subtitle: "Tüm iller", wide: true };

  if (cities === 1) {
    const city = filter.cities[0];
    if (!leagues) return { title: city.label, subtitle: "Tüm ligler", wide: true };
    if (leagues === 1) {
      const league = city.leagues[0];
      if (!seasons) return { title: league.label, subtitle: `${city.label} · Tüm sezonlar`, wide: false };
      if (seasons === 1) {
        const season = league.seasons[0];
        const groupPart = season.groups.length
          ? ` · ${season.groups.length === 1 ? season.groups[0].label : `${season.groups.length} grup`}`
          : "";
        return { title: league.label, subtitle: `${season.label}${groupPart}`, wide: false };
      }
      return { title: league.label, subtitle: `${seasons} sezon`, wide: false };
    }
    return {
      title: `${city.label} · ${leagues} lig`,
      subtitle: city.leagues.map((league) => league.label).join(", "),
      wide: false,
    };
  }

  const parts = [`${cities} il`];
  if (leagues) parts.push(`${leagues} lig`);
  if (groups) parts.push(`${groups} grup`);
  return {
    title: parts.join(" · "),
    subtitle: filter.cities.map((city) => city.label).join(", "),
    wide: !leagues,
  };
}

/* ─────────────────────────────── yapraklar ─────────────────────────────── */

/**
 * Veri çekme birimleri — her yaprak tek istek:
 *   city   → ilin gün penceresi (lig seçilmemiş il)
 *   league → ligin gün penceresi (sezon seçilmemiş lig)
 *   season → sezonun tamamı (gün süzmesi istemcide)
 * Boş süzgeç tek "country" yaprağıdır.
 */
export type FilterLeaf =
  | { kind: "country" }
  | { kind: "city"; cityId: number; cityLabel: string }
  | { kind: "league"; cityId: number; leagueId: number }
  | { kind: "season"; cityId: number; leagueId: number; seasonId: number };

export function filterLeaves(filter: MatchFilter): FilterLeaf[] {
  if (!filter.cities.length) return [{ kind: "country" }];
  const leaves: FilterLeaf[] = [];
  for (const city of filter.cities) {
    if (!city.leagues.length) {
      leaves.push({ kind: "city", cityId: city.id, cityLabel: city.label });
      continue;
    }
    for (const league of city.leagues) {
      if (!league.seasons.length) {
        leaves.push({ kind: "league", cityId: city.id, leagueId: league.id });
        continue;
      }
      for (const season of league.seasons) {
        leaves.push({ kind: "season", cityId: city.id, leagueId: league.id, seasonId: season.id });
      }
    }
  }
  return leaves;
}

/**
 * Bir maç süzgece uyuyor mu? Canlı akış (kapsamsız `/maclar/live`) ve takip
 * havuzu bu yüklemle süzülür; liste sorguları zaten yaprak yaprak geldiği için
 * aynı kural onların grup süzmesini de yapar.
 */
export function makeFilterPredicate(filter: MatchFilter): (match: ApiMatch) => boolean {
  if (!filter.cities.length) return () => true;

  const cityById = new Map<number, FilterCity>();
  const cityByName = new Map<string, FilterCity>();
  const leagueById = new Map<number, FilterLeague>();
  for (const city of filter.cities) {
    cityById.set(city.id, city);
    cityByName.set(fold(city.label), city);
    for (const league of city.leagues) leagueById.set(league.id, league);
  }

  return (match: ApiMatch) => {
    const city =
      (match.city_id != null ? cityById.get(Number(match.city_id)) : undefined) ??
      cityByName.get(fold(match.city));
    const leagueId = match.league_id != null ? Number(match.league_id) : null;
    const league = leagueId != null ? leagueById.get(leagueId) : undefined;

    // İl bilinmiyorsa lig kimliği yeterli kanıttır (kompakt yanıtlarda il boş olabilir).
    if (!city && !league) return false;
    const owner = city ?? filter.cities.find((item) => item.leagues.some((l) => l.id === leagueId));
    if (!owner) return false;
    if (!owner.leagues.length) return true;
    if (!league || !owner.leagues.includes(league)) return false;
    if (!league.seasons.length) return true;

    const seasonId = match.season_id != null ? Number(match.season_id) : null;
    const season = league.seasons.find((item) => item.id === seasonId);
    if (!season) return false;
    if (!season.groups.length) return true;

    if (match.group_id != null) return season.groups.some((group) => group.id === Number(match.group_id));
    // Maçta grup yazılı değilse: iki takım da aynı seçili grubun üyesiyse say.
    const home = match.home_team_id != null ? Number(match.home_team_id) : null;
    const away = match.away_team_id != null ? Number(match.away_team_id) : null;
    return season.groups.some(
      (group) =>
        Boolean(group.teamIds?.length) &&
        home != null &&
        away != null &&
        group.teamIds!.includes(home) &&
        group.teamIds!.includes(away),
    );
  };
}

/** Süzgecin kararlı anahtarı — bağımlılık dizilerinde nesne yerine kullanılır. */
export function filterKey(filter: MatchFilter): string {
  return filter.cities
    .map(
      (city) =>
        `${city.id}(${city.leagues
          .map(
            (league) =>
              `${league.id}[${league.seasons
                .map((season) => `${season.id}{${season.groups.map((group) => group.id).join(",")}}`)
                .join(";")}]`,
          )
          .join("|")})`,
    )
    .join("/");
}

/* ──────────────────────────────── kanca ──────────────────────────────── */

/**
 * Süzgeç durumu + kalıcılık. `initial` ilk açılışta (kayıt yoksa) kullanılır:
 * Maçlar, genel kapsamdaki il + lig + sezonla açılır — kullanıcı kendi ligini
 * görür, istediğinde genişletir.
 */
export function useMatchFilter(initial: () => MatchFilter | null) {
  const [filter, setFilterState] = useState<MatchFilter>(EMPTY_FILTER);
  const [restored, setRestored] = useState(false);
  const [hadStored, setHadStored] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (cancelled || !raw) return;
        try {
          const parsed: unknown = JSON.parse(raw);
          if (isValidFilter(parsed)) {
            setFilterState(parsed);
            setHadStored(true);
          }
        } catch {
          // Bozuk kayıt: varsayılana düşülür.
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setRestored(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Kayıt yoksa genel kapsamdan (il · lig · sezon) tohumla — kapsam hazır olunca.
  const seed = restored && !hadStored ? initial() : null;
  const seedKey = seed ? filterKey(seed) : "";
  useEffect(() => {
    if (!seed) return;
    setFilterState(seed);
    setHadStored(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seedKey]);

  const setFilter = useCallback((next: MatchFilter) => {
    setFilterState(next);
    setHadStored(true);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  const key = filterKey(filter);
  // Anahtar değişmedikçe aynı nesne: tüketicilerin useMemo'ları boşa dönmesin.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stable = useMemo(() => filter, [key]);

  return { filter: stable, filterKey: key, setFilter, restored };
}
