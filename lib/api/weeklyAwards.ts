import type Ionicons from "@expo/vector-icons/Ionicons";

import { get } from "../http";

/**
 * Haftanın Enleri — GET /api/weekly-awards/public (routes/marketValues.js).
 * Yalnız yayınlanmış haftalar; kapsam (il/lig/sezon) ile süzülür.
 *
 * Kategoriler (kulvarlar) yöneticinin tanımladığı listeden gelir: haftanın
 * oyuncusu, kalecisi… gibi eski sabit ödüllerin yanında "Haftanın Teknik
 * Direktörü", "Haftanın Hakemi", "Haftanın Golü" gibi yenileri de olabilir.
 * Her seçimde kategorinin adı, türü (oyuncu / takım / teknik direktör /
 * hakem / serbest), gösterimi (kart / saha dizilişi) ve simgesi yazar;
 * eski kayıtlarda bu alanlar yoksa award_type'tan çıkarılır.
 */

export type WeeklyAwardType =
  | "WEEKLY_PLAYER"
  | "WEEKLY_GOALKEEPER"
  | "WEEKLY_DEFENDER"
  | "WEEKLY_MIDFIELDER"
  | "WEEKLY_FORWARD"
  | "WEEKLY_FAIR_PLAY"
  | "WEEKLY_TEAM"
  | "WEEKLY_SQUAD_PLAYER";

export type CategoryKind = "PLAYER" | "TEAM" | "STAFF" | "REFEREE" | "FREE";
export type CategoryDisplay = "CARDS" | "LINEUP";
export type VisibilityPhase = "DRAFT" | "SCHEDULED" | "LIVE" | "ARCHIVED";

export interface WeeklyAwardItem {
  id: number;
  award_type: WeeklyAwardType | string;
  position_slot: string | null;
  sort_order: number | null;
  player_id: number | null;
  player_name: string | null;
  player_img: string | null;
  player_position: string | null;
  player_team_id: number | null;
  player_team_name: string | null;
  player_team_logo: string | null;
  market_value: number | null;
  stats: { goals?: number; assists?: number; matches?: number; rating?: number | null } | null;
  team_id: number | null;
  team_name: string | null;
  team_logo: string | null;
  /* Kategori bilgisi (sunucu ekler; eski sürümde yok). */
  category_id?: number | null;
  category_name?: string | null;
  category_kind?: CategoryKind | null;
  category_display?: CategoryDisplay | null;
  category_icon?: string | null;
  category_sort?: number | null;
  /* Oyuncu dışı seçimler (teknik direktör, hakem, serbest içerik). */
  person_name?: string | null;
  image_url?: string | null;
  item_title?: string | null;
  text?: string | null;
  link_url?: string | null;
  note?: string | null;
  staff_id?: number | null;
}

export interface SetVisibility {
  phase: VisibilityPhase;
  reason?: string | null;
  from: string | null;
  until: string | null;
  visible_days?: number | null;
  replace_on_next?: boolean;
  label: string;
  short?: string;
}

export interface WeeklyAwardSet {
  id: number;
  title: string | null;
  start_date: string | null;
  end_date: string | null;
  formation: string | null;
  published_at: string | null;
  items: WeeklyAwardItem[];
  /** "2026 · 49. Hafta — 1–7 Aralık" (sunucu tarihten üretir). */
  display_name?: string;
  custom_title?: string | null;
  /** Şu an sitede / uygulamada görünen hafta mı (süresi dolmamış, yerini bırakmamış). */
  is_current?: boolean;
  visibility?: SetVisibility;
}

export const getWeeklyAwards = (scope: { cityId?: number | null; leagueId?: number | null; seasonId?: number | null }) =>
  get<{ items: WeeklyAwardSet[] }>("/api/weekly-awards/public", {
    cityId: scope.cityId ?? undefined,
    leagueId: scope.leagueId ?? undefined,
    seasonId: scope.seasonId ?? undefined,
    limit: 8,
  }).then((data) => data.items ?? []);

/* ─────────────────────────── gösterim yardımcıları ─────────────────────────── */

type IconName = keyof typeof Ionicons.glyphMap;

/** Eski kayıtların (kategori alanı olmayan) adları. */
export const LEGACY_LABELS: Record<string, string> = {
  WEEKLY_PLAYER: "Haftanın Oyuncusu",
  WEEKLY_GOALKEEPER: "Haftanın Kalecisi",
  WEEKLY_DEFENDER: "Haftanın Defansı",
  WEEKLY_MIDFIELDER: "Haftanın Orta Sahası",
  WEEKLY_FORWARD: "Haftanın Forveti",
  WEEKLY_FAIR_PLAY: "Haftanın Centilmeni",
  WEEKLY_TEAM: "Haftanın Takımı",
  WEEKLY_SQUAD_PLAYER: "Haftanın 11'i",
};
const LEGACY_ORDER = Object.keys(LEGACY_LABELS);
const LEGACY_ICON: Record<string, string> = {
  WEEKLY_PLAYER: "star",
  WEEKLY_GOALKEEPER: "glove",
  WEEKLY_DEFENDER: "shield",
  WEEKLY_MIDFIELDER: "network",
  WEEKLY_FORWARD: "bolt",
  WEEKLY_FAIR_PLAY: "handshake",
  WEEKLY_TEAM: "trophy",
  WEEKLY_SQUAD_PLAYER: "pitch",
};

/** Sunucudaki simge anahtarı → Ionicons. */
export const CATEGORY_ICONS: Record<string, IconName> = {
  star: "star",
  glove: "hand-left",
  shield: "shield",
  network: "git-network",
  bolt: "flash",
  handshake: "heart-circle",
  trophy: "trophy",
  pitch: "grid",
  clipboard: "clipboard",
  goal: "football",
  whistle: "megaphone",
  medal: "medal",
  fire: "flame",
  camera: "videocam",
  heart: "heart",
  crown: "ribbon",
};
export const iconOf = (key?: string | null): IconName => CATEGORY_ICONS[key || ""] ?? "ribbon";
export const itemIcon = (it: WeeklyAwardItem): IconName => iconOf(it.category_icon || LEGACY_ICON[it.award_type]);

export const itemKind = (it: Partial<WeeklyAwardItem>): CategoryKind =>
  it.category_kind || (it.team_id && !it.player_id ? "TEAM" : "PLAYER");
export const itemLabel = (it: Partial<WeeklyAwardItem>) => it.category_name || LEGACY_LABELS[String(it.award_type)] || "Haftanın Enleri";

/** Bir seçimin ad / görsel / alt satırı. */
export function itemView(it: WeeklyAwardItem): { kind: CategoryKind; name: string; img: string | null; sub: string } {
  const kind = itemKind(it);
  if (kind === "TEAM") return { kind, name: it.team_name || `Takım #${it.team_id}`, img: it.team_logo, sub: it.note || "" };
  if (kind === "STAFF") return { kind, name: it.person_name || "—", img: it.image_url ?? null, sub: [it.team_name, it.note].filter(Boolean).join(" · ") };
  if (kind === "REFEREE") return { kind, name: it.person_name || "—", img: null, sub: it.note || "Hakem" };
  if (kind === "FREE") {
    return { kind, name: it.item_title || it.player_name || it.text || "—", img: it.image_url || it.player_img || null, sub: it.item_title ? it.text || "" : "" };
  }
  return { kind, name: it.player_name || `#${it.player_id}`, img: it.player_img, sub: [it.player_team_name, it.note].filter(Boolean).join(" · ") };
}

const isLineupItem = (it: WeeklyAwardItem) => it.category_display === "LINEUP" || (!it.category_display && it.award_type === "WEEKLY_SQUAD_PLAYER");
const sortKey = (it: WeeklyAwardItem) => {
  if (it.category_sort != null) return Number(it.category_sort);
  const i = LEGACY_ORDER.indexOf(it.award_type);
  return i < 0 ? 999 : (i + 1) * 10;
};

/** Kart olarak gösterilecek seçimler (saha dizilişi hariç), kategori sırasıyla. */
export function honorItems(set: { items?: WeeklyAwardItem[] } | null | undefined) {
  return (set?.items ?? [])
    .filter((it) => !isLineupItem(it))
    .slice()
    .sort((a, b) => sortKey(a) - sortKey(b) || (a.sort_order ?? 0) - (b.sort_order ?? 0));
}

/** Saha dizilişi kategorisi (ilk) ve oyuncuları. */
export function lineupOf(set: { items?: WeeklyAwardItem[] } | null | undefined): { name: string; players: WeeklyAwardItem[] } | null {
  const items = (set?.items ?? []).filter(isLineupItem);
  if (!items.length) return null;
  const keyOf = (it: WeeklyAwardItem) => it.category_id ?? it.award_type;
  const first = keyOf(items[0]);
  const players = items.filter((it) => keyOf(it) === first).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  return { name: itemLabel(players[0]), players };
}

/* ─────────────────────────── hafta adı ─────────────────────────── */

const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const dayStr = (v?: string | null) => (v ? String(v).slice(0, 10) : "");

/** ISO 8601 hafta numarası (Pazartesi başlangıç). */
export function isoWeek(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const dow = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dow);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return { year: date.getUTCFullYear(), week: Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7) };
}

export function rangeLabel(start?: string | null, end?: string | null) {
  const s = dayStr(start);
  const e = dayStr(end) || s;
  if (!s) return "";
  const [sy, sm, sd] = s.split("-").map(Number);
  const [ey, em, ed] = e.split("-").map(Number);
  if (s === e) return `${sd} ${MONTHS[sm - 1]} ${sy}`;
  if (sy !== ey) return `${sd} ${MONTHS[sm - 1]} ${sy} – ${ed} ${MONTHS[em - 1]} ${ey}`;
  if (sm !== em) return `${sd} ${MONTHS[sm - 1]} – ${ed} ${MONTHS[em - 1]}`;
  return `${sd}–${ed} ${MONTHS[sm - 1]}`;
}

/** "2026 · 49. Hafta — 1–7 Aralık" (sunucudaki kuralın aynısı). */
export function weekName(start?: string | null, end?: string | null) {
  const s = dayStr(start);
  if (!s) return "Tarihsiz hafta";
  const { year, week } = isoWeek(s);
  return `${year} · ${week}. Hafta — ${rangeLabel(s, end)}`;
}

/** Ekranda görünen ad: sunucunun ürettiği ad, yoksa aynı kural. */
export const setName = (set: { display_name?: string; start_date?: string | null; end_date?: string | null } | null | undefined) =>
  set ? set.display_name || weekName(set.start_date, set.end_date) : "";

/** "49. Hafta" kısa etiketi (çipler için). */
export const shortWeek = (set: { start_date?: string | null } | null | undefined) => {
  const s = dayStr(set?.start_date);
  return s ? `${isoWeek(s).week}. Hafta` : "Hafta";
};
