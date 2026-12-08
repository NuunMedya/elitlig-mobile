/**
 * FUTBOL GOLFÜ — bölüm tablosunun TS ikizi (Lig Yolu çerçevesi için).
 *
 * Oyunun kendisi `games/golf.js` (WebView, three.js ile 3B, topun arkasından
 * bakan kamera). Bölüm orada `levelSpec(n)` ile ÜRETİLİR; bu dosya AYNI
 * üreteci (aynı tohum, aynı rastgele çağrı sırası) taşır ki başlangıç penceresi
 * (goalSummary) ve harita oyun açılmadan bölümü anlatabilsin.
 * `npm run check:golf` iki tarafı 1..LEVEL_COUNT+20 bölümün hepsinde JSON
 * olarak karşılaştırır ve bir botla her deliğin par içinde oynanabildiğini
 * ölçer: birini değiştiren ötekini de değiştirmelidir.
 *
 * Bu dosya BAĞIMSIZDIR (yalnız tür içe aktarımı): denetim betiği onu node ile
 * doğrudan yükler.
 *
 * DÜNYA: birimler metre; x sağ, z ileri-geri, tee (0, 0). Yön açısı h için
 * ileri (sin h, −cos h), sağ (cos h, sin h): h = 0 → −z. Parkur `path`
 * çoklu çizgisidir; çim yarı genişliği `hw`, onun dışında 6 m uzun çim, daha
 * ötesi aut. Kale yolun sonunda, ağzı topun geldiği yöne bakar.
 *
 * GENİŞLETME: yeni bölüm = LEVEL_COUNT'u büyütmek (üreteç n'e bağlıdır,
 * mevcut bölümler DEĞİŞMEZ); yeni engel = UNLOCKS'a (ve JS'e) satır.
 */

import type { PuzzleGoalSummary } from "@/lib/puzzle/types";

export const LEVEL_COUNT = 150;

export type GolfPieceKey = "tepe" | "duvar" | "su" | "kum" | "agac" | "kayan";
export type GolfUnlockKey = GolfPieceKey | "viraj" | "ruzgar" | "ada";

export interface GolfUnlock {
  level: number;
  key: GolfUnlockKey;
  /** Parkura yerleştirilen parça mı (viraj, rüzgâr, ada değil). */
  piece: boolean;
  name: string;
  text: string;
}

/** Açılış takvimi — games/golf.js UNLOCKS ile birebir (sıra dahil). */
export const UNLOCKS: readonly GolfUnlock[] = [
  { level: 3, key: "tepe", piece: true, name: "TEPE", text: "Tepe: top yokuşta yavaşlar, inişte hızlanır, eğimde yana kayar." },
  { level: 6, key: "duvar", piece: true, name: "DUVAR", text: "Duvar: topun altına vur, aşırtarak üstünden geçir." },
  { level: 9, key: "su", piece: true, name: "GÖLET", text: "Gölet: suya düşen top 1 ceza şutuyla eski yerine döner." },
  { level: 12, key: "kum", piece: true, name: "KUM", text: "Kum havuzu: top sekmez, düştüğü yerde kalır." },
  { level: 15, key: "agac", piece: true, name: "AĞAÇLAR", text: "Ağaçlar: gövde topu geri sektirir, yapraklar yavaşlatır." },
  { level: 19, key: "viraj", piece: false, name: "VİRAJ", text: "Viraj: parkur kıvrılır. Topun yanına vur, falsoyla döndür." },
  { level: 24, key: "ruzgar", piece: false, name: "RÜZGÂR", text: "Rüzgâr: havadaki topu sürükler. Oka bak, nişanı kaydır." },
  { level: 30, key: "kayan", piece: true, name: "BARİYER", text: "Hareketli bariyer: sağa sola kayar, zamanlamanı ayarla." },
  { level: 38, key: "ada", piece: false, name: "ADA KALESİ", text: "Ada kalesi: kale suyla çevrili. Kısa ve havadan vur." },
];

export interface GolfZone {
  key: "park" | "mahalle" | "sahil" | "liman" | "kir" | "stadyum";
  name: string;
}

/** Mekânlar (20 bölümde bir) — games/golf.js ZONES ile birebir. */
export const ZONES: readonly GolfZone[] = [
  { key: "park", name: "Park" },
  { key: "mahalle", name: "Mahalle" },
  { key: "sahil", name: "Sahil" },
  { key: "liman", name: "Liman" },
  { key: "kir", name: "Kır" },
  { key: "stadyum", name: "Stadyum" },
];

const PIECES: readonly GolfPieceKey[] = ["tepe", "duvar", "su", "kum", "agac", "kayan"];
const ZONE_W: Record<GolfZone["key"], readonly number[]> = {
  park: [3, 1, 3, 2, 4, 1],
  mahalle: [2, 4, 1, 1, 2, 2],
  sahil: [3, 1, 3, 5, 1, 1],
  liman: [1, 3, 4, 1, 1, 4],
  kir: [5, 2, 2, 1, 3, 1],
  stadyum: [2, 3, 1, 2, 1, 4],
};
export const GREEN_R = 7;

export interface GolfHill {
  x: number;
  z: number;
  r: number;
  h: number;
}
export interface GolfWall {
  x: number;
  z: number;
  yaw: number;
  len: number;
  h: number;
}
export interface GolfPond {
  x: number;
  z: number;
  rx: number;
  rz: number;
  yaw: number;
  /** Ada kalesinde ortadaki karanın yarıçapı (0: düz gölet). */
  isl: number;
}
export interface GolfSand {
  x: number;
  z: number;
  rx: number;
  rz: number;
  yaw: number;
}
export interface GolfTree {
  x: number;
  z: number;
  r: number;
  h: number;
  c: number;
}
export interface GolfMover {
  x: number;
  z: number;
  yaw: number;
  w: number;
  h: number;
  amp: number;
  period: number;
  phase: number;
}

export interface GolfLevel {
  level: number;
  zone: GolfZone["key"];
  zoneName: string;
  night: boolean;
  par: number;
  maxShots: number;
  boss: boolean;
  breather: boolean;
  /** Rüzgâr hızı (m/sn) ve yönü (yön açısı). */
  wind: number;
  windDir: number;
  features: GolfUnlockKey[];
  /** Yol uzunluğu (m) ve çimin yarı genişliği. */
  len: number;
  hw: number;
  path: [number, number][];
  hills: GolfHill[];
  walls: GolfWall[];
  ponds: GolfPond[];
  sands: GolfSand[];
  trees: GolfTree[];
  movers: GolfMover[];
  goal: { x: number; z: number; yaw: number; w: number; h: number; d: number };
}

/** mulberry32 — games/core.js A.seeded ile aynı. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export const unlockOf = (level: number) => UNLOCKS.find((u) => u.level === level) ?? null;
const unlockLevel = (key: GolfUnlockKey) => UNLOCKS.find((u) => u.key === key)?.level ?? 1e9;

/** Yol üzerinde s metredeki nokta ve yön açısı — JS pointAt ile aynı. */
function pointAt(path: [number, number][], s: number) {
  let acc = 0;
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1];
    const [bx, bz] = path[i];
    const L = Math.hypot(bx - ax, bz - az);
    if (s <= acc + L || i === path.length - 1) {
      const u = L > 0 ? clamp((s - acc) / L, 0, 1) : 0;
      return { x: ax + (bx - ax) * u, z: az + (bz - az) * u, h: Math.atan2(bx - ax, -(bz - az)) };
    }
    acc += L;
  }
  return { x: 0, z: 0, h: 0 };
}

/** Bölüm üreteci — games/golf.js levelSpec(n) ile birebir. */
export function golfLevel(level: number): GolfLevel {
  const n = Math.max(1, Math.floor(level) || 1);
  const rnd = seeded(n * 7919 + 4241);
  const zi = Math.floor((n - 1) / 20) % ZONES.length;
  const zone = ZONES[zi];
  const night = zone.key === "stadyum" || n > 120;
  const d = Math.min(1, (n - 1) / 120);
  const boss = n % 10 === 0;
  const breather = !boss && n % 5 === 0;

  let par: number;
  if (n <= 2) par = 2;
  else {
    par = 2 + (n >= 8 ? 1 : 0) + (n >= 50 ? 1 : 0);
    const u0 = rnd();
    if (u0 < 0.22) par -= 1;
    else if (u0 > 0.78) par += 1;
    par = clamp(par, 2, 5);
  }
  if (breather) par = 2;
  if (boss) par = Math.min(6, par + 1);

  const pool: GolfPieceKey[] = [];
  const weights: number[] = [];
  const zw = ZONE_W[zone.key];
  for (let i = 0; i < PIECES.length; i++) {
    if (unlockLevel(PIECES[i]) <= n) {
      pool.push(PIECES[i]);
      weights.push(zw[i]);
    }
  }
  const intro = unlockOf(n);
  const forced = intro && intro.piece ? (intro.key as GolfPieceKey) : null;
  const features: GolfUnlockKey[] = [];
  const feat = (key: GolfUnlockKey) => {
    if (!features.includes(key)) features.push(key);
  };

  const legs = par - 1;
  const len = r2(legs * (44 + rnd() * 12 + d * 10) + (boss ? 8 : 0));
  const hw = r2(clamp(9.5 - d * 3 + (rnd() - 0.5) * 2, 5.5, 10.5));

  const nseg = Math.max(2, Math.round(len / 26));
  const segL = len / nseg;
  let bendSeg = -1;
  let bendAng = 0;
  const bendAt = unlockLevel("viraj");
  if (n >= bendAt && (n === bendAt || rnd() < 0.35 + d * 0.35)) {
    bendSeg = 1 + Math.floor(rnd() * (nseg - 1));
    bendAng = (rnd() < 0.5 ? -1 : 1) * (0.55 + rnd() * 0.4);
    feat("viraj");
  }
  let hdg = 0;
  let px = 0;
  let pz = 0;
  const path: [number, number][] = [[0, 0]];
  for (let i = 0; i < nseg; i++) {
    if (i === bendSeg) hdg += bendAng;
    else if (i > 0) hdg += (rnd() - 0.5) * 0.3;
    px += Math.sin(hdg) * segL;
    pz -= Math.cos(hdg) * segL;
    path.push([r2(px), r2(pz)]);
  }

  const hills: GolfHill[] = [];
  const walls: GolfWall[] = [];
  const ponds: GolfPond[] = [];
  const sands: GolfSand[] = [];
  const trees: GolfTree[] = [];
  const movers: GolfMover[] = [];

  const pick = (): GolfPieceKey => {
    let total = 0;
    for (const w of weights) total += w;
    let u = rnd() * total;
    for (let j = 0; j < pool.length; j++) {
      u -= weights[j];
      if (u < 0) return pool[j];
    }
    return pool[pool.length - 1];
  };

  const piece = (key: GolfPieceKey, s: number) => {
    feat(key);
    let P = pointAt(path, s);
    let rx = Math.cos(P.h);
    let rz = Math.sin(P.h);
    const fx = Math.sin(P.h);
    const fz = -Math.cos(P.h);
    let off: number;
    if (key === "tepe") {
      off = (rnd() - 0.5) * hw * 1.2;
      hills.push({ x: r2(P.x + rx * off), z: r2(P.z + rz * off), r: r2(7 + rnd() * 7), h: r2(1.2 + rnd() * (1.4 + d * 2)) });
    } else if (key === "duvar") {
      const L = r2(hw * 2 * (0.55 + rnd() * 0.4));
      off = (rnd() < 0.5 ? -1 : 1) * rnd() * (hw * 2 - L) * 0.5;
      walls.push({ x: r2(P.x + rx * off), z: r2(P.z + rz * off), yaw: r2(P.h), len: L, h: r2(0.9 + rnd() * (0.5 + d * 0.9)) });
    } else if (key === "su") {
      off = (rnd() - 0.5) * hw * 1.2;
      ponds.push({ x: r2(P.x + rx * off), z: r2(P.z + rz * off), rx: r2(4 + rnd() * (3 + d * 4)), rz: r2(3 + rnd() * (2 + d * 2)), yaw: r2(P.h), isl: 0 });
    } else if (key === "kum") {
      if (rnd() < 0.4) {
        P = pointAt(path, len - 5);
        rx = Math.cos(P.h);
        rz = Math.sin(P.h);
        off = (rnd() < 0.5 ? -1 : 1) * (GREEN_R + 0.5);
      } else off = (rnd() - 0.5) * hw * 1.4;
      sands.push({ x: r2(P.x + rx * off), z: r2(P.z + rz * off), rx: r2(2.5 + rnd() * 3), rz: r2(2 + rnd() * 2.5), yaw: r2(P.h) });
    } else if (key === "agac") {
      const cnt = 2 + Math.floor(rnd() * (2 + d * 3));
      for (let k = 0; k < cnt; k++) {
        off = (rnd() - 0.5) * hw * 2.2;
        const al = (rnd() - 0.5) * 10;
        trees.push({ x: r2(P.x + rx * off + fx * al), z: r2(P.z + rz * off + fz * al), r: r2(0.22 + rnd() * 0.12), h: r2(5 + rnd() * 3), c: r2(1.8 + rnd() * 1.2) });
      }
    } else {
      movers.push({ x: r2(P.x), z: r2(P.z), yaw: r2(P.h), w: 3.4, h: 1.5, amp: r2(hw * 0.7), period: r2(2.4 + rnd() * 1.6), phase: r2(rnd()) });
    }
  };

  let nObs = Math.max(1, Math.round(legs * (0.7 + d * 0.9)));
  if (n === 1 || !pool.length) nObs = 0;
  for (let k = 0; k < nObs; k++) {
    const key = k === 0 && forced ? forced : pick();
    let s = len * (0.2 + (0.62 * (k + 0.2 + rnd() * 0.6)) / nObs);
    if (key !== "tepe" && key !== "agac" && key !== "kum") s = Math.min(s, len - 13);
    piece(key, s);
  }
  if (forced && nObs === 0) piece(forced, len * 0.5);

  // virajın iç köşesine ağaçlar: kestirme riskli olsun
  if (bendSeg >= 0) {
    const C = path[bendSeg];
    const side = bendAng > 0 ? 1 : -1;
    const hb = pointAt(path, segL * bendSeg + 1).h;
    for (let k = 0; k < 3; k++) {
      const o2 = side * (hw + 1.5 + rnd() * 3);
      const a2 = 4 + k * 6 + rnd() * 3;
      trees.push({
        x: r2(C[0] + Math.cos(hb) * o2 + Math.sin(hb) * a2),
        z: r2(C[1] + Math.sin(hb) * o2 - Math.cos(hb) * a2),
        r: 0.3,
        h: r2(6 + rnd() * 2),
        c: r2(2.2 + rnd()),
      });
    }
  }

  const E = path[path.length - 1];
  const goal = { x: E[0], z: E[1], yaw: r2(hdg), w: 3, h: 1.6, d: 1.3 };

  const adaAt = unlockLevel("ada");
  if (n >= adaAt && !breather && (n === adaAt || rnd() < 0.1 + d * 0.12)) {
    ponds.push({ x: goal.x, z: goal.z, rx: GREEN_R + 6, rz: GREEN_R + 6, yaw: 0, isl: GREEN_R - 1.5 });
    feat("ada");
  }

  let wind = 0;
  let windDir = 0;
  const windAt = unlockLevel("ruzgar");
  if (n === windAt) {
    wind = 2.5;
    windDir = r2(Math.PI / 2);
  } else if (n > windAt && rnd() < 0.3 + d * 0.3 + (zone.key === "sahil" ? 0.25 : 0)) {
    wind = r2(1.2 + rnd() * (1.2 + d * 2.6));
    windDir = r2(rnd() * Math.PI * 2);
  }
  if (wind) feat("ruzgar");

  return {
    level: n,
    zone: zone.key,
    zoneName: zone.name,
    night,
    par,
    maxShots: par + 2,
    boss,
    breather,
    wind,
    windDir,
    features,
    len,
    hw,
    path,
    hills,
    walls,
    ponds,
    sands,
    trees,
    movers,
    goal,
  };
}

const FEATURE_ICONS: Record<GolfUnlockKey, string> = {
  tepe: "trending-up",
  duvar: "browsers",
  su: "water",
  kum: "ellipse",
  agac: "leaf",
  viraj: "return-up-forward",
  ruzgar: "flag",
  kayan: "swap-horizontal",
  ada: "boat",
};
const FEATURE_LABELS: Record<GolfUnlockKey, string> = {
  tepe: "Tepeler",
  duvar: "Duvar",
  su: "Gölet",
  kum: "Kum havuzu",
  agac: "Ağaçlar",
  viraj: "Viraj",
  ruzgar: "Rüzgâr",
  kayan: "Hareketli bariyer",
  ada: "Ada kalesi",
};

/** Başlangıç penceresi metni — JS goalText ile aynı. */
export const goalText = (s: GolfLevel) => `Par ${s.par} · en çok ${s.maxShots} şut`;

export function goalSummary(level: number): PuzzleGoalSummary {
  const s = golfLevel(level);
  const goals: PuzzleGoalSummary["goals"] = [{ icon: "football", label: `Topu kaleye sok · Par ${s.par} · ${Math.round(s.len)} m` }];
  for (const key of s.features) goals.push({ icon: FEATURE_ICONS[key], label: FEATURE_LABELS[key] });
  if (s.night) goals.push({ icon: "moon", label: "Gece parkuru" });
  return {
    limit: `${s.maxShots} şut`,
    goals,
    badge: s.boss ? "Kupa deliği" : s.breather ? "Nefes" : null,
    tip: unlockOf(s.level)?.text ?? null,
  };
}

/** Yıldız: par ve altı 3★, par+1 2★, par+2 1★ — JS starsFor ile aynı. */
export const starsFor = (shots: number, par: number): 0 | 1 | 2 | 3 => (shots <= par ? 3 : shots === par + 1 ? 2 : shots <= par + 2 ? 1 : 0);
