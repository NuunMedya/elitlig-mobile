/**
 * ÇAĞRI MERKEZİ → TAKIMLAR — saf yardımcılar.
 * Web karşılığı: editor_pages/venues/TeamLists.js (LISTS, SORTS, sortRows, mostMatchesRows).
 */

import type Ionicons from "@expo/vector-icons/Ionicons";

import type { MatchBrief, TeamListRow } from "@/lib/api/admin/callCenter";

import { fold } from "./ccUtils";

export type TeamListId =
  | "all"
  | "new_teams"
  | "recent_contacts"
  | "last_taken"
  | "most_matches"
  | "declining"
  | "by_day"
  | "flexible"
  | "idle";

export interface TeamListMeta {
  key: TeamListId;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  hint: string;
}

export const TEAM_LISTS: TeamListMeta[] = [
  { key: "all", label: "Tüm takımlar", icon: "people-outline", hint: "Kapsamdaki bütün takımlar; pasif takımlar etiketle gösterilir." },
  { key: "new_teams", label: "Yeni kayıtlar", icon: "leaf-outline", hint: "Son 45 günde kaydolan takımlar ve kayıt oldukları il: ilk maçlarını ayarlamak için arayın." },
  { key: "recent_contacts", label: "Son görüşülenler", icon: "headset-outline", hint: "En son görüşülen takımlar üstte: arama / not kayıtları ve görüşme kartları." },
  { key: "last_taken", label: "Son maç alanlar", icon: "calendar-outline", hint: "Maçı sisteme en son eklenen takımlar üstte; satırda alınan maçın tarihi ve rakibi." },
  { key: "most_matches", label: "Çok maç alanlar", icon: "flame-outline", hint: "Tüm zamanlarda en çok maça çıkan takımlar: düzenli oynayanlar, yeni sezonun ilk adayları." },
  { key: "declining", label: "Azalanlar", icon: "trending-down-outline", hint: "Önceden sık oynayıp son iki ayda seyrekleşen takımlar." },
  { key: "by_day", label: "Güne göre", icon: "today-outline", hint: "Seçilen gün sık oynayan takımlar: o günün boş saatleri için ilk adaylar." },
  { key: "flexible", label: "Esnek", icon: "shuffle-outline", hint: "En çok farklı gün ve saatte oynayan, müsaitliği geniş takımlar." },
  { key: "idle", label: "Uzun süredir yok", icon: "bed-outline", hint: "Düzenli oynayıp 14 günden uzun süredir maç yapmayan takımlar." },
];

export type TeamSort = "default" | "matches" | "last_match" | "recent" | "stale" | "name" | "newest";

export const TEAM_SORTS: { key: TeamSort; label: string }[] = [
  { key: "default", label: "Liste sırası" },
  { key: "matches", label: "En çok maç" },
  { key: "last_match", label: "Son maçı en yeni olan" },
  { key: "recent", label: "Son görüşülenler önce" },
  { key: "stale", label: "En uzun süredir görüşülmeyen" },
  { key: "name", label: "Ada göre (A–Z)" },
  { key: "newest", label: "Yeni kayıtlar önce" },
];

export const DAYS = [
  { value: 1, label: "Pazartesi", short: "Pzt" },
  { value: 2, label: "Salı", short: "Sal" },
  { value: 3, label: "Çarşamba", short: "Çar" },
  { value: 4, label: "Perşembe", short: "Per" },
  { value: 5, label: "Cuma", short: "Cum" },
  { value: 6, label: "Cumartesi", short: "Cmt" },
  { value: 7, label: "Pazar", short: "Paz" },
];

export const todayDayValue = () => {
  const d = new Date().getDay();
  return d === 0 ? 7 : d;
};

/** "Çok maç alanlar": toplam maça göre, en az 1 maç, en çok 100 takım. */
export function mostMatchesRows(all: TeamListRow[] = []): TeamListRow[] {
  const total = (row: TeamListRow) => Number(row.total_matches ?? row.played) || 0;
  return all
    .filter((row) => total(row) > 0)
    .sort((a, b) => total(b) - total(a) || String(a.team_name || "").localeCompare(String(b.team_name || ""), "tr"))
    .slice(0, 100)
    .map((row) => ({ ...row, metric: `${total(row)} maç (tüm zamanlar)` }));
}

const stamp = (value?: string | null) => (value ? new Date(value).getTime() || 0 : 0);

export function sortTeamRows(rows: TeamListRow[], sort: TeamSort): TeamListRow[] {
  const list = [...rows];
  const byName = (a: TeamListRow, b: TeamListRow) => String(a.team_name || "").localeCompare(String(b.team_name || ""), "tr");
  switch (sort) {
    case "recent":
      return list.sort((a, b) => stamp(b.last_contact_at) - stamp(a.last_contact_at) || byName(a, b));
    case "stale":
      return list.sort((a, b) => stamp(a.last_contact_at) - stamp(b.last_contact_at) || byName(a, b));
    case "name":
      return list.sort(byName);
    case "newest":
      return list.sort((a, b) => stamp(b.created_at) - stamp(a.created_at) || byName(a, b));
    case "last_match":
      return list.sort((a, b) => String(b.last_match?.date || "").localeCompare(String(a.last_match?.date || "")) || byName(a, b));
    case "matches":
      return list.sort((a, b) => (Number(b.total_matches) || 0) - (Number(a.total_matches) || 0) || byName(a, b));
    default:
      return list;
  }
}

export function matchesTeamQuery(row: TeamListRow, query: string): boolean {
  const q = fold(query).trim();
  if (!q) return true;
  const hay = fold(
    [row.team_name, row.metric, row.summary, row.city, row.top_season?.name, row.top_season?.league, row.last_match?.opponent_name]
      .filter(Boolean)
      .join(" "),
  );
  return q.split(/\s+/).every((word) => hay.includes(word));
}

const WEEKDAY = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];

/** "23.11.2026 Pzt 21:30" — bu yılsa yıl yazılmaz. */
export function matchDateText(match: MatchBrief | null | undefined, now = new Date()): string {
  if (!match?.date) return "";
  const [year, month, day] = String(match.date).slice(0, 10).split("-").map(Number);
  const when = new Date(year, month - 1, day);
  const date = `${String(day).padStart(2, "0")}.${String(month).padStart(2, "0")}${year !== now.getFullYear() ? `.${year}` : ""}`;
  return [date, WEEKDAY[when.getDay()], match.time].filter(Boolean).join(" ");
}

/** Gün farkı: "bugün", "3 gün önce", "2 gün sonra". */
export function dayDistance(dateISO?: string | null, now = new Date()): string {
  if (!dateISO) return "";
  const [year, month, day] = String(dateISO).slice(0, 10).split("-").map(Number);
  const diff = Math.round((Date.UTC(year, month - 1, day) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
  if (diff === 0) return "bugün";
  if (diff === -1) return "dün";
  if (diff === 1) return "yarın";
  return diff < 0 ? `${-diff} gün önce` : `${diff} gün sonra`;
}

export const topSeasonText = (top: NonNullable<TeamListRow["top_season"]>) =>
  `${top.name}${top.league ? ` · ${top.league}` : ""} · ${top.played} maç`;

export function ageText(created?: string | null): string {
  if (!created) return "";
  const days = Math.max(0, Math.round((Date.now() - new Date(created).getTime()) / 86400000));
  return days === 0 ? "Bugün kaydoldu" : `${days} gün önce kaydoldu`;
}
