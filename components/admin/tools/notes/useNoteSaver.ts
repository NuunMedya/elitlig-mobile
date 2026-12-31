/**
 * Not kayıt sırasının uygulamaya bağlanması: istek, cihazda saklama ve hesap.
 * Sıra ekrandan bağımsız yaşar (nottan çıkıp dönmek süren kaydı bölmez) ve hesaba
 * özeldir; başka hesap girince eskisi durdurulur.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState, useSyncExternalStore } from "react";

import { updateNote, type ToolNote } from "@/lib/api/admin/tools";
import { ApiError } from "@/lib/http";

import { createNoteSaver, type NoteSaver, type UnsavedNote } from "./noteSave";

const conflictOf = (error: unknown): ToolNote | null => {
  if (!(error instanceof ApiError) || error.status !== 409) return null;
  const details = (error.detail as { details?: unknown } | null)?.details;
  const item = Array.isArray(details) ? (details[0] as ToolNote | undefined) : undefined;
  return item?.id != null && item.version != null ? item : null;
};

let current: { user: string; saver: NoteSaver; save: () => void; ready: Promise<void> } | null = null;

export function noteSaverFor(userId: number | string | null | undefined): NoteSaver {
  const user = String(userId ?? "");
  if (current?.user === user) return current.saver;
  current?.saver.stop();
  const key = `elitlig:notes-unsaved:${user}`;
  let list: UnsavedNote[] | null = null;
  let stored = false; // depoda kayıt var: boş liste de yazılsın
  let timer: ReturnType<typeof setTimeout> | null = null;
  const save = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (!list || !ready || (!list.length && !stored)) return;
    stored = list.length > 0;
    void (list.length ? AsyncStorage.setItem(key, JSON.stringify(list)) : AsyncStorage.removeItem(key)).catch(() => undefined);
    list = null;
  };
  let ready = false; // önceki açılıştan kalan okunmadan üstüne yazılmaz
  const saver = createNoteSaver({
    send: updateNote,
    conflictOf,
    store: (next) => {
      list = next;
      if (!timer) timer = setTimeout(save, 300);
    },
  });
  const loaded = AsyncStorage.getItem(key)
    .then((raw) => {
      stored = Boolean(raw);
      ready = true;
      const kept = raw ? (JSON.parse(raw) as UnsavedNote[]) : [];
      if (Array.isArray(kept) && kept.length) saver.restore(kept);
      save();
    })
    .catch(() => {
      ready = true;
    });
  current = { user, saver, save, ready: loaded };
  return saver;
}

/** Cihazda kalan metin okunana kadar not açılmaz (birkaç ms); yoksa düzenleyici onsuz başlardı. */
export function useNoteSaverReady(saver: NoteSaver): boolean {
  const [done, setDone] = useState<NoteSaver | null>(null);
  useEffect(() => {
    let alive = true;
    void (current?.saver === saver ? current.ready : Promise.resolve()).then(() => alive && setDone(saver));
    return () => {
      alive = false;
    };
  }, [saver]);
  return done === saver;
}

/** Uygulama arka plana geçiyor: bekleyenler gönderilir, metin cihaza hemen yazılır. */
export function flushNoteSaves(): void {
  current?.saver.flushAll();
  current?.save();
}

export const useNoteSaveStatus = (saver: NoteSaver, id: number | null) =>
  useSyncExternalStore(saver.subscribe, () => saver.status(id ?? -1), () => saver.status(id ?? -1));
