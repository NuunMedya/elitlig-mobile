import { isAssist, isGoal, isOwnGoal, isRedCard, isSubstitution, isYellowCard } from "./match";
import type { ApiMatchEvent } from "./types";

/**
 * MAÇ ANALİZİ — reji panelinin kaydettiği olaylardan türetilen istatistikler.
 *
 * VERİ KAYNAĞI: yalnız `mac_olaylari` (GET /maclar/:id?include=timeline ya da
 * canlı anlık görüntü). Reji panelinin yazdığı kodlar: gol türleri
 * (GOAL_RIGHT_FOOT, GOAL_LEFT_FOOT, GOAL_HEADER, GOAL_PENALTY, GOAL_FREEKICK,
 * GOAL_LONG_*, GOAL_OWN), YELLOW_CARD, RED_CARD, FOUL, INJURY, SUBSTITUTION,
 * SAVE, CHANCE_CREATED ("Tehlike"), CRITICAL_BLOCK, DUEL_WON, AERIAL_WON ve
 * ASSIST. Panel ŞUT, KORNER, OFSAYT ya da TOPLA OYNAMA kaydetmez; burada da
 * hiçbiri üretilmez.
 *
 * TÜRETİLEN (kayıttan hesaplanan, tahmin DEĞİL) büyüklükler:
 *   · Hücum hamlesi  = tehlike + gol. Baskı grafiği ve "baskı payı" bundan.
 *   · İsabetli şut   = atılan gol (k.k. hariç) + rakip kalecinin kurtarışı.
 *     Yalnız maçta en az bir kurtarış girilmişse gösterilir (aksi halde
 *     sadece goller sayılır ve rakam yanıltır).
 *   · Kurtarış oranı = kurtarış ÷ (kurtarış + yenen gol, k.k. hariç).
 *   · Gol dönüşümü   = gol ÷ hücum hamlesi.
 *
 * ASİST BİLEREK YOK: asist kaydı güvenilir bulunmadı (kullanıcı kararı);
 * oyuncu liderlerinde ve yeni grafiklerde kullanılmaz.
 */

export type Side = "home" | "away";

export interface Pair {
  home: number;
  away: number;
}

export type AKind =
  | "goal"
  | "ownGoal"
  | "chance"
  | "save"
  | "block"
  | "duel"
  | "aerial"
  | "foul"
  | "yellow"
  | "red"
  | "injury"
  | "sub";

export interface AEvent {
  id: number;
  kind: AKind;
  /** Olayı kaydedilen takım. */
  teamSide: Side;
  /** Golde skor yazılan taraf (k.k.'de rakip), diğerlerinde teamSide. */
  side: Side;
  minute: number | null;
  period: 1 | 2 | null;
  playerId: number | null;
  code: string;
}

const upper = (event: ApiMatchEvent) => String(event.olay_kodu ?? "").trim().toUpperCase();

const KIND_BY_CODE: Record<string, AKind> = {
  CHANCE_CREATED: "chance",
  CHANCE: "chance",
  FIRSAT: "chance",
  SAVE: "save",
  KURTARIS: "save",
  CRITICAL_BLOCK: "block",
  BLOCK: "block",
  DUEL_WON: "duel",
  DUEL: "duel",
  TACKLE: "duel",
  IKILI_MUCADELE: "duel",
  AERIAL_WON: "aerial",
  AERIAL: "aerial",
  AERIAL_DUEL: "aerial",
  HAVA_TOPU: "aerial",
  FOUL: "foul",
  FAUL: "foul",
  INJURY: "injury",
  SAKATLIK: "injury",
};

function classify(event: ApiMatchEvent): AKind | null {
  if (isGoal(event)) return "goal";
  if (isOwnGoal(event)) return "ownGoal";
  if (isYellowCard(event)) return "yellow";
  if (isRedCard(event)) return "red";
  if (isSubstitution(event)) return "sub";
  if (isAssist(event)) return null; // güvenilmez — yeni analizde yok
  return KIND_BY_CODE[upper(event)] ?? null;
}

const other = (side: Side): Side => (side === "home" ? "away" : "home");

export function normalizeEvents(
  events: ApiMatchEvent[],
  homeTeamId: number | null,
  awayTeamId: number | null,
): AEvent[] {
  const home = Number(homeTeamId);
  const away = Number(awayTeamId);
  const out: AEvent[] = [];
  for (const event of events) {
    const kind = classify(event);
    if (!kind) continue;
    const team = Number(event.takim_id);
    const teamSide: Side | null = team && team === home ? "home" : team && team === away ? "away" : null;
    if (!teamSide) continue;
    const minute = event.dakika != null && Number.isFinite(Number(event.dakika)) ? Number(event.dakika) : null;
    const period = Number(event.devre) === 1 ? 1 : Number(event.devre) === 2 ? 2 : null;
    out.push({
      id: event.id,
      kind,
      teamSide,
      side: kind === "ownGoal" ? other(teamSide) : teamSide,
      minute,
      period,
      playerId: event.oyuncu_id ? Number(event.oyuncu_id) : null,
      code: upper(event),
    });
  }
  return out.sort((a, b) => (a.minute ?? 0) - (b.minute ?? 0) || a.id - b.id);
}

/* ===================== TOPLAMLAR ===================== */

export interface Totals {
  goals: Pair; // k.k. dahil, skor yazılan tarafa
  ownGoals: Pair; // kendi kalesine atanlar — atan takıma
  chances: Pair;
  saves: Pair;
  blocks: Pair;
  duels: Pair;
  aerials: Pair;
  fouls: Pair;
  yellow: Pair;
  red: Pair;
  injuries: Pair;
  subs: Pair;
  /** Hücum hamlesi = tehlike + gol (k.k. hariç). */
  attacks: Pair;
}

const zero = (): Pair => ({ home: 0, away: 0 });
const emptyTotals = (): Totals => ({
  goals: zero(), ownGoals: zero(), chances: zero(), saves: zero(), blocks: zero(), duels: zero(),
  aerials: zero(), fouls: zero(), yellow: zero(), red: zero(), injuries: zero(), subs: zero(), attacks: zero(),
});

function addTo(totals: Totals, event: AEvent) {
  switch (event.kind) {
    case "goal":
      totals.goals[event.side] += 1;
      totals.attacks[event.side] += 1;
      break;
    case "ownGoal":
      totals.goals[event.side] += 1;
      totals.ownGoals[event.teamSide] += 1;
      break;
    case "chance": totals.chances[event.teamSide] += 1; totals.attacks[event.teamSide] += 1; break;
    case "save": totals.saves[event.teamSide] += 1; break;
    case "block": totals.blocks[event.teamSide] += 1; break;
    case "duel": totals.duels[event.teamSide] += 1; break;
    case "aerial": totals.aerials[event.teamSide] += 1; break;
    case "foul": totals.fouls[event.teamSide] += 1; break;
    case "yellow": totals.yellow[event.teamSide] += 1; break;
    case "red": totals.red[event.teamSide] += 1; break;
    case "injury": totals.injuries[event.teamSide] += 1; break;
    case "sub": totals.subs[event.teamSide] += 1; break;
  }
}

/* ===================== ÇIKTI ===================== */

export interface Bucket {
  from: number;
  to: number;
  home: number;
  away: number;
}

export interface Efficiency {
  /** İsabetli şut — yalnız kurtarış kaydı varsa. */
  shotsOnTarget: Pair | null;
  /** Gol ÷ hücum hamlesi (0–1); hamle yoksa null. */
  conversion: { home: number | null; away: number | null };
  /** Takımın KALECİSİ için: kurtarış, yenen gol, oran (0–1). */
  keeper: {
    side: Side;
    saves: number;
    conceded: number;
    rate: number | null;
  }[] | null;
}

export interface GoalTypeRow {
  key: string;
  label: string;
  home: number;
  away: number;
}

export interface LeaderRow {
  key: string;
  label: string;
  side: Side;
  count: number;
  /** Eşitlikte birden fazla oyuncu olabilir; adlar çağıranda çözülür. */
  playerIds: number[];
}

export interface Insight {
  key: string;
  label: string;
  value: string;
}

export interface MatchAnalysis {
  events: AEvent[];
  totals: Totals;
  /** Eksen: 0..axisMax dakika. */
  axisMax: number;
  bucketSize: number;
  buckets: Bucket[];
  /** Baskı grafiği için anlamlı mı (en az 3 hücum hamlesi, dakikalı). */
  hasPressure: boolean;
  /** Hücum hamlesi payı (0–1, ev sahibi); hamle yoksa null. */
  pressureShare: number | null;
  efficiency: Efficiency;
  halves: { first: Totals; second: Totals } | null;
  goalTypes: GoalTypeRow[];
  /** Skor farkı basamakları: [dakika, ev-dep]. */
  scoreSteps: { minute: number; diff: number; side: Side }[];
  leaders: LeaderRow[];
  insights: Insight[];
  /** Sıfırdan farklı herhangi bir analiz verisi var mı? */
  hasAny: boolean;
  /** Gol dışında panel kaydı (tehlike, kurtarış, faul...) var mı? */
  hasDetail: boolean;
}

const GOAL_TYPE_LABEL: [string, string][] = [
  ["GOAL_RIGHT_FOOT", "Sağ ayak"],
  ["GOAL_LEFT_FOOT", "Sol ayak"],
  ["GOAL_HEADER", "Kafa"],
  ["GOAL_PENALTY", "Penaltı"],
  ["PEN_GOAL", "Penaltı"],
  ["GOAL_FREEKICK", "Serbest vuruş"],
  ["GOAL_LONG_RIGHT", "Uzaktan (sağ)"],
  ["GOAL_LONG_LEFT", "Uzaktan (sol)"],
];

const LEADER_DEFS: { kind: AKind; key: string; label: string }[] = [
  { kind: "goal", key: "goal", label: "En çok gol" },
  { kind: "chance", key: "chance", label: "En çok tehlike" },
  { kind: "save", key: "save", label: "En çok kurtarış" },
  { kind: "block", key: "block", label: "Kritik müdahale" },
  { kind: "duel", key: "duel", label: "İkili mücadele" },
  { kind: "aerial", key: "aerial", label: "Hava topu" },
  { kind: "foul", key: "foul", label: "En çok faul" },
];

export function analyzeMatch(
  rawEvents: ApiMatchEvent[],
  homeTeamId: number | null,
  awayTeamId: number | null,
  homeName = "Ev sahibi",
  awayName = "Deplasman",
): MatchAnalysis {
  const events = normalizeEvents(rawEvents, homeTeamId, awayTeamId);
  const totals = emptyTotals();
  events.forEach((event) => addTo(totals, event));

  const nameOfSide = (side: Side) => (side === "home" ? homeName : awayName);
  const goalEvents = events.filter((event) => event.kind === "goal" || event.kind === "ownGoal");
  const hasDetail = events.some((event) => !["goal", "ownGoal", "sub"].includes(event.kind));

  /* — Eksen ve dilimler — */
  const maxMinute = events.reduce((max, event) => (event.minute != null ? Math.max(max, event.minute) : max), 0);
  const bucketSize = 10;
  const axisMax = Math.max(20, Math.ceil(maxMinute / bucketSize) * bucketSize);
  const buckets: Bucket[] = Array.from({ length: axisMax / bucketSize }, (_, index) => ({
    from: index * bucketSize,
    to: (index + 1) * bucketSize,
    home: 0,
    away: 0,
  }));
  let timedAttacks = 0;
  events.forEach((event) => {
    if (event.minute == null) return;
    if (event.kind !== "goal" && event.kind !== "chance") return;
    // 10. dakika 0–10 diliminin sonundadır; 0 dakikası ilk dilime düşer.
    const index = Math.min(buckets.length - 1, Math.max(0, Math.ceil(event.minute / bucketSize) - 1));
    buckets[index][event.side] += 1;
    timedAttacks += 1;
  });
  const attackTotal = totals.attacks.home + totals.attacks.away;

  /* — Verimlilik — */
  const totalSaves = totals.saves.home + totals.saves.away;
  const nonOwnGoals: Pair = {
    home: totals.goals.home - totals.ownGoals.away,
    away: totals.goals.away - totals.ownGoals.home,
  };
  const ratio = (a: number, b: number) => (b > 0 ? a / b : null);
  const efficiency: Efficiency = {
    shotsOnTarget:
      totalSaves > 0
        ? { home: nonOwnGoals.home + totals.saves.away, away: nonOwnGoals.away + totals.saves.home }
        : null,
    conversion: {
      home: ratio(nonOwnGoals.home, totals.attacks.home),
      away: ratio(nonOwnGoals.away, totals.attacks.away),
    },
    keeper:
      totalSaves > 0
        ? (["home", "away"] as Side[]).map((side) => {
            const saves = totals.saves[side];
            const conceded = nonOwnGoals[other(side)];
            return { side, saves, conceded, rate: ratio(saves, saves + conceded) };
          })
        : null,
  };

  /* — Devreler (yalnız devre bilgisi olan olaylar) — */
  const first = emptyTotals();
  const second = emptyTotals();
  let assigned = 0;
  events.forEach((event) => {
    if (event.period === 1) { addTo(first, event); assigned += 1; }
    else if (event.period === 2) { addTo(second, event); assigned += 1; }
  });
  const halves = assigned > 0 && events.some((event) => event.period === 2) ? { first, second } : null;

  /* — Gol türleri — */
  const typeMap = new Map<string, GoalTypeRow>();
  const bumpType = (key: string, label: string, side: Side) => {
    const row = typeMap.get(key) ?? { key, label, home: 0, away: 0 };
    row[side] += 1;
    typeMap.set(key, row);
  };
  goalEvents.forEach((event) => {
    if (event.kind === "ownGoal") return bumpType("own", "Kendi kalesine", event.side);
    const found = GOAL_TYPE_LABEL.find(([code]) => code === event.code);
    // Genel GOAL kodu tür söylemez; "Belirsiz" demek yerine hiç satır açmayız.
    if (found) bumpType(found[1], found[1], event.side);
  });
  const goalTypes = [...typeMap.values()];

  /* — Skor farkı — */
  const scoreSteps: MatchAnalysis["scoreSteps"] = [];
  let diff = 0;
  goalEvents.forEach((event) => {
    if (event.minute == null) return;
    diff += event.side === "home" ? 1 : -1;
    scoreSteps.push({ minute: event.minute, diff, side: event.side });
  });

  /* — Oyuncu liderleri (asist yok) — */
  const leaders: LeaderRow[] = [];
  LEADER_DEFS.forEach((def) => {
    const tally = new Map<number, { count: number; side: Side }>();
    events.forEach((event) => {
      if (event.kind !== def.kind || !event.playerId) return;
      const entry = tally.get(event.playerId) ?? { count: 0, side: event.teamSide };
      entry.count += 1;
      tally.set(event.playerId, entry);
    });
    if (!tally.size) return;
    const top = Math.max(...[...tally.values()].map((entry) => entry.count));
    const winners = [...tally.entries()].filter(([, entry]) => entry.count === top);
    // Eşitlik iki takıma yayılıyorsa tek bir lider seçilemez; satır atlanır.
    if (new Set(winners.map(([, entry]) => entry.side)).size > 1) return;
    leaders.push({
      key: def.key,
      label: def.label,
      side: winners[0][1].side,
      count: top,
      playerIds: winners.map(([id]) => id),
    });
  });

  /* — Öne çıkanlar — */
  const insights: Insight[] = [];
  const timedGoals = goalEvents.filter((event) => event.minute != null);
  if (timedGoals.length) {
    const firstGoal = timedGoals[0];
    insights.push({ key: "first", label: "İlk gol", value: `${firstGoal.minute}' · ${nameOfSide(firstGoal.side)}` });
    if (timedGoals.length > 1) {
      const last = timedGoals[timedGoals.length - 1];
      insights.push({ key: "last", label: "Son gol", value: `${last.minute}' · ${nameOfSide(last.side)}` });
    }
  }
  if (scoreSteps.length) {
    const finalDiff = scoreSteps[scoreSteps.length - 1].diff;
    if (finalDiff !== 0) {
      const winner: Side = finalDiff > 0 ? "home" : "away";
      const trailed = scoreSteps.some((step) => (winner === "home" ? step.diff < 0 : step.diff > 0));
      if (trailed) insights.push({ key: "comeback", label: "Geriden geldi", value: nameOfSide(winner) });
    }
    const leadChanges = scoreSteps.reduce((count, step, index) => {
      const prev = index ? scoreSteps[index - 1].diff : 0;
      return count + (prev !== 0 && step.diff !== 0 && Math.sign(prev) !== Math.sign(step.diff) ? 1 : 0);
    }, 0);
    if (leadChanges > 0) insights.push({ key: "swings", label: "Öne geçiş değişimi", value: String(leadChanges) });
  }
  if (timedAttacks >= 4) {
    const busiest = buckets.reduce((best, bucket) => (bucket.home + bucket.away > best.home + best.away ? bucket : best));
    if (busiest.home + busiest.away > 0) {
      insights.push({ key: "busy", label: "En hareketli dilim", value: `${busiest.from}–${busiest.to}. dk` });
    }
  }
  const firstCard = events.find((event) => (event.kind === "yellow" || event.kind === "red") && event.minute != null);
  if (firstCard) {
    insights.push({
      key: "card",
      label: firstCard.kind === "red" ? "İlk kart (kırmızı)" : "İlk kart",
      value: `${firstCard.minute}' · ${nameOfSide(firstCard.teamSide)}`,
    });
  }

  return {
    events,
    totals,
    axisMax,
    bucketSize,
    buckets,
    hasPressure: timedAttacks >= 3,
    pressureShare: attackTotal > 0 ? totals.attacks.home / attackTotal : null,
    efficiency,
    halves,
    goalTypes,
    scoreSteps,
    leaders,
    insights,
    hasAny: events.some((event) => event.kind !== "sub"),
    hasDetail,
  };
}
