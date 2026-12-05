/**
 * Rehber → GÖRÜŞME GÜNLÜĞÜ (cihazda)
 *
 * Ara / WhatsApp / SMS / mesaj düğmesine basılınca bir giriş düşer; kullanıcı
 * isterse görüşme notu ve "geri ara" tarihi ekler. Sunucuda görüşme günlüğü
 * ucu olmadığından kayıtlar bu cihazda (AsyncStorage) ve hesap başına tutulur;
 * en çok 400 kayıt, eskiler düşer. Giriş özetindeki "Son aranan" ve "Geri
 * aranacaklar", kişi / takım ayrıntısındaki zaman çizelgesi bu günlükten gelir.
 *
 * Anahtar (`key`): `u12` üye hesabı (üye ya da üyeye bağlı kart), `c7` manuel
 * kişi, `t3` takım. Günlük küçük olduğundan modül belleğinde tutulur ve
 * useSyncExternalStore ile bileşenlere dağıtılır.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useSyncExternalStore } from "react";

import { useAuth } from "@/providers/AuthProvider";

export type LogKind = "call" | "wa" | "sms" | "mail" | "msg" | "note";

export interface LogEntry {
  id: string;
  key: string;
  name: string;
  /** Satır altı (takım, kurum, il). */
  sub?: string | null;
  phone?: string | null;
  /** Kayda dokununca açılacak rota. */
  route?: string | null;
  kind: LogKind;
  at: string;
  text?: string;
  /** Geri arama günü (YYYY-MM-DD). */
  callback?: string | null;
  done?: boolean;
}

export interface LogWho {
  key: string;
  name: string;
  sub?: string | null;
  phone?: string | null;
  route?: string | null;
}

export const KIND_META: Record<LogKind, { label: string; icon: "call" | "logo-whatsapp" | "chatbox-ellipses-outline" | "mail-outline" | "paper-plane-outline" | "create-outline" }> = {
  call: { label: "Arama", icon: "call" },
  wa: { label: "WhatsApp", icon: "logo-whatsapp" },
  sms: { label: "SMS", icon: "chatbox-ellipses-outline" },
  mail: { label: "E-posta", icon: "mail-outline" },
  msg: { label: "Mesaj", icon: "paper-plane-outline" },
  note: { label: "Not", icon: "create-outline" },
};

const LIMIT = 400;
const storageKey = (userId: number | string) => `elitlig:rehber-log:${userId}`;

let owner: string | null = null;
let entries: LogEntry[] = [];
let loaded = false;
const subscribers = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;

const emit = () => subscribers.forEach((fn) => fn());

function persist() {
  if (!owner) return;
  const key = storageKey(owner);
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void AsyncStorage.setItem(key, JSON.stringify(entries)).catch(() => undefined);
  }, 250);
}

async function load(userId: string) {
  if (owner === userId && loaded) return;
  owner = userId;
  loaded = false;
  entries = [];
  emit();
  try {
    const raw = await AsyncStorage.getItem(storageKey(userId));
    const list = raw ? JSON.parse(raw) : [];
    if (owner === userId) entries = Array.isArray(list) ? list : [];
  } catch {
    entries = [];
  }
  loaded = true;
  emit();
}

/** Günlüğü hesap için yükler ve değişince yeniden çizer. */
export function useCallLog(): LogEntry[] {
  const auth = useAuth();
  const userId = auth.user?.id != null ? String(auth.user.id) : null;
  useEffect(() => {
    if (userId) void load(userId);
  }, [userId]);
  return useSyncExternalStore(
    (fn) => {
      subscribers.add(fn);
      return () => {
        subscribers.delete(fn);
      };
    },
    () => entries
  );
}

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function addLog(who: LogWho, kind: LogKind, extra: { text?: string; callback?: string | null; at?: string } = {}): LogEntry {
  const entry: LogEntry = {
    id: newId(),
    key: who.key,
    name: who.name,
    sub: who.sub ?? null,
    phone: who.phone ?? null,
    route: who.route ?? null,
    kind,
    at: extra.at ?? new Date().toISOString(),
    text: extra.text?.trim() || undefined,
    callback: extra.callback || null,
    done: false,
  };
  entries = [entry, ...entries].slice(0, LIMIT);
  persist();
  emit();
  return entry;
}

export function updateLog(id: string, patch: Partial<Pick<LogEntry, "text" | "callback" | "done" | "kind">>) {
  entries = entries.map((e) => (e.id === id ? { ...e, ...patch } : e));
  persist();
  emit();
}

export function removeLog(id: string) {
  entries = entries.filter((e) => e.id !== id);
  persist();
  emit();
}

export function clearLog() {
  entries = [];
  persist();
  emit();
}

/* ------------------------------- türetilmiş görünümler ------------------------------- */

export const todayIso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const addDaysIso = (days: number, from = new Date()) => {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
  return todayIso(d);
};

/** Bekleyen geri aramalar: gecikenler ve en yakın tarihli önce. */
export const pendingCallbacks = (list: LogEntry[]) =>
  list.filter((e) => e.callback && !e.done).sort((a, b) => String(a.callback).localeCompare(String(b.callback)));

/** Kişi başına son kayıt (aynı kişi bir kez), yeniden eskiye. Yalnız arama / WhatsApp / SMS. */
export function recentContacted(list: LogEntry[], limit = 12): LogEntry[] {
  const seen = new Set<string>();
  const out: LogEntry[] = [];
  for (const e of list) {
    if (e.kind === "note" || seen.has(e.key)) continue;
    seen.add(e.key);
    out.push(e);
    if (out.length >= limit) break;
  }
  return out;
}

/** Anahtar → son iletişim zamanı (ms). */
export function lastContactMap(list: LogEntry[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const e of list) {
    if (e.kind === "note") continue;
    const t = Date.parse(e.at);
    if (!map.has(e.key) || (map.get(e.key) ?? 0) < t) map.set(e.key, t);
  }
  return map;
}

export const entriesFor = (list: LogEntry[], key: string) => list.filter((e) => e.key === key);

export function callbackLabel(day: string | null | undefined, today = todayIso()): { text: string; late: boolean; now: boolean } {
  if (!day) return { text: "", late: false, now: false };
  if (day < today) {
    const diff = Math.round((Date.parse(`${today}T12:00:00`) - Date.parse(`${day}T12:00:00`)) / 86400000);
    return { text: `${diff} gün gecikti`, late: true, now: false };
  }
  if (day === today) return { text: "Bugün ara", late: false, now: true };
  const diff = Math.round((Date.parse(`${day}T12:00:00`) - Date.parse(`${today}T12:00:00`)) / 86400000);
  return { text: diff === 1 ? "Yarın ara" : `${diff} gün sonra`, late: false, now: false };
}
