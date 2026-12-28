/**
 * Soldan sağa kenar kaydırmasıyla çıkış (iOS'un geri hareketi gibi).
 *
 * Mesajlar bir SEKME olduğu için yığının yerel geri hareketi yoktur; bu kanca
 * onu taklit eder: ekranın SOL kenarından (ilk EDGE px) başlayan belirgin
 * sağa doğru yatay hareket, ekranı parmakla birlikte sağa kaydırır; yeterince
 * çekilip (ekranın %28'i) ya da hızla fırlatılıp bırakılırsa `onBack`.
 *
 * Yakalama yalnız kenardan başlayan yatay harekette olur: dikey kaydırma,
 * satır kaydırmaları ve uzun basış hiç etkilenmez (kökte görünmez katman yok;
 * karar `onMoveShouldSetPanResponderCapture` içinde verilir).
 */

import { EDGE_ZONE, isSwipeLocked, startX } from "@/lib/swipeGesture";
import { useMemo, useRef } from "react";
import { Animated, Dimensions, PanResponder } from "react-native";

import { haptics, spring } from "@/theme";

const EDGE = EDGE_ZONE;
/** Geri sayılması için gereken en az sağa çekme (pt). */
const MIN_DX = 14;

export function useEdgeSwipeBack(onBack: () => void, { enabled = true, reduce = false }: { enabled?: boolean; reduce?: boolean } = {}) {
  const tx = useRef(new Animated.Value(0)).current;
  const backRef = useRef(onBack);
  backRef.current = onBack;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const responder = useMemo(() => {
    const width = () => Dimensions.get("window").width;
    const settle = () => {
      if (reduce) tx.setValue(0);
      else Animated.spring(tx, { toValue: 0, ...spring.sheet }).start();
    };
    const wants = (x0: number, dx: number, dy: number) => enabledRef.current && !isSwipeLocked() && x0 <= EDGE && dx > MIN_DX && Math.abs(dy) < 12 && dx > Math.abs(dy) * 2.5;
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_e, g) => wants(startX(g), g.dx, g.dy),
      onMoveShouldSetPanResponder: (_e, g) => wants(startX(g), g.dx, g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => haptics.select(),
      onPanResponderMove: (_e, g) => tx.setValue(Math.max(0, g.dx)),
      onPanResponderRelease: (_e, g) => {
        const w = width();
        if (g.dx > w * 0.28 || (g.vx > 0.6 && g.dx > 40)) {
          haptics.light();
          const done = () => {
            backRef.current();
            setTimeout(() => tx.setValue(0), 250);
          };
          if (reduce) done();
          else Animated.timing(tx, { toValue: w, duration: 180, useNativeDriver: true }).start(done);
        } else settle();
      },
      onPanResponderTerminate: settle,
    });
  }, [reduce, tx]);

  const style = useMemo(
    () => ({
      transform: [{ translateX: tx }],
      opacity: tx.interpolate({ inputRange: [0, Dimensions.get("window").width], outputRange: [1, 0.6], extrapolate: "clamp" }),
    }),
    [tx],
  );

  return { panHandlers: responder.panHandlers, style };
}
