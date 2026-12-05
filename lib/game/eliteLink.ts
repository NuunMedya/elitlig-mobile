/**
 * ELITELEAGUE arkadaş maçı — iki telefon arası veri yolu.
 *
 * Önce DOĞRUDAN bağlanmayı dener (WebRTC veri kanalı, telefondan telefona):
 * sunucu yalnız el sıkışmayı (SDP teklif/yanıt, ICE adayları) sohbet
 * soketinin game:relay olayıyla taşır. Bağlantı kurulamazsa (bazı mobil
 * ağlar doğrudan bağlantıya izin vermez, ya da derlemede WebRTC yoksa) her
 * şey eskisi gibi sunucu üzerinden gider; geçiş maçı kesmez.
 *
 * İki kanal:
 *   hızlı  sırasız, tekrarsız (kare, kumanda, gecikme ölçümü: eskiyen veri
 *          tekrar gönderilmez; alıcı sıra numarasıyla eskisini atar)
 *   kesin  sıralı, güvenilir (pas/şut basışı, maç sonu…)
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

import { emitGameRelay } from "@/lib/chatSocket";
import { loadWebRtc } from "@/lib/webrtc";

export type LinkMode = "server" | "direct";

/** Hızlı kanaldan gidenler (kaybolsa da olur). */
const FAST = new Set(["s", "i", "p", "q"]);

export interface GameLink {
  /** Oyun mesajı (doğrudan yol açıksa oradan, değilse sunucudan). */
  send: (d: Record<string, unknown>) => void;
  /** Sunucudan gelen {k:"rtc"} el sıkışma mesajı. */
  signal: (d: Record<string, unknown>) => void;
  /** Kurucu: doğrudan bağlantıyı başlat (konuk dinlemeye başlayınca). */
  offer: () => void;
  mode: () => LinkMode;
  close: () => void;
}

export function createGameLink(opts: {
  duelId: number;
  role: "host" | "guest";
  iceServers: unknown[] | null | undefined;
  onMessage: (d: Record<string, unknown>) => void;
  onMode: (mode: LinkMode) => void;
}): GameLink {
  const rtc = loadWebRtc();
  let pc: any = null;
  let fast: any = null;
  let sure: any = null;
  let closed = false;
  let offered = false;
  let remoteSet = false;
  const pending: any[] = [];
  let mode: LinkMode = "server";

  const relay = (d: Record<string, unknown>) => emitGameRelay(opts.duelId, d);
  const setMode = (next: LinkMode) => {
    if (next === mode) return;
    mode = next;
    opts.onMode(next);
  };
  const isOpen = (ch: any) => ch && ch.readyState === "open";
  const refresh = () => setMode(isOpen(fast) && isOpen(sure) ? "direct" : "server");

  const wire = (ch: any) => {
    ch.addEventListener("open", refresh);
    ch.addEventListener("close", refresh);
    ch.addEventListener("error", refresh);
    ch.addEventListener("message", (e: any) => {
      try {
        const d = JSON.parse(String(e?.data ?? ""));
        if (d && typeof d === "object") opts.onMessage(d);
      } catch {
        /* bozuk paket: yok say */
      }
    });
  };

  const ensurePc = () => {
    if (pc || !rtc || closed) return pc;
    try {
      pc = new rtc.RTCPeerConnection({ iceServers: Array.isArray(opts.iceServers) && opts.iceServers.length ? opts.iceServers : [{ urls: "stun:stun.l.google.com:19302" }] });
    } catch {
      pc = null;
      return null;
    }
    pc.addEventListener("icecandidate", (e: any) => {
      if (e?.candidate) relay({ k: "rtc", c: typeof e.candidate.toJSON === "function" ? e.candidate.toJSON() : e.candidate });
    });
    pc.addEventListener("connectionstatechange", () => {
      if (pc && (pc.connectionState === "failed" || pc.connectionState === "closed")) setMode("server");
    });
    pc.addEventListener("datachannel", (e: any) => {
      const ch = e?.channel;
      if (!ch) return;
      if (ch.label === "fast") fast = ch;
      else if (ch.label === "sure") sure = ch;
      wire(ch);
      refresh();
    });
    return pc;
  };

  const addCandidate = (c: any) => {
    if (!pc || !rtc) return;
    try {
      void pc.addIceCandidate(new rtc.RTCIceCandidate(c)).catch(() => undefined);
    } catch {
      /* geçersiz aday */
    }
  };

  return {
    send(d) {
      const k = String(d.k ?? "");
      const ch = FAST.has(k) ? fast : sure;
      if (isOpen(ch)) {
        try {
          ch.send(JSON.stringify(d));
          return;
        } catch {
          refresh();
        }
      }
      relay(d);
    },
    offer() {
      if (opts.role !== "host" || offered || closed || !ensurePc()) return;
      offered = true;
      try {
        fast = pc.createDataChannel("fast", { ordered: false, maxRetransmits: 0 });
        sure = pc.createDataChannel("sure", { ordered: true });
        wire(fast);
        wire(sure);
      } catch {
        return;
      }
      void (async () => {
        try {
          const desc = await pc.createOffer({});
          await pc.setLocalDescription(desc);
          relay({ k: "rtc", sdp: { type: desc.type, sdp: desc.sdp } });
        } catch {
          /* doğrudan yol yok: sunucu yolu sürer */
        }
      })();
    },
    signal(d) {
      if (closed || !rtc) return;
      const sdp = d.sdp as { type?: string; sdp?: string } | undefined;
      if (sdp && sdp.type && sdp.sdp) {
        void (async () => {
          try {
            if (sdp.type === "offer") {
              if (opts.role !== "guest" || remoteSet || !ensurePc()) return;
              await pc.setRemoteDescription(new rtc.RTCSessionDescription(sdp));
              remoteSet = true;
              pending.splice(0).forEach(addCandidate);
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              relay({ k: "rtc", sdp: { type: answer.type, sdp: answer.sdp } });
            } else if (sdp.type === "answer" && opts.role === "host" && pc && !remoteSet) {
              await pc.setRemoteDescription(new rtc.RTCSessionDescription(sdp));
              remoteSet = true;
              pending.splice(0).forEach(addCandidate);
            }
          } catch {
            /* el sıkışma başarısız: sunucu yolu sürer */
          }
        })();
        return;
      }
      if (d.c) {
        if (remoteSet) addCandidate(d.c);
        else if (pending.length < 40) pending.push(d.c);
      }
    },
    mode: () => mode,
    close() {
      closed = true;
      for (const ch of [fast, sure]) {
        try {
          ch?.close();
        } catch {
          /* zaten kapalı */
        }
      }
      try {
        pc?.close();
      } catch {
        /* zaten kapalı */
      }
      pc = fast = sure = null;
      mode = "server";
    },
  };
}
