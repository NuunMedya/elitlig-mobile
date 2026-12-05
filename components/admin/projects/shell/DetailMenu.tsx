/**
 * PROJE MENÜSÜ — alt çubuktaki "Menü" düğmesinin açtığı büyük kartlı sayfa.
 * Web'deki 12 sekmenin hepsi sayaçlı kartlar olarak; altında ikincil eylemler
 * (içe aktar, dışa aktar, arşivle, çoğalt…). Aynı kart ızgarası Yapılacaklar
 * menüsüyle aynı dili konuşur.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { BottomSheet, IconTile, Touchable } from "@/components/ui";
import type { ProjectTab } from "@/lib/admin/projectUtils";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { SECTIONS } from "./sections";

const APP = TOOL_APPS.projeler;
type IconName = keyof typeof Ionicons.glyphMap;

export interface MenuAction {
  key: string;
  icon: IconName;
  label: string;
  hint: string;
  onPress: () => void;
  danger?: boolean;
  hidden?: boolean;
}

export function DetailMenu({
  visible,
  onClose,
  title = "Proje menüsü",
  current,
  counts,
  alerts,
  onSelect,
  actions,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  current: ProjectTab;
  counts: Partial<Record<ProjectTab, number>>;
  alerts?: Partial<Record<ProjectTab, boolean>>;
  onSelect: (tab: ProjectTab) => void;
  actions: MenuAction[];
}) {
  const shown = actions.filter((a) => !a.hidden);
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title} snap="full">
      <Text style={styles.overline} {...textScale.badge}>
        BÖLÜMLER
      </Text>
      <View style={styles.grid}>
        {SECTIONS.map((s) => {
          const on = current === s.key;
          const count = counts[s.key] ?? 0;
          return (
            <Touchable
              key={s.key}
              feedback="card"
              haptic="light"
              onPress={() => onSelect(s.key)}
              style={[styles.card, on ? { borderColor: APP.accent, backgroundColor: APP.accentSoft } : null]}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${s.label}${count ? `, ${count}` : ""}. ${s.hint}`}
            >
              <View style={styles.cardTop}>
                <IconTile icon={on ? s.iconOn : s.icon} tone={s.tone} size={44} />
                {count ? (
                  <Text style={[styles.count, alerts?.[s.key] ? { color: colors.danger } : null]} {...textScale.badge}>
                    {count}
                  </Text>
                ) : null}
              </View>
              <Text style={styles.title} numberOfLines={2} {...textScale.dense}>
                {s.label}
              </Text>
              <Text style={styles.hint} numberOfLines={2} {...textScale.dense}>
                {s.hint}
              </Text>
            </Touchable>
          );
        })}
      </View>

      {shown.length ? (
        <>
          <Text style={styles.overline} {...textScale.badge}>
            İŞLEMLER
          </Text>
          <View style={styles.actions}>
            {shown.map((a) => (
              <Touchable key={a.key} feedback="row" haptic="light" onPress={a.onPress} style={styles.action} accessibilityRole="button" accessibilityLabel={`${a.label}. ${a.hint}`}>
                <View style={[styles.actionIcon, a.danger ? { backgroundColor: colors.dangerDim } : null]}>
                  <Ionicons name={a.icon} size={20} color={a.danger ? colors.danger : APP.accent} />
                </View>
                <View style={styles.flex}>
                  <Text style={[styles.actionTitle, a.danger ? { color: colors.danger } : null]} {...textScale.dense}>
                    {a.label}
                  </Text>
                  <Text style={styles.hint} numberOfLines={2} {...textScale.dense}>
                    {a.hint}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
              </Touchable>
            ))}
          </View>
        </>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  overline: { ...type.overline, color: colors.textTertiary, marginTop: space.lg, marginBottom: space.sm },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  card: { width: "48%", flexGrow: 1, minHeight: 124, gap: space.xs, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  cardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  count: { ...type.metricSm, color: colors.textPrimary },
  title: { ...type.h3, color: colors.textPrimary, marginTop: space.xs },
  hint: { ...type.caption, color: colors.textSecondary },
  actions: { gap: space.sm, paddingBottom: space.lg },
  action: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  actionIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: APP.accentSoft },
  actionTitle: { ...type.h3, color: colors.textPrimary },
});
