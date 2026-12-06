/**
 * SOHBET BAŞLIĞI — üçüncü tur: cam çubuk.
 *
 * Duvarın üstünde YÜZEN cam kapsül (web'de bulanık, gölgeli; alttaki yazma
 * hapıyla aynı dil), solda geri oku, avatar (çevrimiçiyse
 * nane nokta), iki satır: ad ve durum. Eylemler halkasız, sakin ikonlardır.
 * Durum satırı: çevrimiçi → nane nokta + nane metin; biri yazıyorsa üç nokta
 * zıplar ve "yazıyor…" mor yazılır (grupta adlarıyla). Eskiden burada duran
 * renkli ışık şeridi ve tam genişlik çubuk kalktı.
 *
 * Ada dokununca kişi ya da grup bilgisi açılır. "Yazıyor…" durumu kendi küçük
 * bileşeninde okunur (`TypingLine`): yazma olayı geldiğinde yalnız bu satır
 * çizilir, mesaj listesi çizilmez.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";

import { ChatAvatar } from "@/components/chat/MessageSheets";
import { glassWeb, TypingDots } from "@/components/chat/RoomParts";
import { Touchable } from "@/components/chat/kit";
import { useTypingNames } from "@/hooks/useChat";
import type { ChatConversation } from "@/lib/api/chat";
import { isGroupChat } from "@/lib/chatUtils";
import { chatPalette, colors, elevate, wa } from "@/lib/chatPalette";
import { hairline, radius, space, textScale, type } from "@/theme";

export interface HeaderAction {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
}

/** Durum satırı: biri yazıyorsa onu, yoksa verilen metni gösterir. */
export const TypingLine = memo(function TypingLine({ conversationId, group, fallback, tone = "header", online = false }: { conversationId: number; group: boolean; fallback: string; tone?: "header" | "row"; online?: boolean }) {
  const names = useTypingNames(conversationId);
  const typing = names.length > 0;
  const text = typing ? (group ? `${names.map((name) => name.split(" ")[0]).join(", ")} yazıyor…` : "yazıyor…") : fallback;
  if (!text) return null;
  const live = tone === "header" && !typing && online;
  return (
    <View style={[styles.statusRow, tone === "row" ? styles.statusRowFlex : null]}>
      {typing ? <TypingDots color={colors.brandAccent} size={4} /> : live ? <View style={styles.liveDot} /> : null}
      <Text style={[tone === "header" ? styles.subtitle : styles.rowLine, typing ? styles.typing : live ? styles.online : null]} numberOfLines={1} {...textScale.dense}>
        {text}
      </Text>
    </View>
  );
});

export interface ChatHeaderProps {
  conversation: ChatConversation | null;
  title: string;
  /** Yazan yokken gösterilecek durum (çevrimiçi, son görülme, üyeler…). */
  status: string;
  online?: boolean;
  onBack: () => void;
  onPressTitle?: () => void;
  actions: HeaderAction[];
}

export const ChatHeader = memo(function ChatHeader({ conversation, title, status, online, onBack, onPressTitle, actions }: ChatHeaderProps) {
  return (
    <View style={[styles.bar, glassWeb]}>
      <Touchable feedback="icon" haptic="light" onPress={onBack} hitSlop={6} accessibilityRole="button" accessibilityLabel="Geri" style={styles.back}>
        <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
      </Touchable>
      <Touchable
        feedback="none"
        haptic="none"
        onPress={onPressTitle}
        disabled={!onPressTitle}
        accessibilityRole={onPressTitle ? "button" : "header"}
        accessibilityLabel={onPressTitle ? `${title}. Bilgileri görmek için dokun` : title}
        style={styles.who}
      >
        {conversation ? <ChatAvatar conversation={conversation} size={42} online={online} dotRing={chatPalette.glassField} /> : <View style={styles.avatarGap} />}
        <View style={styles.titles}>
          <Text style={styles.title} numberOfLines={1} {...textScale.dense}>{title}</Text>
          {conversation ? <TypingLine conversationId={conversation.id} group={isGroupChat(conversation)} fallback={status} online={online} /> : null}
        </View>
      </Touchable>
      {actions.map((action) => (
        <Touchable key={action.icon} feedback="icon" haptic="light" onPress={action.onPress} hitSlop={4} accessibilityRole="button" accessibilityLabel={action.label} style={styles.action}>
          <Ionicons name={action.icon} size={22} color={colors.textPrimary} />
        </Touchable>
      ))}
    </View>
  );
});

/** Çoklu seçim çubuğu: başlığın yerini alır. */
export const SelectionHeader = memo(function SelectionHeader({ count, onClose, actions }: { count: number; onClose: () => void; actions: (HeaderAction & { disabled?: boolean })[] }) {
  return (
    <View style={[styles.bar, glassWeb]}>
      <Touchable feedback="icon" haptic="light" onPress={onClose} hitSlop={6} accessibilityRole="button" accessibilityLabel="Seçimi kapat" style={styles.back}>
        <Ionicons name="close" size={26} color={colors.textPrimary} />
      </Touchable>
      <Text style={[styles.title, styles.selectionTitle]} {...textScale.dense}>{count} seçildi</Text>
      {actions.map((action) => (
        <Touchable key={action.icon} feedback="icon" haptic="light" onPress={action.onPress} disabled={action.disabled} hitSlop={4} accessibilityRole="button" accessibilityLabel={action.label} accessibilityState={{ disabled: Boolean(action.disabled) }} style={[styles.action, action.disabled ? styles.disabled : null]}>
          <Ionicons name={action.icon} size={22} color={colors.textPrimary} />
        </Touchable>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  bar: { ...elevate(2), minHeight: 62, flexDirection: "row", alignItems: "center", gap: space.xxs, marginHorizontal: space.m, marginTop: space.xs, paddingLeft: space.xxs, paddingRight: space.xs, borderRadius: radius.xxl, backgroundColor: chatPalette.glassBar, borderWidth: hairline, borderColor: chatPalette.glassLine },
  back: { width: 36, height: 48, alignItems: "center", justifyContent: "center" },
  who: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: space.sm, paddingVertical: space.s },
  avatarGap: { width: 44, height: 44 },
  titles: { flex: 1, minWidth: 0, gap: space.px },
  title: { ...type.h2, color: colors.textPrimary },
  selectionTitle: { flex: 1, marginLeft: space.sm },
  statusRow: { flexDirection: "row", alignItems: "center", gap: space.xs, minWidth: 0 },
  statusRowFlex: { flex: 1 },
  liveDot: { width: 7, height: 7, borderRadius: radius.pill, backgroundColor: wa.online },
  subtitle: { ...type.caption, color: colors.textSecondary, flexShrink: 1 },
  rowLine: { ...type.bodySm, color: colors.textSecondary, flex: 1 },
  typing: { color: colors.brandAccent },
  online: { color: colors.win },
  action: { width: 40, height: 44, alignItems: "center", justifyContent: "center" },
  disabled: { opacity: 0.35 },
});
