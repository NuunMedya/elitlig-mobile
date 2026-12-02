/**
 * YILIN ÖZETİ — TÜM SERİYİ TEK VİDEO OLARAK PAYLAŞ.
 *
 * Akış: kareler animasyonsuz son hâlleriyle 720×1280 JPEG olarak yakalanır
 * (çağıranın `capture(i)`) → tek istekte sunucuya yüklenir (POST
 * /api/wrapped/video) → sunucu geçişli MP4 kurgular → hazır olana dek
 * yoklanır → MP4 önbelleğe indirilir → yerel paylaşım sayfası.
 *
 * HIZ (ilk sürümde paylaşım uzun sürüp tıkanıyordu):
 *   · Kareler 720×1280 JPEG (video da 720p): yükleme ~4 kat küçük, Heroku'nun
 *     30 sn istek sınırına takılmaz.
 *   · Ekran, paylaşım paneli AÇILDIĞI anda `prepareSeriesVideo`ı arka planda
 *     başlatır; "Tüm seri"ye basıldığında iş çoğunlukla bitmiş olur.
 *   · Sonuç cihazda saklanır (yıl + veri tarihi + kare dizisi): aynı gün tekrar
 *     paylaşım anında açılır, video yeniden üretilmez.
 *
 * Yalnız mağaza derlemesindeki modüller: view-shot, expo-file-system (legacy),
 * expo-sharing, AsyncStorage — OTA ile gider.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Sharing from "expo-sharing";

import { getWrappedVideo, requestWrappedVideo } from "@/lib/api/wrapped";
import type { VideoState } from "@/components/wrapped/ShareSheet";

const POLL_MS = 1500;
const POLL_LIMIT_MS = 4 * 60_000;
const CACHE_KEY = "elitlig.wrapped.video.v1";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface Cached {
  key: string;
  file: string;
}

async function readCache(key: string): Promise<string | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    const cached = raw ? (JSON.parse(raw) as Cached) : null;
    if (!cached || cached.key !== key) return null;
    const FileSystem = await import("expo-file-system/legacy");
    const info = await FileSystem.getInfoAsync(cached.file);
    return info.exists ? cached.file : null;
  } catch {
    return null;
  }
}

/**
 * Videoyu hazırlar ve cihazdaki dosya yolunu döndürür (paylaşmaz).
 * `key`: veri değişince önbelleği geçersiz kılan imza.
 */
export async function prepareSeriesVideo(opts: {
  year: number;
  key: string;
  count: number;
  capture: (index: number) => Promise<string>;
  onState: (state: VideoState) => void;
  isCancelled: () => boolean;
}): Promise<string | null> {
  const { year, key, count, capture, onState, isCancelled } = opts;

  const cached = await readCache(key);
  if (cached) {
    onState({ phase: "ready", progress: 1 });
    return cached;
  }

  // 1 · Kareler (%0–30)
  const frames: string[] = [];
  for (let i = 0; i < count; i++) {
    if (isCancelled()) return null;
    onState({ phase: "capturing", progress: (i / count) * 0.3 });
    frames.push(await capture(i));
  }

  // 2 · Yükleme (%30–45)
  if (isCancelled()) return null;
  onState({ phase: "uploading", progress: 0.35 });
  let job = await requestWrappedVideo(year, frames);

  // 3 · Sunucu kurgusu (%45–90)
  const began = Date.now();
  while (job.status !== "ready") {
    if (job.status === "failed") throw new Error(job.error || "Video hazırlanamadı.");
    if (isCancelled()) return null;
    if (Date.now() - began > POLL_LIMIT_MS) throw new Error("Video beklenenden uzun sürdü. Biraz sonra tekrar dene.");
    onState({ phase: "rendering", progress: 0.45 + ((job.progress ?? 0) / 100) * 0.45 });
    await sleep(POLL_MS);
    job = await getWrappedVideo(job.id);
  }
  if (!job.url) throw new Error("Video adresi alınamadı.");

  // 4 · İndir (%90–100)
  onState({ phase: "downloading", progress: 0.92 });
  const FileSystem = await import("expo-file-system/legacy");
  const target = `${FileSystem.cacheDirectory}elitlig-${year}-ozetim-${job.id}.mp4`;
  const info = await FileSystem.getInfoAsync(target).catch(() => null);
  if (!info?.exists) await FileSystem.downloadAsync(job.url, target);
  await AsyncStorage.setItem(CACHE_KEY, JSON.stringify({ key, file: target } satisfies Cached)).catch(() => undefined);
  onState({ phase: "ready", progress: 1 });
  return target;
}

export async function shareVideoFile(file: string, year: number): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error("Bu cihazda paylaşım kapalı.");
  await Sharing.shareAsync(file, { mimeType: "video/mp4", UTI: "public.mpeg-4", dialogTitle: `${year} özetimi paylaş` });
}
