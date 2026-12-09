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

export type Look = Record<LookPartKey, string> & { adj?: LookAdj };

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
  // hafif ince ayar: aynı şekiller bile birbirinden ayrışsın (yaş hariç)
  const adj: LookAdj = {};
  for (const k of ["faceWidth", "jawWidth", "chinLength", "eyeSize", "eyeSpacing", "noseWidth", "noseLength", "mouthWidth", "lipFullness", "browThickness"] as LookAdjKey[]) {
    const v = Math.round((rnd() - 0.5) * 8);
    if (v) adj[k] = v;
  }
  look.adj = adj;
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

/* ───────────────────────────── ince ayar ───────────────────────────── */

/**
 * Kaydırıcılar: her biri −10…10 tamsayı (0 = seçili şeklin kendisi).
 * `tab` hangi sekmenin altında gösterildiğini söyler. Sunucu
 * services/look/catalog.js LOOK_ADJ ile aynı anahtarlar.
 */
export const LOOK_ADJ = [
  { key: "faceWidth", tab: "face", label: "Yüz genişliği" },
  { key: "jawWidth", tab: "face", label: "Çene genişliği" },
  { key: "chinLength", tab: "face", label: "Çene uzunluğu" },
  { key: "cheekbones", tab: "face", label: "Elmacık kemiği" },
  { key: "age", tab: "face", label: "Yaş çizgileri" },
  { key: "skinShade", tab: "skin", label: "Ten tonu (açık ↔ koyu)" },
  { key: "eyeSize", tab: "eyes", label: "Göz büyüklüğü" },
  { key: "eyeSpacing", tab: "eyes", label: "Göz aralığı" },
  { key: "eyeTilt", tab: "eyes", label: "Göz eğimi" },
  { key: "eyeHeight", tab: "eyes", label: "Göz yüksekliği" },
  { key: "browHeight", tab: "brows", label: "Kaş yüksekliği" },
  { key: "browThickness", tab: "brows", label: "Kaş kalınlığı" },
  { key: "browTilt", tab: "brows", label: "Kaş eğimi" },
  { key: "noseWidth", tab: "nose", label: "Burun genişliği" },
  { key: "noseLength", tab: "nose", label: "Burun uzunluğu" },
  { key: "noseTip", tab: "nose", label: "Burun ucu" },
  { key: "mouthWidth", tab: "mouth", label: "Ağız genişliği" },
  { key: "lipFullness", tab: "mouth", label: "Dudak dolgunluğu" },
  { key: "mouthHeight", tab: "mouth", label: "Ağız yüksekliği" },
  { key: "beardDensity", tab: "beard", label: "Sakal yoğunluğu" },
  { key: "hairLength", tab: "hair", label: "Saç hacmi" },
  { key: "hairShade", tab: "hairColor", label: "Saç tonu (açık ↔ koyu)" },
  { key: "earSize", tab: "ears", label: "Kulak büyüklüğü" },
] as const;

export type LookAdjKey = (typeof LOOK_ADJ)[number]["key"];
export type LookAdj = Partial<Record<LookAdjKey, number>>;
export const ADJ_MIN = -10;
export const ADJ_MAX = 10;
const ADJ_KEYS = LOOK_ADJ.map((a) => a.key) as LookAdjKey[];

/** Bilinmeyen/eksik alanları varsayılanla doldurur (eski kayıt, yeni sürüm). */
export function normalizeLook(raw: unknown): Look {
  const src = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out: Look = { ...DEFAULT_LOOK, adj: {} };
  for (const key of LOOK_KEYS) {
    const v = src[key];
    if (typeof v === "string" && LOOK_PARTS[key].some((x) => x.id === v)) out[key] = v;
  }
  const adj = src.adj && typeof src.adj === "object" ? (src.adj as Record<string, unknown>) : {};
  const clean: LookAdj = {};
  for (const k of ADJ_KEYS) {
    const n = Number(adj[k]);
    if (Number.isFinite(n) && Math.round(n) !== 0) clean[k] = Math.max(ADJ_MIN, Math.min(ADJ_MAX, Math.round(n)));
  }
  out.adj = clean;
  return out;
}

/* ───────────────────────────── çizim ───────────────────────────── */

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
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Belirlenimci rastgele (saç teli, sakal noktası): aynı tip her yerde aynı çizilir. */
function rng(seed: string) {
  let s = hashStr(seed) || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

type Geo = {
  tw: number; cw: number; jw: number; jy: number; cy: number; cr: number;
  E: number; ex: number; ew: number; tilt: number;
  B: number; bT: number; bTilt: number;
  Ny: number; nw: number; tip: number;
  My: number; mw: number; lip: number;
  earK: number; cheek: number; age: number;
};
const T = 28; // başın tepesi
const HL = T + 24; // saç çizgisi (orta)

const FACES: Record<string, { tw: number; cw: number; jw: number; jy: number; cy: number; cr: number }> = {
  oval: { tw: 52, cw: 55.5, jw: 42, jy: 170, cy: 197, cr: 12 },
  yuvarlak: { tw: 55, cw: 62, jw: 50, jy: 170, cy: 194, cr: 20 },
  kare: { tw: 55, cw: 58, jw: 54, jy: 177, cy: 196, cr: 26 },
  uzun: { tw: 49, cw: 53, jw: 40, jy: 178, cy: 205, cr: 13 },
  kalp: { tw: 58, cw: 57, jw: 36, jy: 170, cy: 197, cr: 8 },
  elmas: { tw: 46, cw: 61, jw: 38, jy: 170, cy: 199, cr: 8 },
  genis_cene: { tw: 49, cw: 57, jw: 56, jy: 176, cy: 196, cr: 28 },
  sivri_cene: { tw: 53, cw: 57, jw: 44, jy: 166, cy: 201, cr: 5 },
};

function geometry(L: Look): Geo {
  const a = (k: LookAdjKey) => (L.adj?.[k] ?? 0) / 10;
  const b = FACES[L.face] ?? FACES.oval;
  const k = 1 + a("faceWidth") * 0.1;
  const cy = b.cy + a("chinLength") * 8;
  const E = 116 - a("eyeHeight") * 5;
  const Ny = 151 + a("noseLength") * 8;
  const My = clamp(Ny + 18 + a("mouthHeight") * 4, Ny + 13, cy - 15);
  return {
    tw: b.tw * k,
    cw: b.cw * k + a("cheekbones") * 5,
    jw: (b.jw + a("jawWidth") * 10) * k,
    jy: b.jy + a("chinLength") * 3,
    cy,
    cr: Math.max(3, b.cr + a("jawWidth") * 5),
    E,
    ex: 25 + a("eyeSpacing") * 4.5,
    ew: 12.6 * (1 + a("eyeSize") * 0.22),
    tilt: a("eyeTilt") * 9,
    B: E - 17 - a("browHeight") * 5.5,
    bT: 1 + a("browThickness") * 0.45,
    bTilt: a("browTilt") * 6,
    Ny,
    nw: 9.6 + a("noseWidth") * 4.6,
    tip: 1 + a("noseTip") * 0.35,
    My,
    mw: 15.5 + a("mouthWidth") * 5,
    lip: 1 + a("lipFullness") * 0.6,
    earK: 1 + a("earSize") * 0.35,
    cheek: 0.5 + a("cheekbones") * 0.5,
    age: Math.max(0, a("age")),
  };
}

/** Yüz çevresi: sağ yarı kübik parçalarla, sol yarı ayna. */
function facePath(g: Geo) {
  const R = (x: number) => 100 + x;
  const L = (x: number) => 100 - x;
  const segR: number[][] = [
    [g.tw * 0.62, T, g.tw, T + 16, g.tw, 92],
    [g.tw + 1, 104, g.cw, 112, g.cw, 128],
    [g.cw - 1, 142, g.jw + 10, g.jy - 20, g.jw, g.jy],
    [g.jw - 3, g.jy + (g.cy - g.jy) * 0.65, g.cr + (g.jw - g.cr) * 0.35, g.cy, g.cr, g.cy],
  ];
  let d = `M100 ${T}`;
  for (const s of segR) d += ` C${f(R(s[0]))} ${f(s[1])} ${f(R(s[2]))} ${f(s[3])} ${f(R(s[4]))} ${f(s[5])}`;
  d += ` L${f(L(g.cr))} ${f(g.cy)}`;
  const pts: number[][] = [[0, T], ...segR.map((s) => [s[4], s[5]])];
  for (let i = segR.length - 1; i >= 0; i--) {
    const s = segR[i];
    const end = pts[i];
    d += ` C${f(L(s[2]))} ${f(s[3])} ${f(L(s[0]))} ${f(s[1])} ${f(L(end[0]))} ${f(end[1])}`;
  }
  return d + " Z";
}

/* ── SVG yardımcıları ── */
type Ctx = {
  uid: string;
  defs: string[];
  g: Geo;
  L: Look;
  skin: string;
  shadow: string;
  deep: string;
  light: string;
  hair: string;
  hairDark: string;
  hairLight: string;
  rnd: () => number;
};
let gradSeq = 0;
function radial(c: Ctx, stops: [number, string, number][], cx = 0.5, cy = 0.5, r = 0.5) {
  const id = `${c.uid}g${(gradSeq++).toString(36)}`;
  c.defs.push(`<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops.map(([o, col, op]) => `<stop offset="${o}" stop-color="${col}" stop-opacity="${op}"/>`).join("")}</radialGradient>`);
  return `url(#${id})`;
}
function linear(c: Ctx, stops: [number, string, number][], x1 = 0, y1 = 0, x2 = 0, y2 = 1) {
  const id = `${c.uid}g${(gradSeq++).toString(36)}`;
  c.defs.push(`<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([o, col, op]) => `<stop offset="${o}" stop-color="${col}" stop-opacity="${op}"/>`).join("")}</linearGradient>`);
  return `url(#${id})`;
}
function clipDef(c: Ctx, name: string, d: string) {
  const id = `${c.uid}${name}`;
  c.defs.push(`<clipPath id="${id}"><path d="${d}"/></clipPath>`);
  return `url(#${id})`;
}
/** Yumuşak gölge/ışık lekesi: kenarı saydama inen elips. */
function blob(c: Ctx, x: number, y: number, rx: number, ry: number, col: string, op: number, rot = 0) {
  const fill = radial(c, [[0, col, op], [0.55, col, op * 0.55], [1, col, 0]]);
  return `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${rot ? ` transform="rotate(${f(rot)} ${f(x)} ${f(y)})"` : ""}/>`;
}

/** Saç telleri: kutu içinde rastgele başlangıç, akış yönünde kısa eğri. */
function strands(
  c: Ctx,
  n: number,
  box: [number, number, number, number],
  flow: (x: number, y: number) => [number, number],
  len: [number, number],
  curl = 0.25,
) {
  let d = "";
  const [x0, y0, x1, y1] = box;
  for (let i = 0; i < n; i++) {
    const x = x0 + c.rnd() * (x1 - x0), y = y0 + c.rnd() * (y1 - y0);
    const [dx, dy] = flow(x, y);
    const m = Math.hypot(dx, dy) || 1;
    const l = len[0] + c.rnd() * (len[1] - len[0]);
    const ux = (dx / m) * l, uy = (dy / m) * l;
    const bend = (c.rnd() - 0.5) * 2 * curl * l;
    d += `M${f(x)} ${f(y)}Q${f(x + ux / 2 - (uy / l) * bend)} ${f(y + uy / 2 + (ux / l) * bend)} ${f(x + ux)} ${f(y + uy)}`;
  }
  return d;
}
/** Kıvırcık doku: küçük yaylar. */
function curls(c: Ctx, n: number, box: [number, number, number, number], r: [number, number]) {
  let d = "";
  const [x0, y0, x1, y1] = box;
  for (let i = 0; i < n; i++) {
    const x = x0 + c.rnd() * (x1 - x0), y = y0 + c.rnd() * (y1 - y0);
    const rr = r[0] + c.rnd() * (r[1] - r[0]);
    const a = c.rnd() * Math.PI * 2;
    const ax = x + Math.cos(a) * rr, ay = y + Math.sin(a) * rr;
    d += `M${f(x - rr)} ${f(y)}A${f(rr)} ${f(rr)} 0 1 1 ${f(ax)} ${f(ay)}`;
  }
  return d;
}
const strokeD = (d: string, col: string, w: number, op: number) => (d ? `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" opacity="${op}"/>` : "");

/* ── kulak ── */
function ears(c: Ctx) {
  const { g } = c;
  const kind = c.L.ears;
  const size = (kind === "kucuk" ? 0.8 : kind === "buyuk" ? 1.18 : kind === "kepce" ? 1.1 : 1) * g.earK;
  const out = kind === "kepce" ? 1 : 0;
  const one = (s: number) => {
    const x = 100 + s * (g.cw - 4);
    const y = (g.B + g.Ny) / 2 + 3;
    const w = 12 * size, h = (g.Ny - g.B) * 0.95 * size;
    const d = `M${f(x)} ${f(y - h * 0.55)} C${f(x + s * w * (0.9 + out * 0.4))} ${f(y - h * 0.75)} ${f(x + s * w * (1.25 + out * 0.5))} ${f(y - h * 0.1)} ${f(x + s * w * (0.75 + out * 0.4))} ${f(y + h * 0.25)} C${f(x + s * w * 0.55)} ${f(y + h * 0.5)} ${f(x + s * w * 0.4)} ${f(y + h * 0.62)} ${f(x)} ${f(y + h * 0.5)} Z`;
    const inner = `M${f(x + s * w * 0.22)} ${f(y - h * 0.38)} C${f(x + s * w * 0.8)} ${f(y - h * 0.5)} ${f(x + s * w * 0.95)} ${f(y - h * 0.05)} ${f(x + s * w * 0.55)} ${f(y + h * 0.18)} C${f(x + s * w * 0.4)} ${f(y + h * 0.3)} ${f(x + s * w * 0.3)} ${f(y + h * 0.15)} ${f(x + s * w * 0.35)} ${f(y)}`;
    return `<path d="${d}" fill="${c.skin}"/>` +
      `<path d="${d}" fill="${radial(c, [[0, c.shadow, 0], [0.7, c.shadow, 0.25], [1, c.deep, 0.55]], s < 0 ? 0.7 : 0.3, 0.45, 0.65)}"/>` +
      `<path d="${inner}" fill="none" stroke="${c.deep}" stroke-width="${f(1.6 * size)}" stroke-linecap="round" opacity="0.45"/>` +
      `<path d="${inner}" fill="none" stroke="${c.light}" stroke-width="${f(0.9 * size)}" stroke-linecap="round" opacity="0.4" transform="translate(${s * 1.2} -0.8)"/>` +
      blob(c, x + s * w * 0.42, y + h * 0.05, w * 0.28, h * 0.18, c.deep, 0.5);
  };
  return one(-1) + one(1);
}

/* ── yüz gölgeleri ── */
function faceShading(c: Ctx, face: string, hairTop: boolean) {
  const { g } = c;
  const clip = clipDef(c, "f", face);
  const s: string[] = [];
  // kenarlara inen gölge (yuvarlaklık) + sol üstten ışık
  s.push(`<rect x="0" y="0" width="200" height="250" fill="${radial(c, [[0, c.shadow, 0], [0.62, c.shadow, 0], [0.86, c.shadow, 0.35], [1, c.deep, 0.7]], 0.5, 0.48, 0.62)}"/>`);
  s.push(blob(c, 84, 92, 52, 46, c.light, 0.38));
  // şakaklar, elmacık altı, çene altı
  s.push(blob(c, 100 - g.tw + 4, 96, 12, 22, c.shadow, 0.35), blob(c, 100 + g.tw - 4, 96, 12, 22, c.shadow, 0.45));
  s.push(blob(c, 100 - g.cw + 13, g.E + 34, 11, 22, c.shadow, 0.3 * g.cheek + 0.1, 18), blob(c, 100 + g.cw - 13, g.E + 34, 11, 22, c.shadow, 0.4 * g.cheek + 0.12, -18));
  s.push(blob(c, 100 - g.cw + 20, g.E + 17, 13, 7, c.light, 0.3 * g.cheek + 0.1), blob(c, 100 + g.cw - 22, g.E + 17, 12, 6, c.light, 0.18 * g.cheek + 0.06));
  // göz çukurları
  s.push(blob(c, 100 - g.ex, g.E - 2, g.ew * 1.5, g.ew * 0.95, c.shadow, 0.3), blob(c, 100 + g.ex, g.E - 2, g.ew * 1.5, g.ew * 0.95, c.shadow, 0.36));
  s.push(blob(c, 100 - g.ex - 2, g.E + g.ew * 0.75, g.ew * 1.1, g.ew * 0.35, c.shadow, 0.18 + g.age * 0.2), blob(c, 100 + g.ex + 2, g.E + g.ew * 0.75, g.ew * 1.1, g.ew * 0.35, c.shadow, 0.18 + g.age * 0.2));
  // al yanaklar (hafif)
  s.push(blob(c, 100 - g.cw + 21, g.E + 24, 17, 12, "#C8505A", 0.06), blob(c, 100 + g.cw - 21, g.E + 24, 17, 12, "#C8505A", 0.06));
  // ağız çevresi, çene ışığı, alt dudak altı gölge
  s.push(blob(c, 100, g.My + 12, g.mw * 0.7, 5, c.shadow, 0.35));
  s.push(blob(c, 100, g.cy - 9, 14, 6, c.light, 0.3));
  // saç altı gölgesi
  if (hairTop) s.push(`<rect x="0" y="${T}" width="200" height="${HL + 18 - T}" fill="${linear(c, [[0, c.deep, 0.5], [0.55, c.shadow, 0.28], [1, c.shadow, 0]])}"/>`);
  // yaş çizgileri
  if (g.age > 0) {
    const op = 0.15 + g.age * 0.35;
    const w = 0.9 + g.age * 0.4;
    let d = "";
    for (let i = 0; i < 3; i++) d += `M${f(100 - 22 + i)} ${f(g.B - 12 - i * 5)} Q100 ${f(g.B - 15 - i * 5)} ${f(100 + 22 - i)} ${f(g.B - 12 - i * 5)}`;
    d += `M${f(100 - g.nw - 2)} ${f(g.Ny - 2)} Q${f(100 - g.mw - 4)} ${f(g.My - 6)} ${f(100 - g.mw - 3)} ${f(g.My + 8)}`;
    d += `M${f(100 + g.nw + 2)} ${f(g.Ny - 2)} Q${f(100 + g.mw + 4)} ${f(g.My - 6)} ${f(100 + g.mw + 3)} ${f(g.My + 8)}`;
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) d += `M${f(100 + sx * (g.ex + g.ew + 2))} ${f(g.E - 2 + i * 3)} l${sx * 5} ${f(-2 + i * 2)}`;
    s.push(strokeD(d, c.deep, w, op));
  }
  return { clip, body: `<g clip-path="${clip}">${s.join("")}</g>` };
}

/* ── göz ── */
const EYE_SHAPES: Record<string, { open: number; up: number; low: number; tilt: number; lid: number; lash: number; bag: number; scale: number }> = {
  yuvarlak: { open: 0.56, up: 0.95, low: 0.75, tilt: 0, lid: 0.2, lash: 0.5, bag: 0, scale: 1 },
  badem: { open: 0.44, up: 1, low: 0.6, tilt: 4, lid: 0.25, lash: 0.5, bag: 0, scale: 1 },
  cekik: { open: 0.34, up: 0.9, low: 0.45, tilt: 8, lid: 0.15, lash: 0.4, bag: 0, scale: 1 },
  iri: { open: 0.62, up: 1, low: 0.85, tilt: 0, lid: 0.2, lash: 0.6, bag: 0, scale: 1.12 },
  kucuk: { open: 0.42, up: 0.9, low: 0.6, tilt: 0, lid: 0.25, lash: 0.4, bag: 0, scale: 0.84 },
  uykulu: { open: 0.34, up: 0.65, low: 0.6, tilt: -2, lid: 0.55, lash: 0.4, bag: 0.2, scale: 1 },
  keskin: { open: 0.38, up: 0.55, low: 0.7, tilt: 3, lid: 0.35, lash: 0.5, bag: 0, scale: 1 },
  mutlu: { open: 0.3, up: 1, low: -0.25, tilt: 0, lid: 0.15, lash: 0.5, bag: 0.25, scale: 1 },
  kirpikli: { open: 0.48, up: 1, low: 0.65, tilt: 3, lid: 0.2, lash: 1.3, bag: 0, scale: 1 },
  yorgun: { open: 0.44, up: 0.85, low: 0.7, tilt: -1, lid: 0.35, lash: 0.4, bag: 0.7, scale: 1 },
};
function eyes(c: Ctx) {
  const { g } = c;
  const sh = EYE_SHAPES[c.L.eyes] ?? EYE_SHAPES.yuvarlak;
  const iris = colorOf("eyeColor", c.L.eyeColor);
  const w = g.ew * sh.scale, h = w * sh.open;
  const out: string[] = [];
  for (const s of [-1, 1]) {
    const cx = 100 + s * g.ex, cy = g.E;
    // yerel: x içten (−w) dışa (+w); ayna ile sol göz
    const topY = -h * sh.up, botY = h * Math.max(sh.low, -0.5);
    const shape = `M${f(-w)} 0.6 C${f(-w * 0.55)} ${f(topY * 1.25)} ${f(w * 0.45)} ${f(topY * 1.3)} ${f(w)} ${f(-0.8)} C${f(w * 0.55)} ${f(botY * 1.15 + 1)} ${f(-w * 0.45)} ${f(botY * 1.2 + 1)} ${f(-w)} 0.6 Z`;
    const tr = `translate(${f(cx)} ${f(cy)}) scale(${s} 1) rotate(${f(sh.tilt + g.tilt)})`;
    const id = `${c.uid}e${s < 0 ? "l" : "r"}`;
    c.defs.push(`<clipPath id="${id}"><path transform="${tr}" d="${shape}"/></clipPath>`);
    const ir = w * 0.56;
    const ix = s < 0 ? 0.6 : -0.6; // hafif içe bakış
    const irisFill = radial(c, [[0, mix(iris, "#FFFFFF", 0.35), 1], [0.45, iris, 1], [0.85, mix(iris, "#000000", 0.35), 1], [1, mix(iris, "#000000", 0.7), 1]]);
    // göz kapağı kıvrımı ve üst gölge (kapağın üstü)
    const crease = `M${f(-w * 0.85)} ${f(topY * 1.1 - 2.5)} C${f(-w * 0.4)} ${f(topY * 1.6 - 4)} ${f(w * 0.45)} ${f(topY * 1.6 - 4)} ${f(w * 1.02)} ${f(-2.5)}`;
    const lidD = `M${f(-w)} 0.6 C${f(-w * 0.55)} ${f(topY * 1.25)} ${f(w * 0.45)} ${f(topY * 1.3)} ${f(w)} ${f(-0.8)}`;
    let lash = "";
    if (sh.lash > 0) {
      const n = Math.round(4 + sh.lash * 6);
      for (let i = 0; i < n; i++) {
        const t = 0.35 + (i / n) * 0.65;
        const x = -w + 2 * w * t;
        const y = topY * 1.25 * 4 * t * (1 - t) * 0.82 - 0.2;
        const l = (0.9 + sh.lash * 1.3) * (0.6 + t * 0.6);
        lash += `M${f(x)} ${f(y)} q${f(l * 0.4)} ${f(-l * 0.5)} ${f(l * 0.9)} ${f(-l * 0.7)}`;
      }
    }
    out.push(
      `<g clip-path="url(#${id})">` +
        `<rect x="${f(cx - w - 4)}" y="${f(cy - w)}" width="${f(2 * w + 8)}" height="${f(2 * w)}" fill="#F3EDE6"/>` +
        `<g transform="${tr}">` +
        `<circle cx="${f(ix)}" cy="${f(topY * 0.05 + 0.6)}" r="${f(ir)}" fill="${irisFill}"/>` +
        `<circle cx="${f(ix)}" cy="${f(topY * 0.05 + 0.6)}" r="${f(ir)}" fill="none" stroke="${mix(iris, "#000000", 0.6)}" stroke-width="0.8" opacity="0.8"/>` +
        `<circle cx="${f(ix)}" cy="${f(topY * 0.05 + 0.6)}" r="${f(ir * 0.42)}" fill="#0B0908"/>` +
        `<circle cx="${f(ix - ir * 0.32 * s)}" cy="${f(topY * 0.05 + 0.6 - ir * 0.35)}" r="${f(ir * 0.2)}" fill="#FFFFFF" opacity="0.9"/>` +
        `<path d="M${f(-w)} ${f(topY * 1.4)} L${f(w)} ${f(topY * 1.4)} L${f(w)} ${f(topY * 0.2)} Q0 ${f(topY * 0.05)} ${f(-w)} ${f(topY * 0.2)} Z" fill="${c.deep}" opacity="${f(0.22 + sh.lid * 0.3)}"/>` +
        `</g>` +
        blob(c, cx, cy, w * 1.1, h * 1.2, c.deep, 0.18) +
        `</g>` +
        `<g transform="${tr}">` +
        // gözkapağı (uykulu/keskin: üst kapak gözün üstünü örter)
        (sh.lid >= 0.35 ? `<path d="M${f(-w - 1)} ${f(topY * 1.5 - 2)} L${f(w + 1)} ${f(topY * 1.5 - 2)} L${f(w + 1)} -0.8 C${f(w * 0.4)} ${f(topY * (1.3 - sh.lid))} ${f(-w * 0.5)} ${f(topY * (1.25 - sh.lid))} ${f(-w - 1)} 0.6 Z" fill="${c.skin}"/>` : "") +
        `<path d="${crease}" fill="none" stroke="${c.deep}" stroke-width="1" stroke-linecap="round" opacity="0.4"/>` +
        `<path d="${lidD}" fill="none" stroke="#1A120E" stroke-width="${f(1.05 + sh.lash * 0.25)}" opacity="0.9" stroke-linecap="round"/>` +
        strokeD(lash, "#1A120E", 0.45, 0.75) +
        `<path d="M${f(-w * 0.85)} 1.6 C${f(-w * 0.45)} ${f(botY * 1.15 + 1.6)} ${f(w * 0.5)} ${f(botY * 1.1 + 1.6)} ${f(w * 0.95)} 0" fill="none" stroke="${c.deep}" stroke-width="0.8" stroke-linecap="round" opacity="0.45"/>` +
        `<path d="M${f(-w * 0.8)} 2.4 C${f(-w * 0.45)} ${f(botY * 1.15 + 2.4)} ${f(w * 0.5)} ${f(botY * 1.1 + 2.4)} ${f(w * 0.9)} 0.8" fill="none" stroke="${c.light}" stroke-width="0.8" stroke-linecap="round" opacity="0.35"/>` +
        `<ellipse cx="${f(-w + 1.6)}" cy="0.8" rx="1.5" ry="1.1" fill="#C98A86" opacity="0.7"/>` +
        (sh.bag > 0 ? `<path d="M${f(-w * 0.6)} ${f(botY + 4.5)} Q0 ${f(botY + 7.5)} ${f(w * 0.7)} ${f(botY + 3.6)}" fill="none" stroke="${c.deep}" stroke-width="0.9" stroke-linecap="round" opacity="${f(0.25 + sh.bag * 0.25)}"/>` : "") +
        `</g>`,
    );
  }
  return out.join("");
}

/* ── kaş ── */
const BROWS: Record<string, { arch: number; th: number; len: number; slope: number; n: number; tail: number }> = {
  duz: { arch: 1, th: 3.2, len: 1, slope: 0, n: 55, tail: 0.6 },
  kemerli: { arch: 4.5, th: 3, len: 1.02, slope: 0, n: 55, tail: 0.5 },
  kalin: { arch: 1.5, th: 4.6, len: 1.05, slope: 0, n: 80, tail: 0.8 },
  ince: { arch: 3, th: 1.8, len: 1, slope: 0, n: 35, tail: 0.4 },
  catik: { arch: 1, th: 3.4, len: 1, slope: -4.5, n: 60, tail: 0.7 },
  yuvarlak: { arch: 5.5, th: 2.8, len: 0.95, slope: 1, n: 50, tail: 0.6 },
  kalkik: { arch: 2, th: 3, len: 1, slope: 4, n: 55, tail: 0.6 },
  gur: { arch: 2, th: 5.2, len: 1.08, slope: -1, n: 110, tail: 0.9 },
};
function brows(c: Ctx) {
  const { g } = c;
  const b = BROWS[c.L.brows] ?? BROWS.duz;
  const col = lum(c.hair) > 0.6 ? mix(c.hair, "#6B5A3A", 0.5) : mix(c.hair, "#000000", 0.25);
  const th = b.th * g.bT;
  let soft = "", hairs = "";
  for (const s of [-1, 1]) {
    const x0 = 100 + s * 7, x1 = 100 + s * (g.ex + g.ew * 1.25 * b.len);
    const yAt = (t: number) => g.B + 1.5 - b.arch * Math.sin(Math.PI * Math.min(1, t * 1.15)) + (b.slope + g.bTilt) * (t - 0.4) * -1 + (t > 0.8 ? (t - 0.8) * 8 : 0);
    const xAt = (t: number) => x0 + (x1 - x0) * t;
    const thAt = (t: number) => th * (t < 0.15 ? 0.8 + t : t > 0.7 ? 1 - (t - 0.7) * (1 - b.tail) * 2.6 : 1);
    // yumuşak taban
    let top = "", bot = "";
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      top += `${i ? "L" : "M"}${f(xAt(t))} ${f(yAt(t) - thAt(t) / 2)}`;
      bot = `L${f(xAt(t))} ${f(yAt(t) + thAt(t) / 2)}` + bot;
    }
    soft += `<path d="${top}${bot}Z" fill="${col}" opacity="0.38"/>`;
    // tel tel kıllar: içte yukarı, dışta yana yatık
    for (let i = 0; i < b.n * 2.2 * (0.7 + g.bT * 0.3); i++) {
      const t = c.rnd();
      const x = xAt(t), y = yAt(t) + (c.rnd() - 0.3) * thAt(t);
      const ang = t < 0.25 ? -1.2 - c.rnd() * 0.3 : -0.35 - c.rnd() * 0.3 + (t - 0.25) * 0.3;
      const l = 1.8 + c.rnd() * 2;
      const dx = Math.cos(ang) * l * s, dy = Math.sin(ang) * l;
      hairs += `M${f(x)} ${f(y)}l${f(dx)} ${f(dy)}`;
    }
  }
  return soft + strokeD(hairs, mix(col, "#000000", 0.15), 0.5, 0.8);
}

/* ── burun ── */
const NOSES: Record<string, { tip: number; ala: number; bridge: number; bump: number; up: number; len: number }> = {
  dugme: { tip: 0.9, ala: 0.9, bridge: 0.6, bump: 0, up: 0.3, len: 0.85 },
  yuvarlak: { tip: 1.35, ala: 1.05, bridge: 0.7, bump: 0, up: 0, len: 1 },
  uzun: { tip: 1, ala: 0.95, bridge: 1, bump: 0, up: -0.2, len: 1.12 },
  kemerli: { tip: 1, ala: 1, bridge: 1, bump: 1, up: -0.3, len: 1.08 },
  genis: { tip: 1.15, ala: 1.35, bridge: 0.8, bump: 0, up: 0, len: 1 },
  sivri: { tip: 0.75, ala: 0.85, bridge: 1, bump: 0.3, up: 0, len: 1.05 },
  kalkik: { tip: 0.95, ala: 0.95, bridge: 0.7, bump: 0, up: 0.8, len: 0.9 },
  kose: { tip: 0.9, ala: 1, bridge: 1.1, bump: 0, up: 0, len: 1 },
};
function nose(c: Ctx) {
  const { g } = c;
  const n = NOSES[c.L.nose] ?? NOSES.dugme;
  const Ny = g.E + (g.Ny - g.E) * n.len;
  const nw = g.nw * n.ala;
  const tip = 5.2 * n.tip * g.tip;
  const s: string[] = [];
  // köprü: sağ yanda gölge şeridi, solda ışık
  const top = g.E + 2;
  s.push(`<path d="M${f(100 + 3)} ${f(top)} C${f(100 + 5 + n.bump * 2)} ${f(top + (Ny - top) * 0.4)} ${f(100 + nw * 0.55)} ${f(Ny - 12)} ${f(100 + nw * 0.75)} ${f(Ny - 4)} L${f(100 + nw * 0.2)} ${f(Ny - 6)} C${f(100 + 2)} ${f(Ny - 16)} ${f(100 + 1)} ${f(top + 12)} ${f(100 + 1)} ${f(top)} Z" fill="${linear(c, [[0, c.shadow, 0], [0.4, c.shadow, 0.35 * n.bridge], [1, c.deep, 0.45 * n.bridge]], 0, 0, 1, 0)}"/>`);
  s.push(blob(c, 100 - 7.5, top + (Ny - top) * 0.55, 3.2, (Ny - top) * 0.42, c.shadow, 0.3));
  s.push(blob(c, 100 + 6.5, top + (Ny - top) * 0.55, 3.6, (Ny - top) * 0.45, c.deep, 0.32));
  s.push(blob(c, 100 - 1.5, top + (Ny - top) * 0.5, 2.4, (Ny - top) * 0.42, c.light, 0.55));
  if (n.bump) s.push(blob(c, 100 + 1, top + (Ny - top) * 0.45, 3.4, 4.5, c.light, 0.5 * n.bump));
  // burun ucu, kanatlar, delikler
  s.push(blob(c, 100, Ny - 5 - n.up, tip * 1.3, tip * 1.05, c.shadow, 0.35));
  s.push(blob(c, 100 - 1.4, Ny - 7 - n.up, tip * 0.6, tip * 0.5, c.light, 0.75));
  for (const sx of [-1, 1]) {
    s.push(blob(c, 100 + sx * nw * 0.8, Ny - 3, nw * 0.4, 4.6, c.shadow, sx > 0 ? 0.55 : 0.4));
    s.push(`<path d="M${f(100 + sx * nw * 0.55)} ${f(Ny - 8)} C${f(100 + sx * (nw + 1.4))} ${f(Ny - 7)} ${f(100 + sx * (nw + 1.2))} ${f(Ny + 1)} ${f(100 + sx * nw * 0.55)} ${f(Ny + 0.6)}" fill="none" stroke="${c.deep}" stroke-width="1.1" stroke-linecap="round" opacity="0.5"/>`);
    s.push(`<ellipse cx="${f(100 + sx * nw * 0.42)}" cy="${f(Ny - 0.4 - n.up * 1.2)}" rx="${f(2.6 + n.up * 0.6)}" ry="${f(1.3 + n.up * 0.9)}" fill="${mix(c.deep, "#000000", 0.35)}" opacity="0.75" transform="rotate(${sx * 14} ${f(100 + sx * nw * 0.42)} ${f(Ny - 0.4)})"/>`);
  }
  s.push(blob(c, 100, Ny + 3.5, nw * 0.9, 3, c.deep, 0.4));
  // filtrum (burun-dudak oluğu)
  s.push(`<path d="M${f(100 - 3.2)} ${f(Ny + 4)} L${f(100 - 4)} ${f(g.My - 5)} M${f(100 + 3.2)} ${f(Ny + 4)} L${f(100 + 4)} ${f(g.My - 5)}" fill="none" stroke="${c.shadow}" stroke-width="1.6" stroke-linecap="round" opacity="0.35"/>`);
  s.push(blob(c, 100 - 0.6, (Ny + g.My) / 2, 2.4, (g.My - Ny) * 0.32, c.light, 0.35));
  return s.join("");
}

/* ── ağız ── */
const MOUTHS: Record<string, { smile: number; open: number; teeth: boolean; full: number; asym: number; tongue: boolean }> = {
  gulumseme: { smile: 0.45, open: 0, teeth: false, full: 1, asym: 0, tongue: false },
  kahkaha: { smile: 1, open: 7, teeth: true, full: 1, asym: 0, tongue: false },
  duz: { smile: 0, open: 0, teeth: false, full: 1, asym: 0, tongue: false },
  sirit: { smile: 0.3, open: 0, teeth: false, full: 0.95, asym: 0.7, tongue: false },
  saskin: { smile: -0.1, open: 4.5, teeth: false, full: 1, asym: 0, tongue: false },
  dolgun: { smile: 0.1, open: 0, teeth: false, full: 1.4, asym: 0, tongue: false },
  ince: { smile: 0.1, open: 0, teeth: false, full: 0.6, asym: 0, tongue: false },
  kararli: { smile: -0.4, open: 0, teeth: false, full: 0.95, asym: 0, tongue: false },
  disli: { smile: 0.75, open: 3.4, teeth: true, full: 0.95, asym: 0, tongue: false },
  dil: { smile: 0.25, open: 2.4, teeth: false, full: 1, asym: 0, tongue: true },
};
function mouth(c: Ctx) {
  const { g } = c;
  const m = MOUTHS[c.L.mouth] ?? MOUTHS.gulumseme;
  const y = g.My, w = g.mw * (1 + m.smile * 0.08);
  const up = 4.4 * m.full * g.lip, lo = 6.2 * m.full * g.lip;
  const cl = y - m.smile * 3.4 - m.asym * 0.0, cr = y - m.smile * 3.4 - m.asym * 3;
  const lipBase = lum(c.skin) > 0.5 ? mix(c.skin, "#B44E58", 0.42) : mix(c.skin, "#5A1E2A", 0.32);
  const lipDark = mix(lipBase, "#2A0A10", 0.35);
  const open = m.open;
  const midTop = y - open * 0.35, midBot = y + open * 0.65;
  // ağız çizgisi (dudakların birleştiği yer)
  const lineTop = `M${f(100 - w)} ${f(cl)} C${f(100 - w * 0.5)} ${f(midTop + m.smile * 0.6)} ${f(100 - w * 0.15)} ${f(midTop)} 100 ${f(midTop + 0.6)} C${f(100 + w * 0.15)} ${f(midTop)} ${f(100 + w * 0.5)} ${f(midTop + m.smile * 0.6)} ${f(100 + w)} ${f(cr)}`;
  const lineBot = `M${f(100 - w)} ${f(cl)} C${f(100 - w * 0.5)} ${f(midBot + m.smile * 1.2)} ${f(100 + w * 0.5)} ${f(midBot + m.smile * 1.2)} ${f(100 + w)} ${f(cr)}`;
  // üst dudak: kupid yayı
  const upper = `M${f(100 - w)} ${f(cl)} C${f(100 - w * 0.65)} ${f(midTop - up * 0.7)} ${f(100 - w * 0.3)} ${f(midTop - up * 1.15)} ${f(100 - 3.2)} ${f(midTop - up * 1.2)} Q100 ${f(midTop - up * 0.85)} ${f(100 + 3.2)} ${f(midTop - up * 1.2)} C${f(100 + w * 0.3)} ${f(midTop - up * 1.15)} ${f(100 + w * 0.65)} ${f(midTop - up * 0.7)} ${f(100 + w)} ${f(cr)} ` +
    `C${f(100 + w * 0.5)} ${f(midTop + m.smile * 0.6)} ${f(100 + w * 0.15)} ${f(midTop)} 100 ${f(midTop + 0.6)} C${f(100 - w * 0.15)} ${f(midTop)} ${f(100 - w * 0.5)} ${f(midTop + m.smile * 0.6)} ${f(100 - w)} ${f(cl)} Z`;
  const lower = `M${f(100 - w)} ${f(cl)} C${f(100 - w * 0.5)} ${f(midBot + m.smile * 1.2)} ${f(100 + w * 0.5)} ${f(midBot + m.smile * 1.2)} ${f(100 + w)} ${f(cr)} ` +
    `C${f(100 + w * 0.7)} ${f(midBot + lo * 1.1)} ${f(100 - w * 0.7)} ${f(midBot + lo * 1.1)} ${f(100 - w)} ${f(cl)} Z`;
  const s: string[] = [];
  if (open > 0) {
    const inside = `${lineTop} C${f(100 + w * 0.5)} ${f(midBot + m.smile * 1.2)} ${f(100 - w * 0.5)} ${f(midBot + m.smile * 1.2)} ${f(100 - w)} ${f(cl)} Z`;
    const ic = clipDef(c, "m", inside);
    s.push(`<path d="${inside}" fill="#3A1218"/>`);
    s.push(`<g clip-path="${ic}">`);
    if (m.teeth) {
      s.push(`<path d="M${f(100 - w)} ${f(midTop - 2)} L${f(100 + w)} ${f(midTop - 2)} L${f(100 + w)} ${f(midTop + open * 0.55)} Q100 ${f(midTop + open * 0.7)} ${f(100 - w)} ${f(midTop + open * 0.55)} Z" fill="${linear(c, [[0, "#FFFFFF", 1], [1, "#D9D2C8", 1]])}"/>`);
      let gaps = "";
      for (let i = -3; i <= 3; i++) gaps += `M${f(100 + i * w * 0.2)} ${f(midTop - 1)} l0 ${f(open * 0.5)}`;
      s.push(strokeD(gaps, "#B8AFA4", 0.5, 0.8));
    }
    if (m.tongue) s.push(`<ellipse cx="100" cy="${f(midBot + 1)}" rx="${f(w * 0.45)}" ry="${f(open + 2)}" fill="#C8556A"/>`);
    s.push(`</g>`);
  }
  s.push(`<path d="${upper}" fill="${linear(c, [[0, lipBase, 1], [1, lipDark, 1]])}"/>`);
  s.push(`<path d="${lower}" fill="${linear(c, [[0, lipDark, 1], [0.35, lipBase, 1], [1, mix(lipBase, c.skin, 0.35), 1]])}"/>`);
  // dudak kenarları yumuşak (tene karışsın)
  s.push(`<path d="${upper}" fill="none" stroke="${mix(lipBase, c.skin, 0.5)}" stroke-width="0.8" opacity="0.6"/>`);
  s.push(`<path d="${lower}" fill="none" stroke="${mix(lipBase, c.skin, 0.5)}" stroke-width="0.8" opacity="0.6"/>`);
  s.push(blob(c, 100 - 2, midBot + lo * 0.45, w * 0.35, lo * 0.25, "#FFFFFF", 0.35));
  s.push(strokeD(open > 0 ? "" : lineTop, mix(lipDark, "#000000", 0.4), 1.2, 0.85));
  // ağız köşeleri
  s.push(blob(c, 100 - w - 1, cl, 3, 2.4, c.deep, 0.45), blob(c, 100 + w + 1, cr, 3, 2.4, c.deep, 0.45));
  if (m.smile > 0.4) s.push(strokeD(`M${f(100 - w - 3)} ${f(cl - 5)} q-2 4 1 8 M${f(100 + w + 3)} ${f(cr - 5)} q2 4 -1 8`, c.deep, 1.1, 0.3 * m.smile));
  return s.join("");
}

/* ── sakal / bıyık ── */
function beardTopEdge(g: Geo, k: number) {
  return `M${f(100 - g.cw - 4)} ${f(g.E + 8)} C${f(100 - g.cw + 4)} ${f(g.E + 26 - k)} ${f(100 - 34)} ${f(g.Ny - k)} ${f(100 - 17)} ${f(g.My - 9)} Q100 ${f(g.My - 12)} ${f(100 + 17)} ${f(g.My - 9)} C${f(100 + 34)} ${f(g.Ny - k)} ${f(100 + g.cw - 4)} ${f(g.E + 26 - k)} ${f(100 + g.cw + 4)} ${f(g.E + 8)}`;
}
function beard(c: Ctx, face: string) {
  const { g } = c;
  const kind = c.L.beard;
  if (kind === "yok") return "";
  const dens = clamp(1 + (c.L.adj?.beardDensity ?? 0) / 14, 0.3, 1.7);
  const col = mix(c.hair, "#000000", 0.08);
  const fc = `url(#${c.uid}f)`;
  const mouthHole = `M${f(100 - g.mw - 1)} ${f(g.My)} a${f(g.mw + 1)} ${f(4 * g.lip + 1)} 0 1 0 ${f((g.mw + 1) * 2)} 0 a${f(g.mw + 1)} ${f(4 * g.lip + 1)} 0 1 0 ${f(-(g.mw + 1) * 2)} 0 Z`;
  const region = (k: number) => beardTopEdge(g, k) + " L200 250 L0 250 Z " + mouthHole;
  const box: [number, number, number, number] = [100 - g.cw - 4, g.E + 8, 100 + g.cw + 4, g.cy + 30];
  const flow = (x: number, y: number): [number, number] => [(x - 100) * 0.012, 1];
  const fill = (d: string, op: number, n: number, len: [number, number], extraBox?: [number, number, number, number]) => {
    const cid = clipDef(c, `b${(gradSeq++).toString(36)}`, d);
    const hairs = strands(c, Math.round(n * dens), extraBox ?? box, flow, len, 0.3);
    return `<g clip-path="${fc}"><g clip-path="${cid}"><rect x="0" y="0" width="200" height="250" fill="${col}" opacity="${f(op * dens)}"/>${strokeD(hairs, mix(col, "#000000", 0.2), 0.7, 0.75)}${strokeD(strands(c, Math.round(n * 0.3 * dens), extraBox ?? box, flow, len, 0.3), c.hairLight, 0.5, 0.4)}</g></g>`;
  };
  switch (kind) {
    case "kirli": {
      const cid = clipDef(c, "bk", region(-4));
      let dots = "";
      const n = Math.round(700 * dens);
      for (let i = 0; i < n; i++) {
        const x = box[0] + c.rnd() * (box[2] - box[0]), y = box[1] + c.rnd() * (box[3] - box[1]);
        dots += `M${f(x)} ${f(y)}l${f((x - 100) * 0.006)} 0.9`;
      }
      return `<g clip-path="${fc}"><g clip-path="${cid}"><rect x="0" y="0" width="200" height="250" fill="${col}" opacity="${f(0.16 * dens)}"/>${strokeD(dots, col, 0.55, 0.55)}</g></g>`;
    }
    case "keci":
      return fill(`M${f(100 - 14)} ${f(g.My + 7)} Q100 ${f(g.My + 4)} ${f(100 + 14)} ${f(g.My + 7)} L${f(100 + 12)} ${f(g.cy + 6)} Q100 ${f(g.cy + 12)} ${f(100 - 12)} ${f(g.cy + 6)} Z`, 0.55, 260, [2.5, 4.5]);
    case "cene": {
      const band = `<path d="${face}" fill="none" stroke="#000" stroke-width="18"/>`;
      void band;
      // çene hattı boyunca bant: yüz kenarından 8 birim içeri
      return fill(`M${f(100 - g.cw)} ${f(g.E + 14)} L${f(100 - g.cw + 9)} ${f(g.E + 14)} C${f(100 - g.cw + 9)} ${f(g.jy - 10)} ${f(100 - g.jw + 6)} ${f(g.jy - 2)} ${f(100 - g.cr)} ${f(g.cy - 8)} L${f(100 + g.cr)} ${f(g.cy - 8)} C${f(100 + g.jw - 6)} ${f(g.jy - 2)} ${f(100 + g.cw - 9)} ${f(g.jy - 10)} ${f(100 + g.cw - 9)} ${f(g.E + 14)} L${f(100 + g.cw)} ${f(g.E + 14)} L200 250 L0 250 Z`, 0.6, 420, [2.5, 4]);
    }
    case "kisa":
      return fill(region(0), 0.62, 900, [2.4, 4.2]);
    case "dolgun":
    case "uzun": {
      const drop = kind === "uzun" ? 36 : 12;
      const below = `M${f(100 - g.jw - 3)} ${f(g.jy - 8)} C${f(100 - g.jw + 1)} ${f(g.cy + drop * 0.6)} ${f(100 - 12)} ${f(g.cy + drop)} 100 ${f(g.cy + drop + (kind === "uzun" ? 8 : 3))} C${f(100 + 12)} ${f(g.cy + drop)} ${f(100 + g.jw - 1)} ${f(g.cy + drop * 0.6)} ${f(100 + g.jw + 3)} ${f(g.jy - 8)} Z`;
      const bx: [number, number, number, number] = [100 - g.jw - 4, g.jy - 10, 100 + g.jw + 4, g.cy + drop + 10];
      const cid = clipDef(c, "bd", below);
      const hairs = strands(c, Math.round((kind === "uzun" ? 600 : 350) * dens), bx, flow, kind === "uzun" ? [5, 10] : [3, 6], 0.35);
      const under = `<g clip-path="${cid}"><rect x="0" y="0" width="200" height="250" fill="${col}" opacity="${f(0.85)}"/><rect x="0" y="0" width="200" height="250" fill="${radial(c, [[0, c.hairLight, 0.25], [1, "#000000", 0.4]], 0.45, 0.3, 0.7)}"/>${strokeD(hairs, mix(col, "#000000", 0.25), 0.75, 0.8)}${strokeD(strands(c, 160, bx, flow, [4, 8], 0.35), c.hairLight, 0.55, 0.45)}</g>`;
      return under + fill(region(6), 0.75, 1100, [2.8, 5]);
    }
    case "favori":
      return fill(`M${f(100 - g.cw - 6)} ${f(g.E - 12)} L${f(100 - g.cw + 8)} ${f(g.E - 12)} L${f(100 - g.cw + 10)} ${f(g.E + 24)} L${f(100 - g.cw - 6)} ${f(g.E + 30)} Z M${f(100 + g.cw + 6)} ${f(g.E - 12)} L${f(100 + g.cw - 8)} ${f(g.E - 12)} L${f(100 + g.cw - 10)} ${f(g.E + 24)} L${f(100 + g.cw + 6)} ${f(g.E + 30)} Z`, 0.7, 260, [2.5, 4]);
    case "cember":
      return fill(`M${f(100 - g.mw - 6)} ${f(g.My - 6)} C${f(100 - g.mw - 8)} ${f(g.cy - 4)} ${f(100 - 10)} ${f(g.cy + 6)} 100 ${f(g.cy + 6)} C${f(100 + 10)} ${f(g.cy + 6)} ${f(100 + g.mw + 8)} ${f(g.cy - 4)} ${f(100 + g.mw + 6)} ${f(g.My - 6)} Q100 ${f(g.My - 13)} ${f(100 - g.mw - 6)} ${f(g.My - 6)} Z ${mouthHole}`, 0.65, 500, [2.4, 4]);
    default:
      return "";
  }
}

function mustache(c: Ctx) {
  const { g } = c;
  const kind = c.L.mustache;
  if (kind === "yok") return "";
  const dens = clamp(1 + (c.L.adj?.beardDensity ?? 0) / 14, 0.3, 1.7);
  const col = mix(c.hair, "#000000", 0.08);
  const y = g.My - 4.5, w = g.mw;
  const shapes: Record<string, string> = {
    ince: `M${f(100 - w)} ${f(y + 2)} Q${f(100 - w * 0.5)} ${f(y - 2.5)} 100 ${f(y - 1.6)} Q${f(100 + w * 0.5)} ${f(y - 2.5)} ${f(100 + w)} ${f(y + 2)} Q${f(100 + w * 0.5)} ${f(y)} 100 ${f(y + 0.6)} Q${f(100 - w * 0.5)} ${f(y)} ${f(100 - w)} ${f(y + 2)} Z`,
    dolgun: `M${f(100 - w - 3)} ${f(y + 5)} Q${f(100 - w - 1)} ${f(y - 7)} 100 ${f(y - 5)} Q${f(100 + w + 1)} ${f(y - 7)} ${f(100 + w + 3)} ${f(y + 5)} Q${f(100 + w * 0.5)} ${f(y + 1)} 100 ${f(y + 1.6)} Q${f(100 - w * 0.5)} ${f(y + 1)} ${f(100 - w - 3)} ${f(y + 5)} Z`,
    pala: `M${f(100 - w - 9)} ${f(y - 5)} Q${f(100 - w - 10)} ${f(y + 3)} ${f(100 - w - 2)} ${f(y + 1)} Q${f(100 - w * 0.5)} ${f(y - 6)} 100 ${f(y - 4)} Q${f(100 + w * 0.5)} ${f(y - 6)} ${f(100 + w + 2)} ${f(y + 1)} Q${f(100 + w + 10)} ${f(y + 3)} ${f(100 + w + 9)} ${f(y - 5)} Q${f(100 + w + 12)} ${f(y + 6)} ${f(100 + w)} ${f(y + 4)} Q${f(100 + w * 0.5)} ${f(y + 1)} 100 ${f(y + 1.4)} Q${f(100 - w * 0.5)} ${f(y + 1)} ${f(100 - w)} ${f(y + 4)} Q${f(100 - w - 12)} ${f(y + 6)} ${f(100 - w - 9)} ${f(y - 5)} Z`,
    kalem: `M${f(100 - w + 1)} ${f(y + 1.2)} L${f(100 - 2)} ${f(y - 1.4)} L${f(100 - 2)} ${f(y + 0.4)} L${f(100 - w + 1)} ${f(y + 2.4)} Z M${f(100 + w - 1)} ${f(y + 1.2)} L${f(100 + 2)} ${f(y - 1.4)} L${f(100 + 2)} ${f(y + 0.4)} L${f(100 + w - 1)} ${f(y + 2.4)} Z`,
    at_nali: `M${f(100 - w - 2)} ${f(y + 4)} Q${f(100 - w)} ${f(y - 6)} 100 ${f(y - 4.4)} Q${f(100 + w)} ${f(y - 6)} ${f(100 + w + 2)} ${f(y + 4)} L${f(100 + w + 3)} ${f(g.cy - 6)} L${f(100 + w - 2)} ${f(g.cy - 6)} L${f(100 + w - 3)} ${f(y + 4)} Q100 ${f(y + 0.6)} ${f(100 - w + 3)} ${f(y + 4)} L${f(100 - w + 2)} ${f(g.cy - 6)} L${f(100 - w - 3)} ${f(g.cy - 6)} Z`,
    kirli: `M${f(100 - w - 2)} ${f(y + 4)} Q${f(100 - w)} ${f(y - 6)} 100 ${f(y - 4.4)} Q${f(100 + w)} ${f(y - 6)} ${f(100 + w + 2)} ${f(y + 4)} Q100 ${f(y + 0.4)} ${f(100 - w - 2)} ${f(y + 4)} Z`,
    firca: `M${f(100 - w - 4)} ${f(y + 6)} L${f(100 - w - 2)} ${f(y - 6)} Q100 ${f(y - 9)} ${f(100 + w + 2)} ${f(y - 6)} L${f(100 + w + 4)} ${f(y + 6)} Q100 ${f(y + 2)} ${f(100 - w - 4)} ${f(y + 6)} Z`,
  };
  const d = shapes[kind];
  if (!d) return "";
  const cid = clipDef(c, "mu", d);
  const box: [number, number, number, number] = [100 - w - 14, y - 10, 100 + w + 14, kind === "at_nali" ? g.cy : y + 8];
  const flow = (x: number): [number, number] => [(x - 100) * 0.06, 1];
  const light = kind === "kirli";
  const hairs = strands(c, Math.round((light ? 160 : 320) * dens), box, (x) => flow(x), [2, 4.5], 0.3);
  return `<g clip-path="${cid}"><rect x="0" y="0" width="200" height="250" fill="${col}" opacity="${light ? 0.2 : f(0.7 * dens)}"/>${strokeD(hairs, mix(col, "#000000", 0.2), 0.7, light ? 0.5 : 0.8)}${light ? "" : strokeD(strands(c, 70, box, (x) => flow(x), [2, 4], 0.3), c.hairLight, 0.5, 0.45)}</g>`;
}

/* ── saç ── */
type HairDef = {
  mass: (g: Geo, v: number) => string; // ön kitle
  back?: (g: Geo, v: number) => string; // başın arkasındaki kitle
  flow: (g: Geo) => (x: number, y: number) => [number, number];
  len: [number, number];
  n: number;
  curl?: number;
  curly?: boolean;
  stubble?: boolean; // kazıma: nokta doku
  sides?: boolean; // yanlar kazıma (fade, mohawk)
  opacity?: number;
};
/** Kafatası şapkası: dış kenar (th kalınlık), yan iniş ve saç çizgisi. */
function cap(g: Geo, th: number, sideY: number, line: string) {
  const w = g.tw + th * 0.75;
  const b = g.tw + 1.5; // alt uç: kulak üstünde kafaya yapışık
  const my = Math.min(84, sideY - 14);
  return `M${f(100 - b)} ${f(sideY)} Q${f(100 - w)} ${f(sideY - 12)} ${f(100 - w)} ${f(my)} C${f(100 - w - 1)} ${f(T + 8 - th * 0.4)} ${f(100 - w * 0.55)} ${f(T - th)} 100 ${f(T - th)} C${f(100 + w * 0.55)} ${f(T - th)} ${f(100 + w + 1)} ${f(T + 8 - th * 0.4)} ${f(100 + w)} ${f(my)} Q${f(100 + w)} ${f(sideY - 12)} ${f(100 + b)} ${f(sideY)} ${line} Z`;
}
function hairline(g: Geo, kind: string, sideY: number) {
  const r = 100 + g.tw - 2, l = 100 - g.tw + 2;
  switch (kind) {
    case "high":
      return `L${f(r)} ${f(sideY)} C${f(r - 2)} ${f(HL - 4)} ${f(100 + 24)} ${f(HL - 14)} 100 ${f(HL - 12)} C${f(100 - 24)} ${f(HL - 14)} ${f(l + 2)} ${f(HL - 4)} ${f(l)} ${f(sideY)}`;
    case "part":
      return `L${f(r)} ${f(sideY)} C${f(r - 4)} ${f(HL + 8)} ${f(100 + 8)} ${f(HL + 6)} ${f(100 - 18)} ${f(HL - 4)} L${f(100 - 22)} ${f(HL - 8)} C${f(l + 6)} ${f(HL - 4)} ${f(l + 1)} ${f(HL + 4)} ${f(l)} ${f(sideY)}`;
    case "fringe":
      return `L${f(r)} ${f(sideY)} C${f(r - 2)} ${f(HL + 18)} ${f(100 + 30)} ${f(HL + 16)} ${f(100 + 18)} ${f(HL + 20)} Q${f(100 + 6)} ${f(HL + 15)} ${f(100 - 6)} ${f(HL + 21)} Q${f(100 - 18)} ${f(HL + 15)} ${f(100 - 30)} ${f(HL + 20)} C${f(l + 2)} ${f(HL + 18)} ${f(l)} ${f(HL + 10)} ${f(l)} ${f(sideY)}`;
    case "center":
      return `L${f(r)} ${f(sideY)} C${f(r - 6)} ${f(HL + 8)} ${f(100 + 14)} ${f(HL)} 100 ${f(HL - 10)} C${f(100 - 14)} ${f(HL)} ${f(l + 6)} ${f(HL + 8)} ${f(l)} ${f(sideY)}`;
    case "sweep":
      return `L${f(r)} ${f(sideY)} C${f(r - 3)} ${f(HL + 6)} ${f(100 + 18)} ${f(HL + 14)} ${f(100 - 6)} ${f(HL + 12)} C${f(100 - 24)} ${f(HL + 10)} ${f(l + 4)} ${f(HL + 4)} ${f(l)} ${f(sideY)}`;
    case "receding":
      return `L${f(r)} ${f(sideY)} C${f(r - 2)} ${f(HL - 8)} ${f(100 + 30)} ${f(HL - 16)} ${f(100 + 16)} ${f(HL - 4)} Q100 ${f(HL + 2)} ${f(100 - 16)} ${f(HL - 4)} C${f(100 - 30)} ${f(HL - 16)} ${f(l + 2)} ${f(HL - 8)} ${f(l)} ${f(sideY)}`;
    default:
      return `L${f(r)} ${f(sideY)} C${f(r - 3)} ${f(HL + 2)} ${f(100 + 20)} ${f(HL - 2)} 100 ${f(HL)} C${f(100 - 20)} ${f(HL - 2)} ${f(l + 3)} ${f(HL + 2)} ${f(l)} ${f(sideY)}`;
  }
}
/** Saç teli akışları */
const upBack = (g: Geo) => (x: number, y: number): [number, number] => [(x - 100) * 0.015, -1 + (y < HL ? 0.2 : 0)];
const forward = (g: Geo) => (x: number, y: number): [number, number] => [(x - 100) * 0.02, 0.9];
const sideSweep = (g: Geo) => (x: number, y: number): [number, number] => [1, (y - T) * 0.02 + 0.15];
const fall = (g: Geo) => (x: number, y: number): [number, number] => [(x - 100) * 0.008, 1];
const radialOut = (g: Geo) => (x: number, y: number): [number, number] => [x - 100, y - 92];

function bumpy(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n: number, amp: number) {
  let d = "";
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    const x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry;
    if (i === 0) d += `M${f(x)} ${f(y)}`;
    else {
      const am = a - (a1 - a0) / n / 2;
      d += ` Q${f(cx + Math.cos(am) * (rx + amp))} ${f(cy + Math.sin(am) * (ry + amp))} ${f(x)} ${f(y)}`;
    }
  }
  return d;
}
const SIDE = 112; // kısa saçın yandan indiği yer (kulak üstü)
const HAIRS: Record<string, HairDef | null> = {
  kel: null,
  kazima: { mass: (g) => cap(g, 1.2, SIDE, hairline(g, "round", SIDE)), flow: upBack, len: [0.8, 1.4], n: 0, stubble: true },
  kisa: { mass: (g, v) => cap(g, 4 + v * 3, SIDE, hairline(g, "round", SIDE)), flow: forward, len: [4, 8], n: 520 },
  yan_ayrik: { mass: (g, v) => cap(g, 7 + v * 3, SIDE + 2, hairline(g, "part", SIDE + 2)), flow: sideSweep, len: [8, 16], n: 520, curl: 0.15 },
  geri_tarama: { mass: (g, v) => cap(g, 8 + v * 3, SIDE - 2, hairline(g, "high", SIDE - 2)), flow: upBack, len: [10, 18], n: 480, curl: 0.12 },
  kirpi: {
    mass: (g, v) => {
      const w = g.tw + 4;
      let d = `M${f(100 - w)} ${SIDE} L${f(100 - w - 2)} ${T + 10}`;
      const n = 11;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const x = 100 - w + 2 * w * t;
        const base = T + 4 - Math.sin(t * Math.PI) * (10 + v * 4);
        if (i > 0) d += ` L${f(x - w / n)} ${f(base - 7 - Math.sin(t * Math.PI) * 3)}`;
        d += ` L${f(x)} ${f(base)}`;
      }
      return d + ` L${f(100 + w + 2)} ${T + 10} L${f(100 + w)} ${SIDE} ` + hairline(g, "round", SIDE).replace(/^L[^C]*/, "") + " Z";
    },
    flow: radialOut, len: [5, 10], n: 480,
  },
  kabarik: {
    mass: (g, v) => cap(g, 5, SIDE, hairline(g, "round", SIDE)).replace(/ Z$/, "") + ` Z M${f(100 - 32)} ${f(T + 10)} C${f(100 - 36)} ${f(T - 20 - v * 6)} ${f(100 + 26)} ${f(T - 30 - v * 8)} ${f(100 + 40)} ${f(T - 6)} C${f(100 + 32)} ${f(T - 8)} ${f(100 + 20)} ${f(T)} ${f(100 + 10)} ${f(T + 20)} C${f(100 - 6)} ${f(T + 8)} ${f(100 - 20)} ${f(T + 8)} ${f(100 - 32)} ${f(T + 10)} Z`,
    flow: () => (x, y) => [0.7, -0.7 + (y - T) * 0.01], len: [8, 14], n: 520, curl: 0.2,
  },
  fade: {
    mass: (g, v) => `M${f(100 - g.tw + 1)} ${f(T + 26)} C${f(100 - g.tw + 1)} ${f(T - 1 - v * 3)} ${f(100 - 20)} ${f(T - 7 - v * 4)} 100 ${f(T - 7 - v * 4)} C${f(100 + 20)} ${f(T - 7 - v * 4)} ${f(100 + g.tw - 1)} ${f(T - 1 - v * 3)} ${f(100 + g.tw - 1)} ${f(T + 26)} C${f(100 + 22)} ${f(HL + 2)} ${f(100 - 22)} ${f(HL + 2)} ${f(100 - g.tw + 1)} ${f(T + 26)} Z`,
    flow: forward, len: [4, 8], n: 380, sides: true,
  },
  mohawk: {
    mass: (g, v) => `M${f(100 - 11)} ${f(HL)} C${f(100 - 14)} ${f(T - 8)} ${f(100 - 8)} ${f(T - 26 - v * 8)} 100 ${f(T - 30 - v * 8)} C${f(100 + 8)} ${f(T - 26 - v * 8)} ${f(100 + 14)} ${f(T - 8)} ${f(100 + 11)} ${f(HL)} Q100 ${f(HL + 4)} ${f(100 - 11)} ${f(HL)} Z`,
    flow: () => () => [0, -1], len: [8, 16], n: 260, sides: true,
  },
  kivircik: { mass: (g, v) => bumpy(100, HL + 30, g.tw + 6 + v * 3, 58 + v * 4, Math.PI * 1.02, Math.PI * 1.98, 13, 3) + ` L${f(100 + g.tw - 2)} ${SIDE} ` + hairline(g, "round", SIDE).replace(/^L[^C]*/, "") + ` L${f(100 - g.tw - 6)} ${f(HL + 30)} Z`, flow: forward, len: [2, 3], n: 0, curly: true },
  afro: {
    mass: (g) => bumpy(100, HL + 26, g.tw + 2, 40, Math.PI * 1.05, Math.PI * 1.95, 11, 2.5) + ` L${f(100 + g.tw - 2)} ${SIDE} ` + hairline(g, "round", SIDE).replace(/^L[^C]*/, "") + " Z",
    back: (g, v) => bumpy(100, 94, g.tw + 22 + v * 8, 72 + v * 6, Math.PI * 0.8, Math.PI * 2.2, 20, 4) + " Z",
    flow: forward, len: [2, 3], n: 0, curly: true,
  },
  bukle: {
    mass: (g) => bumpy(100, HL + 28, g.tw + 4, 46, Math.PI * 1.03, Math.PI * 1.97, 12, 3.5) + ` L${f(100 + g.tw - 2)} ${SIDE} ` + hairline(g, "sweep", SIDE).replace(/^L[^C]*/, "") + " Z",
    back: (g, v) => bumpy(100, 112, g.tw + 14 + v * 4, 76 + v * 8, Math.PI * 0.6, Math.PI * 2.4, 18, 4.5) + " Z",
    flow: forward, len: [2, 3], n: 0, curly: true,
  },
  dalgali: {
    mass: (g, v) => cap(g, 9 + v * 3, SIDE + 6, hairline(g, "sweep", SIDE + 6)),
    back: (g, v) => { const W = g.tw + 10; const b = 176 + v * 12; return `M${f(100 - W - 4)} 96 C${f(100 - W - 10)} 130 ${f(100 - W + 2)} ${f(b - 20)} ${f(100 - W - 6)} ${f(b)} Q${f(100 - W + 8)} ${f(b + 6)} ${f(100 - W + 12)} ${f(b - 8)} L${f(100 + W - 12)} ${f(b - 8)} Q${f(100 + W - 8)} ${f(b + 6)} ${f(100 + W + 6)} ${f(b)} C${f(100 + W - 2)} ${f(b - 20)} ${f(100 + W + 10)} 130 ${f(100 + W + 4)} 96 Z`; },
    flow: (g) => (x, y) => [Math.sin(y * 0.12) * 0.6 + (x - 100) * 0.01, 1], len: [10, 18], n: 640, curl: 0.35,
  },
  uzun: {
    mass: (g, v) => cap(g, 7 + v * 2, SIDE + 14, hairline(g, "center", SIDE + 14)),
    back: (g, v) => { const W = g.tw + 10; const b = 236 + v * 10; return `M${f(100 - W - 2)} 90 C${f(100 - W - 7)} 150 ${f(100 - W - 7)} ${f(b - 30)} ${f(100 - W - 2)} ${f(b)} L${f(100 - W + 20)} ${f(b)} L${f(100 - W + 18)} 160 L${f(100 + W - 18)} 160 L${f(100 + W - 20)} ${f(b)} L${f(100 + W + 2)} ${f(b)} C${f(100 + W + 7)} ${f(b - 30)} ${f(100 + W + 7)} 150 ${f(100 + W + 2)} 90 Z`; },
    flow: fall, len: [14, 26], n: 700, curl: 0.1,
  },
  kahkul: { mass: (g, v) => cap(g, 7 + v * 2, SIDE + 2, hairline(g, "fringe", SIDE + 2)), flow: forward, len: [8, 14], n: 560, curl: 0.12 },
  orta_duz: {
    mass: (g, v) => cap(g, 7 + v * 2, SIDE + 14, hairline(g, "center", SIDE + 14)),
    back: (g, v) => { const W = g.tw + 10; const b = 184 + v * 10; return `M${f(100 - W - 2)} 90 C${f(100 - W - 5)} 130 ${f(100 - W - 4)} ${f(b - 16)} ${f(100 - W)} ${f(b)} L${f(100 + W)} ${f(b)} C${f(100 + W + 4)} ${f(b - 16)} ${f(100 + W + 5)} 130 ${f(100 + W + 2)} 90 Z`; },
    flow: fall, len: [12, 20], n: 620, curl: 0.08,
  },
  at_kuyrugu: {
    mass: (g) => cap(g, 4, SIDE, hairline(g, "center", SIDE)),
    back: (g, v) => { const W = g.tw + 4; return `M${f(100 + W - 6)} 66 C${f(100 + W + 22)} 80 ${f(100 + W + 18)} ${f(150 + v * 10)} ${f(100 + W + 6)} ${f(206 + v * 12)} Q${f(100 + W)} ${f(214 + v * 12)} ${f(100 + W - 4)} ${f(200 + v * 12)} C${f(100 + W + 2)} 150 ${f(100 + W)} 110 ${f(100 + W - 10)} 86 Z`; },
    flow: (g) => (x, y) => [x > 100 + g.tw ? 0.15 : (100 - x) * -0.01 + 0.5, x > 100 + g.tw ? 1 : -0.4], len: [10, 18], n: 520, curl: 0.12,
  },
  topuz: {
    mass: (g) => cap(g, 4, SIDE, hairline(g, "high", SIDE)),
    back: () => `M100 ${T - 30} C${100 + 20} ${T - 30} ${100 + 20} ${T + 2} 100 ${T + 2} C${100 - 20} ${T + 2} ${100 - 20} ${T - 30} 100 ${T - 30} Z`,
    flow: upBack, len: [8, 16], n: 460, curl: 0.18,
  },
  orgu: { mass: (g) => cap(g, 3, SIDE, hairline(g, "high", SIDE)), flow: upBack, len: [3, 5], n: 0 },
  rasta: {
    mass: (g) => cap(g, 6, SIDE, hairline(g, "round", SIDE)),
    back: (g, v) => {
      let d = "";
      const W = g.tw + 8;
      for (const x of [-W - 8, -W - 1, -W + 6, -W + 13, -W + 20, W - 20, W - 13, W - 6, W + 1, W + 8]) {
        const end = 196 + v * 14 + ((x * 7) % 9);
        const sx = x * 0.82, ex = x * 1.08;
        d += `M${f(100 + sx - 4)} 70 Q${f(100 + ex - 6)} 150 ${f(100 + ex - 4)} ${f(end)} Q${f(100 + ex)} ${f(end + 6)} ${f(100 + ex + 4)} ${f(end)} Q${f(100 + ex + 1)} 150 ${f(100 + sx + 4)} 70 Z `;
      }
      return d;
    },
    flow: fall, len: [3, 5], n: 300, curl: 0.6,
  },
  daginik: {
    mass: (g, v) => {
      const w = g.tw + 6, u = v * 4;
      return `M${f(100 - w)} ${SIDE} L${f(100 - w - 6)} ${T + 14} L${f(100 - w + 4)} ${T + 8} L${f(100 - w + 2)} ${f(T - 6 - u)} L${f(100 - w + 16)} ${f(T - 2 - u)} L${100 - 18} ${f(T - 16 - u)} L${100 - 6} ${f(T - 6 - u)} L${100 + 4} ${f(T - 18 - u)} L${100 + 12} ${f(T - 6 - u)} L${f(100 + w - 12)} ${f(T - 12 - u)} L${f(100 + w - 6)} ${T} L${f(100 + w + 6)} ${T + 4} L${f(100 + w)} ${T + 14} L${f(100 + w)} ${SIDE} ` + hairline(g, "sweep", SIDE).replace(/^L[^C]*/, "") + " Z";
    },
    flow: radialOut, len: [6, 12], n: 560, curl: 0.4,
  },
  acilmis: {
    mass: (g) => {
      const a = `M${f(100 - g.tw - 3)} ${SIDE + 2} C${f(100 - g.tw - 5)} 86 ${f(100 - g.tw + 2)} 70 ${f(100 - g.tw + 14)} 60 C${f(100 - g.tw + 12)} 76 ${f(100 - g.tw + 6)} 94 ${f(100 - g.tw + 4)} ${SIDE + 2} Z`;
      return a + " " + a.replace(/(-?\d+(\.\d+)?) (-?\d+(\.\d+)?)/g, (_m, x, _a, y) => `${f(200 - Number(x))} ${y}`);
    },
    flow: fall, len: [4, 8], n: 200,
  },
};

function hairLayer(c: Ctx, d: string, def: HairDef, name: string, front: boolean) {
  const id = clipDef(c, name, d);
  const g = c.g;
  const grad = linear(c, [[0, mix(c.hair, "#FFFFFF", 0.08), 1], [0.45, c.hair, 1], [1, c.hairDark, 1]], 0.2, 0, 0.6, 1);
  const box: [number, number, number, number] = [0, -20, 200, 250];
  const flow = def.flow(g);
  let tex = "";
  if (def.curly) {
    tex = strokeD(curls(c, front ? 260 : 380, [100 - g.tw - 40, -10, 100 + g.tw + 40, front ? HL + 30 : 200], [1.4, 2.8]), c.hairDark, 0.9, 0.7) +
      strokeD(curls(c, front ? 110 : 160, [100 - g.tw - 40, -10, 100 + g.tw + 40, front ? HL + 30 : 200], [1.2, 2.4]), c.hairLight, 0.7, 0.55);
  } else if (def.stubble) {
    let dots = "";
    for (let i = 0; i < 900; i++) {
      const x = 100 - g.tw - 4 + c.rnd() * (2 * g.tw + 8), y = T - 3 + c.rnd() * (SIDE - T);
      dots += `M${f(x)} ${f(y)}l${f((x - 100) * 0.004)} -0.8`;
    }
    return `<g clip-path="${id}"><rect x="0" y="0" width="200" height="250" fill="${c.hair}" opacity="0.32"/>${strokeD(dots, c.hairDark, 0.6, 0.6)}</g>`;
  } else if (def.n > 0) {
    const n = front ? def.n : Math.round(def.n * 0.8);
    tex = strokeD(strands(c, n, box.map((v, i) => (i === 1 ? T - 40 : i === 3 ? (front ? SIDE + 20 : 250) : v)) as [number, number, number, number], flow, def.len, def.curl ?? 0.2), c.hairDark, 0.8, 0.55) +
      strokeD(strands(c, Math.round(n * 0.45), [100 - g.tw - 30, T - 40, 100 + g.tw + 30, front ? SIDE : 250], flow, def.len, def.curl ?? 0.2), c.hairLight, 0.6, 0.5);
  }
  // kenara doğru koyulaşma + üstte parlama
  const rim = radial(c, [[0, "#000000", 0], [0.7, "#000000", 0], [1, "#000000", 0.35]], 0.5, 0.55, 0.62);
  // saç çizgisi/kenar: kitlenin dışına taşan ince teller (kask görüntüsünü kırar)
  const fringe = def.curly || def.stubble ? "" : strokeD(strands(c, front ? 160 : 90, [100 - g.tw - 10, T - 16, 100 + g.tw + 10, front ? SIDE + 4 : 240], flow, [def.len[0] * 0.6, def.len[1] * 0.8], (def.curl ?? 0.2) + 0.1), c.hair, 0.55, 0.55);
  const sheen = blob(c, 82, T + 6, 26, 9, "#FFFFFF", lum(c.hair) > 0.6 ? 0.25 : 0.18, -12);
  return `<g clip-path="${id}"><rect x="-20" y="-40" width="240" height="300" fill="${grad}"/>${tex}<rect x="-20" y="-40" width="240" height="300" fill="${rim}"/>${front ? sheen : ""}</g>` + edgeStrands(c, d, fringe);
}

/** Kitle kenarındaki teller: kitle %4,5 büyütülerek kırpılır, kenar dışına taşar. */
function edgeStrands(c: Ctx, d: string, tex: string) {
  if (!tex) return "";
  const id = `${c.uid}x${(gradSeq++).toString(36)}`;
  c.defs.push(`<clipPath id="${id}"><path d="${d}" transform="translate(100 96) scale(1.045) translate(-100 -96)"/></clipPath>`);
  return `<g clip-path="url(#${id})">${tex}</g>`;
}

/** Örgü: alından tepeye sıra sıra örgüler. */
function cornrows(c: Ctx) {
  const g = c.g;
  let d = "";
  for (const x of [-34, -22, -11, 0, 11, 22, 34]) {
    const x0 = 100 + x, y0 = HL - 10 + Math.abs(x) * 0.25;
    for (let i = 0; i < 9; i++) {
      const y = y0 - i * 4.2;
      const xx = x0 * 1 + (x0 - 100) * i * 0.03;
      d += `M${f(xx - 2.4)} ${f(y)} q2.4 -3 4.8 0`;
    }
  }
  void g;
  return strokeD(d, c.hairLight, 1.1, 0.7);
}

/* ── ayrıntılar ── */
function marks(c: Ctx) {
  const { g } = c;
  const dot = (x: number, y: number, r: number, col: string, op = 1) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${col}" opacity="${op}"/>`;
  switch (c.L.mark) {
    case "cil": {
      let s = "";
      for (let i = 0; i < 60; i++) {
        const side = i % 2 ? 1 : -1;
        const x = 100 + side * (8 + c.rnd() * 30), y = g.E + 8 + c.rnd() * 22 - (Math.abs(x - 100) < 12 ? 6 : 0);
        s += dot(x, y, 0.5 + c.rnd() * 0.6, mix(c.skin, "#7A3E1E", 0.5), 0.45 + c.rnd() * 0.35);
      }
      return s;
    }
    case "ben":
      return dot(100 + g.mw + 4, g.My - 7, 1.3, "#3A2116", 0.85);
    case "ben_yanak":
      return dot(100 - g.cw + 18, g.E + 22, 1.4, "#3A2116", 0.85);
    case "kas_yarasi":
      return `<path d="M${f(100 - g.ex - 6)} ${f(g.B - 6)} L${f(100 - g.ex - 1)} ${f(g.B + 6)}" stroke="${mix(c.skin, "#FFFFFF", 0.4)}" stroke-width="1.8" stroke-linecap="round"/><path d="M${f(100 - g.ex - 6)} ${f(g.B - 6)} L${f(100 - g.ex - 1)} ${f(g.B + 6)}" stroke="${c.deep}" stroke-width="0.5" opacity="0.4" transform="translate(0.8 0)"/>`;
    case "yanak_yarasi":
      return `<path d="M${f(100 + g.cw - 20)} ${f(g.E + 10)} L${f(100 + g.cw - 12)} ${f(g.E + 28)}" stroke="${mix(c.skin, "#9A4A4A", 0.3)}" stroke-width="1.6" stroke-linecap="round" opacity="0.8"/>`;
    case "gamze":
      return blob(c, 100 - g.mw - 6, g.My + 2, 1.8, 3.2, c.deep, 0.5) + blob(c, 100 + g.mw + 6, g.My + 2, 1.8, 3.2, c.deep, 0.5);
    case "al_yanak":
      return blob(c, 100 - g.cw + 20, g.E + 24, 16, 11, "#E0505E", 0.3) + blob(c, 100 + g.cw - 20, g.E + 24, 16, 11, "#E0505E", 0.3);
    default:
      return "";
  }
}

/* ── gövde (boyun + forma) ── */
function body(c: Ctx, kit: { p: string; s: string }) {
  const { g } = c;
  const nw = 25;
  const neck = `M${f(100 - nw)} ${f(g.cy - 34)} C${f(100 - nw)} 200 ${f(100 - nw - 3)} 214 ${f(100 - nw - 6)} 222 L${f(100 + nw + 6)} 222 C${f(100 + nw + 3)} 214 ${f(100 + nw)} 200 ${f(100 + nw)} ${f(g.cy - 34)} Z`;
  const shirt = `M6 251 C8 226 30 213 62 208 C74 206 80 203 84 200 L116 200 C120 203 126 206 138 208 C170 213 192 226 194 251 Z`;
  const kp = kit.p;
  return (
    `<path d="${neck}" fill="${c.skin}"/>` +
    `<path d="${neck}" fill="${linear(c, [[0, c.deep, 0.65], [0.35, c.shadow, 0.3], [1, c.shadow, 0.1]])}"/>` +
    `<path d="${neck}" fill="${linear(c, [[0, c.light, 0.2], [0.3, c.light, 0], [0.7, c.shadow, 0], [1, c.deep, 0.35]], 0, 0, 1, 0)}"/>` +
    `<path d="${shirt}" fill="${kp}"/>` +
    `<path d="${shirt}" fill="${linear(c, [[0, "#FFFFFF", 0.22], [0.35, "#FFFFFF", 0], [0.75, "#000000", 0.12], [1, "#000000", 0.32]], 0, 0, 1, 0.4)}"/>` +
    strokeD(`M40 236 Q52 222 70 216 M150 244 Q154 228 146 214 M92 232 Q100 238 110 232`, "#000000", 2.4, 0.12) +
    `<path d="M84 200 Q100 222 116 200 L112 199 Q100 214 88 199 Z" fill="${kit.s}"/>` +
    `<path d="M88 199 Q100 214 112 199 Q100 206 88 199 Z" fill="${c.deep}" opacity="0.55"/>`
  );
}

/* ───────────────────────────── giriş ───────────────────────────── */

/** Çerçeveler (viewBox): göğüs, baş, göz-kaş, burun-ağız, alt yüz (sakal). */
export const LOOK_FRAMES = {
  bust: "0 0 200 250",
  head: "8 -14 184 222",
  eyes: "56 90 88 48",
  mouth: "60 126 80 60",
  beard: "22 106 156 140",
} as const;
export type LookFrame = keyof typeof LOOK_FRAMES;

/** Düzenleyicide her sekmenin küçük resim çerçevesi. */
export const TAB_FRAME: Record<LookPartKey, LookFrame> = {
  face: "head", skin: "head", hair: "head", hairColor: "head", brows: "eyes", eyes: "eyes", eyeColor: "eyes",
  nose: "mouth", mouth: "mouth", beard: "beard", mustache: "mouth", ears: "head", mark: "head",
};

export type LookSvgOptions = {
  /** Tek sayfada birden çok SVG varsa kimlikler çakışmasın. */
  uid?: string;
  /** Forma rengi (ana, yaka). Varsayılan ElitLig moru. */
  kit?: { p: string; s: string };
  frame?: LookFrame;
  /** Arka plan (yoksa saydam). */
  bg?: string;
};

/** Tipin SVG metni. */
export function lookSvg(input: Partial<Look> | null | undefined, opts: LookSvgOptions = {}) {
  const L = normalizeLook(input);
  const uid = (opts.uid ?? "lk").replace(/[^a-zA-Z0-9_-]/g, "");
  gradSeq = 0;
  const g = geometry(L);
  const shade = (L.adj?.skinShade ?? 0) / 10;
  const base = colorOf("skin", L.skin);
  const skin = shade > 0 ? mix(base, "#2A140C", shade * 0.3) : mix(base, "#FFF1E6", -shade * 0.3);
  const hs = (L.adj?.hairShade ?? 0) / 10;
  const hairBase = colorOf("hairColor", L.hairColor);
  const hair = hs > 0 ? mix(hairBase, "#0A0604", hs * 0.5) : mix(hairBase, "#FFF6E0", -hs * 0.35);
  const c: Ctx = {
    uid,
    defs: [],
    g,
    L,
    skin,
    shadow: mix(skin, "#5A2A20", 0.3),
    deep: mix(skin, "#2A120C", 0.55),
    light: mix(skin, "#FFFFFF", 0.35),
    hair,
    hairDark: mix(hair, "#000000", 0.45),
    hairLight: mix(hair, "#FFFFFF", lum(hair) > 0.6 ? 0.45 : 0.28),
    rnd: rng(JSON.stringify(L)),
  };
  const face = facePath(g);
  const kit = opts.kit ?? { p: "#5B3DF5", s: "#FFFFFF" };
  const hd = HAIRS[L.hair] ?? null;
  const v = (L.adj?.hairLength ?? 0) / 10;
  const hairTop = Boolean(hd && !hd.stubble);
  const shading = faceShading(c, face, hairTop);
  const parts = [
    "",
    opts.bg ? `<rect x="-50" y="-50" width="300" height="350" fill="${opts.bg}"/>` : "",
    opts.frame === "head" ? "" : body(c, kit),
    hd?.back ? hairLayer(c, hd.back(g, v), hd, "hb", false) : "",
    ears(c),
    `<path d="${face}" fill="${skin}"/>`,
    shading.body,
    marks(c),
    beard(c, face),
    mouth(c),
    nose(c),
    mustache(c),
    eyes(c),
    brows(c),
    hd?.sides ? `<g clip-path="${shading.clip}">${hairLayer(c, cap(g, 1.2, SIDE, hairline(g, "round", SIDE)), { ...hd, stubble: true }, "hs", true)}</g>` : "",
    hd ? hairLayer(c, hd.mass(g, v), hd, "hf", true) : "",
    L.hair === "orgu" ? cornrows(c) : "",
  ];
  parts[0] = `<defs>${c.defs.join("")}</defs>`;
  const vb = LOOK_FRAMES[opts.frame ?? "bust"] ?? LOOK_FRAMES.bust;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${parts.join("")}</svg>`;
}
