import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { AppState } from "react-native";

import { callOutbox, openCallOutbox, useCallOutbox } from "@/lib/admin/callOutbox";
import { deskKeys } from "@/lib/api/admin/callDesk";
import { salesKeys } from "@/lib/api/admin/sales";
import { isOfflineNow, subscribeOffline } from "@/lib/offline/net";
import { useAuth } from "@/providers/AuthProvider";

import { forgetCalls } from "./useCallReturn";

const MIN_GAP = 5_000;

/**
 * Bekleyen görüşme sonuçlarını gönderir (kökte bir kez durur): açılışta,
 * uygulama öne gelince, bağlantı dönünce ve bekleyen varken 30 saniyede bir.
 * Kutu boşsa hiç istek atılmaz.
 */
export function CallOutboxSync() {
  const { user, isManagement } = useAuth();
  const queryClient = useQueryClient();
  const userId = user && isManagement ? Number(user.id) : null;
  const waiting = useCallOutbox().some((e) => e.state === "waiting");

  const lastUser = useRef<number | null>(null);
  useEffect(() => {
    void openCallOutbox(userId);
    // Çıkışta yarım kalan arama silinir; gönderilmemiş sonuçlar kutuda kalır.
    if (lastUser.current != null && lastUser.current !== userId) void forgetCalls(lastUser.current);
    lastUser.current = userId;
  }, [userId]);

  useEffect(() => {
    if (userId == null || !waiting) return undefined;
    let last = 0;
    let later: ReturnType<typeof setTimeout> | undefined;
    // Bağlantı gidip gelirken art arda denenmesin: iki deneme arası en az 5 saniye.
    const run = () => {
      if (AppState.currentState === "background") return;
      const wait = last + MIN_GAP - Date.now();
      if (wait > 0) {
        later = later ?? setTimeout(() => {
          later = undefined;
          run();
        }, wait);
        return;
      }
      last = Date.now();
      void callOutbox.flush().then((sent) => {
        if (!sent) return;
        void queryClient.invalidateQueries({ queryKey: deskKeys.all });
        void queryClient.invalidateQueries({ queryKey: salesKeys.all });
      });
    };
    run();
    const timer = setInterval(run, 30_000);
    const app = AppState.addEventListener("change", (state) => state === "active" && run());
    const net = subscribeOffline(() => !isOfflineNow() && run());
    return () => {
      clearInterval(timer);
      clearTimeout(later);
      app.remove();
      net();
    };
  }, [userId, waiting, queryClient]);

  return null;
}
