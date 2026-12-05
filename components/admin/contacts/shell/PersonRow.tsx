/**
 * PERSON ROW — Rehber liste satırı (Kişilerim, Üyeler, Favoriler).
 *
 * Dokun: ayrıntı. Sağa kaydır: ara. Sola kaydır: WhatsApp. Basılı tut: çoklu
 * seçim. Kaydırma yalnız kısayoldur; aynı eylemler satırdaki düğmelerde de
 * vardır (erişilebilirlik). Kaydırma ve düğme günlüğe düşer.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { SwipeRow } from "@/components/admin/tools/SwipeRow";
import { Avatar, Badge, Touchable } from "@/components/ui";
import { timeAgo } from "@/lib/admin/format";
import { CATEGORY_LABELS, prettyPhone, STATUS_LABELS, type MemberCategory, type MemberStatus } from "@/lib/api/admin/contacts";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { colors, haptics, hairline, radius, space, textScale, type } from "@/theme";

import { whoOf, type Person } from "../person";
import { ContactButtons } from "../ContactButtons";
import type { ContactActions } from "../useContactActions";

const APP = TOOL_APPS.rehber;

export const PersonRow = React.memo(function PersonRow({
  person,
  actions,
  selecting,
  selected,
  lastAt,
  hideTeam,
  onPress,
  onSelect,
}: {
  person: Person;
  actions: ContactActions;
  selecting: boolean;
  selected: boolean;
  /** Son iletişim zamanı (ms) — günlükten. */
  lastAt?: number;
  hideTeam?: boolean;
  onPress: () => void;
  onSelect: () => void;
}) {
  const who = whoOf(person);
  const p = person;
  const phone = p.phone;
  const label = [p.name, p.sub, p.team?.name, p.favorite ? "favori" : null].filter(Boolean).join(", ");
  const card = (
    <Touchable
      feedback="card"
      onPress={selecting ? onSelect : onPress}
      onLongPress={() => {
        haptics.light();
        onSelect();
      }}
      style={[styles.card, selected ? styles.cardOn : null]}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      accessibilityHint={selecting ? "Seçimi değiştirir" : "Ayrıntıyı açar. Basılı tutarak çoklu seçim başlatılır"}
    >
      {selecting ? (
        <View style={[styles.check, selected ? styles.checkOn : null]}>{selected ? <Ionicons name="checkmark" size={18} color={APP.onAccent} /> : null}</View>
      ) : (
        <View>
          <Avatar name={p.name} size={44} ring={p.favorite ? "brand" : "none"} />
          {p.favorite ? (
            <View style={styles.star}>
              <Ionicons name="star" size={10} color={colors.onDark} />
            </View>
          ) : null}
        </View>
      )}
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1} {...textScale.dense}>
          {p.name}
        </Text>
        {p.sub || phone ? (
          <Text style={styles.sub} numberOfLines={1} {...textScale.dense}>
            {p.sub && p.sub !== phone ? p.sub : phone ? prettyPhone(phone) : ""}
          </Text>
        ) : null}
        <View style={styles.tags}>
          {!hideTeam && p.team ? <Badge label={`${p.team.name}${p.team.captain ? " · Başkan" : ""}`} tone={p.team.captain ? "brand" : "info"} icon="shield-half-outline" size="xs" /> : null}
          {p.status && p.status !== "approved" ? <Badge label={STATUS_LABELS[p.status as MemberStatus] ?? p.status} tone="warn" size="xs" /> : null}
          {p.isNew ? <Badge label="Yeni" tone="win" size="xs" /> : null}
          {p.source === "member" ? p.categories.filter((c) => c === "yonetim").map((c) => <Badge key={c} label={CATEGORY_LABELS[c as MemberCategory]} size="xs" />) : null}
          {p.tags.slice(0, 2).map((t) => (
            <Text key={t} style={styles.tag} numberOfLines={1} {...textScale.badge}>
              #{t}
            </Text>
          ))}
          {lastAt ? (
            <View style={styles.last}>
              <Ionicons name="time-outline" size={11} color={colors.textTertiary} />
              <Text style={styles.lastText} {...textScale.badge}>
                {timeAgo(new Date(lastAt).toISOString())}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
      {selecting ? null : phone || p.userId ? (
        <ContactButtons name={p.name} phone={phone} email={p.email} userId={p.userId} staff={p.staff} actions={actions} only={phone ? ["tel", "wa"] : ["chat"]} who={who} />
      ) : (
        <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
      )}
    </Touchable>
  );

  if (selecting || !phone) return card;
  return (
    <SwipeRow
      rounded
      right={{ label: "Ara", icon: "call", color: APP.accent, onTrigger: () => void actions.call(phone, who) }}
      left={{ label: "WhatsApp", icon: "logo-whatsapp", color: colors.win, onTrigger: () => void actions.whatsapp(phone, who) }}
    >
      {card}
    </SwipeRow>
  );
});

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, minHeight: 68, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  cardOn: { borderColor: APP.accent, backgroundColor: APP.accentSoft },
  check: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: colors.borderStrong },
  checkOn: { backgroundColor: APP.accent, borderColor: APP.accent },
  star: { position: "absolute", right: -2, bottom: -2, width: 18, height: 18, borderRadius: radius.pill, backgroundColor: colors.warn, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: colors.surface1 },
  body: { flex: 1, minWidth: 0, gap: 2 },
  name: { ...type.h4, color: colors.textPrimary },
  sub: { ...type.bodySm, color: colors.textSecondary },
  tags: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.xs, marginTop: space.xxs },
  tag: { ...type.labelXs, color: colors.brandAccent },
  last: { flexDirection: "row", alignItems: "center", gap: 2 },
  lastText: { ...type.caption, color: colors.textTertiary },
});
