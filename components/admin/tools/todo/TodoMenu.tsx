/**
 * YAPILACAKLAR MENÜSÜ — alt çubuktaki "Menü" düğmesinin açtığı sayfa.
 *
 * Bütün akıllı listeler (Bugün, Bu hafta, Gecikmiş, Yaklaşan, Kendime, Tüm işler,
 * Bana atananlar, Atadıklarım, Maç görevleri, Görüşme takipleri, Ekip takibi,
 * Tamamlanan) büyük, sayaçlı kartlar olarak; altında etiketler ve hızlı işlemler
 * (görünüm, süzgeç, ekibe görev ata, maç görevlendir, tamamlananları arşivle).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { BottomSheet, Chip, ChipGroup, IconTile, Touchable, type IconTileTone } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { VIEWS, labelView } from "./boardUtils";

const APP = TOOL_APPS.gorevler;
type IconName = keyof typeof Ionicons.glyphMap;

const TONES: Record<string, IconTileTone> = {
  today: "gold",
  week: "cyan",
  late: "red",
  upcoming: "violet",
  all: "signature",
  self: "mint",
  assigned_to_me: "pink",
  assigned_by_me: "violet",
  system: "cyan",
  followups: "mint",
  team: "gold",
  done: "mint",
};

export interface MenuLabel {
  text: string;
  count: number;
}

export function TodoMenu({
  visible,
  onClose,
  current,
  counts,
  keys,
  labels,
  mode,
  boardAllowed,
  canAssign,
  canAssignCrew,
  hasDone,
  onList,
  onMode,
  onFilters,
  onAssign,
  onCrew,
  onArchiveDone,
}: {
  visible: boolean;
  onClose: () => void;
  current: string;
  counts: Record<string, number>;
  /** Görünecek akıllı listelerin anahtarları (yetkiye göre). */
  keys: string[];
  labels: MenuLabel[];
  mode: "list" | "board";
  boardAllowed: boolean;
  canAssign: boolean;
  canAssignCrew: boolean;
  hasDone: boolean;
  onList: (key: string) => void;
  onMode: (mode: "list" | "board") => void;
  onFilters: () => void;
  onAssign: () => void;
  onCrew: () => void;
  onArchiveDone: () => void;
}) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Yapılacaklar menüsü" snap="full">
      <Text style={styles.overline} {...textScale.badge}>
        LİSTELER
      </Text>
      <View style={styles.grid}>
        {keys.map((key) => {
          const view = VIEWS[key];
          const on = current === key;
          const count = counts[key] ?? 0;
          const alert = (key === "late" || key === "today") && (counts.overdue ?? 0) > 0 && key === "late";
          return (
            <Touchable
              key={key}
              feedback="card"
              haptic="light"
              onPress={() => onList(key)}
              style={[styles.card, on ? { borderColor: APP.accent, backgroundColor: APP.accentSoft } : null]}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${view.title}${count ? `, ${count}` : ""}. ${view.hint}`}
            >
              <View style={styles.cardTop}>
                <IconTile icon={view.icon} tone={TONES[key] ?? "violet"} size={44} />
                {count ? (
                  <Text style={[styles.count, alert ? { color: colors.danger } : null]} {...textScale.badge}>
                    {count}
                  </Text>
                ) : null}
              </View>
              <Text style={styles.title} numberOfLines={2} {...textScale.dense}>
                {view.title}
              </Text>
              <Text style={styles.hint} numberOfLines={2} {...textScale.dense}>
                {view.hint}
              </Text>
            </Touchable>
          );
        })}
      </View>

      {labels.length ? (
        <>
          <Text style={styles.overline} {...textScale.badge}>
            ETİKETLER
          </Text>
          <ChipGroup contentPadding={0}>
            {labels.map((label) => (
              <Chip
                key={label.text}
                label={label.count ? `${label.text} · ${label.count}` : label.text}
                icon="pricetag-outline"
                size="sm"
                selected={current === labelView(label.text)}
                onPress={() => onList(labelView(label.text))}
              />
            ))}
          </ChipGroup>
        </>
      ) : null}

      <Text style={styles.overline} {...textScale.badge}>
        HIZLI İŞLEMLER
      </Text>
      <View style={styles.actions}>
        {boardAllowed ? (
          <Action
            icon={mode === "board" ? "list-outline" : "albums-outline"}
            label={mode === "board" ? "Liste görünümü" : "Pano görünümü"}
            hint={mode === "board" ? "Gruplu liste" : "Yapılacak · Sürüyor · Tamamlandı sütunları"}
            onPress={() => onMode(mode === "board" ? "list" : "board")}
          />
        ) : null}
        <Action icon="options-outline" label="Süzgeç ve gruplama" hint="Kart türü, tarihe ya da duruma göre gruplama" onPress={onFilters} />
        {canAssign ? <Action icon="paper-plane-outline" label="Ekibe görev ata" hint="Bir ya da birden fazla kişiye aynı anda" onPress={onAssign} /> : null}
        {canAssignCrew ? <Action icon="mic-outline" label="Maç görevlendir" hint="Personel atama ekranı" onPress={onCrew} /> : null}
        {hasDone ? <Action icon="archive-outline" label="Tamamlananları arşivle" hint="Bitirdiğin kartlar listeden kalkar" onPress={onArchiveDone} /> : null}
      </View>
    </BottomSheet>
  );
}

function Action({ icon, label, hint, onPress }: { icon: IconName; label: string; hint: string; onPress: () => void }) {
  return (
    <Touchable feedback="row" haptic="light" onPress={onPress} style={styles.action} accessibilityRole="button" accessibilityLabel={`${label}. ${hint}`}>
      <View style={styles.actionIcon}>
        <Ionicons name={icon} size={20} color={APP.accent} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.actionTitle} {...textScale.dense}>
          {label}
        </Text>
        <Text style={styles.hint} numberOfLines={2} {...textScale.dense}>
          {hint}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
    </Touchable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  overline: { ...type.overline, color: colors.textTertiary, marginTop: space.lg, marginBottom: space.sm },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  card: { width: "48%", flexGrow: 1, minHeight: 132, gap: space.xs, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  cardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  count: { ...type.metricSm, color: colors.textPrimary },
  title: { ...type.h3, color: colors.textPrimary, marginTop: space.xs },
  hint: { ...type.caption, color: colors.textSecondary },
  actions: { gap: space.sm, paddingBottom: space.lg },
  action: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  actionIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: APP.accentSoft },
  actionTitle: { ...type.h3, color: colors.textPrimary },
});
