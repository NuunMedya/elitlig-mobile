/**
 * Künye, maliyet hesabı ve akış verisi için kancalar (web useLifecycle.js).
 * Proje verisinden (ProjectContext) ayrı okunur; künye kaydedilince proje de
 * sessizce tazelenir (tarihler ve künyeye bağlı sorular proje verisinde de
 * değişir). Akış canlı soketle değil kısa aralıkla yenilenir (ekran açıkken).
 */

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import { useAppActive } from "@/hooks/useLiveFavoriteCount";
import {
  getBrief,
  getCosts,
  getFeed,
  getFeedUnread,
  lifecycleKeys,
  saveBrief,
  type BriefView,
  type CostsView,
} from "@/lib/api/admin/projectLifecycle";

export const FEED_POLL_MS = 20_000;

export function useBrief(id: number, { onSaved }: { onSaved?: () => void } = {}) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: lifecycleKeys.brief(id),
    queryFn: () => getBrief(id),
    enabled: id > 0,
    staleTime: 30_000,
  });
  const save = useCallback(
    async (body: Record<string, unknown>) => {
      const view = await saveBrief(id, body);
      queryClient.setQueryData<BriefView>(lifecycleKeys.brief(id), view);
      void queryClient.invalidateQueries({ queryKey: lifecycleKeys.costs(id) });
      onSaved?.();
      return view;
    },
    [id, onSaved, queryClient]
  );
  return { view: query.data ?? null, loading: query.isLoading, error: query.error, reload: () => query.refetch(), save };
}

export function useCosts(id: number) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: lifecycleKeys.costs(id), queryFn: () => getCosts(id), enabled: id > 0 });
  /** Sunucunun döndürdüğü görünümü yazar. */
  const run = useCallback(
    async <T extends CostsView>(request: () => Promise<T>) => {
      const next = await request();
      if (next?.items && next?.summary) queryClient.setQueryData<CostsView>(lifecycleKeys.costs(id), next);
      void queryClient.invalidateQueries({ queryKey: lifecycleKeys.brief(id) });
      return next;
    },
    [id, queryClient]
  );
  return { data: query.data ?? null, loading: query.isLoading, error: query.error, reload: () => query.refetch(), run, refreshing: query.isRefetching };
}

/** Akış rozeti: sekme açıkken 0; kapalıyken 60 sn'de bir sayılır. */
export function useFeedUnread(id: number, active: boolean) {
  const appActive = useAppActive();
  const query = useQuery({
    queryKey: lifecycleKeys.unread(id),
    queryFn: () => getFeedUnread(id).then((r) => Number(r.unread) || 0),
    enabled: id > 0 && !active && appActive,
    refetchInterval: 60_000,
    staleTime: 20_000,
  });
  return active ? 0 : query.data ?? 0;
}

export { getFeed };
