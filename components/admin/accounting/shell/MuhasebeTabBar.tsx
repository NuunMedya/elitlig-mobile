/**
 * MUHASEBE ALT ÇUBUĞU — Özet · Hareketler · (+) · Hesaplar · Maçlar.
 *
 * Muhasebe telefonda ayrı bir uygulama gibi davranır: gezinme üstteki hap
 * sırası yerine altta, başparmağın erişeceği yerde durur. Ortadaki yüzen (+)
 * her sekmeden hızlı kayıt sayfasını açar.
 *
 * GÖRÜNÜRLÜK (visibleSections ile aynı): beşinci sekme Maç Muhasebesi
 * (accounting.* yetkisi); yetki yoksa Raporlar (kategori, cari, düzenli ödeme,
 * Türkiye geneli yetkisi varsa Türkiye). Yetkisi olanlarda Raporlar Özet'teki
 * satırdan açılır.
 *
 * HAREKET: seçili sekmenin arkasındaki hap yaylanarak kayar; simge seçilince
 * hafifçe zıplar; "hareketi azalt" açıksa hap anında yer değiştirir.
 * Sekme değişimi `replace` ile yapılır (geri oku bölümler arasında dolaştırmaz).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { usePathname, useRouter } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Keyboard, Platform, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Touchable, useReduceMotion } from "@/components/ui";
import { hasAnyPermission } from "@/lib/admin/access";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { visibleSections } from "@/lib/api/admin/accounting";
import { useAuth } from "@/providers/AuthProvider";
import { colors, elevate, glowStyle, hairline, radius, space, spring, textScale, type } from "@/theme";

const APP = TOOL_APPS.muhasebe;
const HOME = "/yonetim/araclar/muhasebe";
const BAR_HEIGHT = 58;
const PILL_WIDTH = 56;
const PILL_HEIGHT = 30;
const ADD_SIZE = 56;

type IconName = keyof typeof Ionicons.glyphMap;
type TabKey = "ozet" | "hareketler" | "hesaplar" | "mac" | "raporlar" | "turkiye";

interface TabDef {
  key: TabKey;
  label: string;
  icon: IconName;
  iconOn: IconName;
  route: string;
}

/** Aktif sekme: yola göre. Hesap ayrıntısı Hesaplar'a, Türkiye (5. sekme değilse) hiçbirine ait. */
function activeKey(path: string, hasMac: boolean): TabKey {
  if (path.endsWith("/raporlar")) return "raporlar";
  if (path.endsWith("/on-muhasebe")) return "hareketler";
  if (path.includes("/hesap")) return "hesaplar";
  if (path.endsWith("/mac")) return "mac";
  if (path.endsWith("/turkiye")) return hasMac ? "turkiye" : "raporlar";
  return "ozet";
}

export function MuhasebeTabBar({ onAdd }: { onAdd: () => void }) {
  const auth = useAuth();
  const router = useRouter();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const [keyboard, setKeyboard] = useState(false);

  useEffect(() => {
    if (Platform.OS === "web") return undefined;
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", () => setKeyboard(true));
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const sections = useMemo(() => visibleSections(auth.user, (perms) => hasAnyPermission(auth.user, perms)), [auth.user]);
  const tabs = useMemo<TabDef[]>(() => {
    const list: TabDef[] = [
      { key: "ozet", label: "Özet", icon: "pie-chart-outline", iconOn: "pie-chart", route: HOME },
      { key: "hareketler", label: "Hareketler", icon: "list-outline", iconOn: "list", route: `${HOME}/on-muhasebe` },
      { key: "hesaplar", label: "Hesaplar", icon: "wallet-outline", iconOn: "wallet", route: `${HOME}/hesaplar` },
    ];
    const mac = sections.find((s) => s.key === "mac");
    if (mac) list.push({ key: "mac", label: "Maçlar", icon: "football-outline", iconOn: "football", route: mac.route });
    else list.push({ key: "raporlar", label: "Raporlar", icon: "bar-chart-outline", iconOn: "bar-chart", route: `${HOME}/raporlar` });
    return list;
  }, [sections]);

  const current = activeKey(path, sections.some((x) => x.key === "mac"));
  const left = tabs.slice(0, 2);
  const right = tabs.slice(2);

  /* Kayan hap: her sekmenin merkez x'i ölçülür; seçim değişince yaylanır. */
  const centers = useRef<Partial<Record<TabKey, number>>>({});
  const pillX = useRef(new Animated.Value(0)).current;
  const pillOpacity = useRef(new Animated.Value(0)).current;
  const placed = useRef(false);
  const [layoutTick, setLayoutTick] = useState(0);

  useEffect(() => {
    const cx = centers.current[current];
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
  }, [current, layoutTick, pillX, pillOpacity, reduce]);

  if (!auth.user || keyboard) return null;

  const go = (tab: TabDef) => {
    if (tab.key === current) return;
    router.replace(tab.route as never);
  };

  const renderTab = (tab: TabDef) => (
    <TabButton
      key={tab.key}
      tab={tab}
      selected={tab.key === current}
      onPress={() => go(tab)}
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
      <Animated.View
        pointerEvents="none"
        style={[styles.pill, { backgroundColor: APP.accentSoft, opacity: pillOpacity, transform: [{ translateX: pillX }] }]}
      />
      <View style={styles.row}>
        {left.map(renderTab)}
        <View style={styles.addSlot}>
          <Touchable
            feedback="fab"
            haptic="medium"
            onPress={onAdd}
            accessibilityLabel="Yeni kayıt: gelir, gider ya da virman"
            style={[styles.add, elevate(3), glowStyle(APP.accent, 2), { backgroundColor: APP.accent }]}
          >
            <Ionicons name="add" size={30} color={APP.onAccent} />
          </Touchable>
        </View>
        {right.map(renderTab)}
      </View>
    </View>
  );
}

function TabButton({ tab, selected, onPress, onCenter }: { tab: TabDef; selected: boolean; onPress: () => void; onCenter: (x: number) => void }) {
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
      accessibilityLabel={tab.label}
      style={styles.tab}
      onLayout={(e) => {
        const { x, width } = e.nativeEvent.layout;
        onCenter(Math.round(x + width / 2));
      }}
    >
      <Animated.View style={[styles.iconBox, { transform: [{ scale: bounce }] }]}>
        <Ionicons name={selected ? tab.iconOn : tab.icon} size={21} color={selected ? APP.accent : colors.textTertiary} />
      </Animated.View>
      <Text style={[styles.label, { color: selected ? APP.accent : colors.textTertiary }]} numberOfLines={1} {...textScale.badge}>
        {tab.label}
      </Text>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.surface1,
    borderTopWidth: hairline,
    borderTopColor: colors.border,
  },
  row: { flexDirection: "row", alignItems: "center", height: BAR_HEIGHT },
  tab: { flex: 1, height: BAR_HEIGHT, alignItems: "center", justifyContent: "center", gap: space.xxs },
  iconBox: { width: PILL_WIDTH, height: PILL_HEIGHT, alignItems: "center", justifyContent: "center" },
  label: { ...type.micro },
  pill: {
    position: "absolute",
    top: space.xs + space.xxs,
    left: 0,
    width: PILL_WIDTH,
    height: PILL_HEIGHT,
    borderRadius: radius.pill,
  },
  addSlot: { width: ADD_SIZE + space.xxl, alignItems: "center", justifyContent: "center", height: BAR_HEIGHT },
  add: {
    width: ADD_SIZE,
    height: ADD_SIZE,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    marginTop: -space.xl,
  },
});
