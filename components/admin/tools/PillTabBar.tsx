/**
 * HAP ALT ÇUBUK — araçların kendi alt gezinmesi: iki sekme · ortada yüzen (+) · iki sekme.
 *
 * Muhasebe alt çubuğunun (MuhasebeTabBar) rota bağımsız ikizi: seçili sekmenin
 * arkasındaki hap yaylanarak kayar, simge seçilince hafifçe zıplar, ortadaki
 * (+) aracın TEK birincil eylemini açar. Klavye açıkken çubuk gizlenir.
 * "Hareketi azalt" açıksa hap anında yer değiştirir, simge zıplamaz.
 *
 * Yapılacaklar kullanır; sekme değişimi çağıranın durumudur (rota değil).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Keyboard, Platform, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Touchable, useReduceMotion } from "@/components/ui";
import { TOOL_APPS, type ToolAppKey } from "@/lib/admin/toolApps";
import { colors, elevate, glowStyle, hairline, radius, space, spring, textScale, type } from "@/theme";

const BAR_HEIGHT = 58;
const PILL_WIDTH = 56;
const PILL_HEIGHT = 30;
const ADD_SIZE = 56;

type IconName = keyof typeof Ionicons.glyphMap;

export interface PillTab<K extends string = string> {
  key: K;
  label: string;
  icon: IconName;
  iconOn: IconName;
  /** Uyarı sayısı (gecikmiş iş gibi); 0 ya da yoksa görünmez. */
  badge?: number;
}

export function PillTabBar<K extends string>({
  app,
  left,
  right,
  value,
  onSelect,
  onAdd,
  addLabel,
  addIcon = "add",
}: {
  app: ToolAppKey;
  left: PillTab<K>[];
  right: PillTab<K>[];
  /** Seçili sekme; null: hiçbiri (ör. başka bir görünüm açık). */
  value: K | null;
  onSelect: (key: K) => void;
  onAdd: () => void;
  addLabel: string;
  /** Ortadaki düğmenin simgesi (varsayılan: artı). */
  addIcon?: IconName;
}) {
  const identity = TOOL_APPS[app];
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const [keyboard, setKeyboard] = useState(false);
  const centers = useRef<Partial<Record<string, number>>>({});
  const pillX = useRef(new Animated.Value(0)).current;
  const pillOpacity = useRef(new Animated.Value(0)).current;
  const placed = useRef(false);
  const [layoutTick, setLayoutTick] = useState(0);

  useEffect(() => {
    if (Platform.OS === "web") return undefined;
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", () => setKeyboard(true));
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    const cx = value == null ? undefined : centers.current[value];
    if (cx == null) {
      Animated.timing(pillOpacity, { toValue: 0, duration: 120, useNativeDriver: true }).start();
      return;
    }
    const target = cx - PILL_WIDTH / 2;
    Animated.timing(pillOpacity, { toValue: 1, duration: 120, useNativeDriver: true }).start();
    if (!placed.current || reduce) {
      pillX.setValue(target);
      placed.current = true;
      return;
    }
    Animated.spring(pillX, { toValue: target, ...spring.slide }).start();
  }, [value, layoutTick, pillX, pillOpacity, reduce]);

  if (keyboard) return null;

  const renderTab = (tab: PillTab<K>) => (
    <TabButton
      key={tab.key}
      tab={tab}
      selected={tab.key === value}
      accent={identity.accent}
      onPress={() => onSelect(tab.key)}
      onCenter={(x) => {
        if (centers.current[tab.key] !== x) {
          centers.current[tab.key] = x;
          setLayoutTick((n) => n + 1);
        }
      }}
    />
  );

  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom }]} accessibilityRole="tablist">
      <View style={styles.row}>
        {/* Kapsül satırın İÇİNDE: tablette satır ortalanır, konumlar satıra göredir. */}
        <Animated.View pointerEvents="none" style={[styles.pill, { backgroundColor: identity.accentSoft, opacity: pillOpacity, transform: [{ translateX: pillX }] }]} />
        {left.map(renderTab)}
        <View style={styles.addSlot}>
          <Touchable
            feedback="fab"
            haptic="medium"
            onPress={onAdd}
            accessibilityRole="button"
            accessibilityLabel={addLabel}
            style={[styles.add, elevate(3), glowStyle(identity.accent, 2), { backgroundColor: identity.accent }]}
          >
            <Ionicons name={addIcon} size={addIcon === "add" ? 30 : 26} color={identity.onAccent} />
          </Touchable>
        </View>
        {right.map(renderTab)}
      </View>
    </View>
  );
}

function TabButton<K extends string>({ tab, selected, accent, onPress, onCenter }: { tab: PillTab<K>; selected: boolean; accent: string; onPress: () => void; onCenter: (x: number) => void }) {
  const reduce = useReduceMotion();
  const bounce = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!selected || reduce) return;
    bounce.setValue(0.78);
    Animated.spring(bounce, { toValue: 1, ...spring.pop }).start();
  }, [selected, reduce, bounce]);

  return (
    <Touchable
      feedback="none"
      haptic="selection"
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={tab.badge ? `${tab.label}, ${tab.badge} uyarı` : tab.label}
      style={styles.tab}
      onLayout={(e) => {
        const { x, width } = e.nativeEvent.layout;
        onCenter(Math.round(x + width / 2));
      }}
    >
      <Animated.View style={[styles.iconBox, { transform: [{ scale: bounce }] }]}>
        <Ionicons name={selected ? tab.iconOn : tab.icon} size={21} color={selected ? accent : colors.textTertiary} />
        {tab.badge ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText} {...textScale.badge}>
              {tab.badge > 9 ? "9+" : tab.badge}
            </Text>
          </View>
        ) : null}
      </Animated.View>
      <Text style={[styles.label, { color: selected ? accent : colors.textTertiary }]} numberOfLines={1} {...textScale.badge}>
        {tab.label}
      </Text>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: colors.surface1, borderTopWidth: hairline, borderTopColor: colors.border },
  /** Tablette düğmeler ekran boyunca dağılmaz, ortada toplanır. */
  row: { flexDirection: "row", alignItems: "center", height: BAR_HEIGHT, width: "100%", maxWidth: 640, alignSelf: "center" },
  tab: { flex: 1, height: BAR_HEIGHT, alignItems: "center", justifyContent: "center", gap: space.xxs },
  iconBox: { width: PILL_WIDTH, height: PILL_HEIGHT, alignItems: "center", justifyContent: "center" },
  label: { ...type.micro },
  pill: { position: "absolute", top: space.xs + space.xxs, left: 0, width: PILL_WIDTH, height: PILL_HEIGHT, borderRadius: radius.pill },
  addSlot: { width: ADD_SIZE + space.xxl, alignItems: "center", justifyContent: "center", height: BAR_HEIGHT },
  add: { width: ADD_SIZE, height: ADD_SIZE, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", marginTop: -space.xl },
  badge: {
    position: "absolute",
    top: -3,
    right: space.xs,
    minWidth: 16,
    height: 16,
    paddingHorizontal: space.xs,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.danger,
  },
  badgeText: { ...type.nano, color: colors.onDark },
});
