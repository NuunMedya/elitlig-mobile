import { del, get, patch, post } from "../../http";
import type { CategoryDisplay, CategoryKind, SetVisibility, WeeklyAwardItem } from "../weeklyAwards";

/**
 * HAFTANIN ENLERİ — YÖNETİM — routes/adminWeeklyAwards.js
 * (/api/admin/weekly-awards)
 *
 * Web: pages/management/weeklyAwards/. İki parça:
 *   • KATEGORİLER (kulvarlar): yönetici hangi ödüllerin verileceğini, kaç
 *     kişi seçileceğini, türünü (oyuncu / takım / teknik direktör / hakem /
 *     serbest içerik), gösterimini (kart / saha dizilişi) ve kapsamını
 *     (her yer / lig / sezon) belirler.
 *   • HAFTALAR: adı tarih aralığından otomatik ("2026 · 49. Hafta — 1–7
 *     Aralık"); sitede ne kadar kalacağı (yeni hafta gelene kadar / N gün /
 *     belirli güne kadar) seçilir. Yayınlamak piyasa değerini günceller;
 *     "Taslağa al" etkiyi geri alır, "Arşive al" siteden kaldırır ama korur.
 * Üye tarafı (yayınlanmış haftalar) lib/api/weeklyAwards.ts'dedir.
 */

const BASE = "/api/admin/weekly-awards";

export type SetStatus = "DRAFT" | "PUBLISHED" | "UNPUBLISHED" | "ARCHIVED";
export type PositionGroup = "GOALKEEPER" | "DEFENDER" | "MIDFIELDER" | "FORWARD";
export type SuggestBy = "RATING" | "GOALS" | "ASSISTS" | "POINTS" | "MVP" | "FAIR_PLAY" | "TEAM_FORM" | "REFEREE_SCORE";

export interface AwardCategory {
  id: number | null;
  code: string;
  name: string;
  description: string | null;
  kind: CategoryKind;
  kind_label?: string;
  pick_count: number;
  display: CategoryDisplay;
  position_group: PositionGroup | null;
  suggest_by: SuggestBy | null;
  icon: string | null;
  city_id: number | null;
  league_id: number | null;
  season_id: number | null;
  sort_order: number;
  is_active: boolean;
  is_required: boolean;
  award_type: string | null;
  market_points: number | null;
  is_legacy?: boolean;
  /** Kaç haftada kullanıldı (yalnız liste ucunda). */
  usage?: number;
}

export type CategoryInput = Partial<Omit<AwardCategory, "id" | "code" | "is_legacy" | "usage" | "kind_label">>;

/** Sunucuya giden seçim. */
export interface AdminAwardItem {
  id?: number;
  category_id?: number | null;
  award_type?: string;
  player_id?: number | null;
  team_id?: number | null;
  staff_id?: number | null;
  person_name?: string;
  image_url?: string;
  title?: string;
  text?: string;
  link_url?: string;
  note?: string;
  position_slot?: string | null;
  sort_order?: number | null;
}

/** Sunucudan gelen hafta kaydı (seçimler zenginleştirilmiş). */
export interface AdminAwardSet {
  id: number;
  title: string | null;
  custom_title?: string | null;
  display_name?: string;
  start_date: string | null;
  end_date: string | null;
  status: SetStatus;
  city_id: number | null;
  league_id: number | null;
  season_id: number | null;
  notes: string | null;
  formation: string | null;
  published_at?: string | null;
  visible_from?: string | null;
  visible_until?: string | null;
  visible_days?: number | null;
  replace_on_next?: boolean | number | null;
  visibility?: SetVisibility;
  item_count?: number;
  categories?: AwardCategory[];
  items: (Partial<WeeklyAwardItem> & { award_type: string })[];
}

export interface AwardPlayer {
  playerId: number;
  playerName: string;
  position?: string | null;
  positionGroup?: PositionGroup;
  positionKnown?: boolean;
  teamId?: number | null;
  teamName?: string | null;
  playerImg?: string | null;
  marketValue?: number | null;
  matchCount?: number;
  goals?: number;
  assists?: number;
}

export interface AwardTeam {
  teamId: number;
  teamName: string;
  teamLogo: string | null;
  cityId?: number | null;
}

export interface SetPayload {
  title: string;
  start_date: string;
  end_date: string;
  league_id: number | null;
  season_id: number | null;
  city_id?: number | null;
  notes: string;
  items: AdminAwardItem[];
  visible_from?: string | null;
  visible_until?: string | null;
  visible_days?: number | null;
  replace_on_next?: boolean;
}

export interface PublishWarning {
  code: string;
  category?: string;
  playerId?: number;
}

export interface Suggestion {
  kind: CategoryKind;
  player_id?: number;
  team_id?: number;
  staff_id?: number;
  name: string;
  img?: string | null;
  logo?: string | null;
  team_name?: string | null;
  position_group?: PositionGroup | null;
  reason: string;
}

export interface SuggestionResult {
  range?: { start: string; end: string };
  match_count: number;
  player_count: number;
  categories: { category_id: number | null; code: string; name: string; kind: CategoryKind; suggestions: Suggestion[] }[];
}

export interface StaffOption {
  staffId: number;
  name: string;
  duties?: string[];
  cityId?: number | null;
}

type VisibilityBody = Pick<SetPayload, "visible_from" | "visible_until" | "visible_days" | "replace_on_next">;

export const listAwardSets = (params?: { status?: string }) =>
  get<{ items: AdminAwardSet[] }>(BASE, { status: params?.status && params.status !== "ALL" ? params.status : undefined }).then((d) => d.items ?? []);
export const getAwardSet = (id: number) => get<AdminAwardSet>(`${BASE}/${id}`);
export const createAwardSet = (body: SetPayload) => post<AdminAwardSet>(BASE, body);
export const updateAwardSet = (id: number, body: SetPayload) => patch<AdminAwardSet>(`${BASE}/${id}`, body);
export const deleteAwardSet = (id: number) => del<{ ok?: boolean }>(`${BASE}/${id}`);
export const publishAwardSet = (id: number, visibility?: VisibilityBody) =>
  post<{ set?: AdminAwardSet; warnings?: PublishWarning[] }>(`${BASE}/${id}/publish`, visibility ?? {});
export const unpublishAwardSet = (id: number) => post<AdminAwardSet>(`${BASE}/${id}/unpublish`);
export const withdrawAwardSet = (id: number) => post<AdminAwardSet>(`${BASE}/${id}/withdraw`);
export const archiveAwardSet = (id: number) => post<AdminAwardSet>(`${BASE}/${id}/archive`);
/** Sonraki haftaya kopyala (aynı lig/sezon/süre; seçimler isteğe bağlı). */
export const duplicateAwardSet = (id: number, withItems = true) => post<AdminAwardSet>(`${BASE}/${id}/duplicate`, { with_items: withItems });

export const getAwardSuggestions = (params: { startDate: string; endDate: string; leagueId: number; seasonId?: number | null; cityId?: number | null; setId?: number | null }) =>
  get<SuggestionResult>(`${BASE}/suggestions`, {
    startDate: params.startDate,
    endDate: params.endDate,
    leagueId: params.leagueId,
    seasonId: params.seasonId ?? undefined,
    cityId: params.cityId ?? undefined,
    setId: params.setId ?? undefined,
  });

export const searchAwardStaff = (params: { duty?: string; search?: string; cityId?: number | null }) =>
  get<{ items: StaffOption[] }>(`${BASE}/staff`, { duty: params.duty || undefined, search: params.search || undefined, cityId: params.cityId ?? undefined }).then((d) => d.items ?? []);

export const listCategories = (params?: { cityId?: number | null; leagueId?: number | null; seasonId?: number | null; active?: boolean }) =>
  get<{ items: AwardCategory[] }>(`${BASE}/categories`, {
    cityId: params?.cityId ?? undefined,
    leagueId: params?.leagueId ?? undefined,
    seasonId: params?.seasonId ?? undefined,
    active: params?.active ? 1 : undefined,
  }).then((d) => d.items ?? []);
export const createCategory = (body: CategoryInput) => post<AwardCategory>(`${BASE}/categories`, body);
export const updateCategory = (id: number, body: CategoryInput) => patch<AwardCategory>(`${BASE}/categories/${id}`, body);
export const reorderCategories = (ids: number[]) => post<{ items: AwardCategory[] }>(`${BASE}/categories/reorder`, { ids });
export const deleteCategory = (id: number) => del<{ ok?: boolean }>(`${BASE}/categories/${id}`);

export const searchAwardPlayers = (params: { search?: string; position?: string; cityId?: number | null; ids?: number[]; limit?: number }) =>
  get<{ items: AwardPlayer[] }>(`${BASE}/players`, {
    search: params.search || undefined,
    position: params.position || undefined,
    cityId: params.cityId ?? undefined,
    ids: params.ids?.length ? params.ids.join(",") : undefined,
    limit: params.limit ?? 60,
  }).then((d) => d.items ?? []);

export const searchAwardTeams = (params: { search?: string; cityId?: number | null; ids?: number[]; limit?: number }) =>
  get<{ items: AwardTeam[] }>(`${BASE}/teams`, {
    search: params.search || undefined,
    cityId: params.cityId ?? undefined,
    ids: params.ids?.length ? params.ids.join(",") : undefined,
    limit: params.limit ?? 60,
  }).then((d) => d.items ?? []);

export const getAwardLeagues = (cityId?: number | null) =>
  get<{ items: { id: number; label: string; cityId?: number | null }[] }>(`${BASE}/leagues`, { cityId: cityId ?? undefined }).then((d) => d.items ?? []);
export const getAwardSeasons = (leagueId: number, cityId?: number | null) =>
  get<{ items: { id: number; label: string; leagueId: number }[] }>(`${BASE}/seasons`, { leagueId, cityId: cityId ?? undefined }).then((d) => d.items ?? []);

/* ─────────────────────────── sözlükler ─────────────────────────── */

export const MAX_PICKS = 20;
export const MAX_LINEUP = 11;

export const KIND_LABELS: Record<CategoryKind, string> = {
  PLAYER: "Oyuncu",
  TEAM: "Takım",
  STAFF: "Teknik direktör / yönetici",
  REFEREE: "Hakem",
  FREE: "Serbest (başlık, metin, görsel)",
};
export const KIND_HINTS: Record<CategoryKind, string> = {
  PLAYER: "Haftanın oyuncusu, kalecisi, golcüleri, 11'i…",
  TEAM: "Haftanın takımı",
  STAFF: "Haftanın teknik direktörü: ad elle yazılır, takım seçilir",
  REFEREE: "Haftanın hakemi: personel listesinden ya da elle",
  FREE: "Haftanın golü, kurtarışı, anı: başlık + metin + bağlantı",
};
export const SUGGEST_LABELS: Record<SuggestBy, string> = {
  RATING: "Maç puanı",
  GOALS: "Gol",
  ASSISTS: "Asist",
  POINTS: "Gol + asist",
  MVP: "Maçın oyuncusu seçimi",
  FAIR_PLAY: "Az kart (centilmenlik)",
  TEAM_FORM: "Takım sonuçları",
  REFEREE_SCORE: "Hakem değerlendirmesi",
};
export const SUGGESTS_BY_KIND: Record<CategoryKind, SuggestBy[]> = {
  PLAYER: ["RATING", "GOALS", "ASSISTS", "POINTS", "MVP", "FAIR_PLAY"],
  TEAM: ["TEAM_FORM"],
  STAFF: ["TEAM_FORM"],
  REFEREE: ["REFEREE_SCORE"],
  FREE: [],
};
export const ICON_KEYS = ["star", "glove", "shield", "network", "bolt", "handshake", "trophy", "pitch", "clipboard", "goal", "whistle", "medal", "fire", "camera", "heart", "crown"] as const;

export const POS_GROUPS: { value: PositionGroup; label: string }[] = [
  { value: "GOALKEEPER", label: "Kaleci" },
  { value: "DEFENDER", label: "Defans" },
  { value: "MIDFIELDER", label: "Orta Saha" },
  { value: "FORWARD", label: "Forvet" },
];
export const GROUP_ORDER: PositionGroup[] = ["GOALKEEPER", "DEFENDER", "MIDFIELDER", "FORWARD"];
const GROUP_PREFIX: Record<PositionGroup, string> = { GOALKEEPER: "GK", DEFENDER: "DEF", MIDFIELDER: "MID", FORWARD: "FWD" };

export const PHASE_LABELS: Record<string, string> = { DRAFT: "Taslak", SCHEDULED: "Planlandı", LIVE: "Sitede", ARCHIVED: "Arşivde" };
export const phaseOf = (set: { visibility?: SetVisibility; status?: string } | null | undefined) => {
  if (set?.visibility?.phase) return set.visibility.phase;
  const st = String(set?.status || "DRAFT").toUpperCase();
  return st === "PUBLISHED" ? "LIVE" : st === "DRAFT" ? "DRAFT" : "ARCHIVED";
};

const WARNING_TEXT: Record<string, string> = {
  MISSING_CATEGORY: "Zorunlu kategori boş",
  MISSING_TEAM: "Haftanın takımı seçilmedi",
  PLAYER_WRONG_CITY: "Oyuncu başka ilde",
  PLAYER_NOT_PLAYED_IN_RANGE: "Oyuncu bu tarihlerde maç oynamamış",
};
export const warningText = (w: PublishWarning, categoryName?: string | null, playerName?: string | null) =>
  [WARNING_TEXT[w.code] ?? w.code, categoryName ?? w.category ?? null, w.playerId ? playerName || `oyuncu #${w.playerId}` : null].filter(Boolean).join(" — ");

/** position_slot ("DEF2") → mevki grubu. */
export function groupFromSlot(slot: string | null | undefined): PositionGroup {
  const s = String(slot || "").toUpperCase();
  if (s.startsWith("GK")) return "GOALKEEPER";
  if (s.startsWith("DEF")) return "DEFENDER";
  if (s.startsWith("FWD")) return "FORWARD";
  return "MIDFIELDER";
}

/* ─────────────────────────── düzenleme modeli ─────────────────────────── */

/** Bir kategorideki tek seçim (oyuncu, takım, kişi, hakem ya da serbest içerik). */
export interface PickEntry {
  key: string;
  player_id?: number | null;
  team_id?: number | null;
  staff_id?: number | null;
  person_name?: string;
  image_url?: string;
  title?: string;
  text?: string;
  link_url?: string;
  note?: string;
  group?: PositionGroup;
  /** Ekranda gösterim (ad, görsel, alt satır). */
  view: { name?: string | null; img?: string | null; sub?: string | null };
}

export type VisMode = "next" | "days" | "until";
export interface VisForm {
  mode: VisMode;
  days: number;
  until: string;
  from: string;
  replace: boolean;
}

export interface AwardForm {
  id?: number;
  status?: SetStatus;
  city_id?: number | null;
  title: string;
  start_date: string;
  end_date: string;
  league_id: number | null;
  season_id: number | null;
  notes: string;
  vis: VisForm;
  /** Kategori anahtarı (catKey) → seçimler. */
  picks: Record<string, PickEntry[]>;
  categories: AwardCategory[];
  visibility?: SetVisibility;
}

let seq = 0;
export const newKey = () => `p${Date.now().toString(36)}${(seq += 1)}`;
export const catKey = (c: { id?: number | null; code: string }) => (c.id != null ? `id:${c.id}` : `code:${c.code}`);

/** Seçim dolu mu (yarım kalan satır kaydı durdurur). */
export function entryFilled(e: PickEntry, kind: CategoryKind) {
  if (kind === "PLAYER") return Boolean(e.player_id);
  if (kind === "TEAM") return Boolean(e.team_id);
  if (kind === "STAFF") return Boolean(String(e.person_name ?? "").trim());
  if (kind === "REFEREE") return Boolean(e.staff_id || String(e.person_name ?? "").trim());
  return Boolean(String(e.title ?? "").trim() || String(e.text ?? "").trim() || String(e.image_url ?? "").trim() || e.player_id);
}

/** Öneriden seçim. */
export function entryFromSuggestion(s: Suggestion, c: AwardCategory): PickEntry {
  if (s.kind === "TEAM" || c.kind === "TEAM") return { key: newKey(), team_id: s.team_id, view: { name: s.name, img: s.logo, sub: s.reason } };
  if (c.kind === "STAFF") return { key: newKey(), team_id: s.team_id, person_name: "", view: { name: "", sub: s.name } };
  if (c.kind === "REFEREE") return { key: newKey(), staff_id: s.staff_id, person_name: s.name, view: { name: s.name, sub: "Hakem" } };
  return {
    key: newKey(),
    player_id: s.player_id,
    group: c.display === "LINEUP" ? s.position_group || "MIDFIELDER" : undefined,
    view: { name: s.name, img: s.img, sub: [s.team_name, s.reason].filter(Boolean).join(" · ") },
  };
}

function entryFromItem(it: AdminAwardSet["items"][number], kind: CategoryKind): PickEntry {
  const base = { key: newKey(), note: it.note || "", link_url: it.link_url || "" };
  if (kind === "TEAM") return { ...base, team_id: it.team_id, view: { name: it.team_name || `Takım #${it.team_id}`, img: it.team_logo } };
  if (kind === "STAFF") return { ...base, person_name: it.person_name || "", team_id: it.team_id ?? null, image_url: it.image_url || "", view: { name: it.person_name, img: it.image_url, sub: it.team_name || "" } };
  if (kind === "REFEREE") return { ...base, staff_id: it.staff_id ?? null, person_name: it.person_name || "", view: { name: it.person_name, sub: "Hakem" } };
  if (kind === "FREE") return { ...base, title: it.item_title || "", text: it.text || "", image_url: it.image_url || "", player_id: it.player_id ?? null, view: {} };
  return { ...base, player_id: it.player_id, group: groupFromSlot(it.position_slot), view: { name: it.player_name || `#${it.player_id}`, img: it.player_img, sub: it.player_team_name || "" } };
}

/** Sunucu zamanını (ISO) yerel güne çevirir ("2026-12-13"). */
const localDay = (v?: string | null) => {
  if (!v) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? String(v).slice(0, 10) : ymd(d);
};

/**
 * Görünürlük formu (kayıttan; web ile aynı kural). Yeni hafta: 14 gün, yeni
 * hafta daha önce yayınlanırsa o zaman kalkar.
 */
export function visibilityForm(set?: Partial<AdminAwardSet> | null): VisForm {
  const from = localDay(set?.visible_from);
  const replace = set?.replace_on_next == null ? true : Boolean(Number(set.replace_on_next));
  if (set?.visible_until) return { mode: "until", days: 14, until: localDay(set.visible_until), from, replace };
  if (set?.visible_days) return { mode: "days", days: Number(set.visible_days), until: "", from, replace };
  if (set?.id) return { mode: "next", days: 14, until: "", from, replace: true };
  return { mode: "days", days: 14, until: "", from: "", replace: true };
}

export function visibilityPayload(v: VisForm): VisibilityBody {
  return {
    visible_from: v.from || null,
    visible_until: v.mode === "until" ? v.until || null : null,
    visible_days: v.mode === "days" ? Number(v.days) || 14 : null,
    replace_on_next: v.mode === "next" ? true : v.replace,
  };
}

const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const longDay = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};

/** Kaydetmeden önce form üstünde gösterilen tahmini görünürlük cümlesi. */
export function visibilityPreview(v: VisForm) {
  const start = v.from ? `${longDay(v.from)} tarihinden itibaren` : "Yayınlayınca hemen";
  if (v.mode === "until") return v.until ? `${start} sitede; ${longDay(v.until)} günü sonunda kalkar${v.replace ? " (yeni hafta daha önce yayınlanırsa o zaman)" : ""}.` : "Kalkacağı günü seçin.";
  if (v.mode === "days") return `${start} sitede; ${v.days} gün kalır${v.replace ? " (yeni hafta daha önce yayınlanırsa o zaman kalkar)" : ""}.`;
  return `${start} sitede; yeni hafta yayınlanınca kalkar (en geç 14 gün sonra).`;
}

/** Kayıttan düzenleme formu. */
export function formFromSet(set: AdminAwardSet): AwardForm {
  const categories = [...(set.categories ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const byId = new Map(categories.filter((c) => c.id != null).map((c) => [Number(c.id), c]));
  const byCode = new Map(categories.map((c) => [c.code, c]));
  const picks: Record<string, PickEntry[]> = {};
  const sorted = [...(set.items ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  for (const it of sorted) {
    const c = (it.category_id != null ? byId.get(Number(it.category_id)) : undefined) ?? byCode.get(it.award_type);
    const key = c ? catKey(c) : `code:${it.award_type}`;
    const kind: CategoryKind = c?.kind ?? it.category_kind ?? (it.team_id && !it.player_id ? "TEAM" : "PLAYER");
    (picks[key] = picks[key] || []).push(entryFromItem(it, kind));
  }
  return {
    id: set.id,
    status: set.status,
    city_id: set.city_id,
    title: set.custom_title ?? set.title ?? "",
    start_date: (set.start_date || "").slice(0, 10),
    end_date: (set.end_date || "").slice(0, 10),
    league_id: set.league_id,
    season_id: set.season_id,
    notes: set.notes || "",
    vis: visibilityForm(set),
    picks,
    categories,
    visibility: set.visibility,
  };
}

/** Seçimlerden sunucuya gidecek liste (kategori kimliğiyle). */
export function buildItems(categories: AwardCategory[], picks: Record<string, PickEntry[]>): AdminAwardItem[] {
  const items: AdminAwardItem[] = [];
  for (const c of categories) {
    const list = (picks[catKey(c)] ?? []).filter((e) => entryFilled(e, c.kind));
    const ref: AdminAwardItem = c.id != null ? { category_id: c.id } : { award_type: c.code };
    const counters: Partial<Record<PositionGroup, number>> = {};
    list.forEach((e, idx) => {
      const it: AdminAwardItem = { ...ref, sort_order: idx };
      if (e.note) it.note = e.note;
      if (e.link_url) it.link_url = e.link_url;
      if (c.kind === "PLAYER") {
        it.player_id = Number(e.player_id);
        if (c.display === "LINEUP") {
          const g = e.group || "MIDFIELDER";
          counters[g] = (counters[g] || 0) + 1;
          it.position_slot = `${GROUP_PREFIX[g]}${counters[g]}`;
        }
      } else if (c.kind === "TEAM") {
        it.team_id = Number(e.team_id);
      } else if (c.kind === "STAFF") {
        it.person_name = String(e.person_name || "").trim();
        if (e.team_id) it.team_id = Number(e.team_id);
        if (e.image_url) it.image_url = e.image_url;
      } else if (c.kind === "REFEREE") {
        if (e.staff_id) it.staff_id = Number(e.staff_id);
        if (e.person_name) it.person_name = String(e.person_name).trim();
      } else {
        if (e.title) it.title = e.title;
        if (e.text) it.text = e.text;
        if (e.image_url) it.image_url = e.image_url;
        if (e.player_id) it.player_id = Number(e.player_id);
      }
      items.push(it);
    });
  }
  return items;
}

export function payloadFromForm(f: AwardForm): SetPayload {
  return {
    title: f.title,
    start_date: f.start_date,
    end_date: f.end_date,
    league_id: f.league_id,
    season_id: f.season_id,
    ...(f.city_id ? { city_id: f.city_id } : {}),
    notes: f.notes,
    items: buildItems(f.categories, f.picks),
    ...visibilityPayload(f.vis),
  };
}

/** Diziliş: "1-2-3-1". */
export const lineupFormation = (entries: PickEntry[]) => GROUP_ORDER.map((g) => entries.filter((e) => (e.group || "MIDFIELDER") === g).length).join("-");

/* ─────────────────────────── tarih yardımcıları ─────────────────────────── */

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayKey = () => ymd(new Date());
export function shiftDay(day: string, n: number) {
  const [y, m, d] = day.split("-").map(Number);
  return ymd(new Date(y, m - 1, d + n, 12));
}
/** Günün içinde bulunduğu Pazartesi–Pazar haftası. */
export function weekBounds(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(y, m - 1, d, 12);
  const dow = date.getDay() || 7;
  const start = shiftDay(day, 1 - dow);
  return { start_date: start, end_date: shiftDay(start, 6) };
}
/** Pazartesi–Çarşamba: geçen hafta; Perşembe–Pazar: bu hafta. */
export function defaultWeek(today = todayKey()) {
  const [y, m, d] = today.split("-").map(Number);
  const dow = new Date(y, m - 1, d, 12).getDay() || 7;
  return weekBounds(dow <= 3 ? shiftDay(today, -7) : today);
}

export const emptyAwardForm = (): AwardForm => ({
  title: "",
  ...defaultWeek(),
  league_id: null,
  season_id: null,
  notes: "",
  vis: visibilityForm(null),
  picks: {},
  categories: [],
});

/** Piyasa değeri TL biçimi (ETL birimi kaldırıldı). */
export const formatEtl = (v: number | null | undefined) => (v == null || Number.isNaN(Number(v)) ? "—" : `${Math.round(Number(v)).toLocaleString("tr-TR")} ₺`);
