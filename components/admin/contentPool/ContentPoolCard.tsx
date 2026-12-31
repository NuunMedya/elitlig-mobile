/** Araçlar merkezinde öne çıkan içerik havuzu kartı: bekleyen içerik sayısı ve iki kısayol. */

import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { appTone, Pop } from "@/components/admin/home/AppTiles";
import { Button, IconTile, Touchable } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { useSuggestions } from "./TodayTab";

export function ContentPoolCard({ onOpen }: { onOpen: (tab?: "toplu") => void }) {
  const app = TOOL_APPS["icerik-havuzu"];
  const { waiting, suggestions, memoryReady } = useSuggestions();
  const caption = !memoryReady || !suggestions.length ? app.tagline : waiting ? `${waiting} içerik paylaşılmayı bekliyor` : "Bugünün içerikleri paylaşıldı";
  return (
    <Pop index={1}>
      <View style={s.card}>
        <Touchable feedback="card" haptic="light" onPress={() => onOpen()} style={s.head} accessibilityRole="button" accessibilityLabel={`${app.title}. ${caption}`}>
          <IconTile icon={app.icon} tone={appTone(app.key)} size={48} />
          <View style={s.flex}>
            <Text style={s.title} {...textScale.dense}>
              {app.title}
            </Text>
            <Text style={s.sub} numberOfLines={2} {...textScale.dense}>
              {caption}
            </Text>
          </View>
          <Ionicons name="arrow-forward" size={18} color={colors.textTertiary} />
        </Touchable>
        <View style={s.row}>
          <Button label="Bugün paylaş" icon="share-outline" variant="secondary" onPress={() => onOpen()} style={s.flex} />
          <Button label="Toplu" variant="secondary" onPress={() => onOpen("toplu")} />
        </View>
      </View>
    </Pop>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: { gap: space.md, padding: space.md, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  head: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 48 },
  title: { ...type.h3, color: colors.textPrimary },
  sub: { ...type.bodySm, color: colors.textSecondary },
  row: { flexDirection: "row", gap: space.sm },
});
