/**
 * SOHBET ODASI PARÇALARI (üçüncü tur) — odanın küçük, hareketli yapı taşları:
 *
 *   · `TypingDots`      "yazıyor" üç noktası (sırayla zıplar; hareketi azalt açıkken durur)
 *   · `TypingBubble`    listenin en altında beliren "yazıyor" balonu
 *   · `ScrollDownButton` "en alta in" cam düğmesi + okunmamış sayacı (yaylı giriş / sayaç zıplaması)
 *   · `glassWeb`        web'de cam bulanıklığı (yerelde yarı saydam zemin yeterlidir)
 *
 * Yazıyor bilgisi kendi bileşeninde okunur: yazma olayı geldiğinde yalnız bu
 * parçalar çizilir, mesaj listesi çizilmez.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { memo, useEffect, useRef } from "react";
import { Animated, Easing, Platform, StyleSheet, Text, View } from "react-native";

import { Touchable } from "@/components/chat/kit";
import { useReduceMotion } from "@/components/ui";
import { useTypingNames } from "@/hooks/useChat";
import { chatPalette, colors, elevate } from "@/lib/chatPalette";
import { hairline, radius, space, spring, textScale, type } from "@/theme";

/** Cam çubuk / hap: web'de arkadaki içerik bulanıklaşır, yerelde yarı saydam zemin kalır. */
export const glassWeb: object | null = Platform.OS === "web" ? { backdropFilter: "blur(18px) saturate(1.5)" } : null;

/* ---------- yazıyor noktaları ---------- */

export const TypingDots = memo(function TypingDots({ color, size = 6 }: { color: string; size?: number }) {
  const reduceMotion = useReduceMotion();
  const values = useRef([new Animated.Value(0), new Animated.Value(0), new Animated.Value(0)]).current;
  useEffect(() => {
    if (reduceMotion) return;
    // Yazıyor göstergesi yalnız biri yazarken ekrandadır; döngü yine de sonludur (~70 sn).
    const loops = values.map((value, index) => {
      const step = Animated.sequence([
        Animated.delay(index * 140),
        Animated.timing(value, { toValue: 1, duration: 320, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(value, { toValue: 0, duration: 320, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        Animated.delay(Math.max(0, (2 - index) * 140) + 220),
      ]);
      return Animated.loop(step, { iterations: 60 });
    });
    loops.forEach((loop) => loop.start());
    return () => loops.forEach((loop) => loop.stop());
  }, [reduceMotion, values]);
  return (
    <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {values.map((value, index) => (
        <Animated.View
          key={index}
          style={{
            width: size,
            height: size,
            borderRadius: radius.pill,
            backgroundColor: color,
            opacity: reduceMotion ? 0.7 : value.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }),
            transform: [{ translateY: reduceMotion ? 0 : value.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.9] }) }],
          }}
        />
      ))}
    </View>
  );
});

/* ---------- listede yazıyor balonu ---------- */

export const TypingBubble = memo(function TypingBubble({ conversationId, group }: { conversationId: number; group: boolean }) {
  const names = useTypingNames(conversationId);
  const reduceMotion = useReduceMotion();
  const enter = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  const typing = names.length > 0;
  useEffect(() => {
    if (!typing || reduceMotion) return;
    enter.setValue(0);
    Animated.spring(enter, { toValue: 1, ...spring.pop }).start();
  }, [enter, reduceMotion, typing]);
  if (!typing) return null;
  return (
    <Animated.View
      style={[
        styles.typingRow,
        {
          opacity: enter.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1], extrapolate: "clamp" }),
          transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }, { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }],
        },
      ]}
      accessibilityLiveRegion="polite"
      accessibilityLabel={`${names.map((name) => name.split(" ")[0]).join(", ")} yazıyor`}
    >
      {group ? <Text style={styles.typingName} numberOfLines={1} {...textScale.badge}>{names.map((name) => name.split(" ")[0]).join(", ")}</Text> : null}
      <View style={styles.typingBubble}>
        <TypingDots color={chatPalette.bubbleMeta} />
      </View>
    </Animated.View>
  );
});

/* ---------- en alta in ---------- */

export const ScrollDownButton = memo(function ScrollDownButton({ visible, count, onPress }: { visible: boolean; count: number; onPress: () => void }) {
  const reduceMotion = useReduceMotion();
  const show = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const pop = useRef(new Animated.Value(1)).current;
  const lastCount = useRef(count);
  useEffect(() => {
    if (reduceMotion) {
      show.setValue(visible ? 1 : 0);
      return;
    }
    Animated.spring(show, { toValue: visible ? 1 : 0, ...spring.bounce }).start();
  }, [reduceMotion, show, visible]);
  useEffect(() => {
    if (count > lastCount.current && !reduceMotion) {
      pop.setValue(0.5);
      Animated.spring(pop, { toValue: 1, ...spring.pop }).start();
    }
    lastCount.current = count;
  }, [count, pop, reduceMotion]);
  return (
    <Animated.View
      pointerEvents={visible ? "box-none" : "none"}
      style={[
        styles.down,
        {
          opacity: show.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1], extrapolate: "clamp" }),
          transform: [{ translateY: show.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }, { scale: show.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }],
        },
      ]}
    >
      <Touchable feedback="fab" haptic="light" onPress={onPress} accessibilityRole="button" accessibilityLabel={count ? `${count} yeni mesaj. En alta git` : "En alta git"} style={[elevate(3), styles.downButton, glassWeb]}>
        <Ionicons name="chevron-down" size={22} color={colors.textPrimary} />
      </Touchable>
      {count ? (
        <Animated.View style={[styles.badge, { transform: [{ scale: pop }] }]} pointerEvents="none">
          <Text style={styles.badgeText} {...textScale.badge}>{count > 99 ? "99+" : count}</Text>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  dots: { flexDirection: "row", alignItems: "center", gap: space.xs, height: 18, paddingTop: space.xs },
  typingRow: { alignItems: "flex-start", paddingHorizontal: space.md, paddingTop: space.xs, paddingBottom: space.sm, gap: space.xxs },
  typingName: { ...type.labelXs, color: chatPalette.bubbleMeta, marginLeft: space.md },
  typingBubble: { height: 36, minWidth: 56, paddingHorizontal: space.lg, justifyContent: "center", alignItems: "center", borderRadius: radius.xl, borderBottomLeftRadius: radius.xs - 3, backgroundColor: chatPalette.bubbleTheirs, borderWidth: hairline, borderColor: chatPalette.bubbleLine },
  down: { position: "absolute", right: space.md, bottom: space.md },
  downButton: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: chatPalette.glassField, borderWidth: hairline, borderColor: chatPalette.glassLine },
  badge: { position: "absolute", top: -space.s, left: -space.xs, minWidth: 22, height: 22, paddingHorizontal: space.s, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: chatPalette.gold, borderWidth: 2, borderColor: chatPalette.wallBottom },
  badgeText: { ...type.nano, color: chatPalette.onGold },
});
