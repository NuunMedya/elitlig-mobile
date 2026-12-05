/**
 * HESAP ARAÇLARI PARÇALARI — büyük giriş, sayarak gelen sonuç sahnesi,
 * dokununca kopyalanan sonuç satırları ve geçmiş.
 *
 *   ResultHero   koyu sahne: büyük sonuç (sayarak gelir) + Kopyala · Paylaş · Kaydet.
 *   BigField     büyük, net sayı girişi (etiket üstte, birim sağda, temizle düğmesi).
 *   ResultLine   ikincil sonuç satırı; dokununca değeri panoya alır.
 *   PresetRow    hazır değer çipleri (kişi sayısı, taksit, gün…).
 *   CalcCard     girişleri toplayan sade kart.
 *   CalcLogList  bu hesaplayıcının kaydedilmiş sonuçları (dokun: kopyala).
 *
 * HAREKET: sonuç `useCountDecimal` ile ~380 ms'de yeni değere akar; "hareketi
 * azalt" açıksa doğrudan yeni değer gösterilir.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import * as Clipboard from "expo-clipboard";
import { LinearGradient } from "expo-linear-gradient";
import React, { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Share, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from "react-native";

import { GrowBar } from "@/components/admin/tools/charts/MiniTrend";
import { STAGE_TONE } from "@/components/admin/tools/ToolKit";
import { Aurora, Chip, ChipGroup, Touchable, useReduceMotion, useToast } from "@/components/ui";
import { haptics } from "@/lib/haptics";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { colors, hairline, radius, space, textScale, type, upperTR } from "@/theme";

import { logTitle, type CalcLogEntry, type CalcKind } from "./calcLog";

const APP = TOOL_APPS["hesap-araclari"];

/* ═══════════════════════════ SAYAN DEĞER ═══════════════════════════ */

const easeOut = (x: number) => 1 - (1 - x) ** 3;

/** Hedefe ~380 ms'de akan sayı (ondalıklı); yazarken her değişiklikte son görünen değerden başlar. */
export function useCountDecimal(target: number, duration = 380): number {
  const reduce = useReduceMotion();
  const safe = Number.isFinite(target) ? target : 0;
  const [shown, setShown] = useState(safe);
  const last = useRef(safe);
  useEffect(() => {
    if (reduce || last.current === safe) {
      last.current = safe;
      setShown(safe);
      return undefined;
    }
    const from = last.current;
    const began = Date.now();
    let raf = 0;
    const step = () => {
      const x = Math.min(1, (Date.now() - began) / duration);
      const v = x < 1 ? from + (safe - from) * easeOut(x) : safe;
      last.current = v;
      setShown(v);
      if (x < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [safe, reduce, duration]);
  return shown;
}

/** Sayarak gelen değer; `format` ara kareleri de biçimler, ekran okuyucuya hedef yazılır. */
export function CountValue({ value, format, style }: { value: number; format: (v: number) => string; style?: StyleProp<import("react-native").TextStyle> }) {
  const shown = useCountDecimal(value);
  return (
    <Text style={style} numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={format(value)} accessibilityLiveRegion="polite" {...textScale.badge}>
      {format(shown)}
    </Text>
  );
}

/* ═══════════════════════════ EYLEMLER ═══════════════════════════ */

export interface CalcActions {
  /** Kayıtlı sonuçlar (en yeni başta). */
  log: CalcLogEntry[];
  save: (entry: Omit<CalcLogEntry, "id" | "at">) => void;
  clearLog: (kind?: CalcKind) => void;
  removeLog: (id: string) => void;
  /** Alt çubuktaki ortadaki düğmenin eylemi; açık hesaplayıcı kendini buraya yazar. */
  primary: React.MutableRefObject<(() => void) | null>;
}

export const CalcActionsContext = createContext<CalcActions | null>(null);
export const useCalcActions = () => {
  const ctx = useContext(CalcActionsContext);
  if (!ctx) throw new Error("CalcActionsContext yok");
  return ctx;
};

/** Metni panoya alır; sessiz hatada kullanıcıya bildirir. */
export function useCopy() {
  const toast = useToast();
  return async (text: string, message = "Panoya kopyalandı.") => {
    if (!text.trim() || text === "—") {
      toast.show({ message: "Kopyalanacak sonuç yok.", tone: "warn" });
      return;
    }
    try {
      await Clipboard.setStringAsync(text);
      haptics.success();
      toast.show({ message, tone: "success" });
    } catch {
      toast.show({ message: "Kopyalanamadı.", tone: "danger" });
    }
  };
}

/** Paylaşım sayfası; web gibi desteklemeyen yerde panoya kopyalar. */
export function useShare() {
  const copy = useCopy();
  return async (text: string) => {
    haptics.light();
    try {
      await Share.share({ message: text });
    } catch {
      await copy(text);
    }
  };
}

/* ═══════════════════════════ SAHNE ═══════════════════════════ */

export interface HeroEntry {
  kind: CalcKind;
  /** Kaydedilen satırın özeti ("1.000 ₺ + %20 KDV"). */
  summary: string;
  /** Kaydedilen/paylaşılan sonuç ("1.200 ₺"). */
  result: string;
}

export function ResultHero({
  icon,
  overline,
  label,
  value,
  format,
  caption,
  entry,
  copyText,
  shareText,
  tone = "accent",
  text,
  body,
  children,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  overline: string;
  label: string;
  value: number;
  format: (v: number) => string;
  caption?: string | null;
  entry: HeroEntry;
  /** Panoya düz sayı yazılır ("1200"); verilmezse biçimli sonuç. */
  copyText?: string;
  shareText: string;
  tone?: "accent" | "win" | "danger";
  /** Sayı yerine metin sonuç (tarih gibi); sayarak gelmez. */
  text?: string;
  /** Verilirse sonuç bloğunun yerine geçer (hesap makinesinin ifade alanı). */
  body?: ReactNode;
  children?: ReactNode;
}) {
  const actions = useCalcActions();
  const copy = useCopy();
  const share = useShare();
  const color = tone === "win" ? STAGE_TONE.win : tone === "danger" ? STAGE_TONE.danger : STAGE_TONE.accent;
  const save = () => actions.save({ kind: entry.kind, title: logTitle(entry.kind), summary: entry.summary, result: entry.result });
  // Alt çubuktaki ortadaki düğme: sonucu kopyala ve geçmişe yaz.
  useEffect(() => {
    actions.primary.current = () => {
      void copy(copyText ?? entry.result, `${label} panoya alındı.`);
      save();
    };
  });
  return (
    <View style={styles.stage}>
      <LinearGradient colors={colors.gradientAdminStage} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <Aurora variant="stage" />
      <View style={styles.stageHead}>
        <View style={styles.stageIcon}>
          <Ionicons name={icon} size={16} color={color} />
        </View>
        <Text style={styles.overline} numberOfLines={1} {...textScale.badge}>
          {upperTR(overline)}
        </Text>
      </View>
      {body ?? (
        <View style={styles.valueBlock}>
          <Text style={styles.valueLabel} numberOfLines={1} {...textScale.dense}>
            {label}
          </Text>
          {text != null ? (
            <Text style={[styles.value, styles.valueText, { color }]} numberOfLines={2} adjustsFontSizeToFit accessibilityLiveRegion="polite" {...textScale.badge}>
              {text}
            </Text>
          ) : (
            <CountValue value={value} format={format} style={[styles.value, { color }]} />
          )}
          {caption ? (
            <Text style={styles.caption} numberOfLines={2} {...textScale.dense}>
              {caption}
            </Text>
          ) : null}
        </View>
      )}
      {children}
      <View style={styles.actions}>
        <HeroButton
          icon="copy-outline"
          label="Kopyala"
          onPress={() => {
            void copy(copyText ?? entry.result, `${label} panoya alındı.`);
            save();
          }}
        />
        <HeroButton icon="share-outline" label="Paylaş" onPress={() => void share(shareText)} />
        <HeroButton
          icon="bookmark-outline"
          label="Kaydet"
          onPress={() => {
            haptics.light();
            save();
          }}
        />
      </View>
    </View>
  );
}

function HeroButton({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return (
    <Touchable feedback="chip" onPress={onPress} style={styles.heroBtn} accessibilityRole="button" accessibilityLabel={label}>
      <Ionicons name={icon} size={18} color={colors.onDark} />
      <Text style={styles.heroBtnText} {...textScale.badge}>
        {label}
      </Text>
    </Touchable>
  );
}

/* ═══════════════════════════ GİRİŞ ═══════════════════════════ */

export function CalcCard({ title, subtitle, children, style }: { title?: string; subtitle?: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.card, style]}>
      {title ? (
        <View style={styles.cardHead}>
          <Text style={styles.cardTitle} {...textScale.dense}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={styles.cardSub} {...textScale.dense}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** Büyük, net sayı girişi. Dokununca tüm içerik seçilir; sağda birim, doluyken temizle. */
export function BigField({
  label,
  value,
  onChangeText,
  suffix,
  placeholder = "0",
  integer,
  flex,
  allowNegative,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  suffix?: string;
  placeholder?: string;
  integer?: boolean;
  flex?: boolean;
  allowNegative?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const ref = useRef<TextInput>(null);
  return (
    <View style={flex ? styles.flex : null}>
      <Touchable
        feedback="none"
        onPress={() => ref.current?.focus()}
        style={[styles.field, focused ? { borderColor: APP.accent, backgroundColor: APP.accentSoft } : null]}
        accessibilityRole="none"
        accessible={false}
      >
        <Text style={[styles.fieldLabel, focused ? { color: APP.accent } : null]} numberOfLines={1} {...textScale.badge}>
          {upperTR(label)}
        </Text>
        <View style={styles.fieldRow}>
          <TextInput
            ref={ref}
            value={value}
            onChangeText={(t) => onChangeText(t.replace(allowNegative ? (integer ? /[^\d-]/g : /[^\d.,-]/g) : integer ? /[^\d]/g : /[^\d.,]/g, ""))}
            placeholder={placeholder}
            placeholderTextColor={colors.textTertiary}
            keyboardType={integer ? "number-pad" : "decimal-pad"}
            inputMode={integer ? "numeric" : "decimal"}
            selectTextOnFocus
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            style={styles.fieldInput}
            accessibilityLabel={label}
            maxLength={16}
          />
          {value && focused ? (
            <Touchable feedback="icon" onPress={() => onChangeText("")} style={styles.clear} accessibilityLabel={`${label} alanını temizle`} hitSlop={8}>
              <Ionicons name="close-circle" size={20} color={colors.textTertiary} />
            </Touchable>
          ) : null}
          {suffix ? (
            <Text style={styles.fieldSuffix} {...textScale.badge}>
              {suffix}
            </Text>
          ) : null}
        </View>
      </Touchable>
    </View>
  );
}

export function PresetRow({ items, value, onPick, label }: { items: { key: string; label: string }[]; value: string; onPick: (key: string) => void; label: string }) {
  return (
    <View accessibilityLabel={label}>
      <ChipGroup contentPadding={0}>
        {items.map((item) => (
          <Chip
            key={item.key}
            label={item.label}
            selected={String(value).trim() === item.key}
            onPress={() => {
              haptics.select();
              onPick(item.key);
            }}
          />
        ))}
      </ChipGroup>
    </View>
  );
}

/* ═══════════════════════════ SONUÇ SATIRLARI ═══════════════════════════ */

export function ResultLines({ children }: { children: ReactNode }) {
  return <View style={styles.lines}>{children}</View>;
}

/** İkincil sonuç; dokununca `copyText` (yoksa değer) panoya gider. */
export function ResultLine({ label, value, copyText, tone, first }: { label: string; value: string; copyText?: string; tone?: "win" | "danger"; first?: boolean }) {
  const copy = useCopy();
  const color = tone === "win" ? colors.win : tone === "danger" ? colors.danger : colors.textPrimary;
  return (
    <Touchable
      feedback="row"
      onPress={() => void copy(copyText ?? value, `${label} panoya alındı.`)}
      style={[styles.line, first ? null : styles.lineDivided]}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}. Kopyalamak için dokun`}
    >
      <Text style={styles.lineLabel} numberOfLines={2} {...textScale.dense}>
        {label}
      </Text>
      <Text style={[styles.lineValue, { color }]} numberOfLines={1} selectable {...textScale.badge}>
        {value}
      </Text>
      <Ionicons name="copy-outline" size={16} color={colors.textTertiary} />
    </Touchable>
  );
}

/** İki parçalı oran çubuğu (ör. matrah / KDV): iki GrowBar üst üste. */
export function SplitBar({ ratio, color, label }: { ratio: number; color: string; label: string }) {
  return (
    <View accessible accessibilityLabel={label} style={styles.splitBar}>
      <GrowBar ratio={ratio} color={color} height={10} track={colors.surface3} replayKey={Math.round(ratio * 100)} delay={0} />
    </View>
  );
}

/* ═══════════════════════════ KAYITLI SONUÇLAR ═══════════════════════════ */

export function CalcLogList({ kind, limit = 4, onMore }: { kind?: CalcKind; limit?: number; onMore?: () => void }) {
  const actions = useCalcActions();
  const copy = useCopy();
  const list = actions.log.filter((e) => !kind || e.kind === kind);
  if (!list.length) return null;
  return (
    <View style={styles.card}>
      <View style={styles.logHead}>
        <Text style={styles.cardTitle} {...textScale.dense}>
          {kind ? "Kaydedilenler" : "Geçmiş"}
        </Text>
        {onMore && list.length > limit ? (
          <Touchable feedback="none" onPress={onMore} accessibilityRole="button" accessibilityLabel="Tüm geçmişi aç" hitSlop={10}>
            <Text style={styles.link} {...textScale.dense}>
              Tümü ({list.length})
            </Text>
          </Touchable>
        ) : null}
      </View>
      {list.slice(0, limit).map((entry) => (
        <LogRow key={entry.id} entry={entry} onCopy={() => void copy(entry.result)} />
      ))}
    </View>
  );
}

export function LogRow({ entry, onCopy, onRemove, showKind }: { entry: CalcLogEntry; onCopy: () => void; onRemove?: () => void; showKind?: boolean }) {
  return (
    <View style={styles.logRow}>
      <Touchable feedback="row" onPress={onCopy} style={styles.logMain} accessibilityRole="button" accessibilityLabel={`${entry.summary}: ${entry.result}. Sonucu kopyala`}>
        <View style={styles.flex}>
          {showKind ? (
            <Text style={styles.logKind} numberOfLines={1} {...textScale.badge}>
              {upperTR(entry.title)}
            </Text>
          ) : null}
          <Text style={styles.logSummary} numberOfLines={2} {...textScale.dense}>
            {entry.summary}
          </Text>
        </View>
        <Text style={styles.logResult} numberOfLines={1} {...textScale.badge}>
          {entry.result}
        </Text>
      </Touchable>
      {onRemove ? (
        <Touchable feedback="icon" onPress={onRemove} style={styles.logRemove} accessibilityLabel="Kaydı sil" hitSlop={6}>
          <Ionicons name="trash-outline" size={18} color={colors.textTertiary} />
        </Touchable>
      ) : null}
    </View>
  );
}

/* ═══════════════════════════ STİL ═══════════════════════════ */

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  stage: { borderRadius: radius.xxl, overflow: "hidden", backgroundColor: colors.adminBar, padding: space.lg, gap: space.md, borderWidth: hairline, borderColor: colors.inkTileBorder },
  stageHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
  stageIcon: { width: 28, height: 28, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.inkTile },
  overline: { flex: 1, ...type.overline, color: colors.onDarkMuted },
  valueBlock: { gap: space.xxs },
  valueLabel: { ...type.label, color: colors.onDarkMuted },
  value: { ...type.scoreJumbo },
  valueText: { ...type.scoreLg },
  caption: { ...type.bodySm, color: colors.onDarkMuted },
  actions: { flexDirection: "row", gap: space.sm },
  heroBtn: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.inkTile,
    borderWidth: hairline,
    borderColor: colors.inkTileBorder,
  },
  heroBtnText: { ...type.labelSm, color: colors.onDark },

  card: { gap: space.md, padding: space.lg, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  cardHead: { gap: 2 },
  cardTitle: { ...type.h3, color: colors.textPrimary },
  cardSub: { ...type.caption, color: colors.textTertiary },

  field: { minHeight: 76, justifyContent: "center", gap: space.xxs, paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.lg, borderWidth: hairline, borderColor: colors.borderStrong, backgroundColor: colors.surface2 },
  fieldLabel: { ...type.micro, color: colors.textTertiary },
  fieldRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  fieldInput: { flex: 1, minWidth: 0, minHeight: 44, padding: 0, ...type.scoreLg, color: colors.textPrimary },
  fieldSuffix: { ...type.scoreSm, color: colors.textTertiary },
  clear: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },

  lines: { borderRadius: radius.lg, backgroundColor: colors.surface2, overflow: "hidden" },
  line: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.md, paddingVertical: space.sm },
  lineDivided: { borderTopWidth: hairline, borderTopColor: colors.separator },
  lineLabel: { flex: 1, ...type.bodySm, color: colors.textSecondary },
  lineValue: { ...type.scoreSm },
  splitBar: { paddingVertical: space.xs },

  logHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  link: { ...type.label, color: colors.brandAccent },
  logRow: { flexDirection: "row", alignItems: "center", borderTopWidth: hairline, borderTopColor: colors.separator },
  logMain: { flex: 1, minHeight: 52, flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.sm },
  logKind: { ...type.nano, color: colors.textTertiary },
  logSummary: { ...type.bodySm, color: colors.textSecondary },
  logResult: { ...type.scoreSm, color: colors.textPrimary },
  logRemove: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
