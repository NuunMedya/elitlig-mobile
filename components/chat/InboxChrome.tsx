/**
 * SOHBET LİSTESİ ÇERÇEVESİ — sade gelen kutusu (Sade tur).
 *
 * Ekranda yalnız üç şey vardır: BAŞLIK, ARAMA ve LİSTE.
 *
 *   · BÜYÜK BAŞLIK (`InboxLargeTitle`): listenin ilk öğesidir, listeyle birlikte
 *     kayar. Ad, "N yeni" bilgisi ve arama alanı; açılışta sırayla belirir.
 *   · YAPIŞKAN ÇUBUK (`InboxHeader`): listenin üstünde durur. Eylemler (zil,
 *     menü) hep burada; büyük başlık kayıp gidince kompakt başlık yumuşakça
 *     belirir, zemin ve ince çizgi gelir. Arama açılınca çubuk arama alanına
 *     ve "Vazgeç" düğmesine dönüşür.
 *   · FAB (`InboxFab`): yeni sohbet; kaydırınca gizlenir.
 *
 * Süzgeç sırası, özet karoları ve renk lejantı yoktur. Arşiv / gruplar /
 * yanıt bekleyenler başlıktaki menüden açılır; açık bir görünüm başlığın
 * altında tek bir kapatılabilir etiketle belirtilir.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { memo, useCallback, useEffect, useRef } from "react";
import { Animated, StyleSheet, Text, TextInput, View } from "react-native";

import { Touchable } from "@/components/chat/kit";
import { useReduceMotion } from "@/components/ui";
import { colors, wa } from "@/lib/chatPalette";
import { duration, easing, glowStyle, hairline, layout, palette, radius, space, spring, textScale, type } from "@/theme";

/** Degrade yönü: sağdan sola (açık uç sağda). */
const G_START = { x: 1, y: 0.5 } as const;
const G_END = { x: 0, y: 0.5 } as const;

/** Yapışkan çubuğun yüksekliği (büyük başlık satırıyla aynı). */
export const BAR_HEIGHT = 56;
const SEARCH_HEIGHT = 44;
/** Büyük başlık bloğu: başlık satırı + arama alanı + alt boşluk. */
export const LARGE_TITLE_HEIGHT = BAR_HEIGHT + SEARCH_HEIGHT + space.md;
/** Açık görünüm etiketi satırı. */
export const VIEW_CHIP_HEIGHT = 44;
const ACTION = 40;
/** Büyük başlığın kaybolup çubuk başlığının belirdiği kaydırma aralığı. */
const COLLAPSE_FROM = 18;
const COLLAPSE_TO = 52;

/* --------------------------------- çubuk --------------------------------- */

export interface InboxHeaderAction {
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  accessibilityLabel: string;
  badge?: number | "dot";
}

const BarAction = memo(function BarAction({ icon, onPress, accessibilityLabel, badge }: InboxHeaderAction) {
  return (
    <Touchable feedback="icon" haptic="light" onPress={onPress} hitSlop={2} accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={styles.action}>
      <Ionicons name={icon} size={22} color={colors.textPrimary} />
      {badge === "dot" ? (
        <View style={styles.actionDot} />
      ) : badge ? (
        <View style={styles.actionBadge}>
          <Text style={styles.actionBadgeText} {...textScale.badge}>{badge > 99 ? "99+" : badge}</Text>
        </View>
      ) : null}
    </Touchable>
  );
});

export interface InboxHeaderProps {
  title: string;
  /** Yığın (stack) ekranında geri oku. */
  onBack?: () => void;
  actions: InboxHeaderAction[];
  /** Arama açılabilir mi (misafirde kapalı). */
  searchable?: boolean;
  searching: boolean;
  value: string;
  placeholder: string;
  /** Ekran okuyucu etiketi; verilmezse `placeholder` okunur. */
  searchLabel?: string;
  /** Liste kaydırması (büyük başlık → kompakt çubuk). Verilmezse çubuk başlığı hep görünür. */
  scrollY?: Animated.Value;
  onChangeText: (value: string) => void;
  onCloseSearch: () => void;
}

export const InboxHeader = memo(function InboxHeader({ title, onBack, actions, searchable = true, searching, value, placeholder, searchLabel, scrollY, onChangeText, onCloseSearch }: InboxHeaderProps) {
  const reduceMotion = useReduceMotion();
  const input = useRef<TextInput>(null);
  const mode = useRef(new Animated.Value(searching ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(mode, { toValue: searching ? 1 : 0, duration: reduceMotion ? duration.instant : duration.base, easing: easing.emphasized, useNativeDriver: true }).start();
    if (searching) {
      const id = setTimeout(() => input.current?.focus(), 60);
      return () => clearTimeout(id);
    }
    input.current?.blur();
    return undefined;
  }, [mode, reduceMotion, searching]);

  const still = useRef(new Animated.Value(1)).current;
  const shown = scrollY ?? still;
  const barFade = shown.interpolate({ inputRange: [COLLAPSE_FROM, COLLAPSE_TO], outputRange: scrollY ? [0, 1] : [1, 1], extrapolate: "clamp" });
  const titleFade = shown.interpolate({ inputRange: [COLLAPSE_FROM + 12, COLLAPSE_TO], outputRange: scrollY ? [0, 1] : [1, 1], extrapolate: "clamp" });
  const titleRise = shown.interpolate({ inputRange: [COLLAPSE_FROM, COLLAPSE_TO], outputRange: scrollY ? [8, 0] : [0, 0], extrapolate: "clamp" });
  const normalOpacity = mode.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0, 0] });
  const searchOpacity = mode.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0, 1] });

  return (
    <View style={styles.bar} pointerEvents="box-none">
      {/* Kayınca beliren zemin ve ince çizgi (arama açıkken tam görünür). */}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.barBg, { opacity: searching ? 1 : barFade }]} />

      <Animated.View style={[styles.barRow, { opacity: normalOpacity }]} pointerEvents={searching ? "none" : "box-none"} accessibilityElementsHidden={searching} importantForAccessibility={searching ? "no-hide-descendants" : "auto"}>
        {onBack ? (
          <Touchable feedback="icon" haptic="light" onPress={onBack} hitSlop={6} accessibilityRole="button" accessibilityLabel="Geri" style={styles.back}>
            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
          </Touchable>
        ) : null}
        <Animated.Text style={[styles.compactTitle, { opacity: titleFade, transform: [{ translateY: titleRise }] }]} numberOfLines={1} accessibilityRole="header" {...textScale.dense}>
          {title}
        </Animated.Text>
        <View style={styles.spacer} pointerEvents="none" />
        <View style={styles.actions}>
          {actions.map((action) => (
            <BarAction key={action.icon} {...action} />
          ))}
        </View>
      </Animated.View>

      {searchable ? (
        <Animated.View style={[styles.barRow, StyleSheet.absoluteFill, { opacity: searchOpacity }]} pointerEvents={searching ? "auto" : "none"}>
          <View style={styles.field}>
            <Ionicons name="search" size={17} color={colors.brandAccent} />
            <TextInput
              ref={input}
              value={value}
              onChangeText={onChangeText}
              placeholder={placeholder}
              placeholderTextColor={colors.textTertiary}
              selectionColor={colors.brand}
              cursorColor={colors.brand}
              returnKeyType="search"
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel={searchLabel ?? placeholder}
              style={styles.input}
              {...textScale.dense}
            />
            {value ? (
              <Touchable feedback="icon" haptic="light" onPress={() => onChangeText("")} hitSlop={10} accessibilityRole="button" accessibilityLabel="Aramayı temizle" style={styles.clear}>
                <Ionicons name="close" size={13} color={colors.textPrimary} />
              </Touchable>
            ) : null}
          </View>
          <Touchable feedback="icon" haptic="light" onPress={onCloseSearch} hitSlop={8} accessibilityRole="button" accessibilityLabel="Aramayı kapat" style={styles.cancel}>
            <Text style={styles.cancelText} {...textScale.dense}>Vazgeç</Text>
          </Touchable>
        </Animated.View>
      ) : null}
    </View>
  );
});

/* ------------------------------ büyük başlık ------------------------------ */

export interface InboxLargeTitleProps {
  title: string;
  /** Okunmamış sohbet sayısı: başlığın yanında "N yeni". */
  unread: number;
  placeholder: string;
  searchLabel: string;
  onOpenSearch: () => void;
  /** Açık görünüm (Arşiv, Gruplar…): tek, kapatılabilir etiket. */
  view?: { label: string; onClear: () => void } | null;
  /** Geri oku olan ekranda başlık sağa kayar. */
  inset?: boolean;
}

/** Sayı değişince yaylanan "N yeni" hapı. */
const NewPill = memo(function NewPill({ count }: { count: number }) {
  const reduceMotion = useReduceMotion();
  const pop = useRef(new Animated.Value(count > 0 ? 1 : 0)).current;
  const was = useRef(count);
  useEffect(() => {
    const prev = was.current;
    was.current = count;
    if (reduceMotion) {
      pop.setValue(count > 0 ? 1 : 0);
      return;
    }
    if (count > prev) pop.setValue(0.6);
    Animated.spring(pop, { toValue: count > 0 ? 1 : 0, ...spring.pop }).start();
  }, [count, pop, reduceMotion]);
  if (!count && was.current === 0) return null;
  return (
    <Animated.View style={[styles.newPill, { opacity: pop, transform: [{ scale: pop }] }]} accessibilityLabel={`${count} okunmamış sohbet`}>
      <View style={styles.newDot} />
      <Text style={styles.newText} {...textScale.badge}>{count > 99 ? "99+" : count} yeni</Text>
    </Animated.View>
  );
});

export const InboxLargeTitle = memo(function InboxLargeTitle({ title, unread, placeholder, searchLabel, onOpenSearch, view, inset }: InboxLargeTitleProps) {
  const reduceMotion = useReduceMotion();
  const intro = useRef([new Animated.Value(0), new Animated.Value(0)]).current;
  useEffect(() => {
    if (reduceMotion) {
      intro.forEach((value) => value.setValue(1));
      return;
    }
    Animated.stagger(
      70,
      intro.map((value) => Animated.timing(value, { toValue: 1, duration: duration.slow, easing: easing.emphasized, useNativeDriver: true })),
    ).start();
  }, [intro, reduceMotion]);
  const rise = (value: Animated.Value, distance: number) => ({ opacity: value, transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }] });

  return (
    <View>
      <Animated.View style={[styles.titleRow, inset ? styles.titleInset : null, rise(intro[0], 10)]} pointerEvents="none">
        <Text style={styles.title} numberOfLines={1} {...textScale.dense}>{title}</Text>
        <NewPill count={unread} />
      </Animated.View>
      <Animated.View style={[styles.searchWrap, rise(intro[1], 14)]}>
        <Touchable feedback="card" haptic="light" onPress={onOpenSearch} accessibilityRole="search" accessibilityLabel={searchLabel} style={styles.searchPill}>
          <Ionicons name="search" size={18} color={colors.textTertiary} />
          <Text style={styles.searchText} numberOfLines={1} {...textScale.dense}>{placeholder}</Text>
        </Touchable>
      </Animated.View>
      {view ? (
        <View style={styles.viewRow}>
          <Touchable feedback="chip" haptic="selection" onPress={view.onClear} accessibilityRole="button" accessibilityLabel={`${view.label} görünümünü kapat, tüm mesajlara dön`} style={styles.viewChip}>
            <Text style={styles.viewText} numberOfLines={1} {...textScale.badge}>{view.label}</Text>
            <Ionicons name="close" size={14} color={colors.brandAccent} />
          </Touchable>
        </View>
      ) : null}
    </View>
  );
});

/* ----------------------------------- FAB ----------------------------------- */

export const InboxFab = memo(function InboxFab({ visible, bottom, onPress }: { visible: boolean; bottom: number; onPress: () => void }) {
  const reduceMotion = useReduceMotion();
  // 0'dan başlar: düğme ilk çizimde de aynı hareketle belirir.
  const shown = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion) {
      shown.setValue(visible ? 1 : 0);
      return;
    }
    if (visible) Animated.spring(shown, { toValue: 1, ...spring.pop }).start();
    else Animated.timing(shown, { toValue: 0, duration: duration.fast, easing: easing.accelerate, useNativeDriver: true }).start();
  }, [reduceMotion, shown, visible]);

  const onPressStable = useCallback(() => onPress(), [onPress]);
  return (
    <Animated.View
      pointerEvents={visible ? "box-none" : "none"}
      style={[
        styles.fabWrap,
        { bottom, opacity: shown, transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }, { scale: shown.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] },
      ]}
    >
      <Touchable feedback="fab" haptic="medium" onPress={onPressStable} accessibilityRole="button" accessibilityLabel="Yeni sohbet" style={[styles.fab, glowStyle(colors.glow, 2)]}>
        <LinearGradient colors={colors.gradientBrand} start={G_START} end={G_END} style={[StyleSheet.absoluteFill, styles.fabFill]} />
        <Ionicons name="create" size={24} color={palette.textOnBrand} />
      </Touchable>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  bar: { position: "absolute", top: 0, left: 0, right: 0, height: BAR_HEIGHT, zIndex: 5 },
  barBg: { backgroundColor: colors.bg, borderBottomWidth: hairline, borderBottomColor: colors.border },
  barRow: { height: BAR_HEIGHT, flexDirection: "row", alignItems: "center", paddingHorizontal: layout.screenPadding },
  back: { width: 36, height: 44, marginLeft: -space.sm, alignItems: "center", justifyContent: "center" },
  compactTitle: { ...type.h2, color: wa.title },
  spacer: { flex: 1 },
  actions: { flexDirection: "row", alignItems: "center", gap: space.xs, marginRight: -space.sm },
  action: { width: ACTION, height: ACTION, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  actionDot: { position: "absolute", top: 8, right: 8, width: 9, height: 9, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.bg, backgroundColor: colors.live },
  actionBadge: { position: "absolute", top: 0, right: 0, minWidth: 18, height: 18, paddingHorizontal: space.xs, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.bg, alignItems: "center", justifyContent: "center", backgroundColor: colors.live },
  actionBadgeText: { ...type.nano, color: colors.textOnStatus },

  /* Arama modu */
  field: { flex: 1, height: SEARCH_HEIGHT - 4, flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.md, borderRadius: radius.pill, backgroundColor: wa.searchField, borderWidth: hairline, borderColor: colors.brandBorder },
  input: { ...type.body, lineHeight: undefined, color: colors.textPrimary, flex: 1, paddingVertical: 0, ...({ outlineStyle: "none" } as object) },
  clear: { width: 20, height: 20, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface3 },
  cancel: { height: 44, justifyContent: "center", paddingLeft: space.md },
  cancelText: { ...type.label, color: colors.brandAccent },

  /* Büyük başlık */
  titleRow: { height: BAR_HEIGHT, flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: layout.screenPadding, paddingRight: 120 },
  titleInset: { paddingLeft: layout.screenPadding + 28 },
  title: { ...type.largeTitle, color: wa.title },
  newPill: { flexDirection: "row", alignItems: "center", gap: space.xs, height: 22, paddingHorizontal: space.s + 1, borderRadius: radius.pill, backgroundColor: colors.brandDim, marginTop: space.xs },
  newDot: { width: 6, height: 6, borderRadius: radius.pill, backgroundColor: colors.brand },
  newText: { ...type.micro, color: colors.brandAccent, letterSpacing: 0 },
  searchWrap: { height: SEARCH_HEIGHT + space.md, paddingHorizontal: layout.screenPadding },
  searchPill: { height: SEARCH_HEIGHT, flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.md, borderRadius: radius.pill, backgroundColor: wa.searchField },
  searchText: { ...type.body, color: colors.textTertiary, flex: 1 },
  viewRow: { height: VIEW_CHIP_HEIGHT, flexDirection: "row", alignItems: "center", paddingHorizontal: layout.screenPadding },
  viewChip: { height: 30, flexDirection: "row", alignItems: "center", gap: space.xs, paddingLeft: space.md, paddingRight: space.sm, borderRadius: radius.pill, backgroundColor: colors.brandDim, borderWidth: hairline, borderColor: colors.brandBorder },
  viewText: { ...type.label, color: colors.brandAccent },

  fabWrap: { position: "absolute", right: layout.screenPadding },
  fab: { width: 56, height: 56, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  fabFill: { borderRadius: radius.pill },
});
