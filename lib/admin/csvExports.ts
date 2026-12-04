/**
 * CSV DIŞA AKTARIM — web'deki "CSV indir" düğmelerinin mobil karşılığı.
 *
 * Her fonksiyon web ekranındaki exportCsv ile AYNI sütunları ve aynı sırayı
 * üretir (Excel için BOM'lu, ";" ayraçlı: lib/api/admin/evaluations toCsv).
 * Paylaşım: components/admin/evaluations/shareCsv (sistem paylaşım sayfası).
 *
 *   StaffManagement.js:651  → staffCsv
 *   TeamFinanceAdmin.js:198 → teamFinanceCsv
 *   ActivityLogs.js:149     → activityLogsCsv
 *   Editor_Players.js:292   → playersCsv
 *   Editor_Teams.js:271     → teamsCsv
 *   TeamsDirectory.js:114   → teamDirectoryCsv
 */

import { shareCsv } from "@/components/admin/evaluations/shareCsv";
import { ROLE_LABELS } from "@/lib/api/admin";
import { effectiveTeamContact, type AdminDirectoryTeam } from "@/lib/api/admin/contacts";
import { toCsv } from "@/lib/api/admin/evaluations";
import type { StaffMember } from "@/lib/api/admin/staff";
import type { ActivityLog } from "@/lib/api/admin/system";
import { logKindMeta } from "@/lib/api/admin/system";
import { FFP_STATUS_LABELS, type TeamFinanceRow } from "@/lib/api/admin/teamFinance";
import { cleanLabel, type Team, type TeamOverviewRow } from "@/lib/api/admin/teams";
import type { AdminPlayerRow } from "@/lib/api/admin/players";
import { ageOf } from "@/lib/api/admin/players";
import { formatDate, formatDateTime } from "@/lib/admin/format";

const today = () => new Date().toISOString().slice(0, 10);
const date = (value: unknown) => (value ? formatDate(value) : "");

export function staffCsv(items: StaffMember[]) {
  return {
    filename: `personel-${today()}.csv`,
    csv: toCsv(
      ["Ad soyad", "Görevler", "Telefon", "E-posta", "İl", "Durum", "Hesap", "Görev", "Yaklaşan", "Ortalama puan", "Puan sayısı"],
      items.map((item) => [
        item.fullName,
        (item.dutyLabels || []).join(", "),
        item.phone || "",
        item.email || "",
        item.city || "",
        (item.status || "active") === "active" ? "Aktif" : "Pasif",
        item.linkedUser ? (item.linkedUser.username ? `@${item.linkedUser.username}` : item.linkedUser.name) : "",
        item.matchCount || 0,
        item.upcomingCount || 0,
        item.average ?? "",
        item.ratingCount || 0,
      ]),
    ),
  };
}

export function teamFinanceCsv(teams: TeamFinanceRow[]) {
  return {
    filename: `takim-finans-${today()}.csv`,
    csv: toCsv(
      ["Takım", "İl", "Oyuncu", "Kadro değeri (₺)", "Satış geliri", "Alım gideri", "Net harcama", "FFP"],
      teams.map((t) => [
        t.teamName,
        t.city || "",
        t.playerCount || 0,
        t.squadValue != null ? Math.round(t.squadValue) : "",
        Math.round(Number(t.income) || 0),
        Math.round(Number(t.expense) || 0),
        Math.round((Number(t.expense) || 0) - (Number(t.income) || 0)),
        FFP_STATUS_LABELS[t.ffpStatus] || t.ffpStatus || "",
      ]),
    ),
  };
}

export function activityLogsCsv(items: ActivityLog[], audience: string) {
  return {
    filename: `islem-kayitlari-${audience}-${today()}.csv`,
    csv: toCsv(
      ["Zaman", "Tür", "İşlem", "Adres", "Kullanıcı", "Rol", "İl", "Sonuç", "Süre (ms)", "IP"],
      items.map((entry) => [
        formatDateTime(entry.createdAt),
        logKindMeta(entry).label,
        entry.action,
        entry.url || entry.route || "",
        entry.username || (entry.user_id != null ? `#${entry.user_id}` : ""),
        (entry.user_role && (ROLE_LABELS[entry.user_role] || entry.user_role)) || "",
        entry.city || "",
        entry.status_code || "",
        entry.duration_ms ?? "",
        entry.ip || "",
      ]),
    ),
  };
}

export function playersCsv(players: AdminPlayerRow[], page: number) {
  return {
    filename: `oyuncular-sayfa-${page}-${today()}.csv`,
    csv: toCsv(
      ["Oyuncu", "Takım", "Takım sayısı", "İl", "Mevki", "Yaş", "Durum", "Maç", "G", "B", "M", "Gol", "Sarı", "Kırmızı", "Son maç", "Üye", "Piyasa değeri", "Kayıt"],
      players.map((p) => [
        p.player_name,
        p.team_name || "",
        p.team_count ?? "",
        p.city || "-",
        p.player_position || "",
        ageOf(p.birth_date) ?? "",
        p.active === false || p.active === 0 ? "Pasif" : "Aktif",
        Number(p.total_matches) || 0,
        Number(p.wins) || 0,
        Number(p.draws) || 0,
        Number(p.losses) || 0,
        Number(p.total_goals) || 0,
        Number(p.total_yellow_cards) || 0,
        Number(p.total_red_cards) || 0,
        date(p.last_match_date),
        p.linked_user?.username ? `@${p.linked_user.username}` : "",
        p.value != null ? Math.round(Number(p.value)) : "",
        date(p.createdAt),
      ]),
    ),
  };
}

export function teamsCsv(teams: Team[], statsOf: (team: Team) => TeamOverviewRow | undefined) {
  return {
    filename: `takimlar-${today()}.csv`,
    csv: toCsv(
      ["Takım", "İl", "Lig", "Sezon", "Durum", "Oyuncu", "Maç", "Son maç", "Sıradaki maç", "Yetkili", "Kayıt"],
      teams.map((team) => {
        const stats = statsOf(team);
        return [
          team.team_name,
          team.city || "-",
          cleanLabel(team.current_league),
          cleanLabel(team.current_season),
          team.active === false ? "Pasif" : "Aktif",
          stats?.player_count ?? "",
          stats?.played_matches ?? "",
          date(stats?.last_match_date),
          date(stats?.next_match_date),
          stats?.manager?.name || "",
          date(team.createdAt),
        ];
      }),
    ),
  };
}

export function teamDirectoryCsv(teams: AdminDirectoryTeam[]) {
  return {
    filename: `takim-rehberi-${today()}.csv`,
    csv: toCsv(
      ["Takım", "İl", "Lig", "Yetkili", "Kullanıcı adı", "İletişim kişisi", "Telefon", "Telefon 2", "WhatsApp", "E-posta", "Kayıt", "Kayıt türü", "Not sayısı"],
      teams.map((team) => {
        const c = effectiveTeamContact(team);
        return [
          team.team_name,
          team.city || "",
          cleanLabel(team.current_league),
          team.manager?.name || "",
          team.manager?.username || "",
          c.name,
          c.phone,
          c.phone2,
          c.whatsapp,
          c.email,
          date(team.created_at),
          team.origin_label || "",
          team.notes?.length || 0,
        ];
      }),
    ),
  };
}

/** Üst çubuktaki "Dışa aktar" düğmesi: CSV'yi paylaşım sayfasıyla açar. */
export function exportAction(build: () => { filename: string; csv: string }) {
  return {
    icon: "share-outline" as const,
    accessibilityLabel: "Dışa aktar (CSV)",
    onPress: () => {
      const { filename, csv } = build();
      void shareCsv(filename, csv);
    },
  };
}
