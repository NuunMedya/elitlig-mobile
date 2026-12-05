/**
 * ODAK SAYACI MENÜSÜ ve AYARLAR — alt çubuktaki "Menü" düğmesinin açtığı sayfa
 * (modlar, İstatistik, Ayarlar, hızlı işlemler) ve süre/titreşim/bildirim ayarları.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { ToggleField } from "@/components/admin";
import { BottomSheet, IconTile, Stepper, Touchable, type IconTileTone } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

const APP = TOOL_APPS["odak-sayaci"];
type IconName = keyof typeof Ionicons.glyphMap;

export type FocusMode = "pomodoro" | "countdown" | "stopwatch" | "match";

export interface FocusSettings {
  focus: number;
  short: number;
  long: number;
  every: number;
  countdown: number;
  /** Maç: bir devrenin süresi (dk). */
  half: number;
  /** Maç: devre arası (dk). */
  pause: number;
  haptic: boolean;
  notify: boolean;
}

export const MODE_CARDS: { key: FocusMode; label: string; short: string; hint: string; icon: IconName; iconOn: IconName; tone: IconTileTone }[] = [
  { key: "pomodoro", label: "Pomodoro", short: "Pomodoro", hint: "Odak ve mola turları", icon: "bulb-outline", iconOn: "bulb", tone: "violet" },
  { key: "countdown", label: "Geri sayım", short: "Sayım", hint: "Hazır ya da elle dakika", icon: "hourglass-outline", iconOn: "hourglass", tone: "gold" },
  { key: "stopwatch", label: "Kronometre", short: "Kronom.", hint: "Turlu ölçüm", icon: "stopwatch-outline", iconOn: "stopwatch", tone: "mint" },
  { key: "match", label: "Maç süresi", short: "Maç", hint: "1. devre, devre arası, 2. devre", icon: "football-outline", iconOn: "football", tone: "red" },
];

export function FocusMenu({
  visible,
  onClose,
  mode,
  view,
  running,
  sessionsToday,
  hasSessions,
  onMode,
  onStats,
  onSettings,
  onResetToday,
  onClearSessions,
}: {
  visible: boolean;
  onClose: () => void;
  mode: FocusMode;
  view: "timer" | "stats";
  running: boolean;
  sessionsToday: number;
  hasSessions: boolean;
  onMode: (mode: FocusMode) => void;
  onStats: () => void;
  onSettings: () => void;
  onResetToday: () => void;
  onClearSessions: () => void;
}) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Odak sayacı menüsü" snap="full">
      <Text style={styles.overline} {...textScale.badge}>
        SAYAÇLAR
      </Text>
      <View style={styles.grid}>
        {MODE_CARDS.map((card) => {
          const on = view === "timer" && mode === card.key;
          return (
            <Touchable
              key={card.key}
              feedback="card"
              haptic="light"
              onPress={() => onMode(card.key)}
              style={[styles.card, on ? { borderColor: APP.accent, backgroundColor: APP.accentSoft } : null]}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${card.label}. ${card.hint}${on && running ? ". Çalışıyor" : ""}`}
            >
              <View style={styles.cardTop}>
                <IconTile icon={card.icon} tone={card.tone} size={44} />
                {on && running ? <View style={styles.live} /> : null}
              </View>
              <Text style={styles.title} numberOfLines={2} {...textScale.dense}>
                {card.label}
              </Text>
              <Text style={styles.hint} numberOfLines={2} {...textScale.dense}>
                {card.hint}
              </Text>
            </Touchable>
          );
        })}
      </View>

      <Text style={styles.overline} {...textScale.badge}>
        DAHA FAZLASI
      </Text>
      <View style={styles.actions}>
        <Action icon="bar-chart-outline" label="İstatistik" hint={`Son 14 gün, seri ve oturum geçmişi${sessionsToday ? ` · bugün ${sessionsToday} tur` : ""}`} onPress={onStats} />
        <Action icon="options-outline" label="Ayarlar" hint="Süreler, titreşim ve bitiş bildirimi" onPress={onSettings} />
        <Action icon="refresh-outline" label="Bugünün sayacını sıfırla" hint="Günlük tur ve dakika sıfırlanır; geri alınabilir" onPress={onResetToday} />
        {hasSessions ? <Action icon="trash-outline" label="Oturum geçmişini temizle" hint="Listedeki oturumlar silinir; geri alınabilir" onPress={onClearSessions} danger /> : null}
      </View>
    </BottomSheet>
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

const STEPS: { key: "focus" | "short" | "long" | "every" | "half" | "pause"; label: string; max: number }[] = [
  { key: "focus", label: "Odak (dk)", max: 180 },
  { key: "short", label: "Kısa mola (dk)", max: 180 },
  { key: "long", label: "Uzun mola (dk)", max: 180 },
  { key: "every", label: "Uzun mola her … turda", max: 12 },
  { key: "half", label: "Maç: devre süresi (dk)", max: 90 },
  { key: "pause", label: "Maç: devre arası (dk)", max: 45 },
];

export function FocusSettingsSheet({
  visible,
  onClose,
  settings,
  onStep,
  onToggle,
}: {
  visible: boolean;
  onClose: () => void;
  settings: FocusSettings;
  onStep: (key: "focus" | "short" | "long" | "every" | "half" | "pause", value: number) => void;
  onToggle: (key: "haptic" | "notify", value: boolean) => void;
}) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Ayarlar" snap="full">
      <View style={styles.settings}>
        {STEPS.map((step) => (
          <View key={step.key} style={styles.settingRow}>
            <Text style={[styles.settingLabel, styles.flex]} {...textScale.dense}>
              {step.label}
            </Text>
            <Stepper value={settings[step.key]} onChange={(v) => onStep(step.key, v)} min={1} max={step.max} size="md" repeatOnHold accessibilityLabel={step.label} />
          </View>
        ))}
        <ToggleField label="Bitişte titreşim" value={settings.haptic} onChange={(v) => onToggle("haptic", v)} />
        <ToggleField
          label="Bitişte bildirim"
          hint="Telefon kilitliyken ya da uygulama arka plandayken süre dolunca haber verir."
          value={settings.notify}
          onChange={(v) => onToggle("notify", v)}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  overline: { ...type.overline, color: colors.textTertiary, marginTop: space.lg, marginBottom: space.sm },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  card: { width: "48%", flexGrow: 1, minHeight: 132, gap: space.xs, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  cardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  live: { width: 10, height: 10, borderRadius: radius.pill, backgroundColor: colors.win },
  title: { ...type.h3, color: colors.textPrimary, marginTop: space.xs },
  hint: { ...type.caption, color: colors.textSecondary },
  actions: { gap: space.sm, paddingBottom: space.lg },
  action: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  actionIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: APP.accentSoft },
  actionTitle: { ...type.h3, color: colors.textPrimary },
  settings: { gap: space.md, paddingBottom: space.lg },
  settingRow: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: space.md },
  settingLabel: { ...type.body, color: colors.textPrimary },
});
