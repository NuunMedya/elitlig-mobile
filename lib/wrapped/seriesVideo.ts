/**
 * YILIN ÖZETİ — TÜM SERİYİ TEK VİDEO OLARAK PAYLAŞ.
 *
 * Akış: ekran her kareyi animasyonsuz son hâliyle 1080×1920 JPEG olarak
 * yakalar (çağıran `capture(i)`) → kareler sunucuya yüklenir
 * (POST /api/wrapped/video) → sunucu ffmpeg ile geçişli, hafif yakınlaşmalı
 * bir MP4 kurgular → istemci hazır olana dek yoklar → MP4 önbelleğe indirilir
 * → yerel paylaşım sayfası açılır (Instagram, WhatsApp, "Videoyu kaydet").
 *
 * NEDEN SUNUCUDA: cihazda video kodlamak yeni bir yerel modül ister (mağaza
 * sürümü). Bu yol yalnız mağazadaki derlemede bulunan modülleri kullanır:
 * view-shot, expo-file-system (legacy), expo-sharing — OTA ile gider.
 */

import * as Sharing from "expo-sharing";

import { getWrappedVideo, requestWrappedVideo } from "@/lib/api/wrapped";
import type { VideoState } from "@/components/wrapped/ShareSheet";

const POLL_MS = 2000;
const POLL_LIMIT_MS = 4 * 60_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function shareSeriesVideo(opts: {
  year: number;
  count: number;
  capture: (index: number) => Promise<string>;
  onState: (state: VideoState) => void;
  isCancelled: () => boolean;
}): Promise<"shared" | "cancelled"> {
  const { year, count, capture, onState, isCancelled } = opts;

  // 1 · Kareler (ilerlemenin %0–35'i)
  const frames: string[] = [];
  for (let i = 0; i < count; i++) {
    if (isCancelled()) return "cancelled";
    onState({ phase: "capturing", progress: (i / count) * 0.35 });
    frames.push(await capture(i));
  }

  // 2 · Yükleme (%35–50)
  onState({ phase: "uploading", progress: 0.4 });
  let job = await requestWrappedVideo(year, frames);

  // 3 · Sunucu kurgusu (%50–90)
  const began = Date.now();
  while (job.status !== "ready") {
    if (job.status === "failed") throw new Error(job.error || "Video hazırlanamadı.");
    if (isCancelled()) return "cancelled";
    if (Date.now() - began > POLL_LIMIT_MS) throw new Error("Video beklenenden uzun sürdü. Biraz sonra tekrar dene.");
    onState({ phase: "rendering", progress: 0.5 + ((job.progress ?? 0) / 100) * 0.4 });
    await sleep(POLL_MS);
    job = await getWrappedVideo(job.id);
  }
  if (!job.url) throw new Error("Video adresi alınamadı.");

  // 4 · İndir ve paylaş (%90–100)
  onState({ phase: "downloading", progress: 0.92 });
  const FileSystem = await import("expo-file-system/legacy");
  const target = `${FileSystem.cacheDirectory}elitlig-${year}-ozetim-${job.id}.mp4`;
  const info = await FileSystem.getInfoAsync(target).catch(() => null);
  if (!info?.exists) await FileSystem.downloadAsync(job.url, target);
  onState({ phase: "downloading", progress: 1 });
  if (!(await Sharing.isAvailableAsync())) throw new Error("Bu cihazda paylaşım kapalı.");
  await Sharing.shareAsync(target, { mimeType: "video/mp4", UTI: "public.mpeg-4", dialogTitle: `${year} özetimi paylaş` });
  return "shared";
}
