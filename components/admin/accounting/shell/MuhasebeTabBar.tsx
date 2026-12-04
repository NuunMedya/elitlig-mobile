/**
 * MUHASEBE ALT ÇUBUĞU — Özet · Hareketler · (+) · [en önemli bölüm] · Menü.
 *
 * Muhasebe telefonda ayrı bir uygulama gibi davranır: gezinme altta, başparmağın
 * erişeceği yerde durur. Ortadaki yüzen (+) her sekmeden hızlı kayıt sayfasını açar.
 *
 * DÖRDÜNCÜ SEKME (yetkiye göre): Türkiye geneli rolü varsa "Türkiye"; yoksa Maç
 * muhasebesi yetkisi varsa "Maçlar"; yoksa "Hesaplar".
 * "MENÜ": web Muhasebe'nin bütün bölümlerini (Hesaplar, Hareketler, Düzenli
 * ödemeler, Bütçe, Proje maliyetleri, Maç muhasebesi, Türkiye geneli, Raporlar)
 * ve hızlı işlemleri (Virman yap, Dışa aktar) büyük kartlar olarak açar. Menüden
 * açılan bölümlerde (alt çubukta sekmesi olmayanlar) "Menü" seçili görünür.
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
import { ActionSheet } from "@/components/admin";
import { useQuickAdd } from "@/components/admin/accounting/shell/QuickAddContext";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { useAuth } from "@/providers/AuthProvider";
import { MuhasebeMenu, useMuhasebeEntries, type MenuEntry, type MenuKey } from "./MuhasebeMenu";
import { useExportActions } from "./useExports";
import { colors, elevate, glowStyle, hairline, radius, space, spring, textScale, type } from "@/theme";

const APP = TOOL_APPS.muhasebe;
const HOME = "/yonetim/araclar/muhasebe";
const BAR_HEIGHT = 58;
const PILL_WIDTH = 56;
const PILL_HEIGHT = 30;
const ADD_SIZE = 56;

type IconName = keyof typeof Ionicons.glyphMap;
type TabKey = "ozet" | "hareketler" | "hesaplar" | "mac" | "turkiye" | "menu";

interface TabDef {
  key: TabKey;
  label: string;
  icon: IconName;
  iconOn: IconName;
  route?: string;
}

/** Yoldan bölüm anahtarı (menüdeki kartla aynı anahtarlar). */
function sectionOf(path: string): MenuKey | "ozet" {
  if (path.endsWith("/turkiye")) return "turkiye";
  if (path.endsWith("/mac")) return "mac";
  if (path.endsWith("/raporlar")) return "raporlar";
  if (path.endsWith("/on-muhasebe")) return "hareketler";
  if (path.endsWith("/duzenli")) return "duzenli";
  if (path.endsWith("/butce")) return "butce";
  if (path.endsWith("/projeler")) return "projeler";
  if (path.includes("/hesap")) return "hesaplar";
  return "ozet";
}

/** Aktif sekme: bölüm alt çubukta sekmeyse o, değilse "Menü". */
function activeKey(section: MenuKey | "ozet", third: TabKey): TabKey {
  if (section === "ozet") return "ozet";
  if (section === "hareketler") return "hareketler";
  if (section === third) return third;
  return "menu";
}

export function MuhasebeTabBar({ onAdd }: { onAdd: () => void }) {
  const auth = useAuth();
  const router = useRouter();
  const quick = useQuickAdd();
  const { entries, hasMac, hasTr } = useMuhasebeEntries();
  const [menuOpen, setMenuOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const exportActions = useExportActions(hasTr);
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

  const thirdKey: TabKey = hasTr ? "turkiye" : hasMac ? "mac" : "hesaplar";
  const tabs = useMemo<TabDef[]>(() => {
    const third: TabDef = hasTr
      ? { key: "turkiye", label: "Türkiye", icon: "earth-outline", iconOn: "earth", route: `${HOME}/turkiye` }
      : hasMac
        ? { key: "mac", label: "Maçlar", icon: "football-outline", iconOn: "football", route: `${HOME}/mac` }
        : { key: "hesaplar", label: "Hesaplar", icon: "wallet-outline", iconOn: "wallet", route: `${HOME}/hesaplar` };
    return [
      { key: "ozet", label: "Özet", icon: "pie-chart-outline", iconOn: "pie-chart", route: HOME },
      { key: "hareketler", label: "Hareketler", icon: "list-outline", iconOn: "list", route: `${HOME}/on-muhasebe` },
      third,
      { key: "menu", label: "Menü", icon: "grid-outline", iconOn: "grid" },
    ];
  }, [hasTr, hasMac]);

  const section = sectionOf(path);
  const current: TabKey = menuOpen ? "menu" : activeKey(section, thirdKey);
  const left = tabs.slice(0, 2);
  const right = tabs.slice(2);
  /** Menüde vurgulanacak kart: açık bölüm. */
  const menuActive: MenuKey | null = section === "ozet" ? null : section;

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
    if (tab.key === "menu") {
      setMenuOpen(true);
      return;
    }
    if (tab.key === current || !tab.route) return;
    router.replace(tab.route as never);
  };

  const openEntry = (entry: MenuEntry) => {
    setMenuOpen(false);
    if (entry.key === menuActive) return;
    router.replace(entry.route as never);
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
      <MuhasebeMenu
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        entries={entries}
        activeKey={menuActive}
        onOpen={openEntry}
        onTransfer={() => {
          setMenuOpen(false);
          quick.open({ kind: "transfer" });
        }}
        onExport={() => {
          setMenuOpen(false);
          setExportOpen(true);
        }}
      />
      <ActionSheet visible={exportOpen} onClose={() => setExportOpen(false)} title="Dışa aktar (CSV)" actions={exportActions} />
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
