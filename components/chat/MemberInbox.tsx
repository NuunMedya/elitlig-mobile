/**
 * ÜYE MESAJLARI — sohbet odasındaki parçalar (web ChatRoom üye şeridi ve
 * Composer hazır yanıtları ile aynı):
 *   · MemberStrip: başlığın altında gönderen kartı (rol, kişi, takım, il,
 *     kullanıcı adı) ve "Yanıt bekliyor · 3 sa" rozeti.
 *   · QuickReplies: yazı kutusu boşken yönetim adına hazır yanıtlar; dokununca
 *     metin kutuya dolar, gönderilmeden düzenlenebilir.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { memo } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { Touchable } from "@/components/chat/kit";
import type { ChatConversation } from "@/lib/api/chat";
import { colors } from "@/lib/chatPalette";
import { awaitingLabel, isAwaiting, type QuickReply } from "@/lib/memberInbox";
import { hairline, radius, space, textScale, type } from "@/theme";

export const MemberStrip = memo(function MemberStrip({ conversation }: { conversation: ChatConversation }) {
  const info = conversation.member;
  if (!info) return null;
  const awaiting = isAwaiting(conversation);
  const parts: { key: string; icon: keyof typeof Ionicons.glyphMap; text: string }[] = [];
  if (info.kind === "team" && info.person_name && info.person_name !== conversation.title) parts.push({ key: "person", icon: "person-outline", text: info.person_name });
  if (info.team_name && info.team_name !== conversation.title) parts.push({ key: "team", icon: "shield-outline", text: info.team_name });
  if (info.city) parts.push({ key: "city", icon: "location-outline", text: info.city });
  if (info.username) parts.push({ key: "user", icon: "at", text: info.username });
  return (
    <View style={[styles.strip, awaiting ? styles.stripAwait : null]} accessibilityLabel={`Gönderen: ${[info.role_label, ...parts.map((p) => p.text)].join(", ")}${awaiting ? `. ${awaitingLabel(conversation)}` : ""}`}>
      {/* Gönderen bilgisi yatay kayar; "Yanıt bekliyor" rozeti sağda sabit
          durur, uzun satırda ekranın dışına itilmez. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.stripScroll} contentContainerStyle={styles.stripRow}>
        <View style={styles.role}>
          <Text style={styles.roleText} {...textScale.badge}>{info.role_label.toLocaleUpperCase("tr-TR")}</Text>
        </View>
        {parts.map((part) => (
          <View key={part.key} style={styles.part}>
            <Ionicons name={part.icon} size={13} color={colors.textTertiary} />
            <Text style={styles.partText} numberOfLines={1} {...textScale.dense}>{part.text}</Text>
          </View>
        ))}
      </ScrollView>
      {awaiting ? (
        <View style={styles.await}>
          <Ionicons name="time-outline" size={12} color={colors.warn} />
          <Text style={styles.awaitText} numberOfLines={1} {...textScale.badge}>{awaitingLabel(conversation, { short: true })}</Text>
        </View>
      ) : null}
    </View>
  );
});

export const QuickReplies = memo(function QuickReplies({ items, onPick }: { items: QuickReply[]; onPick: (text: string) => void }) {
  if (!items.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.quick} accessibilityLabel="Hazır yanıtlar">
      <View style={styles.quickLabel}>
        <Ionicons name="flash" size={12} color={colors.brandAccent} />
        <Text style={styles.quickLabelText} {...textScale.badge}>{"Hızlı yanıt".toLocaleUpperCase("tr-TR")}</Text>
      </View>
      {items.map((item) => (
        <Touchable key={item.key} feedback="chip" haptic="selection" onPress={() => onPick(item.text)} accessibilityRole="button" accessibilityLabel={`${item.label}: ${item.text}`} style={styles.chip}>
          <Text style={styles.chipText} numberOfLines={1} {...textScale.dense}>{item.label}</Text>
        </Touchable>
      ))}
    </ScrollView>
  );
});

const styles = StyleSheet.create({
  strip: { flexDirection: "row", alignItems: "center", paddingRight: space.md, borderBottomWidth: hairline, borderBottomColor: colors.separator, backgroundColor: colors.surface1 },
  stripAwait: { backgroundColor: colors.warnDim },
  stripScroll: { flex: 1 },
  stripRow: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.sm },
  role: { height: 20, paddingHorizontal: space.sm, borderRadius: radius.xs, justifyContent: "center", backgroundColor: colors.brandDim },
  roleText: { ...type.micro, color: colors.brandAccent },
  part: { flexDirection: "row", alignItems: "center", gap: 3 },
  partText: { ...type.caption, color: colors.textSecondary, maxWidth: 180 },
  await: { flexDirection: "row", alignItems: "center", gap: 3, flexShrink: 0, marginLeft: space.sm, height: 20, paddingHorizontal: space.sm, borderRadius: radius.pill, backgroundColor: colors.bg },
  awaitText: { ...type.caption, color: colors.warn },
  quick: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.md, paddingBottom: space.sm },
  quickLabel: { flexDirection: "row", alignItems: "center", gap: 3 },
  quickLabelText: { ...type.micro, color: colors.textTertiary },
  chip: { minHeight: 36, justifyContent: "center", paddingHorizontal: space.md, borderRadius: radius.pill, borderWidth: hairline, borderColor: colors.separator, backgroundColor: colors.surface1 },
  chipText: { ...type.labelSm, color: colors.textPrimary },
});
