import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { getDuel, type Duel } from "@/lib/api/duels";
import { isChatSocketConnected, onChatEvent, onChatStatus, releaseChatSocket, retainChatSocket } from "@/lib/chatSocket";
import { queryKeys } from "@/lib/queryKeys";

/**
 * Tek düellonun canlı durumu.
 *
 * Kaynak: GET /api/duels/:id + sohbet soketinde `duel:update` { duel }.
 * Soketten gelen durum `version` ile sıralanır: geç gelen eski durum yenisinin
 * üstüne yazılmaz. Soket kopuksa kısa aralıklı sorgu yedeği çalışır; bağlıyken
 * de seyrek sorgu kalır (kaçan olay olursa düzelir). Sunucu süre aşımlarını
 * okuma anında işlediği için sorgu aynı zamanda saati ilerletir.
 */

const OPEN: ReadonlySet<Duel["status"]> = new Set(["pending", "accepted", "active"]);

/** Önbellekteki düelloyu daha yeni bir sürümle değiştirir (eskiyse dokunmaz). */
export function putDuel(client: ReturnType<typeof useQueryClient>, duel: Duel): void {
  client.setQueryData<{ duel: Duel }>(queryKeys.duel(duel.id), (prev) =>
    prev && (prev.duel.version ?? 0) > (duel.version ?? 0) ? prev : { duel },
  );
}

export function useDuel(id: number | null) {
  const client = useQueryClient();
  const [live, setLive] = useState(isChatSocketConnected());

  useEffect(() => {
    if (!id) return undefined;
    retainChatSocket();
    setLive(isChatSocketConnected());
    const offStatus = onChatStatus((connected) => {
      setLive(connected);
      // Yeniden bağlanınca kaçan olaylar için tazele.
      if (connected) void client.invalidateQueries({ queryKey: queryKeys.duel(id) });
    });
    const offUpdate = onChatEvent<{ duel?: Duel }>("duel:update", (payload) => {
      const duel = payload?.duel;
      if (!duel) return;
      if (duel.id === id) putDuel(client, duel);
      void client.invalidateQueries({ queryKey: queryKeys.duels() });
    });
    return () => {
      offUpdate();
      offStatus();
      releaseChatSocket();
    };
  }, [id, client]);

  const query = useQuery({
    queryKey: queryKeys.duel(id ?? 0),
    queryFn: async () => {
      const fresh = await getDuel(id as number);
      const prev = client.getQueryData<{ duel: Duel }>(queryKeys.duel(id as number));
      return prev && (prev.duel.version ?? 0) > (fresh.duel.version ?? 0) ? prev : fresh;
    },
    enabled: Boolean(id),
    refetchInterval: (q) => {
      const duel = q.state.data?.duel;
      if (!duel || !OPEN.has(duel.status)) return false;
      return live ? 15_000 : duel.status === "active" ? 2_500 : 5_000;
    },
    refetchIntervalInBackground: false,
    retry: 1,
  });

  return { ...query, duel: query.data?.duel ?? null, live };
}
