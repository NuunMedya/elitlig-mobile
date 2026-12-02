/**
 * HAP SEKMELER — Muhasebe ekranlarının tek segment kalıbı (44 px dokunma hedefi).
 *
 * Sığıyorsa seçenekler eşit genişlikte dizilir; `scroll` ile yatay kayar.
 * Seçili hap muhasebe yeşilinin sönük zeminiyle dolar; sayaç (`badge`) Archivo.
 */

import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { Touchable } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { colors, hairline, layout, radius, space, textScale, type } from "@/theme";

const APP = TOOL_APPS.muhasebe;

export interface PillTabItem<T extends string> {
  key: T;
  label: string;
  badge?: number;
}

export function PillTabs<T extends string>({ items, value, onChange, scroll }: { items: PillTabItem<T>[]; value: T; onChange: (key: T) => void; scroll?: boolean }) {
  const pills = items.map((item) => {
    const on = item.key === value;
    return (
      <Touchable
        key={item.key}
        feedback="chip"
        haptic="selection"
        onPress={() => onChange(item.key)}
        style={[styles.pill, scroll ? null : styles.grow, on ? styles.on : null]}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        accessibilityLabel={item.badge ? `${item.label}, ${item.badge}` : item.label}
      >
        <Text style={[styles.text, { color: on ? APP.accent : colors.textSecondary }]} numberOfLines={1} {...textScale.dense}>
          {item.label}
        </Text>
        {item.badge ? (
          <View style={[styles.badge, { backgroundColor: on ? APP.accent : colors.dangerDim }]}>
            <Text style={[styles.badgeText, { color: on ? APP.onAccent : colors.danger }]} {...textScale.badge}>
              {item.badge}
            </Text>
          </View>
        ) : null}
      </Touchable>
    );
  });
  if (scroll) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.scrollRow} accessibilityRole="tablist">
        {pills}
      </ScrollView>
    );
  }
  return (
    <View style={styles.row} accessibilityRole="tablist">
      {pills}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: space.xs },
  bleed: { marginHorizontal: -layout.screenPadding },
  scrollRow: { flexDirection: "row", gap: space.xs, paddingHorizontal: layout.screenPadding },
  pill: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface1,
  },
  grow: { flexGrow: 1, flexShrink: 1 },
  on: { backgroundColor: APP.accentSoft, borderColor: APP.accent },
  text: { ...type.label },
  badge: { minWidth: 18, height: 18, paddingHorizontal: space.xs, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  badgeText: { ...type.micro },
});
