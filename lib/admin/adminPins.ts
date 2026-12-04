/**
 * YÖNETİM SABİTLEMELERİ — kullanıcının "Tüm sayfalar"dan yıldızladığı yönetim
 * sayfaları. Yönetim ana ekranının en üstünde "Sabitlediklerim" olarak durur.
 *
 * NEDEN CİHAZDA: sabitleme kişisel bir kısayoldur; sunucuya gidip gelmesi
 * gerekmez ve çevrimdışıyken de çalışmalıdır. AsyncStorage'da rota listesi
 * tutulur (en çok 12, sıralı). Ekranlar arası anlık eşitleme için küçük bir
 * modül deposu (useSyncExternalStore) kullanılır: Tüm sayfalar'da yıldıza
 * dokunulunca ana ekran yeniden yüklenmeden güncellenir.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useSyncExternalStore } from "react";

const KEY = "admin.pins.v1";
export const MAX_PINS = 12;

let pins: string[] = [];
let loaded = false;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((fn) => fn());

function load(): Promise<void> {
  if (loaded) return Promise.resolve();
  if (!loading) {
    loading = AsyncStorage.getItem(KEY)
      .then((raw) => {
        const parsed = raw ? JSON.parse(raw) : [];
        pins = Array.isArray(parsed) ? parsed.filter((r): r is string => typeof r === "string").slice(0, MAX_PINS) : [];
      })
      .catch(() => {
        pins = [];
      })
      .finally(() => {
        loaded = true;
        emit();
      });
  }
  return loading;
}

function save(next: string[]) {
  pins = next.slice(0, MAX_PINS);
  emit();
  void AsyncStorage.setItem(KEY, JSON.stringify(pins)).catch(() => undefined);
}

/** Rotayı sabitle / kaldır. Dolu listede en eski sabitleme düşer. Döner: yeni durum. */
export function togglePin(route: string): boolean {
  if (pins.includes(route)) {
    save(pins.filter((r) => r !== route));
    return false;
  }
  save([...pins, route].slice(-MAX_PINS));
  return true;
}

/** Sabitlemeyi bir sıra yukarı / aşağı taşı. */
export function movePin(route: string, delta: -1 | 1) {
  const at = pins.indexOf(route);
  const to = at + delta;
  if (at < 0 || to < 0 || to >= pins.length) return;
  const next = [...pins];
  [next[at], next[to]] = [next[to], next[at]];
  save(next);
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const snapshot = () => pins;

export function useAdminPins() {
  const list = useSyncExternalStore(subscribe, snapshot, snapshot);
  useEffect(() => {
    void load();
  }, []);
  const isPinned = useCallback((route: string) => list.includes(route), [list]);
  return { pins: list, isPinned, toggle: togglePin, move: movePin, ready: loaded };
}
