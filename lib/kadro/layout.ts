/**
 * KADRO KURUCU — saha yerleşimi (saf mantık).
 *
 * WEB: pages/KadroBuilder.js (positionOptions, bandMap, getCoordinate). Aynı
 * kurallar: her mevkinin sahada sabit bir bandı (dikey %) ve yanal şeridi
 * vardır; aynı mevkiden birden çok oyuncu (STP, ORT, FOR) yanlara açılır,
 * çakışanlar hafifçe kaydırılır. Çıktı sahanın yüzdesidir (0–100), böylece
 * önizleme ve 1080 px'lik dışa aktarım aynı yerleşimi çizer.
 */

export interface KadroPosition {
  value: string;
  label: string;
  /** Sahadaki rozet metni. */
  short: string;
}

export const KADRO_POSITIONS: KadroPosition[] = [
  { value: "KL", label: "Kaleci", short: "KL" },
  { value: "STP", label: "Stoper", short: "STP" },
  { value: "SLB", label: "Sol bek", short: "SLB" },
  { value: "SGB", label: "Sağ bek", short: "SĞB" },
  { value: "ORT_L", label: "Sol orta saha", short: "SLO" },
  { value: "ORT", label: "Orta saha (merkez)", short: "MO" },
  { value: "ORT_R", label: "Sağ orta saha", short: "SĞO" },
  { value: "W_L", label: "Sol kanat", short: "SLK" },
  { value: "FOR", label: "Forvet (merkez)", short: "FV" },
  { value: "W_R", label: "Sağ kanat", short: "SĞK" },
];

export const KADRO_SIZE = 8;

export interface KadroEntry {
  /** Yuva sırası (0–7). */
  slot: number;
  name: string;
  team: string;
  image: string | null;
  position: string;
  playerId: number | null;
}

/** Son yuva varsayılan olarak forvettir; diğerleri mevki listesini sırayla izler. */
export function emptyEntry(slot: number): KadroEntry {
  const position = slot === KADRO_SIZE - 1 ? "FOR" : KADRO_POSITIONS[Math.min(slot, KADRO_POSITIONS.length - 1)].value;
  return { slot, name: "", team: "", image: null, position, playerId: null };
}

export const defaultEntries = (): KadroEntry[] => Array.from({ length: KADRO_SIZE }, (_, slot) => emptyEntry(slot));

export const positionShort = (value: string) => KADRO_POSITIONS.find((p) => p.value === value)?.short ?? value;
export const positionLabel = (value: string) => KADRO_POSITIONS.find((p) => p.value === value)?.label ?? value;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

const BAND: Record<string, number> = { KL: 70, STP: 56, SLB: 54, SGB: 54, ORT_L: 40, ORT: 35, ORT_R: 40, W_L: 23, FOR: 15, W_R: 23 };
const LATERAL: Record<string, number> = { KL: 0, STP: 0, SLB: -3, SGB: 3, ORT_L: -2.5, ORT: 0, ORT_R: 2.5, W_L: -2, FOR: 0, W_R: 2 };
const SPREAD = new Set(["STP", "ORT", "FOR"]);
const X_MIN = 16;
const X_MAX = 84;

const band = (pos = "") => BAND[pos] ?? 56;

function spreadOffsets(count: number): number[] {
  if (count === 1) return [0];
  if (count === 2) return [-1.2, 1.2];
  if (count === 3) return [-1.4, 0, 1.4];
  if (count === 4) return [-2.0, -0.7, 0.7, 2.0];
  return Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * 1.0);
}

function laneFor(entries: KadroEntry[], index: number): number {
  const entry = entries[index];
  const b = band(entry.position);
  const desired = LATERAL[entry.position] ?? 0;
  const siblings = entries.map((it, idx) => ({ idx, band: band(it.position), position: it.position })).filter((it) => it.band === b);
  const same = siblings.filter((s) => s.position === entry.position);
  const order = same.map((s) => s.idx).sort((a, c) => a - c).indexOf(index);
  let lane = desired;
  if (SPREAD.has(entry.position) && same.length > 1) lane = desired + (spreadOffsets(same.length)[order] ?? 0);

  const effective = siblings.map((s) => {
    const base = LATERAL[s.position] ?? 0;
    if (!SPREAD.has(s.position)) return base;
    const group = siblings.filter((x) => x.position === s.position);
    const ord = group.map((x) => x.idx).sort((a, c) => a - c).indexOf(s.idx);
    return base + (spreadOffsets(group.length)[ord] ?? 0);
  });
  const round = (v: number) => Math.round(v * 10) / 10;
  const key = round(lane);
  const clash = siblings
    .map((s, i) => ({ idx: s.idx, key: round(effective[i]) }))
    .filter((x) => x.key === key)
    .map((x) => x.idx)
    .sort((a, c) => a - c);
  if (clash.length > 1) lane += (clash.indexOf(index) - (clash.length - 1) / 2) * 0.25;
  return lane;
}

/** Yuvanın sahadaki merkezi (% cinsinden). */
export function kadroCoordinate(entries: KadroEntry[], index: number): { x: number; y: number } {
  const lane = laneFor(entries, index);
  return { x: clamp(50 + lane * 11, X_MIN, X_MAX), y: band(entries[index].position) };
}

/** "KARTALLAR FK MAÇ KADROSU" — takım seçilince kendiliğinden gelen başlık. */
export const autoTitle = (teamName?: string | null) => `${(teamName || "TAKIM").toLocaleUpperCase("tr-TR")} MAÇ KADROSU`;
