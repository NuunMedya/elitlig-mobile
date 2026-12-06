/**
 * YAYLI SAYFALAMA — ay / hafta / gün görünümünde yana kaydırarak önceki ya da
 * sonraki sayfaya geçiş. Parmak sayfayı izler; eşik aşılırsa sayfa çıkar,
 * yenisi karşı yönden yaylanarak girer; eşik altında geri yaylanır.
 * Dikey kaydırma içerikte kalır (yatay hareket baskınsa jest bizimdir).
 *
 * `step(±1)` çağıran tarafın imlecini ilerletir; çağıran, `pageKey` değişince
 * yeni sayfayı çizer. Okla/butonla geçişte de `go(±1)` aynı animasyonu oynatır.
 * "Hareketi azalt" açıksa sayfa anında değişir.
 */

import { wantsRowSwipe } from "@/lib/swipeGesture";
import React, { forwardRef, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Animated, Easing, PanResponder, StyleSheet, View, type LayoutChangeEvent } from "react-native";

import { useReduceMotion } from "@/components/ui";
import { haptics, spring } from "@/theme";

const THRESHOLD = 0.22;

export interface PagedSwipeHandle {
  go: (direction: 1 | -1) => void;
}

export const PagedSwipe = forwardRef<PagedSwipeHandle, { children: React.ReactNode; onStep: (direction: 1 | -1) => void; style?: object; /** Üst kabın yüksekliğini doldur (kaydırmasız görünümler). Yoksa içerik kadar yüksek. */ fill?: boolean }>(function PagedSwipe(
  { children, onStep, style, fill },
  ref
) {
  const reduce = useReduceMotion();
  const x = useRef(new Animated.Value(0)).current;
  const [width, setWidth] = useState(0);
  const widthRef = useRef(0);
  const busy = useRef(false);
  const latest = useRef({ onStep, reduce });
  latest.current = { onStep, reduce };

  const commit = (direction: 1 | -1) => {
    if (busy.current) return;
    const w = widthRef.current || 320;
    if (latest.current.reduce) {
      latest.current.onStep(direction);
      return;
    }
    busy.current = true;
    haptics.select();
    // Mevcut sayfa çıkar; içerik değişince yeni sayfa karşı yönden yaylanarak girer.
    Animated.timing(x, { toValue: -direction * w, duration: 150, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => {
      latest.current.onStep(direction);
      x.setValue(direction * w * 0.6);
      Animated.spring(x, { toValue: 0, ...spring.slide }).start(() => {
        busy.current = false;
      });
    });
  };

  useImperativeHandle(ref, () => ({ go: commit }), []); // eslint-disable-line react-hooks/exhaustive-deps

  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => !busy.current && wantsRowSwipe(g, 24),
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_e, g) => {
          if (!latest.current.reduce) x.setValue(g.dx * 0.9);
        },
        onPanResponderRelease: (_e, g) => {
          const w = widthRef.current || 320;
          if (Math.abs(g.dx) > w * THRESHOLD || Math.abs(g.vx) > 0.9) commit(g.dx < 0 ? 1 : -1);
          else Animated.spring(x, { toValue: 0, ...spring.press }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(x, { toValue: 0, ...spring.press }).start();
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const opacity = x.interpolate({ inputRange: [-(width || 320), 0, width || 320], outputRange: [0.35, 1, 0.35], extrapolate: "clamp" });

  return (
    <View
      style={[styles.wrap, fill ? styles.fill : null, style]}
      onLayout={(e: LayoutChangeEvent) => {
        widthRef.current = e.nativeEvent.layout.width;
        setWidth(e.nativeEvent.layout.width);
      }}
      {...responder.panHandlers}
    >
      <Animated.View style={[fill ? styles.fill : null, { opacity, transform: [{ translateX: x }] }]}>{children}</Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { overflow: "hidden" },
  fill: { flex: 1 },
});
