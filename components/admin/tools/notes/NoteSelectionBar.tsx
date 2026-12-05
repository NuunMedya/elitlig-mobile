/**
 * NOT ÇOKLU SEÇİM ÇUBUĞU — karta basılı tutunca açılır, alt çubuğun yerini alır.
 *
 * Seçilen notlara tek dokunuşla: Sabitle, Renk, Etiket, Arşivle, Çöpe taşı;
 * "Diğer" ile deftere taşı ve Markdown olarak paylaş. Çöp kutusunda: Geri al ve
 * Kalıcı sil. Her toplu işlem "Geri al" ile geri alınabilir (ekran yönetir).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Touchable } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

const APP = TOOL_APPS["not-defteri"];
type IconName = keyof typeof Ionicons.glyphMap;

export function NoteSelectionBar({
  count,
  busy,
  mode,
  allPinned,
  archivedView,
  onClose,
  onAll,
  onPin,
  onColor,
  onTag,
  onArchive,
  onTrash,
  onMore,
  onRestore,
  onDestroy,
}: {
  count: number;
  busy: boolean;
  mode: "normal" | "trash";
  allPinned: boolean;
  archivedView: boolean;
  onClose: () => void;
  onAll: () => void;
  onPin: () => void;
  onColor: () => void;
  onTag: () => void;
  onArchive: () => void;
  onTrash: () => void;
  onMore: () => void;
  onRestore: () => void;
  onDestroy: () => void;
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
          {count ? `${count} seçili` : "Not seç"}
        </Text>
        <View style={styles.flex} />
        <Touchable feedback="chip" onPress={onAll} accessibilityRole="button" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Text style={styles.link} {...textScale.dense}>
            Tümünü seç
          </Text>
        </Touchable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.actions}>
        {mode === "trash" ? (
          <>
            <Act icon="arrow-undo" label="Geri al" primary disabled={off} onPress={onRestore} />
            <Act icon="close-circle-outline" label="Kalıcı sil" danger disabled={off} onPress={onDestroy} />
          </>
        ) : (
          <>
            <Act icon={allPinned ? "pin" : "pin-outline"} label={allPinned ? "Sabiti kaldır" : "Sabitle"} primary disabled={off} onPress={onPin} />
            <Act icon="color-palette-outline" label="Renk" disabled={off} onPress={onColor} />
            <Act icon="pricetag-outline" label="Etiket" disabled={off} onPress={onTag} />
            <Act icon={archivedView ? "arrow-undo-outline" : "archive-outline"} label={archivedView ? "Arşivden çıkar" : "Arşivle"} disabled={off} onPress={onArchive} />
            <Act icon="trash-outline" label="Çöpe taşı" danger disabled={off} onPress={onTrash} />
            <Act icon="ellipsis-horizontal" label="Diğer" disabled={off} onPress={onMore} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Act({ icon, label, onPress, disabled, primary, danger }: { icon: IconName; label: string; onPress: () => void; disabled: boolean; primary?: boolean; danger?: boolean }) {
  const fg = primary ? APP.onAccent : danger ? colors.danger : APP.accent;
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
      <Ionicons name={icon} size={18} color={fg} />
      <Text style={[styles.actText, primary ? { color: APP.onAccent } : danger ? { color: colors.danger } : null]} {...textScale.badge}>
        {label}
      </Text>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: { backgroundColor: colors.surface1, borderTopWidth: hairline, borderTopColor: colors.border, paddingTop: space.sm, gap: space.sm },
  head: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.md },
  close: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  count: { ...type.h3, color: colors.textPrimary },
  link: { ...type.label, color: APP.accent },
  actions: { flexDirection: "row", gap: space.sm, paddingHorizontal: space.md },
  act: { flexDirection: "row", alignItems: "center", gap: space.xs, minHeight: 44, paddingHorizontal: space.md, borderRadius: radius.pill, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface2 },
  actText: { ...type.labelSm, color: colors.textPrimary },
  off: { opacity: 0.4 },
});
