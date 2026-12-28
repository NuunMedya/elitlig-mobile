/**
 * NOT ÇİZİMLERİ — kalem paleti, araç tercihleri ve cihazdaki taslaklar.
 *
 * TASLAK: her çizgi önce cihaza yazılır, sunucuya biraz sonra gider. Bağlantı
 * yoksa ya da uygulama kapanırsa çizim taslakta durur; sayfa yeniden
 * açılınca kaldığı yerden sürer. Sunucu kaydı onaylayınca taslak silinir.
 *
 * Kalem renkleri VERİDİR (çizimin içine yazılır), tema rengi değildir; bu
 * yüzden lib/ altında durur (lib/admin/toolPalette.ts ile aynı gerekçe).
 */

import AsyncStorage from "@react-native-async-storage/async-storage";

export type DrawToolKind = "p" | "m" | "e" | "l" | "a" | "r" | "o" | "h";
export type PaperKind = "plain" | "lines" | "grid" | "dots" | "pitch";

export const PEN_COLORS: { key: string; label: string }[] = [
  { key: "#1b1b2f", label: "Siyah" },
  { key: "#6b7280", label: "Gri" },
  { key: "#dc2626", label: "Kırmızı" },
  { key: "#ea580c", label: "Turuncu" },
  { key: "#eab308", label: "Sarı" },
  { key: "#16a34a", label: "Yeşil" },
  { key: "#2563eb", label: "Mavi" },
  { key: "#7c3aed", label: "Mor" },
];

/** Kalınlık, sayfa birimiyle (sayfa genişliği 1000). */
export const PEN_WIDTHS = [2, 4, 7, 12] as const;
export const MARKER_WIDTHS = [14, 22, 32, 44] as const;
export const widthsOf = (kind: DrawToolKind): readonly number[] => (kind === "m" ? MARKER_WIDTHS : PEN_WIDTHS);

export const PAPERS: { key: PaperKind; label: string }[] = [
  { key: "plain", label: "Düz" },
  { key: "lines", label: "Çizgili" },
  { key: "grid", label: "Kareli" },
  { key: "dots", label: "Noktalı" },
  { key: "pitch", label: "Saha" },
];

export interface DrawPrefs {
  kind: DrawToolKind;
  /** Kalem ve şekiller aynı rengi kullanır; fosforlunun rengi ayrıdır. */
  color: string;
  markerColor: string;
  /** Kalınlık sırası (0-3). */
  width: number;
  markerWidth: number;
  finger: boolean;
  paper: PaperKind;
}

export const DEFAULT_PREFS: DrawPrefs = { kind: "p", color: "#1b1b2f", markerColor: "#eab308", width: 1, markerWidth: 1, finger: true, paper: "plain" };
const PREFS_KEY = "elitlig:drawing-prefs";

export async function loadPrefs(): Promise<DrawPrefs> {
  try {
    const raw = await AsyncStorage.getItem(PREFS_KEY);
    return raw ? { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<DrawPrefs>) } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}
export const savePrefs = (prefs: DrawPrefs) => void AsyncStorage.setItem(PREFS_KEY, JSON.stringify(prefs)).catch(() => undefined);

/* ───────────── taslaklar ───────────── */

/** Kayıtlı sayfa (id) ya da henüz sunucuya gitmemiş yeni sayfa (draft). */
export type DrawingTarget = { id: number } | { draft: string };

export interface DrawingDraft {
  doc: string;
  preview: string | null;
  /** Taslağın dayandığı sunucu sürümü (yeni sayfada 0). */
  version: number;
}

const PREFIX = "elitlig:drawing-draft:";
const keyOf = (noteId: number, target: DrawingTarget) => `${PREFIX}${noteId}:${"id" in target ? target.id : target.draft}`;

/** Yazma ve silme sırayla yürür: geç biten yazma, silinen taslağı geri getiremez. */
let queue: Promise<unknown> = Promise.resolve();
const enqueue = <T>(work: () => Promise<T>): Promise<T> => {
  const next = queue.then(work, work);
  queue = next.catch(() => undefined);
  return next;
};

export const newTarget = (): DrawingTarget => ({ draft: `new-${Date.now().toString(36)}` });

export const writeDraft = (noteId: number, target: DrawingTarget, draft: DrawingDraft) => enqueue(() => AsyncStorage.setItem(keyOf(noteId, target), JSON.stringify(draft)));

export const removeDraft = (noteId: number, target: DrawingTarget) => enqueue(() => AsyncStorage.removeItem(keyOf(noteId, target)));

export const readDraft = (noteId: number, target: DrawingTarget): Promise<DrawingDraft | null> =>
  enqueue(async () => {
    try {
      const raw = await AsyncStorage.getItem(keyOf(noteId, target));
      return raw ? (JSON.parse(raw) as DrawingDraft) : null;
    } catch {
      return null;
    }
  });

/** Şu an kaydedilmekte olan taslaklar: bölümde "kaydedilmedi" diye görünmez. */
export const busyDrafts = new Set<string>();

/** Sunucuya hiç gitmemiş yeni sayfalar (uygulama kapandı, bağlantı yoktu). */
export const listNewDrafts = (noteId: number): Promise<{ target: DrawingTarget; preview: string | null }[]> =>
  enqueue(async () => {
    const prefix = `${PREFIX}${noteId}:new-`;
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(prefix)).sort();
    const out: { target: DrawingTarget; preview: string | null }[] = [];
    for (const key of keys) {
      const draft = key.slice(prefix.length - "new-".length);
      if (busyDrafts.has(draft)) continue;
      try {
        const value = JSON.parse((await AsyncStorage.getItem(key)) ?? "null") as DrawingDraft | null;
        if (value) out.push({ target: { draft }, preview: value.preview });
      } catch {
        // okunamayan taslak gösterilmez
      }
    }
    return out;
  });
