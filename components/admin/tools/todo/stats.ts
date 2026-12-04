/**
 * YAPILACAKLAR ÖZET SAYILARI — Bugün sahnesi, trend grafiği ve dikkat şeridi.
 *
 * Hepsi mevcut panodan (GET /api/todos?view=board) türetilir; sunucuya yeni uç
 * eklenmez. Pano son 30 günün bitenlerini de taşıdığı için 14 günlük trend ve
 * "önceki 14 güne göre" karşılaştırması buradan okunur (arşivlenen kartlar
 * panodan düştüğü için sayıya girmez).
 */

import type { TodoTask } from "@/lib/api/todos";

import { endOfWeek, inView, isDelegated, isDueToday, isLate, startOfDay } from "./boardUtils";

const DAY = 24 * 60 * 60 * 1000;
const NEW_ASSIGNED_DAYS = 3;

export interface TodayStats {
  /** Bugünün işi: gecikenler + bugün bitmesi gerekenler + bugün tamamlananlar. */
  total: number;
  done: number;
  late: number;
  dueToday: number;
  week: number;
  /** Son 14 günde tamamlanan. */
  doneRecent: number;
  high: number;
}

export function todayStats(items: TodoTask[], now = new Date()): TodayStats {
  let total = 0;
  let done = 0;
  let late = 0;
  let dueToday = 0;
  let week = 0;
  let high = 0;
  const weekEnd = endOfWeek(now).getTime();
  const since = startOfDay(now).getTime() - 13 * DAY;
  let doneRecent = 0;
  for (const task of items) {
    if (isDelegated(task)) continue;
    if (inView(task, "today", now)) {
      total += 1;
      if (task.status === "done") done += 1;
    }
    if (task.status === "done") {
      if (task.completedAt && new Date(task.completedAt).getTime() >= since) doneRecent += 1;
      continue;
    }
    if (isLate(task)) late += 1;
    else if (isDueToday(task, now)) dueToday += 1;
    if (task.priority === "high" && (isLate(task) || isDueToday(task, now))) high += 1;
    const due = task.dueAt ? new Date(task.dueAt).getTime() : NaN;
    if (!Number.isNaN(due) && due <= weekEnd) week += 1;
  }
  return { total, done, late, dueToday, week, doneRecent, high };
}

export interface TrendDay {
  /** "2026-12-04" */
  key: string;
  count: number;
  /** Eksen etiketi: ayın günü. */
  label: string;
  /** Etiket başlığı: "4 Aralık Cuma". */
  title: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Son `days` günün (bugün dahil) gün gün tamamlanan sayısı + bir önceki aynı uzunlukta dönemin toplamı. */
export function completionTrend(items: TodoTask[], days = 14, now = new Date()): { days: TrendDay[]; total: number; previous: number } {
  const counts = new Map<string, number>();
  for (const task of items) {
    if (task.status !== "done" || !task.completedAt || isDelegated(task)) continue;
    const d = new Date(task.completedAt);
    if (Number.isNaN(d.getTime())) continue;
    const key = dayKey(d);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const today = startOfDay(now);
  const out: TrendDay[] = [];
  let total = 0;
  let previous = 0;
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const count = counts.get(dayKey(d)) || 0;
    total += count;
    out.push({ key: dayKey(d), count, label: String(d.getDate()), title: d.toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "long" }) });
  }
  for (let i = days * 2 - 1; i >= days; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    previous += counts.get(dayKey(d)) || 0;
  }
  return { days: out, total, previous };
}

/** Bana atanan, henüz başlanmamış ve yakın zamanda gelen görevler (en yeni önde). */
export function newAssigned(items: TodoTask[], now = new Date()): TodoTask[] {
  const since = now.getTime() - NEW_ASSIGNED_DAYS * DAY;
  return items
    .filter((task) => task.source === "assigned_to_me" && task.status === "open" && task.createdAt && new Date(task.createdAt).getTime() >= since)
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
}
