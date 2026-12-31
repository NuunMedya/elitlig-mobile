/** Araçlar merkezinde öne çıkan çağrı merkezi kartı: bugünün rakamı ve iki kısayol. */

import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { Pop, appTone } from "@/components/admin/home/AppTiles";
import { Button, IconTile, Touchable } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import type { DeskDay } from "@/lib/api/admin/callDesk";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

export function CallCenterCard({ day, onOpen }: { day: DeskDay | undefined; onOpen: (tab?: "teyit") => void }) {
  const app = TOOL_APPS["cagri-merkezi"];
  const left = day?.left ? day.left.overdue + day.left.today + day.left.new + day.left.after : 0;
  const open = day ? day.tomorrow.matches - day.tomorrow.confirmed : 0;
  return (
    <Pop index={0}>
      <View style={s.card}>
        <Touchable feedback="card" haptic="light" onPress={() => onOpen()} style={s.head} accessibilityRole="button" accessibilityLabel={`${app.title}. ${app.tagline}`}>
          <IconTile icon={app.icon} tone={appTone(app.key)} size={48} />
          <View style={s.flex}>
            <Text style={s.title} {...textScale.dense}>
              {app.title}
            </Text>
            <Text style={s.sub} numberOfLines={2} {...textScale.dense}>
              {day ? `Bugün ${day.calls.totals.calls} arama yapıldı${left ? `, ${left} kaldı` : ""}` : app.tagline}
            </Text>
          </View>
          <Ionicons name="arrow-forward" size={18} color={colors.textTertiary} />
        </Touchable>
        <View style={s.row}>
          <Button label="Aramaya başla" icon="call" onPress={() => onOpen()} style={s.flex} />
          <Button label={open > 0 ? `Teyit (${open})` : "Teyit"} variant="secondary" onPress={() => onOpen("teyit")} />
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
