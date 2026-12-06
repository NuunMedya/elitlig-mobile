/**
 * SOHBET LİSTESİ SATIRLARI — sade tur.
 *
 *   (avatar)  Ad  etiket                                     14:05
 *             Ali: önizleme metni                  ● 3 sa     (3)
 *   ────────────────────────────────────────────────────────────────
 *
 *   · DÜZ SATIR: kart, çerçeve, şerit yok; satırlar arasında avatarın sağından
 *     başlayan ince çizgi. Tek yükseklik (76 px) — kişisel sohbet de üye mesajı
 *     da aynı satırdır, `getItemLayout` ölçmeden sanallaştırır.
 *   · DURUM DİLİ (renk yalnız bir şey söylediğinde):
 *       okunmamış → kalın ad ve önizleme, mor saat, mor sayaç
 *       yanıt bekleyen üye mesajı → altın nokta ve süre ("3 sa")
 *       sessiz → soluk satır, gri sayaç · sabit → küçük raptiye
 *     Üye mesajında ad yanında ince bir tür etiketi (Takım · Ankara) durur.
 *   · KAYDIRMA: sağa çek → okundu / okunmadı (daha uzağa sabitle), sola çek →
 *     arşivle (daha uzağa sessiz). Aynı eylemler uzun basma menüsündedir.
 *   · Yeni mesaj gelince satır bir kez hafifçe parlar; sayaç yaylanarak büyür.
 *
 * PERFORMANS: satırlar `memo`dur; yazıyor…, taslak ve çevrimiçi durumunu satır
 * KENDİ okur (`useSyncExternalStore`), bu olaylar listeyi yeniden çizmez.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { memo, useEffect, useMemo, useRef } from "react";
import { Animated, PanResponder, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { InboxAvatar } from "@/components/chat/AvatarArt";
import { TypingLine } from "@/components/chat/ChatHeader";
import { useOnline } from "@/components/chat/inboxPresence";
import { Ticks } from "@/components/chat/MessageBubble";
import { Skeleton, Touchable, fireHaptic } from "@/components/chat/kit";
import { useReduceMotion } from "@/components/ui";
import { useTypingNames } from "@/hooks/useChat";
import type { ChatConversation, ChatSearchHit, ChatUser } from "@/lib/api/chat";
import { useDraft } from "@/lib/chatDrafts";
import { colors, wa } from "@/lib/chatPalette";
import { chatPreview, isGroupChat, isUnread, lastActivity, listTime, messageSummary, tickStatus } from "@/lib/chatUtils";
import { awaitingLabel, isAwaiting } from "@/lib/memberInbox";
import { duration, easing, fonts, hairline, layout, palette, radius, space, spring, textScale, type } from "@/theme";

/** Her satır (sohbet, üye mesajı, arama sonucu, kişi) aynı yüksekliktedir. */
export const INBOX_ROW_HEIGHT = 76;
export const INBOX_MEMBER_ROW_HEIGHT = INBOX_ROW_HEIGHT;
export const INBOX_ARCHIVE_HEIGHT = 60;
export const INBOX_SECTION_HEIGHT = 40;
export const INBOX_NOTE_HEIGHT = 48;

/** Eski çağıranlar için korunur; satırlar artık düzdür. */
export type RowPosition = "single" | "first" | "middle" | "last";

const AVATAR = 52;
const AVATAR_BOX = AVATAR + 6;
const SWIPE_TRIGGER = 76;
/** Bu çekişten sonra ikinci eylem (sabitle / sessiz) seçilir. */
const SWIPE_FAR_AT = 168;
const SWIPE_NEAR_MAX = 120;
const SWIPE_MAX = 200;
const KIND_LABEL: Record<string, string> = { team: "Takım", player: "Oyuncu", member: "Üye", general: "Genel", staff: "Ekip" };
const lower = (value: string) => value.toLocaleLowerCase("tr-TR");

/** Degrade yönü: sağdan sola. */
const G_START = { x: 1, y: 0.5 } as const;
const G_END = { x: 0, y: 0.5 } as const;

/* --------------------------------- avatar --------------------------------- */

/* Avatar çizimi ayrı dosyada (`AvatarArt.tsx`): sohbet başlığı ve bilgi
   ekranı da aynı avatarı kullanır; burada geriye uyum için yeniden dışa açılır. */
export { InboxAvatar, type InboxAvatarProps } from "@/components/chat/AvatarArt";

/* ------------------------------ kaydırma kabuğu ------------------------------ */

export type SwipeAction = "archive" | "read" | "unread" | "pin" | "mute";

interface SwipeTile {
  key: SwipeAction;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}
interface SwipeSide extends SwipeTile {
  /** Daha uzağa çekince devreye giren ikinci eylem. */
  far?: SwipeTile;
}

interface SwipeShellProps {
  enabled: boolean;
  /** Sağa çekince (sol karo). */
  leftAction?: SwipeSide;
  /** Sola çekince (sağ karo). */
  rightAction?: SwipeSide;
  onAction: (key: SwipeAction) => void;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

function SwipeShell({ enabled, leftAction, rightAction, onAction, style, children }: SwipeShellProps) {
  const reduceMotion = useReduceMotion();
  const dx = useRef(new Animated.Value(0)).current;
  /** 0: eşik altı, 1: yakın eylem, 2: uzak eylem. */
  const level = useRef(0);
  const latest = useRef({ leftAction, rightAction, onAction, reduceMotion });
  latest.current = { leftAction, rightAction, onAction, reduceMotion };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => enabled && Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.8,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_e, g) => {
          const { leftAction: l, rightAction: r } = latest.current;
          let x = g.dx;
          if (x > 0 && !l) x = 0;
          if (x < 0 && !r) x = 0;
          const side = x > 0 ? l : r;
          const reach = side?.far ? SWIPE_MAX : SWIPE_NEAR_MAX;
          const sign = Math.sign(x);
          const abs = Math.abs(x);
          // Eşikten sonra direnç: çekiş yavaşlar.
          const eased = abs > SWIPE_TRIGGER ? SWIPE_TRIGGER + (abs - SWIPE_TRIGGER) * 0.55 : abs;
          dx.setValue(sign * Math.min(eased, reach));
          const nowLevel = abs > SWIPE_FAR_AT && side?.far ? 2 : abs > SWIPE_TRIGGER ? 1 : 0;
          if (nowLevel !== level.current) {
            level.current = nowLevel;
            if (nowLevel > 0) fireHaptic("light");
          }
        },
        onPanResponderRelease: (_e, g) => {
          const { leftAction: l, rightAction: r, onAction: run, reduceMotion: still } = latest.current;
          if (level.current > 0) {
            const side = g.dx > 0 ? l : r;
            const tile = level.current === 2 ? side?.far : side;
            if (tile) {
              fireHaptic("success");
              run(tile.key);
            }
          }
          level.current = 0;
          if (still) dx.setValue(0);
          else Animated.spring(dx, { toValue: 0, ...spring.slide }).start();
        },
        onPanResponderTerminate: () => {
          level.current = 0;
          Animated.spring(dx, { toValue: 0, ...spring.slide }).start();
        },
      }),
    [dx, enabled],
  );

  const leftReveal = dx.interpolate({ inputRange: [0, 24, SWIPE_TRIGGER], outputRange: [0, 0.4, 1], extrapolate: "clamp" });
  const rightReveal = dx.interpolate({ inputRange: [-SWIPE_TRIGGER, -24, 0], outputRange: [1, 0.4, 0], extrapolate: "clamp" });
  const leftIcon = dx.interpolate({ inputRange: [0, SWIPE_TRIGGER, SWIPE_MAX], outputRange: [0.6, 1, 1.15], extrapolate: "clamp" });
  const rightIcon = dx.interpolate({ inputRange: [-SWIPE_MAX, -SWIPE_TRIGGER, 0], outputRange: [1.15, 1, 0.6], extrapolate: "clamp" });
  /* Yakın / uzak eylem çapraz solar. */
  const leftNear = dx.interpolate({ inputRange: [SWIPE_FAR_AT - 24, SWIPE_FAR_AT], outputRange: [1, 0], extrapolate: "clamp" });
  const leftFar = dx.interpolate({ inputRange: [SWIPE_FAR_AT - 24, SWIPE_FAR_AT], outputRange: [0, 1], extrapolate: "clamp" });
  const rightNear = dx.interpolate({ inputRange: [-SWIPE_FAR_AT, -SWIPE_FAR_AT + 24], outputRange: [0, 1], extrapolate: "clamp" });
  const rightFar = dx.interpolate({ inputRange: [-SWIPE_FAR_AT, -SWIPE_FAR_AT + 24], outputRange: [1, 0], extrapolate: "clamp" });

  const tile = (action: SwipeTile, scale: Animated.AnimatedInterpolation<number>, opacity: Animated.AnimatedInterpolation<number> | number) => (
    <Animated.View style={[styles.swipeContent, StyleSheet.absoluteFillObject, styles.swipeCenter, { opacity, transform: [{ scale }] }]}>
      <Ionicons name={action.icon} size={20} color={colors.onDark} />
      <Text style={styles.swipeLabel} {...textScale.badge}>{action.label}</Text>
    </Animated.View>
  );

  return (
    <View style={style}>
      {leftAction ? (
        <Animated.View style={[styles.swipeLayer, styles.swipeLeft, { opacity: leftReveal }]} pointerEvents="none">
          <LinearGradient colors={colors.tileTones.cyan} start={G_END} end={G_START} style={StyleSheet.absoluteFill} />
          {leftAction.far ? <Animated.View style={[StyleSheet.absoluteFill, { opacity: leftFar }]}><LinearGradient colors={colors.gradientBrand} start={G_START} end={G_END} style={StyleSheet.absoluteFill} /></Animated.View> : null}
          <View style={styles.swipeSlot}>
            {tile(leftAction, leftIcon, leftAction.far ? leftNear : 1)}
            {leftAction.far ? tile(leftAction.far, leftIcon, leftFar) : null}
          </View>
        </Animated.View>
      ) : null}
      {rightAction ? (
        <Animated.View style={[styles.swipeLayer, styles.swipeRight, { opacity: rightReveal }]} pointerEvents="none">
          <LinearGradient colors={colors.tileTones.gold} start={G_START} end={G_END} style={StyleSheet.absoluteFill} />
          {rightAction.far ? <Animated.View style={[StyleSheet.absoluteFill, { opacity: rightFar }]}><LinearGradient colors={colors.tileTones.neutral} start={G_START} end={G_END} style={StyleSheet.absoluteFill} /></Animated.View> : null}
          <View style={styles.swipeSlot}>
            {tile(rightAction, rightIcon, rightAction.far ? rightNear : 1)}
            {rightAction.far ? tile(rightAction.far, rightIcon, rightFar) : null}
          </View>
        </Animated.View>
      ) : null}
      <Animated.View style={[styles.slide, { transform: [{ translateX: dx }] }]} {...(enabled ? responder.panHandlers : null)}>
        {children}
      </Animated.View>
    </View>
  );
}

/* ------------------------------ durum dili ------------------------------ */

/** Etiket rengi: üye mesajında tür tonu, kişisel sohbette sessiz gri. */
function kindTone(conversation: ChatConversation): string {
  const kind = conversation.entity?.kind ?? "member";
  if (kind === "team") return colors.info;
  if (kind === "player") return colors.win;
  return colors.brandAccent;
}

/** Yeni mesajda satır bir kez hafifçe parlar (hareket azaltmada yok). */
const NewFlash = memo(function NewFlash({ flashKey }: { flashKey: number }) {
  const reduceMotion = useReduceMotion();
  const flash = useRef(new Animated.Value(0)).current;
  const seen = useRef(flashKey);
  useEffect(() => {
    if (seen.current === flashKey) return;
    seen.current = flashKey;
    if (reduceMotion) return;
    flash.setValue(1);
    Animated.timing(flash, { toValue: 0, duration: duration.slow * 3, easing: easing.decelerate, useNativeDriver: true }).start();
  }, [flash, flashKey, reduceMotion]);
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: flash }]}>
      <LinearGradient colors={[colors.bg, colors.brandDim]} start={G_START} end={G_END} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
});

/** Sayaç: sayı artınca yaylanarak büyür. */
const PopBadge = memo(function PopBadge({ count, muted }: { count: number; muted: boolean }) {
  const reduceMotion = useReduceMotion();
  const pop = useRef(new Animated.Value(1)).current;
  const was = useRef(count);
  useEffect(() => {
    const prev = was.current;
    was.current = count;
    if (reduceMotion || count <= prev) return;
    pop.setValue(0.5);
    Animated.spring(pop, { toValue: 1, ...spring.pop, useNativeDriver: true }).start();
  }, [count, pop, reduceMotion]);
  const label = count > 99 ? "99+" : count;
  return (
    <Animated.View style={{ transform: [{ scale: pop }] }}>
      <View style={[styles.badge, muted ? styles.badgeMuted : styles.badgeLive]}>
        <Text style={[styles.badgeText, muted ? styles.badgeTextMuted : null]} {...textScale.badge}>{label}</Text>
      </View>
    </Animated.View>
  );
});

/* ------------------------------ sohbet satırı ------------------------------ */

export interface ConversationRowProps {
  conversation: ChatConversation;
  /** Yönetimin ortak gelen kutusundaki (üye mesajları) yazışma. */
  inbox: boolean;
  /** Oturumdaki kullanıcı: son mesajda bana @bahsedildi mi diye bakılır. */
  meId: number | null;
  onPress: (conversation: ChatConversation, inbox: boolean) => void;
  onLongPress: (conversation: ChatConversation, inbox: boolean) => void;
  /** Eski çağıranlar için; satırlar artık düzdür. */
  position?: RowPosition;
  /** Kaydırma eylemi (verilmezse satır kaydırılmaz). */
  onSwipe?: (conversation: ChatConversation, action: SwipeAction, inbox: boolean) => void;
}

export const ConversationRow = memo(function ConversationRow({ conversation, inbox, meId, onPress, onLongPress, onSwipe }: ConversationRowProps) {
  const draft = useDraft(inbox ? 0 : conversation.id);
  const typing = useTypingNames(inbox ? 0 : conversation.id).length > 0;
  const direct = conversation.type === "direct" && !inbox;
  const online = useOnline(direct ? conversation.other_user?.user_id : null);

  const unread = isUnread(conversation);
  const group = isGroupChat(conversation);
  const preview = chatPreview(conversation, { inbox });
  const last = conversation.last_message;
  const mineLast = Boolean(!inbox && last && last.sender.is_me && last.kind !== "system" && last.kind !== "call" && !last.deleted);
  // Birebirde tik "benim mesajım" demektir; "Sen:" öneki yalnız grupta kalır.
  const prefix = mineLast && !group ? "" : preview.prefix;
  const mentioned = Boolean(!inbox && meId && conversation.unread > 0 && last?.meta?.mentions?.includes(meId));
  const verified = !inbox && (conversation.type === "management" || conversation.type === "admin");
  const kind = inbox ? KIND_LABEL[conversation.entity?.kind ?? "member"] ?? "Üye" : conversation.type === "team" ? "Takım" : conversation.type === "group" ? "Grup" : null;
  const awaiting = inbox && isAwaiting(conversation);
  const activity = lastActivity(conversation);
  /* Ad yanındaki ince etiket: üye mesajında "Takım · Yenimahalle", direkte takım adı. */
  const tag = inbox
    ? [kind, conversation.member?.city].filter(Boolean).join(" · ")
    : conversation.other_user?.team_name && conversation.other_user.team_name !== conversation.title
      ? conversation.other_user.team_name
      : "";
  const tagColor = inbox ? kindTone(conversation) : colors.textTertiary;

  const state = (conversation.unread > 0 ? `, ${conversation.unread} okunmamış mesaj` : conversation.marked_unread ? ", okunmadı olarak işaretli" : "") + (awaiting ? `, ${awaitingLabel(conversation)}` : "");
  const summary = typing ? "yazıyor" : draft ? `Taslak: ${draft}` : `${preview.prefix}${preview.text}`;
  const swipeable = Boolean(onSwipe) && !inbox;
  /* Üye mesajı: yalnız "okundu" kaydırması (arşiv / sabit / sessiz kişisel sohbete özgü). */
  const inboxSwipe = Boolean(onSwipe) && inbox && unread;

  return (
    <SwipeShell
      enabled={swipeable || inboxSwipe}
      leftAction={
        inboxSwipe
          ? { key: "read", label: "Okundu", icon: "checkmark-done" }
          : swipeable
          ? {
              ...(unread ? { key: "read" as const, label: "Okundu", icon: "checkmark-done" as const } : { key: "unread" as const, label: "Okunmadı", icon: "mail-unread" as const }),
              far: conversation.archived ? undefined : { key: "pin", label: conversation.pinned ? "Çöz" : "Sabitle", icon: "pin" },
            }
          : undefined
      }
      rightAction={swipeable ? { key: "archive", label: conversation.archived ? "Çıkar" : "Arşivle", icon: "archive", far: { key: "mute", label: conversation.muted ? "Sesi aç" : "Sessiz", icon: conversation.muted ? "notifications" : "notifications-off" } } : undefined}
      onAction={(key) => onSwipe?.(conversation, key, inbox)}
    >
      <Touchable
        feedback="row"
        haptic="selection"
        onPress={() => onPress(conversation, inbox)}
        onLongPress={() => onLongPress(conversation, inbox)}
        delayLongPress={280}
        accessibilityRole="button"
        accessibilityLabel={`${conversation.title}${kind ? `, ${kind}` : ""}${state}. ${summary}`}
        accessibilityHint="Sohbet seçenekleri için basılı tut; okundu ya da arşiv için yana kaydır"
        style={[styles.row, conversation.muted ? styles.rowMuted : null]}
      >
        <NewFlash flashKey={activity} />
        <InboxAvatar
          type={conversation.type}
          title={conversation.title}
          image={conversation.avatar ?? conversation.entity?.avatar ?? null}
          seed={conversation.other_user?.user_id ?? conversation.entity?.id ?? conversation.id}
          owner={conversation.type === "management" && Boolean(conversation.entity)}
          online={online}
          dotRing={colors.bg}
          size={AVATAR}
        />
        <View style={styles.body}>
          <View style={styles.line}>
            <View style={styles.who}>
              <Text style={[styles.name, unread ? styles.nameUnread : null]} numberOfLines={1} {...textScale.dense}>{conversation.title}</Text>
              {verified ? <Ionicons name="checkmark-circle" size={15} color={colors.brandAccent} accessibilityLabel="Resmî sohbet" /> : null}
              {tag ? <Text style={[styles.tag, { color: tagColor }]} numberOfLines={1} {...textScale.dense}>{tag}</Text> : null}
            </View>
            <Text style={[styles.time, unread ? styles.timeUnread : null]} numberOfLines={1} {...textScale.badge}>{listTime(new Date(activity).toISOString())}</Text>
          </View>

          <View style={styles.line}>
            {typing ? (
              <TypingLine conversationId={conversation.id} group={group} fallback="" tone="row" />
            ) : draft ? (
              <Text style={styles.preview} numberOfLines={1} {...textScale.dense}>
                <Text style={styles.draft}>Taslak: </Text>
                {draft}
              </Text>
            ) : (
              <View style={styles.previewRow}>
                {mineLast ? <Ticks status={tickStatus(last)} size={15} color={wa.tickSent} /> : null}
                {preview.icon ? <Ionicons name={preview.icon} size={13} color={unread ? colors.brandAccent : colors.textTertiary} /> : null}
                <Text style={[styles.preview, preview.deleted ? styles.previewDeleted : null, unread ? styles.previewUnread : null]} numberOfLines={1} {...textScale.dense}>
                  {prefix ? <Text style={styles.previewWho}>{prefix}</Text> : null}
                  {preview.text}
                </Text>
              </View>
            )}
            <View style={styles.marks}>
              {awaiting ? (
                <View style={styles.await} accessibilityLabel={awaitingLabel(conversation)}>
                  <View style={styles.awaitDot} />
                  <Text style={styles.awaitText} numberOfLines={1} {...textScale.badge}>{awaitingLabel(conversation, { short: true }).replace("Bekliyor · ", "").replace("Bekliyor", "Bekliyor")}</Text>
                </View>
              ) : null}
              {mentioned ? (
                <View style={styles.mention} accessibilityLabel="Senden bahsedildi">
                  <Ionicons name="at" size={12} color={palette.textOnBrand} />
                </View>
              ) : null}
              {conversation.muted ? <Ionicons name="notifications-off" size={14} color={colors.textTertiary} /> : null}
              {conversation.pinned ? <Ionicons name="pin" size={13} color={colors.textTertiary} accessibilityLabel="Sabitlenmiş" /> : null}
              {conversation.unread > 0 ? (
                <PopBadge count={conversation.unread} muted={Boolean(conversation.muted)} />
              ) : conversation.marked_unread ? (
                <View style={styles.dot} />
              ) : null}
            </View>
          </View>
        </View>
        <View style={styles.divider} />
      </Touchable>
    </SwipeShell>
  );
});

/* ------------------------------ arama satırları ------------------------------ */

/** Eşleşen parçayı koyu yazar (Türkçe büyük / küçük harfe duyarsız). */
function Highlight({ text, needle }: { text: string; needle: string }) {
  const hay = lower(text);
  const key = lower(needle.trim());
  const at = key && hay.length === text.length ? hay.indexOf(key) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <Text style={styles.match}>{text.slice(at, at + key.length)}</Text>
      {text.slice(at + key.length)}
    </>
  );
}

/** Uzun mesajda eşleşmenin göründüğü yerden başlayan kesit. */
function excerpt(text: string, needle: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  const at = lower(flat).indexOf(lower(needle.trim()));
  return at > 28 ? `…${flat.slice(at - 18)}` : flat;
}

export const HitRow = memo(function HitRow({
  hit,
  conversation,
  query,
  onPress,
}: {
  hit: ChatSearchHit;
  /** Sonucun sohbeti (avatar için); listede yoksa türüne göre simge çizilir. */
  conversation?: ChatConversation;
  query: string;
  onPress: (hit: ChatSearchHit) => void;
  position?: RowPosition;
}) {
  const summary = messageSummary(hit);
  const title = conversation?.title ?? hit.conversation_title ?? "Sohbet";
  const who = hit.sender.is_me ? "Sen: " : hit.sender.name && isGroupChat(conversation ?? { type: hit.conversation_type ?? "direct" }) ? `${String(hit.sender.name).split(" ")[0]}: ` : "";
  return (
    <Touchable feedback="row" haptic="selection" onPress={() => onPress(hit)} accessibilityRole="button" accessibilityLabel={`${title}: ${summary.text}`} accessibilityHint="Sohbeti bu mesajda açar" style={styles.row}>
      <InboxAvatar
        type={conversation?.type ?? hit.conversation_type ?? "direct"}
        title={title}
        image={conversation?.avatar ?? conversation?.entity?.avatar ?? null}
        seed={conversation?.other_user?.user_id ?? hit.conversation_id}
        dotRing={colors.bg}
        size={AVATAR}
      />
      <View style={styles.body}>
        <View style={styles.line}>
          <View style={styles.who}>
            <Text style={styles.name} numberOfLines={1} {...textScale.dense}>{title}</Text>
          </View>
          <Text style={styles.time} numberOfLines={1} {...textScale.badge}>{listTime(hit.created_at)}</Text>
        </View>
        <View style={styles.line}>
          {summary.icon ? <Ionicons name={summary.icon} size={13} color={colors.textTertiary} /> : null}
          <Text style={styles.preview} numberOfLines={1} {...textScale.dense}>
            {who}
            <Highlight text={excerpt(summary.text, query)} needle={query} />
          </Text>
        </View>
      </View>
      <View style={styles.divider} />
    </Touchable>
  );
});

/** Arama ▸ Kişiler: henüz sohbeti olmayan rehber kişisi; dokununca sohbet açılır. */
export const PersonRow = memo(function PersonRow({ user, query, onPress }: { user: ChatUser; query: string; onPress: (user: ChatUser) => void; position?: RowPosition }) {
  const sub = user.team_name || user.subtitle || "";
  return (
    <Touchable feedback="row" haptic="selection" onPress={() => onPress(user)} accessibilityRole="button" accessibilityLabel={`${user.name}${sub ? `, ${sub}` : ""}`} accessibilityHint="Sohbet başlatır" style={styles.row}>
      <InboxAvatar type="person" title={user.name} image={user.avatar} seed={user.user_id} dotRing={colors.bg} size={AVATAR} />
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1} {...textScale.dense}>
          <Highlight text={user.name} needle={query} />
        </Text>
        {sub ? <Text style={styles.preview} numberOfLines={1} {...textScale.dense}>{sub}</Text> : null}
      </View>
      <View style={styles.startChip}>
        <Ionicons name="chatbubble-outline" size={14} color={colors.brandAccent} />
      </View>
      <View style={styles.divider} />
    </Touchable>
  );
});

/* ------------------------------ özel satırlar ------------------------------ */

/** Listenin en altında küçük, sessiz bir satır: arşivlenmiş sohbetler. */
export const ArchiveRow = memo(function ArchiveRow({ count, unread, onPress }: { count: number; unread: number; onPress: () => void }) {
  return (
    <Touchable feedback="row" haptic="selection" onPress={onPress} accessibilityRole="button" accessibilityLabel={`Arşivlenmiş sohbetler, ${count} sohbet${unread ? `, ${unread} okunmamış` : ""}`} style={styles.archive}>
      <Ionicons name="archive-outline" size={18} color={colors.textTertiary} />
      <Text style={styles.archiveLabel} numberOfLines={1} {...textScale.dense}>Arşivlenmiş sohbetler</Text>
      <Text style={styles.archiveCount} {...textScale.badge}>{count}</Text>
      <Ionicons name="chevron-forward" size={15} color={colors.textTertiary} />
    </Touchable>
  );
});

export const InboxSection = memo(function InboxSection({ title, count }: { title: string; count?: number; icon?: keyof typeof Ionicons.glyphMap }) {
  return (
    <View style={styles.section} accessibilityRole="header">
      <Text style={styles.sectionText} numberOfLines={1} {...textScale.badge}>{title}</Text>
      {count ? <Text style={styles.sectionCount} {...textScale.badge}>{count}</Text> : null}
    </View>
  );
});

export const InboxNote = memo(function InboxNote({ text }: { text: string }) {
  return (
    <View style={styles.note}>
      <Text style={styles.noteText} numberOfLines={1} {...textScale.dense}>{text}</Text>
    </View>
  );
});

/* --------------------------------- iskelet --------------------------------- */

const SKELETON_WIDTHS: [`${number}%`, `${number}%`][] = [["46%", "78%"], ["58%", "62%"], ["38%", "84%"], ["52%", "56%"], ["44%", "72%"], ["62%", "66%"], ["40%", "80%"], ["50%", "60%"], ["48%", "70%"]];

/** Gerçek satırın geometrisi: daire, iki satır, sağda saat. */
export const InboxSkeleton = memo(function InboxSkeleton({ count = 9 }: { count?: number }) {
  return (
    <View accessibilityLabel="Sohbetler yükleniyor" accessibilityRole="progressbar">
      {SKELETON_WIDTHS.slice(0, count).map(([name, preview], index) => (
        <View key={index} style={styles.row}>
          <Skeleton width={AVATAR} height={AVATAR} radius="pill" />
          <View style={styles.body}>
            <View style={styles.line}>
              <View style={styles.who}><Skeleton width={name} height={13} /></View>
              <Skeleton width={32} height={9} />
            </View>
            <Skeleton width={preview} height={11} />
          </View>
        </View>
      ))}
    </View>
  );
});

const DIVIDER_LEFT = layout.screenPadding + AVATAR + space.md;

const styles = StyleSheet.create({
  row: { height: INBOX_ROW_HEIGHT, flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: layout.screenPadding, backgroundColor: colors.bg },
  divider: { position: "absolute", bottom: 0, left: DIVIDER_LEFT, right: 0, height: hairline, backgroundColor: colors.border },
  rowMuted: { opacity: 0.6 },
  body: { flex: 1, minWidth: 0, alignSelf: "stretch", justifyContent: "center", gap: space.xxs + 1 },
  line: { flexDirection: "row", alignItems: "center", gap: space.sm },
  who: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: space.xs + 1 },
  name: { ...type.h3, fontFamily: fonts.semibold, color: colors.textPrimary, flexShrink: 1 },
  nameUnread: { fontFamily: fonts.heading },
  tag: { ...type.caption, flexShrink: 4 },
  time: { ...type.numSm, color: wa.listMeta },
  timeUnread: { color: wa.unreadTime, fontFamily: fonts.bold },

  previewRow: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: space.xs },
  preview: { ...type.body, color: wa.listMeta, flex: 1 },
  previewWho: { fontFamily: fonts.medium, color: colors.textSecondary },
  previewUnread: { color: colors.textPrimary, fontFamily: fonts.medium },
  previewDeleted: { fontStyle: "italic" },
  draft: { color: colors.danger, fontFamily: fonts.semibold },
  match: { color: colors.brandAccent, fontFamily: fonts.semibold },

  marks: { flexDirection: "row", alignItems: "center", gap: space.s + 1, flexShrink: 0 },
  await: { flexDirection: "row", alignItems: "center", gap: space.xs },
  awaitDot: { width: 7, height: 7, borderRadius: radius.pill, backgroundColor: colors.warn },
  awaitText: { ...type.numSmStrong, color: colors.warn },
  mention: { width: 20, height: 20, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.live },
  badge: { minWidth: 22, height: 22, paddingHorizontal: space.s, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  badgeLive: { backgroundColor: colors.brand },
  badgeMuted: { backgroundColor: wa.badgeMuted },
  badgeText: { ...type.numSmStrong, color: palette.textOnBrand },
  badgeTextMuted: { color: wa.onBadgeMuted },
  dot: { width: 10, height: 10, borderRadius: radius.pill, backgroundColor: colors.brand },

  /* Kaydırma karoları: satırın altında. */
  swipeLayer: { ...StyleSheet.absoluteFillObject, flexDirection: "row", alignItems: "center", paddingHorizontal: space.xl },
  swipeLeft: { justifyContent: "flex-start" },
  swipeRight: { justifyContent: "flex-end" },
  swipeContent: { alignItems: "center", gap: space.xxs },
  swipeSlot: { width: 76, height: 56 },
  swipeCenter: { justifyContent: "center" },
  swipeLabel: { ...type.micro, color: colors.onDark },
  slide: { backgroundColor: colors.bg },

  startChip: { width: 32, height: 32, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.brandDim },

  archive: { height: INBOX_ARCHIVE_HEIGHT, flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: layout.screenPadding },
  archiveLabel: { ...type.label, color: colors.textSecondary, flex: 1 },
  archiveCount: { ...type.numSmStrong, color: colors.textTertiary },

  section: { height: INBOX_SECTION_HEIGHT, flexDirection: "row", alignItems: "flex-end", gap: space.s, paddingHorizontal: layout.screenPadding, paddingBottom: space.xs },
  sectionText: { ...type.overline, color: colors.textTertiary },
  sectionCount: { ...type.numSmStrong, color: colors.textTertiary },
  note: { height: INBOX_NOTE_HEIGHT, justifyContent: "center", paddingHorizontal: layout.screenPadding },
  noteText: { ...type.bodySm, color: colors.textSecondary },
});
