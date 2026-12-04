import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";

import { Touchable, useReduceMotion } from "@/components/ui";
import { listDuels } from "@/lib/api/duels";
import { HUB } from "@/lib/game/hubPalette";
import { queryKeys } from "@/lib/queryKeys";
import { useAuth } from "@/providers/AuthProvider";
import { fonts, radius, space, textScale, type } from "@/theme";

/**
 * PENALTI DÜELLOSU tanıtımı — "penaltıyı arkadaşınla oynayabilirsin"
 * bilgisinin iki kapısı:
 *   · `variant="hub"`: Oyun Merkezi'nde büyük kart (YENİ etiketi, iki rakip
 *     rozeti, nasıl oynanır üç adım, "ARKADAŞINI ÇAĞIR" + "Kodla katıl").
 *   · `variant="bar"`: Penaltı ana ekranında OYNA düğmesinin hemen üstünde
 *     tam genişlik şerit (yan rafta kaybolmasın diye).
 * Girişliyse bekleyen davet / süren düello sayısı rozet olarak görünür; davet
 * varsa metin "Seni bekleyen N davet" olur. Misafir girişe yönlenir.
 */

type Counts = { incoming: number; active: number };

function useDuelCounts(signedIn: boolean): Counts {
  const q = useQuery({ queryKey: queryKeys.duels(), queryFn: listDuels, enabled: signedIn, staleTime: 30_000, retry: 0 });
  return { incoming: q.data?.incoming.length ?? 0, active: q.data?.active.length ?? 0 };
}

/** Açılışta dört yavaş nabız (dikkat çeker), sonra sabit ışıltı; hareketi azalt açıksa hiç oynamaz. */
function usePulse(): Animated.Value {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) {
      v.setValue(0.5);
      return undefined;
    }
    const beat = Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(v, { toValue: 0, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]);
    const loop = Animated.loop(beat, { iterations: 4 });
    loop.start(({ finished }) => {
      if (finished) Animated.timing(v, { toValue: 0.5, duration: 600, useNativeDriver: true }).start();
    });
    return () => loop.stop();
  }, [reduce, v]);
  return v;
}

export function DuelPromo({ variant }: { variant: "hub" | "bar" }) {
  const router = useRouter();
  const signedIn = Boolean(useAuth().user);
  const counts = useDuelCounts(signedIn);
  const pulse = usePulse();
  const open = (path: string) => router.push((signedIn ? path : "/giris") as never);
  const waiting = counts.incoming;

  if (variant === "bar") {
    const sub = waiting ? `Seni bekleyen ${waiting} davet var` : counts.active ? `${counts.active} düellon sürüyor` : "Bir atış, bir kurtarış · canlı";
    return (
      <Touchable
        onPress={() => open("/duello")}
        haptic="medium"
        accessibilityRole="button"
        accessibilityLabel={`Arkadaşınla penaltı düellosu. ${sub}`}
        style={styles.barWrap}
      >
        <Animated.View pointerEvents="none" style={[styles.barGlow, { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.9] }) }]} />
        <LinearGradient colors={HUB.duel} start={LEFT} end={RIGHT} style={styles.bar}>
          <Versus size={34} />
          <View style={styles.barTexts}>
            <Text style={styles.barTitle} numberOfLines={1} adjustsFontSizeToFit {...textScale.badge}>
              ARKADAŞINLA DÜELLO
            </Text>
            <Text style={styles.barSub} numberOfLines={1} {...textScale.badge}>
              {sub}
            </Text>
          </View>
          {waiting ? <CountDot n={waiting} /> : null}
          <View style={styles.barGo}>
            <Ionicons name="chevron-forward" size={18} color={HUB.white} />
          </View>
        </LinearGradient>
      </Touchable>
    );
  }

  return (
    <View style={styles.hubWrap}>
      <Animated.View pointerEvents="none" style={[styles.hubGlow, { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.3, 0.85] }) }]} />
      <LinearGradient colors={HUB.duel} start={TOP_LEFT} end={BOTTOM_RIGHT} style={styles.hub}>
        {/* Arka plan: ortadan geçen kale çizgisi */}
        <View pointerEvents="none" style={styles.hubStripe} />

        <View style={styles.hubTop}>
          <View style={styles.newTag}>
            <Ionicons name="sparkles" size={12} color={HUB.goldInk} />
            <Text style={styles.newTagText} {...textScale.badge}>
              YENİ · ONLINE
            </Text>
          </View>
          {waiting ? (
            <View style={styles.waitTag}>
              <Ionicons name="notifications" size={12} color={HUB.white} />
              <Text style={styles.waitTagText} {...textScale.badge}>
                {waiting} davet seni bekliyor
              </Text>
            </View>
          ) : counts.active ? (
            <View style={styles.waitTag}>
              <Ionicons name="radio-button-on" size={12} color={HUB.white} />
              <Text style={styles.waitTagText} {...textScale.badge}>
                {counts.active} düello sürüyor
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.hubHead}>
          <View style={styles.hubTexts}>
            <Text style={styles.hubKicker} {...textScale.badge}>
              PENALTI DÜELLOSU
            </Text>
            <Text style={styles.hubTitle} {...textScale.dense}>
              Penaltıyı arkadaşınla oyna!
            </Text>
          </View>
          <Versus size={58} />
        </View>

        <View style={styles.steps}>
          <Step icon="person-add" text="Çağır" />
          <Ionicons name="arrow-forward" size={14} color={HUB.faint} />
          <Step icon="football" text="Sen at" />
          <Ionicons name="arrow-forward" size={14} color={HUB.faint} />
          <Step icon="hand-left" text="O kurtarsın" />
        </View>
        <Text style={styles.hubSub} {...textScale.dense}>
          Kullanıcı adıyla bildirim, sohbetten davet ya da davet koduyla. Sırayla bir atış bir kurtarış; kazanan sohbette paylaşılır.
        </Text>

        <View style={styles.hubButtons}>
          <Touchable onPress={() => open("/duello")} style={styles.goldBtn} haptic="medium" accessibilityRole="button" accessibilityLabel="Arkadaşını düelloya çağır">
            <View style={styles.goldLip} />
            <LinearGradient colors={HUB.gold} start={TOP} end={BOTTOM} style={styles.goldFill}>
              <Ionicons name="flash" size={20} color={HUB.goldInk} />
              <Text style={styles.goldText} numberOfLines={1} adjustsFontSizeToFit {...textScale.badge}>
                {signedIn ? (waiting ? "DAVETLERİ GÖR" : "ARKADAŞINI ÇAĞIR") : "GİRİŞ YAP, OYNA"}
              </Text>
            </LinearGradient>
          </Touchable>
          <Touchable onPress={() => open("/duello?join=1")} style={styles.ghostBtn} haptic="selection" accessibilityRole="button" accessibilityLabel="Davet koduyla katıl">
            <Ionicons name="keypad" size={18} color={HUB.white} />
            <Text style={styles.ghostText} {...textScale.badge}>
              Kodla katıl
            </Text>
          </Touchable>
        </View>
      </LinearGradient>
    </View>
  );
}

/** İki rakip rozeti: kırmızı forma vs mor forma, ortada VS. */
function Versus({ size }: { size: number }) {
  const inner = Math.round(size * 0.46);
  return (
    <View style={[styles.vs, { width: size * 1.55, height: size }]} accessible={false}>
      <View style={[styles.vsBall, styles.vsLeft, { width: size, height: size, borderRadius: size / 2 }]}>
        <Ionicons name="football" size={inner} color={HUB.white} />
      </View>
      <View style={[styles.vsBall, styles.vsRight, { width: size, height: size, borderRadius: size / 2 }]}>
        <Ionicons name="hand-left" size={inner} color={HUB.white} />
      </View>
      <View style={styles.vsChip}>
        <Text style={styles.vsText} {...textScale.badge}>
          VS
        </Text>
      </View>
    </View>
  );
}

function Step({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={styles.step}>
      <Ionicons name={icon} size={14} color={HUB.white} />
      <Text style={styles.stepText} numberOfLines={1} {...textScale.badge}>
        {text}
      </Text>
    </View>
  );
}

function CountDot({ n }: { n: number }) {
  return (
    <View style={styles.countDot}>
      <Text style={styles.countText} {...textScale.badge}>
        {n > 9 ? "9+" : n}
      </Text>
    </View>
  );
}

const TOP = { x: 0.5, y: 0 } as const;
const BOTTOM = { x: 0.5, y: 1 } as const;
const LEFT = { x: 0, y: 0.5 } as const;
const RIGHT = { x: 1, y: 0.5 } as const;
const TOP_LEFT = { x: 0, y: 0 } as const;
const BOTTOM_RIGHT = { x: 1, y: 1 } as const;

const shadowText = { textShadowColor: HUB.inkShadow, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 2 };

const styles = StyleSheet.create({
  /* hub kartı */
  hubWrap: { position: "relative" },
  hubGlow: { position: "absolute", top: -4, left: -4, right: -4, bottom: -4, borderRadius: radius.xxl + 4, backgroundColor: HUB.duelGlow },
  hub: { borderRadius: radius.xxl, overflow: "hidden", borderWidth: 3, borderColor: HUB.white, padding: space.lg, gap: space.sm },
  hubStripe: { position: "absolute", top: -40, bottom: -40, right: 70, width: 26, backgroundColor: HUB.white, opacity: 0.08, transform: [{ rotate: "18deg" }] },
  hubTop: { flexDirection: "row", alignItems: "center", gap: space.xs, flexWrap: "wrap" },
  newTag: { flexDirection: "row", alignItems: "center", gap: space.xxs, paddingHorizontal: space.sm, paddingVertical: space.xxs, borderRadius: radius.pill, backgroundColor: HUB.star },
  newTagText: { ...type.micro, fontFamily: fonts.bold, color: HUB.goldInk, letterSpacing: 1.2 },
  waitTag: { flexDirection: "row", alignItems: "center", gap: space.xxs, paddingHorizontal: space.sm, paddingVertical: space.xxs, borderRadius: radius.pill, backgroundColor: HUB.chip },
  waitTagText: { ...type.micro, fontFamily: fonts.bold, color: HUB.white },
  hubHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
  hubTexts: { flex: 1, gap: 2 },
  hubKicker: { ...type.micro, fontFamily: fonts.bold, color: HUB.white, opacity: 0.85, letterSpacing: 2 },
  hubTitle: { ...type.h1, fontFamily: fonts.bold, color: HUB.white, ...shadowText },
  hubSub: { ...type.caption, color: HUB.muted },
  steps: { flexDirection: "row", alignItems: "center", gap: space.xs, flexWrap: "wrap" },
  step: { flexDirection: "row", alignItems: "center", gap: space.xxs, paddingHorizontal: space.sm, paddingVertical: space.xxs, borderRadius: radius.pill, backgroundColor: HUB.duelChip },
  stepText: { ...type.micro, fontFamily: fonts.bold, color: HUB.white },
  hubButtons: { flexDirection: "row", gap: space.sm, marginTop: space.xs },
  goldBtn: { flex: 1, height: 56 },
  goldLip: { position: "absolute", top: 4, left: 0, right: 0, height: 52, borderRadius: radius.pill, backgroundColor: HUB.goldLip },
  goldFill: { height: 52, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm, paddingHorizontal: space.md, borderRadius: radius.pill, borderWidth: 2, borderColor: HUB.white },
  goldText: { ...type.h3, fontFamily: fonts.bold, color: HUB.goldInk, letterSpacing: 1 },
  ghostBtn: { height: 52, flexDirection: "row", alignItems: "center", gap: space.xs, paddingHorizontal: space.md, borderRadius: radius.pill, backgroundColor: HUB.chip, borderWidth: 2, borderColor: HUB.cardEdge },
  ghostText: { ...type.label, fontFamily: fonts.bold, color: HUB.white },

  /* VS rozeti */
  vs: { position: "relative", justifyContent: "center" },
  vsBall: { position: "absolute", top: 0, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: HUB.white },
  vsLeft: { left: 0, backgroundColor: HUB.heart },
  vsRight: { right: 0, backgroundColor: HUB.ribbon.board[1] },
  vsChip: { alignSelf: "center", paddingHorizontal: space.xs, paddingVertical: 1, borderRadius: radius.pill, backgroundColor: HUB.star, borderWidth: 2, borderColor: HUB.white },
  vsText: { ...type.micro, fontFamily: fonts.bold, color: HUB.goldInk },

  /* penaltı ana ekranı şeridi */
  barWrap: { position: "relative", marginBottom: space.sm },
  barGlow: { position: "absolute", top: -3, left: -3, right: -3, bottom: -3, borderRadius: radius.pill, backgroundColor: HUB.duelGlow },
  bar: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingVertical: space.xs, paddingLeft: space.xs, paddingRight: space.xs, borderRadius: radius.pill, borderWidth: 2, borderColor: HUB.white },
  barTexts: { flex: 1, gap: 0 },
  barTitle: { ...type.label, fontFamily: fonts.bold, color: HUB.white, letterSpacing: 1, ...shadowText },
  barSub: { ...type.micro, color: HUB.muted },
  barGo: { width: 34, height: 34, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: HUB.chip },
  countDot: { minWidth: 24, height: 24, paddingHorizontal: space.xxs, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: HUB.star, borderWidth: 2, borderColor: HUB.white },
  countText: { ...type.micro, fontFamily: fonts.bold, color: HUB.goldInk },
});
