/**
 * "DAHA" SAYFASI — Mesajlar alt çubuğundaki Daha sekmesinin açtığı alt sayfa.
 *
 *   GÖRÜNÜMLER (listeyi süzer, sayfa kapanır, Daha sekmesi seçili görünür):
 *     Sabitlenenler · Arşiv · Yanıt bekleyenler (yalnız `messages.view`)
 *   DİĞER (açar):
 *     Yeni grup · Yıldızlı mesajlar · Arama kayıtları (`messages.calls_view`) ·
 *     Mesaj ayarları · Engellenenler · Tümünü okundu say
 *
 * Her satırda sayaç hapı vardır; seçili görünümde onay işareti durur.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";

import { BottomSheet, Touchable } from "@/components/chat/kit";
import type { MessagesView } from "@/components/chat/MessagesTabBar";
import { colors } from "@/lib/chatPalette";
import { hairline, layout, radius, space, textScale, type } from "@/theme";

/** Sayfa kapanırken gezinme / eylem çakışmasın diye kısa gecikme. */
const AFTER_SHEET = 260;

export interface MoreEntry {
  key: string;
  label: string;
  hint?: string;
  icon: keyof typeof Ionicons.glyphMap;
  count?: number;
  selected?: boolean;
  /** Görünüm satırı: seçilince liste süzülür (gecikmesiz). */
  view?: MessagesView;
  onPress?: () => void;
}

export const MessagesMoreSheet = memo(function MessagesMoreSheet({
  visible,
  views,
  actions,
  onClose,
  onSelectView,
}: {
  visible: boolean;
  views: MoreEntry[];
  actions: MoreEntry[];
  onClose: () => void;
  onSelectView: (view: MessagesView) => void;
}) {
  const render = (entry: MoreEntry) => (
    <Touchable
      key={entry.key}
      feedback="row"
      haptic="selection"
      onPress={() => {
        onClose();
        if (entry.view) onSelectView(entry.view);
        else if (entry.onPress) setTimeout(entry.onPress, AFTER_SHEET);
      }}
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(entry.selected) }}
      accessibilityLabel={entry.count ? `${entry.label}, ${entry.count}` : entry.label}
      style={styles.row}
    >
      <View style={[styles.icon, entry.selected ? styles.iconOn : null]}>
        <Ionicons name={entry.icon} size={18} color={entry.selected ? colors.brandAccent : colors.textSecondary} />
      </View>
      <View style={styles.body}>
        <Text style={[styles.label, entry.selected ? styles.labelOn : null]} numberOfLines={1} {...textScale.dense}>{entry.label}</Text>
        {entry.hint ? <Text style={styles.hint} numberOfLines={1} {...textScale.dense}>{entry.hint}</Text> : null}
      </View>
      {entry.count ? (
        <View style={styles.count}>
          <Text style={styles.countText} {...textScale.badge}>{entry.count > 99 ? "99+" : entry.count}</Text>
        </View>
      ) : null}
      {entry.selected ? <Ionicons name="checkmark-circle" size={20} color={colors.brandAccent} /> : entry.view ? <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} /> : null}
    </Touchable>
  );

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Daha" snap="content">
      <View style={styles.sheet}>
        {views.length ? <Text style={styles.group} accessibilityRole="header" {...textScale.badge}>GÖRÜNÜMLER</Text> : null}
        {views.map(render)}
        <View style={styles.rule} />
        <Text style={styles.group} accessibilityRole="header" {...textScale.badge}>DİĞER</Text>
        {actions.map(render)}
      </View>
    </BottomSheet>
  );
});

const styles = StyleSheet.create({
  sheet: { paddingBottom: space.md },
  group: { ...type.overline, color: colors.textTertiary, paddingHorizontal: layout.screenPadding + space.xs, paddingTop: space.sm, paddingBottom: space.xs },
  rule: { height: hairline, marginTop: space.sm, marginHorizontal: layout.screenPadding, backgroundColor: colors.border },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 56, paddingHorizontal: layout.screenPadding + space.xs },
  icon: { width: 36, height: 36, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  iconOn: { backgroundColor: colors.brandDim },
  body: { flex: 1, minWidth: 0 },
  label: { ...type.h3, color: colors.textPrimary },
  labelOn: { color: colors.brandAccent },
  hint: { ...type.caption, color: colors.textTertiary },
  count: { minWidth: 24, height: 22, paddingHorizontal: space.s, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.brandDim },
  countText: { ...type.numSmStrong, color: colors.brandAccent },
});
