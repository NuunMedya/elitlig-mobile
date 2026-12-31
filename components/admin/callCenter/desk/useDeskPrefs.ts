import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useRef, useState } from "react";

export interface DeskPrefs {
  /** Ülke geneli yetkilinin çalıştığı il; null = sunucunun varsayılanı (Ankara). */
  cityId: number | null;
  /** Yalnız bu kampanyayı ara; null = bütün sıra. */
  campaignId: number | null;
}
const EMPTY: DeskPrefs = { cityId: null, campaignId: null };
const KEY = (userId: number) => `elitlig.callDesk.prefs.v1.${userId}`;
const num = (v: unknown) => (Number(v) > 0 ? Number(v) : null);

/** Çağrı masasının telefonda kalan iki seçimi: il ve kampanya. */
export function useDeskPrefs(userId: number | null) {
  const [prefs, setPrefs] = useState<DeskPrefs>(EMPTY);
  const [readyFor, setReadyFor] = useState<number | null>(null);
  const current = useRef(prefs);

  useEffect(() => {
    let alive = true;
    const apply = (next: DeskPrefs) => {
      if (!alive) return;
      current.current = next;
      setPrefs(next);
      setReadyFor(userId);
    };
    if (userId == null) return undefined;
    void AsyncStorage.getItem(KEY(userId))
      .then((raw) => {
        const saved = JSON.parse(raw || "{}") as Partial<DeskPrefs>;
        apply({ cityId: num(saved.cityId), campaignId: num(saved.campaignId) });
      })
      .catch(() => apply(EMPTY));
    return () => {
      alive = false;
    };
  }, [userId]);

  const save = useCallback(
    (changes: Partial<DeskPrefs>) => {
      if (userId == null) return;
      const next = { ...current.current, ...changes };
      current.current = next;
      setPrefs(next);
      void AsyncStorage.setItem(KEY(userId), JSON.stringify(next)).catch(() => undefined);
    },
    [userId]
  );
  return { prefs, ready: userId != null && readyFor === userId, save };
}
