/**
 * EKİPMAN KARTI (liste satırı) — durum karosu ya da fotoğraf, ad, etiket no,
 * kimde olduğu, uyarı rozetleri ve TEK DOKUNUŞ eylem:
 *   depoda  → "Zimmet ver"   (zimmet formu açılır; teslim formdan onaylanır)
 *   kimde   → "İade al"      (iade formu açılır; kondisyon seçilir)
 * Kaydırma kısayoldur: sağa = iade al, sola = bakım kaydı. Basılı tutmak çoklu
 * seçimi açar; seçimdeyken dokunmak seçimi değiştirir ve kaydırma kapanır.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";

import { SwipeRow } from "@/components/admin/tools/SwipeRow";
import { Badge, IconTile, Touchable, useToast, type IconTileTone } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { formatDate } from "@/lib/admin/format";
import { CONDITIONS, CONDITION_TONES, STATUS_META, eqMoney, eqNum, eqQty, getEqItem, type EqItem } from "@/lib/api/admin/equipment";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { itemFlags, useEq } from "../EqKit";

const APP = TOOL_APPS.ekipman;

const TILE: Record<string, IconTileTone> = { neutral: "neutral", brand: "violet", accent: "cyan", live: "pink", win: "mint", warn: "gold", danger: "red", info: "cyan" };

/** Kalemin açık tek zimmetini bulup iade formunu açar (birden çoksa kartı açar). */
export function useQuickReturn() {
  const eq = useEq();
  const toast = useToast();
  return async (item: Pick<EqItem, "id">) => {
    try {
      const data = await getEqItem(item.id);
      const open = data.assignments.filter((a) => a.status === "open");
      if (open.length === 1) eq.returnA(open[0]);
      else eq.openItem(item.id);
    } catch (e) {
      toast.show({ message: errorText(e, "Zimmet bilgisi alınamadı."), tone: "danger" });
    }
  };
}

export const isAvailable = (i: EqItem) => (i.tracking === "bulk" ? (i.available_quantity ?? 0) > 0 : i.status === "in_stock");

export function EqItemRow({
  item,
  selecting,
  selected,
  onOpen,
  onToggle,
  onMore,
}: {
  item: EqItem;
  selecting: boolean;
  selected: boolean;
  onOpen: () => void;
  onToggle: () => void;
  onMore?: () => void;
}) {
  const eq = useEq();
  const quickReturn = useQuickReturn();
  const [busy, setBusy] = useState(false);
  const status = STATUS_META[item.status];
  const canAssign = eq.perms.assign && item.can_edit !== false;
  const available = isAvailable(item);
  const held = item.tracking === "unit" && Boolean(item.holder);
  const flags = itemFlags(item);
  const late = Boolean(item.holder?.overdue);
  const holderLine = item.holder
    ? `${item.holder.name}${item.holder.due_at ? ` · iade ${formatDate(item.holder.due_at, false)}` : ""}`
    : item.holders?.length
      ? item.holders.slice(0, 2).map((h) => `${h.name} (${eqNum(h.quantity)})`).join(", ") + (item.holders.length > 2 ? ` +${item.holders.length - 2}` : "")
      : null;
  const qty = item.tracking === "bulk" ? `${eqNum(item.available_quantity)} / ${eqQty(item)} depoda` : item.book_value != null ? eqMoney(item.book_value, item.currency) : null;
  const action = !canAssign || selecting ? null : available ? ({ icon: "person-add-outline", label: "Zimmet ver", run: () => eq.assign([item]) } as const) : held ? ({ icon: "arrow-undo-outline", label: "İade al", run: () => { setBusy(true); void quickReturn(item).finally(() => setBusy(false)); } } as const) : null;

  const body = (
    <Touchable
      feedback="card"
      haptic={selecting ? "selection" : "none"}
      onPress={selecting ? onToggle : onOpen}
      onLongPress={selecting ? undefined : onToggle}
      style={[styles.card, selected ? styles.cardOn : null, item.status === "retired" || item.status === "lost" ? styles.cardMuted : null]}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${item.name}, ${item.asset_tag}. ${status.label}${holderLine ? `. ${holderLine}` : ""}`}
      accessibilityHint={selecting ? "Seçimi değiştirir" : "Kartı açar; basılı tutunca seçim başlar"}
      accessibilityActions={onMore ? [{ name: "more", label: "İşlemler" }] : undefined}
      onAccessibilityAction={() => onMore?.()}
    >
      <View style={styles.lead}>
        {selected ? (
          <View style={[styles.check, { backgroundColor: APP.accent }]}>
            <Ionicons name="checkmark" size={24} color={APP.onAccent} />
          </View>
        ) : item.photo_url ? (
          <Image source={{ uri: item.photo_url }} style={styles.photo} accessibilityIgnoresInvertColors />
        ) : (
          <IconTile icon={item.tracking === "bulk" ? "layers-outline" : status.icon} tone={TILE[status.tone] ?? "neutral"} size={44} />
        )}
      </View>
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={1} {...textScale.dense}>
          {item.name}
        </Text>
        <Text style={styles.sub} numberOfLines={1} {...textScale.dense}>
          {item.asset_tag}
          {item.serial_no ? ` · SN ${item.serial_no}` : ""}
          {qty ? ` · ${qty}` : ""}
        </Text>
        {holderLine ? (
          <View style={styles.holder}>
            <Ionicons name={late ? "alert-circle" : "person-outline"} size={13} color={late ? colors.danger : colors.textTertiary} />
            <Text style={[styles.holderText, late ? { color: colors.danger } : null]} numberOfLines={1} {...textScale.dense}>
              {holderLine}
            </Text>
          </View>
        ) : item.location_path ? (
          <View style={styles.holder}>
            <Ionicons name="location-outline" size={13} color={colors.textTertiary} />
            <Text style={styles.holderText} numberOfLines={1} {...textScale.dense}>
              {item.location_path}
            </Text>
          </View>
        ) : null}
        <View style={styles.badges}>
          <Badge label={status.label} tone={status.tone} size="xs" />
          {item.condition && item.condition !== "good" && item.condition !== "new" ? <Badge label={CONDITIONS[item.condition]} tone={CONDITION_TONES[item.condition]} size="xs" /> : null}
          {flags.slice(0, 1).map((f) => (
            <Badge key={f.label} label={f.label} tone={f.tone} size="xs" />
          ))}
          {flags.length > 1 ? <Badge label={`+${flags.length - 1}`} tone="neutral" size="xs" /> : null}
        </View>
      </View>
      {action ? (
        <Touchable
          feedback="icon"
          haptic="medium"
          onPress={action.run}
          disabled={busy}
          style={[styles.act, held ? styles.actReturn : styles.actAssign]}
          accessibilityRole="button"
          accessibilityLabel={`${item.name} için ${action.label}`}
        >
          <Ionicons name={action.icon} size={20} color={held ? APP.accent : APP.onAccent} />
          <Text style={[styles.actText, { color: held ? APP.accent : APP.onAccent }]} numberOfLines={1} {...textScale.badge}>
            {busy ? "…" : action.label}
          </Text>
        </Touchable>
      ) : (
        <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
      )}
    </Touchable>
  );

  if (selecting || !canAssign) return body;
  return (
    <SwipeRow
      rounded
      right={held ? { label: "İade al", icon: "arrow-undo-outline", color: colors.win, onTrigger: () => { setBusy(true); void quickReturn(item).finally(() => setBusy(false)); } } : undefined}
      left={{ label: "Bakım", icon: "construct-outline", color: colors.warn, onTrigger: () => eq.maintain(item) }}
    >
      {body}
    </SwipeRow>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, minHeight: 84, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  cardOn: { borderColor: APP.accent, backgroundColor: APP.accentSoft },
  cardMuted: { opacity: 0.7 },
  lead: { width: 44, height: 44 },
  photo: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.surface3 },
  check: { width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, minWidth: 0, gap: 2 },
  title: { ...type.h4, color: colors.textPrimary },
  sub: { ...type.caption, color: colors.textSecondary },
  holder: { flexDirection: "row", alignItems: "center", gap: space.xs },
  holderText: { ...type.caption, color: colors.textTertiary, flex: 1 },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: space.xs, marginTop: space.xxs },
  act: { width: 64, minHeight: 52, borderRadius: radius.lg, alignItems: "center", justifyContent: "center", gap: 2, paddingVertical: space.xs },
  actAssign: { backgroundColor: APP.accent },
  actReturn: { backgroundColor: APP.accentSoft, borderWidth: hairline, borderColor: APP.accent },
  actText: { ...type.nano },
});
