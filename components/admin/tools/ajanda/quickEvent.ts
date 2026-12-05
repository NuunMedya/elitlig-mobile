/**
 * DOĞAL DİLLE ETKİNLİK — "yarın 14:00 takım toplantısı 1 saat @ofis her hafta".
 *
 * Tarih ve saat Yapılacaklar'daki `parseQuickTask` ile çözülür (bugün, yarın,
 * haftaya, pazartesi, 12 kasım, 12.11, 3 gün sonra, saat 9, akşam…). Bunlara
 * etkinliğe özgü kalıplar eklenir:
 *
 *   süre       "1 saat", "90 dk", "1,5 saat"          -> bitiş saati
 *   tüm gün    "tüm gün", "gün boyu"                  -> tüm gün etkinliği
 *   tekrar     her gün / her hafta / her ay / her yıl -> tekrar
 *   yer        @ofis, @kadıköy_sahası                 -> konum ("_" boşluk olur)
 *   hatırlat   "10 dk önce hatırlat", "hatırlat"      -> hatırlatma
 *   tür        #maç #toplantı #antrenman #sonTarih #ödeme #kişisel
 *              (ya da başlıkta toplantı / antrenman / maç / ödeme sözcüğü)
 *
 * Saat yazılmadan yalnız gün yazılırsa etkinlik TÜM GÜN olur; hiçbiri
 * yazılmazsa varsayılan gün ve saat (sayfadaki çipler) kullanılır.
 */

import { parseQuickTask } from "@/lib/admin/quickParse";
import { REMINDER_OPTIONS, type EventCategory, type Recurrence } from "@/lib/api/admin/tools";

import { blankForm, isoDate, localInput, type EventForm } from "../agendaUtils";

export interface QuickEvent {
  title: string;
  /** Yazıdan tarih (gün) anlaşıldı mı. */
  hasDay: boolean;
  /** Yazıdan saat anlaşıldı mı. */
  hasTime: boolean;
  start: Date | null;
  durationMin: number | null;
  allDay: boolean;
  recurrence: Recurrence | null;
  location: string;
  remind: string | null;
  category: EventCategory | null;
}

const lower = (value: string) => value.toLocaleLowerCase("tr-TR");

const TAGS: [RegExp, EventCategory][] = [
  [/^(maç|mac)$/, "match"],
  [/^(toplantı|toplanti)$/, "meeting"],
  [/^(antrenman|idman)$/, "training"],
  [/^(sontarih|son|teslim|deadline)$/, "deadline"],
  [/^(ödeme|odeme)$/, "payment"],
  [/^(kişisel|kisisel)$/, "personal"],
];
const WORDS: [RegExp, EventCategory][] = [
  [/(^|\s)(toplantı|toplantısı|görüşme|randevu)(?=\s|$)/i, "meeting"],
  [/(^|\s)(antrenman|antrenmanı|idman|idmanı)(?=\s|$)/i, "training"],
  [/(^|\s)(maç|maçı|maçta)(?=\s|$)/i, "match"],
  [/(^|\s)(ödeme|ödemesi|fatura|kira)(?=\s|$)/i, "payment"],
];

/** En yakın hazır hatırlatma seçeneği (sunucu yalnız bunları sunar). */
function snapReminder(minutes: number): string {
  const options = REMINDER_OPTIONS.filter((o) => o.key !== "").map((o) => Number(o.key));
  const nearest = options.reduce((best, value) => (Math.abs(value - minutes) < Math.abs(best - minutes) ? value : best), options[0]);
  return String(nearest);
}

export function parseQuickEvent(input: string, now: Date = new Date()): QuickEvent {
  let text = ` ${String(input || "").replace(/\s+/g, " ").trim()} `;
  const take = (pattern: RegExp): RegExpMatchArray | null => {
    const m = text.match(pattern);
    if (m) text = text.replace(m[0], " ");
    return m;
  };

  let recurrence: Recurrence | null = null;
  const weeklyDay = text.match(/\sher\s+(pazartesi|salı|çarşamba|perşembe|cuma|cumartesi|pazar)(?=\s)/i);
  if (weeklyDay) {
    recurrence = "weekly";
    text = text.replace(weeklyDay[0], ` ${weeklyDay[1]} `);
  } else if (take(/\s(her\s*gün|günlük|hafta\s*içi)(?=\s)/i)) recurrence = "daily";
  else if (take(/\s(her\s+hafta|haftalık)(?=\s)/i)) recurrence = "weekly";
  else if (take(/\s(her\s+ay|aylık)(?=\s)/i)) recurrence = "monthly";
  else if (take(/\s(her\s+yıl|yıllık)(?=\s)/i)) recurrence = "yearly";

  let remind: string | null = null;
  const before = take(/\s(\d{1,3})\s*(dk|dakika|saat|sa|gün)\s*önce\s*hatırlat(?:ma)?(?=\s)/i);
  if (before) {
    const unit = lower(before[2]);
    remind = snapReminder(Number(before[1]) * (unit.startsWith("sa") ? 60 : unit === "gün" ? 1440 : 1));
  } else if (take(/\s(?:hatırlat|hatırlatma|hatirlat)(?=\s)/i)) remind = "10";

  let location = "";
  const at = take(/\s@([\p{L}\p{N}._-]{2,40})(?=\s)/u);
  if (at) location = at[1].replace(/_/g, " ");

  let category: EventCategory | null = null;
  let guard = 0;
  while (guard++ < 4) {
    const tag = take(/\s#([\p{L}\p{N}_-]{1,24})(?=\s)/u);
    if (!tag) break;
    const hit = TAGS.find(([re]) => re.test(lower(tag[1])));
    if (hit) category = hit[1];
  }

  let durationMin: number | null = null;
  const dur = take(/\s(\d{1,2}(?:[.,]\d)?)\s*(saat|sa|dk|dakika)\s*(?:boyunca|sürer|süren)?(?=\s)/i);
  if (dur) {
    const n = Number(dur[1].replace(",", "."));
    durationMin = Math.round(lower(dur[2]).startsWith("s") ? n * 60 : n);
    if (durationMin < 5 || durationMin > 24 * 60) durationMin = null;
  }
  let allDay = Boolean(take(/\s(tüm\s*gün|gün\s*boyu|tum\s*gun)(?=\s)/i));

  const parsed = parseQuickTask(text.replace(/\s+/g, " ").trim(), now);
  const start = parsed.dueAt ? new Date(parsed.dueAt) : null;
  const hasDay = Boolean(start) && (parsed.hasTime ? /\S/.test(input) && dayWritten(input) : true);
  if (!category) category = WORDS.find(([re]) => re.test(` ${parsed.title} `))?.[1] ?? null;
  if (start && !parsed.hasTime) allDay = true;
  return { title: parsed.title, hasDay, hasTime: parsed.hasTime, start, durationMin, allDay, recurrence, location, remind, category };
}

/** Yazıda gün sözcüğü/tarihi var mı (yalnız saat yazıldıysa gün varsayılandır). */
function dayWritten(text: string): boolean {
  const t = ` ${lower(text)} `;
  return /\s(bugün|yarın|öbür gün|ertesi gün|haftaya|pazartesi|salı|çarşamba|perşembe|cuma|cumartesi|pazar)\w*\s/.test(t) || /\d+\s*(gün|hafta)\s+sonra/.test(t) || /\s\d{1,2}[./]\d{1,2}/.test(t) || /\s\d{1,2}\s(ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık)/.test(t);
}

export type TimeChoice = "" | "allday" | "09:00" | "12:00" | "14:00" | "19:00";

export interface QuickDefaults {
  day: Date;
  time: TimeChoice;
  category: EventCategory;
  recurrence: Recurrence;
  remind: string;
}

/** Yazı + çipler → tam etkinlik formu (kaydetmeden önce ayrıntılı forma da açılabilir). */
export function quickToForm(text: string, defaults: QuickDefaults, now: Date = new Date()): EventForm {
  const q = parseQuickEvent(text, now);
  const base = blankForm(defaults.day, null);
  let start: Date;
  let allDay = q.allDay;

  if (q.start && q.hasDay) {
    // Saat yazılmadıysa gün sonu (23:59) yerine sabah 09:00 tutulur; tüm gün ise zaten saatsizdir.
    start = q.hasTime ? q.start : new Date(q.start.getFullYear(), q.start.getMonth(), q.start.getDate(), 9, 0);
  } else if (q.start && q.hasTime) {
    // Yalnız saat yazıldı: seçili gün, yazılan saat.
    start = new Date(defaults.day.getFullYear(), defaults.day.getMonth(), defaults.day.getDate(), q.start.getHours(), q.start.getMinutes());
  } else {
    start = new Date(defaults.day.getFullYear(), defaults.day.getMonth(), defaults.day.getDate(), 0, 0);
    if (defaults.time === "allday") allDay = true;
    else if (defaults.time) {
      const [h, m] = defaults.time.split(":").map(Number);
      start.setHours(h, m);
    } else {
      const hour = Math.min(22, now.getHours() + 1);
      start.setHours(hour, 0);
    }
  }
  if (q.start && q.hasDay && !q.hasTime && defaults.time && defaults.time !== "allday") {
    // "yarın toplantı" + saat çipi: saat çipi uygulanır, tüm gün değil.
    const [h, m] = defaults.time.split(":").map(Number);
    start.setHours(h, m);
    allDay = false;
  }
  const end = new Date(start.getTime() + (q.durationMin ?? 60) * 60_000);
  return {
    ...base,
    title: q.title.slice(0, 200),
    location: q.location,
    category: q.category ?? defaults.category,
    all_day: allDay,
    start_at: localInput(start),
    end_at: localInput(end),
    start_date: isoDate(start),
    end_date: isoDate(start),
    recurrence: q.recurrence ?? defaults.recurrence,
    remind_minutes: q.remind ?? defaults.remind,
  };
}
