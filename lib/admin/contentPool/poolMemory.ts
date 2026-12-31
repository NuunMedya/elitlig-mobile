/**
 * HAVUZ HAFIZASI — bu telefonda hatırlananlar: son boy / stil / tasarım, sık
 * ve son kullanılan türler, "paylaşıldı" işaretleri. Saf birleştirme; depolama
 * components/admin/contentPool/usePoolMemory.ts içindedir. İşaretler cihaza
 * özeldir, ekip arasında ortak değildir.
 */

export type PoolFormat = "post" | "story" | "square";
export type PoolTheme = "gece" | "saha" | "neon" | "minimal";

export interface PoolMemory {
  format: PoolFormat;
  theme: PoolTheme;
  /** Tür → son seçilen tasarım ("result" → "golculer"). */
  templates: Record<string, string>;
  uses: Record<string, { n: number; at: number }>;
  shared: Record<string, number>;
  /** Bugün: ilin bütün ligleri mi, yalnız seçili lig mi. */
  allLeagues: boolean;
}

export const EMPTY_MEMORY: PoolMemory = { format: "post", theme: "gece", templates: {}, uses: {}, shared: {}, allLeagues: true };
const SHARED_DAYS = 45;
const SHARED_LIMIT = 400;
const DAY = 86400000;

const record = (raw: unknown): Record<string, unknown> => (raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {});

/** Depodan okunan veriyi süzer; bozuk alan varsayılana döner. */
export function cleanMemory(raw: unknown, now = Date.now()): PoolMemory {
  const r = record(raw);
  const shared = Object.entries(record(r.shared))
    .filter((e): e is [string, number] => typeof e[1] === "number" && now - e[1] < SHARED_DAYS * DAY)
    .sort((a, b) => b[1] - a[1])
    .slice(0, SHARED_LIMIT);
  const uses: PoolMemory["uses"] = {};
  for (const [id, value] of Object.entries(record(r.uses))) {
    const v = record(value);
    if (typeof v.n === "number" && typeof v.at === "number") uses[id] = { n: v.n, at: v.at };
  }
  return {
    format: r.format === "story" || r.format === "square" ? r.format : "post",
    theme: r.theme === "saha" || r.theme === "neon" || r.theme === "minimal" ? r.theme : "gece",
    templates: Object.fromEntries(Object.entries(record(r.templates)).filter((e): e is [string, string] => typeof e[1] === "string")),
    uses,
    shared: Object.fromEntries(shared),
    allLeagues: r.allLeagues !== false,
  };
}

export const markUsed = (m: PoolMemory, id: string, now = Date.now()): PoolMemory => ({ ...m, uses: { ...m.uses, [id]: { n: (m.uses[id]?.n ?? 0) + 1, at: now } } });

export function markShared(m: PoolMemory, key: string, on = true, now = Date.now()): PoolMemory {
  const shared = { ...m.shared };
  if (on) shared[key] = now;
  else delete shared[key];
  return { ...m, shared };
}

/** Şerit: en son kullanılan 2, ardından en sık kullanılanlar. */
export function frequentIds(m: PoolMemory, limit = 6): string[] {
  const all = Object.entries(m.uses);
  const recent = [...all].sort((a, b) => b[1].at - a[1].at).slice(0, 2).map(([id]) => id);
  const often = [...all].sort((a, b) => b[1].n - a[1].n || b[1].at - a[1].at).map(([id]) => id);
  return [...new Set([...recent, ...often])].slice(0, limit);
}
