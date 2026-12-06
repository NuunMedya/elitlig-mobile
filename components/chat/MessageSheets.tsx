/**
 * MESAJ ALT SAYFALARI — uzun basınca açılan eylem menüsü (hızlı tepkiler +
 * yanıtla, ilet, yıldızla, sabitle, kopyala, düzenle, bilgi, sil), tepki
 * verenler, mesaj bilgisi (kimler okudu), anket oyları ve iletme hedefi seçimi.
 * Masaüstü Mesajlar'daki sağ tık menüsü ve pencerelerinin mobil karşılığı.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Animated, FlatList, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";

import { InboxAvatar } from "@/components/chat/AvatarArt";
import { Avatar, BottomSheet, Button, EmptyState, ErrorState, Input, SkeletonListRow, Touchable } from "@/components/chat/kit";
import { useConversations } from "@/hooks/useChat";
import { getMessageInfo, type ChatConversation, type ChatMessage, type ChatParticipant } from "@/lib/api/chat";
import { MORE_REACTIONS, QUICK_REACTIONS, clockTime, dayLabel, filterChats, isGroupChat, messageSummary } from "@/lib/chatUtils";
import { avatarTone, chatPalette, colors, elevate } from "@/lib/chatPalette";
import { glassWeb } from "@/components/chat/RoomParts";
import { useReduceMotion } from "@/components/ui";
import { easing, hairline, layout, radius, space, spring, textScale, type } from "@/theme";

/**
 * Menü kapanırken (220 ms) açılan onay kutusu iOS'ta sayfayla birlikte
 * kapanıyor; eylem, sayfa tamamen indikten sonra çalıştırılır.
 */
const runAfterSheet = (fn: () => void) => setTimeout(fn, 260);

/**
 * Sayfa kapanırken içeriği boşalmasın: değer null'a döndüğünde kapanış
 * animasyonu boyunca son dolu değer çizilmeye devam eder.
 */
function useLast<T>(value: T | null | undefined): T | null {
  const last = useRef<T | null>(value ?? null);
  if (value != null) last.current = value;
  return value ?? last.current;
}

/* ---------- eylem menüsü ---------- */

export interface MessageMenuItem {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  danger?: boolean;
  onPress: () => void;
}

export interface MessageMenuProps {
  message: ChatMessage | null;
  items: MessageMenuItem[];
  /** Verilmezse tepki satırı çizilmez (üye mesajları kutusu, silinmiş mesaj). */
  onReact?: (emoji: string) => void;
  onClose: () => void;
}

/**
 * UZUN BASIŞ MENÜSÜ (üçüncü tur): alt sayfa değil, odağa alınmış mesaj.
 * Arka plan kararır (web'de bulanır); mesaj önizlemesi ortada yaylanarak
 * büyür, üstünde tepki hapı (emojiler sırayla zıplar), altında cam eylem
 * kartı durur. Giden mesajda sağa, gelende sola yaslanır. Hareketi azalt
 * açıkken geçişler anlıktır.
 */
export function MessageMenu({ message: liveMessage, items: liveItems, onReact: liveReact, onClose }: MessageMenuProps) {
  const [more, setMore] = useState(false);
  const reduceMotion = useReduceMotion();
  const { width } = useWindowDimensions();
  const message = useLast(liveMessage);
  const items = useLast(liveItems.length ? liveItems : null) ?? liveItems;
  const reactRef = useRef(liveReact);
  if (liveMessage) reactRef.current = liveReact;
  const onReact = reactRef.current;
  const mine = message?.reactions?.find((item) => item.mine)?.emoji ?? null;
  const summary = message ? messageSummary(message) : null;
  const own = Boolean(message?.sender.is_me);
  const visible = Boolean(liveMessage);

  const enter = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);
  useEffect(() => {
    if (visible) {
      setMounted(true);
      if (reduceMotion) enter.setValue(1);
      else {
        enter.setValue(0);
        Animated.spring(enter, { toValue: 1, ...spring.sheet, damping: 15, stiffness: 240 }).start();
      }
      return;
    }
    if (reduceMotion) {
      enter.setValue(0);
      setMounted(false);
      return;
    }
    Animated.timing(enter, { toValue: 0, duration: 160, easing: easing.accelerate, useNativeDriver: true }).start(() => setMounted(false));
  }, [enter, reduceMotion, visible]);

  const close = () => {
    setMore(false);
    onClose();
  };
  const react = (emoji: string) => {
    close();
    onReact?.(emoji);
  };
  const cardWidth = Math.min(300, width - layout.screenPadding * 2);
  const pop = (index: number, count: number) => {
    const start = 0.15 + (index / Math.max(1, count)) * 0.45;
    return { transform: [{ scale: enter.interpolate({ inputRange: [0, start, Math.min(1, start + 0.5), 1], outputRange: [0, 0, 1, 1], extrapolate: "clamp" }) }] };
  };
  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={close} statusBarTranslucent>
      <View style={styles.menuRoot}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.menuBackdrop, glassWeb, { opacity: enter }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityRole="button" accessibilityLabel="Menüyü kapat" />
        </Animated.View>
        <View style={styles.menuStage} pointerEvents="box-none">
          <Animated.View
            style={[
              styles.menuStack,
              own ? styles.stackMine : styles.stackTheirs,
              {
                opacity: enter.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1], extrapolate: "clamp" }),
                transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) }, { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }],
              },
            ]}
          >
            {onReact ? (
              more ? (
                <View style={[styles.reactCard, glassWeb, { width: cardWidth }]}>
                  <View style={styles.emojiGrid}>
                    {MORE_REACTIONS.map((emoji) => (
                      <Touchable key={emoji} feedback="chip" haptic="selection" onPress={() => react(emoji)} accessibilityRole="button" accessibilityLabel={`${emoji} tepkisi ver`} style={[styles.emojiCell, mine === emoji ? styles.emojiMine : null]}>
                        <Text style={styles.emoji} {...textScale.badge}>{emoji}</Text>
                      </Touchable>
                    ))}
                  </View>
                </View>
              ) : (
                <View style={[styles.reactPill, glassWeb]}>
                  {QUICK_REACTIONS.map((emoji, index) => (
                    <Animated.View key={emoji} style={pop(index, QUICK_REACTIONS.length + 1)}>
                      <Touchable feedback="chip" haptic="selection" onPress={() => react(emoji)} accessibilityRole="button" accessibilityLabel={mine === emoji ? `${emoji} tepkini kaldır` : `${emoji} tepkisi ver`} style={[styles.quickCell, mine === emoji ? styles.emojiMine : null]}>
                        <Text style={styles.emoji} {...textScale.badge}>{emoji}</Text>
                      </Touchable>
                    </Animated.View>
                  ))}
                  <Animated.View style={pop(QUICK_REACTIONS.length, QUICK_REACTIONS.length + 1)}>
                    <Touchable feedback="chip" haptic="selection" onPress={() => setMore(true)} accessibilityRole="button" accessibilityLabel="Başka tepki seç" style={[styles.quickCell, styles.quickMore]}>
                      <Ionicons name="add" size={20} color={colors.textSecondary} />
                    </Touchable>
                  </Animated.View>
                </View>
              )
            ) : null}

            {summary ? (
              <View style={[styles.menuBubble, own ? styles.menuBubbleMine : styles.menuBubbleTheirs]}>
                {own ? <LinearGradient pointerEvents="none" colors={[chatPalette.mineFill, chatPalette.mineFillEdge]} start={{ x: 1, y: 0.5 }} end={{ x: 0, y: 0.5 }} style={StyleSheet.absoluteFill} /> : null}
                {message && !own && message.sender.name ? <Text style={styles.menuName} numberOfLines={1} {...textScale.dense}>{message.sender.name}</Text> : null}
                <View style={styles.menuBubbleLine}>
                  {summary.icon ? <Ionicons name={summary.icon} size={14} color={own ? chatPalette.onMineSoft : colors.textSecondary} /> : null}
                  <Text style={[styles.menuBubbleText, own ? styles.menuBubbleTextMine : null]} numberOfLines={6} {...textScale.long}>{summary.text || "Mesaj"}</Text>
                </View>
              </View>
            ) : null}

            <View style={[styles.actionCard, glassWeb, { width: cardWidth }]}>
              {items.map((item, index) => (
                <Touchable
                  key={item.key}
                  feedback="row"
                  haptic="selection"
                  onPress={() => {
                    close();
                    runAfterSheet(item.onPress);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                  style={[styles.actionRow, index ? styles.actionDivided : null]}
                >
                  <Text style={[styles.actionLabel, item.danger ? styles.danger : null]} {...textScale.dense}>{item.label}</Text>
                  <Ionicons name={item.icon} size={20} color={item.danger ? colors.danger : colors.textSecondary} />
                </Touchable>
              ))}
            </View>
          </Animated.View>
        </View>
      </View>
    </Modal>
  );
}

/* ---------- genel eylem sayfası (sohbet menüsü) ---------- */

export function ActionMenu({ visible, title: liveTitle, items: liveItems, onClose }: { visible: boolean; title?: string; items: MessageMenuItem[]; onClose: () => void }) {
  const items = useLast(visible && liveItems.length ? liveItems : null) ?? liveItems;
  const title = useLast(visible ? liveTitle ?? null : null) ?? liveTitle;
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title} snap="content">
      <View style={styles.menu}>
        {items.map((item) => (
          <Touchable
            key={item.key}
            feedback="row"
            haptic="selection"
            onPress={() => {
              onClose();
              runAfterSheet(item.onPress);
            }}
            accessibilityRole="button"
            accessibilityLabel={item.label}
            style={styles.menuRow}
          >
            <Ionicons name={item.icon} size={20} color={item.danger ? colors.danger : colors.textSecondary} />
            <Text style={[styles.menuLabel, item.danger ? styles.danger : null]} {...textScale.dense}>{item.label}</Text>
          </Touchable>
        ))}
      </View>
    </BottomSheet>
  );
}

/* ---------- kişi satırı ---------- */

const PersonRow = memo(function PersonRow({ name, avatar, sub, trailing }: { name: string; avatar?: string | null; sub?: string | null; trailing?: string | null }) {
  return (
    <View style={styles.person}>
      <Avatar name={name} image={avatar} size={36} />
      <View style={styles.personBody}>
        <Text style={styles.personName} numberOfLines={1} {...textScale.dense}>{name}</Text>
        {sub ? <Text style={styles.personSub} numberOfLines={1} {...textScale.dense}>{sub}</Text> : null}
      </View>
      {trailing ? <Text style={styles.personTrailing} {...textScale.badge}>{trailing}</Text> : null}
    </View>
  );
});

/* ---------- tepki verenler ---------- */

export function ReactionsSheet({ message, viewerId, onClose, onRemoveMine }: { message: ChatMessage | null; viewerId: number | null | undefined; onClose: () => void; onRemoveMine: (message: ChatMessage) => void }) {
  const shown = useLast(message);
  const list = shown?.reactions ?? [];
  const mine = list.some((item) => item.mine);
  return (
    <BottomSheet
      visible={Boolean(message)}
      onClose={onClose}
      title="Tepkiler"
      snap="content"
      footer={mine && message ? <Button label="Tepkimi kaldır" variant="secondary" icon="close-circle-outline" onPress={() => onRemoveMine(message)} fullWidth /> : undefined}
    >
      <View style={styles.block}>
        {list.flatMap((reaction) =>
          reaction.users.map((user) => (
            <PersonRow key={`${reaction.emoji}-${user.user_id}`} name={Number(user.user_id) === Number(viewerId) ? "Sen" : user.name ?? "Üye"} trailing={reaction.emoji} />
          )),
        )}
        {!list.length ? <Text style={styles.hint} {...textScale.dense}>Bu mesaja henüz tepki verilmedi.</Text> : null}
      </View>
    </BottomSheet>
  );
}

/* ---------- mesaj bilgisi ---------- */

const stamp = (iso: string | null | undefined) => (iso ? `${dayLabel(iso)} ${clockTime(iso)}` : "");

export function MessageInfoSheet({ conversationId, message, onClose }: { conversationId: number; message: ChatMessage | null; onClose: () => void }) {
  const messageId = message?.id ?? 0;
  const query = useQuery({
    queryKey: ["chat", "message-info", conversationId, messageId] as const,
    queryFn: () => getMessageInfo(conversationId, messageId),
    enabled: messageId > 0,
    staleTime: 5_000,
    retry: false,
  });
  const info = query.data;
  return (
    <BottomSheet visible={Boolean(message)} onClose={onClose} title="Mesaj bilgisi" snap="half">
      <View style={styles.block}>
        {message ? <Text style={styles.hint} {...textScale.dense}>Gönderildi: {stamp(message.created_at)}</Text> : null}
        {query.isLoading ? (
          <SkeletonListRow count={3} avatar />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} variant="banner" />
        ) : info ? (
          <>
            <Text style={styles.section} {...textScale.badge}>OKUYANLAR · {info.read_by.length}</Text>
            {info.read_by.map((person) => <PersonRow key={person.user_id} name={person.name} avatar={person.avatar} sub={person.read_at ? `Son okuma: ${stamp(person.read_at)}` : null} />)}
            {!info.read_by.length ? <Text style={styles.hint} {...textScale.dense}>Henüz kimse okumadı.</Text> : null}
            {info.not_read.length ? (
              <>
                <Text style={styles.section} {...textScale.badge}>OKUMAYANLAR · {info.not_read.length}</Text>
                {info.not_read.map((person) => <PersonRow key={person.user_id} name={person.name} avatar={person.avatar} />)}
              </>
            ) : null}
          </>
        ) : null}
      </View>
    </BottomSheet>
  );
}

/* ---------- anket oyları ---------- */

export function VotersSheet({ message, participants, viewerId, onClose }: { message: ChatMessage | null; participants: ChatParticipant[]; viewerId: number | null | undefined; onClose: () => void }) {
  const poll = useLast(message)?.meta?.poll;
  const nameOf = (id: number) => (Number(id) === Number(viewerId) ? "Sen" : participants.find((p) => p.user_id === Number(id))?.name ?? `Üye #${id}`);
  return (
    <BottomSheet visible={Boolean(message && poll)} onClose={onClose} title="Anket oyları" snap="half">
      <View style={styles.block}>
        {poll ? <Text style={styles.pollQuestion} {...textScale.long}>{poll.question}</Text> : null}
        {(poll?.options ?? []).map((option) => {
          const voters = poll?.votes?.[option.id] ?? [];
          return (
            <View key={option.id} style={styles.pollOption}>
              <Text style={styles.section} {...textScale.badge}>{option.text} · {voters.length} oy</Text>
              {voters.length ? voters.map((id) => <PersonRow key={id} name={nameOf(id)} avatar={participants.find((p) => p.user_id === Number(id))?.avatar} />) : <Text style={styles.hint} {...textScale.dense}>Bu seçeneğe oy veren yok.</Text>}
            </View>
          );
        })}
      </View>
    </BottomSheet>
  );
}

/* ---------- ilet ---------- */

export function ForwardSheet({ visible, count, busy, onClose, onSend }: { visible: boolean; count: number; busy: boolean; onClose: () => void; onSend: (conversationIds: number[]) => void }) {
  const conversations = useConversations();
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<number[]>([]);
  const list = useMemo(
    () => filterChats(conversations.data?.conversations ?? [], "all", q).filter((item) => item.can_write !== false && item.type !== "admin" && !item.blocked_by_me),
    [conversations.data, q],
  );
  const close = () => {
    setPicked([]);
    setQ("");
    onClose();
  };
  const toggle = (id: number) => setPicked((current) => (current.includes(id) ? current.filter((x) => x !== id) : current.length >= 20 ? current : [...current, id]));
  return (
    <BottomSheet
      visible={visible}
      onClose={close}
      title={count > 1 ? `${count} mesajı ilet` : "Mesajı ilet"}
      snap="full"
      scrollable={false}
      footer={
        <Button
          label={picked.length ? `${picked.length} sohbete ilet` : "Sohbet seç"}
          icon="arrow-redo"
          onPress={() => {
            onSend(picked);
            setPicked([]);
            setQ("");
          }}
          disabled={!picked.length}
          loading={busy}
          fullWidth
        />
      }
    >
      <View style={styles.search}>
        <Input value={q} onChangeText={setQ} placeholder="Sohbet ara" variant="search" size="sm" leadingIcon="search" accessibilityLabel="İletilecek sohbeti ara" />
      </View>
      <FlatList
        data={list}
        keyExtractor={(item) => String(item.id)}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={12}
        renderItem={({ item }) => <ForwardRow conversation={item} picked={picked.includes(item.id)} onPress={toggle} />}
        ListEmptyComponent={conversations.isLoading ? <SkeletonListRow count={6} avatar /> : <EmptyState icon="chatbubbles-outline" title="Sohbet bulunamadı" body="Başka bir ad dene." />}
      />
    </BottomSheet>
  );
}

const ForwardRow = memo(function ForwardRow({ conversation, picked, onPress }: { conversation: ChatConversation; picked: boolean; onPress: (id: number) => void }) {
  return (
    <Touchable feedback="row" haptic="selection" onPress={() => onPress(conversation.id)} accessibilityRole="checkbox" accessibilityState={{ checked: picked }} accessibilityLabel={conversation.title} style={styles.forwardRow}>
      <ChatAvatar conversation={conversation} size={40} />
      <View style={styles.personBody}>
        <Text style={styles.personName} numberOfLines={1} {...textScale.dense}>{conversation.title}</Text>
        <Text style={styles.personSub} numberOfLines={1} {...textScale.dense}>{conversation.subtitle}</Text>
      </View>
      <Ionicons name={picked ? "checkmark-circle" : "ellipse-outline"} size={24} color={picked ? colors.brand : colors.textTertiary} />
    </Touchable>
  );
});

/* ---------- sohbet avatarı ---------- */

/**
 * Sohbetin avatarı (başlık, bilgi, iletme listesi): gelen kutusuyla aynı Gece
 * avatarı — grup / takım degrade karo, resmî sohbet mor degrade daire, kişi
 * baş harf ya da fotoğraf. `ring` imza degradesi halkayı açar.
 */
export const ChatAvatar = memo(function ChatAvatar({ conversation, size = 48, online, ring = false, dotRing }: { conversation: Pick<ChatConversation, "type" | "title" | "avatar" | "entity">; size?: number; online?: boolean; ring?: boolean; dotRing?: string }) {
  const image = conversation.avatar ?? conversation.entity?.avatar ?? null;
  return (
    <InboxAvatar
      type={conversation.type}
      title={conversation.title}
      image={image}
      owner={conversation.type === "management" && Boolean(conversation.entity)}
      online={online}
      ring={ring}
      size={Math.max(24, size - 6)}
      dotRing={dotRing}
    />
  );
});

const styles = StyleSheet.create({
  menuRoot: { flex: 1 },
  menuBackdrop: { backgroundColor: chatPalette.viewerChrome },
  menuStage: { flex: 1, justifyContent: "center", paddingHorizontal: layout.screenPadding },
  menuStack: { gap: space.md },
  stackMine: { alignItems: "flex-end" },
  stackTheirs: { alignItems: "flex-start" },
  reactPill: { ...elevate(3), flexDirection: "row", alignItems: "center", gap: space.xxs, padding: space.xs, borderRadius: radius.pill, backgroundColor: chatPalette.glassField, borderWidth: hairline, borderColor: chatPalette.glassLine },
  reactCard: { ...elevate(3), padding: space.sm, borderRadius: radius.xl, backgroundColor: chatPalette.glassField, borderWidth: hairline, borderColor: chatPalette.glassLine },
  menuBubble: { maxWidth: "88%", overflow: "hidden", paddingHorizontal: space.lg, paddingVertical: space.md, gap: space.xxs, borderRadius: radius.xl },
  menuBubbleMine: { backgroundColor: chatPalette.mineFill, borderBottomRightRadius: radius.xs - 3 },
  menuBubbleTheirs: { backgroundColor: chatPalette.bubbleTheirs, borderBottomLeftRadius: radius.xs - 3 },
  menuName: { ...type.labelSm, color: colors.brandAccent },
  menuBubbleLine: { flexDirection: "row", alignItems: "center", gap: space.xs },
  menuBubbleText: { ...type.bodyLg, color: chatPalette.bubbleText, flexShrink: 1 },
  menuBubbleTextMine: { color: chatPalette.onMine },
  actionCard: { ...elevate(3), overflow: "hidden", borderRadius: radius.xl, backgroundColor: chatPalette.glassField, borderWidth: hairline, borderColor: chatPalette.glassLine },
  actionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md, minHeight: 50, paddingHorizontal: space.lg },
  actionDivided: { borderTopWidth: hairline, borderTopColor: chatPalette.glassLine },
  actionLabel: { ...type.bodyLg, color: colors.textPrimary, flexShrink: 1 },
  preview: { flexDirection: "row", alignItems: "center", gap: space.xs, marginHorizontal: layout.screenPadding, marginBottom: space.sm, paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.md, backgroundColor: colors.surface2 },
  previewText: { ...type.bodySm, color: colors.textSecondary, flex: 1 },
  quick: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: layout.screenPadding, paddingBottom: space.sm },
  quickCell: { width: 42, height: 42, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  quickMore: { borderWidth: hairline, borderColor: colors.border },
  emojiGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: space.xs, paddingHorizontal: layout.screenPadding, paddingBottom: space.sm },
  emojiCell: { width: 48, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  emojiMine: { backgroundColor: chatPalette.goldDim },
  emoji: { fontSize: type.display.fontSize, lineHeight: type.display.lineHeight + space.xs, color: colors.textPrimary },
  menu: { paddingBottom: space.sm },
  menuRow: { flexDirection: "row", alignItems: "center", gap: space.xl, minHeight: 52, paddingHorizontal: layout.screenPadding + space.xs },
  menuLabel: { ...type.bodyLg, lineHeight: type.h2.lineHeight, color: colors.textPrimary },
  danger: { color: colors.danger },

  block: { paddingHorizontal: layout.screenPadding, paddingBottom: space.lg, gap: space.xs },
  section: { ...type.overline, color: colors.textTertiary, marginTop: space.md },
  hint: { ...type.bodySm, color: colors.textSecondary, paddingVertical: space.xs },
  person: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 48 },
  personBody: { flex: 1, minWidth: 0 },
  personName: { ...type.h3, color: colors.textPrimary },
  personSub: { ...type.caption, color: colors.textSecondary },
  personTrailing: { fontSize: type.h1.fontSize, lineHeight: type.h1.lineHeight + space.xs, color: colors.textPrimary },
  pollQuestion: { ...type.h3, color: colors.textPrimary },
  pollOption: { gap: space.xxs },

  search: { paddingHorizontal: layout.screenPadding, paddingBottom: space.sm },
  forwardRow: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 60, paddingHorizontal: layout.screenPadding },
});
