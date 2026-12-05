/**
 * MESAJLAR ÖZETİ VE RENK LEJANTI — liste başlığında.
 *
 *   · ÖZET: üç karo — Okunmamış · Yanıt bekleyen (yalnız üye mesajı yetkisinde) ·
 *     Bugün (bugün yazışılan sohbet sayısı). Sayılar değişince yuvarlanır ve
 *     karo hafifçe büyüyüp yerine oturur. Karolara dokunmak ilgili süzgeci açar.
 *   · LEJANT: sağdaki "i" düğmesi renk dilini açar / kapatır. Satır renkleri her
 *     yerde aynıdır:
 *         mor şerit + sayaç  → okunmamış
 *         turuncu şerit      → yanıt bekleyen üye mesajı
 *         soluk satır        → sessize alınmış
 *         tek tik / mavi çift tik → gönderildi / okundu
 *         yeşil, mavi, mor etiket → grup, takım, yönetim
 *
 * Yükseklikler sabittir (`SUMMARY_HEIGHT`, `LEGEND_HEIGHT`): liste
 * `getItemLayout` ile ölçmeden sanallaştırılır.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { memo, useEffect, useRef, useState } from "react";
import { Animated, ScrollView, StyleSheet, Text, View } from "react-native";

import { Touchable } from "@/components/chat/kit";
import { useReduceMotion } from "@/components/ui";
import { colors, wa } from "@/lib/chatPalette";
import { duration, easing, hairline, layout, radius, space, spring, textScale, type } from "@/theme";

export const SUMMARY_HEIGHT = 76;
export const LEGEND_HEIGHT = 48;

/** Sayı değişince yuvarlanan metin (hareket azaltmada anında). */
const CountText = memo(function CountText({ value, style }: { value: number; style: object }) {
  const reduceMotion = useReduceMotion();
  const [shown, setShown] = useState(value);
  const anim = useRef(new Animated.Value(value)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current || reduceMotion) {
      first.current = false;
      anim.setValue(value);
      setShown(value);
      return undefined;
    }
    const id = anim.addListener(({ value: v }) => setShown(Math.round(v)));
    Animated.timing(anim, { toValue: value, duration: duration.medium, easing: easing.decelerate, useNativeDriver: false }).start(() => setShown(value));
    return () => anim.removeListener(id);
  }, [anim, reduceMotion, value]);
  return <Text style={style} {...textScale.badge}>{shown > 99 ? "99+" : shown}</Text>;
});

interface TileProps {
  label: string;
  value: number;
  icon: keyof typeof Ionicons.glyphMap;
  fg: string;
  bg: string;
  active?: boolean;
  onPress?: () => void;
}

const Tile = memo(function Tile({ label, value, icon, fg, bg, active, onPress }: TileProps) {
  const reduceMotion = useReduceMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const previous = useRef(value);
  useEffect(() => {
    const was = previous.current;
    previous.current = value;
    if (reduceMotion || was === value) return;
    scale.setValue(value > was ? 1.08 : 0.94);
    Animated.spring(scale, { toValue: 1, ...spring.pop, useNativeDriver: true }).start();
  }, [reduceMotion, scale, value]);
  const dim = value === 0;
  return (
    <Animated.View style={[styles.tileWrap, { transform: [{ scale }] }]}>
      <Touchable
        feedback="card"
        haptic="selection"
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value}`}
        style={[styles.tile, { backgroundColor: dim ? colors.surface1 : bg }, active ? { borderColor: fg } : null]}
      >
        <View style={styles.tileTop}>
          <Ionicons name={icon} size={14} color={dim ? colors.textTertiary : fg} />
          <CountText value={value} style={[styles.tileValue, { color: dim ? colors.textTertiary : fg }]} />
        </View>
        <Text style={styles.tileLabel} numberOfLines={1} {...textScale.badge}>{label}</Text>
      </Touchable>
    </Animated.View>
  );
});

export interface InboxSummaryProps {
  unread: number;
  /** Yanıt bekleyen üye mesajı; null → karo gösterilmez. */
  awaiting: number | null;
  today: number;
  activeFilter?: "unread" | "awaiting" | null;
  onUnread?: () => void;
  onAwaiting?: () => void;
  legendOpen: boolean;
  onToggleLegend: () => void;
}

export const InboxSummary = memo(function InboxSummary({ unread, awaiting, today, activeFilter, onUnread, onAwaiting, legendOpen, onToggleLegend }: InboxSummaryProps) {
  return (
    <View style={styles.summary} accessibilityLabel={`Özet: ${unread} okunmamış${awaiting != null ? `, ${awaiting} yanıt bekleyen` : ""}, bugün ${today} sohbet`}>
      <Tile label="Okunmamış" value={unread} icon="mail-unread" fg={colors.brandAccent} bg={colors.brandDim} active={activeFilter === "unread"} onPress={onUnread} />
      {awaiting != null ? <Tile label="Bekleyen" value={awaiting} icon="time" fg={colors.warn} bg={colors.warnDim} active={activeFilter === "awaiting"} onPress={onAwaiting} /> : null}
      <Tile label="Bugün" value={today} icon="today" fg={colors.info} bg={colors.infoDim} />
      <Touchable
        feedback="icon"
        haptic="selection"
        onPress={onToggleLegend}
        accessibilityRole="button"
        accessibilityState={{ expanded: legendOpen }}
        accessibilityLabel={legendOpen ? "Renk açıklamasını gizle" : "Renklerin anlamını göster"}
        style={[styles.info, legendOpen ? styles.infoOn : null]}
      >
        <Ionicons name={legendOpen ? "close" : "information"} size={18} color={legendOpen ? colors.brandAccent : colors.textSecondary} />
      </Touchable>
    </View>
  );
});

const LEGEND: { key: string; label: string; swatch: "strip" | "warn" | "muted" | "sent" | "read" | "group" | "team" | "owner" }[] = [
  { key: "unread", label: "Okunmamış", swatch: "strip" },
  { key: "awaiting", label: "Yanıt bekliyor", swatch: "warn" },
  { key: "sent", label: "Gönderildi", swatch: "sent" },
  { key: "read", label: "Okundu", swatch: "read" },
  { key: "muted", label: "Sessiz", swatch: "muted" },
  { key: "group", label: "Grup", swatch: "group" },
  { key: "team", label: "Takım", swatch: "team" },
  { key: "owner", label: "Yönetim", swatch: "owner" },
];

function Swatch({ kind }: { kind: (typeof LEGEND)[number]["swatch"] }) {
  switch (kind) {
    case "strip":
      return <View style={[styles.sw, styles.swStrip]} />;
    case "warn":
      return <View style={[styles.sw, styles.swWarn]} />;
    case "muted":
      return <Ionicons name="notifications-off" size={14} color={colors.textTertiary} />;
    case "sent":
      return <Ionicons name="checkmark-done" size={16} color={wa.tickSent} />;
    case "read":
      return <Ionicons name="checkmark-done" size={16} color={wa.tickRead} />;
    case "group":
      return <View style={[styles.dotSw, { backgroundColor: colors.win }]} />;
    case "team":
      return <View style={[styles.dotSw, { backgroundColor: colors.info }]} />;
    default:
      return <View style={[styles.dotSw, { backgroundColor: colors.brandAccent }]} />;
  }
}

export const InboxLegend = memo(function InboxLegend() {
  const reduceMotion = useReduceMotion();
  const fade = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) return;
    Animated.timing(fade, { toValue: 1, duration: duration.base, easing: easing.decelerate, useNativeDriver: true }).start();
  }, [fade, reduceMotion]);
  return (
    <Animated.View style={[styles.legend, { opacity: fade }]} accessibilityLabel="Renk açıklaması">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.legendTrack}>
        {LEGEND.map((item) => (
          <View key={item.key} style={styles.legendItem}>
            <Swatch kind={item.swatch} />
            <Text style={styles.legendText} numberOfLines={1} {...textScale.dense}>{item.label}</Text>
          </View>
        ))}
      </ScrollView>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  summary: { height: SUMMARY_HEIGHT, flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: layout.screenPadding, paddingTop: space.xs },
  tileWrap: { flex: 1 },
  tile: { minHeight: 56, justifyContent: "center", gap: space.xxs, paddingHorizontal: space.md, borderRadius: radius.lg, borderWidth: hairline, borderColor: colors.glassLine },
  tileTop: { flexDirection: "row", alignItems: "center", gap: space.xs },
  tileValue: { ...type.h2 },
  tileLabel: { ...type.caption, color: colors.textSecondary },
  info: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface1 },
  infoOn: { backgroundColor: colors.brandDim },
  legend: { height: LEGEND_HEIGHT, justifyContent: "center" },
  legendTrack: { alignItems: "center", gap: space.sm, paddingHorizontal: layout.screenPadding },
  legendItem: { height: 32, flexDirection: "row", alignItems: "center", gap: space.xs, paddingHorizontal: space.md, borderRadius: radius.pill, backgroundColor: colors.surface1 },
  legendText: { ...type.caption, color: colors.textSecondary },
  sw: { width: 3, height: 14, borderRadius: radius.xs },
  swStrip: { backgroundColor: colors.brand },
  swWarn: { backgroundColor: colors.warn },
  dotSw: { width: 8, height: 8, borderRadius: radius.pill },
});
