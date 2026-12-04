import { del, get, post, put } from "../../http";
import { formatTl, type MarketValueExplanation } from "../marketValue";

export { formatTl, formatTlChange, formatTlCompact, FACTOR_LABELS } from "../marketValue";

/**
 * PİYASA DEĞERİ yönetimi.
 *
 *   routes/adminMarketValue.js → /api/admin/market-value
 *     settings (GET/PUT), overview (GET), recalculate-all (+ /status),
 *     recalculate/:playerId (POST), players/:id/adjust (POST/DELETE),
 *     audit-log, formula-versions (+ /:id/activate)
 *   routes/marketValues.js     → /api/market-values/rankings, /api/players/:id/market-value(/history|/breakdown)
 *
 * Para birimi Türk lirası (₺). Model "tl-v2": tipik oyuncu tabanı × kriter
 * çarpanları; aktif oyuncu ortalaması hedef değere (5 Mn ₺) ayarlanır.
 * Ayarların tamamı `settings.valuation` altındadır.
 * Etiketler web src/api/marketValueApi.js ve MarketValueSettings.js ile aynı.
 */

export const BREAKDOWN_LABELS: Record<string, string> = {
  generalPerformance: "Genel Performans",
  recentForm: "Son Dönem Formu",
  positionPerformance: "Pozisyona Özel",
  awards: "Ödüller",
  experience: "Tecrübe ve Süreklilik",
  discipline: "Disiplin",
  teamContribution: "Takım Katkısı",
};

/* ───────────── TL modeli ayarları (settings.valuation) ───────────── */

export interface ValuationField {
  /** "a.b" yolu (settings.valuation içinde). */
  path: string;
  label: string;
  /** Birim: "₺", "%", "gün", "maç", "yaş", "×" ya da boş. */
  unit?: string;
  hint?: string;
  /** 100 → oran yüzde olarak gösterilir/girilir (0,01 ↔ 1). */
  scale?: number;
}

export interface ValuationGroup {
  key: string;
  title: string;
  icon: string;
  note?: string;
  fields: ValuationField[];
}

/** Web MarketValueSettings.js GROUPS ile aynı alanlar. */
export const VALUATION_GROUPS: ValuationGroup[] = [
  {
    key: "scale",
    title: "Değer ölçeği",
    icon: "scale",
    note: "Aktif oyuncuların ortalaması hedef değere oturtulur; değerler sınırlar içinde kalır.",
    fields: [
      { path: "targetAverage", label: "Hedef ortalama değer", unit: "₺", hint: "Ortalama aktif oyuncunun değeri." },
      { path: "minValue", label: "Alt sınır", unit: "₺" },
      { path: "maxValue", label: "Üst sınır", unit: "₺" },
      { path: "roundStep", label: "Yuvarlama adımı", unit: "₺", hint: "Değerler bu adımın katlarına yuvarlanır." },
    ],
  },
  {
    key: "performance",
    title: "Performans ve form",
    icon: "football",
    note: "Performans etkisi büyüdükçe iyi ve zayıf oyuncu arasındaki fark açılır.",
    fields: [
      { path: "performanceSpread", label: "Performans etkisi", hint: "0,55 → mevkisinde +1 standart sapma ≈ ×1,7 değer." },
      { path: "recencyHalfLifeDays", label: "Form yarılanma süresi", unit: "gün", hint: "Bir maçın ağırlığı bu kadar günde yarıya iner." },
      { path: "shrinkageMatches", label: "Ortalamaya çekme", unit: "maç", hint: "Az maçlı oyuncu bu kadar 'ortalama maç' varmış gibi değerlendirilir." },
      { path: "activeWindowDays", label: "Aktif oyuncu penceresi", unit: "gün", hint: "Ortalama hedefine bu sürede maç yapanlar girer." },
    ],
  },
  {
    key: "reliability",
    title: "Oynanan maç (güvenilirlik)",
    icon: "calendar",
    fields: [
      { path: "reliability.floor", label: "Hiç maçı olmayan oyuncu çarpanı", unit: "×" },
      { path: "reliability.ceiling", label: "Çok maçlı oyuncu çarpanı", unit: "×" },
      { path: "reliability.scaleMatches", label: "Güvenilirlik ölçeği", unit: "maç", hint: "Küçüldükçe güvenilirliğe daha az maçla ulaşılır." },
    ],
  },
  {
    key: "team",
    title: "Takım başarısı ve yaş",
    icon: "people",
    fields: [
      { path: "team.strength", label: "Takım başarısı etkisi", hint: "0,5 → hep kazanan takım ≈ +%28, hep kaybeden ≈ −%22." },
      { path: "team.priorMatches", label: "Takım oranında ortalamaya çekme", unit: "maç" },
      { path: "age.youngUntil", label: "Genç prim yaş sınırı", unit: "yaş" },
      { path: "age.youngFactor", label: "Genç prim çarpanı", unit: "×" },
      { path: "age.peakUntil", label: "Zirve yaşı (bitiş)", unit: "yaş" },
      { path: "age.declinePerYear", label: "Zirveden sonra yıllık düşüş", unit: "%", scale: 100 },
      { path: "age.minFactor", label: "En düşük yaş çarpanı", unit: "×" },
    ],
  },
  {
    key: "awards",
    title: "Ödüller ve aktiflik",
    icon: "trophy",
    fields: [
      { path: "awards.perPoint", label: "Ödül puanı başına artış", unit: "%", scale: 100, hint: "Haftanın oyuncusu 24 puan → %0,4 × 24 ≈ +%10." },
      { path: "awards.maxBonus", label: "Ödüllerden en fazla artış", unit: "%", scale: 100 },
      { path: "awards.halfLifeDays", label: "Ödül etkisinin yarılanması", unit: "gün" },
      { path: "inactivity.graceDays", label: "Maçsızlık toleransı", unit: "gün" },
      { path: "inactivity.monthlyPct", label: "Aylık düşüş", unit: "%" },
      { path: "inactivity.maxPct", label: "Maçsızlıktan en fazla düşüş", unit: "%" },
    ],
  },
  {
    key: "discipline",
    title: "Disiplin",
    icon: "shield-half",
    note: "Her olay değerden yüzde olarak düşer; etkisi yarılanma süresiyle azalır.",
    fields: [
      { path: "discipline.yellow", label: "Sarı kart", unit: "%", scale: 100 },
      { path: "discipline.secondYellow", label: "İkinci sarıdan kırmızı", unit: "%", scale: 100 },
      { path: "discipline.red", label: "Direkt kırmızı", unit: "%", scale: 100 },
      { path: "discipline.banPerMatch", label: "Ceza (maç başına)", unit: "%", scale: 100 },
      { path: "discipline.indefiniteBan", label: "Süresiz ceza", unit: "%", scale: 100 },
      { path: "discipline.warning", label: "Resmi uyarı", unit: "%", scale: 100 },
      { path: "discipline.halfLifeDays", label: "Ceza etkisinin yarılanması", unit: "gün" },
      { path: "discipline.maxPenalty", label: "Disiplinden en fazla düşüş", unit: "%", scale: 100 },
      { path: "discipline.fairPlayBonus", label: "Centilmenlik ödülü artışı", unit: "%", scale: 100 },
      { path: "discipline.maxBonus", label: "Centilmenlikten en fazla artış", unit: "%", scale: 100 },
    ],
  },
];

/** Mevki ağırlıkları: maç başı katkının bileşenleri. */
export const WEIGHT_ROWS: { key: string; label: string }[] = [
  { key: "rating", label: "Maç puanı (6'nın üstü/altı)" },
  { key: "goal", label: "Gol" },
  { key: "assist", label: "Asist" },
  { key: "save", label: "Kurtarış" },
  { key: "cleanSheet", label: "Gol yemeden bitirme" },
  { key: "conceded", label: "Yenilen gol (eksi)" },
  { key: "mvp", label: "Maçın oyuncusu" },
  { key: "keyPass", label: "Yaratılan pozisyon" },
  { key: "block", label: "Kritik blok" },
  { key: "duel", label: "Kazanılan ikili mücadele" },
];

export const MONEY_PATHS = ["targetAverage", "minValue", "maxValue", "roundStep"];

export const POSITION_GROUP_LABELS: Record<string, string> = {
  GOALKEEPER: "Kaleci",
  DEFENDER: "Defans",
  MIDFIELDER: "Orta Saha",
  FORWARD: "Forvet",
};

export const STAT_KEY_LABELS: Record<string, string> = {
  generalRatingScore: "Genel puan skoru",
  goalsPer90: "Gol / 90dk",
  assistsPer90: "Asist / 90dk",
  goalContributionsPer90: "Gol katkısı / 90dk",
  scoringMatchRatio: "Gollü maç oranı",
  savesPer90: "Kurtarış / 90dk",
  blocksPer90: "Kritik blok / 90dk",
  tacklesPer90: "İkili mücadele / 90dk",
  keyPassesPer90: "Yaratılan pozisyon / 90dk",
  cleanSheetRatio: "Gol yemeden bitirme oranı",
  goalsConcededPer90: "Yenilen gol / 90dk",
  penaltySaves: "Penaltı kurtarışı",
  duelWinRatio: "İkili mücadele kazanma oranı",
  shotsPer90: "Şut / 90dk",
};

export const CALC_REASON_LABELS: Record<string, string> = {
  INITIAL_CALCULATION: "Başlangıç hesabı",
  MATCH_COMPLETED: "Maç tamamlandı",
  MATCH_RATING_UPDATED: "Maç puanı güncellendi",
  MATCH_AWARD_UPDATED: "Maç ödülü güncellendi",
  WEEKLY_AWARD_PUBLISHED: "Haftanın enleri yayınlandı",
  WEEKLY_AWARD_REMOVED: "Haftanın enleri geri alındı",
  DISCIPLINE_UPDATED: "Disiplin güncellendi",
  NIGHTLY_RECALCULATION: "Gece toplu hesap",
  MANUAL_RECALCULATION: "Manuel yeniden hesap",
  MANUAL_ADJUSTMENT: "Yönetici düzeltmesi",
  MANUAL_ADJUSTMENT_CLEARED: "Düzeltme kaldırıldı",
  MODEL_MIGRATION: "TL modeline geçiş",
  FULL_RECALCULATION: "Toplu yeniden hesap",
  CANONICAL_POINTS_RECALCULATION: "Puan uzlaştırması",
};

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  MARKET_VALUE_INITIALIZE: "Başlangıç hesabı",
  BACKFILL_DEFAULT_RATINGS: "Eksik puan tamamlama (6.00)",
  MARKET_VALUE_RECALCULATE: "Yeniden hesap",
  MARKET_VALUE_FULL_RECALCULATION: "Tüm değerlerin yeniden hesabı",
  MARKET_VALUE_SETTINGS_UPDATED: "Model ayarı güncellendi",
  MARKET_VALUE_STAT_WEIGHTS_UPDATED: "Pozisyon ağırlıkları güncellendi (eski model)",
  MARKET_VALUE_MANUAL_ADJUSTMENT: "Yönetici değer düzeltmesi",
  MARKET_VALUE_MANUAL_CLEARED: "Değer düzeltmesi kaldırıldı",
  MARKET_VALUE_FORMULA_CREATED: "Formül versiyonu oluşturuldu",
  MARKET_VALUE_FORMULA_ACTIVATED: "Formül versiyonu aktifleştirildi",
  TEAM_FINANCE_ENTRY_ADDED: "Takım kasa kaydı eklendi",
  TEAM_FINANCE_ENTRY_REMOVED: "Takım kasa kaydı silindi",
  TEAM_FINANCE_SETTINGS_UPDATED: "FFP ayarları güncellendi",
};

export const RANKING_SORTS = [
  { key: "marketValue", label: "Değer" },
  { key: "marketValueChange", label: "Değişim" },
  { key: "marketScore", label: "Performans skoru" },
  { key: "assists", label: "Asist" },
  { key: "goals", label: "Gol" },
  { key: "matches", label: "Maç" },
];

/* ---------- ayarlar ---------- */

export type ValuationSettings = Record<string, unknown> & {
  targetAverage?: number;
  minValue?: number;
  maxValue?: number;
  roundStep?: number;
  positionWeights?: Record<string, Record<string, number>>;
  leagueLevels?: Record<string, number>;
};

export type MarketSettings = Record<string, unknown> & { valuation?: ValuationSettings };

export interface MarketCalibration {
  model?: string;
  scale?: number;
  achievedAverage?: number | null;
  median?: number | null;
  activePlayers?: number | null;
  computedAt?: string | null;
}

export interface SettingsResponse {
  settings: MarketSettings;
  modelVersion?: string;
  calibration?: MarketCalibration | null;
  leagues?: { id: number; name: string; city?: string | null; archived?: boolean }[];
}

const A = "/api/admin/market-value";

export const getMarketSettings = () => get<SettingsResponse>(`${A}/settings`);

export const updateMarketSettings = (settings: Partial<MarketSettings>) =>
  put<{ settings: MarketSettings }>(`${A}/settings`, { settings });

/* ---------- genel bakış ---------- */

export interface MoverRow {
  playerId: number;
  playerName: string;
  playerImg: string | null;
  positionGroup: string | null;
  currentValue: number;
  previousValue: number;
  changeAmount: number;
  changePercentage: number;
}

export interface FullJob {
  running: boolean;
  phase?: "read" | "write" | null;
  done?: number;
  total?: number;
  error?: string | null;
  result?: { processed?: number; achievedAverage?: number | null; median?: number | null; activePlayers?: number | null } | null;
  finishedAt?: string | null;
}

export interface MarketOverview {
  players: number;
  averageValue: number;
  totalValue: number;
  topValue: number;
  bottomValue: number;
  manualCount: number;
  lastCalculatedAt: string | null;
  distribution: { label: string; players: number }[];
  risers: MoverRow[];
  fallers: MoverRow[];
  modelVersion?: string;
  targetAverage?: number | null;
  calibration?: MarketCalibration | null;
  job?: FullJob | null;
}

export const getOverview = () => get<MarketOverview>(`${A}/overview`);

export interface AuditRow {
  id: number;
  action: string;
  user_id?: number | null;
  user_name?: string | null;
  createdAt?: string | null;
  new_data?: unknown;
}

export const getAuditLog = () => get<{ items?: AuditRow[]; total?: number }>(`${A}/audit-log`, { limit: 50 });

export interface FormulaVersion {
  id: number;
  version: string;
  name?: string | null;
  is_active?: boolean | number;
}

export const getFormulaVersions = () => get<{ items?: FormulaVersion[] }>(`${A}/formula-versions`).then((d) => d.items ?? []);

export const activateFormulaVersion = (id: number) => post<unknown>(`${A}/formula-versions/${id}/activate`);

/* ---------- hesaplama ---------- */

/**
 * Tam yeniden hesap (kalibrasyon + tüm oyuncular). Sunucuda arka plan işi
 * olarak çalışır (202); ilerleme getRecalculateAllStatus ile izlenir.
 */
export const recalculateAll = () => post<{ started: boolean; status: FullJob }>(`${A}/recalculate-all`, {});

export const getRecalculateAllStatus = () => get<FullJob>(`${A}/recalculate-all/status`);

export const recalculatePlayer = (playerId: number) =>
  post<{ playerId: number; currentValue?: number; newValue?: number; message?: string }>(`${A}/recalculate/${playerId}`, {});

export const adjustPlayerValue = (playerId: number, newValue: number, note: string) =>
  post<{ oldValue: number; newValue: number }>(`${A}/players/${playerId}/adjust`, { newValue, note });

/** Elle düzeltmeyi kaldırır; değer formül değerine döner. */
export const clearPlayerAdjustment = (playerId: number) =>
  del<{ playerId: number; cleared: boolean; currentValue: number | null; oldValue?: number | null }>(`${A}/players/${playerId}/adjust`);

/* ---------- okuma ---------- */

export interface RankingRow {
  playerId: number;
  playerName: string;
  playerImg: string | null;
  teamId: number | null;
  position: string | null;
  positionGroup?: string | null;
  currentValue: number;
  previousValue: number | null;
  marketScore?: number | null;
  globalRank: number | null;
  cityRank: number | null;
  positionRank: number | null;
  totalGoals?: number;
  totalMatches?: number;
  changeAmount?: number;
  changePercentage?: number;
  teamName?: string | null;
  isManual?: boolean;
}

export const getRankings = (q: { offset: number; sort: string; position?: string; search?: string; cityId?: number | null }) =>
  get<{ items?: RankingRow[]; total?: number }>("/api/market-values/rankings", {
    limit: 50,
    offset: q.offset,
    sort: q.sort,
    position: q.position || undefined,
    search: q.search?.trim() || undefined,
    cityId: q.cityId ?? undefined,
  });

export interface PlayerMarketValue {
  currentValue: number;
  previousValue?: number | null;
  changeAmount: number;
  changePercentage: number;
  marketScore: number;
  globalRank: number | null;
  cityRank: number | null;
  positionRank: number | null;
  positionGroup?: string | null;
  lastCalculatedAt?: string | null;
  valueChangedAt?: string | null;
  formulaValue?: number | null;
  manualValue?: number | null;
  manualNote?: string | null;
  isManual?: boolean;
  explanation?: MarketValueExplanation | null;
}

export const getPlayerMarketValue = (playerId: number) => get<PlayerMarketValue>(`/api/players/${playerId}/market-value`);

export const getPlayerBreakdown = (playerId: number) =>
  get<{ breakdown?: Record<string, number> | null }>(`/api/players/${playerId}/market-value/breakdown`).then((d) => d.breakdown ?? null);

export interface MarketHistoryRow {
  id: number;
  calculation_reason: string;
  old_value: number | null;
  new_value: number;
  createdAt?: string | null;
}

export const getPlayerHistory = (playerId: number) =>
  get<{ items?: MarketHistoryRow[] }>(`/api/players/${playerId}/market-value/history`, { limit: 10 }).then((d) => d.items ?? []);

/** Geriye uyumluluk: TL tam biçimi (ETL birimi kaldırıldı). */
export const formatEtl = formatTl;

/**
 * "1.234,5" gibi girdileri sayıya çevirir. Virgül varsa Türkçe yazım (nokta
 * binlik, virgül ondalık). `money` açıkken ya da birden çok nokta varsa nokta
 * her zaman binlik ayracıdır ("250.000" → 250000; "0.004" → 0,004).
 */
export const parseNumber = (value: unknown, opts: { money?: boolean } = {}): number => {
  const n = parseNumberStrict(value, opts);
  return Number.isNaN(n) ? 0 : n;
};

/** parseNumber gibi; boş ya da geçersiz girdide NaN döner (doğrulama için). */
export const parseNumberStrict = (value: unknown, { money = false }: { money?: boolean } = {}): number => {
  let raw = String(value ?? "").trim().replace(/\s|₺/g, "");
  if (!raw) return NaN;
  if (raw.includes(",")) raw = raw.replace(/\./g, "").replace(",", ".");
  else if (money || (raw.match(/\./g) || []).length > 1) raw = raw.replace(/\./g, "");
  const n = Number(raw);
  return Number.isFinite(n) ? n : NaN;
};
