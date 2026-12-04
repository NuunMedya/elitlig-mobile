/**
 * ÇOKLU SEÇİM ÇUBUĞU — satıra basılı tutunca açılır, alt çubuğun yerini alır.
 *
 * Seçilen kartlara tek dokunuşla: Tamamla, Bugüne al, Yarına ertele, Önemli yap;
 * "Diğer" ile sabitle, arşivle ve sil (POST /api/todos/bulk). Yetkinin yetmediği
 * kartlar sunucuda atlanır ve sayısı bildirilir.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Touchable } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

const APP = TOOL_APPS.gorevler;
type IconName = keyof typeof Ionicons.glyphMap;

export function SelectionBar({
  count,
  busy,
  onClose,
  onAll,
  onComplete,
  onToday,
  onTomorrow,
  onImportant,
  onMore,
}: {
  count: number;
  busy: boolean;
  onClose: () => void;
  onAll: () => void;
  onComplete: () => void;
  onToday: () => void;
  onTomorrow: () => void;
  onImportant: () => void;
  onMore: () => void;
}) {
  const insets = useSafeAreaInsets();
  const off = busy || count === 0;
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space.sm) }]}>
      <View style={styles.head}>
        <Touchable feedback="icon" haptic="light" onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Seçimi bitir">
          <Ionicons name="close" size={20} color={colors.textPrimary} />
        </Touchable>
        <Text style={styles.count} {...textScale.dense}>
          {count ? `${count} seçili` : "Kart seç"}
        </Text>
        <View style={styles.flex} />
        <Touchable feedback="chip" onPress={onAll} accessibilityRole="button">
          <Text style={styles.link} {...textScale.dense}>
            Tümünü seç
          </Text>
        </Touchable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.actions}>
        <Act icon="checkmark-circle" label="Tamamla" primary disabled={off} onPress={onComplete} />
        <Act icon="sunny-outline" label="Bugüne al" disabled={off} onPress={onToday} />
        <Act icon="arrow-redo-outline" label="Yarına" disabled={off} onPress={onTomorrow} />
        <Act icon="flag-outline" label="Önemli" disabled={off} onPress={onImportant} />
        <Act icon="ellipsis-horizontal" label="Diğer" disabled={off} onPress={onMore} />
      </ScrollView>
    </View>
  );
}

function Act({ icon, label, onPress, disabled, primary }: { icon: IconName; label: string; onPress: () => void; disabled: boolean; primary?: boolean }) {
  return (
    <Touchable
      feedback="chip"
      haptic={primary ? "success" : "selection"}
      onPress={onPress}
      disabled={disabled}
      style={[styles.act, primary ? { backgroundColor: APP.accent, borderColor: APP.accent } : null, disabled ? styles.off : null]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={18} color={primary ? APP.onAccent : APP.accent} />
      <Text style={[styles.actText, primary ? { color: APP.onAccent } : null]} {...textScale.badge}>
        {label}
      </Text>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: { backgroundColor: colors.surface1, borderTopWidth: hairline, borderTopColor: colors.border, paddingTop: space.sm, gap: space.sm },
  head: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.md },
  close: { width: 36, height: 36, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  count: { ...type.h3, color: colors.textPrimary },
  link: { ...type.label, color: APP.accent },
  actions: { flexDirection: "row", gap: space.sm, paddingHorizontal: space.md },
  act: { flexDirection: "row", alignItems: "center", gap: space.xs, minHeight: 40, paddingHorizontal: space.md, borderRadius: radius.pill, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface2 },
  actText: { ...type.labelSm, color: colors.textPrimary },
  off: { opacity: 0.4 },
});
