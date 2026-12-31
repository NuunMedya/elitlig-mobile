/** Çağrı masasının küçük ortak parçaları: sekme bağlamı, tuş ızgarası, altta sabit eylem alanı. */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useCallback } from "react";
import { Linking, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useToolBarInset } from "@/components/admin/tools/ToolBottomBar";
import { Touchable, toneColors, useRefresh, useToast } from "@/components/ui";
import type { GroupTone } from "@/lib/admin/callDesk";
import type { SalesCampaign, SalesMeta } from "@/lib/api/admin/sales";
import { colors, frame, hairline, layout, radius, space, textScale, type } from "@/theme";

export type IconName = keyof typeof Ionicons.glyphMap;

export interface DeskEnv {
  /** Sunucuda satış masası var mı; false = eski sunucu (arama sırası call-desk'ten). */
  sales: boolean;
  meta: SalesMeta | null;
  canManage: boolean;
  userId: number;
  agentName: string;
  /** İşlem yapılan il (takım seçici ve lig/sezon için). */
  cityName: string | null;
  cityId: number | null;
  /** İsteklere yazılan il; yalnız ülke geneli yetkilide dolu. */
  city: number | undefined;
  campaigns: SalesCampaign[];
}

/** Telefon / WhatsApp bağlantısı açar; açılamazsa söyler. */
export function useOpenUrl() {
  const toast = useToast();
  return useCallback((url: string, failure: string) => Linking.openURL(url).catch(() => toast.show({ message: failure, tone: "danger" })), [toast]);
}

/** Sekmenin kaydırılan gövdesi; altta sabit alan (`dock`) varsa ona yer bırakır. */
export function TabScroll({ children, onRefresh, dock }: { children: React.ReactNode; onRefresh: () => unknown; dock?: React.ReactNode }) {
  const refresh = useRefresh(onRefresh);
  return (
    <>
      <ScrollView style={p.fill} contentContainerStyle={[p.scroll, dock ? p.scrollDock : null]} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" refreshControl={refresh.control}>
        {children}
      </ScrollView>
      {dock ? <ActionDock>{dock}</ActionDock> : null}
    </>
  );
}

/** Büyük, ikonlu sonuç tuşu; başparmakla vurulacak boyda. */
export function BigKey({
  icon,
  label,
  tone = "neutral",
  selected,
  disabled,
  onPress,
  style,
}: {
  icon: IconName;
  label: string;
  tone?: GroupTone;
  selected?: boolean;
  disabled?: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const t = toneColors(tone);
  return (
    <Touchable
      feedback="card"
      haptic="medium"
      onPress={onPress}
      disabled={disabled}
      style={[p.key, { backgroundColor: t.dim, borderColor: selected ? t.fg : t.dim }, disabled ? p.off : null, style]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
    >
      <Ionicons name={icon} size={22} color={t.fg} />
      <Text style={[p.keyText, { color: t.fg }]} numberOfLines={2} {...textScale.badge}>
        {label}
      </Text>
    </Touchable>
  );
}

/** Ekranın altında, araç çubuğunun hemen üstünde sabit duran eylem alanı. */
function ActionDock({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  // Alt çubuk varsa güvenli alanı o taşır.
  const bar = useToolBarInset();
  return (
    <View style={[p.dock, bar ? null : { paddingBottom: insets.bottom }]}>
      <View style={p.dockInner}>{children}</View>
    </View>
  );
}

/** Tek satırlık bilgi/uyarı şeridi; isteğe bağlı eylemle. */
export function NoteStrip({ icon, tone = "neutral", text, action }: { icon: IconName; tone?: GroupTone; text: string; action?: { label: string; onPress: () => void } }) {
  const t = toneColors(tone);
  return (
    <View style={[p.strip, { backgroundColor: t.dim, borderColor: t.dim }]}>
      <Ionicons name={icon} size={18} color={t.fg} />
      <Text style={p.stripText} {...textScale.long}>
        {text}
      </Text>
      {action ? (
        <Touchable feedback="icon" onPress={action.onPress} style={p.stripAction} accessibilityRole="button" accessibilityLabel={action.label}>
          <Text style={[p.stripActionText, { color: t.fg }]} {...textScale.badge}>
            {action.label}
          </Text>
        </Touchable>
      ) : null}
    </View>
  );
}

const p = StyleSheet.create({
  fill: { flex: 1 },
  scroll: { ...frame.page, paddingHorizontal: layout.screenPadding, paddingTop: space.md, paddingBottom: space.giant, gap: space.md },
  scrollDock: { paddingBottom: space.xl },
  key: {
    minHeight: 66,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: space.xxs,
    paddingHorizontal: space.xs,
    paddingVertical: space.sm,
  },
  keyText: { ...type.label, textAlign: "center" },
  off: { opacity: 0.5 },
  dock: { backgroundColor: colors.bg, borderTopWidth: hairline, borderTopColor: colors.separator },
  dockInner: { ...frame.page, paddingHorizontal: layout.screenPadding, paddingTop: space.sm, paddingBottom: space.sm, gap: space.sm },
  strip: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    minHeight: 44,
    paddingLeft: space.md,
    paddingRight: space.xs,
    paddingVertical: space.xs,
    borderRadius: radius.lg,
    borderWidth: hairline,
  },
  stripText: { ...type.bodySm, color: colors.textPrimary, flex: 1, minWidth: 0 },
  stripAction: { minHeight: 44, minWidth: 44, justifyContent: "center", alignItems: "center", paddingHorizontal: space.sm },
  stripActionText: { ...type.label },
});
