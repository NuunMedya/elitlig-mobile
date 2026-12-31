/**
 * Seçilen işi uygulamanın paylaşım stüdyosunda açar: verisi dolu önizleme,
 * hatırlanan boy ve stil, hazır gönderi metni, "Paylaşıldı" işareti.
 */

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React, { useMemo } from "react";

import { PoolMatchShare } from "@/components/admin/broadcast/PoolMatchShare";
import { LeagueShare } from "@/components/share/LeagueShare";
import { WeeklyShare } from "@/components/share/ProfileShare";
import { ShareStudio, type StudioExtras } from "@/components/share/ShareStudio";
import { weeklyPost } from "@/lib/admin/contentPool/posts";
import { markShared, type PoolTheme } from "@/lib/admin/contentPool/poolMemory";
import { getWeeklyAwards, honorItems, itemLabel, itemView, rangeLabel } from "@/lib/api/weeklyAwards";
import { useScope } from "@/providers/ScopeProvider";

import { studioRoute, type PoolJob } from "./poolJobs";
import { updatePoolMemory, usePoolMemory } from "./usePoolMemory";

/** Seçili ligin yayınlanmış haftaları (Haftanın enleri ekranıyla ortak önbellek). */
export function usePoolWeekly(enabled: boolean) {
  const scope = useScope();
  const query = useQuery({
    queryKey: ["weekly-awards", scope.cityId, scope.leagueId, scope.seasonId],
    queryFn: () => getWeeklyAwards({ cityId: scope.cityId, leagueId: scope.leagueId, seasonId: scope.seasonId }),
    enabled: enabled && scope.ready,
    staleTime: 10 * 60_000,
  });
  const sets = query.data ?? [];
  return { ...query, set: sets.find((item) => item.is_current) ?? sets[0] ?? null };
}

/** Tasarım hafızasının anahtarı: aynı türde en son seçilen tasarım. */
const memoryKey = (job: PoolJob) => (job.kind === "match" ? (job.finished ? "result" : "match-day") : job.kind === "league" ? job.tab : "weekly");

export function PoolShareHost({ job, onClose }: { job: PoolJob | null; onClose: () => void }) {
  const router = useRouter();
  const { memory } = usePoolMemory();
  if (!job) return null;
  const key = memoryKey(job);
  const studio: StudioExtras = {
    square: true,
    initialFormat: memory.format,
    initialTheme: memory.theme,
    initialTemplate: ("template" in job ? job.template : undefined) ?? memory.templates[key],
    onChoice: ({ format, theme, template }) =>
      updatePoolMemory((m) => ({ ...m, format, theme: theme as PoolTheme, templates: template ? { ...m.templates, [key]: template } : m.templates })),
    onShared: job.sharedKey ? () => updatePoolMemory((m) => markShared(m, job.sharedKey!)) : undefined,
    onAdvanced: () => {
      onClose();
      router.push(studioRoute({ sablon: job.webTemplate, mac: job.kind === "match" ? job.matchId : undefined, isaret: job.sharedKey }) as never);
    },
  };
  if (job.kind === "match") return <PoolMatchShare matchId={job.matchId} onClose={onClose} studio={studio} />;
  if (job.kind === "league") return <LeagueShare visible tab={job.tab} initialDay={job.day} onClose={onClose} editableText studio={studio} />;
  return <WeeklyHost studio={studio} onClose={onClose} />;
}

function WeeklyHost({ studio, onClose }: { studio: StudioExtras; onClose: () => void }) {
  const scope = useScope();
  const { set, isLoading, isError } = usePoolWeekly(true);
  const week = set ? rangeLabel(set.start_date, set.end_date) || "Hafta" : "";
  const postText = useMemo(
    () =>
      set
        ? weeklyPost(
            week,
            honorItems(set).map((item) => ({ label: itemLabel(item), name: itemView(item).name.replace(/^(—|#\d+)$/, ""), team: item.player_team_name })),
            { league: scope.leagueLabel, season: scope.seasonLabel, city: scope.cityLabel },
          )
        : null,
    [set, week, scope.leagueLabel, scope.seasonLabel, scope.cityLabel],
  );
  if (!set) {
    return (
      <ShareStudio
        visible
        onClose={onClose}
        title="Haftanın enleri"
        templates={[]}
        fileParts={["haftanin-enleri"]}
        status={isLoading ? { kind: "loading" } : { kind: "empty", message: isError ? "Haftanın enleri yüklenemedi. Bağlantını kontrol edip yeniden dene." : "Bu ligde yayınlanmış hafta yok." }}
      />
    );
  }
  return <WeeklyShare visible onClose={onClose} set={set} weekLabel={week} studio={{ ...studio, postText }} />;
}
