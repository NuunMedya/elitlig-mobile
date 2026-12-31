/**
 * İÇERİK HAVUZU · MAÇ TASARIMLARI (mobil üretim).
 *
 *   · usePoolMatches    seçili lig / sezonun maçları (lig paylaşımıyla aynı
 *                       sorgu anahtarı; önbellek ortak). Sıra: bugüne en
 *                       yakın maç en üstte — önce bugün ve yaklaşanlar, sonra
 *                       yeni bitenler.
 *   · PoolMatchShare    seçilen maçın verisini (maç + olaylar + kadro) yükler,
 *                       maç sayfasının türettiği değerlerin AYNISINI türetir ve
 *                       uygulamanın paylaşım stüdyosunu açar: oynanmamış maçta
 *                       Maç Günü tasarımları, bitmiş maçta Maç Sonucu (skor,
 *                       golcüler, istatistik, maçın yıldızı). Yazı ekleme açık.
 *
 * Neden ayrı yükleyici: maç sayfası (`app/mac/[id].tsx`) veriyi ekranın
 * kendisi için zaten türetiyor; burada aynı türetme kancaları
 * (`buildStatRows`, `buildTopPlayers`, `useGoalScorers`) maç sayfası açılmadan
 * kullanılır. Canlı soket açılmaz; görsel kayıttaki son skorla çizilir.
 */

import { useQuery } from "@tanstack/react-query";
import React, { useMemo, useRef } from "react";

import { usePlayerNames, useGoalScorers } from "@/components/matchpage/shared";
import { MatchShare, type MatchShareSource } from "@/components/share/MatchShare";
import { ShareStudio, type StudioExtras } from "@/components/share/ShareStudio";
import { useTeamLogos } from "@/hooks/useTeamLogos";
import { matchPost, postMatch } from "@/lib/admin/contentPool/posts";
import { getMatch, getMatches, getMatchKadro } from "@/lib/api/matches";
import { stripTeamSuffix } from "@/lib/format";
import { matchState } from "@/lib/match";
import { buildStatRows, buildTopPlayers } from "@/lib/matchStats";
import { queryKeys } from "@/lib/queryKeys";
import type { ApiMatch, KadroPlayer } from "@/lib/types";
import { useScope } from "@/providers/ScopeProvider";

const DAY = 24 * 60 * 60 * 1000;

const timeOf = (match: ApiMatch) => {
  const value = Date.parse(`${String(match.date ?? "").slice(0, 10)}T${String(match.time ?? "00:00").slice(0, 5) || "00:00"}`);
  return Number.isFinite(value) ? value : 0;
};

/** Seçili lig ve sezonun maçları; bugüne yakın olan önce. */
export function usePoolMatches(enabled: boolean) {
  const scope = useScope();
  const scopeKey = useMemo(
    () => ({ cityId: scope.cityId ?? undefined, leagueId: scope.leagueId ?? undefined, seasonId: scope.seasonId ?? undefined }),
    [scope.cityId, scope.leagueId, scope.seasonId],
  );
  const query = useQuery({
    queryKey: queryKeys.matches(scopeKey),
    queryFn: () => getMatches({ leagueId: scope.leagueId ?? undefined, seasonId: scope.seasonId ?? undefined, limit: 1000 }),
    enabled: enabled && scope.ready,
    staleTime: 60_000,
  });
  const matches = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = today.getTime();
    const list = (query.data ?? []).slice();
    /* Bugün ve sonrası (yakın olan önce), ardından geçmiş (yeni olan önce). */
    const upcoming = list.filter((m) => timeOf(m) >= start).sort((a, b) => timeOf(a) - timeOf(b));
    const past = list.filter((m) => timeOf(m) < start).sort((a, b) => timeOf(b) - timeOf(a));
    // Yaklaşanlardan yalnız önümüzdeki iki hafta öne alınır; uzak fikstür listenin sonuna.
    const soon = upcoming.filter((m) => timeOf(m) < start + 14 * DAY);
    const later = upcoming.filter((m) => timeOf(m) >= start + 14 * DAY);
    return [...soon, ...past, ...later];
  }, [query.data]);
  return { ...query, matches, scope };
}

/**
 * Maçın verisi (maç + olaylar + kadro) ve paylaşım tasarımlarının girdisi.
 * Toplu üretim (contentPool/BatchTab) de aynı türetmeyi kullanır.
 *
 * TAZE SKOR: önbellekteki kayıt paylaşılmaz. Açılışta maç yeniden alınır;
 * alınamazsa eski skorla çizmek yerine hata verilir (`error`). `settled`:
 * maç, kadro ve logo istekleri bitti, veri artık değişmeyecek.
 */
export function usePoolMatchSource(matchId: number | null): { source: MatchShareSource | null; settled: boolean; error: boolean; retry: () => void } {
  const id = matchId ?? 0;
  const open = matchId != null;
  const teams = useTeamLogos();
  const openedAt = useRef(Date.now()).current;

  const matchQuery = useQuery({
    queryKey: queryKeys.match(id),
    queryFn: () => getMatch(id, ["timeline"]),
    enabled: open,
    staleTime: 0,
    refetchOnMount: "always",
  });
  const kadroQuery = useQuery({
    queryKey: [...queryKeys.match(id), "kadro"],
    queryFn: () => getMatchKadro(id),
    enabled: open,
    staleTime: 5 * 60_000,
  });

  const match = matchQuery.dataUpdatedAt >= openedAt ? matchQuery.data : undefined;

  /* Kadro adlarındaki takım eki temizlenir (maç sayfasıyla aynı kural). */
  const kadro = useMemo(() => {
    const raw = kadroQuery.data;
    if (!raw) return raw;
    const home = match?.first_team_name;
    const away = match?.second_team_name;
    const clean = (rows: KadroPlayer[] | undefined) =>
      (rows ?? []).map((row) => {
        const source = row.playerName ?? row.guestName ?? null;
        const tidy = stripTeamSuffix(source, home, away);
        if (!tidy || tidy === source) return row;
        return { ...row, playerName: row.playerName ? tidy : row.playerName, guestName: row.guestName ? tidy : row.guestName };
      });
    return { ...raw, home: clean(raw.home), away: clean(raw.away) };
  }, [kadroQuery.data, match?.first_team_name, match?.second_team_name]);

  const homeTeamId = useMemo(() => {
    if (!match) return null;
    return Number(match.home_team_id ?? kadro?.meta?.home_team_id ?? teams.idFor(null, match.first_team_name)) || null;
  }, [match, kadro, teams]);
  const awayTeamId = useMemo(() => {
    if (!match) return null;
    return Number(match.away_team_id ?? kadro?.meta?.away_team_id ?? teams.idFor(null, match.second_team_name)) || null;
  }, [match, kadro, teams]);

  const events = useMemo(() => match?.timeline ?? [], [match?.timeline]);
  const stats = useMemo(() => buildStatRows(events, homeTeamId, awayTeamId), [events, homeTeamId, awayTeamId]);
  const bestPlayers = useMemo(() => buildTopPlayers(events, kadro), [events, kadro]);
  const nameOf = usePlayerNames(kadro);
  const scorers = useGoalScorers(events, homeTeamId, awayTeamId, nameOf);

  const source = useMemo<MatchShareSource | null>(
    () =>
      match
        ? {
            match,
            finished: matchState(match) === "finished",
            homeScore: match.first_team_score ?? null,
            awayScore: match.second_team_score ?? null,
            homeLogo: teams.logoFor(match.home_team_id, match.first_team_name),
            awayLogo: teams.logoFor(match.away_team_id, match.second_team_name),
            homeTeamId,
            awayTeamId,
            scorers,
            bestPlayers,
            stats,
          }
        : null,
    [match, teams, homeTeamId, awayTeamId, scorers, bestPlayers, stats],
  );
  // Kadro beklenir: golcü adları ondan gelir. Kadro alınamazsa görsel yine çizilir.
  return {
    source: kadroQuery.isLoading ? null : source,
    settled: !matchQuery.isFetching && !kadroQuery.isFetching && !teams.loading,
    error: matchQuery.isError && !match && !matchQuery.isFetching,
    retry: () => void matchQuery.refetch(),
  };
}

/** Çoklu gönderi metninin satırı (toplu üretim). */
export const poolMatchRow = ({ match, finished }: MatchShareSource) => ({ ...postMatch(match), finished, league: match.league_name ?? null });

/** Maç kaydından hazır gönderi metni. */
export function poolMatchPost(source: MatchShareSource): string {
  const { match, finished, scorers } = source;
  // Oyuncusu girilmemiş ya da adı bulunamayan gol metne yazılmaz.
  const named = (list: MatchShareSource["scorers"]["home"]) => list.filter((g) => !/^(Gol|Kendi kalesine|Bilinmeyen oyuncu)$/.test(g.name));
  return matchPost({ ...postMatch(match), finished }, { league: match.league_name, season: match.match_season, city: match.city }, finished ? { home: named(scorers.home), away: named(scorers.away) } : undefined);
}

export interface PoolMatchShareProps {
  matchId: number | null;
  onClose: () => void;
  studio?: Omit<StudioExtras, "postText">;
}

/** Maçı yükler ve paylaşım stüdyosunu açar (`matchId` null ise kapalı). */
export function PoolMatchShare({ matchId, onClose, studio }: PoolMatchShareProps) {
  const { source, error, retry } = usePoolMatchSource(matchId);
  if (matchId == null) return null;
  if (!source) {
    return (
      <ShareStudio
        visible
        onClose={onClose}
        title="Maç tasarımı"
        templates={[]}
        fileParts={["mac", matchId]}
        status={error ? { kind: "empty", message: "Güncel skor alınamadı. Bağlantını kontrol edip yeniden dene.", onRetry: retry } : { kind: "loading" }}
      />
    );
  }

  return <MatchShare visible onClose={onClose} {...source} editableText studio={studio ? { ...studio, postText: poolMatchPost(source) } : undefined} />;
}
