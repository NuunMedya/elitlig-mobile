/**
 * ELITELEAGUE KADRO — maç formatı (kaça kaç), diziliş ve ilk 11 (saf mantık).
 *
 * Diziliş kodu savunmadan hücuma hat sayılarıdır ("2-3-1" = 2 savunma, 3 orta
 * saha, 1 forvet). Oyun motoru (games/eliteleague.js, FORMATIONS) aynı
 * tabloyu kullanır: kadronun ilk SIZE oyuncusunu sırayla kaleci, sonra hat
 * hat (her hatta sahanın bir kenarından ötekine) yerleştirir. Burada üretilen
 * sıra o yerleşime birebir karşılık gelir.
 *
 * Kadro formatın gerektirdiğinden kısaysa misafir oyuncularla tamamlanır.
 */

import type { EliteLeaguePlayer, EliteLeagueTeam } from "@/lib/api/arena";

export const SIZES = [5, 6, 7, 8, 9, 10, 11] as const;
export type MatchSize = (typeof SIZES)[number];
export const DEFAULT_SIZE: MatchSize = 7;

/** Motorla aynı tablo: ilki varsayılan. */
export const FORMATIONS: Record<MatchSize, string[]> = {
  5: ["2-1-1", "1-2-1", "2-2"],
  6: ["2-2-1", "3-1-1", "2-1-2"],
  7: ["2-3-1", "3-2-1", "2-2-2"],
  8: ["3-3-1", "2-3-2", "3-2-2"],
  9: ["3-3-2", "3-4-1", "4-3-1"],
  10: ["4-3-2", "3-4-2", "4-4-1"],
  11: ["4-4-2", "4-3-3", "3-5-2", "4-2-3-1"],
};

export const isSize = (n: unknown): n is MatchSize => SIZES.includes(n as MatchSize);

export type SlotRole = "K" | "DF" | "OS" | "FV";

export interface Slot {
  role: SlotRole;
  /** Kendi kale çizgisinden uzaklık (0..1, ~0.65 en önde). */
  fx: number;
  /** Sahanın eni boyunca (0..1). */
  fy: number;
}

export function validFormation(size: MatchSize, code: string | null | undefined): string {
  const list = FORMATIONS[size];
  return code && list.includes(code) ? code : list[0];
}

/** Motordaki buildForm ile aynı yerleşim. */
export function formationSlots(code: string): Slot[] {
  const lines = code.split("-").map(Number);
  const nl = lines.length;
  const slots: Slot[] = [{ role: "K", fx: 0.035, fy: 0.5 }];
  lines.forEach((k, li) => {
    const fx = nl === 1 ? 0.45 : 0.2 + li * (0.43 / (nl - 1));
    const sp = k === 1 ? 0 : k === 2 ? 0.4 : Math.min(0.33, 0.72 / (k - 1));
    const role: SlotRole = li === 0 ? "DF" : li === nl - 1 ? "FV" : "OS";
    for (let j = 0; j < k; j += 1) {
      const bump = k >= 3 && j > 0 && j < k - 1 ? 0.025 : 0;
      slots.push({ role, fx: fx + bump, fy: 0.5 + (j - (k - 1) / 2) * sp });
    }
  });
  return slots;
}

const GUEST_FIRST = ["Ali", "Veli", "Cem", "Eren", "Tolga", "Umut", "Barış", "Sinan", "Kaan", "Efe", "Alp"];

/** Kısa kadroyu tamamlayan misafir oyuncular (kararlı: takım kimliğinden). */
export function guestPlayers(team: Pick<EliteLeagueTeam, "id">, count: number): EliteLeaguePlayer[] {
  const out: EliteLeaguePlayer[] = [];
  for (let i = 0; i < count; i += 1) {
    const v = 60 + ((team.id * 7 + i * 13) % 7);
    const name = GUEST_FIRST[(team.id + i) % GUEST_FIRST.length];
    out.push({
      id: -(team.id * 100 + i + 1),
      name: `${name} (misafir)`,
      short: name,
      back: name.toLocaleUpperCase("tr-TR"),
      shirt: 30 + i,
      role: "FP",
      guest: true,
      attrs: { pace: v, shot: v - 2, pass: v, defense: v + 1, reflex: 60 },
      overall: v,
    });
  }
  return out;
}

/** Takımın seçilebilir tüm oyuncuları: kadro + gerekirse misafirler. */
export function squadFor(team: EliteLeagueTeam, size: MatchSize): EliteLeaguePlayer[] {
  const need = Math.max(0, size - team.players.length);
  return need ? [...team.players, ...guestPlayers(team, need)] : team.players;
}

/** Oyuncunun bir mevkideki gücü (kadro ekranında gösterilir, otomatik dizilişte kullanılır). */
export function slotRating(p: EliteLeaguePlayer, role: SlotRole): number {
  const a = p.attrs;
  switch (role) {
    case "K":
      return p.role === "GK" ? p.overall : Math.round(a.reflex * 0.5 + a.defense * 0.3 + 10);
    case "DF":
      return Math.round(a.defense * 0.6 + a.pace * 0.2 + a.pass * 0.2);
    case "OS":
      return Math.round(a.pass * 0.45 + a.pace * 0.2 + a.defense * 0.15 + a.shot * 0.2);
    case "FV":
      return Math.round(a.shot * 0.55 + a.pace * 0.35 + a.pass * 0.1);
  }
}

/**
 * Otomatik ilk 11: kaleci, sonra forvetler, savunma, orta saha — her mevkiye
 * kalanların en uygunu. Dönen dizi slot sırasındadır (motorun beklediği sıra).
 */
export function autoLineup(team: EliteLeagueTeam, size: MatchSize, formation: string): number[] {
  const slots = formationSlots(validFormation(size, formation));
  const pool = [...squadFor(team, size)];
  const ids: number[] = new Array(slots.length).fill(0);
  const take = (idx: number) => {
    const role = slots[idx].role;
    let best = 0;
    for (let i = 1; i < pool.length; i += 1) {
      const score = (p: EliteLeaguePlayer) => slotRating(p, role) + (role === "K" ? (p.role === "GK" ? 40 : 0) : p.role === "GK" ? -40 : 0) - (p.guest ? 15 : 0);
      if (score(pool[i]) > score(pool[best])) best = i;
    }
    ids[idx] = pool[best].id;
    pool.splice(best, 1);
  };
  const order: SlotRole[] = ["K", "FV", "DF", "OS"];
  for (const role of order) slots.forEach((s, i) => s.role === role && take(i));
  return ids;
}

/** Kayıtlı ilk 11 bu kadro ve formatla hâlâ geçerli mi. */
export function lineupValid(ids: unknown, team: EliteLeagueTeam, size: MatchSize): ids is number[] {
  if (!Array.isArray(ids) || ids.length !== size) return false;
  const known = new Set(squadFor(team, size).map((p) => p.id));
  return new Set(ids).size === ids.length && ids.every((id) => known.has(id));
}

/** Maça gönderilecek takım: ilk 11 slot sırasıyla başta, diziliş kodu ekli. */
export function teamForMatch(team: EliteLeagueTeam, size: MatchSize, formation: string, ids?: number[] | null): EliteLeagueTeam {
  const code = validFormation(size, formation);
  const lineup = ids && lineupValid(ids, team, size) ? ids : autoLineup(team, size, code);
  const byId = new Map(squadFor(team, size).map((p) => [p.id, p]));
  const starters = lineup.map((id) => byId.get(id)).filter((p): p is EliteLeaguePlayer => Boolean(p));
  // İlk 11'deki kaleci slotu GK rolüyle gider (motor ilk oyuncuyu kaleci yapar).
  const players = starters.map((p, i) => (i === 0 ? { ...p, role: "GK" as const } : { ...p, role: "FP" as const }));
  return { ...team, players, formation: code };
}

/** Kayıt anahtarı: takım + format. */
export const lineupKey = (teamId: number, size: MatchSize) => `${teamId}:${size}`;

export interface SavedLineup {
  formation: string;
  ids: number[];
}
