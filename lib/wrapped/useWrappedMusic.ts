/**
 * YILIN ÖZETİ — MÜZİK.
 *
 * Özet açıkken ElitLig'e özel, telifsiz özgün altlık (124 BPM, assets/audio/
 * wrapped-2026-loop.m4a, 31 sn kusursuz döngü) çalar. Paylaşılan videoda aynı
 * parçanın tam sürümü sunucuda ses kanalına konur (elitlig-server ·
 * services/wrappedVideo).
 *
 * · Ses aç/kapa tercihi cihazda hatırlanır (üst şeritteki düğme).
 * · iPhone sessiz modundayken de çalar: özet bir hikâye deneyimidir ve
 *   kullanıcı düğmeyle kapatabilir. (İlk sürümde sessiz modda hiç çalmıyordu.)
 * · Çalma, parça YÜKLENDİKTEN sonra başlar (öncesindeki play() bazı cihazlarda
 *   yutuluyordu); hafif giriş (fade-in).
 * · Uygulama arka plana geçince ya da ekran kapanınca durur; dönünce sürer.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

const MUSIC = require("../../assets/audio/wrapped-2026-loop.m4a");
const MUTED_KEY = "elitlig.wrapped.music.muted";
const VOLUME = 0.7;

export function useWrappedMusic(enabled: boolean) {
  const player = useAudioPlayer(MUSIC);
  const status = useAudioPlayerStatus(player);
  const loaded = Boolean(status?.isLoaded);
  const [muted, setMuted] = useState<boolean | null>(null);
  const [active, setActive] = useState(AppState.currentState === "active");
  const fade = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(MUTED_KEY)
      .then((v) => setMuted(v === "1"))
      .catch(() => setMuted(false));
    void setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false }).catch(() => undefined);
    const sub = AppState.addEventListener("change", (state) => setActive(state === "active"));
    return () => sub.remove();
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

  const shouldPlay = enabled && active && muted === false && loaded;
  useEffect(() => {
    if (shouldPlay) start();
    else pause();
  }, [shouldPlay, start, pause]);
  useEffect(() => pause, [pause]);

  const toggle = useCallback(() => {
    setMuted((m) => {
      const next = !m;
      void AsyncStorage.setItem(MUTED_KEY, next ? "1" : "0").catch(() => undefined);
      return next;
    });
  }, []);

  return { muted: muted ?? false, toggle };
}
