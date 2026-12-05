/**
 * TOPLU İŞLEM ÇUBUĞU — satıra basılı tutunca açılır, alt çubuğun yerini alır
 * (Yapılacaklar SelectionBar ile aynı dil). Eylemler ekrana göre değişir:
 * Süreçte Tamamla / Durum / Taşı / Sil; Kişilerde Aşama / Teklif / E-posta /
 * Sil. Seçim sayısı ve "Tümünü seç" solda; erişilebilirlik için her eylem
 * düğme olarak okunur.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Touchable } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

const APP = TOOL_APPS.projeler;
type IconName = keyof typeof Ionicons.glyphMap;

export interface BulkAction {
  key: string;
  icon: IconName;
  label: string;
  onPress: () => void;
  primary?: boolean;
  danger?: boolean;
}

export interface BulkBarSpec {
  count: number;
  busy?: boolean;
  onClose: () => void;
  onAll: () => void;
  actions: BulkAction[];
}

export function BulkBar({ count, busy, onClose, onAll, actions }: BulkBarSpec) {
  const insets = useSafeAreaInsets();
  const off = Boolean(busy) || count === 0;
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space.sm) }]}>
      <View style={styles.head}>
        <Touchable feedback="icon" haptic="light" onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Seçimi bitir">
          <Ionicons name="close" size={20} color={colors.textPrimary} />
        </Touchable>
        <Text style={styles.count} {...textScale.dense}>
          {count ? `${count} seçili` : "Kayıt seçin"}
        </Text>
        <View style={styles.flex} />
        <Touchable feedback="chip" onPress={onAll} accessibilityRole="button" style={styles.allBtn}>
          <Text style={styles.link} {...textScale.dense}>
            Tümünü seç
          </Text>
        </Touchable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.actions}>
        {actions.map((a) => (
          <Touchable
            key={a.key}
            feedback="chip"
            haptic={a.primary ? "success" : a.danger ? "warning" : "selection"}
            onPress={a.onPress}
            disabled={off}
            style={[styles.act, a.primary ? { backgroundColor: APP.accent, borderColor: APP.accent } : null, off ? styles.off : null]}
            accessibilityRole="button"
            accessibilityLabel={a.label}
          >
            <Ionicons name={a.icon} size={18} color={a.primary ? APP.onAccent : a.danger ? colors.danger : APP.accent} />
            <Text style={[styles.actText, a.primary ? { color: APP.onAccent } : a.danger ? { color: colors.danger } : null]} {...textScale.badge}>
              {a.label}
            </Text>
          </Touchable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: { backgroundColor: colors.surface1, borderTopWidth: hairline, borderTopColor: colors.border, paddingTop: space.sm, gap: space.sm },
  head: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.md },
  close: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  count: { ...type.h3, color: colors.textPrimary },
  allBtn: { minHeight: 44, justifyContent: "center", paddingHorizontal: space.sm },
  link: { ...type.label, color: APP.accent },
  actions: { flexDirection: "row", gap: space.sm, paddingHorizontal: space.md },
  act: { flexDirection: "row", alignItems: "center", gap: space.xs, minHeight: 44, paddingHorizontal: space.md, borderRadius: radius.pill, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface2 },
  actText: { ...type.labelSm, color: colors.textPrimary },
  off: { opacity: 0.4 },
});
