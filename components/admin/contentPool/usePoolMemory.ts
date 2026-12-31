/** Havuz hafızasının depolaması: tek bellek kopyası, bütün ekranlar aynı anda güncellenir. */

import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useSyncExternalStore } from "react";

import { cleanMemory, EMPTY_MEMORY, type PoolMemory } from "@/lib/admin/contentPool/poolMemory";

const KEY = "elitlig.contentPool.v1";
let state: PoolMemory = EMPTY_MEMORY;
let loaded = false;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

function load(): Promise<void> {
  loading ??= AsyncStorage.getItem(KEY)
    .then((text) => {
      state = cleanMemory(text ? JSON.parse(text) : null);
    })
    .catch(() => {
      // Yeni nesne: aynı başvuruda abonelere haber gitmez, ekran beklemede kalırdı.
      state = { ...EMPTY_MEMORY };
    })
    .then(() => {
      loaded = true;
      emit();
    });
  return loading;
}

/** Okuma bitmeden gelen değişiklik kaybolmasın: önce yüklenir, sonra uygulanır. */
export function updatePoolMemory(change: (memory: PoolMemory) => PoolMemory): void {
  void load().then(() => {
    state = change(state);
    emit();
    void AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => undefined);
  });
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

export function usePoolMemory(): { memory: PoolMemory; ready: boolean } {
  const memory = useSyncExternalStore(subscribe, () => state, () => state);
  useEffect(() => {
    void load();
  }, []);
  return { memory, ready: loaded };
}
