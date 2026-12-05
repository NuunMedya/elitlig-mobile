/**
 * Rehber çekirdeği (web contacts/contactCore.js'in mobil karşılığı): alfabetik
 * bölümler, doğum günleri, yinelenen kişiler. Saf TypeScript; ağ ve arayüz yok.
 */

import { digitsOf, type PersonalContact } from "@/lib/api/admin/contacts";

const LOCALE = "tr-TR";
export const lowerTr = (value: string | null | undefined) => String(value || "").toLocaleLowerCase(LOCALE);
/** Karşılaştırma anahtarı: son 10 hane (0555… ile +90555… aynı). */
export const phoneKey = (phone: string | null | undefined) => digitsOf(phone).slice(-10);
export const compareNames = (a: string, b: string) => String(a || "").localeCompare(String(b || ""), "tr", { sensitivity: "base" });

/* ------------------------------ alfabetik bölümler ------------------------------ */

export const ALPHABET = ["A", "B", "C", "Ç", "D", "E", "F", "G", "Ğ", "H", "I", "İ", "J", "K", "L", "M", "N", "O", "Ö", "P", "R", "S", "Ş", "T", "U", "Ü", "V", "Y", "Z", "#"];

export const letterOf = (name: string | null | undefined) => {
  const first = String(name || "").trim().charAt(0).toLocaleUpperCase(LOCALE);
  if (first === "W") return "V";
  if (first === "Q") return "K";
  if (first === "X") return "Z";
  return ALPHABET.includes(first) && first !== "#" ? first : "#";
};

/* --------------------------------- doğum günleri --------------------------------- */

const NO_YEAR = 1904;
const pad = (n: number) => String(n).padStart(2, "0");
const localIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function birthdayParts(value: string | null | undefined) {
  const m = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const year = Number(m[1]);
  return { year: year === NO_YEAR ? null : year, month: Number(m[2]), day: Number(m[3]) };
}

export function formatBirthday(value: string | null | undefined) {
  const p = birthdayParts(value);
  if (!p) return "";
  const label = new Date(2000, p.month - 1, p.day).toLocaleDateString(LOCALE, { day: "numeric", month: "long" });
  return p.year ? `${label} ${p.year}` : label;
}

/** Sunucudaki "YYYY-MM-DD" (yılsızsa 1904) → forma "GG.AA.YYYY" / "GG.AA". */
export function birthdayToInput(value: string | null | undefined) {
  const p = birthdayParts(value);
  if (!p) return "";
  return p.year ? `${pad(p.day)}.${pad(p.month)}.${p.year}` : `${pad(p.day)}.${pad(p.month)}`;
}

export interface UpcomingBirthday {
  contact: PersonalContact;
  date: string;
  inDays: number;
  age: number | null;
}

/** Bugünden itibaren `days` gün içindeki doğum günleri (yaklaşan önce). */
export function upcomingBirthdays(contacts: PersonalContact[], days = 30, today = new Date()): UpcomingBirthday[] {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const out: UpcomingBirthday[] = [];
  for (const c of contacts) {
    const p = birthdayParts(c.birthday);
    if (!p) continue;
    const at = (year: number) => {
      const d = new Date(year, p.month - 1, p.day);
      // 29 Şubat artık olmayan yılda 28 Şubat'ta kutlanır.
      return p.month === 2 && p.day === 29 && d.getMonth() !== 1 ? new Date(year, 1, 28) : d;
    };
    let next = at(start.getFullYear());
    if (next < start) next = at(start.getFullYear() + 1);
    const inDays = Math.round((next.getTime() - start.getTime()) / 86400000);
    if (inDays > days) continue;
    out.push({ contact: c, date: localIso(next), inDays, age: p.year ? next.getFullYear() - p.year : null });
  }
  return out.sort((a, b) => a.inDays - b.inDays || compareNames(a.contact.name, b.contact.name));
}

/* ------------------------------ yinelenen kişiler ------------------------------ */

export interface DuplicateGroup {
  keep: PersonalContact;
  others: PersonalContact[];
  reasons: string[];
}

const phonesOf = (c: PersonalContact) => (c.phones?.length ? c.phones.map((p) => p.value) : c.phone ? [c.phone] : []);
const emailsOf = (c: PersonalContact) => (c.emails?.length ? c.emails.map((e) => e.value) : c.email ? [c.email] : []);

/** Aynı telefon, e-posta ya da ad: tek grup. Üyeye bağlı farklı kartlar birleşmez (web findDuplicates). */
export function findDuplicates(list: PersonalContact[]): DuplicateGroup[] {
  const parent = list.map((_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  const seen = new Map<string, number>();
  const reasons = new Map<number, Set<string>>();
  list.forEach((c, i) => {
    const keys: [string, string][] = [
      ...phonesOf(c).map((p) => phoneKey(p)).filter((k) => k.length >= 7).map((k): [string, string] => [`p:${k}`, "telefon"]),
      ...emailsOf(c).map((e): [string, string] => [`e:${lowerTr(e)}`, "e-posta"]),
      ...(c.name && !c.member_user_id ? [[`n:${lowerTr(c.name).replace(/\s+/g, " ").trim()}`, "ad"] as [string, string]] : []),
    ];
    for (const [key, reason] of keys) {
      const other = seen.get(key);
      if (other != null) {
        if (c.member_user_id && list[other].member_user_id && c.member_user_id !== list[other].member_user_id) continue;
        parent[root(i)] = root(other);
        reasons.set(root(i), new Set([...(reasons.get(root(i)) ?? []), reason]));
      } else seen.set(key, i);
    }
  });
  const groups = new Map<number, PersonalContact[]>();
  list.forEach((c, i) => {
    const r = root(i);
    groups.set(r, [...(groups.get(r) ?? []), c]);
  });
  const filled = (c: PersonalContact) =>
    [c.company, c.title, c.city, c.address, c.website, c.birthday, c.note].filter(Boolean).length + phonesOf(c).length + emailsOf(c).length + (c.member_user_id ? 5 : 0);
  return [...groups.entries()]
    .filter(([, g]) => g.length > 1)
    .map(([r, g]) => {
      const why = new Set<string>();
      reasons.forEach((v, k) => {
        if (root(k) === r) v.forEach((x) => why.add(x));
      });
      const sorted = [...g].sort((a, b) => filled(b) - filled(a));
      return { keep: sorted[0], others: sorted.slice(1), reasons: [...why] };
    });
}

/* ------------------------------ etiketli girişler ------------------------------ */

export const PHONE_LABELS: Record<string, string> = { cep: "Cep", iş: "İş", ev: "Ev", whatsapp: "WhatsApp", faks: "Faks", diğer: "Diğer" };
export const EMAIL_LABELS: Record<string, string> = { kişisel: "Kişisel", iş: "İş", diğer: "Diğer" };

export const SOCIAL_NETWORKS: { key: string; label: string; base: string }[] = [
  { key: "instagram", label: "Instagram", base: "https://instagram.com/" },
  { key: "x", label: "X", base: "https://x.com/" },
  { key: "facebook", label: "Facebook", base: "https://facebook.com/" },
  { key: "linkedin", label: "LinkedIn", base: "https://linkedin.com/in/" },
  { key: "tiktok", label: "TikTok", base: "https://tiktok.com/@" },
  { key: "youtube", label: "YouTube", base: "https://youtube.com/@" },
  { key: "telegram", label: "Telegram", base: "https://t.me/" },
  { key: "diğer", label: "Diğer", base: "" },
];

export function socialUrl(network: string, value: string) {
  const v = String(value || "").trim();
  if (!v) return "";
  if (/^https?:\/\//i.test(v)) return v;
  const net = SOCIAL_NETWORKS.find((n) => n.key === network);
  return net?.base ? `${net.base}${v.replace(/^@/, "")}` : `https://${v}`;
}

export const contactPhones = phonesOf;
export const contactEmails = emailsOf;
