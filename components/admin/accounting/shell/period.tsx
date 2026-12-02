/**
 * DÖNEM SEÇİMİ — Hareketler ve Raporlar'ın ortak ay gezgini.
 *
 * `useLedgerPeriod`: dönem türü + tarih aralığı; ‹ › tam ayı ay ay kaydırır,
 * başlığa dokununca dönem sayfası (Bu ay, Geçen ay, Bu çeyrek… + özel aralık)
 * açılır. Tür cihazda hatırlanır. `PeriodBar` tek satırlık (48 px) gezgindir.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { DateField } from "@/components/admin";
import { BottomSheet, Touchable } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import {
  LEDGER_PERIODS,
  isFullMonth,
  ledgerPeriodRange,
  rangeLabel,
  shiftMonthRange,
  type DayRange,
  type LedgerPeriod,
} from "@/lib/api/admin/accounting";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

const APP = TOOL_APPS.muhasebe;

export function useLedgerPeriod(storageKey: string, initial?: LedgerPeriod) {
  const [kind, setKind] = useState<LedgerPeriod>(initial || "this_month");
  const [range, setRange] = useState<DayRange>(() => ledgerPeriodRange(initial || "this_month", new Date()));
  const [sheet, setSheet] = useState(false);
  // Açık bir aralık (rapordan inilen from/to) ya da kullanıcı seçimi uygulandıysa
  // eşzamansız tercih okuması onu EZMEZ.
  const touched = useRef(false);

  useEffect(() => {
    if (initial) return;
    AsyncStorage.getItem(storageKey)
      .then((v) => {
        if (touched.current) return;
        if (v && LEDGER_PERIODS.some((p) => p.key === v) && v !== "custom") {
          setKind(v as LedgerPeriod);
          setRange(ledgerPeriodRange(v as LedgerPeriod, new Date()));
        }
      })
      .catch(() => undefined);
  }, [storageKey, initial]);

  const choose = useCallback(
    (next: LedgerPeriod) => {
      touched.current = true;
      setKind(next);
      if (next !== "custom") setRange(ledgerPeriodRange(next, new Date()));
      AsyncStorage.setItem(storageKey, next).catch(() => undefined);
    },
    [storageKey]
  );
  const setCustom = useCallback((r: DayRange) => {
    touched.current = true;
    setKind("custom");
    setRange(r);
  }, []);
  const canStep = isFullMonth(range);
  const step = useCallback(
    (delta: number) => {
      if (isFullMonth(range)) setRange(shiftMonthRange(range, delta));
    },
    [range]
  );
  const label = useMemo(() => (isFullMonth(range) || kind === "custom" ? rangeLabel(range) : LEDGER_PERIODS.find((p) => p.key === kind)?.label || rangeLabel(range)), [range, kind]);
  return { kind, range, label, canStep, step, choose, setCustom, sheet, openSheet: () => setSheet(true), closeSheet: () => setSheet(false) };
}
export type LedgerPeriodState = ReturnType<typeof useLedgerPeriod>;

export function PeriodBar({ period }: { period: LedgerPeriodState }) {
  return (
    <>
      <View style={styles.bar}>
        <Touchable feedback="icon" haptic="selection" onPress={() => period.step(-1)} disabled={!period.canStep} style={[styles.arrow, !period.canStep ? styles.off : null]} accessibilityRole="button" accessibilityLabel="Önceki ay">
          <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
        </Touchable>
        <Touchable feedback="row" onPress={period.openSheet} style={styles.label} accessibilityRole="button" accessibilityLabel={`Dönem: ${period.label}. Değiştir`}>
          <Ionicons name="calendar-outline" size={16} color={APP.accent} />
          <Text style={styles.text} numberOfLines={1} {...textScale.dense}>
            {period.label}
          </Text>
          <Ionicons name="chevron-down" size={14} color={colors.textTertiary} />
        </Touchable>
        <Touchable feedback="icon" haptic="selection" onPress={() => period.step(1)} disabled={!period.canStep} style={[styles.arrow, !period.canStep ? styles.off : null]} accessibilityRole="button" accessibilityLabel="Sonraki ay">
          <Ionicons name="chevron-forward" size={20} color={colors.textPrimary} />
        </Touchable>
      </View>
      <PeriodSheet period={period} />
    </>
  );
}

/** Etiketli ‹ › gezgini (dönem sayfası olmadan): Düzenli ödemelerin ay gezgini gibi. */
export function MonthBar({ label, onPrev, onNext }: { label: string; onPrev: () => void; onNext: () => void }) {
  return (
    <View style={styles.bar}>
      <Touchable feedback="icon" haptic="selection" onPress={onPrev} style={styles.arrow} accessibilityRole="button" accessibilityLabel="Önceki ay">
        <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
      </Touchable>
      <View style={styles.label} accessible accessibilityRole="header">
        <Ionicons name="calendar-outline" size={16} color={APP.accent} />
        <Text style={styles.text} numberOfLines={1} {...textScale.dense}>
          {label}
        </Text>
      </View>
      <Touchable feedback="icon" haptic="selection" onPress={onNext} style={styles.arrow} accessibilityRole="button" accessibilityLabel="Sonraki ay">
        <Ionicons name="chevron-forward" size={20} color={colors.textPrimary} />
      </Touchable>
    </View>
  );
}

function PeriodSheet({ period }: { period: LedgerPeriodState }) {
  return (
    <BottomSheet visible={period.sheet} onClose={period.closeSheet} title="Dönem" snap="content">
      <View style={styles.sheet}>
        {LEDGER_PERIODS.map((p) => {
          const on = period.kind === p.key;
          return (
            <Touchable
              key={p.key}
              feedback="row"
              haptic="selection"
              onPress={() => {
                period.choose(p.key);
                if (p.key !== "custom") period.closeSheet();
              }}
              style={[styles.option, on ? { backgroundColor: APP.accentSoft } : null]}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
            >
              <Text style={[styles.optionText, on ? { color: APP.accent } : null]} {...textScale.dense}>
                {p.label}
              </Text>
              {on ? <Ionicons name="checkmark" size={18} color={APP.accent} /> : null}
            </Touchable>
          );
        })}
        {period.kind === "custom" ? (
          <View style={styles.custom}>
            <View style={styles.flex}>
              <DateField label="Başlangıç" value={period.range.from || null} clearable onChange={(v) => period.setCustom({ from: v || "", to: period.range.to })} />
            </View>
            <View style={styles.flex}>
              <DateField label="Bitiş" value={period.range.to || null} clearable onChange={(v) => period.setCustom({ from: period.range.from, to: v || "" })} />
            </View>
          </View>
        ) : null}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: space.xs },
  arrow: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  off: { opacity: 0.35 },
  label: { flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm, borderRadius: radius.pill, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  text: { ...type.h3, color: colors.textPrimary },
  sheet: { gap: space.xs, paddingBottom: space.lg },
  option: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space.md, borderRadius: radius.md },
  optionText: { ...type.h3, color: colors.textPrimary },
  custom: { flexDirection: "row", gap: space.sm, paddingTop: space.sm },
  flex: { flex: 1 },
});
