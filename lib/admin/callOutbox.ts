import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

import { getCalls } from "../api/admin/callCenter";
import { getDeskControl, saveConfirmation, saveDeskResult, undoDeskResult, type ConfirmInput, type ConfirmSaved, type DeskResultInput } from "../api/admin/callDesk";
import { salesDetails, saveSalesResult, undoSalesResult, type SalesResultInput, type SalesResultResponse } from "../api/admin/sales";
import { ApiError } from "../http";
import { errorText } from "./errors";
import { createOutbox, readStatus, type OutboxEntry, type SendFailure } from "./outboxCore";

/**
 * GÖRÜŞME GİDEN KUTUSU — uygulamadaki tek örnek (mantık: outboxCore.ts).
 * Bekleyenleri kökteki CallOutboxSync gönderir (açılışta, uygulama öne
 * gelince, bağlantı dönünce). Kutu kullanıcıya özeldir ve çıkışta da kalır
 * (iş kaybolmasın); telefon numarası saklanmaz, yalnız takım / aday kimliği
 * ve sonuç tutulur. 7 günde gönderilemeyen kaydın içeriği silinir.
 */

const KEY = (userId: number) => `elitlig.callOutbox.v1.${userId}`;
/** Telefon saati ile sunucu saati arasındaki olası fark. */
const CLOCK_SLACK = 3 * 60_000;

function classify(error: unknown): SendFailure {
  const message = errorText(error, "Kaydedilemedi.");
  if (!(error instanceof ApiError)) return { kind: "reject", message, ambiguous: false };
  return { ...readStatus(error.status, error.code), message, code: error.code, details: salesDetails(error) };
}

/** Bekleyen kayıt telefona yazılamadığında gösterilir. */
export const UNSTORED = "Bağlantı yok ve telefona da kaydedilemedi (yer dolu olabilir). Gönderilene kadar uygulamayı kapatmayın.";

let me: number | null = null;

export const callOutbox = createOutbox({
  read: (userId) => AsyncStorage.getItem(KEY(userId)),
  write: (userId, value) => (value === "[]" ? AsyncStorage.removeItem(KEY(userId)) : AsyncStorage.setItem(KEY(userId), value)),
  classify,
  send: (entry) => {
    const body = { ...entry.body, client_id: entry.id };
    if (entry.type === "sales") return saveSalesResult(body as unknown as SalesResultInput);
    if (entry.type === "desk") return saveDeskResult(body as unknown as DeskResultInput);
    // Teyit ucu client_id'yi yalnız yeni sunucuda tanır; eskisinde `already` ile bakılır.
    return saveConfirmation((entry.idempotent ? body : entry.body) as unknown as ConfirmInput);
  },
  async already(entry) {
    if (entry.type === "confirm") {
      const body = entry.body as unknown as ConfirmInput;
      if (body.status === "clear") return { found: false };
      const control = await getDeskControl();
      const match = control.matches.find((m) => m.slot.venue_public_id === body.venueId && m.slot.date === body.date && m.slot.hour === body.hour && m.slot.minute === body.minute);
      const saved = match?.teams.find((t) => t.team_id === body.teamId)?.confirmation;
      return { found: Boolean(saved && saved.status === body.status && new Date(saved.at).getTime() >= entry.createdAt - CLOCK_SLACK), data: { call_id: saved?.call_id } };
    }
    if (entry.type !== "desk") return { found: false };
    const body = entry.body as unknown as DeskResultInput;
    const { items } = await getCalls(body.teamId, 20);
    const same = (items as (typeof items[number] & { created_by?: number })[]).find(
      (c) =>
        c.outcome === body.outcome &&
        (c.note || "").trim() === (body.note || "").trim() &&
        (c.created_by == null || Number(c.created_by) === me) &&
        new Date(c.created_at || 0).getTime() >= entry.createdAt - CLOCK_SLACK
    );
    return { found: Boolean(same), data: same ? { item: { call_id: same.call_id } } : undefined };
  },
  async undo(entry, data) {
    if (entry.type === "confirm") {
      const { venueId, date, hour, minute, teamId } = entry.body as unknown as ConfirmInput;
      const done = data as ConfirmSaved | undefined;
      if (done?.undone || done?.repeated) return;
      // Sunucu yalnız bu aramanın teyidini geri alır; araya başkası girdiyse 409 CONFIRM_CHANGED verir.
      const at = { venueId, date, hour, minute, teamId, call_id: done?.call_id ?? undefined };
      const back = entry.before ? { ...at, status: entry.before.status as ConfirmInput["status"], note: entry.before.note || undefined } : null;
      // Yeni sunucu önceki durumu arama yazmadan döndürür; eskisinde silip yeniden yazılır.
      if (entry.idempotent) {
        await saveConfirmation({ ...(back ?? { ...at, status: "clear" as const }), restore: true });
        return;
      }
      await saveConfirmation({ ...at, status: "clear" });
      if (back) await saveConfirmation({ ...back, call_id: undefined });
      return;
    }
    if ((data as { undone?: boolean } | undefined)?.undone) return;
    if (entry.type === "sales") {
      const id = (data as SalesResultResponse | undefined)?.result?.id;
      if (id != null) await undoSalesResult(id, entry.body.city_id as number | undefined);
      return;
    }
    const callId = (data as { item?: { call_id?: string } } | undefined)?.item?.call_id;
    if (callId) await undoDeskResult(callId);
  },
});

export function openCallOutbox(userId: number | null) {
  me = userId;
  return callOutbox.open(userId);
}

export const useCallOutbox = (): OutboxEntry[] => useSyncExternalStore(callOutbox.subscribe, callOutbox.get, callOutbox.get);
