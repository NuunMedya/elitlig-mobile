import { del, get, patch, post, put } from "../../http";

/**
 * Projeler → künye / yaşam döngüsü, maliyet hesabı ve proje akışı
 * (/api/tools/projects/:id/brief | costs | feed).
 *
 * Kaynak: web istemcisi src/api/projectLifecycleApi.js ve sunucu
 * services/projectLifecycle.js (ROUTES). Alan adları web ekranlarının
 * (Overview, BriefEditor, Costs, Feed) kullandığı biçimdedir.
 */

const BASE = "/api/tools/projects";

/* ============================== künye ============================== */

export type RiskLevel = "low" | "medium" | "high";
export type RiskStatus = "open" | "watching" | "closed";

export interface KeyDate {
  id: string;
  label: string;
  date: string | null;
  done?: boolean;
  /** Dönemlerden türetilen satır ("periods"); kaydederken geri gönderilmez. */
  source?: "periods" | "manual" | null;
  end_date?: string | null;
  kind?: string;
  period_id?: number | null;
  color?: string | null;
  preset?: string | null;
}
export interface Kpi { id: string; name: string; target: number | string | null; actual: number | string | null; unit?: string }
export interface Stakeholder { id: string; name: string; role?: string; contact?: string }
export interface Risk { id: string; title: string; level: RiskLevel; mitigation?: string; owner?: string; status: RiskStatus }

export interface LifecycleCriterion {
  key: string;
  label: string;
  met: boolean;
  auto?: boolean;
  manual?: boolean;
  custom?: boolean;
  target?: string | null;
}
export interface LifecycleStage {
  key: string;
  label: string;
  hint: string;
  index: number;
  state: "past" | "current" | "future";
  progress: number;
  met: number;
  total: number;
  criteria: LifecycleCriterion[];
}

export interface Brief {
  summary: string;
  start_date: string | null;
  end_date: string | null;
  event_date: string | null;
  /** "periods": değer künyede boş, dönemlerden türetilmiş (Tarihler'den). */
  event_date_source?: "periods" | "manual" | null;
  key_dates: KeyDate[];
  key_dates_source?: "periods" | "manual" | null;
  /** Organizatör / marka (Projeler takviminde alt satır). */
  organizer?: string | null;
  venue: string;
  city: string;
  audience: string;
  segments: string[];
  age_min: number | null;
  age_max: number | null;
  expected_count: number | null;
  expected_teams: number | null;
  kpis: Kpi[];
  success_criteria: string[];
  budget_limit: number | null;
  revenue_target: number | null;
  sponsorship_target: number | null;
  stakeholders: Stakeholder[];
  risks: Risk[];
  review: string;
  lifecycle: { checks: Record<string, boolean>; custom: { id: string; stage: string; text: string; done: boolean }[] };
}

export interface BriefCosts {
  cost: { total: number; contingency?: number };
  revenue: { total: number };
  actual: { cost: number; revenue: number };
  remaining_to_pay: number;
  profit: number;
  per_participant: number | null;
  per_team: number | null;
  count: { cost: number; revenue: number };
  budget: { limit: number | null; used_pct: number | null; left: number | null; revenue_gap: number | null };
}

export interface BriefView {
  brief: Brief;
  /** Dönemlerden hesaplanan tarihler (opsiyonel; yoksa istemci dönemlerden hesaplar). */
  period_dates?: import("@/lib/admin/projectTimeline").PeriodDates | null;
  lifecycle: { stage: string; progress: number; suggested_stage?: string | null; stages: LifecycleStage[] };
  completeness: { percent: number; missing: { key: string; label: string; question_id?: number | null }[] };
  questions: Record<string, { id?: number; status: string }>;
  notes: { question_id: number; question: string; answer: string }[];
  costs: BriefCosts;
  countdown: { date: string; label: string } | null;
  chat_conversation_id: number | null;
  can_edit: boolean;
}

export const lifecycleKeys = {
  brief: (id: number) => ["admin", "projects", "detail", id, "brief"] as const,
  costs: (id: number) => ["admin", "projects", "detail", id, "costs"] as const,
  feed: (id: number, kind: string) => ["admin", "projects", "detail", id, "feed", kind] as const,
  unread: (id: number) => ["admin", "projects", "detail", id, "feed-unread"] as const,
};

export const getBrief = (id: number) => get<BriefView>(`${BASE}/${id}/brief`);
export const saveBrief = (id: number, body: Record<string, unknown>) => patch<BriefView>(`${BASE}/${id}/brief`, body);
export const askBriefQuestions = (id: number, body: { fields?: string[] } = {}) =>
  post<{ created: number }>(`${BASE}/${id}/brief/questions`, body);

/* ============================== maliyet ============================== */

export type CostKind = "cost" | "revenue";
export type CostBasis = "fixed" | "per_participant" | "per_team";
export type CostStatus = "draft" | "quoted" | "approved" | "paid" | "cancelled";

export interface CostItem {
  id: number;
  kind: CostKind;
  name: string;
  category: string | null;
  basis: CostBasis;
  quantity: number;
  unit: string;
  unit_price: number | null;
  vat_rate: number;
  vat_included: boolean;
  status: CostStatus;
  lead_id: number | null;
  actual: number | null;
  note: string;
  net: number;
  vat: number;
  gross: number;
  variance: number | null;
  supplier?: string | null;
  entry_id?: number | null;
  entry?: { status: string } | null;
}

export interface CostScenario {
  key: string;
  label: string;
  cost_pct: number;
  participants_pct: number;
  profit: number;
  margin: number | null;
}

export interface BreakEvenUnit { units: number | null; unit_revenue: number; unit_cost: number; reason?: string }

export interface CostSummary {
  participants: number;
  teams: number;
  cost: { total: number; gross: number; contingency?: number };
  revenue: { total: number; gross: number };
  actual: { cost: number; revenue: number; variance: number };
  remaining_to_pay: number;
  profit: number;
  margin: number | null;
  per_participant: number | null;
  per_team: number | null;
  pricing: {
    price_per_team: number | null;
    price_per_participant: number | null;
    margin_pct: number;
    required_revenue: number;
    other_revenue: number;
  };
  break_even: {
    participants?: BreakEvenUnit | null;
    teams?: BreakEvenUnit | null;
    sponsors?: { units: number; price: number; gap: number } | null;
  };
  scenarios: CostScenario[];
  by_category: { kind: string; category: string; planned: number; actual: number }[];
}

export interface CostMeta {
  kinds: { key: CostKind; label: string }[];
  bases: { key: CostBasis; label: string }[];
  statuses: { key: CostStatus; label: string; revenue_label: string }[];
  vat_rates: number[];
  cost_categories: string[];
  revenue_categories: string[];
}

export interface CostsView {
  items: CostItem[];
  summary: CostSummary;
  costing: {
    participants: number | null;
    teams: number | null;
    margin_pct: number;
    contingency_pct: number;
    sponsor_price: number | null;
  };
  defaults: { participants: number | null; teams: number | null };
  suppliers: { id: number; name: string; company: string; item: string; value: number | null; linked?: boolean }[];
  finance: { estimate_expense: number; estimate_income: number; paid_expense: number };
  meta: CostMeta;
  can_edit: boolean;
}

export type CostInput = Partial<Omit<CostItem, "id" | "net" | "vat" | "gross" | "variance" | "supplier" | "entry_id" | "entry">>;

export const getCosts = (id: number) => get<CostsView>(`${BASE}/${id}/costs`);
export const createCost = (id: number, body: CostInput) => post<CostsView>(`${BASE}/${id}/costs`, body);
export const updateCost = (id: number, cid: number, body: CostInput) => patch<CostsView>(`${BASE}/${id}/costs/${cid}`, body);
export const removeCost = (id: number, cid: number) => del<CostsView>(`${BASE}/${id}/costs/${cid}`);
export const saveCosting = (id: number, body: Record<string, unknown>) => put<CostsView>(`${BASE}/${id}/costs/settings`, body);
export const importCostSuppliers = (id: number) => post<CostsView & { created: number }>(`${BASE}/${id}/costs/import-suppliers`, {});
export const postCost = (id: number, cid: number, body: { status: string; account_id?: number | null }) =>
  post<CostsView & { entry?: { account_name?: string | null } | null }>(`${BASE}/${id}/costs/${cid}/post`, body);
export const postAllCosts = (id: number) => post<CostsView & { posted: number }>(`${BASE}/${id}/costs/post-all`, {});

/* ============================== akış ============================== */

export type PostKind = "announcement" | "update" | "note" | "comment";

export interface PostReaction { emoji: string; count: number; mine: boolean; names: string[] }
export interface PostAttachment { url: string; name: string; is_image?: boolean }

export interface FeedPost {
  id: number;
  parent_id: number | null;
  kind: PostKind;
  body: string;
  created_by: number | null;
  author_name: string | null;
  created_at: string;
  edited_at: string | null;
  pinned: boolean;
  unread?: boolean;
  mine?: boolean;
  links: { url: string; label: string }[];
  attachments: PostAttachment[];
  reactions: PostReaction[];
  comments: FeedPost[];
  mentions?: number[];
}

export interface FeedTeamMember { user_id: number; name: string; role: string }

export interface FeedView {
  items: FeedPost[];
  team: FeedTeamMember[];
  unread: number;
  has_more: boolean;
  next_before: number | string | null;
  kinds: { key: PostKind; label: string }[];
  reactions: string[];
  can_announce: boolean;
  can_pin: boolean;
  chat_conversation_id: number | null;
}

export const getFeed = (id: number, params?: { kind?: string; before?: number | string | null }) =>
  get<FeedView>(`${BASE}/${id}/feed`, params as Record<string, string | number | undefined> | undefined);
export const createPost = (id: number, body: { kind: string; body: string; links?: { url: string }[]; attachments?: PostAttachment[] }) =>
  post<{ item: FeedPost }>(`${BASE}/${id}/feed`, body);
export const updatePost = (id: number, postId: number, body: { body?: string; pinned?: boolean }) =>
  patch<{ item: FeedPost }>(`${BASE}/${id}/feed/${postId}`, body);
export const removePost = (id: number, postId: number) => del<{ ok: boolean }>(`${BASE}/${id}/feed/${postId}`);
export const commentPost = (id: number, postId: number, body: { body: string }) =>
  post<{ item: FeedPost }>(`${BASE}/${id}/feed/${postId}/comments`, body);
export const reactPost = (id: number, postId: number, emoji: string) =>
  post<{ item: FeedPost }>(`${BASE}/${id}/feed/${postId}/reactions`, { emoji });
export const markFeedRead = (id: number) => post<{ ok: boolean }>(`${BASE}/${id}/feed/read`, {});
export const getFeedUnread = (id: number) => get<{ unread: number }>(`${BASE}/${id}/feed/unread`);
export const openChatGroup = (id: number) =>
  post<{ conversation_id: number | null; created?: boolean; skipped_members?: { name: string }[] }>(`${BASE}/${id}/chat-group`, {});
