/**
 * LİSTE ÜST ŞERİDİ — arama kutusu + süzgeç düğmesi (etkin süzgeç sayısı
 * rozetli) + etkin süzgeç çipleri + özet satırı. Projeler girişiyle aynı dil.
 * Arama metni `delay` ms gecikmeyle bildirilir (sunucu listelerinde her tuşta
 * istek atılmaz); dışarıdan temizlenince kutu da boşalır.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Input, Touchable } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

const APP = TOOL_APPS.rehber;

export function ListControls({
  search,
  onSearch,
  placeholder,
  filterCount,
  onFilters,
  chips,
  summary,
  delay = 250,
}: {
  search: string;
  onSearch: (q: string) => void;
  placeholder: string;
  filterCount: number;
  onFilters: () => void;
  chips?: React.ReactNode;
  summary?: string | null;
  delay?: number;
}) {
  const [text, setText] = useState(search);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!timer.current && search !== text) setText(search);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const change = (v: string) => {
    setText(v);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      onSearch(v.trim());
    }, delay);
  };
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Input variant="search" value={text} onChangeText={change} placeholder={placeholder} accessibilityLabel={placeholder} returnKeyType="search" />
        </View>
        <Touchable
          feedback="icon"
          haptic="selection"
          onPress={onFilters}
          style={[styles.btn, filterCount ? styles.btnOn : null]}
          accessibilityRole="button"
          accessibilityLabel={filterCount ? `Süzgeç ve sıralama, ${filterCount} etkin` : "Süzgeç ve sıralama"}
        >
          <Ionicons name="options-outline" size={22} color={filterCount ? APP.onAccent : colors.textSecondary} />
          {filterCount ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText} {...textScale.badge}>
                {filterCount}
              </Text>
            </View>
          ) : null}
        </Touchable>
      </View>
      {chips}
      {summary ? (
        <Text style={styles.summary} {...textScale.dense}>
          {summary}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  flex: { flex: 1 },
  btn: { width: 48, height: 48, borderRadius: radius.lg, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  btnOn: { backgroundColor: APP.accent, borderColor: APP.accent },
  badge: { position: "absolute", top: -4, right: -4, minWidth: 18, height: 18, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.danger, paddingHorizontal: space.xxs },
  badgeText: { ...type.nano, color: colors.onDark },
  summary: { ...type.caption, color: colors.textTertiary },
});
