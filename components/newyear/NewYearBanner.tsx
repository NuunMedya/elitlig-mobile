/**
 * YILBAŞI BİLETİ GİRİŞ KARTI — Maçlar'ın (açılış) ve Menü'nün en üstünde.
 * Yalnız sunucunun izin verdiği kitleye çizilir (useNewYearAccess).
 * Yılbaşından sonra iki hafta "Biletlerin" diliyle durur, sonra kaybolur.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import React from "react";
import { Image, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { Touchable } from "@/components/ui";
import { newYearPhase } from "@/lib/newYear";
import { dark as P, fonts, radius, space, textScale, type } from "@/theme";
import { useNewYearAccess } from "./useNewYearAccess";

const ART = require("../../assets/yilbasi/serit.webp");

export function NewYearBanner({ style }: { style?: StyleProp<ViewStyle> }) {
  const router = useRouter();
  const phase = newYearPhase();
  const access = useNewYearAccess();
  if (phase === "hidden" || !access.data?.visible) return null;
  const open = phase === "open";
  const action = open ? "Biletini seç" : "Biletlerim";
  return (
    <Touchable
      feedback="card"
      haptic="selection"
      onPress={() => router.push("/yilbasi-bileti")}
      style={[styles.card, style]}
      accessibilityRole="button"
      accessibilityLabel={`Yılbaşı bileti. ${action}`}
      testID="new-year-banner"
    >
      <Image source={ART} style={styles.art} resizeMode="cover" />
      <View style={styles.body}>
        <Text style={styles.over} numberOfLines={1} {...textScale.dense}>
          ELİTLİG YILBAŞI ÇEKİLİŞİ
        </Text>
        <Text style={styles.title} numberOfLines={1} {...textScale.dense}>
          YILBAŞI BİLETİ
        </Text>
        <View style={styles.cta}>
          <Text style={styles.ctaText} {...textScale.dense}>
            {action}
          </Text>
          <Ionicons name="arrow-forward" size={14} color={P.adminAccentInk} />
        </View>
      </View>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  card: { minHeight: 136, borderRadius: radius.xl, overflow: "hidden", justifyContent: "center", backgroundColor: P.gradientInk[1] },
  art: { ...StyleSheet.absoluteFillObject, width: "100%", height: "100%" },
  body: { width: "62%", padding: space.lg, gap: space.xxs },
  over: { ...type.overline, color: P.adminAccent },
  title: { ...type.display, color: P.onDark },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: space.xs,
    marginTop: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.s,
    borderRadius: radius.pill,
    backgroundColor: P.adminAccent,
  },
  ctaText: { ...type.label, fontFamily: fonts.heading, color: P.adminAccentInk },
});
