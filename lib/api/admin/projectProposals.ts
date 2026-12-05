import { del, get, patch, post } from "../../http";

/**
 * Projeler → Sponsorluk paketleri, Teklifler, Sunumlar, E-posta
 * (/api/tools/proposals/projects/:pid/...).
 *
 * Kaynak: web istemcisi src/api/proposalsApi.js ve sunucu
 * services/projectProposals.js (serileştiriciler). Mobilde teklif, paket,
 * anlaşma ve paylaşım bağlantısı eksiksiz; sunum tasarımcısı ve HTML önizleme
 * web paneline bırakıldı (bağlantı paylaşımı ile açılır).
 */

const BASE = "/api/tools/proposals";
const P = (pid: number) => `${BASE}/projects/${pid}`;

export type ProposalStatus = "draft" | "sent" | "viewed" | "revision" | "accepted" | "rejected";
export type DealStatus = "offered" | "sold" | "lost";

export interface SalesFeature { id: number; name: string; group_name: string; description: string; position: number }

export interface SalesPackage {
  id: number;
  name: string;
  tier: string | null;
  tier_label: string;
  color: string;
  tagline: string;
  description: string;
  price: number | null;
  price_includes_vat: boolean;
  vat_rate: number;
  quota: number | null;
  duration: string;
  features: Record<string, true | string>;
  metrics: { label: string; value: string }[];
  highlight: boolean;
  active: boolean;
  sold: number;
  offered: number;
  remaining: number | null;
  prices: { net: number | null; vat: number | null; gross: number | null };
}

export interface SalesDeal {
  id: number;
  package_id: number;
  package_name: string | null;
  lead_id: number | null;
  lead_name: string | null;
  company: string;
  proposal_id: number | null;
  status: DealStatus;
  price: number | null;
  note: string;
  sold_at: string | null;
  finance_entry_id: number | null;
}

export interface ProposalItem {
  description: string;
  details: string;
  quantity: number | string;
  unit: string;
  unit_price: number | string | null;
  discount: number | string;
  vat_rate: number;
  package_id: number | null;
}

export interface PaymentPlanRow { label: string; percent: number | string | null; due_date: string | null }

export interface Proposal {
  id: number;
  number: string;
  revision: number;
  display_number: string;
  title: string;
  lead_id: number | null;
  lead_name: string | null;
  recipient_name: string;
  recipient_company: string;
  recipient_email: string;
  issue_date: string | null;
  valid_until: string | null;
  intro: string;
  items?: ProposalItem[];
  payment_plan: PaymentPlanRow[];
  terms: string;
  note: string;
  presentation_id: number | null;
  status: ProposalStatus;
  expired: boolean;
  subtotal: number;
  discount_total: number;
  net_total: number;
  vat_total: number;
  total: number;
  sent_at: string | null;
  viewed_at: string | null;
  decided_at: string | null;
  decision_note: string;
  finance_entry_id: number | null;
  revisions: { revision: number; saved_at: string; status: string; total: number }[];
  created_at: string | null;
}

export interface SalesPresentation { id: number; title: string; kind: string; proposal_id: number | null; updated_at: string | null }

export interface ShareLink {
  id: number;
  kind: "presentation" | "proposal";
  ref_id: number;
  lead_id: number | null;
  url: string;
  view_count: number;
  last_viewed_at: string | null;
  expires_at: string | null;
  active: boolean;
}

export interface MailLogRow {
  id: number;
  lead_id: number | null;
  to_email: string;
  to_name: string;
  subject: string;
  transport: string;
  status: string;
  error: string;
  created_at: string | null;
}

export interface SalesSummary {
  project: { id: number; name: string; color: string };
  features: SalesFeature[];
  packages: SalesPackage[];
  deals: SalesDeal[];
  proposals: Proposal[];
  presentations: SalesPresentation[];
  shares: ShareLink[];
  stats: { sold_count: number; sold_value: number; open_proposals: number; accepted_value: number };
  can_edit: boolean;
  mail: { enabled: boolean };
}

export interface SalesMeta {
  tiers: { key: string; label: string; color: string }[];
  vat_rates: number[];
  default_terms: string;
  starter_templates: MailTemplate[];
  variables: [string, string][] | { key: string; label: string }[];
  mail: { enabled: boolean };
}

export interface MailTemplate {
  id: string;
  name: string;
  category: string;
  subject: string;
  body: string;
  builtin: boolean;
}

export interface MailPreview {
  messages: { lead_id: number; ok: boolean; to?: string; subject?: string; body?: string; reason?: string; name?: string }[];
}

export const salesKeys = {
  summary: (pid: number) => ["admin", "projects", "detail", pid, "sales"] as const,
  proposal: (pid: number, id: number) => ["admin", "projects", "detail", pid, "sales", "proposal", id] as const,
  meta: ["admin", "projects", "sales-meta"] as const,
  mailLog: (pid: number) => ["admin", "projects", "detail", pid, "sales", "mail-log"] as const,
  templates: (pid: number) => ["admin", "projects", "detail", pid, "sales", "templates"] as const,
};

export const getSalesMeta = () => get<SalesMeta>(`${BASE}/meta`);
export const getSales = (pid: number) => get<SalesSummary>(P(pid));
export const salesStarter = (pid: number) => post<unknown>(`${P(pid)}/starter`, {});

export const createFeature = (pid: number, body: { name: string; group_name?: string | null }) => post<{ item: SalesFeature }>(`${P(pid)}/features`, body);
export const updateFeature = (pid: number, id: number, body: Partial<SalesFeature>) => patch<{ item: SalesFeature }>(`${P(pid)}/features/${id}`, body);
export const removeFeature = (pid: number, id: number) => del<{ ok: boolean }>(`${P(pid)}/features/${id}`);

export const createPackage = (pid: number, body: Record<string, unknown>) => post<{ item: SalesPackage }>(`${P(pid)}/packages`, body);
export const updatePackage = (pid: number, id: number, body: Record<string, unknown>) => patch<{ item: SalesPackage }>(`${P(pid)}/packages/${id}`, body);
export const duplicatePackage = (pid: number, id: number) => post<{ item: SalesPackage }>(`${P(pid)}/packages/${id}/duplicate`, {});
export const removePackage = (pid: number, id: number) => del<{ ok: boolean }>(`${P(pid)}/packages/${id}`);

export const createDeal = (pid: number, body: Record<string, unknown>) => post<{ item: SalesDeal }>(`${P(pid)}/deals`, body);
export const updateDeal = (pid: number, id: number, body: Record<string, unknown>) =>
  patch<{ item: SalesDeal; entry?: unknown; lead?: unknown }>(`${P(pid)}/deals/${id}`, body);
export const removeDeal = (pid: number, id: number) => del<{ ok: boolean }>(`${P(pid)}/deals/${id}`);

export const createProposal = (pid: number, body: Record<string, unknown>) => post<{ items: Proposal[]; item: Proposal }>(`${P(pid)}/proposals`, body);
export const getProposal = (pid: number, id: number) =>
  get<{ item: Proposal & { items: ProposalItem[] }; shares: ShareLink[]; mail_log: MailLogRow[]; can_edit: boolean }>(`${P(pid)}/proposals/${id}`);
export const updateProposal = (pid: number, id: number, body: Record<string, unknown>) => patch<{ item: Proposal & { items: ProposalItem[] } }>(`${P(pid)}/proposals/${id}`, body);
export const removeProposal = (pid: number, id: number) => del<{ ok: boolean }>(`${P(pid)}/proposals/${id}`);
export const reviseProposal = (pid: number, id: number) => post<{ item: Proposal & { items: ProposalItem[] } }>(`${P(pid)}/proposals/${id}/revise`, {});
export const setProposalStatus = (pid: number, id: number, body: Record<string, unknown>) =>
  post<{ item: Proposal & { items: ProposalItem[] }; entry?: unknown; lead?: unknown }>(`${P(pid)}/proposals/${id}/status`, body);
export const duplicateProposal = (pid: number, id: number) => post<{ item: Proposal }>(`${P(pid)}/proposals/${id}/duplicate`, {});

export const duplicatePresentation = (pid: number, id: number) => post<{ item: SalesPresentation }>(`${P(pid)}/presentations/${id}/duplicate`, {});
export const removePresentation = (pid: number, id: number) => del<{ ok: boolean }>(`${P(pid)}/presentations/${id}`);

export const createShare = (pid: number, body: { kind: "presentation" | "proposal"; ref_id: number; lead_id?: number | null; expires_days?: number; fresh?: boolean }) =>
  post<{ item: ShareLink }>(`${P(pid)}/shares`, body);
export const revokeShare = (pid: number, id: number) => del<{ ok: boolean }>(`${P(pid)}/shares/${id}`);

export const mailPreview = (pid: number, body: Record<string, unknown>) => post<MailPreview>(`${P(pid)}/mail/preview`, body);
export const mailSend = (pid: number, body: Record<string, unknown>) => post<Record<string, unknown>>(`${P(pid)}/mail/send`, body);
export const mailLog = (pid: number, body: Record<string, unknown>) => post<Record<string, unknown>>(`${P(pid)}/mail/log`, body);
export const getMailHistory = (pid: number) => get<{ items: MailLogRow[] }>(`${P(pid)}/mail/log`);
export const getMailTemplates = (pid: number) => get<{ items: MailTemplate[] }>(`${BASE}/templates`, { project_id: pid });
