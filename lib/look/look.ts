/**
 * TİPİM — oyuncunun kendi çizgi karakteri (yüz, saç, sakal…).
 *
 * Bu dosya BAĞIMSIZDIR (içe aktarım yok): parça kataloğu (LOOK_PARTS), tip
 * doğrulama/varsayılan ve çizim (lookSvg → SVG metni) burada. Aynı SVG
 * mobilde react-native-svg'nin SvgXml'i ile, web'de <img>/innerHTML ile,
 * oyunlarda (WebView canvas) data: URL'si ile çizilebilir. `npm run check:look`
 * her seçeneği çizip SVG'nin geçerli olduğunu denetler.
 *
 * Sunucu: elitlig-server services/look/catalog.js AYNI anahtar ve seçenek
 * kimliklerini taşır (PUT /api/look/me onlarla doğrular). Yeni seçenek =
 * iki tarafa da SONUNA eklenir; kimlik değişmez/silinmez (kayıtlı tipler bozulmasın).
 *
 * Çizim dili Penaltı/Golf karakterleriyle aynı: lacivert (#1B1648) kontur,
 * düz renk + tek gölge tonu, yanakta hafif al. Tuval 200×240; baş merkezi
 * x=100, göz çizgisi y=118.
 */

/* ───────────────────────────── katalog ───────────────────────────── */

export type LookOption = { id: string; label: string; color?: string };
export type LookPartKey =
  | "face"
  | "skin"
  | "hair"
  | "hairColor"
  | "brows"
  | "eyes"
  | "eyeColor"
  | "nose"
  | "mouth"
  | "beard"
  | "mustache"
  | "ears"
  | "mark";

export type Look = Record<LookPartKey, string>;

const o = (id: string, label: string, color?: string): LookOption => (color ? { id, label, color } : { id, label });

export const LOOK_PARTS: Record<LookPartKey, LookOption[]> = {
  face: [
    o("oval", "Oval"),
    o("yuvarlak", "Yuvarlak"),
    o("kare", "Kare"),
    o("uzun", "Uzun"),
    o("kalp", "Kalp"),
    o("elmas", "Elmas"),
    o("genis_cene", "Geniş çene"),
    o("sivri_cene", "Sivri çene"),
  ],
  skin: [
    o("t1", "Çok açık", "#FBE0CC"),
    o("t2", "Açık", "#F6C9A4"),
    o("t3", "Açık buğday", "#EDB98F"),
    o("t4", "Buğday", "#E0A27A"),
    o("t5", "Esmer", "#C98D63"),
    o("t6", "Koyu buğday", "#B07650"),
    o("t7", "Kumral esmer", "#8E5B3C"),
    o("t8", "Koyu", "#6E4429"),
    o("t9", "Çok koyu", "#553220"),
    o("t10", "Ebanoz", "#3E2418"),
  ],
  hair: [
    o("kel", "Kel"),
    o("kazima", "Kazıma"),
    o("kisa", "Kısa"),
    o("yan_ayrik", "Yandan ayrık"),
    o("geri_tarama", "Geriye tarama"),
    o("kirpi", "Kirpi"),
    o("kabarik", "Kabarık ön"),
    o("fade", "Fade"),
    o("mohawk", "Mohawk"),
    o("kivircik", "Kıvırcık kısa"),
    o("afro", "Afro"),
    o("bukle", "Bukle"),
    o("dalgali", "Dalgalı"),
    o("uzun", "Uzun düz"),
    o("kahkul", "Kâkül"),
    o("orta_duz", "Küt"),
    o("at_kuyrugu", "At kuyruğu"),
    o("topuz", "Topuz"),
    o("orgu", "Örgü"),
    o("rasta", "Rasta"),
    o("daginik", "Dağınık"),
    o("acilmis", "Açılmış"),
  ],
  hairColor: [
    o("siyah", "Siyah", "#1E1714"),
    o("koyu_kahve", "Koyu kahve", "#3B2416"),
    o("kahve", "Kahve", "#5C3A21"),
    o("kestane", "Kestane", "#7A3E1E"),
    o("acik_kahve", "Açık kahve", "#9A6A3A"),
    o("sari", "Sarı", "#E0AE48"),
    o("platin", "Platin", "#EFE2B8"),
    o("kizil", "Kızıl", "#B5481E"),
    o("kir", "Kır", "#8E8E95"),
    o("beyaz", "Beyaz", "#E6E6EA"),
  ],
  brows: [
    o("duz", "Düz"),
    o("kemerli", "Kemerli"),
    o("kalin", "Kalın"),
    o("ince", "İnce"),
    o("catik", "Çatık"),
    o("yuvarlak", "Yuvarlak"),
    o("kalkik", "Kalkık"),
    o("gur", "Gür"),
  ],
  eyes: [
    o("yuvarlak", "Yuvarlak"),
    o("badem", "Badem"),
    o("cekik", "Çekik"),
    o("iri", "İri"),
    o("kucuk", "Küçük"),
    o("uykulu", "Uykulu"),
    o("keskin", "Keskin"),
    o("mutlu", "Gülen"),
    o("kirpikli", "Kirpikli"),
    o("yorgun", "Alt çizgili"),
  ],
  eyeColor: [
    o("kahve", "Kahve", "#6B4226"),
    o("koyu", "Koyu kahve", "#2E1C12"),
    o("ela", "Ela", "#8A6A2E"),
    o("yesil", "Yeşil", "#3E8E5A"),
    o("mavi", "Mavi", "#3F7FD0"),
    o("gri", "Gri", "#7D8A96"),
    o("siyah", "Siyah", "#15110E"),
  ],
  nose: [
    o("dugme", "Düğme"),
    o("yuvarlak", "Yuvarlak"),
    o("uzun", "Uzun"),
    o("kemerli", "Kemerli"),
    o("genis", "Geniş"),
    o("sivri", "Sivri"),
    o("kalkik", "Kalkık"),
    o("kose", "Köşeli"),
  ],
  mouth: [
    o("gulumseme", "Gülümseme"),
    o("kahkaha", "Kahkaha"),
    o("duz", "Düz"),
    o("sirit", "Yan gülüş"),
    o("saskin", "Şaşkın"),
    o("dolgun", "Dolgun dudak"),
    o("ince", "İnce dudak"),
    o("kararli", "Kararlı"),
    o("disli", "Dişli sırıtış"),
    o("dil", "Dil çıkarma"),
  ],
  beard: [
    o("yok", "Yok"),
    o("kirli", "Kirli sakal"),
    o("keci", "Keçi sakal"),
    o("cene", "Çene sakalı"),
    o("kisa", "Kısa sakal"),
    o("dolgun", "Dolgun sakal"),
    o("uzun", "Uzun sakal"),
    o("favori", "Favori"),
    o("cember", "Çember"),
  ],
  mustache: [
    o("yok", "Yok"),
    o("ince", "İnce"),
    o("dolgun", "Dolgun"),
    o("pala", "Pala"),
    o("kalem", "Kalem"),
    o("at_nali", "At nalı"),
    o("kirli", "Kirli"),
    o("firca", "Fırça"),
  ],
  ears: [o("normal", "Normal"), o("kucuk", "Küçük"), o("buyuk", "Büyük"), o("kepce", "Kepçe")],
  mark: [
    o("yok", "Yok"),
    o("cil", "Çil"),
    o("ben", "Ben"),
    o("ben_yanak", "Yanakta ben"),
    o("kas_yarasi", "Kaş yarası"),
    o("yanak_yarasi", "Yanak yarası"),
    o("gamze", "Gamze"),
    o("al_yanak", "Al yanak"),
  ],
};

/** Düzenleyicide sekme sırası ve başlıkları. */
export const LOOK_TABS: { key: LookPartKey; title: string }[] = [
  { key: "face", title: "Yüz" },
  { key: "skin", title: "Ten" },
  { key: "hair", title: "Saç" },
  { key: "hairColor", title: "Saç rengi" },
  { key: "brows", title: "Kaş" },
  { key: "eyes", title: "Göz" },
  { key: "eyeColor", title: "Göz rengi" },
  { key: "nose", title: "Burun" },
  { key: "mouth", title: "Ağız" },
  { key: "beard", title: "Sakal" },
  { key: "mustache", title: "Bıyık" },
  { key: "ears", title: "Kulak" },
  { key: "mark", title: "Ayrıntı" },
];

export const LOOK_KEYS = Object.keys(LOOK_PARTS) as LookPartKey[];

/** Renk seçenekleri (sekmede yuvarlak renk düğmesi olarak gösterilir). */
export const isColorPart = (key: LookPartKey) => key === "skin" || key === "hairColor" || key === "eyeColor";

function hashStr(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Tohumdan belirlenimci rastgele tip (ilk açılış ve "Rastgele" düğmesi). */
export function randomLook(seed: string | number): Look {
  let s = hashStr(String(seed)) || 1;
  const rnd = () => {
    s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909);
    s >>>= 0;
    return (s % 100000) / 100000;
  };
  const pick = (key: LookPartKey, weights?: number[]) => {
    const list = LOOK_PARTS[key];
    if (!weights) return list[Math.floor(rnd() * list.length)].id;
    const total = weights.reduce((a, b) => a + b, 0);
    let r = rnd() * total;
    for (let i = 0; i < list.length; i++) {
      r -= weights[i] ?? 0;
      if (r <= 0) return list[i].id;
    }
    return list[0].id;
  };
  const look = {} as Look;
  for (const key of LOOK_KEYS) look[key] = pick(key);
  // doğal görünen dağılım: çoğu tip sakalsız/bıyıksız, ayrıntısız, normal kulaklı
  look.beard = pick("beard", [14, 2.5, 1, 1, 1.5, 1, 0.3, 0.6, 0.8]);
  look.mustache = look.beard === "yok" || look.beard === "kirli" ? pick("mustache", [8, 1, 1, 0.3, 0.3, 0.3, 0.6, 0.3]) : pick("mustache", [3, 1, 2, 0.5, 0.5, 1, 0.6, 1]);
  look.ears = pick("ears", [6, 2, 1.5, 0.6]);
  look.mark = pick("mark", [5, 1, 1, 0.6, 0.4, 0.3, 0.8, 1]);
  look.hairColor = pick("hairColor", [4, 4, 3, 1.5, 1.5, 1, 0.4, 0.6, 0.4, 0.2]);
  look.eyeColor = pick("eyeColor", [4, 3, 2, 1, 1, 0.6, 1]);
  return look;
}

export const DEFAULT_LOOK: Look = {
  face: "oval",
  skin: "t3",
  hair: "kisa",
  hairColor: "koyu_kahve",
  brows: "duz",
  eyes: "yuvarlak",
  eyeColor: "kahve",
  nose: "dugme",
  mouth: "gulumseme",
  beard: "yok",
  mustache: "yok",
  ears: "normal",
  mark: "yok",
};

/** Bilinmeyen/eksik alanları varsayılanla doldurur (eski kayıt, yeni sürüm). */
export function normalizeLook(raw: unknown): Look {
  const src = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out = { ...DEFAULT_LOOK };
  for (const key of LOOK_KEYS) {
    const v = src[key];
    if (typeof v === "string" && LOOK_PARTS[key].some((x) => x.id === v)) out[key] = v;
  }
  return out;
}

/* ───────────────────────────── çizim ───────────────────────────── */

const NAVY = "#1B1648";
const LW = 2.6; // ana kontur
const FW = 2.1; // yüz çizgileri

type FaceGeo = { tw: number; cw: number; jw: number; jy: number; cy: number; cr: number };
const TOP = 44;
const EYE_Y = 118;
const BROW_Y = 101;
const NOSE_Y = 139;
const MOUTH_Y = 158;

const FACES: Record<string, FaceGeo> = {
  oval: { tw: 46, cw: 50, jw: 36, jy: 160, cy: 183, cr: 10 },
  yuvarlak: { tw: 50, cw: 56, jw: 44, jy: 160, cy: 181, cr: 18 },
  kare: { tw: 49, cw: 51, jw: 47, jy: 167, cy: 183, cr: 24 },
  uzun: { tw: 43, cw: 46, jw: 34, jy: 168, cy: 191, cr: 12 },
  kalp: { tw: 53, cw: 52, jw: 30, jy: 160, cy: 183, cr: 6 },
  elmas: { tw: 40, cw: 55, jw: 32, jy: 160, cy: 185, cr: 6 },
  genis_cene: { tw: 43, cw: 51, jw: 50, jy: 165, cy: 183, cr: 26 },
  sivri_cene: { tw: 48, cw: 51, jw: 39, jy: 156, cy: 188, cr: 3 },
};

/* renk yardımcıları */
function hexRgb(h: string) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbHex(r: number, g: number, b: number) {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return "#" + c(r) + c(g) + c(b);
}
function mix(a: string, b: string, t: number) {
  const x = hexRgb(a), y = hexRgb(b);
  return rgbHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
}
function lum(h: string) {
  const [r, g, b] = hexRgb(h);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}
const colorOf = (key: LookPartKey, id: string) => LOOK_PARTS[key].find((x) => x.id === id)?.color ?? LOOK_PARTS[key][0].color ?? "#000000";

const f = (n: number) => (Math.round(n * 10) / 10).toString();

/** Yüz çevresi: sağ yarı kübik parçalarla, sol yarı ayna. */
function facePath(g: FaceGeo) {
  const R = (x: number) => 100 + x;
  const L = (x: number) => 100 - x;
  const T = TOP;
  const segR: number[][] = [
    // [c1x, c1y, c2x, c2y, x, y] — x'ler merkezden uzaklık
    [g.tw * 0.62, T, g.tw, T + 14, g.tw, 84],
    [g.tw, 97, g.cw, 100, g.cw, 116],
    [g.cw, 136, g.jw + 6, g.jy - 14, g.jw, g.jy],
    [g.jw - 3, g.jy + (g.cy - g.jy) * 0.65, g.cr + (g.jw - g.cr) * 0.35, g.cy, g.cr, g.cy],
  ];
  let d = `M100 ${T}`;
  for (const s of segR) d += ` C${f(R(s[0]))} ${f(s[1])} ${f(R(s[2]))} ${f(s[3])} ${f(R(s[4]))} ${f(s[5])}`;
  d += ` L${f(L(g.cr))} ${f(g.cy)}`;
  // sol yarı: aynı parçalar ters sırada
  const pts: number[][] = [[0, T], ...segR.map((s) => [s[4], s[5]])];
  for (let i = segR.length - 1; i >= 0; i--) {
    const s = segR[i];
    const end = pts[i];
    d += ` C${f(L(s[2]))} ${f(s[3])} ${f(L(s[0]))} ${f(s[1])} ${f(L(end[0]))} ${f(end[1])}`;
  }
  return d + " Z";
}

/* ── kulak ── */
function ears(g: FaceGeo, kind: string, skin: string, shade: string) {
  const size = kind === "kucuk" ? 0.75 : kind === "buyuk" ? 1.22 : kind === "kepce" ? 1.12 : 1;
  const tilt = kind === "kepce" ? 22 : 6;
  const rx = 7.5 * size, ry = 11.5 * size;
  const one = (s: number) => {
    const cx = 100 + s * (g.cw - 2 + rx * 0.45), cy = 121;
    return `<g transform="translate(${f(cx)} ${cy}) rotate(${s * tilt}) scale(${s} 1)">` +
      `<ellipse cx="0" cy="0" rx="${f(rx)}" ry="${f(ry)}" fill="${skin}" stroke="${NAVY}" stroke-width="${LW}"/>` +
      `<path d="M${f(-rx * 0.25)} ${f(-ry * 0.55)} Q${f(rx * 0.55)} ${f(-ry * 0.4)} ${f(rx * 0.35)} ${f(ry * 0.2)} Q${f(rx * 0.1)} ${f(ry * 0.55)} ${f(-rx * 0.2)} ${f(ry * 0.45)}" fill="none" stroke="${shade}" stroke-width="${FW}" stroke-linecap="round"/>` +
      `</g>`;
  };
  return one(-1) + one(1);
}

/* ── saç ── */
type HairCtx = { g: FaceGeo; col: string; dark: string; light: string; id: string };

/** Kafatası şapkası: dış kenar (th kalınlık) + saç çizgisi (iç kenar). */
function cap(g: FaceGeo, th: number, sideY: number, hairline: string) {
  const T = TOP;
  const w = g.tw + th * 0.7;
  const outer = `M${f(100 - w)} ${sideY} C${f(100 - w - 1)} ${f(T + 6 - th * 0.4)} ${f(100 - w * 0.55)} ${f(T - th)} 100 ${f(T - th)} C${f(100 + w * 0.55)} ${f(T - th)} ${f(100 + w + 1)} ${f(T + 6 - th * 0.4)} ${f(100 + w)} ${sideY}`;
  return outer + " " + hairline + " Z";
}
/** Saç çizgisi türleri (sağdan sola gider; cap'in dış kenarı sağda biter). */
function hl(g: FaceGeo, kind: string, sideY: number) {
  const r = 100 + g.tw - 1, l = 100 - g.tw + 1, T = TOP;
  switch (kind) {
    case "high":
      return `L${f(r)} ${sideY} C${f(r - 2)} ${f(T + 12)} ${f(100 + 22)} ${f(T + 12)} 100 ${f(T + 14)} C${f(100 - 22)} ${f(T + 12)} ${f(l + 2)} ${f(T + 12)} ${f(l)} ${sideY}`;
    case "part": // yandan ayrık: sağda alçak, solda yüksek, sol üçte birde ayrım
      return `L${f(r)} ${sideY} C${f(r - 4)} ${f(T + 34)} ${f(100 + 8)} ${f(T + 30)} ${f(100 - 18)} ${f(T + 18)} L${f(100 - 22)} ${f(T + 14)} C${f(l + 6)} ${f(T + 18)} ${f(l + 1)} ${f(T + 26)} ${f(l)} ${sideY}`;
    case "fringe": // kâkül: alçak, dişli
      return `L${f(r)} ${sideY} L${f(r - 2)} ${f(T + 38)} L${f(100 + 26)} ${f(T + 34)} L${f(100 + 16)} ${f(T + 40)} L${f(100 + 4)} ${f(T + 35)} L${f(100 - 8)} ${f(T + 41)} L${f(100 - 20)} ${f(T + 35)} L${f(100 - 30)} ${f(T + 40)} L${f(l + 2)} ${f(T + 36)} L${f(l)} ${sideY}`;
    case "center": // ortadan ayrık
      return `L${f(r)} ${sideY} C${f(r - 6)} ${f(T + 30)} ${f(100 + 14)} ${f(T + 22)} 100 ${f(T + 10)} C${f(100 - 14)} ${f(T + 22)} ${f(l + 6)} ${f(T + 30)} ${f(l)} ${sideY}`;
    case "sweep": // tek yana yatık perçem
      return `L${f(r)} ${sideY} C${f(r - 3)} ${f(T + 26)} ${f(100 + 18)} ${f(T + 36)} ${f(100 - 6)} ${f(T + 34)} C${f(100 - 24)} ${f(T + 32)} ${f(l + 4)} ${f(T + 26)} ${f(l)} ${sideY}`;
    default: // round
      return `L${f(r)} ${sideY} C${f(r - 3)} ${f(T + 22)} ${f(100 + 20)} ${f(T + 20)} 100 ${f(T + 22)} C${f(100 - 20)} ${f(T + 20)} ${f(l + 3)} ${f(T + 22)} ${f(l)} ${sideY}`;
  }
}
const hairPath = (d: string, c: HairCtx, extra = "") => `<path d="${d}" fill="${c.col}" stroke="${NAVY}" stroke-width="${LW}" stroke-linejoin="round" ${extra}/>`;
const shine = (c: HairCtx, d: string, w = 3) => `<path d="${d}" fill="none" stroke="${c.light}" stroke-width="${w}" stroke-linecap="round" opacity="0.75"/>`;

/** Kıvırcık kenar: (x1,y1)→(x2,y2) yayı boyunca tümsekler. */
function bumps(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n: number, amp: number) {
  let d = "";
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    const x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry;
    if (i === 0) d += `M${f(x)} ${f(y)}`;
    else {
      const am = a - (a1 - a0) / n / 2;
      const qx = cx + Math.cos(am) * (rx + amp), qy = cy + Math.sin(am) * (ry + amp);
      d += ` Q${f(qx)} ${f(qy)} ${f(x)} ${f(y)}`;
    }
  }
  return d;
}

function hairBack(id: string, c: HairCtx) {
  const g = c.g;
  const W = g.tw + 8;
  switch (id) {
    case "afro":
      return hairPath(bumps(100, 96, 70, 64, Math.PI * 0.82, Math.PI * 2.18, 16, 7) + " Z", c);
    case "bukle":
      return hairPath(bumps(100, 104, W + 10, 70, Math.PI * 0.62, Math.PI * 2.38, 15, 6) + " Z", c);
    case "dalgali":
      return hairPath(`M${f(100 - W - 4)} 92 C${f(100 - W - 10)} 130 ${f(100 - W + 2)} 150 ${f(100 - W - 6)} 172 Q${f(100 - W + 6)} 178 ${f(100 - W + 10)} 166 L${f(100 + W - 10)} 166 Q${f(100 + W - 6)} 178 ${f(100 + W + 6)} 172 C${f(100 + W - 2)} 150 ${f(100 + W + 10)} 130 ${f(100 + W + 4)} 92 Z`, c);
    case "uzun":
      return hairPath(`M${f(100 - W - 2)} 86 C${f(100 - W - 6)} 140 ${f(100 - W - 6)} 190 ${f(100 - W - 2)} 222 L${f(100 - W + 16)} 222 L${f(100 - W + 16)} 150 L${f(100 + W - 16)} 150 L${f(100 + W - 16)} 222 L${f(100 + W + 2)} 222 C${f(100 + W + 6)} 190 ${f(100 + W + 6)} 140 ${f(100 + W + 2)} 86 Z`, c) +
        shine(c, `M${f(100 - W + 2)} 120 L${f(100 - W + 2)} 200`, 2.2);
    case "orta_duz":
      return hairPath(`M${f(100 - W - 2)} 86 C${f(100 - W - 5)} 120 ${f(100 - W - 4)} 150 ${f(100 - W)} 168 L${f(100 - W + 18)} 168 L${f(100 + W - 18)} 168 L${f(100 + W)} 168 C${f(100 + W + 4)} 150 ${f(100 + W + 5)} 120 ${f(100 + W + 2)} 86 Z`, c);
    case "at_kuyrugu":
      return hairPath(`M${f(100 + W - 6)} 70 C${f(100 + W + 22)} 80 ${f(100 + W + 18)} 140 ${f(100 + W + 6)} 196 Q${f(100 + W)} 204 ${f(100 + W - 4)} 192 C${f(100 + W + 2)} 150 ${f(100 + W)} 110 ${f(100 + W - 10)} 86 Z`, c) +
        shine(c, `M${f(100 + W + 10)} 104 Q${f(100 + W + 12)} 140 ${f(100 + W + 6)} 176`, 2.2);
    case "rasta": {
      let s = "";
      const xs = [-W - 2, -W + 8, W - 8, W + 2];
      for (const x of xs) {
        const end = x < 0 ? 192 + (x % 3) * 4 : 198 - (x % 3) * 3;
        s += hairPath(`M${f(100 + x - 4)} 88 Q${f(100 + x - 7)} 140 ${f(100 + x - 4)} ${end} Q${f(100 + x)} ${end + 7} ${f(100 + x + 4)} ${end} Q${f(100 + x + 1)} 140 ${f(100 + x + 4)} 88 Z`, c) +
          `<path d="M${f(100 + x - 4)} 120 L${f(100 + x + 4)} 116 M${f(100 + x - 4)} 150 L${f(100 + x + 4)} 146 M${f(100 + x - 4)} 178 L${f(100 + x + 4)} 174" stroke="${c.dark}" stroke-width="1.4"/>`;
      }
      return s;
    }
    case "topuz":
      return `<ellipse cx="100" cy="${TOP - 10}" rx="16" ry="14" fill="${c.col}" stroke="${NAVY}" stroke-width="${LW}"/>` + shine(c, `M${100 - 8} ${TOP - 16} Q100 ${TOP - 22} ${100 + 8} ${TOP - 17}`, 2.2);
    default:
      return "";
  }
}

function hairFront(id: string, c: HairCtx) {
  const g = c.g;
  const T = TOP;
  const side = 100;
  switch (id) {
    case "kel":
      return shine(c, `M${f(100 - g.tw * 0.55)} ${T + 14} Q${f(100 - g.tw * 0.3)} ${T + 6} ${f(100 - g.tw * 0.05)} ${T + 6}`, 3).replace(c.light, "#FFFFFF").replace('opacity="0.75"', 'opacity="0.45"');
    case "kazima":
      return `<path d="${cap(g, 1.4, side, hl(g, "round", side))}" fill="${c.col}" opacity="0.55"/>`;
    case "kisa":
      return hairPath(cap(g, 6, side, hl(g, "round", side)), c) + shine(c, `M${f(100 - g.tw * 0.5)} ${T + 2} Q100 ${T - 5} ${f(100 + g.tw * 0.3)} ${T - 2}`);
    case "yan_ayrik":
      return hairPath(cap(g, 8, side + 2, hl(g, "part", side + 2)), c) +
        `<path d="M${100 - 22} ${T + 14} Q${100 - 18} ${T + 2} ${100 - 14} ${T - 6}" fill="none" stroke="${c.dark}" stroke-width="${FW}" stroke-linecap="round"/>` +
        shine(c, `M${100 - 6} ${T + 4} Q${100 + 14} ${T - 4} ${f(100 + g.tw * 0.7)} ${T + 10}`);
    case "geri_tarama":
      return hairPath(cap(g, 10, side - 2, hl(g, "high", side - 2)), c) +
        `<path d="M${100 - 18} ${T + 12} Q${100 - 20} ${T - 2} ${100 - 14} ${T - 9} M${100} ${T + 13} Q100 ${T - 2} ${100 + 2} ${T - 10} M${100 + 18} ${T + 12} Q${100 + 20} ${T - 2} ${100 + 16} ${T - 9}" fill="none" stroke="${c.dark}" stroke-width="1.8" stroke-linecap="round"/>` +
        shine(c, `M${100 - 30} ${T + 2} Q${100 - 26} ${T - 6} ${100 - 20} ${T - 8}`);
    case "kirpi": {
      const w = g.tw + 4;
      let d = `M${f(100 - w)} ${side} L${f(100 - w - 2)} ${T + 10}`;
      const n = 7;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const x = 100 - w + 2 * w * t;
        const base = T + 6 - Math.sin(t * Math.PI) * 14;
        if (i > 0) d += ` L${f(x - w / n)} ${f(base - 12 - Math.sin(t * Math.PI) * 4)}`;
        d += ` L${f(x)} ${f(base)}`;
      }
      d += ` L${f(100 + w + 2)} ${T + 10} L${f(100 + w)} ${side} ` + hl(g, "round", side).replace(/^L[^C]*/, "") + " Z";
      return hairPath(d, c);
    }
    case "kabarik":
      return hairPath(cap(g, 6, side, hl(g, "round", side)), c) +
        hairPath(`M${100 - 30} ${T + 6} C${100 - 34} ${T - 24} ${100 + 26} ${T - 34} ${100 + 38} ${T - 8} C${100 + 30} ${T - 12} ${100 + 18} ${T - 6} ${100 + 10} ${T + 16} C${100 - 4} ${T + 4} ${100 - 18} ${T + 4} ${100 - 30} ${T + 6} Z`, c) +
        shine(c, `M${100 - 18} ${T - 12} Q${100 + 6} ${T - 26} ${100 + 26} ${T - 14}`);
    case "fade":
      return `<path d="${cap(g, 1.6, side + 4, hl(g, "round", side + 4))}" fill="${c.col}" opacity="0.5"/>` +
        hairPath(`M${f(100 - g.tw + 4)} ${T + 12} C${f(100 - g.tw + 2)} ${T - 8} ${100 - 20} ${T - 12} 100 ${T - 12} C${100 + 20} ${T - 12} ${f(100 + g.tw - 2)} ${T - 8} ${f(100 + g.tw - 4)} ${T + 12} C${100 + 20} ${T + 18} ${100 - 20} ${T + 18} ${f(100 - g.tw + 4)} ${T + 12} Z`, c) +
        shine(c, `M${100 - 22} ${T - 3} Q100 ${T - 9} ${100 + 18} ${T - 5}`);
    case "mohawk":
      return `<path d="${cap(g, 1.2, side, hl(g, "round", side))}" fill="${c.col}" opacity="0.35"/>` +
        hairPath(`M${100 - 11} ${T + 18} C${100 - 14} ${T - 10} ${100 - 8} ${T - 30} 100 ${T - 34} C${100 + 8} ${T - 30} ${100 + 14} ${T - 10} ${100 + 11} ${T + 18} Q100 ${T + 22} ${100 - 11} ${T + 18} Z`, c) +
        shine(c, `M${100 - 4} ${T - 20} L${100 - 5} ${T + 6}`, 2.4);
    case "kivircik": {
      const w = g.tw + 6;
      const d = bumps(100, T + 40, w, 48, Math.PI * 1.02, Math.PI * 1.98, 11, 5) + ` L${f(100 + w - 4)} ${side} ` + hl(g, "round", side).replace(/^L[^C]*/, "") + ` L${f(100 - w)} ${T + 40} Z`;
      return hairPath(d, c);
    }
    case "afro": {
      return hairPath(bumps(100, T + 40, g.tw + 2, 34, Math.PI * 1.05, Math.PI * 1.95, 9, 4) + ` L${f(100 + g.tw - 1)} ${side} ` + hl(g, "round", side).replace(/^L[^C]*/, "") + " Z", c);
    }
    case "bukle":
      return hairPath(bumps(100, T + 40, g.tw + 4, 40, Math.PI * 1.03, Math.PI * 1.97, 10, 5) + ` L${f(100 + g.tw - 1)} ${side} ` + hl(g, "sweep", side).replace(/^L[^C]*/, "") + " Z", c);
    case "dalgali":
      return hairPath(cap(g, 8, side + 4, hl(g, "sweep", side + 4)), c) + shine(c, `M${100 - 26} ${T + 2} Q${100} ${T - 8} ${100 + 24} ${T}`);
    case "uzun":
    case "orta_duz":
      return hairPath(cap(g, 7, side + 8, hl(g, "center", side + 8)), c) + shine(c, `M${100 - 8} ${T - 2} Q${100 - 24} ${T + 2} ${100 - 34} ${T + 16}`);
    case "kahkul":
      return hairPath(cap(g, 7, side + 2, hl(g, "fringe", side + 2)), c) + shine(c, `M${100 - 24} ${T + 2} Q100 ${T - 7} ${100 + 22} ${T}`);
    case "at_kuyrugu":
      return hairPath(cap(g, 4, side, hl(g, "center", side)), c) + shine(c, `M${100 - 10} ${T - 1} Q${100 - 26} ${T + 2} ${100 - 34} ${T + 14}`, 2.4);
    case "topuz":
      return hairPath(cap(g, 4, side, hl(g, "high", side)), c) + shine(c, `M${100 - 12} ${T - 1} Q${100 - 26} ${T + 2} ${100 - 34} ${T + 12}`, 2.4);
    case "orgu": {
      let lines = "";
      for (const x of [-30, -15, 0, 15, 30]) lines += `M${100 + x} ${T + 18 - Math.abs(x) * 0.12} Q${100 + x * 1.08} ${T} ${100 + x * 0.9} ${T - 3}`;
      return hairPath(cap(g, 5, side, hl(g, "high", side)), c) + `<path d="${lines}" fill="none" stroke="${c.light}" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="3.2 2.4" opacity="0.9"/>`;
    }
    case "rasta": {
      let s = hairPath(cap(g, 6, side, hl(g, "round", side)), c);
      for (const x of [-34, -20, -6, 8, 22, 34]) s += `<path d="M${100 + x} ${T - 2} L${100 + x * 1.05} ${T + 18}" stroke="${c.dark}" stroke-width="1.8" stroke-linecap="round"/>`;
      return s;
    }
    case "daginik": {
      const w = g.tw + 6;
      const d = `M${f(100 - w)} ${side} L${f(100 - w - 6)} ${T + 14} L${f(100 - w + 4)} ${T + 8} L${f(100 - w + 2)} ${T - 6} L${f(100 - w + 16)} ${T - 2} L${100 - 18} ${T - 16} L${100 - 6} ${T - 6} L${100 + 4} ${T - 18} L${100 + 12} ${T - 6} L${f(100 + w - 12)} ${T - 12} L${f(100 + w - 6)} ${T} L${f(100 + w + 6)} ${T + 4} L${f(100 + w)} ${T + 14} L${f(100 + w)} ${side} ` + hl(g, "sweep", side).replace(/^L[^C]*/, "") + " Z";
      return hairPath(d, c);
    }
    case "acilmis": {
      const s1 = `M${f(100 - g.tw - 3)} 108 C${f(100 - g.tw - 5)} 86 ${f(100 - g.tw + 2)} 70 ${f(100 - g.tw + 12)} 62 C${f(100 - g.tw + 10)} 76 ${f(100 - g.tw + 6)} 92 ${f(100 - g.tw + 4)} 108 Z`;
      const s2 = s1.replace(/(-?\d+(\.\d+)?) (-?\d+(\.\d+)?)/g, (_m, x, _a, y) => `${f(200 - Number(x))} ${y}`);
      return hairPath(s1, c) + hairPath(s2, c) + shine(c, `M${f(100 - g.tw * 0.5)} ${T + 12} Q${f(100 - g.tw * 0.25)} ${T + 4} ${f(100)} ${T + 4}`, 3).replace(c.light, "#FFFFFF").replace('opacity="0.75"', 'opacity="0.4"');
    }
    default:
      return "";
  }
}

/* ── kaş ── */
function brows(kind: string, col: string) {
  const shapes: Record<string, string> = {
    duz: "M-10 1 L10 -1 L10.5 3 L-10 4.4 Z",
    kemerli: "M-11 4 Q0 -7 12 1 Q1 -2.4 -11 6.6 Z",
    kalin: "M-11 -1.5 L11 -3 L11.5 4 L-11 5.5 Z",
    ince: "M-10 2.4 Q0 -2.6 11 0.6 Q0 -0.4 -10 3.8 Z",
    catik: "M-10 5 L11 -3.5 L11.5 0.6 L-10 8.6 Z",
    yuvarlak: "M-10 3 Q1 -6.5 11 3 Q1 -2 -10 5.6 Z",
    kalkik: "M-10 -3.5 L11 2.5 L11 6 L-10 0.6 Z",
    gur: "M-11 5 L-10 -1 L-6 -3 L-3 -1 L1 -4 L4 -1.6 L8 -4 L11 -1 L12 3 L-11 7 Z",
  };
  const d = shapes[kind] ?? shapes.duz;
  const one = (s: number) => `<path transform="translate(${100 + s * 23} ${BROW_Y}) scale(${s} 1)" d="${d}" fill="${col}" stroke="${col}" stroke-width="1.2" stroke-linejoin="round"/>`;
  return one(-1) + one(1);
}

/* ── göz ── */
function eyes(kind: string, iris: string, skin: string, shade: string, uid: string, defs: string[]) {
  const white = "#FFFFFF";
  const almond = "M-9.5 0.5 Q-1 -8.5 9.5 -1 Q1 6.5 -9.5 0.5 Z";
  const slant = "M-9.5 1.5 Q-1 -5.5 9.5 -3.5 Q1 4.6 -9.5 1.5 Z";
  const sharp = "M-9.5 -1 L8.5 -4 Q7 4.6 -1.5 4.6 Q-7.5 3.6 -9.5 -1 Z";
  const ell = (rx: number, ry: number) => `M${-rx} 0 a${rx} ${ry} 0 1 0 ${rx * 2} 0 a${rx} ${ry} 0 1 0 ${-rx * 2} 0 Z`;
  let shape = "", ir = 4.6, extra = "", lid = "";
  switch (kind) {
    case "badem": shape = almond; ir = 4.4; break;
    case "cekik": shape = slant; ir = 4; break;
    case "iri": shape = ell(8.6, 9.6); ir = 5.8; break;
    case "kucuk": shape = ell(5.2, 5.6); ir = 3.6; break;
    case "uykulu":
      shape = almond; ir = 4.4;
      lid = `<path d="M-10 0.8 Q-1 -9 10 -1 L10 -0.5 Q0 -1.6 -10 2.2 Z" fill="${skin}"/><path d="M-10 2 Q0 -1.6 10 -0.6" fill="none" stroke="${NAVY}" stroke-width="${FW}" stroke-linecap="round"/>`;
      break;
    case "keskin": shape = sharp; ir = 4.2; break;
    case "mutlu":
      return [-1, 1].map((s) => `<path transform="translate(${100 + s * 22} ${EYE_Y}) scale(${s} 1)" d="M-8 2.5 Q0 -6.5 8 2.5" fill="none" stroke="${NAVY}" stroke-width="2.8" stroke-linecap="round"/>`).join("");
    case "kirpikli":
      shape = almond; ir = 4.6;
      extra = `<path d="M7 -3.6 L11 -7 M9.4 -1.6 L13.4 -3.6 M4 -5.4 L6.4 -9.4" stroke="${NAVY}" stroke-width="1.8" stroke-linecap="round"/>`;
      break;
    case "yorgun":
      shape = ell(7, 6.6); ir = 4.4;
      extra = `<path d="M-7 9.6 Q0 12.6 7 9.6" fill="none" stroke="${shade}" stroke-width="1.8" stroke-linecap="round"/>`;
      break;
    default: shape = ell(7.2, 7.8); ir = 4.8;
  }
  const one = (s: number) => {
    const cid = `${uid}e${s < 0 ? "l" : "r"}`;
    defs.push(`<clipPath id="${cid}"><path transform="translate(${100 + s * 22} ${EYE_Y}) scale(${s} 1)" d="${shape}"/></clipPath>`);
    return `<g clip-path="url(#${cid})"><g transform="translate(${100 + s * 22} ${EYE_Y}) scale(${s} 1)"><path d="${shape}" fill="${white}"/><circle cx="1" cy="0.6" r="${ir}" fill="${iris}"/><circle cx="1" cy="0.6" r="${f(ir * 0.48)}" fill="#0E0B1F"/><circle cx="${f(1 + ir * 0.38 * s)}" cy="${f(0.6 - ir * 0.38)}" r="${f(Math.max(1.2, ir * 0.28))}" fill="#FFFFFF"/></g></g>` +
      `<g transform="translate(${100 + s * 22} ${EYE_Y}) scale(${s} 1)">` +
      `<path d="${shape}" fill="none" stroke="${NAVY}" stroke-width="${FW}" stroke-linejoin="round"/>` +
      lid + extra + `</g>`;
  };
  return one(-1) + one(1);
}

/* ── burun ── */
function nose(kind: string, shade: string) {
  const st = `fill="none" stroke="${NAVY}" stroke-width="${FW}" stroke-linecap="round" stroke-linejoin="round"`;
  const y = NOSE_Y;
  switch (kind) {
    case "yuvarlak":
      return `<circle cx="100" cy="${y - 1}" r="7" fill="${shade}" opacity="0.55"/><path d="M93 ${y + 1} Q100 ${y + 9} 107 ${y + 1}" ${st}/>`;
    case "uzun":
      return `<path d="M101 ${y - 20} Q104 ${y - 6} 106 ${y + 1}" fill="none" stroke="${shade}" stroke-width="3" stroke-linecap="round"/><path d="M106 ${y + 1} Q101 ${y + 6} 95 ${y + 2}" ${st}/>`;
    case "kemerli":
      return `<path d="M101 ${y - 18} Q106 ${y - 10} 105 ${y - 2} Q108 ${y + 4} 102 ${y + 5} Q98 ${y + 6} 95 ${y + 3}" ${st}/>`;
    case "genis":
      return `<path d="M91 ${y - 1} Q89 ${y + 6} 95 ${y + 6} Q100 ${y + 9} 105 ${y + 6} Q111 ${y + 6} 109 ${y - 1}" ${st}/><circle cx="96" cy="${y + 3}" r="1.6" fill="${NAVY}"/><circle cx="104" cy="${y + 3}" r="1.6" fill="${NAVY}"/>`;
    case "sivri":
      return `<path d="M100 ${y - 14} L106 ${y + 3} L97 ${y + 4}" ${st}/>`;
    case "kalkik":
      return `<path d="M95 ${y + 2} Q100 ${y + 6} 105 ${y + 2} Q104 ${y - 4} 100 ${y - 6}" ${st}/><ellipse cx="97.4" cy="${y + 1.4}" rx="1.5" ry="1.1" fill="${NAVY}"/><ellipse cx="102.6" cy="${y + 1.4}" rx="1.5" ry="1.1" fill="${NAVY}"/>`;
    case "kose":
      return `<path d="M98 ${y - 16} L98 ${y + 1} Q101 ${y + 5} 106 ${y + 2}" ${st}/>`;
    default: // dugme
      return `<path d="M95 ${y + 1} Q100 ${y + 6} 105 ${y + 1}" ${st}/><path d="M100 ${y - 6} Q103 ${y - 4} 103 ${y - 1}" fill="none" stroke="${shade}" stroke-width="2.4" stroke-linecap="round"/>`;
  }
}

/* ── ağız ── */
function mouth(kind: string, skin: string, uid: string, defs: string[]) {
  const y = MOUTH_Y;
  const lip = mix(skin, "#C2384E", 0.45);
  const inside = "#5B1A2E";
  const st = `fill="none" stroke="${NAVY}" stroke-width="2.4" stroke-linecap="round"`;
  switch (kind) {
    case "kahkaha": {
      const d = `M86 ${y - 3} Q100 ${y - 1} 114 ${y - 3} Q112 ${y + 14} 100 ${y + 14} Q88 ${y + 14} 86 ${y - 3} Z`;
      defs.push(`<clipPath id="${uid}m"><path d="${d}"/></clipPath>`);
      return `<path d="${d}" fill="${inside}"/><g clip-path="url(#${uid}m)"><rect x="84" y="${y - 6}" width="32" height="7.4" fill="#FFFFFF"/><ellipse cx="100" cy="${y + 14}" rx="9" ry="6" fill="#E25A6E"/></g><path d="${d}" fill="none" stroke="${NAVY}" stroke-width="2.4" stroke-linejoin="round"/>`;
    }
    case "duz":
      return `<path d="M91 ${y + 1} L109 ${y + 1}" ${st}/>`;
    case "sirit":
      return `<path d="M90 ${y + 2} Q102 ${y + 5} 111 ${y - 4}" ${st}/><path d="M111 ${y - 4} l2 -1.4" ${st}/>`;
    case "saskin":
      return `<ellipse cx="100" cy="${y + 2}" rx="5.4" ry="6.6" fill="${inside}" stroke="${NAVY}" stroke-width="2.4"/>`;
    case "dolgun":
      return `<path d="M88 ${y} Q94 ${y - 6} 100 ${y - 3} Q106 ${y - 6} 112 ${y} Q106 ${y + 10} 100 ${y + 10} Q94 ${y + 10} 88 ${y} Z" fill="${lip}" stroke="${NAVY}" stroke-width="2.2" stroke-linejoin="round"/><path d="M89 ${y} Q100 ${y + 3} 111 ${y}" ${st}/>`;
    case "ince":
      return `<path d="M89 ${y} Q100 ${y + 4} 111 ${y}" fill="none" stroke="${NAVY}" stroke-width="1.9" stroke-linecap="round"/>`;
    case "kararli":
      return `<path d="M90 ${y + 4} Q100 ${y - 2} 110 ${y + 4}" ${st}/>`;
    case "disli": {
      const d = `M87 ${y - 3} L113 ${y - 3} Q112 ${y + 9} 100 ${y + 9} Q88 ${y + 9} 87 ${y - 3} Z`;
      return `<path d="${d}" fill="#FFFFFF" stroke="${NAVY}" stroke-width="2.4" stroke-linejoin="round"/><path d="M88 ${y + 2} Q100 ${y + 4} 112 ${y + 2} M94 ${y - 3} L94 ${y + 7.6} M100 ${y - 3} L100 ${y + 9} M106 ${y - 3} L106 ${y + 7.6}" fill="none" stroke="${NAVY}" stroke-width="1.3"/>`;
    }
    case "dil":
      return `<path d="M94 ${y + 3} Q93 ${y + 14} 100 ${y + 14} Q107 ${y + 14} 106 ${y + 3} Z" fill="#E25A6E" stroke="${NAVY}" stroke-width="2.2" stroke-linejoin="round"/><path d="M100 ${y + 5} L100 ${y + 10}" stroke="#B83A52" stroke-width="1.4" stroke-linecap="round"/><path d="M88 ${y} Q100 ${y + 8} 112 ${y}" ${st}/>`;
    default: // gulumseme
      return `<path d="M88 ${y - 1} Q100 ${y + 10} 112 ${y - 1}" ${st}/>`;
  }
}

/* ── sakal ── */
function beard(kind: string, g: FaceGeo, col: string, light: string, uid: string, face: string) {
  if (kind === "yok") return "";
  const clip = `clip-path="url(#${uid}f)"`;
  const mouthHole = (rx: number, ry: number) => `M${100 - rx} ${MOUTH_Y + 1} a${rx} ${ry} 0 1 0 ${rx * 2} 0 a${rx} ${ry} 0 1 0 ${-rx * 2} 0 Z`;
  const out = (d: string, op = 1, rule = "evenodd") => `<path ${clip} d="${d}" fill="${col}" fill-rule="${rule}" opacity="${op}"/>`;
  const edge = (d: string) => `<path d="${d}" fill="${col}" stroke="${NAVY}" stroke-width="${LW}" stroke-linejoin="round"/>`;
  // sakalın üst kenarı: kulaktan yanak boyunca bıyık çizgisine (k: yanak yüksekliği)
  const topEdge = (k: number) =>
    `M${f(100 - g.cw - 4)} 116 C${f(100 - g.cw + 4)} ${136 - k} ${100 - 32} ${146 - k} ${100 - 18} ${MOUTH_Y - 11} Q100 ${MOUTH_Y - 15} ${100 + 18} ${MOUTH_Y - 11} C${100 + 32} ${146 - k} ${f(100 + g.cw - 4)} ${136 - k} ${f(100 + g.cw + 4)} 116`;
  const region = (k: number) => topEdge(k) + " L200 116 L200 240 L0 240 L0 116 Z";
  const line = (k: number) => `<path ${clip} d="${topEdge(k)}" fill="none" stroke="${mix(col, NAVY, 0.5)}" stroke-width="1.6" stroke-linecap="round"/>`;
  switch (kind) {
    case "kirli":
      return out(region(-2) + " " + mouthHole(13, 6.5), 0.3);
    case "keci":
      return out(`M${100 - 15} ${MOUTH_Y + 7} Q100 ${MOUTH_Y + 4} ${100 + 15} ${MOUTH_Y + 7} L${100 + 13} ${g.cy + 2} L${100 - 13} ${g.cy + 2} Z`) +
        edge(`M${100 - 12} ${g.cy - 4} Q100 ${g.cy + 12} ${100 + 12} ${g.cy - 4} Q100 ${g.cy + 2} ${100 - 12} ${g.cy - 4} Z`);
    case "cene":
      return `<g ${clip}><path d="${face}" fill="none" stroke="${col}" stroke-width="14" clip-path="url(#${uid}lo)"/></g>`;
    case "kisa":
      return out(region(0) + " " + mouthHole(13, 7)) + line(0);
    case "dolgun":
    case "uzun": {
      const drop = kind === "uzun" ? 34 : 12;
      const below = edge(`M${f(100 - g.jw - 2)} ${f(g.jy - 6)} C${f(100 - g.jw + 2)} ${f(g.cy + drop * 0.6)} ${100 - 10} ${f(g.cy + drop)} 100 ${f(g.cy + drop + (kind === "uzun" ? 8 : 2))} C${100 + 10} ${f(g.cy + drop)} ${f(100 + g.jw - 2)} ${f(g.cy + drop * 0.6)} ${f(100 + g.jw + 2)} ${f(g.jy - 6)} C${f(100 + g.jw - 6)} ${f(g.cy - 4)} ${f(100 - g.jw + 6)} ${f(g.cy - 4)} ${f(100 - g.jw - 2)} ${f(g.jy - 6)} Z`);
      const main = out(region(6) + " " + mouthHole(12.5, 7)) + line(6);
      const strands = `<path d="M${100 - 10} ${f(g.cy + 2)} Q${100 - 8} ${f(g.cy + drop * 0.6)} ${100 - 4} ${f(g.cy + drop * 0.8)} M${100 + 8} ${f(g.cy + 2)} Q${100 + 8} ${f(g.cy + drop * 0.6)} ${100 + 5} ${f(g.cy + drop * 0.8)}" fill="none" stroke="${light}" stroke-width="1.8" stroke-linecap="round" opacity="0.7"/>`;
      return below + main + strands;
    }
    case "favori":
      return out(`M${f(100 - g.cw - 4)} 96 L${f(100 - g.cw + 9)} 96 L${f(100 - g.cw + 11)} 140 L${f(100 - g.cw - 4)} 146 Z M${f(100 + g.cw + 4)} 96 L${f(100 + g.cw - 9)} 96 L${f(100 + g.cw - 11)} 140 L${f(100 + g.cw + 4)} 146 Z`, 1, "nonzero");
    case "cember":
      return out(`M${100 - 19} ${MOUTH_Y - 3} a19 ${f((g.cy - MOUTH_Y + 12) / 2)} 0 1 0 38 0 a19 13 0 1 0 -38 0 Z ` + mouthHole(12, 6.6));
    default:
      return "";
  }
}

/* ── bıyık ── */
function mustache(kind: string, col: string) {
  if (kind === "yok") return "";
  const y = MOUTH_Y - 9;
  const p = (d: string, op = 1) => `<path d="${d}" fill="${col}" stroke="${op < 1 ? "none" : NAVY}" stroke-width="1.8" stroke-linejoin="round" opacity="${op}"/>`;
  switch (kind) {
    case "ince":
      return p(`M88 ${y + 6} Q94 ${y + 1} 100 ${y + 3} Q106 ${y + 1} 112 ${y + 6} Q106 ${y + 4} 100 ${y + 5.6} Q94 ${y + 4} 88 ${y + 6} Z`);
    case "dolgun":
      return p(`M85 ${y + 9} Q86 ${y - 2} 100 ${y + 1} Q114 ${y - 2} 115 ${y + 9} Q108 ${y + 6} 100 ${y + 7} Q92 ${y + 6} 85 ${y + 9} Z`);
    case "pala":
      return p(`M80 ${y - 2} Q78 ${y + 6} 86 ${y + 5} Q92 ${y} 100 ${y + 2} Q108 ${y} 114 ${y + 5} Q122 ${y + 6} 120 ${y - 2} Q124 ${y + 9} 113 ${y + 9} Q106 ${y + 6} 100 ${y + 6.4} Q94 ${y + 6} 87 ${y + 9} Q76 ${y + 9} 80 ${y - 2} Z`);
    case "kalem":
      return p(`M89 ${y + 5} L98.6 ${y + 3} L98.6 ${y + 5} L89 ${y + 6.4} Z M111 ${y + 5} L101.4 ${y + 3} L101.4 ${y + 5} L111 ${y + 6.4} Z`);
    case "at_nali":
      return p(`M86 ${y + 8} Q88 ${y - 1} 100 ${y + 1} Q112 ${y - 1} 114 ${y + 8} L115 ${y + 26} L110 ${y + 26} L109 ${y + 8} Q100 ${y + 5} 91 ${y + 8} L90 ${y + 26} L85 ${y + 26} Z`);
    case "kirli":
      return p(`M86 ${y + 9} Q88 ${y - 2} 100 ${y} Q112 ${y - 2} 114 ${y + 9} Q100 ${y + 5} 86 ${y + 9} Z`, 0.35);
    default: // fırça
      return p(`M84 ${y + 11} L86 ${y - 1} Q100 ${y - 4} 114 ${y - 1} L116 ${y + 11} Q100 ${y + 7} 84 ${y + 11} Z`) +
        `<path d="M92 ${y + 1} L91 ${y + 8} M98 ${y} L98 ${y + 7} M104 ${y} L104 ${y + 7} M110 ${y + 1} L111 ${y + 8}" stroke="${mix(col, "#FFFFFF", 0.3)}" stroke-width="1.2" opacity="0.8"/>`;
  }
}

/* ── ayrıntı ── */
function mark(kind: string, skin: string, shade: string) {
  const dot = (x: number, y: number, r: number, c: string, op = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity="${op}"/>`;
  switch (kind) {
    case "cil": {
      const pts = [[-30, 132], [-24, 135], [-27, 129], [-19, 131], [-33, 136], [30, 132], [24, 135], [27, 129], [19, 131], [33, 136], [-4, 131], [5, 132]];
      return pts.map(([x, y]) => dot(100 + x, y, 1.3, mix(skin, "#6B3A1E", 0.55), 0.9)).join("");
    }
    case "ben":
      return dot(116, 152, 1.9, "#3A2116");
    case "ben_yanak":
      return dot(76, 138, 1.9, "#3A2116");
    case "kas_yarasi":
      return `<path d="M77 94 L83 109" stroke="${mix(skin, "#FFFFFF", 0.45)}" stroke-width="2.4" stroke-linecap="round"/>`;
    case "yanak_yarasi":
      return `<path d="M120 126 L128 142 M121 131 L125 130 M123.5 136 L127.5 135" stroke="${mix(skin, "#8A3A3A", 0.4)}" stroke-width="1.6" stroke-linecap="round"/>`;
    case "gamze":
      return `<path d="M84 157 q-2 3 0 5 M116 157 q2 3 0 5" fill="none" stroke="${shade}" stroke-width="1.8" stroke-linecap="round"/>`;
    case "al_yanak":
      return dot(76, 140, 8, "#FF5A6E", 0.32) + dot(124, 140, 8, "#FF5A6E", 0.32);
    default:
      return "";
  }
}

/** Çerçeveler (viewBox): baş, göz-kaş bölgesi, ağız-burun, alt yüz (sakal). */
export const LOOK_FRAMES = {
  bust: "0 0 200 240",
  head: "14 2 172 200",
  eyes: "60 88 80 46",
  mouth: "56 122 88 60",
  beard: "30 100 140 130",
} as const;
export type LookFrame = keyof typeof LOOK_FRAMES;

/** Düzenleyicide her sekmenin küçük resim çerçevesi. */
export const TAB_FRAME: Record<LookPartKey, LookFrame> = {
  face: "head", skin: "head", hair: "head", hairColor: "head", brows: "eyes", eyes: "eyes", eyeColor: "eyes",
  nose: "mouth", mouth: "mouth", beard: "beard", mustache: "mouth", ears: "head", mark: "head",
};

export type LookSvgOptions = {
  /** Tek sayfada birden çok SVG varsa clipPath kimlikleri çakışmasın. */
  uid?: string;
  /** Forma rengi (ana, ikinci). Varsayılan ElitLig moru. */
  kit?: { p: string; s: string };
  /** "bust": omuzlarla (varsayılan), "head": yalnız baş, ya da yakın plan (düzenleyici küçük resimleri). */
  frame?: LookFrame;
  /** Arka plan (yoksa saydam). */
  bg?: string;
};

/** Tipin SVG metni (viewBox 0 0 200 240; "head" çerçevede 20 30 160 165). */
export function lookSvg(input: Partial<Look> | null | undefined, opts: LookSvgOptions = {}) {
  const L = normalizeLook(input);
  const uid = (opts.uid ?? "lk").replace(/[^a-zA-Z0-9_-]/g, "");
  const g = FACES[L.face] ?? FACES.oval;
  const skin = colorOf("skin", L.skin);
  const shade = mix(skin, "#6A2E3A", 0.22);
  const hair = colorOf("hairColor", L.hairColor);
  const hairDark = mix(hair, NAVY, 0.45);
  const hairLight = mix(hair, "#FFFFFF", lum(hair) > 0.7 ? 0.6 : 0.32);
  const browCol = lum(hair) > 0.6 ? mix(hair, "#6B5A3A", 0.45) : hairDark;
  const beardCol = hair;
  const iris = colorOf("eyeColor", L.eyeColor);
  const kit = opts.kit ?? { p: "#5B3DF5", s: "#FFFFFF" };
  const face = facePath(g);
  const hc: HairCtx = { g, col: hair, dark: hairDark, light: hairLight, id: L.hair };

  const neckW = 17;
  const body =
    // boyun
    `<path d="M${100 - neckW} ${g.cy - 26} L${100 - neckW} 204 L${100 + neckW} 204 L${100 + neckW} ${g.cy - 26} Z" fill="${skin}" stroke="${NAVY}" stroke-width="${LW}"/>` +
    `<path d="M${100 - neckW + 1.3} ${g.cy - 6} Q100 ${g.cy + 8} ${100 + neckW - 1.3} ${g.cy - 6} L${100 + neckW - 1.3} ${g.cy + 6} Q100 ${g.cy + 16} ${100 - neckW + 1.3} ${g.cy + 6} Z" fill="${shade}" opacity="0.7"/>` +
    // omuzlar + forma
    `<path d="M14 241 C16 214 36 200 70 196 L130 196 C164 200 184 214 186 241 Z" fill="${kit.p}" stroke="${NAVY}" stroke-width="${LW}" stroke-linejoin="round"/>` +
    `<path d="M80 196 L100 216 L120 196" fill="none" stroke="${kit.s}" stroke-width="6" stroke-linejoin="round"/>` +
    `<path d="M80 196 L100 216 L120 196" fill="none" stroke="${NAVY}" stroke-width="1.6" stroke-linejoin="round" transform="translate(0 4)" opacity="0.35"/>` +
    `<path d="M30 216 Q40 206 56 202" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" opacity="0.28"/>`;

  const lower = `<clipPath id="${uid}lo"><rect x="0" y="124" width="200" height="120"/></clipPath>`;
  const defs: string[] = [`<clipPath id="${uid}f"><path d="${face}"/></clipPath>`, lower];
  const parts = [
    "",
    opts.bg ? `<rect x="-50" y="-50" width="300" height="340" fill="${opts.bg}"/>` : "",
    opts.frame === "head" ? "" : body,
    hairBack(L.hair, hc),
    ears(g, L.ears, skin, shade),
    `<path d="${face}" fill="${skin}"/>`,
    // gölge: saç altı ve çene yanları
    `<g clip-path="url(#${uid}f)"><path d="M0 ${TOP} L200 ${TOP} L200 ${TOP + 30} Q100 ${TOP + 42} 0 ${TOP + 30} Z" fill="${shade}" opacity="${L.hair === "kel" || L.hair === "kazima" ? 0 : 0.35}"/><ellipse cx="${100 - g.cw + 4}" cy="150" rx="9" ry="26" fill="${shade}" opacity="0.28"/></g>`,
    mark(L.mark, skin, shade),
    beard(L.beard, g, beardCol, hairLight, uid, face),
    `<path d="${face}" fill="none" stroke="${NAVY}" stroke-width="${LW}" stroke-linejoin="round"/>`,
    mouth(L.mouth, skin, uid, defs),
    mustache(L.mustache, beardCol),
    nose(L.nose, shade),
    eyes(L.eyes, iris, skin, shade, uid, defs),
    brows(L.brows, browCol),
    hairFront(L.hair, hc),
  ];
  parts[0] = `<defs>${defs.join("")}</defs>`;
  const vb = LOOK_FRAMES[opts.frame ?? "bust"] ?? LOOK_FRAMES.bust;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${parts.join("")}</svg>`;
}
