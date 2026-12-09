/**
 * TİPİM — oyuncunun gerçekçi resim tarzındaki portresi (yüz, ten, saç, sakal…).
 *
 * Bu dosya BAĞIMSIZDIR (içe aktarım yok): parça kataloğu (LOOK_PARTS), tip
 * doğrulama/varsayılan ve katman eşlemesi (lookLayers → resim yolları) burada.
 * Katman resimleri scripts/tipim-assets ile üretilir, elitlig-client
 * public/tipim/<sürüm> altında yayınlanır. `npm run check:look` her seçeneğin
 * katmanının yayın listesinde olduğunu denetler.
 *
 * Sunucu: elitlig-server services/look/catalog.js AYNI anahtar ve seçenek
 * kimliklerini taşır (PUT /api/puzzle/look onlarla doğrular). Yeni seçenek =
 * iki tarafa da SONUNA eklenir (ve katmanları üretilir); kimlik
 * değişmez/silinmez (kayıtlı tipler bozulmasın).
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

/* ───────────────────────────── katmanlar ───────────────────────────── */

/**
 * Portre, aynı tuvalde (480×600) hizalı saydam resim katmanlarının üst üste
 * konmasıyla oluşur. Katmanlar bir kez üretilip web sitesinde
 * (elitlig-client public/tipim/v1) yayınlanır; uygulama yalnızca dizer.
 *
 * Ten 4 gruba ayrılır (yüz ayrıntıları her grup için ayrı boyandı):
 * A t1–t2, B t3–t5, C t6–t7, D t8–t10. Yüz şekline göre esneyen katmanlar
 * (kulak, ayrıntı, sakal) her yüz şekli için ayrıdır. Saç, kaş, sakal ve
 * bıyık saç rengini alır.
 */
export const LOOK_CANVAS = { w: 480, h: 600 } as const;
export const LOOK_ASSET_VERSION = "v1";

const SKIN_GROUP: Record<string, string> = { t1: "A", t2: "A", t3: "B", t4: "B", t5: "B", t6: "C", t7: "C", t8: "D", t9: "D", t10: "D" };
export const skinGroup = (skin: string) => SKIN_GROUP[skin] ?? "B";

/** Tipin katman yolları, alttan üste (taban URL'si olmadan, ör. "base/oval_t4.webp"). */
export function lookLayers(input: Partial<Look> | null | undefined): string[] {
  const L = normalizeLook(input);
  const g = skinGroup(L.skin);
  const out = [`base/${L.face}_${L.skin}.webp`];
  if (L.ears !== "normal") out.push(`ears/${L.ears}_${L.face}_${g}.webp`);
  out.push(`nose/${L.nose}_${g}.webp`, `mouth/${L.mouth}_${g}.webp`, `eyes/${L.eyes}_${g}_${L.eyeColor}.webp`);
  if (L.mark !== "yok") out.push(`mark/${L.mark}_${L.face}_${g}.webp`);
  out.push(`brows/${L.brows}_${g}_${L.hairColor}.webp`);
  if (L.beard !== "yok") out.push(`beard/${L.beard}_${L.face}_${g}_${L.hairColor}.webp`);
  if (L.mustache !== "yok") out.push(`mustache/${L.mustache}_${g}_${L.hairColor}.webp`);
  if (L.hair !== "kel") out.push(`hair/${L.hair}_${L.hairColor}.webp`);
  return out;
}

/** Çerçeveler: tuvalin (480×600) gösterilen dikdörtgeni [x, y, w, h]. */
export const LOOK_FRAMES = {
  bust: [0, 0, 480, 600],
  head: [100, 85, 280, 350],
  eyes: [150, 180, 180, 105],
  mouth: [175, 230, 130, 150],
  beard: [120, 235, 240, 220],
} as const;
export type LookFrame = keyof typeof LOOK_FRAMES;

/** Düzenleyicide her sekmenin küçük resim çerçevesi. */
export const TAB_FRAME: Record<LookPartKey, LookFrame> = {
  face: "head", skin: "head", hair: "bust", hairColor: "head", brows: "eyes", eyes: "eyes", eyeColor: "eyes",
  nose: "mouth", mouth: "mouth", beard: "beard", mustache: "mouth", ears: "head", mark: "head",
};
