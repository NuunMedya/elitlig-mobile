import { useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "expo-router";
import { useEffect, useRef } from "react";

import { useToast } from "@/components/ui";
import type { Duel } from "@/lib/api/duels";
import { isChatSocketConnected, onChatEvent, onChatStatus } from "@/lib/chatSocket";
import { putDuel } from "@/lib/duel/useDuel";
import { queryKeys } from "@/lib/queryKeys";
import { useAuth } from "@/providers/AuthProvider";

/**
 * Uygulama açıkken gelen düello daveti (sohbet soketi `duel:invite`): hangi
 * ekranda olunursa olunsun "Kabul et" düğmeli kalıcı bir bildirim gösterir.
 * Uygulama kapalıyken aynı davet push bildirimi (DUEL_INVITE) olarak gelir.
 * Ayrıca `duel:update` listedeki düelloları tazeler.
 */
export function DuelInviteListener() {
  const auth = useAuth();
  const userId = auth.user?.id ?? null;
  const router = useRouter();
  const toast = useToast();
  const client = useQueryClient();
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  pathRef.current = pathname;
  const handlers = useRef({ router, toast });
  handlers.current = { router, toast };

  useEffect(() => {
    if (!userId) return undefined;
    let offs: (() => void)[] = [];
    const subscribe = () => {
      if (offs.length) return;
      const onInvite = (payload: { duel?: Duel }) => {
        const duel = payload?.duel;
        if (!duel) return;
        putDuel(client, duel);
        void client.invalidateQueries({ queryKey: queryKeys.duels() });
        if (pathRef.current?.startsWith("/duello")) return; // düello ekranındaysa liste zaten gösterir
        handlers.current.toast.show({
          message: `${duel.host.name} seni penaltı düellosuna çağırıyor!`,
          tone: "live",
          icon: "football",
          duration: "sticky",
          haptic: "impact",
          action: { label: "Gör", onPress: () => handlers.current.router.push(`/duello/${duel.id}`) },
        });
      };
      const onUpdate = (payload: { duel?: Duel }) => {
        if (payload?.duel) putDuel(client, payload.duel);
        void client.invalidateQueries({ queryKey: queryKeys.duels() });
      };
      const a = onChatEvent<{ duel?: Duel }>("duel:invite", onInvite);
      const b = onChatEvent<{ duel?: Duel }>("duel:update", onUpdate);
      offs = [a, b];
    };
    // Soketi CallProvider açar (oturum + ön plan); bu bileşen kendisi soket
    // açmaz. Açıksa hemen, değilse ilk bağlanışta abone olunur; kayıt soket
    // yeniden kurulsa da korunur (lib/chatSocket.ts registry).
    if (isChatSocketConnected()) subscribe();
    const offStatus = onChatStatus((connected) => {
      if (connected) subscribe();
    });
    return () => {
      offStatus();
      offs.forEach((off) => off());
      offs = [];
    };
  }, [userId, client]);

  return null;
}
