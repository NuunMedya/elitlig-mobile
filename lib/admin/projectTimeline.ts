/**
 * Projeler → Tarihler ve ortak proje takvimi için saf yardımcılar
 * (web projectTimelineUtils ile aynı kurallar; ekrana bağımlılığı yok).
 *
 * Gün hesabı "UTC gün numarası" ile yapılır (saat dilimi ve yaz saati
 * kaymaz): 2026-12-06 → gün sayısı.
 */

import type { Period, PeriodPreset, TimelineProject } from "@/lib/api/admin/projectTimeline";
import { colors } from "@/theme";

/* ------------------------------- hazır dönemler ------------------------------- */

/** Sunucu yanıt vermezse kullanılan liste (sunucu `meta.presets` ile aynı anahtarlar). */
export const FALLBACK_PRESETS: PeriodPreset[] = [
  { key: "fikir", label: "Fikir / ön çalışma", stage: "idea" },
  { key: "planlama", label: "Planlama", stage: "planning" },
  { key: "hazirlik", label: "Hazırlık", stage: "preparation" },
  { key: "tanitim", label: "Tanıtım / Satış", stage: "preparation" },
  { key: "erken_kayit", label: "Erken kayıt", stage: "preparation" },
  { key: "kayit", label: "Kayıt", stage: "preparation" },
  { key: "organizasyon", label: "Organizasyon / Uygulama", stage: "execution" },
  { key: "playoff", label: "Play-Off", stage: "execution" },
  { key: "final", label: "Final", stage: "execution" },
  { key: "kapanis", label: "Kapanış", stage: "closing" },
];
export const FALLBACK_MILESTONES: PeriodPreset[] = [
  { key: "kayit_son", label: "Kayıt son günü" },
  { key: "kura", label: "Kura çekimi" },
  { key: "acilis", label: "Açılış maçı" },
  { key: "final", label: "Final" },
  { key: "toplanti", label: "Toplantı / sunum" },
];

/** Hazır türün kısa adı: "Organizasyon / Uygulama" → "Organizasyon". */
export const shortPresetLabel = (label: string) => label.split(" / ")[0];

/** Sunucu rengi yoksa kullanılan tema renkleri. */
export const PRESET_FALLBACK_COLOR: Record<string, string> = {
  fikir: colors.slate,
  planlama: colors.posMidfield,
  hazirlik: colors.posDefense,
  tanitim: colors.warn,
  erken_kayit: colors.posKeeper,
  kayit: colors.win,
  organizasyon: colors.danger,
  playoff: colors.brand,
  final: colors.posForward,
  kapanis: colors.slate,
  kayit_son: colors.win,
  kura: colors.brand,
  acilis: colors.danger,
  toplanti: colors.posDefense,
};

export const presetColor = (key: string | null | undefined, serverColor?: string | null) =>
  serverColor || (key ? PRESET_FALLBACK_COLOR[key] : undefined) || colors.brand;

/** Sunucu yalnız #rrggbb kabul eder: temadaki uygun renkler seçici olarak sunulur. */
export const COLOR_CHOICES = [colors.posDefense, colors.win, colors.warn, colors.danger, colors.posForward, colors.brand, colors.posMidfield, colors.slate].filter((c) =>
  /^#[0-9a-fA-F]{6}$/.test(c)
);
export const isHex = (c: string | null | undefined): c is string => !!c && /^#[0-9a-fA-F]{6}$/.test(c);

/* ---------------------------------- günler ---------------------------------- */

const DAY_MS = 86400000;
export const dayNum = (iso: string): number => {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return Math.round(Date.UTC(y, (m || 1) - 1, d || 1) / DAY_MS);
};
export const isoOfDay = (n: number): string => new Date(n * DAY_MS).toISOString().slice(0, 10);
export const addIsoDays = (iso: string, days: number) => isoOfDay(dayNum(iso) + days);
export const todayIsoLocal = (): string => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export const todayNum = () => dayNum(todayIsoLocal());

const MONTHS_SHORT = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
const MONTHS_LONG = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
export const dayLabel = (iso: string | null | undefined, withYear = false) => {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d} ${MONTHS_SHORT[(m || 1) - 1]}${withYear ? ` ${y}` : ""}`;
};
export const monthShort = (m: number) => MONTHS_SHORT[m];
export const monthLong = (m: number) => MONTHS_LONG[m];

/** Dönemin gün sayısı (başlangıç ve bitiş dahil). */
export const durationDays = (p: Pick<Period, "start_date" | "end_date">) => dayNum(p.end_date || p.start_date) - dayNum(p.start_date) + 1;

export const rangeText = (p: Pick<Period, "kind" | "start_date" | "end_date">, withYear = true) =>
  p.kind === "milestone" || p.end_date === p.start_date ? dayLabel(p.start_date, withYear) : `${dayLabel(p.start_date)} – ${dayLabel(p.end_date, withYear)}`;

export type PeriodState = "past" | "now" | "future";
export const stateOf = (p: Pick<Period, "start_date" | "end_date">, today = todayNum()): PeriodState => {
  if (dayNum(p.end_date || p.start_date) < today) return "past";
  if (dayNum(p.start_date) > today) return "future";
  return "now";
};
export const STATE_LABEL: Record<PeriodState, string> = { past: "Geçti", now: "Sürüyor", future: "Gelecek" };

/* ------------------------------ proje alt satırı ------------------------------ */

/** "ElitLig · Ankara": hazır metin; yoksa organizatör · şehir; ikisi de yoksa null. */
export const subtitleOf = (p: Pick<TimelineProject, "subtitle" | "organizer" | "city">): string | null => {
  const given = (p.subtitle || "").trim();
  if (given) return given;
  return [p.organizer, p.city].map((x) => (x || "").trim()).filter(Boolean).join(" · ") || null;
};

/* --------------------------------- çakışma --------------------------------- */

export interface Overlap {
  start: number;
  end: number;
  a: Period;
  b: Period;
}

/** Aynı projenin dönemlerinin (kilometre taşı hariç) ikili çakışan aralıkları. */
export const overlapsOf = (periods: Period[]): Overlap[] => {
  const list = periods.filter((p) => p.kind !== "milestone");
  const out: Overlap[] = [];
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) {
      const a = list[i];
      const b = list[j];
      const s = Math.max(dayNum(a.start_date), dayNum(b.start_date));
      const e = Math.min(dayNum(a.end_date), dayNum(b.end_date));
      if (s <= e) out.push({ start: s, end: e, a, b });
    }
  }
  return out;
};

/* ------------------------------- yakınlaştırma ------------------------------- */

export type ZoomKey = "week" | "month" | "quarter" | "year";
export const ZOOMS: { key: ZoomKey; label: string; px: number }[] = [
  { key: "week", label: "Hafta", px: 22 },
  { key: "month", label: "Ay", px: 7 },
  { key: "quarter", label: "Çeyrek", px: 2.6 },
  { key: "year", label: "Yıl", px: 0.9 },
];
export const zoomPx = (z: ZoomKey) => ZOOMS.find((x) => x.key === z)?.px ?? 7;

export interface Tick {
  day: number;
  label: string;
  major: boolean;
}

/** Üst ölçek: ay başları (ocakta yıl), hafta yakınlaştırmada pazartesiler. */
export const ticksOf = (from: number, to: number, zoom: ZoomKey): Tick[] => {
  const out: Tick[] = [];
  const first = new Date(from * DAY_MS);
  let y = first.getUTCFullYear();
  let m = first.getUTCMonth();
  for (let guard = 0; guard < 400; guard += 1) {
    const day = Math.round(Date.UTC(y, m, 1) / DAY_MS);
    if (day > to) break;
    if (day >= from - 1) {
      const quarter = zoom === "quarter" || zoom === "year";
      const show = zoom === "year" ? m % 3 === 0 : true;
      if (show) out.push({ day, major: true, label: m === 0 || guard === 0 || zoom === "year" || quarter ? `${monthShort(m)} ${String(y).slice(2)}` : monthShort(m) });
    }
    m += 1;
    if (m > 11) { m = 0; y += 1; }
  }
  if (zoom === "week") {
    for (let d = from; d <= to; d += 1) {
      const wd = new Date(d * DAY_MS).getUTCDay();
      if (wd === 1 && !out.some((t) => t.day === d)) out.push({ day: d, major: false, label: String(new Date(d * DAY_MS).getUTCDate()) });
    }
  }
  return out.sort((a, b) => a.day - b.day);
};

/* ------------------------------ künye beslemesi ------------------------------ */

export interface PeriodKeyDate {
  label: string;
  date: string;
  end_date?: string | null;
  kind?: string;
  period_id?: number | null;
  color?: string | null;
  preset?: string | null;
}
export interface PeriodDates {
  start_date: string | null;
  end_date: string | null;
  event_date: string | null;
  event_date_source?: string | null;
  key_dates: PeriodKeyDate[];
}

/** Sunucu `period_dates` göndermediğinde dönemlerden hesaplanan karşılığı. */
export const periodDatesFrom = (periods: Period[]): PeriodDates | null => {
  if (!periods.length) return null;
  const sorted = [...periods].sort((a, b) => a.start_date.localeCompare(b.start_date) || a.id - b.id);
  const start = sorted[0].start_date;
  const end = sorted.reduce((m, p) => (p.end_date > m ? p.end_date : m), sorted[0].end_date);
  const finalMile = sorted.find((p) => p.kind === "milestone" && (p.preset === "final" || p.preset === "acilis"));
  const org = sorted.find((p) => p.kind === "period" && p.preset === "organizasyon");
  const event = finalMile || org || null;
  return {
    start_date: start,
    end_date: end,
    event_date: event ? event.start_date : null,
    event_date_source: event ? "periods" : null,
    key_dates: sorted.map((p) => ({ label: p.name, date: p.start_date, end_date: p.kind === "milestone" ? null : p.end_date, kind: p.kind, period_id: p.id, color: p.color, preset: p.preset })),
  };
};
