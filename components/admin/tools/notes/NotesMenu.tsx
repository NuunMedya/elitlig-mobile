/**
 * NOT DEFTERİ MENÜSÜ — alt çubuktaki "Menü" düğmesinin açtığı sayfa.
 *
 * Bütün akıllı listeler (web'deki sırayla) büyük, sayaçlı kartlar olarak; altında
 * hızlı işlemler: şablondan yeni not, yeni liste, yeni defter, görünüm ve
 * sıralama, dışa aktarma, sesli hızlı not (Siri) ve çöpü boşaltma.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { BottomSheet, IconTile, Touchable, type IconTileTone } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { SMART_LISTS, SORTS, type Sort, type SmartList } from "./noteUtils";

const APP = TOOL_APPS["not-defteri"];
type IconName = keyof typeof Ionicons.glyphMap;

const TONES: Record<SmartList, IconTileTone> = {
  all: "signature",
  pinned: "gold",
  recent: "cyan",
  tasks: "mint",
  shared: "violet",
  archived: "pink",
  trash: "red",
};

export type NoteLayout = "grid" | "list";

export function NotesMenu({
  visible,
  onClose,
  current,
  counts,
  layout,
  sort,
  notebookCount,
  onList,
  onBrowse,
  onLayout,
  onSort,
  onTemplates,
  onNewDrawing,
  onNewList,
  onNewNotebook,
  onExport,
  onVoice,
  onEmptyTrash,
}: {
  visible: boolean;
  onClose: () => void;
  current: SmartList | null;
  counts: Record<SmartList, number>;
  layout: NoteLayout;
  sort: Sort;
  notebookCount: number;
  onList: (key: SmartList) => void;
  onBrowse: () => void;
  onLayout: (layout: NoteLayout) => void;
  onSort: (sort: Sort) => void;
  onTemplates: () => void;
  /** Yoksa (sunucu çizimi tanımıyor) satır görünmez. */
  onNewDrawing?: () => void;
  onNewList: () => void;
  onNewNotebook: () => void;
  onExport: () => void;
  onVoice: () => void;
  onEmptyTrash: () => void;
}) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Not defteri menüsü" snap="full">
      <Text style={styles.overline} {...textScale.badge}>
        LİSTELER
      </Text>
      <View style={styles.grid}>
        {SMART_LISTS.map((list) => {
          const on = current === list.key;
          const count = counts[list.key] ?? 0;
          return (
            <Touchable
              key={list.key}
              feedback="card"
              haptic="light"
              onPress={() => onList(list.key)}
              style={[styles.card, on ? { borderColor: APP.accent, backgroundColor: APP.accentSoft } : null]}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${list.label}${count ? `, ${count}` : ""}. ${list.hint}`}
            >
              <View style={styles.cardTop}>
                <IconTile icon={list.icon} tone={TONES[list.key]} size={44} />
                {count ? (
                  <Text style={styles.count} {...textScale.badge}>
                    {count}
                  </Text>
                ) : null}
              </View>
              <Text style={styles.title} numberOfLines={2} {...textScale.dense}>
                {list.label}
              </Text>
              <Text style={styles.hint} numberOfLines={2} {...textScale.dense}>
                {list.hint}
              </Text>
            </Touchable>
          );
        })}
      </View>

      <Text style={styles.overline} {...textScale.badge}>
        YENİ
      </Text>
      <View style={styles.actions}>
        {onNewDrawing ? <Action icon="brush-outline" label="Yeni çizim notu" hint="Tablet kalemi ya da parmakla çiz; saha kâğıdında taktik göster" onPress={onNewDrawing} /> : null}
        <Action icon="color-palette-outline" label="Şablondan yeni not" hint="Toplantı, maç raporu, saha keşfi, günlük, fikir" onPress={onTemplates} />
        <Action icon="checkbox-outline" label="Yeni liste" hint="İşaretlenebilir maddeler" onPress={onNewList} />
        <Action icon="folder-open-outline" label="Yeni defter" hint="Notları konuya göre grupla (en çok 3 düzey)" onPress={onNewNotebook} />
        <Action icon="albums-outline" label="Defterler ve etiketler" hint={notebookCount ? `${notebookCount} defter` : "Defter aç, etiketlere göz at"} onPress={onBrowse} />
      </View>

      <Text style={styles.overline} {...textScale.badge}>
        GÖRÜNÜM
      </Text>
      <View style={styles.segmentRow}>
        <Seg label="Izgara" icon="grid-outline" on={layout === "grid"} onPress={() => onLayout("grid")} />
        <Seg label="Liste" icon="list-outline" on={layout === "list"} onPress={() => onLayout("list")} />
      </View>
      <View style={styles.segmentRow}>
        {SORTS.map((s) => (
          <Seg key={s.key} label={s.label} on={sort === s.key} onPress={() => onSort(s.key)} />
        ))}
      </View>

      <Text style={styles.overline} {...textScale.badge}>
        DİĞER
      </Text>
      <View style={styles.actions}>
        <Action icon="share-outline" label="Dışa aktar" hint="Görünen notları tek Markdown metni olarak paylaş" onPress={onExport} />
        <Action icon="mic-outline" label="Sesli hızlı not (Siri)" hint="“Hey Siri, maç talebi” kestirmesini kur" onPress={onVoice} />
        {counts.trash > 0 ? <Action icon="trash-bin-outline" label="Çöp kutusunu boşalt" hint={`${counts.trash} not kalıcı silinir`} onPress={onEmptyTrash} danger /> : null}
      </View>
    </BottomSheet>
  );
}

function Seg({ label, icon, on, onPress }: { label: string; icon?: IconName; on: boolean; onPress: () => void }) {
  return (
    <Touchable
      feedback="chip"
      haptic="selection"
      onPress={onPress}
      style={[styles.seg, on ? { backgroundColor: APP.accent, borderColor: APP.accent } : null]}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
    >
      {icon ? <Ionicons name={icon} size={16} color={on ? APP.onAccent : colors.textSecondary} /> : null}
      <Text style={[styles.segText, on ? { color: APP.onAccent } : null]} numberOfLines={1} {...textScale.dense}>
        {label}
      </Text>
    </Touchable>
  );
}

function Action({ icon, label, hint, onPress, danger }: { icon: IconName; label: string; hint: string; onPress: () => void; danger?: boolean }) {
  return (
    <Touchable feedback="row" haptic="light" onPress={onPress} style={styles.action} accessibilityRole="button" accessibilityLabel={`${label}. ${hint}`}>
      <View style={[styles.actionIcon, danger ? { backgroundColor: colors.dangerDim } : null]}>
        <Ionicons name={icon} size={20} color={danger ? colors.danger : APP.accent} />
      </View>
      <View style={styles.flex}>
        <Text style={[styles.actionTitle, danger ? { color: colors.danger } : null]} {...textScale.dense}>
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
  actions: { gap: space.sm },
  action: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  actionIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: APP.accentSoft },
  actionTitle: { ...type.h3, color: colors.textPrimary },
  segmentRow: { flexDirection: "row", gap: space.sm, marginBottom: space.sm },
  seg: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
    paddingHorizontal: space.sm,
    borderRadius: radius.pill,
    borderWidth: hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface1,
  },
  segText: { ...type.labelSm, color: colors.textPrimary },
});
