/**
 * GÖNDERİ METİNLERİ — her görselle gelen, düzenlenebilir hazır açıklama.
 *
 * Kural: yalnız eldeki veriden yazılır. Skoru olmayan maça skor, golcüsü
 * bilinmeyen maça golcü yazılmaz; boş alan satırıyla birlikte düşer. Etiketler
 * lig, il ve takım adlarından üretilir. Saf işlevler (check-content-pool).
 */

export interface PostMeta {
  league?: string | null;
  season?: string | null;
  city?: string | null;
}

export interface PostMatch {
  home: string;
  away: string;
  homeScore?: number | string | null;
  awayScore?: number | string | null;
  finished?: boolean;
  date?: string | null;
  time?: string | null;
  venue?: string | null;
}

export interface PostScorer {
  name: string;
  minute: number | null;
  ownGoal?: boolean;
}

const text = (value: unknown) => String(value ?? "").replace(/\s+/g, " ").trim();
const clock = (value: unknown) => (/^\d{2}:\d{2}/.test(text(value)) && text(value).slice(0, 5) !== "00:00" ? text(value).slice(0, 5) : "");
const hasScore = (m: PostMatch) => m.homeScore != null && m.awayScore != null && text(m.homeScore) !== "" && text(m.awayScore) !== "";

const dayParts = (value: unknown): Date | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(text(value));
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};
/** "31 Aralık Perşembe" */
export const postDay = (value: unknown) => {
  const date = dayParts(value);
  return date ? `${date.toLocaleDateString("tr-TR", { day: "numeric", month: "long" })} ${date.toLocaleDateString("tr-TR", { weekday: "long" })}` : "";
};

/** "Kurtuluş SK" → "#KurtuluşSK"; harf ve rakam dışındakiler atılır. */
export function hashtag(value: unknown): string {
  const words = text(value)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((word) => word.charAt(0).toLocaleUpperCase("tr-TR") + word.slice(1));
  const tag = words.join("");
  return /\p{L}/u.test(tag) && tag.length <= 40 ? `#${tag}` : "";
}

/** Etiket satırı: önce Elitlig, tekrarsız (büyük/küçük harf farkı sayılmaz). */
export function hashtags(...values: unknown[]): string {
  const seen = new Set<string>();
  return ["Elitlig", ...values]
    .map(hashtag)
    .filter((tag) => tag && !seen.has(tag.toLocaleLowerCase("tr-TR")) && seen.add(tag.toLocaleLowerCase("tr-TR")))
    .join(" ");
}

const compose = (...blocks: (string | string[] | null | undefined)[]) =>
  blocks
    .map((block) => (Array.isArray(block) ? block.filter(Boolean).join("\n") : block ?? ""))
    .filter((block) => block.trim())
    .join("\n\n");

const scopeLine = (meta: PostMeta) => [text(meta.league), text(meta.season)].filter(Boolean).join(" · ");

const scorerLine = (team: string, list: PostScorer[]) => {
  const groups = new Map<string, string[]>();
  for (const goal of list) {
    const name = text(goal.name);
    if (!name) continue;
    const key = goal.ownGoal ? `${name} (kk)` : name;
    groups.set(key, [...(groups.get(key) ?? []), goal.minute != null ? `${goal.minute}'` : ""]);
  }
  const people = [...groups].map(([name, minutes]) => [name, minutes.filter(Boolean).join(", ") || (minutes.length > 1 ? `(${minutes.length})` : "")].filter(Boolean).join(" "));
  return people.length ? `${text(team)}: ${people.join(", ")}` : "";
};

const pairing = (m: PostMatch) =>
  m.finished && hasScore(m) ? `${text(m.home)} ${text(m.homeScore)} – ${text(m.awayScore)} ${text(m.away)}` : `${text(m.home)} – ${text(m.away)}`;

/** Tek maç: oynanmadıysa maç günü, bittiyse sonuç. */
export function matchPost(m: PostMatch, meta: PostMeta = {}, scorers?: { home: PostScorer[]; away: PostScorer[] }): string {
  const where = [[postDay(m.date), clock(m.time)].filter(Boolean).join(", "), text(m.venue)].filter(Boolean).join(" · ");
  const tags = hashtags(meta.league, meta.city, m.home, m.away);
  if (m.finished) {
    const goals = scorers ? [scorerLine(m.home, scorers.home), scorerLine(m.away, scorers.away)].filter(Boolean) : [];
    return compose(["Maç sonucu", pairing(m)], goals.length ? ["Goller", ...goals] : null, [scopeLine(meta), where], tags);
  }
  return compose(["Maç günü", pairing(m)], [where, scopeLine(meta)], tags);
}

/** Bir günün / haftanın maçları tek gönderide. */
export function fixturesPost(title: string, matches: PostMatch[], meta: PostMeta = {}): string {
  if (!matches.length) return "";
  const done = matches.every((m) => m.finished);
  const rows = matches.map((m) => (m.finished ? pairing(m) : [clock(m.time), pairing(m), text(m.venue)].filter(Boolean).join(" · ")));
  return compose([[text(title), done ? "sonuçları" : "maç programı"].filter(Boolean).join(" "), scopeLine(meta)], rows, hashtags(meta.league, meta.city));
}

export function standingsPost(rows: { name: string; value: number }[], meta: PostMeta = {}): string {
  if (!rows.length) return "";
  return compose(["Puan durumu", scopeLine(meta)], rows.slice(0, 5).map((r, i) => `${i + 1}. ${text(r.name)}, ${r.value} puan`), hashtags(meta.league, meta.city, "Puan Durumu"));
}

export function rankingPost(label: string, unit: string, rows: { name: string; team?: string | null; value: string }[], meta: PostMeta = {}): string {
  if (!rows.length) return "";
  return compose([text(label), scopeLine(meta)], rows.map((r, i) => `${i + 1}. ${text(r.name)}${text(r.team) ? ` (${text(r.team)})` : ""}, ${text(r.value)} ${text(unit)}`), hashtags(meta.league, meta.city, label));
}

export function weeklyPost(week: string, honors: { label: string; name: string; team?: string | null }[], meta: PostMeta = {}): string {
  const rows = honors.filter((h) => text(h.name)).map((h) => `${text(h.label)}: ${text(h.name)}${text(h.team) && text(h.team) !== text(h.name) ? ` (${text(h.team)})` : ""}`);
  return rows.length ? compose([["Haftanın enleri", text(week)].filter(Boolean).join(" · "), scopeLine(meta)], rows, hashtags(meta.league, meta.city, "Haftanın Enleri")) : "";
}

/** Stüdyonun gönderdiği düz alanlardan (maç, oyuncu, takım) metin. Bilinmeyen tür yalnız adını ve etiketleri alır. */
export function studioPost(templateName: string, values: Record<string, string>): string {
  const v = (key: string) => text(values[key]);
  const meta = { league: v("match.league"), season: v("match.season"), city: v("match.city") };
  const people = [v("player.name"), v("player2.name")].filter(Boolean).join(" – ");
  const teams = [v("team.name"), v("team2.name")].filter(Boolean).join(" – ");
  const match = v("match.home.name") && v("match.away.name");
  const score = v("match.home.score") && v("match.away.score");
  const line = match ? (score ? `${v("match.home.name")} ${v("match.home.score")} – ${v("match.away.score")} ${v("match.away.name")}` : `${v("match.home.name")} – ${v("match.away.name")}`) : "";
  const where = match ? [[v("match.date"), clock(v("match.time"))].filter(Boolean).join(", "), v("match.venue")].filter(Boolean).join(" · ") : "";
  return compose([text(templateName), line, people && [people, v("player.team")].filter(Boolean).join(" · "), !match ? teams : ""].filter(Boolean) as string[], [where, scopeLine(meta)], hashtags(meta.league, meta.city, match ? v("match.home.name") : v("player.team") || v("team.name"), match ? v("match.away.name") : ""));
}

/** API maç kaydı → metin girdisi (yapısal; ApiMatch'e bağımlı değildir). */
export const postMatch = (m: {
  first_team_name: string;
  second_team_name: string;
  first_team_score?: number | string | null;
  second_team_score?: number | string | null;
  date?: string | null;
  time?: string | null;
  match_field?: string | null;
}): PostMatch => ({
  home: m.first_team_name,
  away: m.second_team_name,
  homeScore: m.first_team_score,
  awayScore: m.second_team_score,
  date: m.date,
  time: m.time,
  venue: m.match_field,
});
