/**
 * SON AÇILAN TABLOLAR — cihazda tutulan kimlik listesi (en yenisi başta).
 *
 * Düzenleyici bir tabloyu açınca kimlik başa alınır; liste ekranı "Son"
 * bölümünü ve girişteki "Son açılanlar" şeridini buradan kurar. Sunucuda
 * "son açılma" zamanı yoktur (yalnız updatedAt), bu yüzden cihaz yerelidir.
 * Depolama hatası sessizce yutulur: yalnız kolaylıktır.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "elitlig.sheets.recent";
export const SHEET_RECENT_LIMIT = 12;

export const pushRecentId = (list: number[], id: number): number[] => [id, ...list.filter((x) => x !== id)].slice(0, SHEET_RECENT_LIMIT);

export async function readRecentSheets(): Promise<number[]> {
  try {
    const text = await AsyncStorage.getItem(KEY);
    const raw = text ? JSON.parse(text) : [];
    return Array.isArray(raw) ? raw.filter((x): x is number => Number.isFinite(x)).slice(0, SHEET_RECENT_LIMIT) : [];
  } catch {
    return [];
  }
}

let queue: Promise<void> = Promise.resolve();

export function recordSheetVisit(id: number): Promise<void> {
  queue = queue.then(async () => {
    try {
      await AsyncStorage.setItem(KEY, JSON.stringify(pushRecentId(await readRecentSheets(), id)));
    } catch {
      // yok say
    }
  });
  return queue;
}
