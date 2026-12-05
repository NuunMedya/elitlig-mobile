import { get, post } from "../http";

/**
 * Online penaltı düellosu — elitlig-server routes/duels.js (/api/duels).
 *
 * İki üye karşılıklı seri penaltı atar: bir atış, bir kurtarış. Atıcı nişan +
 * vuruş türü + güç, kaleci uçacağı nokta seçer; ikisi birbirini görmeden seçer
 * ve sonucu SUNUCU hesaplar. Gerçek-zaman: sohbet soketinde `duel:update`
 * { duel } ve davet edilene `duel:invite` { duel } (lib/duel/useDuel.ts).
 *
 * DAVET YOLLARI: chat (sohbete kart), push (kullanıcı adıyla bulunan herhangi
 * bir üyeye bildirim), code
 * (6 haneli kod; elitlig://duello/KOD bağlantısı uygulamayı açar).
 */

export type DuelStatus = "pending" | "accepted" | "active" | "finished" | "cancelled" | "declined" | "expired";
export type DuelVia = "chat" | "push" | "code";
export type DuelGame = "penalti" | "eliteleague";
export type DuelOutcome = "goal" | "save" | "post" | "miss" | "timeout";
export type DuelShotType = "plase" | "sert" | "kasik";

export interface DuelPerson {
  user_id: number;
  name: string;
  avatar: string | null;
  team_name: string | null;
}

export interface DuelKick {
  i: number;
  shooter_id: number;
  keeper_id: number;
  outcome: DuelOutcome;
  tags: string[];
  shot: { type: DuelShotType; x: number; y: number; power: number } | null;
  keep: { x: number; y: number } | null;
  ball: { x: number; y: number; speed: number; curl: number; lob: boolean; flight: number } | null;
  dive: { x: number; y: number } | null;
  at: string | null;
}

export interface DuelTurn {
  index: number;
  shooter_id: number;
  keeper_id: number;
  my_role: "shoot" | "keep" | null;
  opens_at: string | null;
  deadline: string | null;
  submitted: { shooter: boolean; keeper: boolean };
  sudden: boolean;
}

export interface Duel {
  id: number;
  /** penalti: sunucu oynatır · eliteleague: maçı kurucunun telefonu oynatır (app/eliteleague.tsx). */
  game: DuelGame;
  /** ELITELEAGUE: kurucunun seçtiği kişi sayısı ve süre. */
  setup?: { size: number; minutes: number } | null;
  /** ELITELEAGUE: telefondan telefona bağlantı için STUN/TURN (yalnız taraflara, açık maçta). */
  ice_servers?: { urls: string | string[]; username?: string; credential?: string }[];
  status: DuelStatus;
  via: DuelVia;
  /** Yalnız bekleyen düelloda ve görme hakkı olana dolu. */
  code: string | null;
  host: DuelPerson;
  guest: DuelPerson | null;
  invited: DuelPerson | null;
  me: "host" | "guest" | null;
  can_accept: boolean;
  conversation_id: number | null;
  score: { host: number; guest: number };
  first_shooter_id: number | null;
  kicks: DuelKick[];
  turn: DuelTurn | null;
  ready: { host: boolean; guest: boolean };
  winner_user_id: number | null;
  end_reason: "score" | "draw" | "forfeit" | "abandoned" | "resign" | "expired" | "not_ready" | "declined" | "host_cancelled" | "guest_left" | "full_time" | null;
  expires_at: string | null;
  created_at: string | null;
  finished_at: string | null;
  rules: { kicks: number; turn_ms: number; result_ms: number };
  /** Her yazımda artar: soketten gelen eski durum yenisinin üstüne yazılmaz. */
  version: number;
  server_time: string;
}

export interface DuelCandidate extends DuelPerson {
  /** Kullanıcı adı (aramada @ad olarak gösterilir). */
  username: string | null;
  recent: boolean;
  teammate: boolean;
}

export const DUEL_CODE_LENGTH = 6;
/** Kodda karışan karakterler yok (0/O, 1/I/L). */
export const normalizeDuelCode = (raw: string) => String(raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, DUEL_CODE_LENGTH);
export const isDuelCode = (raw: string) => /^[A-HJKMNP-Z2-9]{6}$/.test(normalizeDuelCode(raw));

export const listDuels = () => get<{ incoming: Duel[]; active: Duel[]; recent: Duel[] }>("/api/duels");
export const getDuelCandidates = (q?: string) => get<{ items: DuelCandidate[] }>("/api/duels/candidates", q ? { q } : undefined);
export const createDuel = (body: { via: DuelVia; conversation_id?: number; user_id?: number; game?: DuelGame; setup?: { size: number; minutes: number } }) =>
  post<{ duel: Duel }>("/api/duels", body);
/** ELITELEAGUE: maç sonu skoru (yalnız kurucu, oynanan maçta bir kez). */
export const reportDuelResult = (id: number, score: { host: number; guest: number }) => post<{ duel: Duel }>(`/api/duels/${id}/result`, score);
export const joinDuelByCode = (code: string) => post<{ duel: Duel }>("/api/duels/join", { code: normalizeDuelCode(code) });
export const getDuel = (id: number) => get<{ duel: Duel }>(`/api/duels/${id}`);
export const acceptDuel = (id: number) => post<{ duel: Duel }>(`/api/duels/${id}/accept`);
export const declineDuel = (id: number) => post<{ duel: Duel }>(`/api/duels/${id}/decline`);
export const readyDuel = (id: number) => post<{ duel: Duel }>(`/api/duels/${id}/ready`);
export const leaveDuel = (id: number) => post<{ duel: Duel }>(`/api/duels/${id}/leave`);
export const sendDuelMove = (
  id: number,
  body: { kick: number; shot?: { type: DuelShotType; x: number; y: number; power: number }; keep?: { x: number; y: number } },
) => post<{ duel: Duel }>(`/api/duels/${id}/move`, body);

/** Paylaşım metni: kod + uygulamayı açan bağlantı. */
export function duelShareText(code: string, hostName?: string | null): string {
  return [
    `${hostName ? `${hostName} seni` : "Seni"} ElitLig'de penaltı düellosuna çağırıyor! ⚽🥅`,
    `Davet kodu: ${code}`,
    `Uygulamada aç: elitlig://duello/${code}`,
    "(Oyunlar ▸ Penaltı ▸ Arkadaşınla Oyna ▸ Kodla Katıl)",
  ].join("\n");
}

/** ELITELEAGUE arkadaş maçı paylaşım metni. */
export function eliteShareText(code: string, hostName?: string | null, setupText?: string): string {
  return [
    `${hostName ? `${hostName} seni` : "Seni"} ElitLig'de ELITELEAGUE maçına çağırıyor! ⚽🏟️${setupText ? ` (${setupText})` : ""}`,
    `Davet kodu: ${code}`,
    `Uygulamada aç: elitlig://duello/${code}`,
    "(Oyunlar ▸ ELITELEAGUE ▸ Arkadaşınla ▸ Koda katıl)",
  ].join("\n");
}

/** Bitmiş / kapanmış düello için kısa sonuç cümlesi (benim gözümden). */
export function duelResultText(duel: Duel, myId: number | null | undefined): string {
  const mineHost = duel.me === "host";
  const my = mineHost ? duel.score.host : duel.score.guest;
  const their = mineHost ? duel.score.guest : duel.score.host;
  switch (duel.status) {
    case "finished":
      if (!duel.winner_user_id) return `Berabere · ${my}–${their}`;
      return `${duel.winner_user_id === myId ? "Kazandın" : "Kaybettin"} · ${my}–${their}${duel.end_reason === "resign" ? " (pes)" : duel.end_reason === "forfeit" ? " (hükmen)" : ""}`;
    case "expired":
      return "Süresi doldu";
    case "declined":
      return "Reddedildi";
    case "cancelled":
      return "İptal edildi";
    case "accepted":
      return "Sahaya çıkılıyor";
    case "active":
      return `Oynanıyor · ${my}–${their}`;
    default:
      return "Rakip bekleniyor";
  }
}

export const opponentOf = (duel: Duel): DuelPerson | null => (duel.me === "host" ? duel.guest ?? duel.invited : duel.me === "guest" ? duel.host : duel.host);
