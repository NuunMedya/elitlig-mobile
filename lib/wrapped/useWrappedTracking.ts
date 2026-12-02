/**
 * YILIN ÖZETİ — ÖLÇÜM (admin ▸ 2026 Wrapped Analizi).
 *
 * Olaylar biriktirilip toplu gönderilir (POST /api/wrapped/events):
 *   open           ekran açıldı (oturum başına bir kez)
 *   slide          bir kare görüldü (kare başına bir kez)
 *   complete       son kareye ulaşıldı
 *   share_image    kare görsel olarak paylaşıldı (hangi kare)
 *   video_requested / share_video   tüm seri videosu istendi / paylaşıldı
 * Gönderim hatası kullanıcıya yansımaz; önizleme (demo) modunda hiç gönderilmez.
 */

import { useCallback, useEffect, useRef } from "react";

import { sendWrappedEvents, type WrappedEventKind } from "@/lib/api/wrapped";

const FLUSH_MS = 4000;

export function useWrappedTracking(year: number, isPlayer: boolean, enabled: boolean) {
  const queue = useRef<{ kind: WrappedEventKind; slide?: string }[]>([]);
  const seen = useRef(new Set<string>());

  const flush = useCallback(() => {
    if (!enabled || !queue.current.length) return;
    const batch = queue.current.splice(0, 40);
    void sendWrappedEvents(year, isPlayer, batch);
  }, [enabled, year, isPlayer]);

  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(flush, FLUSH_MS);
    return () => {
      clearInterval(timer);
      flush();
    };
  }, [enabled, flush]);

  /** `once`: aynı olay+kare oturumda bir kez kaydedilir. */
  return useCallback(
    (kind: WrappedEventKind, slide?: string, once = false) => {
      if (!enabled) return;
      const key = `${kind}:${slide ?? ""}`;
      if (once) {
        if (seen.current.has(key)) return;
        seen.current.add(key);
      }
      queue.current.push(slide ? { kind, slide } : { kind });
      if (kind.startsWith("share") || kind === "complete" || kind === "video_requested") flush();
    },
    [enabled, flush],
  );
}
