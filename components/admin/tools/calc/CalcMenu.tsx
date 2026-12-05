/**
 * HESAP ARAÇLARI MENÜSÜ — alt çubuktaki "Menü" düğmesinin açtığı sayfa.
 *
 * Yedi hesaplayıcı büyük kartlar olarak (her birinde son kaydedilen sonuç),
 * altında ikincil işlemler: geçmiş, örnek değerlere dönüş, geçmişi temizleme.
 * Çubukta yer almayanlar da buradan tek dokunuşla açılır.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { BottomSheet, IconTile, Touchable, type IconTileTone } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import type { CalcKind, CalcLogEntry } from "./calcLog";
import { LogRow, useCopy } from "./calcKit";

const APP = TOOL_APPS["hesap-araclari"];
type IconName = keyof typeof Ionicons.glyphMap;

export interface CalcSection {
  key: CalcKind;
  label: string;
  short: string;
  hint: string;
  icon: IconName;
  iconOn: IconName;
  tone: IconTileTone;
}

export const CALC_SECTIONS: CalcSection[] = [
  { key: "calc", label: "Hesap makinesi", short: "Makine", hint: "Dört işlem, yüzde ve parantez", icon: "calculator-outline", iconOn: "calculator", tone: "signature" },
  { key: "vat", label: "KDV", short: "KDV", hint: "KDV'yi ekle ya da içinden ayır", icon: "receipt-outline", iconOn: "receipt", tone: "mint" },
  { key: "percent", label: "Yüzde", short: "Yüzde", hint: "Yüzdesi, kaçta kaçı, değişim", icon: "pie-chart-outline", iconOn: "pie-chart", tone: "cyan" },
  { key: "discount", label: "İskonto / zam", short: "İskonto", hint: "Art arda iki oran", icon: "pricetags-outline", iconOn: "pricetags", tone: "red" },
  { key: "split", label: "Bölüştürme", short: "Bölüştür", hint: "Saha, hakem, forma: kişi başı pay", icon: "people-outline", iconOn: "people", tone: "violet" },
  { key: "installment", label: "Taksit", short: "Taksit", hint: "Aylık taksit ve ödeme planı", icon: "card-outline", iconOn: "card", tone: "gold" },
  { key: "date", label: "Tarih", short: "Tarih", hint: "Gün farkı, iş günü, gün ekle", icon: "calendar-outline", iconOn: "calendar", tone: "pink" },
];

export function CalcMenu({
  visible,
  onClose,
  current,
  log,
  onPick,
  onHistory,
  onReset,
  onClear,
}: {
  visible: boolean;
  onClose: () => void;
  current: CalcKind;
  log: CalcLogEntry[];
  onPick: (key: CalcKind) => void;
  onHistory: () => void;
  onReset: () => void;
  onClear: () => void;
}) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Hesap araçları menüsü" snap="full">
      <Text style={styles.overline} {...textScale.badge}>
        HESAPLAYICILAR
      </Text>
      <View style={styles.grid}>
        {CALC_SECTIONS.map((section) => {
          const on = current === section.key;
          const last = log.find((e) => e.kind === section.key);
          return (
            <Touchable
              key={section.key}
              feedback="card"
              haptic="light"
              onPress={() => onPick(section.key)}
              style={[styles.card, on ? { borderColor: APP.accent, backgroundColor: APP.accentSoft } : null]}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${section.label}. ${section.hint}`}
            >
              <IconTile icon={section.icon} tone={section.tone} size={44} />
              <Text style={styles.title} numberOfLines={2} {...textScale.dense}>
                {section.label}
              </Text>
              <Text style={styles.hint} numberOfLines={2} {...textScale.dense}>
                {last ? `Son: ${last.result}` : section.hint}
              </Text>
            </Touchable>
          );
        })}
      </View>

      <Text style={styles.overline} {...textScale.badge}>
        HIZLI İŞLEMLER
      </Text>
      <View style={styles.actions}>
        <Action icon="time-outline" label="Geçmiş" hint={log.length ? `${log.length} kayıtlı sonuç` : "Kopyaladığın ve kaydettiğin sonuçlar"} onPress={onHistory} />
        <Action icon="refresh-outline" label="Örnek değerlere dön" hint="Tüm hesaplayıcıların girdilerini ilk hâline getirir" onPress={onReset} />
        {log.length ? <Action icon="trash-outline" label="Geçmişi temizle" hint="Kayıtlı sonuçları siler; geri alınabilir" onPress={onClear} danger /> : null}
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

/** Tüm kayıtlı sonuçlar; dokununca sonuç kopyalanır, çöp kutusu siler (çağıran geri alma sunar). */
export function CalcHistorySheet({
  visible,
  onClose,
  log,
  onRemove,
  onClear,
}: {
  visible: boolean;
  onClose: () => void;
  log: CalcLogEntry[];
  onRemove: (id: string) => void;
  onClear: () => void;
}) {
  const copy = useCopy();
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Geçmiş" snap="full">
      {log.length ? (
        <>
          <Text style={styles.hint} {...textScale.long}>
            Bir satıra dokununca sonucu panoya alır.
          </Text>
          <View style={styles.history}>
            {log.map((entry) => (
              <LogRow key={entry.id} entry={entry} showKind onCopy={() => void copy(entry.result)} onRemove={() => onRemove(entry.id)} />
            ))}
          </View>
          <Touchable feedback="row" onPress={onClear} style={styles.clearAll} accessibilityRole="button">
            <Ionicons name="trash-outline" size={18} color={colors.danger} />
            <Text style={[styles.actionTitle, { color: colors.danger }]} {...textScale.dense}>
              Tümünü temizle
            </Text>
          </Touchable>
        </>
      ) : (
        <View style={styles.empty}>
          <IconTile icon="time-outline" tone="violet" size={56} />
          <Text style={styles.title} {...textScale.dense}>
            Geçmiş boş
          </Text>
          <Text style={[styles.hint, styles.center]} {...textScale.long}>
            Sonucu kopyaladığında ya da Kaydet'e bastığında burada listelenir.
          </Text>
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: "center" },
  overline: { ...type.overline, color: colors.textTertiary, marginTop: space.lg, marginBottom: space.sm },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  card: { width: "48%", flexGrow: 1, minHeight: 132, gap: space.xs, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  title: { ...type.h3, color: colors.textPrimary, marginTop: space.xs },
  hint: { ...type.caption, color: colors.textSecondary },
  actions: { gap: space.sm, paddingBottom: space.lg },
  action: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  actionIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: APP.accentSoft },
  actionTitle: { ...type.h3, color: colors.textPrimary },
  history: { marginTop: space.sm },
  clearAll: { minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm, marginTop: space.md, marginBottom: space.lg },
  empty: { alignItems: "center", gap: space.sm, paddingVertical: space.xxl },
});
