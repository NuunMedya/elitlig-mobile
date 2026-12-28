/**
 * KAYDIRARAK GERİ — "soldan sağa kaydırma bir geri götürsün" (2026-12).
 *
 * Kullanıcı isteği: oyunların İÇİ dışında uygulamanın her yerinde soldan
 * sağa kaydırma bir önceki ekrana dönsün; örnek şikâyet: Oyun Merkezi'nden
 * kaydırarak çıkılamıyordu.
 *
 * İki katman:
 *   1. iOS yığın ekranları: yerel hareket (app/_layout.tsx →
 *      `fullScreenGestureEnabled`): ekranın her yerinden, parmağı izleyerek.
 *   2. Bu bileşen (JS, kenardan başlayan kaydırma):
 *      · Android'in bütün yığın ekranları (yerel yığında kaydırma yok;
 *        hareketli gezinmede sistemin kenar hareketi zaten "geri"dir, üç
 *        tuşlu gezinmede bu bileşen devreye girer),
 *      · Oyun Merkezi: bir sekme olduğu için yığının geri hareketi yok;
 *        geri, ekranın kendi ‹ düğmesiyle aynı yere gider.
 *
 * OYUN EKRANLARINDA KAPALI (`isGameScreen`): kaydırma oyun içi hareketle
 * karışır ve oyunu yanlışlıkla bitirir. Aynı liste yerel hareketi de kapatır.
 */

import { router, usePathname, useSegments } from "expo-router";
import React, { useMemo, useRef } from "react";
import { PanResponder, Platform, View, type GestureResponderEvent, type PanResponderGestureState } from "react-native";
import { EDGE_ZONE, isSwipeLocked } from "@/lib/swipeGesture";

/** Oyunun oynandığı ekranlar (oyun ANA SAYFALARI değil). */
export const GAME_SCREENS = ["lig-yolu/oyna", "slalom", "sektir", "arena", "kimbu", "tahmin", "gunun", "penalti", "savunma", "kadro", "eliteleague", "duello/[id]"] as const;

const GAME_PATHS = new Set(["/lig-yolu/oyna", "/slalom", "/sektir", "/arena", "/kimbu", "/tahmin", "/gunun", "/penalti", "/savunma", "/kadro", "/eliteleague"]);

export const isGameScreen = (pathname: string) => GAME_PATHS.has(pathname) || (pathname.startsWith("/duello/") && pathname !== "/duello/");

/** Kaydırmanın başlayabileceği sol kenar genişliği. */
const EDGE = EDGE_ZONE;

/** Oyun Merkezi'nin ‹ düğmesiyle aynı geri. */
const backFromGameCenter = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/menu"));

export function EdgeSwipeBack({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const segments = useSegments();
  const inTabs = segments[0] === "(tabs)";
  const gameCenter = pathname === "/oyunlar";
  // iOS yığını kendi hareketini kullanır; sekmeler arasında yalnız Oyun Merkezi bir "sayfa"dır.
  const enabled = !isGameScreen(pathname) && (gameCenter || (Platform.OS === "android" && !inTabs));

  const state = useRef({ enabled, gameCenter });
  state.current = { enabled, gameCenter };

  const responder = useMemo(() => {
    const wants = (_e: GestureResponderEvent, g: PanResponderGestureState) => state.current.enabled && !isSwipeLocked() && g.x0 <= EDGE && g.dx > 14 && Math.abs(g.dy) < g.dx * 0.6;
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: wants,
      onMoveShouldSetPanResponder: wants,
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_e, g) => {
        if (g.dx < 70 && g.vx < 0.5) return;
        if (state.current.gameCenter) backFromGameCenter();
        else if (router.canGoBack()) router.back();
      },
    });
  }, []);

  return (
    <View style={{ flex: 1 }} {...responder.panHandlers}>
      {children}
    </View>
  );
}
