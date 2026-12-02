/**
 * YILIN ÖZETİ — MÜZİK.
 *
 * Özet açıkken ElitLig'e özel, telifsiz özgün altlık (124 BPM, assets/audio/
 * wrapped-2026-loop.m4a, 31 sn kusursuz döngü) çalar. Paylaşılan videoda aynı
 * parçanın tam sürümü sunucuda ses kanalına konur (elitlig-server ·
 * services/wrappedVideo).
 *
 * · Ses aç/kapa tercihi cihazda hatırlanır.
 * · Uygulama arka plana geçince ya da ekran kapanınca durur; dönünce sürer.
 * · Hafif giriş (fade-in) — ekran açılır açılmaz patlamasın.
 * · Telefon sessizdeyken iOS'ta sistemin kuralı geçerlidir (zorlanmaz).
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAudioPlayer } from "expo-audio";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

const MUSIC = require("../../assets/audio/wrapped-2026-loop.m4a");
const MUTED_KEY = "elitlig.wrapped.music.muted";
const VOLUME = 0.7;

export function useWrappedMusic(enabled: boolean) {
  const player = useAudioPlayer(MUSIC);
  const [muted, setMuted] = useState<boolean | null>(null);
  const fade = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(MUTED_KEY)
      .then((v) => setMuted(v === "1"))
      .catch(() => setMuted(false));
  }, []);

  const stopFade = () => {
    if (fade.current) clearInterval(fade.current);
    fade.current = null;
  };

  const start = useCallback(() => {
    try {
      player.loop = true;
      player.volume = 0;
      player.play();
      stopFade();
      let v = 0;
      fade.current = setInterval(() => {
        v = Math.min(VOLUME, v + VOLUME / 12);
        try {
          player.volume = v;
        } catch {
          /* oynatıcı bırakılmış olabilir */
        }
        if (v >= VOLUME) stopFade();
      }, 80);
    } catch {
      /* ses çalınamazsa özet sessiz sürer */
    }
  }, [player]);

  const pause = useCallback(() => {
    stopFade();
    try {
      player.pause();
    } catch {
      /* oynatıcı bırakılmış olabilir */
    }
  }, [player]);

  // Aç/kapa ve ekranın etkinliği.
  useEffect(() => {
    if (muted == null) return;
    if (enabled && !muted) start();
    else pause();
    return pause;
  }, [enabled, muted, start, pause]);

  // Arka plan / ön plan.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") pause();
      else if (enabled && muted === false) start();
    });
    return () => sub.remove();
  }, [enabled, muted, start, pause]);

  const toggle = useCallback(() => {
    setMuted((m) => {
      const next = !m;
      void AsyncStorage.setItem(MUTED_KEY, next ? "1" : "0").catch(() => undefined);
      return next;
    });
  }, []);

  return { muted: muted ?? false, toggle };
}
