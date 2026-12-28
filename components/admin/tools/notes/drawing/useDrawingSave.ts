/**
 * ÇİZİM KAYDI — önce cihaz, sonra sunucu.
 *
 *   record(): her değişiklikte taslağı hemen cihaza yazar, sunucu kaydını
 *             SERVER_DELAY sonrasına kurar (vuruş verisi büyüktür, her çizgide
 *             gönderilmez).
 *   save():   bekleyeni sırayla gönderir; aynı anda tek istek yürür.
 *
 * ÇAKIŞMA (409): sayfa başka yerde değiştiyse çizim YENİ SAYFA olarak
 * kaydedilir; iki taraf da korunur. Yanıtı kaybolan kendi kaydımız da 409
 * üretir; sunucudaki veri gönderdiğimizle aynıysa yalnız sürüm alınır.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { errorText } from "@/lib/admin/errors";
import { createDrawing, getDrawing, updateDrawing } from "@/lib/api/admin/tools";
import { ApiError } from "@/lib/http";
import { busyDrafts, removeDraft, writeDraft, type DrawingTarget } from "@/lib/notes/drawing";

const SERVER_DELAY = 5000;
const RETRY_DELAY = 20_000;

export type DrawingSaveState = "idle" | "dirty" | "saving" | "saved" | { error: string };

interface Page {
  doc: string;
  preview: string | null;
  empty: boolean;
}

/** Tekrar denemek sonucu değiştirmez. */
const isFinal = (error: unknown) => error instanceof ApiError && error.status >= 400 && error.status < 500 && ![401, 408, 429].includes(error.status);

export function useDrawingSave(noteId: number, initial: DrawingTarget, onNotice: (text: string) => void) {
  const [state, setState] = useState<DrawingSaveState>("idle");
  const target = useRef<DrawingTarget>(initial);
  const version = useRef(0);
  /** Son bilinen belge: aynısı yeniden kaydedilmez. */
  const known = useRef<string | null>(null);
  const sent = useRef<string | null>(null);
  const pending = useRef<Page | null>(null);
  const running = useRef<Promise<boolean> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closed = useRef(false);
  const notice = useRef(onNotice);
  notice.current = onNotice;

  const schedule = useCallback((delay: number) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void saveRef.current(), delay);
  }, []);

  const send = useCallback(
    async (page: Page): Promise<void> => {
      const at = target.current;
      const body = { data: page.doc, preview: page.preview };
      if ("draft" in at) {
        // Hiç çizilmemiş yeni sayfa sunucuda açılmaz.
        if (page.empty) return void (await removeDraft(noteId, at));
        const item = await createDrawing(noteId, body);
        target.current = { id: item.id };
        version.current = item.version;
        await removeDraft(noteId, at);
        // Kayıt sürerken çizilen kısım artık kayıtlı sayfanın taslağıdır.
        const later = pending.current as Page | null;
        if (later) await writeDraft(noteId, target.current, { doc: later.doc, preview: later.preview, version: version.current });
        return;
      }
      const previous = sent.current;
      sent.current = page.doc;
      try {
        version.current = (await updateDrawing(noteId, at.id, { ...body, base_version: version.current })).version;
      } catch (error) {
        const conflict = error instanceof ApiError && error.status === 409;
        const gone = error instanceof ApiError && error.code === "DRAWING_NOT_FOUND";
        if (!conflict && !gone) throw error;
        if (conflict) {
          const current = await getDrawing(noteId, at.id);
          if (current.data === page.doc || (previous != null && current.data === previous)) {
            version.current = current.version;
            if (current.data !== page.doc) return send(page);
            if (!pending.current) await removeDraft(noteId, at);
            return;
          }
        }
        const copy = await createDrawing(noteId, body);
        await removeDraft(noteId, at);
        target.current = { id: copy.id };
        version.current = copy.version;
        notice.current(conflict ? "Bu sayfa başka yerde de değişmiş; çizimin yeni sayfa olarak kaydedildi." : "Bu sayfa silinmiş; çizimin yeni sayfa olarak kaydedildi.");
        return;
      }
      if (!pending.current) await removeDraft(noteId, at);
    },
    [noteId]
  );

  /** true: bekleyen kalmadı. */
  const save = useCallback((): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current);
    if (running.current) return running.current;
    if (!pending.current) return Promise.resolve(true);
    const run = async () => {
      while (pending.current) {
        const page: Page = pending.current;
        pending.current = null;
        setState("saving");
        try {
          await send(page);
        } catch (error) {
          pending.current = pending.current ?? page;
          setState({ error: errorText(error, "Kaydedilemedi.") });
          if (!closed.current && !isFinal(error)) schedule(RETRY_DELAY);
          return false;
        }
      }
      setState("saved");
      return true;
    };
    running.current = run().finally(() => {
      running.current = null;
    });
    return running.current;
  }, [send, schedule]);
  const saveRef = useRef(save);
  saveRef.current = save;

  const record = useCallback(
    (page: Page) => {
      if (page.doc === known.current) return;
      known.current = page.doc;
      // Yeni sayfada henüz çizgi yoksa taslak da gerekmez.
      if (page.empty && "draft" in target.current && !pending.current && !running.current) return void removeDraft(noteId, target.current);
      pending.current = page;
      void writeDraft(noteId, target.current, { doc: page.doc, preview: page.preview, version: version.current }).catch(() => undefined);
      setState("dirty");
      schedule(SERVER_DELAY);
    },
    [noteId, schedule]
  );

  /** Açılıştaki belge. `draft`: sunucuya gitmemiş taslaktan geldi, hemen gönderilir. */
  const start = useCallback(
    (page: { doc: string | null; preview: string | null; version: number; draft: boolean }) => {
      known.current = page.doc;
      version.current = page.version;
      if (page.draft && page.doc) {
        pending.current = { doc: page.doc, preview: page.preview, empty: false };
        sent.current = page.doc;
        void saveRef.current();
      }
    },
    []
  );

  useEffect(() => {
    const draft = "draft" in initial ? initial.draft : null;
    if (draft) busyDrafts.add(draft);
    return () => {
      closed.current = true;
      if (timer.current) clearTimeout(timer.current);
      // Son kayıt ekran kapandıktan sonra da sürer; taslak o bitince serbest kalır.
      void (running.current ?? Promise.resolve()).finally(() => draft && busyDrafts.delete(draft));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return useMemo(() => ({ state, record, start, save, latest: () => known.current }), [state, record, start, save]);
}
