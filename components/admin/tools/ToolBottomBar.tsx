/**
 * ARAÇ ALT ÇUBUĞU — her aracın kendi alt menüsü (Muhasebe alt çubuğu gibi).
 *
 * Araç ekranında (`AdminScreen app=… appTabs=…`) bölümler başlıkta değil,
 * ekranın ALTINDA, başparmağın eriştiği yerde durur. En fazla 4 bölüm
 * çubukta görünür; daha fazlası varsa dördüncü yuva "Diğer" olur ve kalan
 * bölümler alttan açılan sayfada listelenir. Seçili bölüm her zaman
 * çubukta kalır (sonraki sıradaysa son yuvaya geçer).
 *
 * Klavye açıkken çubuk gizlenir (yazı alanını örtmesin). Yüzen düğmeler
 * (ToolFab) çubuğun yüksekliğini `useToolBarInset` ile okuyup üstünde durur.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { createContext, useContext, useEffect, useState } from "react";
import { Keyboard, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Touchable } from "@/components/ui";
import { TOOL_APPS, type ToolAppKey } from "@/lib/admin/toolApps";
import { colors, elevate, frame, hairline, radius, space, textScale, type } from "@/theme";

export const TOOL_BAR_HEIGHT = 60;
const SLOTS = 4;

/** Araç ekranı alt çubuğu var mı? (AdminScreen sağlar; ToolTabs buna göre altta çizilir.) */
export const ToolBarPlacementContext = createContext<"top" | "bottom">("top");
/** Alt çubuğun güvenli alan hariç yüksekliği (0: çubuk yok). Yüzen düğmeler bunun üstünde durur. */
export const ToolBarInsetContext = createContext(0);
export const useToolBarInset = () => useContext(ToolBarInsetContext);

export interface ToolBarItem<K extends string = string> {
  key: K;
  label: string;
  /** Alt çubuktaki kısa ad (sığmayan uzun adlar için); "Diğer" sayfası tam adı gösterir. */
  short?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  count?: number;
  alert?: boolean;
}

/** Çubukta görünecek anahtarlar: ilk SLOTS-1 + (seçili sonraki sıradaysa o, değilse sıradaki). */
export function barKeys<K extends string>(items: ToolBarItem<K>[], value: K, slots = SLOTS): K[] {
  const keys = items.map((i) => i.key);
  if (keys.length <= slots + 1) return keys;
  const head = keys.slice(0, slots - 1);
  const last = head.includes(value) || !keys.includes(value) ? keys[slots - 1] : value;
  return [...head, last];
}

function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (Platform.OS === "web") return undefined;
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", () => setOpen(true));
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
}

export function ToolBottomBar<K extends string>({
  app,
  items,
  value,
  onChange,
}: {
  app: ToolAppKey;
  items: ToolBarItem<K>[];
  value: K;
  onChange: (key: K) => void;
}) {
  const identity = TOOL_APPS[app];
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardOpen();
  const [more, setMore] = useState(false);
  if (items.length < 2 || keyboard) return null;

  const shown = barKeys(items, value);
  const overflow = items.filter((i) => !shown.includes(i.key));
  const overflowAlert = overflow.filter((i) => i.alert).reduce((n, i) => n + (i.count || 1), 0);

  const select = (key: K) => {
    setMore(false);
    if (key !== value) onChange(key);
  };

  return (
    <>
      <View style={[styles.bar, elevate(2), { paddingBottom: Math.max(insets.bottom, space.xs) }]} accessibilityRole="tablist">
        <View style={styles.barRow}>
        {items
          .filter((i) => shown.includes(i.key))
          .map((item) => (
            <BarButton
              key={item.key}
              icon={item.icon ?? "ellipse-outline"}
              label={item.short ?? item.label}
              count={item.count}
              alert={item.alert}
              selected={item.key === value}
              accent={identity.accent}
              accentSoft={identity.accentSoft}
              onPress={() => select(item.key)}
            />
          ))}
        {overflow.length ? (
          <BarButton
            icon="grid-outline"
            label="Diğer"
            count={overflowAlert || undefined}
            alert={overflowAlert > 0}
            selected={more}
            accent={identity.accent}
            accentSoft={identity.accentSoft}
            onPress={() => setMore(true)}
            accessibilityLabel={`Diğer bölümler (${overflow.length})`}
          />
        ) : null}
        </View>
      </View>

      <Modal visible={more} transparent animationType="slide" onRequestClose={() => setMore(false)} statusBarTranslucent>
        <Pressable style={styles.scrim} onPress={() => setMore(false)} accessibilityRole="button" accessibilityLabel="Kapat" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + space.md }]}>
          <View style={styles.grip} />
          <Text style={styles.sheetTitle} accessibilityRole="header" {...textScale.dense}>
            {identity.title} bölümleri
          </Text>
          <ScrollView style={styles.sheetList} contentContainerStyle={{ gap: space.xxs }}>
            {items.map((item) => {
              const selected = item.key === value;
              return (
                <Touchable
                  key={item.key}
                  feedback="row"
                  haptic="selection"
                  onPress={() => select(item.key)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  accessibilityLabel={item.count ? `${item.label} (${item.count})` : item.label}
                  style={[styles.row, selected && { backgroundColor: identity.accentSoft }]}
                >
                  <View style={[styles.rowIcon, { backgroundColor: selected ? identity.accent : identity.accentSoft }]}>
                    <Ionicons name={item.icon ?? "ellipse-outline"} size={18} color={selected ? identity.onAccent : identity.accent} />
                  </View>
                  <Text style={[styles.rowLabel, selected && { color: identity.accent }]} numberOfLines={1} {...textScale.dense}>
                    {item.label}
                  </Text>
                  {item.count ? (
                    <View style={[styles.rowCount, item.alert && styles.countAlert]}>
                      <Text style={[styles.countText, item.alert && styles.countTextAlert]} {...textScale.badge}>
                        {item.count}
                      </Text>
                    </View>
                  ) : null}
                </Touchable>
              );
            })}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

function BarButton({
  icon,
  label,
  count,
  alert,
  selected,
  accent,
  accentSoft,
  onPress,
  accessibilityLabel,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  count?: number;
  alert?: boolean;
  selected: boolean;
  accent: string;
  accentSoft: string;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  const filled = (selected && !icon.endsWith("-outline") ? icon : selected ? (icon.replace(/-outline$/, "") as typeof icon) : icon) as typeof icon;
  const glyph = filled in Ionicons.glyphMap ? filled : icon;
  return (
    <Touchable
      feedback="icon"
      haptic="selection"
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={accessibilityLabel ?? (count ? `${label} (${count})` : label)}
      style={styles.tab}
    >
      <View style={[styles.pill, selected && { backgroundColor: accentSoft }]}>
        <Ionicons name={glyph} size={21} color={selected ? accent : colors.textSecondary} />
        {count ? (
          <View style={[styles.badge, alert ? styles.badgeAlert : { backgroundColor: accent }]}>
            <Text style={styles.badgeText} {...textScale.badge}>
              {count > 99 ? "99+" : count}
            </Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.label, { color: selected ? accent : colors.textSecondary }]} numberOfLines={1} {...textScale.badge}>
        {label}
      </Text>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  /** Tablette düğmeler ekran boyunca dağılmaz, ortada toplanır. */
  barRow: { flex: 1, flexDirection: "row", alignItems: "stretch", width: "100%", maxWidth: 760, alignSelf: "center" },
  bar: {
    minHeight: TOOL_BAR_HEIGHT,
    paddingTop: space.xs,
    paddingHorizontal: space.xs,
    backgroundColor: colors.surface1,
    borderTopWidth: hairline,
    borderTopColor: colors.separator,
  },
  tab: { flex: 1, alignItems: "center", justifyContent: "center", gap: 2, minHeight: 48 },
  pill: { width: 56, height: 30, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  label: { ...type.micro, letterSpacing: 0, maxWidth: "100%", paddingHorizontal: 2 },
  badge: {
    position: "absolute",
    top: -2,
    right: 6,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: colors.surface1,
  },
  badgeAlert: { backgroundColor: colors.danger },
  badgeText: { ...type.nano, color: colors.textOnBrand },
  scrim: { flex: 1, backgroundColor: "rgba(8,6,20,0.45)" },
  sheet: {
    ...frame.form,
    maxHeight: "75%",
    paddingTop: space.xs,
    paddingHorizontal: space.md,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    backgroundColor: colors.surface1,
  },
  grip: { alignSelf: "center", width: 40, height: 4, borderRadius: radius.pill, backgroundColor: colors.separator, marginBottom: space.sm },
  sheetTitle: { ...type.labelSm, color: colors.textTertiary, marginBottom: space.sm, marginLeft: space.xs },
  sheetList: { flexGrow: 0 },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 52, paddingHorizontal: space.sm, borderRadius: radius.lg },
  rowIcon: { width: 36, height: 36, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  rowLabel: { ...type.label, color: colors.textPrimary, flex: 1 },
  rowCount: { minWidth: 24, height: 22, paddingHorizontal: 7, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  countAlert: { backgroundColor: colors.danger },
  countText: { ...type.numSmStrong, color: colors.textPrimary },
  countTextAlert: { color: colors.textOnBrand },
});
