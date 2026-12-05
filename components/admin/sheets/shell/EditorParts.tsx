/**
 * TABLO DÜZENLEYİCİ PARÇALARI — alt şerit (sayfalar), menü (büyük kartlar),
 * satır/sütun sayfası ve yakınlaştırma denetimi.
 *
 *   SheetStrip      Ekranın en altındaki sayfa şeridi: dokununca sayfa değişir,
 *                   basılı tutunca sayfa menüsü (ad, çoğalt, taşı, sil) açılır;
 *                   solda (+) yeni sayfa. Seçili sayfa şeride kayarak gelir.
 *   EditorMenu      "Menü": bütün işlemler tek dokunuşluk büyük kartlar.
 *   StructureSheet  Satır / sütun ekle-sil, genişlik ve sıralama.
 *   ZoomControl     Yakınlaştırma −/+ ve yüzde göstergesi.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useRef } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { BottomSheet, IconTile, Touchable, type IconTileTone } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { colors, hairline, radius, space, textScale, type, upperTR } from "@/theme";

import { ZOOM_STEPS } from "../SheetGrid";

const APP = TOOL_APPS.tablolar;
type IconName = keyof typeof Ionicons.glyphMap;

/* ------------------------------- alt şerit ------------------------------- */

export function SheetStrip({
  names,
  value,
  readOnly,
  onSelect,
  onMenu,
  onAdd,
  status,
  saveLabel,
  saveError,
  onSave,
}: {
  names: string[];
  value: number;
  readOnly: boolean;
  onSelect: (index: number) => void;
  onMenu: (index: number) => void;
  onAdd: () => void;
  /** Seçim özeti ya da hücre adresi. */
  status: string;
  saveLabel: string;
  saveError: boolean;
  onSave: () => void;
}) {
  const scroller = useRef<ScrollView>(null);
  const xs = useRef<Record<number, number>>({});
  useEffect(() => {
    const x = xs.current[value];
    if (x != null) scroller.current?.scrollTo({ x: Math.max(0, x - 60), animated: true });
  }, [value, names.length]);

  return (
    <View style={styles.strip}>
      <Touchable onPress={onSave} disabled={readOnly} feedback="none" style={styles.status} accessibilityLabel="Seçim özeti; dokununca kaydeder">
        <Text style={styles.statusText} numberOfLines={1} {...textScale.dense}>
          {status}
        </Text>
        {!readOnly ? (
          <Text style={[styles.saveText, saveError ? styles.saveError : null]} {...textScale.badge}>
            {saveLabel}
          </Text>
        ) : null}
      </Touchable>
      <View style={styles.tabsRow}>
        {!readOnly ? (
          <Touchable onPress={onAdd} haptic="light" feedback="icon" style={styles.addTab} accessibilityLabel="Yeni sayfa ekle">
            <Ionicons name="add" size={22} color={APP.accent} />
          </Touchable>
        ) : null}
        <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs} keyboardShouldPersistTaps="always">
          {names.map((name, i) => {
            const on = i === value;
            return (
              <Touchable
                key={`${i}-${name}`}
                onPress={() => onSelect(i)}
                onLongPress={() => !readOnly && onMenu(i)}
                haptic="selection"
                feedback="chip"
                style={[styles.tab, on ? styles.tabOn : null]}
                onLayout={(e) => {
                  xs.current[i] = e.nativeEvent.layout.x;
                }}
                accessibilityRole="tab"
                accessibilityLabel={`${name} sayfası${readOnly ? "" : ". Basılı tut: sayfa menüsü"}`}
                accessibilityState={{ selected: on }}
              >
                <Text style={[styles.tabText, on ? styles.tabTextOn : null]} numberOfLines={1} {...textScale.dense}>
                  {name}
                </Text>
              </Touchable>
            );
          })}
        </ScrollView>
        {!readOnly ? (
          <Touchable onPress={() => onMenu(value)} feedback="icon" style={styles.addTab} accessibilityLabel="Sayfa menüsü">
            <Ionicons name="ellipsis-horizontal" size={20} color={colors.textSecondary} />
          </Touchable>
        ) : null}
      </View>
    </View>
  );
}

/* ------------------------------- yakınlaştırma ------------------------------- */

export function ZoomControl({ zoom, onChange }: { zoom: number; onChange: (zoom: number) => void }) {
  const index = Math.max(0, ZOOM_STEPS.findIndex((z) => z === zoom));
  const step = (d: number) => onChange(ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, Math.max(0, index + d))]);
  return (
    <View style={styles.zoom}>
      <Touchable onPress={() => step(-1)} disabled={index === 0} feedback="button" haptic="selection" style={styles.zoomBtn} accessibilityLabel="Uzaklaştır">
        <Ionicons name="remove" size={22} color={colors.textPrimary} />
      </Touchable>
      <Touchable onPress={() => onChange(1)} feedback="none" style={styles.zoomValue} accessibilityLabel="Yakınlaştırmayı sıfırla">
        <Text style={styles.zoomText} {...textScale.dense}>
          %{Math.round(zoom * 100)}
        </Text>
      </Touchable>
      <Touchable onPress={() => step(1)} disabled={index === ZOOM_STEPS.length - 1} feedback="button" haptic="selection" style={styles.zoomBtn} accessibilityLabel="Yakınlaştır">
        <Ionicons name="add" size={22} color={colors.textPrimary} />
      </Touchable>
    </View>
  );
}

/* ---------------------------------- menü ---------------------------------- */

export interface MenuCard {
  key: string;
  icon: IconName;
  tone: IconTileTone;
  title: string;
  hint: string;
  onPress: () => void;
  hidden?: boolean;
  active?: boolean;
  disabled?: boolean;
}

export function EditorMenu({
  visible,
  onClose,
  title,
  edit,
  file,
  zoom,
  onZoom,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  edit: MenuCard[];
  file: MenuCard[];
  zoom: number;
  onZoom: (zoom: number) => void;
}) {
  const pick = (card: MenuCard) => {
    if (card.disabled) return;
    onClose();
    // Sayfa kapanırken açılan ikinci sayfa takılmasın.
    setTimeout(card.onPress, 280);
  };
  const grid = (cards: MenuCard[]) => (
    <View style={styles.grid}>
      {cards
        .filter((c) => !c.hidden)
        .map((card) => (
          <Touchable
            key={card.key}
            feedback="card"
            haptic="light"
            onPress={() => pick(card)}
            disabled={card.disabled}
            style={[styles.card, card.active ? { borderColor: APP.accent, backgroundColor: APP.accentSoft } : null, card.disabled ? styles.cardOff : null]}
            accessibilityRole="button"
            accessibilityState={{ selected: Boolean(card.active), disabled: Boolean(card.disabled) }}
            accessibilityLabel={`${card.title}. ${card.hint}`}
          >
            <IconTile icon={card.icon} tone={card.tone} size={40} />
            <Text style={styles.cardTitle} numberOfLines={2} {...textScale.dense}>
              {card.title}
            </Text>
            <Text style={styles.cardHint} numberOfLines={2} {...textScale.dense}>
              {card.hint}
            </Text>
          </Touchable>
        ))}
    </View>
  );
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title} snap="full">
      <Text style={styles.overline} {...textScale.badge}>
        {upperTR("Görünüm")}
      </Text>
      <View style={styles.zoomRow}>
        <View style={styles.flex}>
          <Text style={styles.cardTitle} {...textScale.dense}>
            Yakınlaştırma
          </Text>
          <Text style={styles.cardHint} {...textScale.dense}>
            Satır, sütun ve yazı birlikte büyür
          </Text>
        </View>
        <ZoomControl zoom={zoom} onChange={onZoom} />
      </View>
      <Text style={styles.overline} {...textScale.badge}>
        {upperTR("Düzenle")}
      </Text>
      {grid(edit)}
      <Text style={styles.overline} {...textScale.badge}>
        {upperTR("Dosya")}
      </Text>
      {grid(file)}
    </BottomSheet>
  );
}

/* ------------------------------ satır / sütun ------------------------------ */

export interface StructureAction {
  key: string;
  icon: IconName;
  label: string;
  onPress: () => void;
  danger?: boolean;
  disabled?: boolean;
}

export function StructureSheet({
  visible,
  onClose,
  rowLabel,
  colLabel,
  rows,
  cols,
  other,
}: {
  visible: boolean;
  onClose: () => void;
  rowLabel: string;
  colLabel: string;
  rows: StructureAction[];
  cols: StructureAction[];
  other: StructureAction[];
}) {
  const group = (label: string, actions: StructureAction[]) => (
    <>
      <Text style={styles.overline} {...textScale.badge}>
        {upperTR(label)}
      </Text>
      <View style={styles.grid}>
        {actions.map((a) => (
          <Touchable
            key={a.key}
            feedback="card"
            haptic="light"
            disabled={a.disabled}
            onPress={() => {
              a.onPress();
              if (a.key !== "w+" && a.key !== "w-") onClose();
            }}
            style={[styles.action, a.disabled ? styles.cardOff : null]}
            accessibilityRole="button"
            accessibilityLabel={a.label}
          >
            <Ionicons name={a.icon} size={20} color={a.danger ? colors.danger : APP.accent} />
            <Text style={[styles.actionText, a.danger ? { color: colors.danger } : null]} numberOfLines={2} {...textScale.dense}>
              {a.label}
            </Text>
          </Touchable>
        ))}
      </View>
    </>
  );
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Satır ve sütun" snap="content">
      {group(`Satır · ${rowLabel}`, rows)}
      {group(`Sütun · ${colLabel}`, cols)}
      {group("Sıralama ve boyut", other)}
      <View style={styles.pad} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pad: { height: space.lg },
  strip: { backgroundColor: colors.surface1, borderTopWidth: hairline, borderTopColor: colors.border },
  status: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.md, paddingTop: space.xs, minHeight: 24 },
  statusText: { ...type.caption, color: colors.textSecondary, flex: 1 },
  saveText: { ...type.micro, color: colors.textTertiary },
  saveError: { color: colors.danger },
  tabsRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: space.xs },
  tabs: { gap: space.xs, paddingHorizontal: space.xs, paddingVertical: space.xs, alignItems: "center" },
  addTab: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  tab: { minWidth: 72, maxWidth: 180, height: 44, paddingHorizontal: space.lg, justifyContent: "center", alignItems: "center", borderRadius: radius.md, backgroundColor: colors.surface3 },
  tabOn: { backgroundColor: APP.accentSoft, borderWidth: hairline, borderColor: APP.accent },
  tabText: { ...type.labelSm, color: colors.textSecondary },
  tabTextOn: { color: APP.accent },
  overline: { ...type.overline, color: colors.textTertiary, marginTop: space.lg, marginBottom: space.sm },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  card: { width: "48%", flexGrow: 1, minHeight: 116, gap: space.xs, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  cardOff: { opacity: 0.4 },
  cardTitle: { ...type.h3, color: colors.textPrimary, marginTop: space.xs },
  cardHint: { ...type.caption, color: colors.textSecondary },
  zoomRow: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  zoom: { flexDirection: "row", alignItems: "center", gap: space.xs },
  zoomBtn: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface3 },
  zoomValue: { minWidth: 52, alignItems: "center", justifyContent: "center", height: 44 },
  zoomText: { ...type.tableNumStrong, color: colors.textPrimary },
  action: { width: "48%", flexGrow: 1, minHeight: 56, flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.md, borderRadius: radius.lg, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  actionText: { ...type.label, color: colors.textPrimary, flex: 1 },
});
