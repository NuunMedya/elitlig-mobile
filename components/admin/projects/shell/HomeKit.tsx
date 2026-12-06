/**
 * PROJELER ANA SAYFASI — ortak kart dili.
 *
 *   SoftCard      mora hafif kayan degrade zemin, ince mor kenar, yumuşak gölge.
 *                 Ana sayfadaki bütün bloklar (dikkat şeridi, grafikler, takvim,
 *                 Takip / Portföy başlıkları) aynı kabı kullanır.
 *   SectionTitle  imza degradeli simge pulu + başlık + sayaç + "?" + sağ yan.
 *
 * Renkler yalnız tokenlardan gelir; degrade iki temada da zemine (surface1)
 * iner, böylece içindeki metin kontrastı bozulmaz.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { withAlpha } from "@/components/ui";
import type { GlossaryKey } from "@/lib/admin/projectGlossary";
import { colors, elevate, hairline, radius, space, textScale, type } from "@/theme";

import { Help } from "../ui";

type IconName = keyof typeof Ionicons.glyphMap;

export function SoftCard({
  children,
  style,
  tint,
  padded = true,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Kenar ve degrade vurgusu (varsayılan marka moru; uyarıda danger). */
  tint?: string;
  padded?: boolean;
}) {
  const hue = tint ?? colors.brand;
  return (
    <View style={[styles.shadow, elevate(1), style]}>
      <View style={[styles.card, { borderColor: withAlpha(hue, tint ? 0.45 : 0.18) }]}>
        <LinearGradient
          colors={[withAlpha(hue, tint ? 0.1 : 0.12), withAlpha(colors.surface1, 0)]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.9, y: 0.7 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        <View style={padded ? styles.pad : null}>{children}</View>
      </View>
    </View>
  );
}

export function SectionTitle({
  icon,
  title,
  count,
  help,
  right,
  style,
}: {
  icon: IconName;
  title: string;
  count?: number;
  help?: GlossaryKey;
  right?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.title, style]}>
      <LinearGradient colors={colors.gradientSignature} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.puck}>
        <Ionicons name={icon} size={15} color={colors.onDark} />
      </LinearGradient>
      <Text style={styles.titleText} numberOfLines={1} accessibilityRole="header" {...textScale.dense}>
        {title}
      </Text>
      {count != null ? (
        <View style={styles.count}>
          <Text style={styles.countText} {...textScale.badge}>
            {count}
          </Text>
        </View>
      ) : null}
      {help ? <Help k={help} /> : null}
      <View style={styles.spacer} />
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: { borderRadius: radius.xl },
  card: { borderRadius: radius.xl, borderWidth: hairline, backgroundColor: colors.surface1, overflow: "hidden" },
  pad: { padding: space.lg, gap: space.md },
  title: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 32 },
  puck: { width: 28, height: 28, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  titleText: { ...type.h3, color: colors.textPrimary, flexShrink: 1 },
  count: { minWidth: 22, height: 20, paddingHorizontal: space.xs, borderRadius: radius.pill, backgroundColor: colors.brandDim, alignItems: "center", justifyContent: "center" },
  countText: { ...type.numSmStrong, color: colors.brandAccent },
  spacer: { flex: 1 },
});
