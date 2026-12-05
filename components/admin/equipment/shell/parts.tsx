/**
 * Ekipman bölümlerinin ortak küçük parçaları: kaydırılan kap, iskelet,
 * bölüm başlığı ve tek satırlık özet satırı.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";

import { Badge, Skeleton, Touchable, refreshControlProps } from "@/components/ui";
import { formatDateTime } from "@/lib/admin/format";
import { EVENT_ICONS, EVENT_LABELS, type EqEvent } from "@/lib/api/admin/equipment";
import { colors, layout, radius, space, textScale, type, upperTR } from "@/theme";

/** Alt çubuğa yer bırakan taban boşluğu (içerik çubuğun altında kalmasın). */
export const EQ_BOTTOM_PAD = space.giant * 2;

export function EqScroll({ children, onRefresh, refreshing }: { children: React.ReactNode; onRefresh: () => void; refreshing: boolean }) {
  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl {...refreshControlProps(refreshing, onRefresh)} />}>
      {children}
    </ScrollView>
  );
}

export function EqLoading({ hero }: { hero?: boolean }) {
  return (
    <View style={styles.gap}>
      {hero ? <Skeleton height={236} /> : null}
      <Skeleton height={86} />
      <Skeleton height={86} />
      <Skeleton height={86} />
    </View>
  );
}

/** Kâğıt üstünde bölüm başlığı: versal etiket, sağda isteğe bağlı bağlantı. */
export function EqHead({ title, action, count }: { title: string; action?: { label: string; onPress: () => void }; count?: number }) {
  return (
    <View style={styles.head}>
      <Text style={styles.headTitle} accessibilityRole="header" {...textScale.badge}>
        {upperTR(title)}
        {count ? `  ${count}` : ""}
      </Text>
      {action ? (
        <Touchable feedback="chip" onPress={action.onPress} accessibilityRole="button" style={styles.headAction}>
          <Text style={styles.headActionText} {...textScale.dense}>
            {action.label}
          </Text>
          <Ionicons name="chevron-forward" size={13} color={colors.brandAccent} />
        </Touchable>
      ) : null}
    </View>
  );
}

export function MiniRow({ title, sub, when, late, onPress }: { title: string; sub?: string; when?: string; late?: boolean; onPress?: () => void }) {
  return (
    <Touchable onPress={onPress} disabled={!onPress} style={styles.mini} accessibilityRole="button" accessibilityLabel={[title, sub, when].filter(Boolean).join(", ")}>
      <View style={styles.miniText}>
        <Text style={styles.miniTitle} numberOfLines={1} {...textScale.dense}>
          {title}
        </Text>
        {sub ? (
          <Text style={styles.miniSub} numberOfLines={1} {...textScale.dense}>
            {sub}
          </Text>
        ) : null}
      </View>
      {when ? <Badge label={when} tone={late ? "danger" : "neutral"} size="sm" /> : null}
    </Touchable>
  );
}

/** Hareket zaman çizelgesi satırı: solda simge noktası ve bağlayan çizgi, sağda ne / kim / ne zaman. */
export function TimelineRow({ event, last, onPress, showItem }: { event: EqEvent; last?: boolean; onPress?: () => void; showItem?: boolean }) {
  const label = EVENT_LABELS[event.action] ?? event.action;
  const tone = ["lost", "fault", "deleted"].includes(event.action) ? colors.danger : ["returned", "created"].includes(event.action) ? colors.win : ["maintenance", "reservation_cancelled"].includes(event.action) ? colors.warn : colors.brandAccent;
  return (
    <Touchable
      feedback="row"
      onPress={onPress}
      disabled={!onPress}
      style={styles.tl}
      accessibilityRole={onPress ? "button" : "text"}
      accessibilityLabel={`${label}${showItem && event.item_name ? `, ${event.item_name}` : ""}. ${event.summary}. ${event.user_name ?? ""} ${formatDateTime(event.created_at)}`}
    >
      <View style={styles.tlRail}>
        <View style={[styles.tlDot, { borderColor: tone }]}>
          <Ionicons name={EVENT_ICONS[event.action] ?? "ellipse-outline"} size={15} color={tone} />
        </View>
        {last ? null : <View style={styles.tlLine} />}
      </View>
      <View style={styles.tlBody}>
        <Text style={styles.tlTitle} numberOfLines={2} {...textScale.dense}>
          {showItem && event.item_name ? `${event.item_name} · ` : ""}
          {label}
        </Text>
        <Text style={styles.tlSummary} numberOfLines={3} {...textScale.dense}>
          {event.summary}
        </Text>
        <Text style={styles.tlMeta} numberOfLines={1} {...textScale.dense}>
          {[event.user_name, formatDateTime(event.created_at)].filter(Boolean).join(" · ")}
        </Text>
      </View>
    </Touchable>
  );
}

export const eqStyles = StyleSheet.create({
  muted: { ...type.bodySm, color: colors.textTertiary, paddingVertical: space.xs },
  listPad: { paddingBottom: EQ_BOTTOM_PAD },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, paddingTop: space.xs },
});

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: layout.screenPadding, paddingTop: space.md, paddingBottom: EQ_BOTTOM_PAD, gap: space.md },
  gap: { gap: space.md },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 36, marginTop: space.xs },
  headTitle: { ...type.overline, color: colors.textTertiary },
  headAction: { flexDirection: "row", alignItems: "center", gap: space.xxs, minHeight: 44, justifyContent: "center", paddingLeft: space.md },
  headActionText: { ...type.label, color: colors.brandAccent },
  mini: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 48, paddingVertical: space.xs },
  miniText: { flex: 1, gap: 1 },
  miniTitle: { ...type.h4, color: colors.textPrimary },
  miniSub: { ...type.caption, color: colors.textTertiary },
  tl: { flexDirection: "row", gap: space.md, minHeight: 56 },
  tlRail: { width: 32, alignItems: "center" },
  tlDot: { width: 32, height: 32, borderRadius: radius.pill, borderWidth: 2, backgroundColor: colors.surface1, alignItems: "center", justifyContent: "center" },
  tlLine: { flex: 1, width: 2, marginVertical: space.xxs, backgroundColor: colors.separator },
  tlBody: { flex: 1, minWidth: 0, gap: 1, paddingBottom: space.lg },
  tlTitle: { ...type.h4, color: colors.textPrimary },
  tlSummary: { ...type.bodySm, color: colors.textSecondary },
  tlMeta: { ...type.caption, color: colors.textTertiary },
});
