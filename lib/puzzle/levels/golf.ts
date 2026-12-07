/**
 * FUTBOL GOLFÜ — bölüm tablosunun TS ikizi (Lig Yolu çerçevesi için).
 *
 * Oyunun kendisi `games/golf.js` (WebView, Canvas 2D, yandan görünüm). Bölüm
 * orada `levelSpec(n)` ile ÜRETİLİR; bu dosya AYNI üreteci (aynı tohum, aynı
 * rastgele çağrı sırası) taşır ki başlangıç penceresi (goalSummary) ve harita
 * oyun açılmadan bölümü anlatabilsin. `npm run check:golf` iki tarafı
 * 1..LEVEL_COUNT bölümlerinin hepsinde JSON olarak karşılaştırır ve bir botla
 * her deliğin par içinde oynanabildiğini ölçer: birini değiştiren ötekini de
 * değiştirmelidir.
 *
 * Bu dosya BAĞIMSIZDIR (yalnız tür içe aktarımı): denetim betiği onu node ile
 * doğrudan yükler.
 *
 * DÜNYA: birimler yaklaşık metre; y yukarı. Atış başı (tee) x=0, y=0'da.
 * Zemin bir çoklu çizgidir (`ground`), her parçasının bir malzemesi vardır
 * (`mats`). Kale delik yerindedir: ağzı sola bakar (topun geldiği yöne).
 *
 * GENİŞLETME: yeni bölüm = LEVEL_COUNT'u büyütmek (üreteç n'e bağlıdır,
 * mevcut bölümler DEĞİŞMEZ); yeni engel = UNLOCKS'a (ve JS'e) satır.
 */

import type { PuzzleGoalSummary } from "@/lib/puzzle/types";

export const LEVEL_COUNT = 150;

export type GolfPieceKey = "tepe" | "duvar" | "su" | "kum" | "cati" | "tente" | "kayan" | "tavan";
export type GolfUnlockKey = GolfPieceKey | "ruzgar";

export interface GolfUnlock {
  level: number;
  key: GolfUnlockKey;
  /** Parkur parçası mı (rüzgâr değil). */
  piece: boolean;
  name: string;
  text: string;
}

/** Açılış takvimi — games/golf.js UNLOCKS ile birebir (sıra dahil). */
export const UNLOCKS: readonly GolfUnlock[] = [
  { level: 3, key: "tepe", piece: true, name: "TEPE", text: "Tepe: top yokuşta yavaşlar, inişte hızlanır." },
  { level: 6, key: "duvar", piece: true, name: "DUVAR", text: "Duvar: üstünden aşırt ya da sektir." },
  { level: 9, key: "su", piece: true, name: "SU", text: "Su birikintisi: içine düşen top 1 ceza şutuyla eski yerine döner." },
  { level: 12, key: "kum", piece: true, name: "KUM", text: "Kum havuzu: top sekmez, düştüğü yerde kalır." },
  { level: 15, key: "cati", piece: true, name: "ÇATILAR", text: "Çatılar: binalar arasındaki boşluğa düşen top 1 ceza şutuyla döner." },
  { level: 19, key: "tente", piece: true, name: "TENTE", text: "Tente: üstüne düşen top yaylanıp ileri sıçrar." },
  { level: 24, key: "ruzgar", piece: false, name: "RÜZGÂR", text: "Rüzgâr: havadaki topu bayrağın yönünde sürükler." },
  { level: 30, key: "kayan", piece: true, name: "BARİYER", text: "Hareketli bariyer: inip kalkar, zamanlamanı ayarla." },
  { level: 38, key: "tavan", piece: true, name: "KÖPRÜ", text: "Köprü: yüksek top alta çarpar; alçaktan ya da üstünden geçir." },
];

export interface GolfZone {
  key: "mahalle" | "park" | "cati" | "liman" | "sahil" | "stadyum";
  name: string;
}

/** Parkur mekânları (her 20 bölümde bir) — JS ZONES ile aynı. */
export const ZONES: readonly GolfZone[] = [
  { key: "mahalle", name: "Mahalle Arası" },
  { key: "park", name: "Park" },
  { key: "cati", name: "Çatılar" },
  { key: "liman", name: "Liman" },
  { key: "sahil", name: "Sahil" },
  { key: "stadyum", name: "Stadyum" },
];

/** Mekâna göre parça ağırlıkları (sıra: PIECES). */
const PIECES: readonly GolfPieceKey[] = ["tepe", "duvar", "su", "kum", "cati", "tente", "kayan", "tavan"];
const ZONE_W: Record<GolfZone["key"], readonly number[]> = {
  mahalle: [2, 3, 1, 1, 2, 3, 1, 1],
  park: [4, 1, 3, 2, 1, 1, 1, 1],
  cati: [1, 2, 1, 1, 5, 2, 2, 1],
  liman: [1, 2, 3, 1, 2, 1, 4, 2],
  sahil: [2, 1, 3, 4, 1, 2, 1, 1],
  stadyum: [2, 3, 1, 1, 2, 2, 3, 3],
};

export type GolfMat = "grass" | "roof" | "side" | "void" | "bank" | "sand";

export interface GolfSolid {
  x: number;
  y: number;
  w: number;
  h: number;
  mat: "brick" | "concrete" | "facade";
}
export interface GolfWater {
  x: number;
  y: number;
  w: number;
  /** Su yüzeyi (top merkezi bunun altına inerse suya düştü). */
  top: number;
}
export interface GolfAwning {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}
export interface GolfMover {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Bariyerin yükselme payı: alt kenarı y … y+amp arasında gidip gelir. */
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
  /** Yatay rüzgâr ivmesi (birim/sn²; + sağa). */
  wind: number;
  /** Bu delikteki engeller (ilk görünüş sırasıyla; rüzgâr dahil). */
  features: GolfUnlockKey[];
  ground: [number, number][];
  mats: GolfMat[];
  solids: GolfSolid[];
  waters: GolfWater[];
  awnings: GolfAwning[];
  movers: GolfMover[];
  goal: { x: number; y: number; w: number; h: number };
  endX: number;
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
    const u = rnd();
    if (u < 0.22) par -= 1;
    else if (u > 0.78) par += 1;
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
  const forced: GolfPieceKey | null = intro && intro.piece ? (intro.key as GolfPieceKey) : null;

  const ground: [number, number][] = [[-10, 0]];
  const mats: GolfMat[] = [];
  const solids: GolfSolid[] = [];
  const waters: GolfWater[] = [];
  const awnings: GolfAwning[] = [];
  const movers: GolfMover[] = [];
  const features: GolfUnlockKey[] = [];
  let x = -10;
  let y = 0;
  let surf: GolfMat = "grass";
  const to = (nx: number, ny: number, mat: GolfMat) => {
    x = r2(nx);
    y = r2(ny);
    ground.push([x, y]);
    mats.push(mat);
  };
  const feat = (key: GolfUnlockKey) => {
    if (features.indexOf(key) < 0) features.push(key);
  };

  // Geri duvarı: atış başının solunda bina cephesi (top sola kaçmasın).
  solids.push({ x: -10.6, y: -2, w: 1.4, h: 22, mat: "facade" });
  to(3, 0, surf);

  const pick = (): GolfPieceKey => {
    let total = 0;
    for (const w of weights) total += w;
    let u = rnd() * total;
    for (let i = 0; i < pool.length; i++) {
      u -= weights[i];
      if (u < 0) return pool[i];
    }
    return pool[pool.length - 1];
  };

  const gap = () => {
    const w = 4.5 + rnd() * (2.5 + d * 4);
    const x0 = x;
    const y0 = y;
    to(x0, -40, "side");
    to(x0 + w, -40, "void");
    const y2 = clamp(y0 + (rnd() - 0.5) * 3, -2, 11);
    to(x0 + w, y2, "side");
    surf = "roof";
    to(x + 5 + rnd() * 3, y, surf);
  };

  const piece = (key: GolfPieceKey) => {
    feat(key === "cati" ? "cati" : key);
    if (key === "tepe") {
      const w = 8 + rnd() * 6;
      const h = 1.4 + rnd() * (1.6 + d * 1.5);
      const x0 = x;
      const y0 = y;
      for (let i = 1; i <= 6; i++) to(x0 + (w * i) / 6, y0 + h * Math.sin((Math.PI * i) / 6), surf);
      if (rnd() < 0.4) {
        const dy = clamp((rnd() < 0.5 ? -1 : 1) * (1 + rnd() * 2), -3 - y, 10 - y);
        const x1 = x;
        const y1 = y;
        for (let i = 1; i <= 4; i++) to(x1 + 2.5 * i, y1 + (dy * i) / 4, surf);
      }
    } else if (key === "duvar") {
      to(x + 2.5, y, surf);
      solids.push({ x, y, w: 0.8, h: r2(2.2 + rnd() * (1.6 + d * 1.6)), mat: "brick" });
      to(x + 3.8, y, surf);
    } else if (key === "su") {
      const w = 5 + rnd() * (3 + d * 4);
      const x0 = x;
      const y0 = y;
      to(x0 + 0.9, y0 - 1.7, "bank");
      to(x0 + w - 0.9, y0 - 1.7, "bank");
      to(x0 + w, y0, "bank");
      waters.push({ x: r2(x0 + 0.2), y: r2(y0 - 1.7), w: r2(w - 0.4), top: r2(y0 - 0.45) });
    } else if (key === "kum") {
      const w = 5 + rnd() * 4;
      const x0 = x;
      const y0 = y;
      to(x0 + 0.8, y0 - 0.6, "sand");
      to(x0 + w - 0.8, y0 - 0.6, "sand");
      to(x0 + w, y0, "sand");
    } else if (key === "cati") {
      if (surf !== "roof") {
        const dy = Math.min(2 + rnd() * (1.5 + d * 2), 11 - y);
        to(x, y + dy, "side");
        surf = "roof";
        to(x + 6 + rnd() * 5, y, surf);
        if (rnd() < 0.5 + d * 0.3) gap();
      } else if (rnd() < 0.6) gap();
      else {
        const ny = Math.max(y - (2 + rnd() * 3), -2);
        to(x, ny, "side");
        surf = "grass";
        to(x + 4, y, surf);
      }
    } else if (key === "tente") {
      const x0 = x;
      to(x0 + 9, y, surf);
      awnings.push({ x1: r2(x0 + 2), y1: r2(y + 3.6), x2: r2(x0 + 5.6), y2: r2(y + 2.5) });
    } else if (key === "kayan") {
      const x0 = x;
      to(x0 + 10, y, surf);
      movers.push({ x: r2(x0 + 4.6), y, w: 0.9, h: 3.4, amp: r2(3.2 + d * 0.8), period: r2(2.2 + rnd() * 1.4), phase: r2(rnd()) });
    } else {
      const w = 11 + rnd() * 4;
      const x0 = x;
      to(x0 + w, y, surf);
      solids.push({ x: r2(x0 + 1), y: r2(y + 3.4 + rnd() * 1.4), w: r2(w - 2), h: 1.1, mat: "concrete" });
    }
  };

  const legs = par - 1;
  let target = legs * (24 + rnd() * 8 + d * 6);
  if (boss) target += 6;
  let nObs = Math.max(1, Math.round(legs * (0.7 + d * 0.9)));
  if (n === 1) nObs = 0;
  if (!pool.length) nObs = 0;
  let placed = 0;
  while (x < target - 6) {
    if (placed < nObs) {
      piece(placed === 0 && forced ? forced : pick());
      placed++;
      to(x + 3 + rnd() * 3, y, surf);
    } else {
      to(x + Math.min(target - 6 - x + 0.5, 6 + rnd() * 6), y, surf);
    }
  }
  if (forced && placed === 0) {
    piece(forced);
    to(x + 3 + rnd() * 3, y, surf);
  }

  let wind = 0;
  const windAt = unlockLevel("ruzgar");
  if (n === windAt) wind = 1.5;
  else if (n > windAt && rnd() < 0.3 + d * 0.3 + (zone.key === "sahil" ? 0.25 : 0)) {
    wind = r2((rnd() < 0.5 ? -1 : 1) * (0.8 + rnd() * (1.2 + d * 2.2)));
  }
  if (wind) feat("ruzgar");

  to(x + 4, y, surf);
  const goal = { x: r2(x + 1), y, w: 1.8, h: 2.6 };
  to(goal.x + goal.w + 4.5, y, surf);
  // Kalenin arkası: yüksek cephe (aşan top geri döner).
  solids.push({ x: r2(goal.x + goal.w + 0.05), y: r2(y - 2), w: 4, h: 18, mat: "facade" });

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
    features,
    ground,
    mats,
    solids,
    waters,
    awnings,
    movers,
    goal,
    endX: x,
  };
}

const FEATURE_ICONS: Record<GolfUnlockKey, string> = {
  tepe: "trending-up",
  duvar: "browsers",
  su: "water",
  kum: "ellipse",
  cati: "business",
  tente: "umbrella",
  ruzgar: "flag",
  kayan: "swap-vertical",
  tavan: "remove",
};
const FEATURE_LABELS: Record<GolfUnlockKey, string> = {
  tepe: "Tepeler",
  duvar: "Duvar",
  su: "Su birikintisi",
  kum: "Kum havuzu",
  cati: "Çatılar ve boşluk",
  tente: "Yaylanan tente",
  ruzgar: "Rüzgâr",
  kayan: "Hareketli bariyer",
  tavan: "Köprü altı",
};

/** Başlangıç penceresi metni — JS goalText ile aynı. */
export const goalText = (s: GolfLevel) => `Par ${s.par} · en çok ${s.maxShots} şut`;

export function goalSummary(level: number): PuzzleGoalSummary {
  const s = golfLevel(level);
  const goals: PuzzleGoalSummary["goals"] = [{ icon: "football", label: `Topu kaleye sok · Par ${s.par}` }];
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
