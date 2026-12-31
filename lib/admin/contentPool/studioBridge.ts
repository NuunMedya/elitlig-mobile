/**
 * STÜDYO KÖPRÜSÜ — uygulama içi stüdyo sayfasıyla konuşmanın saf kısmı.
 * Sayfadaki karşılığı: elitlig-client src/utils/appStudio.js.
 *
 * GÜVENLİK
 *   · Pencere yalnız site kökeninde ve /icerik-havuzu/studyo altında gezer;
 *     başka adresten gelen mesaj okunmaz.
 *   · Komutlar sayfaya verilmeden önce sayfanın kökeni bir kez de sayfada
 *     denetlenir (gezinme ile enjeksiyon arasındaki yarış).
 *   · Oturum jetonu adrese yazılmaz; yalnız bu komutla verilir.
 *   · Gelen dosya görsel olmalıdır: boyut, parça sırası, toplam bayt ve dosya
 *     imzası tutmazsa kaydedilmez.
 */

export const STUDIO_PATH_PREFIX = "/icerik-havuzu/studyo";
export const MAX_FILE_BYTES = 40 * 1024 * 1024;
const MAX_CHUNKS = 400;
const MAX_CHUNK_CHARS = 1024 * 1024;

export interface StudioFileMeta {
  templateId: string;
  name: string;
  values: Record<string, string>;
}

export type StudioMessage =
  | { type: "studio:hello" | "studio:ready" | "studio:expired" }
  | { type: "studio:dirty"; dirty: boolean }
  | { type: "file:begin"; id: string; name: string; mime: string; size: number; chunks: number; index: number; count: number; meta: StudioFileMeta | null }
  | { type: "file:chunk"; id: string; i: number; data: string }
  | { type: "file:end"; id: string };

/** Adres "https://site/…" → köken ve yol; çözülemezse null. (Hermes'in URL'ine güvenilmez.) */
export function splitUrl(url: string): { origin: string; path: string } | null {
  const m = /^(https?:\/\/[^/?#\\@\s]+)([^?#]*)/i.exec(String(url ?? ""));
  return m ? { origin: m[1].toLowerCase(), path: m[2] || "/" } : null;
}

/** Pencerenin gidebileceği adres mi? */
export function isStudioUrl(url: string, base: string): boolean {
  const a = splitUrl(url);
  const b = splitUrl(base);
  if (!a || !b || a.origin !== b.origin) return false;
  return (a.path === STUDIO_PATH_PREFIX || a.path.startsWith(`${STUDIO_PATH_PREFIX}/`)) && !/(\.\.|%2e)/i.test(a.path);
}

export function parseStudioMessage(raw: string): StudioMessage | null {
  try {
    const m = JSON.parse(raw) as Record<string, unknown>;
    if (!m || typeof m !== "object") return null;
    switch (m.type) {
      case "studio:hello":
      case "studio:ready":
      case "studio:expired":
        return { type: m.type };
      case "studio:dirty":
        return { type: "studio:dirty", dirty: m.dirty === true };
      case "file:begin": {
        const nums = [m.size, m.chunks, m.index, m.count];
        if (typeof m.id !== "string" || typeof m.name !== "string" || typeof m.mime !== "string" || !nums.every((n) => Number.isInteger(n) && (n as number) >= 0)) return null;
        return { type: "file:begin", id: m.id, name: m.name, mime: m.mime, size: m.size as number, chunks: m.chunks as number, index: m.index as number, count: m.count as number, meta: cleanMeta(m.meta) };
      }
      case "file:chunk":
        return typeof m.id === "string" && Number.isInteger(m.i) && typeof m.data === "string" ? { type: "file:chunk", id: m.id, i: m.i as number, data: m.data } : null;
      case "file:end":
        return typeof m.id === "string" ? { type: "file:end", id: m.id } : null;
      default:
        return null;
    }
  } catch {
    return null;
  }
}

function cleanMeta(raw: unknown): StudioFileMeta | null {
  const m = raw as Partial<StudioFileMeta> | null;
  if (!m || typeof m !== "object") return null;
  const values: Record<string, string> = {};
  for (const [key, value] of Object.entries(m.values ?? {})) if (typeof value === "string") values[key] = value.slice(0, 200);
  return { templateId: String(m.templateId ?? "").slice(0, 60), name: String(m.name ?? "").slice(0, 80), values };
}

/** Sayfaya komut: köken sayfada da denetlenir. */
export function studioCommand(command: Record<string, unknown>, base: string): string {
  const origin = splitUrl(base)?.origin ?? "";
  // "</script>" ve satır ayırıcıları betiği bölemesin.
  const safe = JSON.stringify(command).replace(/[<\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
  return `(function(){if(window.top!==window||location.origin!==${JSON.stringify(origin)})return;if(window.ElitligAppCmd)window.ElitligAppCmd(${safe});})();true;`;
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const B64_INDEX = (() => {
  const table = new Int16Array(128).fill(-1);
  for (let i = 0; i < B64.length; i += 1) table[B64.charCodeAt(i)] = i;
  return table;
})();

export function base64ToBytes(text: string): Uint8Array {
  if (text.length % 4 !== 0) throw new Error("Bozuk veri");
  const pad = text.endsWith("==") ? 2 : text.endsWith("=") ? 1 : 0;
  const out = new Uint8Array((text.length / 4) * 3 - pad);
  const at = (i: number) => {
    const c = text.charCodeAt(i);
    const v = c < 128 ? B64_INDEX[c] : -1;
    if (v < 0) throw new Error("Bozuk veri");
    return v;
  };
  let o = 0;
  for (let i = 0; i < text.length; i += 4) {
    const last = i + 4 >= text.length;
    const a = (at(i) << 18) | (at(i + 1) << 12) | ((last && pad === 2 ? 0 : at(i + 2)) << 6) | (last && pad ? 0 : at(i + 3));
    out[o++] = a >> 16;
    if (o < out.length) out[o++] = (a >> 8) & 255;
    if (o < out.length) out[o++] = a & 255;
  }
  return out;
}

/** Dosya imzası: PNG ya da JPEG. */
export function imageKind(bytes: Uint8Array): "png" | "jpg" | null {
  if ([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => bytes[i] === b)) return "png";
  return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ? "jpg" : null;
}

export interface ReceivedImage {
  name: string;
  ext: "png" | "jpg";
  bytes: Uint8Array;
  index: number;
  count: number;
  meta: StudioFileMeta | null;
}

export type ReceiverReply = { reply: Record<string, unknown>; file?: ReceivedImage };

/** Parça birleştirici: aynı anda tek dosya; sıra dışı ya da fazla veri dosyayı düşürür. */
export function createReceiver() {
  let current: { begin: Extract<StudioMessage, { type: "file:begin" }>; bytes: Uint8Array; offset: number; next: number } | null = null;
  const fail = (id: string, message: string): ReceiverReply => {
    current = null;
    return { reply: { type: "file:error", id, message } };
  };
  return (m: StudioMessage): ReceiverReply | null => {
    if (m.type === "file:begin") {
      current = null;
      if (!/^image\/(png|jpeg)$/.test(m.mime)) return fail(m.id, "Uygulamaya yalnız görsel aktarılabilir.");
      if (m.size < 1 || m.size > MAX_FILE_BYTES || m.chunks < 1 || m.chunks > MAX_CHUNKS || m.count > 30) return fail(m.id, "Görsel çok büyük.");
      current = { begin: m, bytes: new Uint8Array(m.size), offset: 0, next: 0 };
      return { reply: { type: "file:ack", id: m.id, i: -1 } };
    }
    if (m.type !== "file:chunk" && m.type !== "file:end") return null;
    if (!current || current.begin.id !== m.id) return fail(m.id, "Aktarım yarıda kaldı, yeniden dene.");
    if (m.type === "file:chunk") {
      if (m.i !== current.next || m.data.length > MAX_CHUNK_CHARS) return fail(m.id, "Aktarım sırası bozuldu, yeniden dene.");
      try {
        const part = base64ToBytes(m.data);
        if (current.offset + part.length > current.bytes.length) return fail(m.id, "Görsel eksik ya da bozuk geldi.");
        current.bytes.set(part, current.offset);
        current.offset += part.length;
        current.next += 1;
      } catch {
        return fail(m.id, "Görsel eksik ya da bozuk geldi.");
      }
      return { reply: { type: "file:ack", id: m.id, i: m.i } };
    }
    const { begin, bytes, offset, next } = current;
    const ext = imageKind(bytes);
    if (next !== begin.chunks || offset !== begin.size || !ext) return fail(m.id, "Görsel eksik ya da bozuk geldi.");
    current = null;
    const name = begin.name.replace(/\.[a-z0-9]+$/i, "").replace(/[^a-z0-9-]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "elitlig-tasarim";
    return { reply: { type: "file:done", id: m.id }, file: { name, ext, bytes, index: begin.index, count: begin.count, meta: begin.meta } };
  };
}
