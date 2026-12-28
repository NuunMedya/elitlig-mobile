/**
 * NavRail — TABLETTE SOL MENÜ.
 *
 * Telefondaki alt çubuk (GlowTabBar) tablette ekran boyunca uzuyor, yatay
 * tutuşta zaten az olan yükseklikten yiyordu. Sekmeler burada ekranın sol
 * kenarında dikey durur: içerik tam yüksekliği alır, menü sol başparmağın
 * altındadır.
 *
 * Sekme listesi, tonlar ve basma davranışı GlowTabBar ile ortaktır; burası
 * yalnız çizer. Yönetim modunda "Uygulamalar" düğmesi en üstte durur, yöneticinin
 * üye görünümünde en altta "Yönetim" dönüş düğmesi çıkar.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { colors, elevate, hairline, haptics, layout, radius, space, textScale, type } from "@/theme";
import { ADMIN_TONE, MEMBER_TONE, pressTab, type GlowTabBarProps } from "./GlowTabBar";
import { Touchable } from "./Pressable";
import { TabBarIcon } from "./TabBarIcon";

export interface NavRailProps extends Omit<GlowTabBarProps, "banner"> {
  /** Yöneticinin üye görünümü: yönetim moduna dönüş. */
  onBackToAdmin?: () => void;
}

const GRADIENT_START = { x: 0.5, y: 0 } as const;
const GRADIENT_END = { x: 0.5, y: 1 } as const;
const FILL_START = { x: 0, y: 0.5 } as const;
const FILL_END = { x: 1, y: 0.5 } as const;

export function NavRail({ state, navigation, insets, tabs, variant = "member", center, onBackToAdmin }: NavRailProps) {
  const tone = variant === "admin" ? ADMIN_TONE : MEMBER_TONE;
  const activeName = state.routes[state.index]?.name;
  const count = center?.badge && center.badge > 0 ? (center.badge > 99 ? "99+" : String(center.badge)) : null;

  return (
    <View
      style={[
        styles.rail,
        {
          width: layout.navRailWidth + insets.left,
          paddingLeft: insets.left,
          backgroundColor: tone.bar,
          borderRightColor: tone.border,
        },
      ]}
    >
      <LinearGradient
        colors={tone.gradient}
        start={GRADIENT_START}
        end={GRADIENT_END}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      {/* Bölünmüş ekranda yükseklik azalırsa menü kayar, sekme kaybolmaz. */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space.md, paddingBottom: insets.bottom + space.md }]}
      >
        {center ? (
          <Touchable
            feedback="fab"
            onPress={() => {
              haptics.light();
              center.onPress();
            }}
            accessibilityRole="button"
            accessibilityLabel={center.accessibilityLabel ?? center.label}
            style={styles.slot}
            testID="tab-center"
          >
            <View style={[styles.center, elevate(3)]}>
              <LinearGradient colors={colors.gradientAdminAccent} start={FILL_END} end={FILL_START} style={styles.fill} />
              <Ionicons name={center.icon} size={24} color={colors.adminAccentInk} />
              {count ? (
                <View style={styles.centerBadge}>
                  <Text style={styles.centerBadgeText} {...textScale.badge}>
                    {count}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.label, { color: tone.active }]} numberOfLines={1} {...textScale.badge}>
              {center.label}
            </Text>
          </Touchable>
        ) : null}

        <View style={styles.tabs} accessibilityRole="tablist">
          {tabs.map((tab) => {
            const focused = tab.name === activeName;
            return (
              <Touchable
                key={tab.name}
                feedback="icon"
                onPress={() => pressTab({ state, navigation }, tab.name)}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={tab.accessibilityLabel ?? tab.label}
                style={styles.slot}
                testID={`tab-${tab.name}`}
              >
                <View style={styles.capsule}>
                  {focused ? (
                    <LinearGradient colors={tone.capsuleGradient} start={FILL_START} end={FILL_END} style={styles.fill} />
                  ) : null}
                  <TabBarIcon
                    name={tab.icon}
                    focused={focused}
                    color={focused ? tone.iconOn : tone.inactive}
                    size={24}
                    badge={tab.badge && tab.badge > 0 ? tab.badge : undefined}
                    badgeTone={tab.badgeTone}
                    ringColor={tone.bar}
                  />
                </View>
                <Text
                  style={[styles.label, { color: focused ? tone.active : tone.inactive }]}
                  numberOfLines={1}
                  {...textScale.badge}
                >
                  {tab.label}
                </Text>
              </Touchable>
            );
          })}
        </View>

        {onBackToAdmin ? (
          <Touchable
            feedback="icon"
            haptic="selection"
            onPress={onBackToAdmin}
            accessibilityRole="button"
            accessibilityLabel="Üye görünümündesin. Yönetim moduna dön"
            style={styles.slot}
            testID="member-preview-banner"
          >
            <View style={[styles.capsule, styles.back]}>
              <Ionicons name="shield-checkmark" size={20} color={colors.adminAccent} />
            </View>
            <Text style={[styles.label, { color: tone.inactive }]} numberOfLines={2} {...textScale.badge}>
              Yönetime dön
            </Text>
          </Touchable>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  rail: { borderRightWidth: hairline },
  content: { flexGrow: 1, alignItems: "center", gap: space.lg },
  tabs: { flexGrow: 1, justifyContent: "center", gap: space.md },
  slot: { width: layout.navRailWidth, alignItems: "center", gap: space.xs, paddingVertical: space.xs },
  capsule: { width: 56, height: 36, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  fill: { ...StyleSheet.absoluteFillObject, borderRadius: radius.pill },
  center: { width: 52, height: 52, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  centerBadge: {
    position: "absolute",
    top: -2,
    right: -4,
    minWidth: 18,
    height: 18,
    paddingHorizontal: space.xs,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.live,
  },
  centerBadgeText: { ...type.nano, color: colors.onDark },
  back: { backgroundColor: colors.adminBar, borderWidth: hairline, borderColor: colors.adminBarBorder },
  label: { ...type.micro, letterSpacing: 0, textAlign: "center", paddingHorizontal: space.xxs },
});
