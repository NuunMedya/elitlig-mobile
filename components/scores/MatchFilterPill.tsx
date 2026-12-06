/**
 * MatchFilterPill — Maçlar alt çubuğundaki süzgeç hapı. İki satır:
 * başlık ("Tüm Türkiye", "FREELİG", "3 il · 5 lig") ve alt satır. Dokununca
 * `MatchFilterSheet` açılır. Görünüşü `LeaguePicker compact` ile aynıdır.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Touchable, useHeaderTone } from "@/components/ui";
import { filterSummary, type MatchFilter } from "@/hooks/useMatchFilter";
import { colors, fonts, hairline, radius, space, textScale, type } from "@/theme";

export const MatchFilterPill = memo(function MatchFilterPill({
  filter,
  onPress,
}: {
  filter: MatchFilter;
  onPress: () => void;
}) {
  const ink = useHeaderTone("paper") === "ink";
  const { title, subtitle, wide } = filterSummary(filter);
  return (
    <Touchable
      feedback="chip"
      haptic="selection"
      onPress={onPress}
      style={[styles.pill, ink ? styles.ink : styles.paper]}
      accessibilityRole="button"
      accessibilityLabel={`Maç süzgeci: ${title}, ${subtitle}`}
      accessibilityHint="İl, lig, sezon ve grup seçmek için dokunun"
      testID="league-picker"
    >
      <View style={styles.text}>
        <View style={styles.head}>
          <Ionicons name={wide ? "earth" : "trophy"} size={12} color={ink ? colors.onDark : colors.brandAccent} />
          <Text style={[styles.title, ink ? styles.titleInk : null]} numberOfLines={1} {...textScale.dense}>
            {title}
          </Text>
        </View>
        <Text style={[styles.sub, ink ? styles.subInk : null]} numberOfLines={1} {...textScale.dense}>
          {subtitle}
        </Text>
      </View>
      <Ionicons name="options-outline" size={14} color={ink ? colors.onDark : colors.brandAccent} />
    </Touchable>
  );
});

const styles = StyleSheet.create({
  pill: {
    flex: 1,
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingLeft: space.sm,
    paddingRight: space.s,
    borderRadius: radius.lg,
  },
  paper: { backgroundColor: colors.glass, borderWidth: hairline, borderColor: colors.glassLine },
  ink: { backgroundColor: colors.inkPill, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.inkPillBorder },
  text: { flex: 1, minWidth: 0, gap: space.px },
  head: { flexDirection: "row", alignItems: "center", gap: space.xs },
  title: { ...type.label, fontFamily: fonts.semibold, color: colors.textPrimary, flexShrink: 1 },
  titleInk: { color: colors.onDark },
  sub: { ...type.caption, color: colors.textTertiary },
  subInk: { color: colors.onDarkMuted },
});
