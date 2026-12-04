/**
 * Haftalık (tarihe bağlı) takım müsaitliği — saf yardımcılar.
 * Web karşılığı: elitlig-client src/features/teamAvailability/weekGrid.js
 *
 * Sunucu bir günü saat aralıklarıyla tutar: [{ start: "19:00", end: "22:00",
 * status: "yes" | "maybe" }]. Saatler 06:00–30:00 arasıdır; 24:00'ten büyükler
 * o günün gecesidir (25:00 = 01:00). Ekranlar saat başı satırlarla çalışır:
 * maç başlangıcı satırın içindeyse takım o saatte müsait sayılır.
 */

export type Level = "yes" | "maybe";
export type DayStatus = Level | "no";

export interface TimeRange {
  start: string;
  end: string;
  status: Level;
}

export interface HourRow {
  start: string;
  end: string;
  label: string;
  night?: boolean;
}

export const STATUS_LABELS: Record<DayStatus, string> = { yes: "Uygun", maybe: "Zorda kalırsak", no: "Müsait değil" };
export const DAY_START = 6 * 60;
export const DAY_END = 30 * 60;

const pad = (n: number) => String(n).padStart(2, "0");
const rank = (level: string | null | undefined) => (level === "yes" ? 2 : level === "maybe" ? 1 : 0);

export function toMinutes(value: string | null | undefined): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value ?? "").trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export const displayClock = (minutes: number) => `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`;

export function levelAt(ranges: TimeRange[] | null | undefined, minutes: number | null): Level | null {
  if (minutes == null) return null;
  let best: Level | null = null;
  for (const range of ranges ?? []) {
    const start = toMinutes(range.start);
    const end = toMinutes(range.end);
    if (start == null || end == null) continue;
    if (minutes >= start && minutes < end && rank(range.status) > rank(best)) best = range.status;
  }
  return best;
}

/** Aralıklar → { "19:00": "yes", … } */
export function cellsFromRanges(ranges: TimeRange[] | null | undefined, hours: HourRow[]): Record<string, Level> {
  const cells: Record<string, Level> = {};
  hours.forEach((row) => {
    const level = levelAt(ranges, toMinutes(row.start));
    if (level) cells[row.start] = level;
  });
  return cells;
}

/** { "19:00": "yes", … } → birleştirilmiş aralıklar. */
export function rangesFromCells(cells: Record<string, Level>, hours: HourRow[]): TimeRange[] {
  const out: TimeRange[] = [];
  hours.forEach((row) => {
    const status = cells[row.start];
    if (status !== "yes" && status !== "maybe") return;
    const last = out[out.length - 1];
    if (last && last.end === row.start && last.status === status) last.end = row.end;
    else out.push({ start: row.start, end: row.end, status });
  });
  return out;
}

export const statusFromRanges = (ranges: TimeRange[]): Level | null =>
  ranges.length ? (ranges.some((r) => r.status === "yes") ? "yes" : "maybe") : null;

export function rangeLabel(range: TimeRange): string {
  const start = toMinutes(range.start);
  const end = toMinutes(range.end);
  if (start == null || end == null) return "";
  if (start <= DAY_START && end >= DAY_END) return "Tüm gün";
  return `${displayClock(start)}–${displayClock(end)}`;
}

export const rangesText = (ranges: TimeRange[] | null | undefined) =>
  (ranges ?? []).map((r) => `${rangeLabel(r)}${r.status === "maybe" ? " (zorda kalırsak)" : ""}`).join(" · ");

/** Saha tercihine göre: "bize uymaz" → yok, "zorda kalırsak" → en fazla zorda kalırsak. */
export function withPreference(level: Level | null, preference: string | null | undefined): Level | null {
  if (!level || preference === "no") return null;
  return preference === "maybe" ? "maybe" : level;
}

/** İki günün ortak müsait dilimleri (zayıf olan seviye). */
export function commonRanges(a: TimeRange[], b: TimeRange[], hours: HourRow[]): TimeRange[] {
  const cells: Record<string, Level> = {};
  hours.forEach((row) => {
    const minutes = toMinutes(row.start);
    const x = levelAt(a, minutes);
    const y = levelAt(b, minutes);
    if (x && y) cells[row.start] = x === "yes" && y === "yes" ? "yes" : "maybe";
  });
  return rangesFromCells(cells, hours);
}
