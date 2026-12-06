/**
 * AJANDA MENÜSÜ — alt çubuktaki "Menü" düğmesinin açtığı sayfa.
 *
 * GÖRÜNÜMLER  Bugün, Hafta, Gün, Ay, Yaklaşanlar (60 gün) büyük kartlar.
 * GÖSTER      türler (Maç, Toplantı…), Yapılacaklar son tarihleri, proje
 *             tarihleri (tek tek projeler dahil) açılıp kapanır; cihazda hatırlanır.
 * HATIRLATMA  etkinlik hatırlatmaları bu telefona bildirim olarak.
 * HIZLI       bugüne git, yalnız maçlar, Yapılacaklar panosu, Projeler.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { ToggleField } from "@/components/admin";
import { BottomSheet, IconTile, Touchable, type IconTileTone } from "@/components/ui";
import { AGENDA_TODO_COLOR, EVENT_CATEGORY_COLORS } from "@/lib/admin/toolPalette";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { EVENT_CATEGORIES, EVENT_CATEGORY_LABELS, type EventCategory } from "@/lib/api/admin/tools";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

const APP = TOOL_APPS.ajanda;
type IconName = keyof typeof Ionicons.glyphMap;

export type AjandaView = "today" | "week" | "day" | "month" | "list" | "projects";

export const VIEW_CARDS: { key: AjandaView; title: string; hint: string; icon: IconName; tone: IconTileTone }[] = [
  { key: "today", title: "Bugün", hint: "Geri sayım, çizelge, yoğunluk", icon: "sunny-outline", tone: "gold" },
  { key: "week", title: "Hafta", hint: "Saat ızgarası, günler arası kaydır", icon: "calendar-number-outline", tone: "cyan" },
  { key: "day", title: "Gün", hint: "Tek gün, saat saat", icon: "today-outline", tone: "violet" },
  { key: "month", title: "Ay", hint: "Aylar arası kaydır, güne dokun", icon: "calendar-outline", tone: "signature" },
  { key: "projects", title: "Projeler", hint: "Tüm projelerin dönemleri tek takvimde", icon: "git-branch-outline", tone: "signature" },
  { key: "list", title: "Yaklaşanlar", hint: "Önümüzdeki 60 gün, gün gün", icon: "list-outline", tone: "mint" },
];

export interface MenuProject {
  id: number;
  name: string;
  color: string;
  count: number;
}

export function AjandaMenu({
  visible,
  onClose,
  view,
  hidden,
  showTodos,
  showProjects,
  hiddenProjects,
  projects,
  notify,
  onView,
  onToggleCategory,
  onToggleTodos,
  onToggleProjects,
  onToggleProject,
  onNotify,
  onToday,
  onOnlyMatches,
  onShowAll,
  onOpenTodos,
  onOpenProjects,
}: {
  visible: boolean;
  onClose: () => void;
  view: AjandaView;
  hidden: EventCategory[];
  showTodos: boolean;
  showProjects: boolean;
  hiddenProjects: number[];
  projects: MenuProject[];
  notify: boolean;
  onView: (view: AjandaView) => void;
  onToggleCategory: (key: EventCategory) => void;
  onToggleTodos: () => void;
  onToggleProjects: () => void;
  onToggleProject: (id: number) => void;
  onNotify: (value: boolean) => void;
  onToday: () => void;
  onOnlyMatches: () => void;
  onShowAll: () => void;
  onOpenTodos: () => void;
  onOpenProjects: () => void;
}) {
  const filtered = hidden.length > 0 || !showTodos || !showProjects || hiddenProjects.length > 0;
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Ajanda menüsü" snap="full">
      <Text style={styles.overline} {...textScale.badge}>
        GÖRÜNÜMLER
      </Text>
      <View style={styles.grid}>
        {VIEW_CARDS.map((card) => {
          const on = view === card.key;
          return (
            <Touchable
              key={card.key}
              feedback="card"
              haptic="light"
              onPress={() => onView(card.key)}
              style={[styles.card, on ? { borderColor: APP.accent, backgroundColor: APP.accentSoft } : null]}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${card.title}. ${card.hint}`}
            >
              <IconTile icon={card.icon} tone={card.tone} size={44} />
              <Text style={styles.title} numberOfLines={1} {...textScale.dense}>
                {card.title}
              </Text>
              <Text style={styles.hint} numberOfLines={2} {...textScale.dense}>
                {card.hint}
              </Text>
            </Touchable>
          );
        })}
      </View>

      <View style={styles.sectionHead}>
        <Text style={styles.overlineFlat} {...textScale.badge}>
          TAKVİMDE GÖSTER
        </Text>
        {filtered ? (
          <Touchable feedback="chip" onPress={onShowAll} hitSlop={12} accessibilityRole="button" accessibilityLabel="Hepsini göster">
            <Text style={[styles.link, { color: APP.accent }]} {...textScale.badge}>
              Hepsini göster
            </Text>
          </Touchable>
        ) : null}
      </View>
      <View style={styles.box}>
        {EVENT_CATEGORIES.map((key, index) => (
          <ShowRow key={key} divided={index > 0} on={!hidden.includes(key)} onPress={() => onToggleCategory(key)} label={EVENT_CATEGORY_LABELS[key]} swatch={<View style={[styles.swatch, { backgroundColor: EVENT_CATEGORY_COLORS[key] }]} />} />
        ))}
        <ShowRow divided on={showTodos} onPress={onToggleTodos} label="Yapılacaklar (son tarih)" swatch={<View style={[styles.swatch, styles.swatchTodo, { borderColor: AGENDA_TODO_COLOR }]} />} />
        <ShowRow divided on={showProjects} onPress={onToggleProjects} label="Proje tarihleri" swatch={<View style={[styles.swatch, styles.swatchProject]} />} />
        {showProjects
          ? projects.map((project) => (
              <ShowRow
                key={project.id}
                divided
                indent
                on={!hiddenProjects.includes(project.id)}
                onPress={() => onToggleProject(project.id)}
                label={project.name}
                meta={String(project.count)}
                swatch={<View style={[styles.swatch, { backgroundColor: project.color }]} />}
              />
            ))
          : null}
      </View>

      <Text style={styles.overline} {...textScale.badge}>
        HATIRLATMA
      </Text>
      <ToggleField label="Hatırlatma bildirimleri" hint="Hatırlatmalı etkinlikler bu telefona, uygulama kapalıyken de bildirim olarak gelir." value={notify} onChange={onNotify} />

      <Text style={styles.overline} {...textScale.badge}>
        HIZLI İŞLEMLER
      </Text>
      <View style={styles.actions}>
        <Action icon="locate-outline" label="Bugüne git" hint="Bugünü seçer ve görünümü ona getirir" onPress={onToday} />
        <Action icon="football-outline" label="Yalnız maçlar" hint="Diğer türleri gizler, maç programını gösterir" onPress={onOnlyMatches} />
        <Action icon="checkbox-outline" label="Yapılacaklar panosu" hint="Son tarihli işler Yapılacaklar'da açılır" onPress={onOpenTodos} />
        <Action icon="briefcase-outline" label="Projeler" hint="Proje adımları ve takipleri" onPress={onOpenProjects} />
      </View>
    </BottomSheet>
  );
}

function ShowRow({ on, onPress, label, swatch, divided, indent, meta }: { on: boolean; onPress: () => void; label: string; swatch: React.ReactNode; divided?: boolean; indent?: boolean; meta?: string }) {
  return (
    <Touchable
      feedback="row"
      haptic="selection"
      onPress={onPress}
      style={[styles.showRow, divided ? styles.showDivided : null, indent ? styles.showIndent : null]}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
    >
      {swatch}
      <Text style={[styles.showLabel, on ? null : styles.off]} numberOfLines={1} {...textScale.dense}>
        {label}
      </Text>
      {meta ? (
        <Text style={styles.meta} {...textScale.badge}>
          {meta}
        </Text>
      ) : null}
      <Ionicons name={on ? "checkbox" : "square-outline"} size={22} color={on ? APP.accent : colors.textTertiary} />
    </Touchable>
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
  overlineFlat: { ...type.overline, color: colors.textTertiary },
  sectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: space.lg, marginBottom: space.sm, minHeight: 24 },
  link: { ...type.labelXs },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  card: { width: "48%", flexGrow: 1, minHeight: 124, gap: space.xs, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  title: { ...type.h3, color: colors.textPrimary, marginTop: space.xs },
  hint: { ...type.caption, color: colors.textSecondary },
  box: { borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border, overflow: "hidden" },
  showRow: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 48, paddingHorizontal: space.md },
  showDivided: { borderTopWidth: hairline, borderTopColor: colors.separator },
  showIndent: { paddingLeft: space.xxl },
  showLabel: { flex: 1, ...type.body, color: colors.textPrimary },
  off: { color: colors.textTertiary },
  meta: { ...type.numSmStrong, color: colors.textTertiary },
  swatch: { width: 14, height: 14, borderRadius: radius.pill },
  swatchTodo: { backgroundColor: "transparent", borderWidth: 2, borderStyle: "dashed", borderRadius: 3 },
  swatchProject: { backgroundColor: colors.textTertiary, borderRadius: 3 },
  actions: { gap: space.sm, paddingBottom: space.lg },
  action: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  actionIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: APP.accentSoft },
  actionTitle: { ...type.h3, color: colors.textPrimary },
});
