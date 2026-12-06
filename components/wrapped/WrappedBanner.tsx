/**
 * YILIN ÖZETİ GİRİŞ KARTI — özetin uygulamada kolay bulunduğu yer.
 *
 *   Skorlar (açılış sekmesi) ▸ liste başında   variant="hero"   kapatılabilir
 *   Menü ▸ profil kartının altında             variant="card"   kalıcı
 *
 * Yalnız 1 Aralık – 31 Ocak arasında ve giriş yapmış üyeye görünür. Özet bir
 * kez açıldıktan sonra Skorlar'daki kart "yeniden izle" diline geçer.
 * Kart kendi sahne zeminini taşır (donmuş koyu palet): logo filigranı, çift
 * renk ışık ve "2026" anahat rakamı — her iki temada aynı görünür.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect, useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import React, { useCallback, useState } from "react";
import { Image, Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Defs, LinearGradient as SvgLinear, Stop, Text as SvgText } from "react-native-svg";

import { Touchable, withAlpha } from "@/components/ui";
import { WRAPPED_BANNER_HIDDEN_KEY, WRAPPED_SEEN_KEY, WRAPPED_YEAR, wrappedSeason } from "@/lib/wrapped/constants";
import { useAuth } from "@/providers/AuthProvider";
import { dark as P, fonts, radius, space, type } from "@/theme";
import { LOGO } from "./motion";

export function WrappedBanner({ variant = "hero", style }: { variant?: "hero" | "card"; /** Yalnız kart çizildiğinde uygulanır (boşken yer kaplamaz). */ style?: StyleProp<ViewStyle> }) {
  const auth = useAuth();
  const router = useRouter();
  const [state, setState] = useState<{ seen: boolean; hidden: boolean } | null>(null);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      AsyncStorage.multiGet([WRAPPED_SEEN_KEY, WRAPPED_BANNER_HIDDEN_KEY])
        .then((pairs) => {
          if (!alive) return;
          const map = Object.fromEntries(pairs);
          setState({ seen: map[WRAPPED_SEEN_KEY] === "1", hidden: map[WRAPPED_BANNER_HIDDEN_KEY] === "1" });
        })
        .catch(() => alive && setState({ seen: false, hidden: false }));
      return () => {
        alive = false;
      };
    }, []),
  );

  // Geliştirmede (web) localStorage "wrappedDemo"=1 ile girişsiz önizleme (ekran görüntüsü).
  const preview = __DEV__ && Platform.OS === "web" && (globalThis as { localStorage?: Storage }).localStorage?.getItem("wrappedDemo") === "1";
  if ((!auth.user && !preview) || !wrappedSeason() || !state) return null;
  if (variant === "hero" && state.hidden) return null;

  const open = () => router.push("/yilin-ozeti");
  const hide = () => {
    setState({ ...state, hidden: true });
    void AsyncStorage.setItem(WRAPPED_BANNER_HIDDEN_KEY, "1").catch(() => undefined);
  };
  const compact = variant === "card" || state.seen;

  return (
    <Touchable feedback="card" haptic="selection" onPress={open} style={[styles.card, compact ? styles.compact : styles.tall, style]} accessibilityRole="button" accessibilityLabel={`${WRAPPED_YEAR} özetini aç`}>
      <LinearGradient colors={[P.gradientInk[0], P.gradientInk[1]]} start={{ x: 1, y: 0.5 }} end={{ x: 0, y: 0.5 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={[withAlpha(P.tileTones.pink[1], 0.55), withAlpha(P.tileTones.violet[1], 0)]} start={{ x: 1, y: 0.5 }} end={{ x: 0.3, y: 0.5 }} style={StyleSheet.absoluteFill} />
      <Image source={LOGO} style={[styles.mark, compact && styles.markCompact]} resizeMode="contain" />

      <View style={styles.year} pointerEvents="none">
        <Svg width={compact ? 96 : 132} height={compact ? 60 : 84}>
          <Defs>
            <SvgLinear id="wb" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={P.tileTones.cyan[0]} />
              <Stop offset="1" stopColor={P.tileTones.pink[0]} />
            </SvgLinear>
          </Defs>
          <SvgText x="0" y={compact ? 50 : 70} fontSize={compact ? 54 : 76} fontFamily={fonts.bold} fill="url(#wb)" letterSpacing={-3}>
            {String(WRAPPED_YEAR).slice(2)}
          </SvgText>
        </Svg>
      </View>

      <View style={styles.body}>
        <Text style={styles.over}>{compact ? `${WRAPPED_YEAR} ÖZETİN` : `${WRAPPED_YEAR} ÖZETİN HAZIR`}</Text>
        <Text style={styles.title} numberOfLines={2}>
          {compact ? (state.seen ? "Yeniden izle, paylaş" : "Yılının hikâyesi seni bekliyor") : "Yılının hikâyesi seni bekliyor."}
        </Text>
        {!compact ? <Text style={styles.sub}>Gollerin, takımın, tipin. İzle ve paylaş.</Text> : null}
      </View>

      <View style={styles.play}>
        <Ionicons name="play" size={compact ? 16 : 20} color={P.gradientInk[1]} />
      </View>

      {variant === "hero" ? (
        <Touchable onPress={hide} hitSlop={10} style={styles.hide} accessibilityRole="button" accessibilityLabel="Şeridi gizle">
          <Ionicons name="close" size={14} color={P.onDarkMuted} />
        </Touchable>
      ) : null}
    </Touchable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.xl, overflow: "hidden", flexDirection: "row", alignItems: "center", paddingHorizontal: space.lg, gap: space.md, borderWidth: 1, borderColor: P.borderOnDark },
  tall: { minHeight: 118, paddingVertical: space.lg },
  compact: { minHeight: 78, paddingVertical: space.md },
  mark: { position: "absolute", right: -34, top: -26, width: 170, height: 170, opacity: 0.1 },
  markCompact: { right: -24, top: -24, width: 124, height: 124 },
  year: { marginLeft: -4 },
  body: { flex: 1, gap: 2 },
  over: { ...type.caption, fontFamily: fonts.heading, color: P.tileTones.pink[0], letterSpacing: 1.2 },
  title: { ...type.h3, fontFamily: fonts.heading, color: P.onDark },
  sub: { ...type.bodySm, color: P.onDarkMuted },
  play: { width: 40, height: 40, borderRadius: 20, backgroundColor: P.onDark, alignItems: "center", justifyContent: "center", paddingLeft: 2 },
  hide: { position: "absolute", top: space.sm, right: space.sm, width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: withAlpha(P.onDark, 0.1) },
});
