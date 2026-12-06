/**
 * MESAJLAR ALT ÇUBUĞU — Mesajlar sekmesine girince genel sekme çubuğunun YERİNE geçer.
 *
 *   [ ‹ Geri ] [ Tümü ] [ Okunmamış ³ ]  ( + )  [ Gruplar ] [ Daha ]
 *
 *   · GERİ: solda, belirgin (marka tonlu hap); kullanıcının geldiği ana sekmeye
 *     döner. Seçilebilir bir görünüm DEĞİLDİR; kayan hap onu taşımaz.
 *   · GÖRÜNÜMLER: Tümü · Okunmamış (sayaç rozetli) · Gruplar. Seçili sekmenin
 *     arkasındaki hap yaylanarak kayar, simge seçilince zıplar, sayaç artınca
 *     yaylanır (`components/admin/tools/PillTabBar.tsx` dilinin ikizi).
 *   · (+) YENİ SOHBET: ortada yükselen düğme; eski yüzen düğmenin yerini alır.
 *   · DAHA: alttan sayfa açar (Sabitlenenler, Arşiv, Yanıt bekleyenler, yıldızlı
 *     mesajlar, ayarlar…). Sayfadan bir görünüm seçiliyse "Daha" sekmesi o görünümün
 *     adını ve simgesini taşır ve kayan hapı alır (ör. "Arşiv").
 *
 * Klavye açıkken (ya da arama sürerken) çubuk gizlenir. Güvenli alan altına
 * eklenir. "Hareketi azalt" açıkken hap anında yer değiştirir, simge zıplamaz,
 * giriş hareketi ve sayaç yayı yoktur.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { memo, useEffect, useRef, useState } from "react";
import { Animated, Keyboard, Platform, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Touchable } from "@/components/chat/kit";
import { useReduceMotion } from "@/components/ui";
import { colors, wa } from "@/lib/chatPalette";
import { elevate, glowStyle, hairline, palette, radius, space, spring, textScale, type } from "@/theme";

export type MessagesView = "all" | "unread" | "groups" | "pinned" | "archive" | "awaiting";

/** "Daha" sayfasından seçilen görünümler. */
export const MORE_VIEWS: MessagesView[] = ["pinned", "archive", "awaiting"];

export const VIEW_TITLE: Record<MessagesView, string> = {
  all: "Mesajlar",
  unread: "Okunmamış",
  groups: "Gruplar",
  pinned: "Sabitlenenler",
  archive: "Arşiv",
  awaiting: "Yanıt bekleyenler",
};

const MORE_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  pinned: "pin",
  archive: "archive",
  awaiting: "time",
};
const MORE_SHORT: Record<string, string> = { pinned: "Sabit", archive: "Arşiv", awaiting: "Bekleyen" };

const BAR_HEIGHT = 58;
const PILL_WIDTH = 54;
const PILL_HEIGHT = 30;
const ADD_SIZE = 56;
const SLOT_ID = { all: "all", unread: "unread", groups: "groups", more: "more" } as const;
type SlotKey = (typeof SLOT_ID)[keyof typeof SLOT_ID];

export interface MessagesTabBarProps {
  value: MessagesView;
  /** Okunmamış sohbet sayısı (Okunmamış sekmesinin rozeti). */
  unread: number;
  /** "Daha" üstündeki küçük nokta: yanıt bekleyen üye yazışması var. */
  moreAttention?: boolean;
  onSelect: (view: MessagesView) => void;
  onBack: () => void;
  onAdd: () => void;
  onMore: () => void;
  /** Arama gibi durumlarda çubuğu gizler. */
  hidden?: boolean;
}

const slotOf = (view: MessagesView): SlotKey => (view === "all" ? "all" : view === "unread" ? "unread" : view === "groups" ? "groups" : "more");

export const MessagesTabBar = memo(function MessagesTabBar({ value, unread, moreAttention, onSelect, onBack, onAdd, onMore, hidden = false }: MessagesTabBarProps) {
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const [keyboard, setKeyboard] = useState(false);
  const centers = useRef<Partial<Record<SlotKey, number>>>({});
  const pillX = useRef(new Animated.Value(0)).current;
  const placed = useRef(false);
  const [layoutTick, setLayoutTick] = useState(0);
  const enter = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  const active = slotOf(value);

  useEffect(() => {
    if (Platform.OS === "web") return undefined;
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", () => setKeyboard(true));
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  /* Giriş: çubuk aşağıdan yaylanarak yükselir. */
  useEffect(() => {
    if (reduce) {
      enter.setValue(1);
      return;
    }
    Animated.spring(enter, { toValue: 1, ...spring.slide }).start();
  }, [enter, reduce]);

  useEffect(() => {
    const cx = centers.current[active];
    if (cx == null) return;
    const target = cx - PILL_WIDTH / 2;
    if (!placed.current || reduce) {
      pillX.setValue(target);
      placed.current = true;
      return;
    }
    Animated.spring(pillX, { toValue: target, ...spring.slide }).start();
  }, [active, layoutTick, pillX, reduce]);

  if (keyboard || hidden) return null;

  const onCenter = (key: SlotKey) => (x: number) => {
    if (centers.current[key] !== x) {
      centers.current[key] = x;
      setLayoutTick((n) => n + 1);
    }
  };

  const moreOn = active === "more";
  const barStyle = { opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [48, 0] }) }] };

  return (
    <Animated.View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space.xs) }, barStyle]} accessibilityRole="tablist" accessibilityLabel="Mesajlar gezintisi">
      <Animated.View pointerEvents="none" style={[styles.pill, { transform: [{ translateX: pillX }] }]} />
      <View style={styles.row}>
        <View style={styles.backSlot}>
          <Touchable feedback="chip" haptic="light" onPress={onBack} accessibilityRole="button" accessibilityLabel="Geri: Mesajlar'dan çık" testID="messages-back" style={styles.back}>
            <Ionicons name="chevron-back" size={20} color={colors.brandAccent} />
            <Text style={styles.backText} numberOfLines={1} {...textScale.badge}>Geri</Text>
          </Touchable>
        </View>

        <TabButton label="Tümü" icon="chatbubbles-outline" iconOn="chatbubbles" selected={active === "all"} onPress={() => onSelect("all")} onCenter={onCenter("all")} />
        <TabButton label="Okunmamış" icon="mail-unread-outline" iconOn="mail-unread" selected={active === "unread"} badge={unread} onPress={() => onSelect("unread")} onCenter={onCenter("unread")} />

        <View style={styles.addSlot}>
          <Touchable feedback="fab" haptic="medium" onPress={onAdd} accessibilityRole="button" accessibilityLabel="Yeni sohbet" testID="messages-add" style={[styles.add, elevate(3), glowStyle(colors.glow, 2)]}>
            <LinearGradient colors={colors.gradientBrand} start={{ x: 1, y: 0.5 }} end={{ x: 0, y: 0.5 }} style={[StyleSheet.absoluteFill, styles.addFill]} />
            <Ionicons name="add" size={30} color={palette.textOnBrand} />
          </Touchable>
        </View>

        <TabButton label="Gruplar" icon="people-outline" iconOn="people" selected={active === "groups"} onPress={() => onSelect("groups")} onCenter={onCenter("groups")} />
        <TabButton
          label={moreOn ? MORE_SHORT[value] ?? "Daha" : "Daha"}
          icon="ellipsis-horizontal-circle-outline"
          iconOn={moreOn ? MORE_ICON[value] ?? "ellipsis-horizontal-circle" : "ellipsis-horizontal-circle"}
          selected={moreOn}
          dot={Boolean(moreAttention) && !moreOn}
          accessibilityLabel={moreOn ? `Daha: ${VIEW_TITLE[value]} seçili` : "Daha: sabitlenenler, arşiv, yıldızlı mesajlar ve ayarlar"}
          onPress={onMore}
          onCenter={onCenter("more")}
        />
      </View>
    </Animated.View>
  );
});

interface TabButtonProps {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconOn: keyof typeof Ionicons.glyphMap;
  selected: boolean;
  badge?: number;
  dot?: boolean;
  accessibilityLabel?: string;
  onPress: () => void;
  onCenter: (x: number) => void;
}

const TabButton = memo(function TabButton({ label, icon, iconOn, selected, badge = 0, dot, accessibilityLabel, onPress, onCenter }: TabButtonProps) {
  const reduce = useReduceMotion();
  const bounce = useRef(new Animated.Value(1)).current;
  const pop = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  const was = useRef(badge);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!selected || reduce) return;
    bounce.setValue(0.78);
    Animated.spring(bounce, { toValue: 1, ...spring.pop }).start();
  }, [selected, reduce, bounce]);

  /* Sayaç yayı: sayı artınca rozet küçülüp yaylanarak yerine oturur. */
  useEffect(() => {
    const prev = was.current;
    was.current = badge;
    if (reduce || badge <= prev) return;
    pop.setValue(0.45);
    Animated.spring(pop, { toValue: 1, ...spring.pop }).start();
  }, [badge, pop, reduce]);

  return (
    <Touchable
      feedback="none"
      haptic="selection"
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={accessibilityLabel ?? (badge ? `${label}, ${badge} okunmamış` : label)}
      style={styles.tab}
      onLayout={(event) => {
        const { x, width } = event.nativeEvent.layout;
        onCenter(Math.round(x + width / 2));
      }}
    >
      <Animated.View style={[styles.iconBox, { transform: [{ scale: bounce }] }]}>
        <Ionicons name={selected ? iconOn : icon} size={21} color={selected ? colors.brandAccent : colors.textTertiary} />
        {badge > 0 ? (
          <Animated.View style={[styles.badge, { transform: [{ scale: pop }] }]}>
            <Text style={styles.badgeText} {...textScale.badge}>{badge > 99 ? "99+" : badge}</Text>
          </Animated.View>
        ) : dot ? (
          <View style={styles.dot} />
        ) : null}
      </Animated.View>
      <Text style={[styles.label, { color: selected ? colors.brandAccent : colors.textTertiary }]} numberOfLines={1} {...textScale.badge}>{label}</Text>
    </Touchable>
  );
});

const styles = StyleSheet.create({
  bar: { backgroundColor: colors.surface1, borderTopWidth: hairline, borderTopColor: colors.border },
  row: { flexDirection: "row", alignItems: "center", height: BAR_HEIGHT },
  tab: { flex: 1, height: BAR_HEIGHT, alignItems: "center", justifyContent: "center", gap: space.xxs },
  iconBox: { width: PILL_WIDTH, height: PILL_HEIGHT, alignItems: "center", justifyContent: "center" },
  label: { ...type.micro, letterSpacing: 0 },
  pill: { position: "absolute", top: space.xs + space.xxs, left: 0, width: PILL_WIDTH, height: PILL_HEIGHT, borderRadius: radius.pill, backgroundColor: colors.brandDim },

  backSlot: { width: 76, paddingLeft: space.md, height: BAR_HEIGHT, alignItems: "flex-start", justifyContent: "center" },
  back: { height: 38, paddingLeft: space.xxs, paddingRight: space.s + space.xxs, borderRadius: radius.pill, flexDirection: "row", alignItems: "center", gap: 0, backgroundColor: colors.surface2, borderWidth: hairline, borderColor: colors.brandBorder },
  backText: { ...type.label, color: colors.brandAccent },

  addSlot: { width: ADD_SIZE + space.lg, height: BAR_HEIGHT, alignItems: "center", justifyContent: "center" },
  add: { width: ADD_SIZE, height: ADD_SIZE, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", marginTop: -space.xl },
  addFill: { borderRadius: radius.pill },

  badge: { position: "absolute", top: -3, right: 2, minWidth: 18, height: 18, paddingHorizontal: space.xs, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.surface1, alignItems: "center", justifyContent: "center", backgroundColor: wa.badge },
  badgeText: { ...type.nano, color: wa.onBadge },
  dot: { position: "absolute", top: 0, right: 14, width: 9, height: 9, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.surface1, backgroundColor: colors.warn },
});
