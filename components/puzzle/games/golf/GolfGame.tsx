/**
 * FUTBOL GOLFÜ — Lig Yolu oyun bileşeni: `games/golf.js` WebView'ini BÖLÜM
 * MODUNDA açar ve tek bir delik oynatır (docs/oyun-yenileme-2026-11.md §2).
 *
 * Köprü:
 *   RN → oyun  config {levelMode, level, boosters, sound, reduceMotion, roster, hudInset, safeArea}
 *              start · pause / resume · booster {key:"tekrar_vur"} · continue / giveUp
 *   oyun → RN  ready · levelInfo · undoState {can} · fail {canContinue} · over {score, stats}
 *
 * TEKRAR VUR: yalnız oyun "geri alınabilir" dediğinde (en az bir vuruş
 * yapılmış, top durmuş) basılabilir; böylece stok boşa harcanmaz.
 *
 * DEVAM (reklamla +2 şut): şutlar bitince oyun `fail` yollar. Çerçeve
 * `requestContinue` verirse (bölüm başına en çok 1) cevabına göre
 * continue / giveUp gönderilir; vermezse bölüm hemen kaybedilir.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { OVERLAY_PAUSE } from "@/components/game/HudPauseButton";
import { useGameRoster } from "@/components/game/useGameRoster";
import { WebGame, type GameCommand, type GameOverPayload, type WebGameHandle } from "@/components/game/WebGame";
import { Touchable, useReduceMotion } from "@/components/ui";
import { STAGE_COMMON } from "@/lib/puzzle/stagePalette";
import type { PuzzleGameProps, PuzzleResult } from "@/lib/puzzle/types";
import { useAuth } from "@/providers/AuthProvider";
import { useScope } from "@/providers/ScopeProvider";
import { fonts, radius, textScale, touchSlop, type } from "@/theme";

/** Arena oyunlarının ortak ses tercihi (ArenaGameScreen ile aynı anahtar). */
const SOUND_KEY = "elitlig.arena.sound.v1";
/** Oyun HUD'unun sağ üstte boş bıraktığı köşe: durdur + tekrar vur düğmeleri. */
const HUD_INSET = { top: 52, right: OVERLAY_PAUSE.right + OVERLAY_PAUSE.size * 2 + 16 };
const LIVE_BOOSTER = "tekrar_vur";
const CONTINUE_EXTRA = "+2 şut";

type LevelCommand =
  | {
      type: "config";
      levelMode?: boolean;
      level?: number;
      boosters?: string[];
      sound?: boolean;
      reduceMotion?: boolean;
      roster?: Record<string, unknown> | null;
      hudInset?: { top: number; right: number };
      safeArea?: { top: number; bottom: number };
    }
  | { type: "booster"; key: string }
  | { type: "continue"; extra?: Record<string, unknown> }
  | { type: "giveUp" };

export function GolfGame({ level, maxWidth, maxHeight, preBoosters, boosterStock, useBooster, onFinish, paused, requestContinue, safeArea, sound: soundProp }: PuzzleGameProps) {
  const web = useRef<WebGameHandle>(null);
  const reduceMotion = useReduceMotion();
  const auth = useAuth();
  const scope = useScope();
  /* Atıcı: Penaltı'daki gerçek lig kadrosundan (aynı karakter); gelmezse varsayılan. */
  const { roster } = useGameRoster("penalti", scope.cityId ?? null, auth.user?.player_id ?? null);
  const [savedSound, setSound] = useState(true);
  const sound = soundProp ?? savedSound;
  const [ready, setReady] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const started = useRef(false);
  const finished = useRef(false);

  const safeTop = Math.round(safeArea?.top ?? 0);
  const safeBottom = Math.round(safeArea?.bottom ?? 0);

  const send = useCallback((cmd: LevelCommand | GameCommand) => {
    web.current?.send(cmd as GameCommand);
  }, []);

  useEffect(() => {
    void AsyncStorage.getItem(SOUND_KEY).then((value) => {
      if (value === "0") setSound(false);
    });
  }, []);

  useEffect(() => {
    if (!ready) return;
    send({ type: "config", levelMode: true, level, boosters: preBoosters, sound, reduceMotion, roster, hudInset: HUD_INSET, safeArea: { top: safeTop, bottom: safeBottom } });
    if (!started.current) {
      started.current = true;
      send({ type: "start" });
    }
  }, [ready, level, preBoosters, sound, reduceMotion, roster, safeTop, safeBottom, send]);

  useEffect(() => {
    if (ready) send({ type: paused ? "pause" : "resume" });
  }, [paused, ready, send]);

  const onOver = useCallback(
    (payload: GameOverPayload) => {
      if (finished.current) return;
      finished.current = true;
      const won = payload.stats.won === 1;
      const stars = (won ? Math.max(1, Math.min(3, Math.round(payload.stats.stars || 1))) : 0) as PuzzleResult["stars"];
      const shots = payload.stats.shots ?? 0;
      const par = payload.stats.par ?? 0;
      const penalties = payload.stats.penalties ?? 0;
      const diff = shots - par;
      const vsPar = diff === 0 ? "tam par'da" : diff < 0 ? `par'ın ${-diff} altında` : `par'ın ${diff} üstünde`;
      const summary = won
        ? `${shots} şutta delikte · ${vsPar}${penalties ? ` · ${penalties} ceza` : ""}`
        : `Par ${par} · ${shots} şutta deliği bulamadın`;
      onFinish({ won, stars, score: payload.score, summary });
    },
    [onFinish],
  );

  const onEvent = useCallback(
    (message: Record<string, unknown>) => {
      if (message.type === "undoState") {
        setCanUndo(message.can === true);
        return;
      }
      if (message.type !== "fail" || finished.current) return;
      if (!message.canContinue || !requestContinue) {
        send({ type: "giveUp" });
        return;
      }
      void requestContinue({ extra: CONTINUE_EXTRA })
        .catch(() => false)
        .then((ok) => send(ok ? { type: "continue", extra: { shots: 2 } } : { type: "giveUp" }));
    },
    [requestContinue, send],
  );

  const stock = boosterStock[LIVE_BOOSTER] ?? 0;
  const onUndo = () => {
    if (!ready || paused || finished.current || !canUndo) return;
    // Stok yoksa çerçeve mağazayı önerir (useBooster false döner).
    if (useBooster(LIVE_BOOSTER)) {
      setCanUndo(false);
      send({ type: "booster", key: LIVE_BOOSTER });
    }
  };

  return (
    <View style={[styles.wrap, { width: maxWidth, height: maxHeight }]}>
      <WebGame ref={web} game="golf" onReady={() => setReady(true)} onOver={onOver} onEvent={onEvent} accessibilityLabel="Futbol Golfü oyun alanı" />
      <Touchable
        onPress={onUndo}
        disabled={!canUndo}
        style={[styles.booster, { top: safeTop + OVERLAY_PAUSE.top }, (!ready || !canUndo) && styles.dim]}
        hitSlop={touchSlop(44)}
        accessibilityRole="button"
        accessibilityState={{ disabled: !canUndo }}
        accessibilityLabel={`Tekrar Vur: son vuruşu geri al. Stok ${stock}`}
      >
        <Ionicons name="arrow-undo" size={22} color={STAGE_COMMON.white} />
        <View style={styles.badge}>
          <Text style={styles.badgeText} {...textScale.badge}>
            {stock > 0 ? stock : "+"}
          </Text>
        </View>
      </Touchable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: "center", overflow: "hidden" },
  booster: {
    position: "absolute",
    right: OVERLAY_PAUSE.right + OVERLAY_PAUSE.size + 8,
    width: OVERLAY_PAUSE.size,
    height: OVERLAY_PAUSE.size,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: STAGE_COMMON.glassStrong,
    borderWidth: 1,
    borderColor: STAGE_COMMON.glassEdge,
  },
  dim: { opacity: 0.45 },
  badge: {
    position: "absolute",
    right: -4,
    bottom: -4,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 4,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: STAGE_COMMON.heart,
  },
  badgeText: { ...type.caption, fontFamily: fonts.bold, color: STAGE_COMMON.white },
});
