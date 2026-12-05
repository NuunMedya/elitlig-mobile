/**
 * DEFTERLER VE ETİKETLER — alt çubuktaki "Defterler" sekmesi (web'deki sol kenar çubuğu).
 *
 * Defter ağacı (en çok 3 düzey, simge ve renk, not sayısı, düzenleme), etiket
 * bulutu ve Arşiv / Çöp / Paylaşılan kısayolları. Bir deftere ya da etikete
 * dokunmak Notlar sekmesini o süzgeçle açar.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { Chip, ChipGroup, EmptyState, SectionHeader, Touchable, withAlpha } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import type { Notebook } from "@/lib/api/admin/tools";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import type { NotebookNode, SmartList } from "./noteUtils";

const APP = TOOL_APPS["not-defteri"];

export function NotesBrowse({
  tree,
  counts,
  tags,
  shortcuts,
  activeNotebook,
  activeTag,
  onOpenNotebook,
  onEditNotebook,
  onNewNotebook,
  onOpenTag,
  onList,
}: {
  tree: NotebookNode[];
  /** Deftere göre etkin not sayısı. */
  counts: Map<number, number>;
  tags: [string, number][];
  shortcuts: { key: SmartList; label: string; icon: keyof typeof Ionicons.glyphMap; count: number }[];
  activeNotebook: number | null;
  activeTag: string;
  onOpenNotebook: (id: number) => void;
  onEditNotebook: (nb: Notebook) => void;
  onNewNotebook: () => void;
  onOpenTag: (tag: string) => void;
  onList: (key: SmartList) => void;
}) {
  return (
    <View style={styles.stack}>
      <View style={styles.shortcuts}>
        {shortcuts.map((s) => (
          <Touchable
            key={s.key}
            feedback="card"
            haptic="light"
            onPress={() => onList(s.key)}
            style={styles.shortcut}
            accessibilityRole="button"
            accessibilityLabel={`${s.label}${s.count ? `, ${s.count}` : ""}`}
          >
            <Ionicons name={s.icon} size={20} color={APP.accent} />
            <Text style={styles.shortcutText} numberOfLines={1} {...textScale.dense}>
              {s.label}
            </Text>
            <Text style={styles.shortcutCount} {...textScale.badge}>
              {s.count}
            </Text>
          </Touchable>
        ))}
      </View>

      <View style={styles.section}>
        <SectionHeader title="Defterler" meta={tree.length ? `${tree.length}` : undefined} inset="flush" action={{ label: "Yeni defter", onPress: onNewNotebook }} />
        {tree.length ? (
          <View style={styles.rows}>
            {tree.map((nb) => {
              const on = activeNotebook === nb.id;
              return (
                <View key={nb.id} style={[styles.nbRow, { marginLeft: nb.depth * space.lg }, on ? { borderColor: APP.accent, backgroundColor: APP.accentSoft } : null]}>
                  <Touchable
                    feedback="row"
                    haptic="selection"
                    onPress={() => onOpenNotebook(nb.id)}
                    style={styles.nbMain}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${nb.name} defteri, ${counts.get(nb.id) ?? 0} not`}
                  >
                    <View style={[styles.nbIcon, nb.color ? { backgroundColor: withAlpha(nb.color, 0.45) } : null]}>
                      {nb.emoji ? <Text style={styles.nbEmoji}>{nb.emoji}</Text> : <Ionicons name={on ? "folder-open" : "folder"} size={18} color={APP.accent} />}
                    </View>
                    <Text style={styles.nbName} numberOfLines={1} {...textScale.dense}>
                      {nb.name}
                    </Text>
                    <Text style={styles.nbCount} {...textScale.badge}>
                      {counts.get(nb.id) ?? 0}
                    </Text>
                  </Touchable>
                  <Touchable feedback="icon" haptic="light" onPress={() => onEditNotebook(nb)} style={styles.nbEdit} accessibilityRole="button" accessibilityLabel={`${nb.name} defterini düzenle`}>
                    <Ionicons name="create-outline" size={20} color={colors.textSecondary} />
                  </Touchable>
                </View>
              );
            })}
          </View>
        ) : (
          <EmptyState
            variant="inline"
            compact
            icon="folder-open-outline"
            title="Henüz defter yok"
            body="Notları gruplamak için defter açın: Toplantılar, Sahalar, Lig 2026…"
            action={{ label: "Defter aç", onPress: onNewNotebook }}
          />
        )}
      </View>

      <View style={styles.section}>
        <SectionHeader title="Etiketler" meta={tags.length ? `${tags.length}` : undefined} inset="flush" />
        {tags.length ? (
          <ChipGroup contentPadding={0} scrollable={false}>
            {tags.slice(0, 60).map(([name, count]) => (
              <Chip key={name} label={`#${name}`} count={count} size="md" selected={activeTag === name} onPress={() => onOpenTag(name)} />
            ))}
          </ChipGroup>
        ) : (
          <EmptyState variant="inline" compact icon="pricetags-outline" title="Etiket yok" body="Nota #etiket ekleyin; burada konularına göre gruplanır." />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.lg },
  section: { gap: space.sm },
  rows: { gap: space.sm },
  shortcuts: { flexDirection: "row", gap: space.sm },
  shortcut: { flex: 1, minHeight: 72, alignItems: "center", justifyContent: "center", gap: space.xs, padding: space.sm, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  shortcutText: { ...type.labelSm, color: colors.textPrimary },
  shortcutCount: { ...type.numSmStrong, color: colors.textTertiary },
  nbRow: { flexDirection: "row", alignItems: "center", borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1, overflow: "hidden" },
  nbMain: { flex: 1, minHeight: 56, flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.md },
  nbIcon: { width: 36, height: 36, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: APP.accentSoft },
  nbEmoji: { ...type.h3 },
  nbName: { ...type.label, color: colors.textPrimary, flex: 1 },
  nbCount: { ...type.numSmStrong, color: colors.textTertiary },
  nbEdit: { width: 48, minHeight: 56, alignItems: "center", justifyContent: "center" },
});
