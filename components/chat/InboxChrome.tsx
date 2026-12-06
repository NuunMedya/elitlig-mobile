/**
 * SOHBET LİSTESİ BAŞLIĞI — büyük başlık + cam eylem düğmeleri + arama
 * (Gece teması · üçüncü tur).
 *
 *   · BAŞLIK: üstte küçük "ELİTLİG · SOHBET" satırı, altında büyük görünüm adı
 *     ("Mesajlar", "Okunmamış", "Gruplar"…). Sağda CAM eylem düğmeleri
 *     (yarı saydam daire + ışıklı kenar); ilki arama.
 *   · ARAMA — ICON EXPAND: arama bir cam daire olarak durur; dokununca
 *     yerinden sola doğru uzayıp başlık satırının tamamını kaplayan alana
 *     dönüşür (diğer düğmeler ve başlık söner, alanın solunda "geri" belirir).
 *     Kapatınca aynı yoldan daireye geri büzülür. "Hareketi azalt" açıkken anında.
 *
 * Süzgeçler ve "yeni sohbet" artık burada DEĞİL: Mesajlar'a özel alt çubukta
 * (`MessagesTabBar.tsx`). Dışa açılan adlar: `InboxHeader`, `GlassAction`.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Animated, StyleSheet, Text, TextInput, View, type LayoutChangeEvent } from "react-native";

import { Touchable } from "@/components/chat/kit";
import { Aurora, useReduceMotion } from "@/components/ui";
import { colors, wa } from "@/lib/chatPalette";
import { duration, easing, hairline, layout, radius, space, textScale, type } from "@/theme";

/* --------------------------------- başlık --------------------------------- */

export interface InboxHeaderAction {
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  accessibilityLabel: string;
  badge?: number | "dot";
}

export interface InboxHeaderProps {
  title: string;
  /** Yığın (stack) ekranında geri oku. */
  onBack?: () => void;
  actions: InboxHeaderAction[];
  /** Arama alanı gösterilsin mi (misafirde kapalı). */
  searchable?: boolean;
  searching: boolean;
  value: string;
  placeholder: string;
  /** Ekran okuyucu etiketi; verilmezse `placeholder` okunur. */
  searchLabel?: string;
  onChangeText: (value: string) => void;
  onOpenSearch: () => void;
  onCloseSearch: () => void;
}

const HEADER_HEIGHT = 64;
const ACTION = 40;
const ACTION_GAP = space.sm;

/** Cam eylem düğmesi (başlık ve sohbet başlığı aynı biçimi kullanır). */
export const GlassAction = memo(function GlassAction({ icon, onPress, accessibilityLabel, badge }: InboxHeaderAction) {
  return (
    <Touchable feedback="icon" haptic="light" onPress={onPress} hitSlop={2} accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={styles.action}>
      <Ionicons name={icon} size={20} color={colors.textPrimary} />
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

export const InboxHeader = memo(function InboxHeader({ title, onBack, actions, searchable = true, searching, value, placeholder, searchLabel, onChangeText, onOpenSearch, onCloseSearch }: InboxHeaderProps) {
  const reduceMotion = useReduceMotion();
  const input = useRef<TextInput>(null);
  const mode = useRef(new Animated.Value(searching ? 1 : 0)).current;
  const [rowWidth, setRowWidth] = useState(0);

  useEffect(() => {
    Animated.timing(mode, { toValue: searching ? 1 : 0, duration: reduceMotion ? duration.instant : duration.medium, easing: easing.emphasized, useNativeDriver: false }).start();
    if (!searching) input.current?.blur();
  }, [mode, reduceMotion, searching]);

  const openSearch = useCallback(() => {
    onOpenSearch();
    // Alan büyürken klavye açılsın: odak bir sonraki karede verilir.
    requestAnimationFrame(() => input.current?.focus());
  }, [onOpenSearch]);

  const onLayout = useCallback((event: LayoutChangeEvent) => setRowWidth(event.nativeEvent.layout.width), []);

  /* Arama dairesi eylemlerin en solundadır; sağ kenardan uzaklığı eylem sayısından gelir. */
  const restRight = layout.screenPadding + actions.length * (ACTION + ACTION_GAP);
  const fullWidth = Math.max(ACTION, rowWidth - layout.screenPadding * 2);
  const fieldStyle = {
    right: mode.interpolate({ inputRange: [0, 1], outputRange: [restRight, layout.screenPadding] }),
    width: mode.interpolate({ inputRange: [0, 1], outputRange: [ACTION, fullWidth] }),
  };
  const fade = { opacity: mode.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0, 0] }) };
  const titleShift = { transform: [{ translateX: mode.interpolate({ inputRange: [0, 1], outputRange: [0, -24] }) }] };
  const inner = { opacity: mode.interpolate({ inputRange: [0, 0.55, 1], outputRange: [0, 0, 1] }) };

  return (
    <View style={styles.header} onLayout={onLayout}>
      {/* Gece teması: başlığın arkasında kayan mor ışık. */}
      <Aurora fadeTo={wa.bg} style={styles.aurora} />
      <Animated.View style={[styles.titleRow, fade]} pointerEvents={searching ? "none" : "box-none"} accessibilityElementsHidden={searching} importantForAccessibility={searching ? "no-hide-descendants" : "auto"}>
        {onBack ? (
          <Touchable feedback="icon" haptic="light" onPress={onBack} hitSlop={6} accessibilityRole="button" accessibilityLabel="Geri" style={styles.back}>
            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
          </Touchable>
        ) : null}
        <Animated.View style={[styles.titleBlock, titleShift]}>
          <Text style={styles.kicker} numberOfLines={1} {...textScale.badge}>ELİTLİG · SOHBET</Text>
          <Text style={styles.title} numberOfLines={1} accessibilityRole="header" {...textScale.dense}>{title}</Text>
        </Animated.View>
        <View style={styles.actions}>
          {searchable ? <View style={styles.actionSlot} /> : null}
          {actions.map((action) => (
            <GlassAction key={action.icon} {...action} />
          ))}
        </View>
      </Animated.View>

      {searchable ? (
        <Animated.View style={[styles.field, searching ? styles.fieldOpen : null, fieldStyle]}>
          {searching ? (
            <Animated.View style={inner}>
              <Touchable feedback="icon" haptic="light" onPress={onCloseSearch} hitSlop={6} accessibilityRole="button" accessibilityLabel="Aramayı kapat" style={styles.fieldBack}>
                <Ionicons name="arrow-back" size={20} color={colors.textPrimary} />
              </Touchable>
            </Animated.View>
          ) : null}
          <Touchable
            feedback="icon"
            haptic="light"
            onPress={searching ? () => input.current?.focus() : openSearch}
            disabled={searching}
            accessibilityRole="button"
            accessibilityLabel={searchLabel ?? placeholder}
            style={styles.fieldIcon}
          >
            <Ionicons name="search" size={searching ? 17 : 20} color={searching ? colors.brandAccent : colors.textPrimary} />
          </Touchable>
          <Animated.View style={[styles.inputWrap, inner]} pointerEvents={searching ? "auto" : "none"}>
            <TextInput
              ref={input}
              value={value}
              onChangeText={onChangeText}
              onFocus={searching ? undefined : onOpenSearch}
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
                <Ionicons name="close" size={14} color={colors.textPrimary} />
              </Touchable>
            ) : null}
          </Animated.View>
        </Animated.View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  header: { height: HEADER_HEIGHT + space.sm, backgroundColor: colors.bg, justifyContent: "center" },
  aurora: { top: -70 },
  titleRow: { height: HEADER_HEIGHT, flexDirection: "row", alignItems: "center", paddingLeft: layout.screenPadding, paddingRight: layout.screenPadding },
  back: { width: 36, height: 44, marginLeft: -space.sm, alignItems: "center", justifyContent: "center" },
  titleBlock: { flex: 1, minWidth: 0 },
  kicker: { ...type.overline, color: colors.brandAccent },
  title: { ...type.largeTitle, color: wa.title },
  actions: { flexDirection: "row", alignItems: "center", gap: ACTION_GAP },
  actionSlot: { width: ACTION, height: ACTION },
  action: {
    width: ACTION,
    height: ACTION,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.glass,
    borderWidth: hairline,
    borderColor: colors.glassLine,
  },
  actionDot: { position: "absolute", top: 7, right: 7, width: 9, height: 9, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.bg, backgroundColor: colors.live },
  actionBadge: { position: "absolute", top: -4, right: -4, minWidth: 18, height: 18, paddingHorizontal: space.xs, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.bg, alignItems: "center", justifyContent: "center", backgroundColor: colors.live },
  actionBadgeText: { ...type.nano, color: colors.textOnStatus },

  /* Arama: kapalıyken eylem satırındaki ilk cam daire, açıkken tam genişlik alan. */
  field: {
    position: "absolute",
    top: (HEADER_HEIGHT - ACTION) / 2 + space.xs,
    height: ACTION,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: radius.pill,
    overflow: "hidden",
    backgroundColor: colors.glass,
    borderWidth: hairline,
    borderColor: colors.glassLine,
  },
  fieldOpen: { borderColor: colors.brandBorder, backgroundColor: wa.searchField },
  fieldBack: { width: 36, height: ACTION, alignItems: "center", justifyContent: "center" },
  fieldIcon: { width: ACTION - 2, height: ACTION, alignItems: "center", justifyContent: "center" },
  inputWrap: { flex: 1, flexDirection: "row", alignItems: "center", paddingRight: space.sm },
  input: { ...type.body, lineHeight: undefined, color: colors.textPrimary, flex: 1, paddingVertical: 0, ...({ outlineStyle: "none" } as object) },
  clear: { width: 22, height: 22, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface3 },
});
