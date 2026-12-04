/**
 * SON KULLANILAN ARAÇLAR — Araçlar merkezinin "son açılanlar" şeridi.
 *
 * Her araç ToolAppHeader'ı açıldığında (AdminScreen `app="…"`) ziyaret
 * cihaza yazılır; en yenisi başta, tekrarsız, en çok 6 kayıt. Web'deki
 * karşılığı tools/ToolApp.js `recordToolVisit` (localStorage `tools:recent`).
 * Depolama hatası sessizce yutulur: son kullanılanlar yalnız kolaylıktır.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";

import { isToolAppKey, type ToolAppKey } from "@/lib/admin/toolApps";

const KEY = "elitlig.tools.recent";
export const RECENT_LIMIT = 6;

export interface RecentTool {
  key: ToolAppKey;
  at: number;
}

/** Saf birleştirme: ziyaret edileni başa alır, tekrarı ve fazlayı atar. */
export function pushRecent(list: RecentTool[], key: ToolAppKey, at = Date.now()): RecentTool[] {
  return [{ key, at }, ...list.filter((item) => item.key !== key)].slice(0, RECENT_LIMIT);
}

/** Depodan okunan veriyi süzer (bozuk/eski kayıtlar atılır). */
export function cleanRecents(raw: unknown): RecentTool[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  return raw
    .filter((item): item is RecentTool => !!item && isToolAppKey((item as RecentTool).key) && Number.isFinite((item as RecentTool).at))
    .filter((item) => (seen.has(item.key) ? false : (seen.add(item.key), true)))
    .slice(0, RECENT_LIMIT);
}

export async function readRecentTools(): Promise<RecentTool[]> {
  try {
    const text = await AsyncStorage.getItem(KEY);
    return text ? cleanRecents(JSON.parse(text)) : [];
  } catch {
    return [];
  }
}

// Ardışık ziyaretler sırayla yazılsın (okuma-yazma yarışında kayıt kaybolmasın).
let queue: Promise<void> = Promise.resolve();

export function recordToolVisit(key: ToolAppKey): Promise<void> {
  queue = queue.then(async () => {
    try {
      const next = pushRecent(await readRecentTools(), key);
      await AsyncStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // depolama kullanılamıyor: yok say
    }
  });
  return queue;
}

/** Türkçe harf duyarsız katlama (İ/ı, ş, ğ…) — araç araması için. */
export const foldTR = (text: string) =>
  text
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i")
    .replace(/ş/g, "s")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

/** Her sözcük ad/tanım/anahtar sözcüklerde geçmeli; ad eşleşmesi önde. */
export function matchToolApps<T extends { key: string; title: string; shortTitle: string; tagline: string }>(
  tools: T[],
  query: string,
  keywords: Record<string, string> = {}
): T[] {
  const words = foldTR(query).split(/\s+/).filter(Boolean);
  if (!words.length) return tools;
  return tools
    .map((tool) => {
      const name = foldTR(`${tool.shortTitle} ${tool.title}`);
      const all = `${name} ${foldTR(tool.tagline)} ${foldTR(keywords[tool.key] || "")}`;
      if (!words.every((w) => all.includes(w))) return null;
      const score = words.reduce((s, w) => s + (name.startsWith(w) ? 3 : name.includes(w) ? 2 : 1), 0);
      return { tool, score };
    })
    .filter((x): x is { tool: T; score: number } => !!x)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.tool);
}
