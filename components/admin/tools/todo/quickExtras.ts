/**
 * HIZLI EKLEME EK KISAYOLLARI (web todos/quickParse.js ile aynı kurallar).
 * Tarih/saat/öncelik lib/admin/quickParse.ts'de çözülür; bu dosya onun
 * önünde çalışıp şunları başlıktan ayıklar:
 *
 *   #etiket                                   -> etiket
 *   @ad                                       -> kişiye ata (atama yetkisi gerekir)
 *   her gün · her hafta · her ay · hafta içi  -> tekrar
 *   her pazartesi … her pazar                 -> haftalık tekrar, ilk gün o gün
 *   !düşük                                    -> düşük öncelik
 */

import type { TodoAssignee, TodoRepeatEvery } from "@/lib/api/todos";

export const REPEAT_TEXT: Record<TodoRepeatEvery, string> = { day: "Her gün", weekday: "Hafta içi", week: "Her hafta", month: "Her ay" };

export interface QuickExtras {
  /** Ayıklanmış metin (tarih ayrıştırıcısına gider). */
  rest: string;
  labels: string[];
  assignees: Pick<TodoAssignee, "id" | "name">[];
  repeat: TodoRepeatEvery | null;
  low: boolean;
}

const DAYS = "pazartesi|salı|sali|çarşamba|carsamba|perşembe|persembe|cumartesi|cuma|pazar";
const lower = (value: string) => String(value || "").toLocaleLowerCase("tr-TR");
const bounded = (body: string) => new RegExp(`(^|\\s)(${body})(?=\\s|$|[.,;!?])`, "iu");

export function parseQuickExtras(input: string, people: Pick<TodoAssignee, "id" | "name" | "username">[] = []): QuickExtras {
  let text = ` ${String(input || "")} `;
  const labels: string[] = [];
  const assignees: QuickExtras["assignees"] = [];
  let repeat: TodoRepeatEvery | null = null;
  let low = false;

  const take = (pattern: RegExp, handle: (match: RegExpMatchArray) => boolean | void): boolean => {
    const match = text.match(pattern);
    if (!match) return false;
    if (handle(match) === false) return false;
    text = text.replace(match[0], match[1] ?? " ");
    return true;
  };

  // "her pazartesi": tekrar haftalık; gün adı tarih ayrıştırıcısına kalır.
  const weekly = text.match(bounded(`her\\s+(?:${DAYS})`));
  if (weekly) {
    repeat = "week";
    text = text.replace(weekly[0], `${weekly[1]}${weekly[2].replace(/^her\s+/i, "")}`);
  } else {
    take(bounded("her\\s*gün|hergün|her\\s+gun|günlük"), () => { repeat = "day"; });
    if (!repeat) take(bounded("hafta\\s*içi(?:\\s+her\\s+gün)?|hafta\\s*ici"), () => { repeat = "weekday"; });
    if (!repeat) take(bounded("her\\s+hafta|haftalık"), () => { repeat = "week"; });
    if (!repeat) take(bounded("her\\s+ay|aylık"), () => { repeat = "month"; });
  }

  take(bounded("!(?:düşük|dusuk)"), () => { low = true; });

  let guard = 0;
  while (guard < 6 && take(/(^|\s)#([\p{L}\p{N}_-]{1,24})(?=\s|$)/u, (m) => { if (!labels.includes(m[2])) labels.push(m[2]); })) guard += 1;

  const pool = people.map((person) => ({
    person,
    keys: [lower(person.username), ...lower(person.name).split(/\s+/), lower(person.name).replace(/\s+/g, "")].filter(Boolean),
  }));
  guard = 0;
  while (guard < 10) {
    guard += 1;
    const ok = take(/(^|\s)@([\p{L}\p{N}._-]{1,40})(?=\s|$)/u, (m) => {
      const key = lower(m[2]);
      const hit = pool.find((entry) => entry.keys.includes(key)) || pool.find((entry) => entry.keys.some((k) => k.startsWith(key)));
      if (!hit) return false;
      if (!assignees.some((p) => p.id === hit.person.id)) assignees.push({ id: hit.person.id, name: hit.person.name });
      return true;
    });
    if (!ok) break;
  }

  return { rest: text.replace(/\s+/g, " ").trim(), labels, assignees, repeat, low };
}
