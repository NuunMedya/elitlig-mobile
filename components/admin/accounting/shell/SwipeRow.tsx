/**
 * KAYDIRMALI SATIR — sağa kaydır: tamamlandı (Ödendi / Tahsil edildi),
 * sola kaydır: Sil. RN Animated + PanResponder (gesture-handler yok).
 *
 * Eşik aşılıp bırakılırsa eylem tetiklenir ve satır yerine yaylanır; eşik
 * altında satır geri döner. Yatay hareket baskınsa jest satırın olur, dikey
 * kaydırma listeye kalır. Her eylemin uzun basma menüsü gibi bir yedeği
 * olmalıdır (erişilebilirlik): kaydırma yalnız kısayoldur.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useMemo, useRef, useState } from "react";
import { Animated, PanResponder, StyleSheet, Text, View } from "react-native";

import { useReduceMotion } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { colors, haptics, space, spring, textScale, type } from "@/theme";

const APP = TOOL_APPS.muhasebe;
const THRESHOLD = 64;
const MAX = 132;

export interface SwipeAction {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onTrigger: () => void;
}

export function SwipeRow({ children, right, left }: { children: React.ReactNode; /** sağa kaydırınca */ right?: SwipeAction; /** sola kaydırınca */ left?: SwipeAction }) {
  const reduce = useReduceMotion();
  const x = useRef(new Animated.Value(0)).current;
  const armed = useRef(false);
  /* Jest sırasında (ve hemen sonrasında) satırın kendi dokunması kapalı: kaydırma "dokunma" sayılmaz. */
  const [lock, setLock] = useState(false);
  const unlock = () => setTimeout(() => setLock(false), 180);
  const latest = useRef({ right, left });
  latest.current = { right, left };

  const settle = () => {
    if (reduce) x.setValue(0);
    else Animated.spring(x, { toValue: 0, ...spring.press, useNativeDriver: false }).start();
  };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6 && (g.dx > 0 ? Boolean(latest.current.right) : Boolean(latest.current.left)),
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => setLock(true),
        onPanResponderMove: (_e, g) => {
          const dx = Math.max(-MAX, Math.min(MAX, g.dx));
          const allowed = dx > 0 ? Boolean(latest.current.right) : Boolean(latest.current.left);
          x.setValue(allowed ? dx : 0);
          const over = Math.abs(dx) >= THRESHOLD && allowed;
          if (over && !armed.current) haptics.select();
          armed.current = over;
        },
        onPanResponderRelease: (_e, g) => {
          armed.current = false;
          unlock();
          if (g.dx >= THRESHOLD) latest.current.right?.onTrigger();
          else if (g.dx <= -THRESHOLD) latest.current.left?.onTrigger();
          settle();
        },
        onPanResponderTerminate: () => {
          unlock();
          settle();
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  return (
    <View style={styles.wrap}>
      {right ? (
        <Animated.View style={[styles.under, styles.underRight, { opacity: x.interpolate({ inputRange: [0, 24], outputRange: [0, 1], extrapolate: "clamp" }) }]} pointerEvents="none">
          <Ionicons name={right.icon} size={20} color={APP.onAccent} />
          <Text style={styles.label} {...textScale.badge}>{right.label}</Text>
        </Animated.View>
      ) : null}
      {left ? (
        <Animated.View style={[styles.under, styles.underLeft, { opacity: x.interpolate({ inputRange: [-24, 0], outputRange: [1, 0], extrapolate: "clamp" }) }]} pointerEvents="none">
          <Text style={styles.label} {...textScale.badge}>{left.label}</Text>
          <Ionicons name={left.icon} size={20} color={APP.onAccent} />
        </Animated.View>
      ) : null}
      <Animated.View style={[styles.front, { transform: [{ translateX: x }] }]} {...responder.panHandlers}>
        <View pointerEvents={lock ? "none" : "auto"}>{children}</View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: "hidden" },
  front: { backgroundColor: colors.surface1 },
  under: { ...StyleSheet.absoluteFillObject, flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.xl },
  underRight: { backgroundColor: colors.win, justifyContent: "flex-start" },
  underLeft: { backgroundColor: colors.danger, justifyContent: "flex-end" },
  label: { ...type.labelXs, color: APP.onAccent },
});
