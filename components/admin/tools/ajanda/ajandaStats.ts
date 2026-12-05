/**
 * AJANDA ÖZET HESAPLARI — "Bugün" ekranı için: sıradaki etkinlik, geri sayım
 * metni, bugünün zaman çizelgesi ve önümüzdeki günlerin yoğunluğu.
 * Saf işlevler; hepsi cihazın yerel saatiyle çalışır.
 */

import type { AgendaOccurrence } from "@/lib/api/admin/tools";

import { addDays, formatClock, itemsOnDay, sameDay, startOfDay, WEEKDAYS, weekdayIndex } from "../agendaUtils";

const startOf = (item: AgendaOccurrence) => new Date(item.occurrence_start);
const endOf = (item: AgendaOccurrence) => (item.occurrence_end ? new Date(item.occurrence_end) : null);

/** Saatli bir etkinlik mi (tüm gün, son tarihli iş ve proje öğeleri değil). */
export const isTimed = (item: AgendaOccurrence) => item.source === "event" && !item.all_day;

export interface NextUp {
  item: AgendaOccurrence;
  /** Etkinlik şu an sürüyor mu. */
  live: boolean;
  /** Başlamasına (ya da bitmesine) kalan ms. */
  ms: number;
}

/** Şu an süren ya da sıradaki saatli etkinlik. */
export function nextUp(items: AgendaOccurrence[], now: Date = new Date()): NextUp | null {
  const timed = items.filter(isTimed).sort((a, b) => startOf(a).getTime() - startOf(b).getTime());
  const t = now.getTime();
  const running = timed.find((item) => {
    const end = endOf(item);
    return startOf(item).getTime() <= t && end != null && end.getTime() > t;
  });
  if (running) return { item: running, live: true, ms: endOf(running)!.getTime() - t };
  const upcoming = timed.find((item) => startOf(item).getTime() > t);
  return upcoming ? { item: upcoming, live: false, ms: startOf(upcoming).getTime() - t } : null;
}

/** "2 sa 15 dk", "12 dk", "3 gün 4 sa" biçiminde kalan süre. */
export function countdownText(ms: number): { big: string; unit: string } {
  const minutes = Math.max(0, Math.round(ms / 60000));
  if (minutes < 1) return { big: "Şimdi", unit: "" };
  if (minutes < 60) return { big: String(minutes), unit: "dk" };
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    const rest = minutes % 60;
    return { big: `${hours}${rest ? `:${String(rest).padStart(2, "0")}` : ""}`, unit: rest ? "sa" : "saat" };
  }
  const days = Math.floor(hours / 24);
  return { big: String(days), unit: "gün" };
}

/** Sıradaki etkinliğin gününü anlatan kısa metin ("Bugün 14:30", "Yarın 09:00", "Cum 10:00"). */
export function whenText(item: AgendaOccurrence, now: Date = new Date()): string {
  const start = startOf(item);
  const diff = Math.round((startOfDay(start).getTime() - startOfDay(now).getTime()) / 86_400_000);
  const day = diff === 0 ? "Bugün" : diff === 1 ? "Yarın" : WEEKDAYS[weekdayIndex(start)];
  return `${day} ${formatClock(start)}`;
}

export interface DayLoad {
  day: Date;
  label: string;
  count: number;
  /** Saatli etkinliklerin toplam süresi (saat). */
  hours: number;
  isToday: boolean;
}

/** Bugünden başlayarak `days` günün yoğunluğu (etkinlik sayısı ve süre). */
export function weekLoad(items: AgendaOccurrence[], from: Date, days = 7, now: Date = new Date()): DayLoad[] {
  return Array.from({ length: days }, (_, index) => {
    const day = addDays(startOfDay(from), index);
    const list = itemsOnDay(items, day);
    const hours = list.filter(isTimed).reduce((sum, item) => {
      const end = endOf(item);
      const minutes = end ? Math.max(15, (end.getTime() - startOf(item).getTime()) / 60000) : 45;
      return sum + Math.min(minutes, 12 * 60) / 60;
    }, 0);
    return { day, label: WEEKDAYS[weekdayIndex(day)], count: list.length, hours, isToday: sameDay(day, now) };
  });
}

export interface TimelineRow {
  item: AgendaOccurrence;
  state: "past" | "live" | "next" | "later";
}

/** Bugünün çizelgesi: tüm günlüler önce, sonra saat sırasıyla; her satırın durumu işaretli. */
export function todayTimeline(items: AgendaOccurrence[], now: Date = new Date()): TimelineRow[] {
  const list = itemsOnDay(items, now);
  const t = now.getTime();
  let nextFound = false;
  return list.map((item) => {
    if (!isTimed(item)) return { item, state: "later" as const };
    const start = startOf(item).getTime();
    const end = endOf(item)?.getTime() ?? start;
    if (end <= t && start <= t) return { item, state: "past" as const };
    if (start <= t) return { item, state: "live" as const };
    if (!nextFound) {
      nextFound = true;
      return { item, state: "next" as const };
    }
    return { item, state: "later" as const };
  });
}
