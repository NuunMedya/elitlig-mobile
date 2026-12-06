import { del, get, patch, post } from "../../http";

/**
 * Projeler → Tarihler (dönemler, kilometre taşları) ve ortak proje takvimi
 * (/api/tools/projects/timeline | /:id/periods).
 *
 * Kaynak: sunucu services/projectTimeline.js (ROUTES). Yeni alanlar
 * (organizer, city, subtitle, period_dates, yeni hazır dönemler) opsiyoneldir;
 * yoksa da çalışır.
 */

const BASE = "/api/tools/projects";

export type PeriodKind = "period" | "milestone";

export interface Period {
  id: number;
  project_id: number;
  kind: PeriodKind;
  name: string;
  preset: string | null;
  stage: string | null;
  color: string;
  description: string;
  start_date: string;
  end_date: string;
  responsible_id: number | null;
  responsible: string;
  progress: number;
  depends_on: number | null;
  phase_ids: number[];
  position: number;
}

export interface PeriodPreset {
  key: string;
  label: string;
  stage?: string | null;
  color?: string | null;
}

export interface TimelineMeta {
  presets: PeriodPreset[];
  milestones: PeriodPreset[];
  stages?: { key: string; label: string }[];
}

export interface TimelineProject {
  id: number;
  name: string;
  color: string | null;
  icon?: string | null;
  status?: string;
  start_date: string | null;
  end_date: string | null;
  role?: string;
  can_edit?: boolean;
  stage?: string | null;
  span: { start: string; end: string } | null;
  period_count: number;
  periods: Period[];
  organizer?: string | null;
  city?: string | null;
  subtitle?: string | null;
}

export interface TimelineResponse {
  projects: TimelineProject[];
  meta?: TimelineMeta;
}

export interface PeriodWarning {
  type: string;
  message: string;
  period_id?: number;
}

export interface PeriodsView {
  items: Period[];
  warnings: PeriodWarning[];
  span: { start: string; end: string } | null;
  project: { id: number; name: string; color: string | null; start_date: string | null; end_date: string | null; stage: string | null };
  access?: { role: string; can_edit: boolean };
  meta?: TimelineMeta;
}

export type PeriodInput = Partial<Pick<Period, "kind" | "name" | "preset" | "color" | "description" | "start_date" | "end_date" | "progress" | "position">>;

export const timelineKeys = {
  all: ["admin", "projects", "timeline"] as const,
  board: (from?: string, to?: string) => ["admin", "projects", "timeline", "board", from ?? "", to ?? ""] as const,
  meta: ["admin", "projects", "timeline", "meta"] as const,
  periods: (id: number) => ["admin", "projects", "timeline", "periods", id] as const,
};

export const getTimeline = (params: { from?: string; to?: string } = {}) =>
  get<TimelineResponse>(`${BASE}/timeline`, params).then((d) => ({ ...d, projects: d.projects ?? [] }));
export const getTimelineMeta = () => get<{ meta: TimelineMeta }>(`${BASE}/timeline/meta`).then((d) => d.meta);

export const listPeriods = (id: number) => get<PeriodsView>(`${BASE}/${id}/periods`).then((d) => ({ ...d, items: d.items ?? [], warnings: d.warnings ?? [] }));
export const createPeriod = (id: number, body: PeriodInput) => post<{ item: Period } & PeriodsView>(`${BASE}/${id}/periods`, body);
export const updatePeriod = (id: number, pid: number, body: PeriodInput) => patch<{ item: Period } & PeriodsView>(`${BASE}/${id}/periods/${pid}`, body);
export const deletePeriod = (id: number, pid: number) => del<{ ok: boolean } & PeriodsView>(`${BASE}/${id}/periods/${pid}`);
