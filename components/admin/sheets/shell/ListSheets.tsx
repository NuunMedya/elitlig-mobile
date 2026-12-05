/**
 * TABLOLAR GİRİŞİ — alttan açılan sayfalar: "Yeni tablo" (+) ve "Menü".
 *
 *   NewSheetSheet  boş tablo, panodan içe aktarma ve hazır şablonlar.
 *   SheetsMenu     bütün bölümler büyük sayaçlı kartlar; altında görünüm
 *                  (kart / liste), sıralama ve hızlı işlemler.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { BottomSheet, Chip, IconTile, Touchable, type IconTileTone } from "@/components/ui";
import { TEMPLATES, type SheetTemplate } from "@/lib/admin/sheetEngine";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { colors, hairline, radius, space, textScale, type, upperTR } from "@/theme";

const APP = TOOL_APPS.tablolar;
type IconName = keyof typeof Ionicons.glyphMap;

export type SheetSection = "mine" | "recent" | "starred" | "shared" | "templates";
export type SheetSort = "recent" | "name" | "size";
export type SheetLayout = "card" | "list";

export const SORT_LABELS: Record<SheetSort, string> = { recent: "Son değişen", name: "Ada göre", size: "Büyüklüğe göre" };

function Big({ icon, title, hint, onPress, disabled, primary }: { icon: IconName; title: string; hint: string; onPress: () => void; disabled?: boolean; primary?: boolean }) {
  return (
    <Touchable feedback="card" haptic="light" disabled={disabled} onPress={onPress} style={[styles.big, primary ? styles.bigPrimary : null, disabled ? styles.off : null]} accessibilityRole="button" accessibilityLabel={`${title}. ${hint}`}>
      <View style={[styles.bigIcon, primary ? styles.bigIconPrimary : null]}>
        <Ionicons name={icon} size={22} color={primary ? APP.onAccent : APP.accent} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.bigTitle} {...textScale.dense}>
          {title}
        </Text>
        <Text style={styles.hint} numberOfLines={2} {...textScale.dense}>
          {hint}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
    </Touchable>
  );
}

export function NewSheetSheet({
  visible,
  onClose,
  busy,
  onBlank,
  onTemplate,
  onClipboard,
}: {
  visible: boolean;
  onClose: () => void;
  busy: boolean;
  onBlank: () => void;
  onTemplate: (tpl: SheetTemplate) => void;
  onClipboard: () => void;
}) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Yeni tablo" snap="full">
      <View style={styles.stack}>
        <Big primary icon="add-circle-outline" title="Boş tablo" hint="26 sütun, 100 satır; hemen yazmaya başla" onPress={onBlank} disabled={busy} />
        <Big icon="clipboard-outline" title="Panodan içe aktar" hint="Excel / Google E-Tablolar'dan kopyalanan hücreler ya da CSV metni" onPress={onClipboard} disabled={busy} />
      </View>
      <Text style={styles.overline} {...textScale.badge}>
        {upperTR("Hazır şablonlar")}
      </Text>
      <View style={styles.stack}>
        {TEMPLATES.filter((t) => t.key !== "blank").map((tpl) => (
          <Big key={tpl.key} icon={tpl.icon} title={tpl.name} hint={tpl.description} onPress={() => onTemplate(tpl)} disabled={busy} />
        ))}
      </View>
      <View style={styles.pad} />
    </BottomSheet>
  );
}

const SECTIONS: { key: SheetSection; title: string; hint: string; icon: IconName; tone: IconTileTone }[] = [
  { key: "mine", title: "Tablolarım", hint: "Özet, son açılanlar ve tüm dosyalar", icon: "grid-outline", tone: "mint" },
  { key: "recent", title: "Son açılanlar", hint: "En son açtığın dosyalar", icon: "time-outline", tone: "cyan" },
  { key: "starred", title: "Yıldızlı", hint: "Elinin altında tuttukların", icon: "star-outline", tone: "gold" },
  { key: "shared", title: "Paylaşılanlar", hint: "Ekip arkadaşlarının seninle paylaştığı", icon: "people-outline", tone: "violet" },
  { key: "templates", title: "Şablonlar", hint: "Aidat, bütçe, puan durumu, katılım…", icon: "albums-outline", tone: "pink" },
];

export function SheetsMenu({
  visible,
  onClose,
  section,
  counts,
  layout,
  sort,
  onSection,
  onLayout,
  onSort,
  onNew,
  onClipboard,
  onSelect,
}: {
  visible: boolean;
  onClose: () => void;
  section: SheetSection;
  counts: Partial<Record<SheetSection, number>>;
  layout: SheetLayout;
  sort: SheetSort;
  onSection: (s: SheetSection) => void;
  onLayout: (l: SheetLayout) => void;
  onSort: (s: SheetSort) => void;
  onNew: () => void;
  onClipboard: () => void;
  onSelect: () => void;
}) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Tablolar menüsü" snap="full">
      <Text style={styles.overline} {...textScale.badge}>
        {upperTR("Bölümler")}
      </Text>
      <View style={styles.grid}>
        {SECTIONS.map((s) => {
          const on = section === s.key;
          const count = counts[s.key];
          return (
            <Touchable
              key={s.key}
              feedback="card"
              haptic="light"
              onPress={() => onSection(s.key)}
              style={[styles.card, on ? { borderColor: APP.accent, backgroundColor: APP.accentSoft } : null]}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${s.title}${count ? `, ${count}` : ""}. ${s.hint}`}
            >
              <View style={styles.cardTop}>
                <IconTile icon={s.icon} tone={s.tone} size={44} />
                {count ? (
                  <Text style={styles.count} {...textScale.badge}>
                    {count}
                  </Text>
                ) : null}
              </View>
              <Text style={styles.cardTitle} numberOfLines={2} {...textScale.dense}>
                {s.title}
              </Text>
              <Text style={styles.hint} numberOfLines={2} {...textScale.dense}>
                {s.hint}
              </Text>
            </Touchable>
          );
        })}
      </View>

      <Text style={styles.overline} {...textScale.badge}>
        {upperTR("Görünüm")}
      </Text>
      <View style={styles.chips}>
        <Chip label="Kart" icon="albums-outline" selected={layout === "card"} onPress={() => onLayout("card")} />
        <Chip label="Liste" icon="list-outline" selected={layout === "list"} onPress={() => onLayout("list")} />
      </View>
      <Text style={styles.overline} {...textScale.badge}>
        {upperTR("Sıralama")}
      </Text>
      <View style={styles.chips}>
        {(Object.keys(SORT_LABELS) as SheetSort[]).map((k) => (
          <Chip key={k} label={SORT_LABELS[k]} selected={sort === k} onPress={() => onSort(k)} />
        ))}
      </View>

      <Text style={styles.overline} {...textScale.badge}>
        {upperTR("Hızlı işlemler")}
      </Text>
      <View style={styles.stack}>
        <Big icon="add-circle-outline" title="Yeni tablo" hint="Boş tablo ya da şablondan" onPress={onNew} />
        <Big icon="clipboard-outline" title="Panodan içe aktar" hint="Kopyalanan hücreleri yeni dosya yap" onPress={onClipboard} />
        <Big icon="checkmark-done-outline" title="Birden çok dosya seç" hint="Toplu yıldızla, sil ya da paylaşımdan ayrıl" onPress={onSelect} />
      </View>
      <View style={styles.pad} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  off: { opacity: 0.4 },
  pad: { height: space.lg },
  stack: { gap: space.sm },
  overline: { ...type.overline, color: colors.textTertiary, marginTop: space.lg, marginBottom: space.sm },
  hint: { ...type.caption, color: colors.textSecondary },
  big: { minHeight: 68, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  bigPrimary: { borderColor: APP.accent, backgroundColor: APP.accentSoft },
  bigIcon: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: APP.accentSoft, alignItems: "center", justifyContent: "center" },
  bigIconPrimary: { backgroundColor: APP.accent },
  bigTitle: { ...type.h3, color: colors.textPrimary },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  card: { width: "48%", flexGrow: 1, minHeight: 132, gap: space.xs, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  cardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  count: { ...type.metricSm, color: colors.textPrimary },
  cardTitle: { ...type.h3, color: colors.textPrimary, marginTop: space.xs },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
