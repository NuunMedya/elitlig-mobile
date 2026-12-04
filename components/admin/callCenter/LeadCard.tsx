/**
 * GÖRÜŞME KARTI — çağrı merkezinin tek satırı, telefonda tek elle kullanılır.
 *
 *   üst   : arma · takım adı · durum hapı (dokununca durum sayfası)
 *   orta  : sıradaki saatler (tarihli bilet), saha, not (2 satır)
 *   alt   : 48 px'lik dört büyük düğme — Ara · WhatsApp · Görüşme · …
 *
 * RENK YALNIZ DURUM TAŞIR: sol şerit ve hap aynı tondadır; renk tek başına
 * anlam taşımasın diye hapta durum adı yazılıdır.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Badge, TeamLogo, Touchable, toneColors, withAlpha } from "@/components/ui";
import type { PlanLead } from "@/lib/api/admin/callCenter";
import { mediaUrl } from "@/lib/format";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { nextSlot, slotKey, slotLabel, slotTime, statusMeta } from "./ccUtils";

export interface LeadCardProps {
  lead: PlanLead;
  canManage: boolean;
  busy?: "call" | "wa" | null;
  onOpen: (lead: PlanLead) => void;
  onStatus: (lead: PlanLead) => void;
  onCall: (lead: PlanLead) => void;
  onWhatsApp: (lead: PlanLead) => void;
  onLog: (lead: PlanLead) => void;
  onMore: (lead: PlanLead) => void;
}

const MAX_TICKETS = 4;

export const LeadCard = memo(function LeadCard({ lead, canManage, busy, onOpen, onStatus, onCall, onWhatsApp, onLog, onMore }: LeadCardProps) {
  const meta = statusMeta(lead.status);
  const tone = toneColors(meta.tone);
  const now = Date.now();
  const next = nextSlot(lead, now);
  // Önce gelecek saatler (yakından uzağa), sonra geçmişler.
  const slots = [...(lead.slots || [])].sort((a, b) => {
    const ta = slotTime(a);
    const tb = slotTime(b);
    const fa = ta >= now - 2 * 3600_000;
    const fb = tb >= now - 2 * 3600_000;
    return fa === fb ? (fa ? ta - tb : tb - ta) : fa ? -1 : 1;
  });
  const shown = slots.slice(0, MAX_TICKETS);
  const program = lead.source === "program";
  const editable = canManage && !program;
  const hasTeam = Boolean(lead.team_id);
  const contactName = lead.contact?.name;

  return (
    <Touchable
      feedback="card"
      onPress={() => onOpen(lead)}
      accessibilityRole="button"
      accessibilityLabel={`${lead.team_name || "Adsız"}, ${meta.label}${next ? `, sıradaki saat ${slotLabel(next)}` : ""}`}
      style={styles.card}
    >
      <View style={[styles.rail, { backgroundColor: tone.fg }]} />
      <View style={styles.top}>
        <TeamLogo name={lead.team_name || "?"} logo={mediaUrl(lead.contact?.logo || "")} size={40} />
        <View style={styles.titles}>
          <Text style={styles.title} numberOfLines={2} {...textScale.dense}>
            {lead.team_name || "Adsız takım"}
          </Text>
          <Text style={styles.meta} numberOfLines={1} {...textScale.dense}>
            {[contactName, lead.venue_name, program ? (lead.kind === "match" ? "Program · maç" : "Program · havuz") : null].filter(Boolean).join(" · ") ||
              (hasTeam ? "Sistemdeki takım" : "Elle yazılan takım")}
          </Text>
        </View>
        <Touchable
          feedback="icon"
          haptic="selection"
          disabled={!editable}
          onPress={() => onStatus(lead)}
          accessibilityRole="button"
          accessibilityLabel={`Durum: ${meta.label}${editable ? ". Değiştirmek için dokunun" : ""}`}
          style={[styles.statusPill, { backgroundColor: tone.dim, borderColor: withAlpha(tone.fg, 0.4) }]}
        >
          <Ionicons name={meta.icon} size={14} color={tone.fg} />
          <Text style={[styles.statusText, { color: tone.fg }]} numberOfLines={1} {...textScale.badge}>
            {meta.short}
          </Text>
          {editable ? <Ionicons name="chevron-down" size={12} color={tone.fg} /> : null}
        </Touchable>
      </View>

      {shown.length ? (
        <View style={styles.tickets}>
          {shown.map((slot) => {
            const isNext = next != null && slotKey(slot) === slotKey(next);
            const past = slotTime(slot) < now - 2 * 3600_000;
            return (
              <View
                key={slotKey(slot) + (slot.venue_id || "")}
                style={[styles.ticket, isNext ? { borderColor: withAlpha(tone.fg, 0.6), backgroundColor: tone.dim } : null, past ? styles.ticketPast : null]}
              >
                <Text style={[styles.ticketText, past ? styles.ticketTextPast : null]} numberOfLines={1} {...textScale.badge}>
                  {slotLabel(slot)}
                </Text>
                {slot.venue_name && slot.venue_name !== lead.venue_name ? (
                  <Text style={styles.ticketVenue} numberOfLines={1} {...textScale.badge}>
                    {slot.venue_name}
                  </Text>
                ) : null}
              </View>
            );
          })}
          {slots.length > shown.length ? (
            <View style={styles.ticket}>
              <Text style={styles.ticketText} {...textScale.badge}>
                +{slots.length - shown.length}
              </Text>
            </View>
          ) : null}
        </View>
      ) : (
        <Text style={styles.noSlot} {...textScale.dense}>
          Saat yazılmadı
        </Text>
      )}

      {lead.note ? (
        <Text style={styles.note} numberOfLines={2} {...textScale.long}>
          {lead.note}
        </Text>
      ) : null}

      {hasTeam || editable ? (
        <View style={styles.actions}>
          {hasTeam ? (
            <>
              <ActionButton icon="call" label="Ara" tone="call" busy={busy === "call"} onPress={() => onCall(lead)} />
              {/* Dört düğme yan yana sığmayınca ("Whats…") WhatsApp yalnız simgeyle durur. */}
              <ActionButton icon="logo-whatsapp" label="WhatsApp" tone="wa" busy={busy === "wa"} onPress={() => onWhatsApp(lead)} compact={canManage && editable} />
              {canManage ? <ActionButton icon="create-outline" label="Kaydet" onPress={() => onLog(lead)} accessibilityLabel="Görüşme sonucunu kaydet" /> : null}
            </>
          ) : null}
          {editable ? <ActionButton icon="ellipsis-horizontal" label="Diğer" onPress={() => onMore(lead)} accessibilityLabel="Diğer işlemler" compact={hasTeam} /> : null}
        </View>
      ) : null}
    </Touchable>
  );
});

function ActionButton({
  icon,
  label,
  onPress,
  tone,
  busy,
  compact,
  accessibilityLabel,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  tone?: "call" | "wa";
  busy?: boolean;
  compact?: boolean;
  accessibilityLabel?: string;
}) {
  const fg = tone === "call" ? colors.win : tone === "wa" ? colors.win : colors.textPrimary;
  return (
    <Touchable
      feedback="icon"
      haptic="light"
      disabled={busy}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{ busy: Boolean(busy) }}
      style={[styles.action, compact ? styles.actionCompact : null, tone ? { backgroundColor: withAlpha(colors.win, 0.12), borderColor: withAlpha(colors.win, 0.35) } : null]}
    >
      <Ionicons name={busy ? "hourglass-outline" : icon} size={18} color={fg} />
      {compact ? null : (
        <Text style={[styles.actionText, { color: fg }]} numberOfLines={1} {...textScale.badge}>
          {label}
        </Text>
      )}
    </Touchable>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.md,
    padding: space.lg,
    paddingLeft: space.lg + space.xxs,
    borderRadius: radius.xl,
    backgroundColor: colors.surface1,
    borderWidth: hairline,
    borderColor: colors.glassLine,
    overflow: "hidden",
  },
  rail: { position: "absolute", left: 0, top: 0, bottom: 0, width: 4 },
  top: { flexDirection: "row", alignItems: "center", gap: space.md },
  titles: { flex: 1, minWidth: 0, gap: space.xxs },
  title: { ...type.h3, color: colors.textPrimary },
  meta: { ...type.caption, color: colors.textTertiary },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    minHeight: 36,
    paddingHorizontal: space.m,
    borderRadius: radius.pill,
    borderWidth: hairline,
    maxWidth: 140,
  },
  statusText: { ...type.labelSm, flexShrink: 1 },
  tickets: { flexDirection: "row", flexWrap: "wrap", gap: space.s },
  ticket: {
    paddingHorizontal: space.m,
    paddingVertical: space.s,
    borderRadius: radius.md,
    borderWidth: hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
    gap: 1,
  },
  ticketPast: { opacity: 0.55 },
  ticketText: { ...type.labelSm, color: colors.textPrimary },
  ticketTextPast: { textDecorationLine: "line-through" },
  ticketVenue: { ...type.micro, color: colors.textTertiary },
  noSlot: { ...type.caption, color: colors.textTertiary, fontStyle: "italic" },
  note: { ...type.bodySm, color: colors.textSecondary },
  actions: { flexDirection: "row", gap: space.sm },
  action: {
    flex: 1,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
    paddingHorizontal: space.sm,
  },
  // `flex: 0` web’de taban 0% verip düğmeyi eziyordu; genişliği sabitle.
  actionCompact: { flexGrow: 0, flexShrink: 0, flexBasis: 52, width: 52 },
  actionText: { ...type.labelSm },
});
