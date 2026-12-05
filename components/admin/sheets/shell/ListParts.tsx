/**
 * TABLOLAR GİRİŞİ — koyu özet sahnesi, yatay şeritler (son açılanlar, şablonlar,
 * paylaşılanlar), dosya kartı / satırı ve toplu işlem çubuğu.
 *
 * Yapılacaklar / Projeler / Muhasebe ile aynı dil: sayılar sayarak gelir,
 * "hareketi azalt" açıksa doğrudan son hâl. Kartlar ve satırlar memo'ludur.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CountNumber } from "@/components/admin/tools/charts/CountText";
import { MiniTrend } from "@/components/admin/tools/charts/MiniTrend";
import { STAGE_TONE } from "@/components/admin/tools/ToolKit";
import { Aurora, Badge, Touchable } from "@/components/ui";
import { timeAgo } from "@/lib/admin/format";
import type { SheetTemplate } from "@/lib/admin/sheetEngine";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import type { SheetMeta } from "@/lib/api/admin/sheets";
import { colors, hairline, radius, space, textScale, type, upperTR } from "@/theme";

const APP = TOOL_APPS.tablolar;
type IconName = keyof typeof Ionicons.glyphMap;

export const isMine = (i: SheetMeta) => (i.access || "owner") === "owner";

/* --------------------------------- özet --------------------------------- */

export interface SheetStats {
  files: number;
  sheets: number;
  cells: number;
  shared: number;
  starred: number;
  /** Son 7 günde (eskiden yeniye) güncellenen dosya sayısı. */
  week: number[];
  weekTotal: number;
  lastTitle: string | null;
}

export function sheetStats(items: SheetMeta[]): SheetStats {
  const week = Array.from({ length: 7 }, () => 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let lastTitle: string | null = null;
  let lastAt = 0;
  for (const i of items) {
    const at = i.updatedAt ? new Date(i.updatedAt).getTime() : 0;
    if (at > lastAt) {
      lastAt = at;
      lastTitle = i.title;
    }
    if (!at) continue;
    const ago = Math.floor((today.getTime() - new Date(new Date(at).setHours(0, 0, 0, 0)).getTime()) / 86400000);
    if (ago >= 0 && ago < 7) week[6 - ago] += 1;
  }
  return {
    files: items.filter(isMine).length,
    sheets: items.filter(isMine).reduce((n, i) => n + (i.sheet_count || 0), 0),
    cells: items.filter(isMine).reduce((n, i) => n + (i.cell_count || 0), 0),
    shared: items.filter((i) => !isMine(i)).length,
    starred: items.filter((i) => i.starred).length,
    week,
    weekTotal: week.reduce((a, b) => a + b, 0),
    lastTitle,
  };
}

export function SheetsHero({ stats, onStat }: { stats: SheetStats; onStat: (key: "mine" | "shared" | "starred" | "templates") => void }) {
  const headline = stats.files ? `${stats.files} tablo` : stats.shared ? `${stats.shared} paylaşılan tablo` : "İlk tablonu aç";
  const caption = stats.weekTotal
    ? `Son 7 günde ${stats.weekTotal} tabloda değişiklik${stats.lastTitle ? ` · en son "${stats.lastTitle}"` : ""}`
    : stats.files
      ? "Son bir haftada değişiklik yok."
      : "(+) ile boş tabloyla ya da hazır formüllü şablonla başla.";
  return (
    <View style={styles.stage}>
      <LinearGradient colors={colors.gradientAdminStage} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <Aurora variant="stage" />
      <Text style={styles.overline} numberOfLines={1} {...textScale.badge}>
        {upperTR("Hesap tabloların")}
      </Text>
      <View style={styles.head}>
        <View style={styles.flex}>
          <Text style={styles.headline} numberOfLines={2} {...textScale.dense}>
            {headline}
          </Text>
          <Text style={styles.caption} numberOfLines={3} {...textScale.dense}>
            {caption}
          </Text>
        </View>
        <MiniTrend values={stats.week} color={STAGE_TONE.accent} width={104} height={56} replayKey="sheets-week" />
      </View>
      <View style={styles.stats}>
        <HeroStat label="Sayfa" value={stats.sheets} onPress={() => onStat("mine")} />
        <HeroStat label="Dolu hücre" value={stats.cells} onPress={() => onStat("mine")} divided />
        <HeroStat label="Yıldızlı" value={stats.starred} color={stats.starred ? STAGE_TONE.warn : undefined} onPress={() => onStat("starred")} divided />
        <HeroStat label="Paylaşılan" value={stats.shared} color={stats.shared ? STAGE_TONE.win : undefined} onPress={() => onStat("shared")} divided />
      </View>
    </View>
  );
}

function HeroStat({ label, value, color, onPress, divided }: { label: string; value: number; color?: string; onPress: () => void; divided?: boolean }) {
  return (
    <Touchable feedback="chip" haptic="selection" onPress={onPress} style={[styles.stat, divided ? styles.statDivided : null]} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`}>
      <CountNumber value={value} style={[styles.statValue, color ? { color } : null]} />
      <Text style={styles.statLabel} numberOfLines={1} {...textScale.badge}>
        {upperTR(label)}
      </Text>
    </Touchable>
  );
}

/* ------------------------------ yatay şeritler ------------------------------ */

export function Strip({ title, icon, action, onAction, children }: { title: string; icon: IconName; action?: string; onAction?: () => void; children: React.ReactNode }) {
  return (
    <View style={styles.strip}>
      <View style={styles.stripHead}>
        <Ionicons name={icon} size={16} color={APP.accent} />
        <Text style={styles.stripTitle} numberOfLines={1} {...textScale.dense}>
          {title}
        </Text>
        <View style={styles.flex} />
        {action && onAction ? (
          <Touchable onPress={onAction} feedback="chip" hitSlop={8} style={styles.stripAction} accessibilityLabel={`${title}: ${action}`}>
            <Text style={styles.stripActionText} {...textScale.dense}>
              {action}
            </Text>
            <Ionicons name="chevron-forward" size={14} color={APP.accent} />
          </Touchable>
        ) : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stripRow} decelerationRate="fast">
        {children}
      </ScrollView>
    </View>
  );
}

/** Mini ızgara önizlemesi: tablo kimliği (dolu hücre oranıyla koyulaşır). */
function Preview({ cells, size = "md" }: { cells: number; size?: "md" | "sm" }) {
  return (
    <View style={[styles.preview, size === "sm" ? styles.previewSm : null]}>
      {Array.from({ length: 12 }, (_, i) => (
        <View key={i} style={[styles.previewCell, size === "sm" ? styles.previewCellSm : null, i < 3 ? styles.previewHead : i % 3 === 2 && i / 3 < Math.min(4, 1 + cells / 40) ? styles.previewSum : null]} />
      ))}
    </View>
  );
}

export const RecentCard = React.memo(function RecentCard({ item, onPress, onMenu }: { item: SheetMeta; onPress: () => void; onMenu: () => void }) {
  const own = isMine(item);
  return (
    <Touchable feedback="card" haptic="light" onPress={onPress} onLongPress={onMenu} style={styles.recent} accessibilityRole="button" accessibilityLabel={`${item.title}, ${item.sheet_count} sayfa. Basılı tut: işlemler`}>
      <Preview cells={item.cell_count} />
      <Text style={styles.recentTitle} numberOfLines={2} {...textScale.dense}>
        {item.title}
      </Text>
      <View style={styles.metaRow}>
        {item.starred ? <Ionicons name="star" size={11} color={colors.star} /> : <Ionicons name="time-outline" size={11} color={colors.textTertiary} />}
        <Text style={styles.meta} numberOfLines={1} {...textScale.dense}>
          {!own && item.owner?.name ? item.owner.name : timeAgo(item.updatedAt)}
        </Text>
      </View>
    </Touchable>
  );
});

export const TemplateTile = React.memo(function TemplateTile({ tpl, disabled, fluid, onPress }: { tpl: SheetTemplate; disabled?: boolean; /** Izgarada genişliği doldurur (şeritte sabit genişlik). */ fluid?: boolean; onPress: () => void }) {
  return (
    <Touchable feedback="card" haptic="light" disabled={disabled} onPress={onPress} style={[styles.tpl, fluid ? styles.tplFluid : null]} accessibilityRole="button" accessibilityLabel={`${tpl.name} şablonundan yeni tablo. ${tpl.description}`}>
      <View style={styles.tplIcon}>
        <Ionicons name={tpl.icon} size={20} color={APP.accent} />
      </View>
      <Text style={styles.tplName} numberOfLines={2} {...textScale.dense}>
        {tpl.name}
      </Text>
      <Text style={styles.tplDesc} numberOfLines={2} {...textScale.dense}>
        {tpl.description}
      </Text>
    </Touchable>
  );
});

/* ------------------------------ dosya kart / satır ------------------------------ */

export function SelectMark({ on }: { on: boolean }) {
  return (
    <View style={[styles.mark, on ? { backgroundColor: APP.accent, borderColor: APP.accent } : null]} accessibilityElementsHidden importantForAccessibility="no">
      {on ? <Ionicons name="checkmark" size={16} color={APP.onAccent} /> : null}
    </View>
  );
}

function accessBadge(item: SheetMeta) {
  if (!isMine(item)) {
    const editor = item.access === "editor";
    return { label: editor ? "Düzenleyici" : "Görüntüleyici", tone: editor ? ("brand" as const) : ("neutral" as const), icon: editor ? ("create-outline" as const) : ("eye-outline" as const) };
  }
  if (item.share_count) return { label: `${item.share_count} kişiyle paylaşıldı`, tone: "info" as const, icon: "people-outline" as const };
  return null;
}

interface FileProps {
  item: SheetMeta;
  selecting: boolean;
  selected: boolean;
  onPress: (item: SheetMeta) => void;
  onLongPress: (item: SheetMeta) => void;
  onMenu: (item: SheetMeta) => void;
  onStar: (item: SheetMeta) => void;
}

export const FileCard = React.memo(function FileCard({ item, selecting, selected, onPress, onLongPress, onMenu, onStar }: FileProps) {
  const own = isMine(item);
  const badge = accessBadge(item);
  return (
    <Touchable
      feedback="card"
      onPress={() => onPress(item)}
      onLongPress={() => onLongPress(item)}
      style={[styles.card, selected ? styles.cardOn : null]}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${item.title}, ${item.sheet_count} sayfa, ${item.cell_count} dolu hücre`}
    >
      <Preview cells={item.cell_count} />
      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={2} {...textScale.dense}>
          {item.title}
        </Text>
        <View style={styles.figures}>
          <Text style={styles.figure} {...textScale.badge}>
            <Text style={styles.figureNum}>{item.sheet_count}</Text> sayfa
          </Text>
          <Text style={styles.figure} {...textScale.badge}>
            <Text style={styles.figureNum}>{item.cell_count}</Text> hücre
          </Text>
        </View>
        <View style={styles.metaRow}>
          <Ionicons name="time-outline" size={11} color={colors.textTertiary} />
          <Text style={styles.meta} numberOfLines={1} {...textScale.dense}>
            {timeAgo(item.updatedAt)}
            {!own && item.owner?.name ? ` · Sahibi ${item.owner.name}` : item.updated_by_name ? ` · ${item.updated_by_name}` : ""}
          </Text>
        </View>
        {badge ? <Badge label={badge.label} tone={badge.tone} icon={badge.icon} size="xs" /> : null}
      </View>
      <View style={styles.trailing}>
        {selecting ? (
          <SelectMark on={selected} />
        ) : (
          <>
            {own ? (
              <Touchable onPress={() => onStar(item)} feedback="icon" style={styles.iconBtn} accessibilityLabel={item.starred ? "Yıldızı kaldır" : "Yıldızla"}>
                <Ionicons name={item.starred ? "star" : "star-outline"} size={20} color={item.starred ? colors.star : colors.textTertiary} />
              </Touchable>
            ) : null}
            <Touchable onPress={() => onMenu(item)} feedback="icon" style={styles.iconBtn} accessibilityLabel={`${item.title} işlemleri`}>
              <Ionicons name="ellipsis-vertical" size={18} color={colors.textSecondary} />
            </Touchable>
          </>
        )}
      </View>
    </Touchable>
  );
});

export const FileRow = React.memo(function FileRow({ item, selecting, selected, onPress, onLongPress, onMenu, onStar }: FileProps) {
  const own = isMine(item);
  return (
    <Touchable
      feedback="row"
      onPress={() => onPress(item)}
      onLongPress={() => onLongPress(item)}
      style={[styles.row, selected ? styles.rowOn : null]}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${item.title}, ${item.sheet_count} sayfa`}
    >
      {selecting ? (
        <SelectMark on={selected} />
      ) : (
        <View style={styles.rowIcon}>
          <Ionicons name={isMine(item) ? "grid" : "people"} size={18} color={APP.accent} />
        </View>
      )}
      <View style={styles.flex}>
        <Text style={styles.rowTitle} numberOfLines={1} {...textScale.dense}>
          {item.title}
        </Text>
        <Text style={styles.meta} numberOfLines={1} {...textScale.dense}>
          {item.sheet_count} sayfa · {item.cell_count} hücre · {timeAgo(item.updatedAt)}
          {!own && item.owner?.name ? ` · ${item.owner.name}` : ""}
        </Text>
      </View>
      {!selecting ? (
        <>
          {own ? (
            <Touchable onPress={() => onStar(item)} feedback="icon" style={styles.iconBtn} accessibilityLabel={item.starred ? "Yıldızı kaldır" : "Yıldızla"}>
              <Ionicons name={item.starred ? "star" : "star-outline"} size={20} color={item.starred ? colors.star : colors.textTertiary} />
            </Touchable>
          ) : null}
          <Touchable onPress={() => onMenu(item)} feedback="icon" style={styles.iconBtn} accessibilityLabel={`${item.title} işlemleri`}>
            <Ionicons name="ellipsis-vertical" size={18} color={colors.textSecondary} />
          </Touchable>
        </>
      ) : null}
    </Touchable>
  );
});

/* ------------------------------ toplu işlem çubuğu ------------------------------ */

export interface BulkAction {
  key: string;
  icon: IconName;
  label: string;
  onPress: () => void;
  danger?: boolean;
  disabled?: boolean;
}

export function SelectionBar({ count, actions, onClose, onAll }: { count: number; actions: BulkAction[]; onClose: () => void; onAll: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space.sm) }]}>
      <View style={styles.barHead}>
        <Touchable feedback="icon" haptic="light" onPress={onClose} style={styles.barClose} accessibilityLabel="Seçimi bitir">
          <Ionicons name="close" size={20} color={colors.textPrimary} />
        </Touchable>
        <Text style={styles.barCount} {...textScale.dense}>
          {count} seçili
        </Text>
        <View style={styles.flex} />
        <Touchable feedback="chip" onPress={onAll} style={styles.barAll} accessibilityLabel="Tümünü seç">
          <Text style={styles.barLink} {...textScale.dense}>
            Tümünü seç
          </Text>
        </Touchable>
      </View>
      <View style={styles.barActions}>
        {actions.map((a) => (
          <Touchable
            key={a.key}
            feedback="button"
            haptic="medium"
            disabled={a.disabled}
            onPress={a.onPress}
            style={[styles.barBtn, a.danger ? styles.barBtnDanger : null, a.disabled ? styles.off : null]}
            accessibilityLabel={a.label}
          >
            <Ionicons name={a.icon} size={18} color={a.danger ? colors.danger : APP.accent} />
            <Text style={[styles.barBtnText, a.danger ? { color: colors.danger } : null]} numberOfLines={1} {...textScale.dense}>
              {a.label}
            </Text>
          </Touchable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  off: { opacity: 0.4 },
  stage: { borderRadius: radius.xxl, overflow: "hidden", backgroundColor: colors.adminBar, padding: space.lg, gap: space.md, borderWidth: hairline, borderColor: colors.inkTileBorder },
  overline: { ...type.overline, color: colors.onDarkMuted },
  head: { flexDirection: "row", alignItems: "center", gap: space.md },
  headline: { ...type.h1, color: colors.onDark },
  caption: { ...type.bodySm, color: colors.onDarkMuted, marginTop: space.xxs },
  stats: { flexDirection: "row", borderRadius: radius.lg, backgroundColor: colors.inkTile, borderWidth: hairline, borderColor: colors.inkTileBorder },
  stat: { flex: 1, alignItems: "center", gap: space.xxs, paddingVertical: space.md, paddingHorizontal: space.xs, minHeight: 64 },
  statDivided: { borderLeftWidth: hairline, borderLeftColor: colors.inkTileBorder },
  statValue: { ...type.metricSm, color: colors.onDark },
  statLabel: { ...type.micro, color: colors.onDarkMuted },

  strip: { gap: space.sm },
  stripHead: { flexDirection: "row", alignItems: "center", gap: space.xs },
  stripTitle: { ...type.h3, color: colors.textPrimary },
  stripAction: { flexDirection: "row", alignItems: "center", gap: 2, minHeight: 44, justifyContent: "center" },
  stripActionText: { ...type.label, color: APP.accent },
  stripRow: { gap: space.sm, paddingRight: space.lg },

  preview: { width: 58, height: 64, flexDirection: "row", flexWrap: "wrap", gap: 2, padding: 4, borderRadius: radius.md, backgroundColor: colors.winDim, borderWidth: hairline, borderColor: colors.border, alignContent: "flex-start" },
  previewSm: { width: 40, height: 44 },
  previewCell: { width: 14, height: 11, borderRadius: 2, backgroundColor: colors.surface3 },
  previewCellSm: { width: 9, height: 7 },
  previewHead: { backgroundColor: colors.win },
  previewSum: { backgroundColor: colors.tileTones.mint[0], opacity: 0.6 },
  recent: { width: 148, gap: space.sm, padding: space.md, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  recentTitle: { ...type.h4, color: colors.textPrimary, minHeight: 36 },
  tpl: { width: 156, minHeight: 132, gap: space.xs, padding: space.md, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  tplFluid: { width: "48%", flexGrow: 1 },
  tplIcon: { width: 40, height: 40, borderRadius: radius.sm, backgroundColor: APP.accentSoft, alignItems: "center", justifyContent: "center" },
  tplName: { ...type.h4, color: colors.textPrimary, marginTop: space.xxs },
  tplDesc: { ...type.caption, color: colors.textTertiary },

  card: { flexDirection: "row", gap: space.md, padding: space.md, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  cardOn: { borderColor: APP.accent, borderWidth: 2, backgroundColor: APP.accentSoft },
  body: { flex: 1, minWidth: 0, gap: 3 },
  title: { ...type.h4, color: colors.textPrimary },
  figures: { flexDirection: "row", gap: space.md },
  figure: { ...type.caption, color: colors.textTertiary },
  figureNum: { ...type.numSmStrong, color: colors.textPrimary },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 3 },
  meta: { ...type.caption, color: colors.textTertiary, flex: 1 },
  trailing: { alignItems: "center", alignSelf: "stretch", justifyContent: "space-between" },
  iconBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 60, paddingLeft: space.md, paddingRight: space.xs, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  rowOn: { borderColor: APP.accent, backgroundColor: APP.accentSoft },
  rowIcon: { width: 36, height: 36, borderRadius: radius.md, backgroundColor: APP.accentSoft, alignItems: "center", justifyContent: "center" },
  rowTitle: { ...type.h4, color: colors.textPrimary },
  mark: { width: 26, height: 26, borderRadius: radius.pill, borderWidth: 2, borderColor: colors.textTertiary, alignItems: "center", justifyContent: "center" },

  bar: { backgroundColor: colors.surface1, borderTopWidth: hairline, borderTopColor: colors.border, paddingHorizontal: space.md, paddingTop: space.sm, gap: space.sm },
  barHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
  barClose: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  barCount: { ...type.h3, color: colors.textPrimary },
  barAll: { minHeight: 44, justifyContent: "center", paddingHorizontal: space.sm },
  barLink: { ...type.label, color: APP.accent },
  barActions: { flexDirection: "row", gap: space.sm },
  barBtn: { flex: 1, minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.xs, borderRadius: radius.lg, backgroundColor: APP.accentSoft },
  barBtnDanger: { backgroundColor: colors.dangerDim },
  barBtnText: { ...type.label, color: colors.textPrimary },
});
