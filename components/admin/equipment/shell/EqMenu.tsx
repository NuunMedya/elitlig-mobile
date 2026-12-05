/**
 * EKİPMAN MENÜSÜ ve HIZLI EKLE — alt çubuktaki "Menü" ve ortadaki (+) sayfaları.
 *
 * Menü: alt çubukta yer almayan bölümler (Bakım, Rezervasyon, Hareketler,
 * Kategori ve konum) sayaçlı büyük kartlar olarak; altında ikincil işlemler
 * (etiket / barkod gir, süzgeç, CSV, yeni kalem, önerilen kategoriler).
 * Hızlı ekle: kalem, zimmet, rezervasyon, bakım, arıza — yetkiye göre.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { BottomSheet, IconTile, Touchable, type IconTileTone } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

const APP = TOOL_APPS.ekipman;
type IconName = keyof typeof Ionicons.glyphMap;

export type MenuSection = "bakim" | "rezervasyon" | "gecmis" | "ayarlar";

export interface MenuAction {
  key: string;
  icon: IconName;
  label: string;
  hint: string;
  onPress: () => void;
  hidden?: boolean;
}

const CARDS: { key: MenuSection; title: string; hint: string; icon: IconName; iconOn: IconName; tone: IconTileTone }[] = [
  { key: "bakim", title: "Bakım", hint: "Takvim, açık arıza ve servis, bakım kayıtları", icon: "construct-outline", iconOn: "construct", tone: "gold" },
  { key: "rezervasyon", title: "Rezervasyon", hint: "Maç ve etkinlik için ayrılan kalemler", icon: "calendar-outline", iconOn: "calendar", tone: "cyan" },
  { key: "gecmis", title: "Hareketler", hint: "Kim, ne zaman, ne yaptı", icon: "time-outline", iconOn: "time", tone: "violet" },
  { key: "ayarlar", title: "Kategori ve konum", hint: "Ağaçlar, amortisman ömrü, bakım aralığı", icon: "git-network-outline", iconOn: "git-network", tone: "mint" },
];

export function EqMenu({
  visible,
  onClose,
  current,
  counts,
  alerts,
  manage,
  onSelect,
  actions,
}: {
  visible: boolean;
  onClose: () => void;
  current: string;
  counts: Partial<Record<MenuSection, number>>;
  alerts: Partial<Record<MenuSection, boolean>>;
  manage: boolean;
  onSelect: (key: MenuSection) => void;
  actions: MenuAction[];
}) {
  const shown = actions.filter((a) => !a.hidden);
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Ekipman menüsü" snap="full">
      <Text style={styles.overline} {...textScale.badge}>
        BÖLÜMLER
      </Text>
      <View style={styles.grid}>
        {CARDS.filter((c) => c.key !== "ayarlar" || manage).map((c) => {
          const on = current === c.key;
          const count = counts[c.key] ?? 0;
          return (
            <Touchable
              key={c.key}
              feedback="card"
              haptic="light"
              onPress={() => onSelect(c.key)}
              style={[styles.card, on ? { borderColor: APP.accent, backgroundColor: APP.accentSoft } : null]}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${c.title}${count ? `, ${count}` : ""}. ${c.hint}`}
            >
              <View style={styles.cardTop}>
                <IconTile icon={on ? c.iconOn : c.icon} tone={c.tone} size={44} />
                {count ? (
                  <Text style={[styles.count, alerts[c.key] ? { color: colors.danger } : null]} {...textScale.badge}>
                    {count}
                  </Text>
                ) : null}
              </View>
              <Text style={styles.title} numberOfLines={2} {...textScale.dense}>
                {c.title}
              </Text>
              <Text style={styles.hint} numberOfLines={2} {...textScale.dense}>
                {c.hint}
              </Text>
            </Touchable>
          );
        })}
      </View>
      <Text style={styles.overline} {...textScale.badge}>
        İŞLEMLER
      </Text>
      <View style={styles.actions}>
        {shown.map((a) => (
          <Touchable key={a.key} feedback="row" haptic="light" onPress={a.onPress} style={styles.action} accessibilityRole="button" accessibilityLabel={`${a.label}. ${a.hint}`}>
            <View style={styles.actionIcon}>
              <Ionicons name={a.icon} size={20} color={APP.accent} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.title} {...textScale.dense}>
                {a.label}
              </Text>
              <Text style={styles.hint} numberOfLines={2} {...textScale.dense}>
                {a.hint}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
          </Touchable>
        ))}
      </View>
    </BottomSheet>
  );
}

export interface QuickOption {
  key: string;
  icon: IconName;
  label: string;
  hint: string;
  tone: IconTileTone;
  onPress: () => void;
}

export function EqQuickAdd({ visible, onClose, options }: { visible: boolean; onClose: () => void; options: QuickOption[] }) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Ne yapmak istiyorsunuz?" snap="content">
      <View style={styles.grid}>
        {options.map((o) => (
          <Touchable key={o.key} feedback="card" haptic="light" onPress={o.onPress} style={styles.card} accessibilityRole="button" accessibilityLabel={`${o.label}. ${o.hint}`}>
            <IconTile icon={o.icon} tone={o.tone} size={44} />
            <Text style={styles.title} numberOfLines={1} {...textScale.dense}>
              {o.label}
            </Text>
            <Text style={styles.hint} numberOfLines={2} {...textScale.dense}>
              {o.hint}
            </Text>
          </Touchable>
        ))}
      </View>
      <View style={styles.pad} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  overline: { ...type.overline, color: colors.textTertiary, marginTop: space.lg, marginBottom: space.sm },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  card: { width: "48%", flexGrow: 1, minHeight: 124, gap: space.xs, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  cardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  count: { ...type.metricSm, color: colors.textPrimary },
  title: { ...type.h3, color: colors.textPrimary },
  hint: { ...type.bodySm, color: colors.textTertiary },
  actions: { gap: space.sm, paddingBottom: space.lg },
  action: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  actionIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: APP.accentSoft },
  pad: { height: space.lg },
});
