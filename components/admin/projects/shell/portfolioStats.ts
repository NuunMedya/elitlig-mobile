/**
 * PORTFÖY ÖZETİ — proje listesinden (GET /api/tools/projects) türetilir; yeni uç yok.
 * Hero, dikkat şeridi ve grafikler aynı toplamı okur.
 */

import { isoDate } from "@/lib/admin/projectUtils";
import type { Project, ProjectStatus } from "@/lib/api/admin/projects";

export interface PortfolioStats {
  live: Project[];
  active: number;
  stepsDone: number;
  stepsTotal: number;
  share: number;
  overdue: number;
  overdueProjects: Project[];
  endingWeek: number;
  openLeads: number;
  calls: number;
  mine: number;
  mineProjects: Project[];
  openQuestions: number;
  won: number;
  byStatus: Record<ProjectStatus, number>;
}

export function portfolioStats(items: Project[] | undefined): PortfolioStats {
  const live = (items || []).filter((p) => !p.archived);
  const today = isoDate();
  const week = isoDate(new Date(Date.now() + 6 * 86_400_000));
  const sum = (fn: (p: Project) => number) => live.reduce((n, p) => n + fn(p), 0);
  const stepsDone = sum((p) => p.stats?.steps?.done || 0);
  const stepsTotal = sum((p) => (p.stats?.steps?.total || 0) - (p.stats?.steps?.skipped || 0));
  const byStatus: Record<ProjectStatus, number> = { planning: 0, active: 0, on_hold: 0, done: 0, cancelled: 0 };
  live.forEach((p) => {
    byStatus[p.status] = (byStatus[p.status] || 0) + 1;
  });
  return {
    live,
    active: live.filter((p) => p.status === "active" || p.status === "planning").length,
    stepsDone,
    stepsTotal,
    share: stepsTotal ? stepsDone / stepsTotal : 0,
    overdue: sum((p) => p.stats?.steps?.overdue || 0),
    overdueProjects: live.filter((p) => (p.stats?.steps?.overdue || 0) > 0).sort((a, b) => (b.stats?.steps?.overdue || 0) - (a.stats?.steps?.overdue || 0)),
    endingWeek: live.filter((p) => (p.status === "active" || p.status === "planning") && p.end_date && p.end_date.slice(0, 10) >= today && p.end_date.slice(0, 10) <= week).length,
    openLeads: sum((p) => p.stats?.leads?.open || 0),
    calls: sum((p) => (p.stats?.leads?.due || 0) + (p.stats?.suppliers?.due || 0)),
    mine: sum((p) => p.stats?.mine || 0),
    mineProjects: live.filter((p) => (p.stats?.mine || 0) > 0),
    openQuestions: sum((p) => p.stats?.open_questions || 0),
    won: sum((p) => p.stats?.leads?.won_value || 0),
    byStatus,
  };
}
