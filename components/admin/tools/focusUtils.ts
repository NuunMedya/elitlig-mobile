/**
 * ODAK SAYACI YARDIMCILARI — saat biçimi ve günlük istatistik anahtarı.
 * Araçlar Merkezi kartı da istatistiği buradan okur.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";

import { isoDate } from "./agendaUtils";

/** Günlük odak istatistiği (cihazda). */
export const FOCUS_STATS_KEY = "tools:focus:stats";

export interface FocusStats {
  /** Yerel gün "YYYY-MM-DD". */
  day: string;
  sessions: number;
  minutes: number;
}

/** "25:00", "1:05:09", onda birli: "00:12.3" */
export function formatClock(ms: number, withTenths = false): string {
  const total = Math.max(0, ms);
  const h = Math.floor(total / 3600000);
  const m = Math.floor((total % 3600000) / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const t = Math.floor((total % 1000) / 100);
  const base = `${h ? `${h}:` : ""}${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return withTenths ? `${base}.${t}` : base;
}

/** Bugünün istatistiği; başka güne aitse null. */
export async function readTodayFocus(): Promise<FocusStats | null> {
  try {
    const raw = await AsyncStorage.getItem(FOCUS_STATS_KEY);
    const stats = raw ? (JSON.parse(raw) as FocusStats) : null;
    return stats?.day === isoDate(new Date()) ? stats : null;
  } catch {
    return null;
  }
}

/* ───────────── Günlük geçmiş ve oturum kaydı (web focusUtils.js ile aynı biçim) ───────────── */

/** Günlük geçmiş: { "YYYY-MM-DD": { sessions, minutes } } — web `tools:focus:history` ile aynı. */
export const FOCUS_HISTORY_KEY = "tools:focus:history";
/** Tamamlanan odak oturumları (en yenisi başta); yalnız mobilde. */
export const FOCUS_SESSIONS_KEY = "tools:focus:sessions";
const KEEP_DAYS = 60;
export const KEEP_SESSIONS = 60;

export type FocusHistory = Record<string, { sessions: number; minutes: number }>;

export interface FocusSession {
  id: string;
  /** Bitiş anı (ms). */
  at: number;
  minutes: number;
  /** "Neye odaklanıyorsunuz?" yazısı; boş olabilir. */
  task: string;
}

/** Güne bir odak turu ekler; 60 günden eskiyi budar. Yeni nesne döner. */
export function addFocusHistory(history: FocusHistory | null | undefined, dayKey: string, minutes: number): FocusHistory {
  const prev = history?.[dayKey] ?? { sessions: 0, minutes: 0 };
  const next: FocusHistory = { ...(history ?? {}), [dayKey]: { sessions: prev.sessions + 1, minutes: prev.minutes + Math.max(0, Math.round(Number(minutes) || 0)) } };
  const keys = Object.keys(next).sort();
  keys.slice(0, Math.max(0, keys.length - KEEP_DAYS)).forEach((k) => {
    delete next[k];
  });
  return next;
}

export interface FocusDay {
  day: string;
  /** Çubuk altı kısa etiket: 14 günde gün numarası, 7 günde gün adı. */
  short: string;
  label: string;
  sessions: number;
  minutes: number;
}

const DAY_SHORT = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];
const pad2 = (n: number) => String(n).padStart(2, "0");

/** Bugünle biten son `count` gün (eskiden yeniye); boş günler sıfırla. */
export function lastFocusDays(history: FocusHistory | null | undefined, count: number, todayKey: string): FocusDay[] {
  const [y, m, d] = todayKey.split("-").map(Number);
  return Array.from({ length: count }, (_, i) => {
    const date = new Date(y, m - 1, d - (count - 1 - i), 12);
    const day = `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
    const entry = history?.[day] ?? { sessions: 0, minutes: 0 };
    return {
      day,
      short: count > 7 ? String(date.getDate()) : DAY_SHORT[date.getDay()],
      label: date.toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long" }),
      sessions: entry.sessions || 0,
      minutes: entry.minutes || 0,
    };
  });
}
