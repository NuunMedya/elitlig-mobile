/**
 * ÇOKLU SEÇİM ÇUBUĞU — envanterde karta basılı tutunca açılır ve alt çubuğun
 * yerini alır (Yapılacaklar / Projeler ile aynı dil). Solda seçim sayısı ve
 * seçilenlerin güncel değeri, sağda "Tümünü seç"; altında yatay kayan toplu
 * işlemler: zimmetle, rezerve et, konum / durum / kategori / kondisyon / etiket
 * değiştir, etiket listesi paylaş, sil. Yetkisi olmayan işlem çıkmaz.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useRef } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Touchable } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

const APP = TOOL_APPS.ekipman;
type IconName = keyof typeof Ionicons.glyphMap;

export interface EqBulkAction {
  key: string;
  icon: IconName;
  label: string;
  onPress: () => void;
  primary?: boolean;
  danger?: boolean;
}

export interface EqBulkSpec {
  count: number;
  summary?: string;
  busy?: boolean;
  onClose: () => void;
  onAll: () => void;
  actions: EqBulkAction[];
}

export function EqSelectionBar({ count, summary, busy, onClose, onAll, actions }: EqBulkSpec) {
  const insets = useSafeAreaInsets();
  const off = Boolean(busy) || count === 0;
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space.sm) }]} accessibilityRole="toolbar" accessibilityLabel="Toplu işlemler">
      <View style={styles.head}>
        <Touchable feedback="icon" haptic="light" onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Seçimi bitir">
          <Ionicons name="close" size={20} color={colors.textPrimary} />
        </Touchable>
        <View style={styles.flex}>
          <Text style={styles.count} numberOfLines={1} {...textScale.dense}>
            {count ? `${count} seçili` : "Kalem seçin"}
          </Text>
          {summary ? (
            <Text style={styles.summary} numberOfLines={1} {...textScale.dense}>
              {summary}
            </Text>
          ) : null}
        </View>
        <Touchable feedback="chip" haptic="selection" onPress={onAll} accessibilityRole="button" style={styles.allBtn}>
          <Text style={styles.link} {...textScale.dense}>
            Tümünü seç
          </Text>
        </Touchable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.actions}>
        {actions.map((a) => (
          <Touchable
            key={a.key}
            feedback="chip"
            haptic={a.primary ? "success" : a.danger ? "warning" : "selection"}
            onPress={a.onPress}
            disabled={off}
            style={[styles.act, a.primary ? { backgroundColor: APP.accent, borderColor: APP.accent } : null, off ? styles.off : null]}
            accessibilityRole="button"
            accessibilityLabel={a.label}
          >
            <Ionicons name={a.icon} size={18} color={a.primary ? APP.onAccent : a.danger ? colors.danger : APP.accent} />
            <Text style={[styles.actText, a.primary ? { color: APP.onAccent } : a.danger ? { color: colors.danger } : null]} {...textScale.badge}>
              {a.label}
            </Text>
          </Touchable>
        ))}
      </ScrollView>
    </View>
  );
}

/**
 * Envanter seçim durumunu ekranın alt çubuğuna taşır: eylem işlevleri en güncel
 * hâliyle çağrılır (ref); çubuk yalnız sayı / özet / eylem anahtarları değişince
 * yeniden kurulur.
 */
export function useEqBulk(spec: EqBulkSpec | null, publish: (spec: EqBulkSpec | null) => void) {
  const ref = useRef(spec);
  ref.current = spec;
  const sig = spec ? `${spec.count}|${spec.summary ?? ""}|${spec.busy ? 1 : 0}|${spec.actions.map((a) => a.key).join(",")}` : "";
  useEffect(() => {
    const cur = ref.current;
    if (!cur) {
      publish(null);
      return;
    }
    publish({
      count: cur.count,
      summary: cur.summary,
      busy: cur.busy,
      onClose: () => ref.current?.onClose(),
      onAll: () => ref.current?.onAll(),
      actions: cur.actions.map((a) => ({ ...a, onPress: () => ref.current?.actions.find((x) => x.key === a.key)?.onPress() })),
    });
  }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => publish(null), []); // eslint-disable-line react-hooks/exhaustive-deps
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  bar: { backgroundColor: colors.surface1, borderTopWidth: hairline, borderTopColor: colors.border, paddingTop: space.sm, gap: space.sm },
  head: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.md },
  close: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  count: { ...type.h3, color: colors.textPrimary },
  summary: { ...type.caption, color: colors.textSecondary },
  allBtn: { minHeight: 44, justifyContent: "center", paddingHorizontal: space.sm },
  link: { ...type.label, color: APP.accent },
  actions: { flexDirection: "row", gap: space.sm, paddingHorizontal: space.md },
  act: { flexDirection: "row", alignItems: "center", gap: space.xs, minHeight: 44, paddingHorizontal: space.md, borderRadius: radius.pill, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface2 },
  actText: { ...type.labelSm, color: colors.textPrimary },
  off: { opacity: 0.4 },
});
