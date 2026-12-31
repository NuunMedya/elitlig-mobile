import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";

import { backToApp, beginCall, endCall, leaveApp, openCalls, readCalls, type ActiveCall } from "@/lib/admin/activeCalls";

/**
 * ARAMADAN DÖNÜŞ — `tel:` ile çıkılan aramadan uygulamaya dönülünce `onReturn`
 * bir kez çağrılır (mantık: lib/admin/activeCalls.ts). Telefonun arama kaydı
 * okunmaz (izin istenmez): süre, uygulamadan ayrılma ile ilk dönüş arasından
 * yaklaşık hesaplanır.
 *
 * iOS'un "Ara / Vazgeç" kutusunda vazgeçilirse uygulama arka plana hiç
 * düşmez; sonuç sorulmaz. Uygulama arama sırasında kapanırsa kayıt cihazdan
 * geri gelir. Çıkışta bu kayıt silinir (CallOutboxSync → forgetCalls).
 */

const KEY = (userId: number) => `elitlig.activeCall.v2.${userId}`;
const NONE: ActiveCall[] = [];

export const forgetCalls = (userId: number) => AsyncStorage.removeItem(KEY(userId)).catch(() => undefined);

export function useCallReturn(userId: number | null, onReturn: (call: ActiveCall) => void) {
  const list = useRef<ActiveCall[]>(NONE);
  const [calls, setCalls] = useState<ActiveCall[]>(NONE);
  const handler = useRef(onReturn);
  useEffect(() => {
    handler.current = onReturn;
  });

  const store = useCallback(
    (next: ActiveCall[]) => {
      if (next === list.current) return;
      list.current = next;
      setCalls(next);
      if (userId == null) return;
      void (next.length ? AsyncStorage.setItem(KEY(userId), JSON.stringify(next)) : AsyncStorage.removeItem(KEY(userId))).catch(() => undefined);
    },
    [userId]
  );

  useEffect(() => {
    list.current = NONE;
    setCalls(NONE);
    if (userId == null) return undefined;
    let alive = true;
    void AsyncStorage.getItem(KEY(userId))
      .then((raw) => {
        if (!alive || !raw) return;
        const { list: saved, returned } = readCalls(raw, Date.now());
        const known = new Set(list.current.map((c) => c.id));
        store([...saved.filter((c) => !known.has(c.id)), ...list.current]);
        if (returned) handler.current(returned);
      })
      .catch(() => undefined);
    const sub = AppState.addEventListener("change", (state) => {
      if (!list.current.length) return;
      if (state === "background") return store(leaveApp(list.current, Date.now()));
      if (state !== "active") return;
      const { list: next, returned } = backToApp(list.current, Date.now());
      if (next !== list.current) store(next);
      if (returned) handler.current(returned);
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, [userId, store]);

  return {
    /** Dönülmüş ama sonucu yazılmamış aramalar, yenisi önce. */
    open: useMemo(() => openCalls(calls), [calls]),
    begin: useCallback((call: Pick<ActiveCall, "sales" | "cityId" | "person" | "match">) => store(beginCall(list.current, call, Date.now())), [store]),
    end: useCallback((id: string) => store(endCall(list.current, id)), [store]),
  };
}
