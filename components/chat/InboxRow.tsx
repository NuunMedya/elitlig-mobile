/**
 * SOHBET LİSTESİ SATIRLARI — Gece teması (ikinci tur).
 *
 *   ┌──────────────────────────────────────────────────────────┐  ← tek kart
 *   │ (◯ halka)  Ad  ✓ [TAKIM]                          14:05 │     (satırlar arasında
 *   │  avatar    tik  Ali: fotoğraf          @  🔇  📌  (3)    │      girintili ayraç)
 *   ├──────────── ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─┤
 *
 *   · KART: liste tek bir yüzey kartıdır (radius xl). İlk satır üst, son satır
 *     alt köşeleri yuvarlar (`position`); arada `dividers.inset` gibi avatarın
 *     sağından başlayan ince çizgi. Sanal liste bozulmasın diye kart, satırların
 *     kendi zeminiyle çizilir — FlatList'i saran bir kutu yoktur.
 *   · AVATAR: 50 px. Okunmamış sohbette avatarın çevresinde İMZA DEGRADESİ
 *     (mor→camgöbeği) halka; çevrimiçi kişide sağ altta nane nokta.
 *     Grup / takım avatarı degrade ikon karosu, resmî sohbet mor degrade daire.
 *   · SAYAÇ: okunmamış sayısı mor degrade (gradientBrand) hap + hafif parıltı;
 *     sessiz sohbette düz gri. Okunmamış satırda ad kalın, saat mor.
 *   · KAYDIRMA (Swipe actions): satır sağa çekilince altından "Okundu /
 *     Okunmadı" (camgöbeği), sola çekilince "Arşivle" (altın) eylem karosu
 *     belirir; eşik geçilip bırakılırsa eylem çalışır, satır yaylanarak yerine
 *     döner. `react-native-gesture-handler` kurulu olmadığı için RN'in
 *     `PanResponder`ı kullanılır; dikey kaydırmayı çalmasın diye yalnız belirgin
 *     yatay hareket yakalanır. Aynı eylemler uzun basma menüsünde de vardır.
 *
 * ÖLÇÜ SABİTTİR: her sohbet / arama / kişi satırı 72 px'tir; liste
 * `getItemLayout` ile ölçmeden sanallaştırılır.
 *
 * PERFORMANS: satırlar `memo`dur ve yalnız kendi sohbet nesnesi değişince
 * çizilir. Yazıyor…, taslak ve çevrimiçi durumunu satır KENDİ okur
 * (`useSyncExternalStore`); bu olaylar listeyi yeniden çizmez.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { memo, useEffect, useMemo, useRef } from "react";
import { Animated, PanResponder, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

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
import { awaitingLabel, isAwaiting, memberLine } from "@/lib/memberInbox";
import { duration, easing, fonts, glowStyle, hairline, layout, palette, radius, space, spring, textScale, type } from "@/theme";

/** Sohbet, mesaj sonucu ve kişi satırının yüksekliği. */
export const INBOX_ROW_HEIGHT = 72;
/** Üye mesajı satırı üç satırlıdır (ad · saat / rol · kişi · il / son mesaj). */
export const INBOX_MEMBER_ROW_HEIGHT = 88;
export const INBOX_ARCHIVE_HEIGHT = 64;
export const INBOX_SECTION_HEIGHT = 40;
export const INBOX_NOTE_HEIGHT = 48;

/** Kart içindeki konum: köşe yuvarlaması ve ayraç buna göre çizilir. */
export type RowPosition = "single" | "first" | "middle" | "last";

const AVATAR = 50;
const AVATAR_BOX = 56;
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

const roundFor = (position: RowPosition) =>
  position === "single" ? styles.cardSingle : position === "first" ? styles.cardFirst : position === "last" ? styles.cardLast : null;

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
    <View style={[styles.shell, style]}>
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

/**
 * Satırın DURUM rengi (sırayı değiştirmez, yalnız boyar):
 *   awaiting → turuncu (yanıt bekleyen üye mesajı) · unread → mor (okunmamış).
 * Sessize alınmış satır soluklaşır; grup / takım / yönetim ince etiket tonu alır.
 */
type RowTone = "awaiting" | "unread" | null;

/** Etiket tonu: sohbet türüne göre ince renk. */
function kindTone(conversation: ChatConversation, inbox: boolean): { fg: string; bg: string } {
  const kind = inbox ? conversation.entity?.kind ?? "member" : conversation.type;
  if (kind === "team") return { fg: colors.info, bg: colors.infoDim };
  if (kind === "group" || kind === "player") return { fg: colors.win, bg: colors.winDim };
  return { fg: colors.brandAccent, bg: colors.brandDim };
}

/** Durum zemini: ton değişince yumuşakça belirir; yeni mesajda bir kez parlar. */
const ToneWash = memo(function ToneWash({ tone, flashKey }: { tone: RowTone; flashKey: number }) {
  const reduceMotion = useReduceMotion();
  const level = useRef(new Animated.Value(tone ? 1 : 0)).current;
  const flash = useRef(new Animated.Value(0)).current;
  const seen = useRef(flashKey);
  useEffect(() => {
    if (reduceMotion) {
      level.setValue(tone ? 1 : 0);
      return;
    }
    Animated.timing(level, { toValue: tone ? 1 : 0, duration: duration.medium, easing: easing.decelerate, useNativeDriver: true }).start();
  }, [level, reduceMotion, tone]);
  useEffect(() => {
    if (seen.current === flashKey) return;
    seen.current = flashKey;
    if (reduceMotion) return;
    flash.setValue(1);
    Animated.timing(flash, { toValue: 0, duration: duration.slow * 2, easing: easing.decelerate, useNativeDriver: true }).start();
  }, [flash, flashKey, reduceMotion]);
  const wash = tone === "awaiting" ? colors.warnDim : colors.brandDim;
  return (
    <>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: wash, opacity: Animated.multiply(level, 0.55) }]} />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.brandDim, opacity: flash }]} />
      <Animated.View pointerEvents="none" style={[styles.toneStrip, { backgroundColor: tone === "awaiting" ? colors.warn : colors.brand, opacity: level, transform: [{ scaleY: level }] }]} />
    </>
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
      {muted ? (
        <View style={[styles.badge, styles.badgeMuted]}>
          <Text style={[styles.badgeText, styles.badgeTextMuted]} {...textScale.badge}>{label}</Text>
        </View>
      ) : (
        <View style={[styles.badge, glowStyle(colors.glow, 1)]}>
          <LinearGradient colors={colors.gradientBrand} start={G_START} end={G_END} style={[StyleSheet.absoluteFill, styles.badgeFill]} />
          <Text style={styles.badgeText} {...textScale.badge}>{label}</Text>
        </View>
      )}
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
  /** Kart içindeki konum (varsayılan tek satır). */
  position?: RowPosition;
  /** Kaydırma eylemi (verilmezse satır kaydırılmaz). */
  onSwipe?: (conversation: ChatConversation, action: SwipeAction, inbox: boolean) => void;
}

export const ConversationRow = memo(function ConversationRow({ conversation, inbox, meId, onPress, onLongPress, position = "single", onSwipe }: ConversationRowProps) {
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
  const kindColors = kindTone(conversation, inbox);
  // Üye mesajı: gönderen kartından kişi / takım · il (rol rozette yazar).
  const memberAside = inbox ? memberLine(conversation).split(" · ").slice(1).join(" · ") : "";
  const awaiting = inbox && isAwaiting(conversation);
  const tone: RowTone = awaiting ? "awaiting" : unread && !conversation.muted ? "unread" : null;
  const activity = lastActivity(conversation);
  const aside = inbox
    ? memberAside || (conversation.subtitle ?? "").replace(/^(Takım|Oyuncu|Üye)\s*·\s*/, "")
    : conversation.other_user?.team_name && conversation.other_user.team_name !== conversation.title
      ? conversation.other_user.team_name
      : "";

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
      style={[styles.cardRow, roundFor(position)]}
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
        style={[styles.row, inbox ? styles.rowMember : null, styles.rowSurface, conversation.muted ? styles.rowMuted : null, roundFor(position)]}
      >
        <ToneWash tone={tone} flashKey={activity} />
        <InboxAvatar
          type={conversation.type}
          title={conversation.title}
          image={conversation.avatar ?? conversation.entity?.avatar ?? null}
          seed={conversation.other_user?.user_id ?? conversation.entity?.id ?? conversation.id}
          owner={conversation.type === "management" && Boolean(conversation.entity)}
          online={online}
          ring={unread && !conversation.muted}
        />
        <View style={styles.body}>
          <View style={styles.line}>
            <View style={styles.who}>
              <Text style={[styles.name, unread ? styles.nameUnread : null]} numberOfLines={1} {...textScale.dense}>{conversation.title}</Text>
              {verified ? <Ionicons name="checkmark-circle" size={15} color={colors.brandAccent} accessibilityLabel="Resmî sohbet" /> : null}
              {!inbox && kind ? (
                <View style={[styles.kind, { backgroundColor: kindColors.bg }]}>
                  <Text style={[styles.kindText, { color: kindColors.fg }]} numberOfLines={1} {...textScale.badge}>{kind.toLocaleUpperCase("tr-TR")}</Text>
                </View>
              ) : null}
              {!inbox && aside ? <Text style={styles.aside} numberOfLines={1} {...textScale.dense}>{aside}</Text> : null}
            </View>
            <Text style={[styles.time, unread ? styles.timeUnread : null]} numberOfLines={1} {...textScale.badge}>{listTime(new Date(activity).toISOString())}</Text>
          </View>

          {/* Üye mesajı: rol rozeti ve kişi / takım · il kendi satırında; ad ve
              saat üst satırda sıkışmadan durur. */}
          {inbox && (kind || aside) ? (
            <View style={styles.line}>
              {kind ? (
                <View style={[styles.kind, { backgroundColor: kindColors.bg }]}>
                  <Text style={[styles.kindText, { color: kindColors.fg }]} numberOfLines={1} {...textScale.badge}>{kind.toLocaleUpperCase("tr-TR")}</Text>
                </View>
              ) : null}
              {aside ? <Text style={[styles.aside, styles.asideWide]} numberOfLines={1} {...textScale.dense}>{aside}</Text> : null}
            </View>
          ) : null}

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
                {preview.icon ? (
                  <View style={styles.previewIcon}>
                    <Ionicons name={preview.icon} size={11} color={colors.brandAccent} />
                  </View>
                ) : null}
                <Text style={[styles.preview, preview.deleted ? styles.previewDeleted : null, unread ? styles.previewUnread : null]} numberOfLines={1} {...textScale.dense}>
                  {prefix ? <Text style={styles.previewWho}>{prefix}</Text> : null}
                  {preview.text}
                </Text>
              </View>
            )}
            <View style={styles.marks}>
              {awaiting ? (
                <View style={styles.await}>
                  <Ionicons name="time-outline" size={11} color={colors.warn} />
                  <Text style={styles.awaitText} numberOfLines={1} {...textScale.badge}>{awaitingLabel(conversation, { short: true }).toLocaleUpperCase("tr-TR")}</Text>
                </View>
              ) : null}
              {mentioned ? (
                <View style={styles.mention} accessibilityLabel="Senden bahsedildi">
                  <Ionicons name="at" size={12} color={palette.textOnBrand} />
                </View>
              ) : null}
              {conversation.muted ? <Ionicons name="notifications-off" size={14} color={colors.textTertiary} /> : null}
              {conversation.pinned ? <Ionicons name="pin" size={14} color={colors.brandAccent} accessibilityLabel="Sabitlenmiş" /> : null}
              {conversation.unread > 0 ? (
                <PopBadge count={conversation.unread} muted={Boolean(conversation.muted)} />
              ) : conversation.marked_unread ? (
                <View style={styles.dot} />
              ) : null}
            </View>
          </View>
        </View>
        {position === "middle" || position === "last" ? <View style={styles.divider} /> : null}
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
  position = "single",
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
    <View style={[styles.cardRow, roundFor(position)]}>
      <Touchable feedback="row" haptic="selection" onPress={() => onPress(hit)} accessibilityRole="button" accessibilityLabel={`${title}: ${summary.text}`} accessibilityHint="Sohbeti bu mesajda açar" style={[styles.row, styles.rowSurface, roundFor(position)]}>
        <InboxAvatar
          type={conversation?.type ?? hit.conversation_type ?? "direct"}
          title={title}
          image={conversation?.avatar ?? conversation?.entity?.avatar ?? null}
          seed={conversation?.other_user?.user_id ?? hit.conversation_id}
        />
        <View style={styles.body}>
          <View style={styles.line}>
            <View style={styles.who}>
              <Text style={styles.name} numberOfLines={1} {...textScale.dense}>{title}</Text>
            </View>
            <Text style={styles.time} numberOfLines={1} {...textScale.badge}>{listTime(hit.created_at)}</Text>
          </View>
          <View style={styles.line}>
            {summary.icon ? (
              <View style={styles.previewIcon}>
                <Ionicons name={summary.icon} size={11} color={colors.brandAccent} />
              </View>
            ) : null}
            <Text style={styles.preview} numberOfLines={1} {...textScale.dense}>
              {who}
              <Highlight text={excerpt(summary.text, query)} needle={query} />
            </Text>
          </View>
        </View>
        {position === "middle" || position === "last" ? <View style={styles.divider} /> : null}
      </Touchable>
    </View>
  );
});

/** Arama ▸ Kişiler: henüz sohbeti olmayan rehber kişisi; dokununca sohbet açılır. */
export const PersonRow = memo(function PersonRow({ user, query, onPress, position = "single" }: { user: ChatUser; query: string; onPress: (user: ChatUser) => void; position?: RowPosition }) {
  const sub = user.team_name || user.subtitle || "";
  return (
    <View style={[styles.cardRow, roundFor(position)]}>
      <Touchable feedback="row" haptic="selection" onPress={() => onPress(user)} accessibilityRole="button" accessibilityLabel={`${user.name}${sub ? `, ${sub}` : ""}`} accessibilityHint="Sohbet başlatır" style={[styles.row, styles.rowSurface, roundFor(position)]}>
        <InboxAvatar type="person" title={user.name} image={user.avatar} seed={user.user_id} />
        <View style={styles.body}>
          <View style={styles.line}>
            <Text style={styles.name} numberOfLines={1} {...textScale.dense}>
              <Highlight text={user.name} needle={query} />
            </Text>
          </View>
          {sub ? (
            <View style={styles.line}>
              <Text style={styles.preview} numberOfLines={1} {...textScale.dense}>{sub}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.startChip}>
          <Ionicons name="chatbubble-outline" size={14} color={colors.brandAccent} />
        </View>
        {position === "middle" || position === "last" ? <View style={styles.divider} /> : null}
      </Touchable>
    </View>
  );
});

/* ------------------------------ özel satırlar ------------------------------ */

export const ArchiveRow = memo(function ArchiveRow({ count, unread, onPress }: { count: number; unread: number; onPress: () => void }) {
  return (
    <View style={styles.archiveWrap}>
      <Touchable feedback="card" haptic="selection" onPress={onPress} accessibilityRole="button" accessibilityLabel={`Arşivlenmiş sohbetler, ${count} sohbet${unread ? `, ${unread} okunmamış` : ""}`} style={styles.archive}>
        <View style={styles.archiveIcon}>
          <Ionicons name="archive" size={17} color={colors.brandAccent} />
        </View>
        <View style={styles.archiveBody}>
          <Text style={styles.archiveLabel} numberOfLines={1} {...textScale.dense}>Arşivlenmiş</Text>
          <Text style={styles.archiveMeta} numberOfLines={1} {...textScale.dense}>{unread ? `${unread} okunmamış sohbet` : `${count} sohbet saklanıyor`}</Text>
        </View>
        <Text style={styles.archiveCount} {...textScale.badge}>{count}</Text>
        <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
      </Touchable>
    </View>
  );
});

/**
 * Sohbetlerim listesinin başında: üyelerden gelen okunmamış / yanıt bekleyen
 * yazışmalar için göze çarpan satır (arşiv satırıyla aynı yükseklik).
 */
export const MemberInboxRow = memo(function MemberInboxRow({ unread, awaiting, onPress }: { unread: number; awaiting: number; onPress: () => void }) {
  const meta = [unread ? `${unread} okunmamış` : null, awaiting ? `${awaiting} yanıt bekliyor` : null].filter(Boolean).join(" · ");
  return (
    <View style={styles.archiveWrap}>
      <Touchable feedback="card" haptic="selection" onPress={onPress} accessibilityRole="button" accessibilityLabel={`Üye mesajları, ${meta}`} style={[styles.archive, styles.memberHot]}>
        <View style={[styles.archiveIcon, styles.memberIcon]}>
          <Ionicons name="file-tray-full" size={17} color={palette.textOnBrand} />
        </View>
        <View style={styles.archiveBody}>
          <Text style={styles.archiveLabel} numberOfLines={1} {...textScale.dense}>Üye mesajları</Text>
          <Text style={[styles.archiveMeta, styles.memberMeta]} numberOfLines={1} {...textScale.dense}>{meta}</Text>
        </View>
        {unread ? <Text style={styles.archiveCount} {...textScale.badge}>{unread > 99 ? "99+" : unread}</Text> : null}
        <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
      </Touchable>
    </View>
  );
});

export const InboxSection = memo(function InboxSection({ title, count, icon }: { title: string; count?: number; icon?: keyof typeof Ionicons.glyphMap }) {
  return (
    <View style={styles.section} accessibilityRole="header">
      {icon ? <Ionicons name={icon} size={13} color={colors.brandAccent} /> : <View style={styles.sectionMark} />}
      <Text style={styles.sectionText} numberOfLines={1} {...textScale.badge}>{title}</Text>
      {count ? (
        <View style={styles.sectionCountPill}>
          <Text style={styles.sectionCount} {...textScale.badge}>{count}</Text>
        </View>
      ) : null}
    </View>
  );
});

export const InboxNote = memo(function InboxNote({ text }: { text: string }) {
  return (
    <View style={styles.note}>
      <Ionicons name="sparkles-outline" size={14} color={colors.brandAccent} />
      <Text style={styles.noteText} numberOfLines={1} {...textScale.dense}>{text}</Text>
    </View>
  );
});

/* ------------------------------ hızlı erişim ------------------------------ */

export const QUICK_RAIL_HEIGHT = 112;

const RailItem = memo(function RailItem({ conversation, onPress }: { conversation: ChatConversation; onPress: (conversation: ChatConversation, inbox: boolean) => void }) {
  const online = useOnline(conversation.type === "direct" ? conversation.other_user?.user_id : null);
  const unread = isUnread(conversation);
  const first = conversation.type === "direct" ? conversation.title.split(" ")[0] : conversation.title;
  return (
    <Touchable
      feedback="chip"
      haptic="selection"
      onPress={() => onPress(conversation, false)}
      accessibilityRole="button"
      accessibilityLabel={`${conversation.title}${conversation.unread ? `, ${conversation.unread} okunmamış` : ""}${online ? ", çevrimiçi" : ""}`}
      style={styles.railItem}
    >
      <View>
        <InboxAvatar type={conversation.type} title={conversation.title} image={conversation.avatar ?? null} online={online} ring={unread} size={52} />
        {conversation.unread > 0 ? (
          <View style={[styles.railBadge, conversation.muted ? styles.badgeMuted : null]}>
            {conversation.muted ? null : <LinearGradient colors={colors.gradientBrand} start={G_START} end={G_END} style={[StyleSheet.absoluteFill, styles.badgeFill]} />}
            <Text style={[styles.railBadgeText, conversation.muted ? styles.badgeTextMuted : null]} {...textScale.badge}>{conversation.unread > 99 ? "99+" : conversation.unread}</Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.railName, unread ? styles.railNameUnread : null]} numberOfLines={1} {...textScale.badge}>{first}</Text>
    </Touchable>
  );
});

/**
 * Hızlı erişim şeridi: sabitlenenler ve son konuşulanlar büyük, halkalı
 * avatarlar olarak yatay dizilir (okunmamışta imza halkası, çevrimiçide nokta).
 * Başlık satırı toplam okunmamış sayısını söyler.
 */
export const QuickRail = memo(function QuickRail({ items, unread, onPress }: { items: ChatConversation[]; unread: number; onPress: (conversation: ChatConversation, inbox: boolean) => void }) {
  return (
    <View style={styles.rail}>
      <View style={styles.railHead}>
        <View style={styles.sectionMark} />
        <Text style={styles.sectionText} numberOfLines={1} {...textScale.badge}>HIZLI ERİŞİM</Text>
        <View style={styles.railSpacer} />
        {unread > 0 ? (
          <Text style={styles.railUnread} {...textScale.badge}>
            <Text style={styles.railUnreadNum}>{unread}</Text> okunmamış mesaj
          </Text>
        ) : (
          <Text style={styles.railUnread} {...textScale.badge}>Hepsi okundu</Text>
        )}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.railTrack}>
        {items.map((conversation) => (
          <RailItem key={conversation.id} conversation={conversation} onPress={onPress} />
        ))}
      </ScrollView>
    </View>
  );
});

/* --------------------------------- iskelet --------------------------------- */

const SKELETON_WIDTHS: [`${number}%`, `${number}%`][] = [["46%", "78%"], ["58%", "62%"], ["38%", "84%"], ["52%", "56%"], ["44%", "72%"], ["62%", "66%"], ["40%", "80%"], ["50%", "60%"]];

/** Gerçek satırın geometrisi: tek kart, halkalı daire, iki satır, sağda saat. */
export const InboxSkeleton = memo(function InboxSkeleton({ count = 8 }: { count?: number }) {
  const widths = SKELETON_WIDTHS.slice(0, count);
  return (
    <View accessibilityLabel="Sohbetler yükleniyor" accessibilityRole="progressbar">
      {widths.map(([name, preview], index) => {
        const position: RowPosition = widths.length === 1 ? "single" : index === 0 ? "first" : index === widths.length - 1 ? "last" : "middle";
        return (
          <View key={index} style={[styles.cardRow, roundFor(position)]}>
            <View style={[styles.row, styles.rowSurface, roundFor(position)]}>
              <View style={styles.skeletonAvatar}>
                <Skeleton width={AVATAR} height={AVATAR} radius="pill" />
              </View>
              <View style={styles.body}>
                <View style={styles.line}>
                  <View style={styles.who}><Skeleton width={name} height={13} /></View>
                  <Skeleton width={32} height={9} />
                </View>
                <Skeleton width={preview} height={11} style={styles.skeletonPreview} />
              </View>
              {index > 0 ? <View style={styles.divider} /> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
});

const DIVIDER_LEFT = space.md + AVATAR_BOX + space.md;

const styles = StyleSheet.create({
  /* Kart satırı: ekran kenarından içeride, zemin yüzey rengi. */
  cardRow: { marginHorizontal: layout.screenPadding, backgroundColor: colors.surface1, overflow: "hidden" },
  cardSingle: { borderRadius: radius.xl },
  cardFirst: { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
  cardLast: { borderBottomLeftRadius: radius.xl, borderBottomRightRadius: radius.xl },
  shell: {},
  slide: { backgroundColor: colors.surface1 },
  rowMember: { height: INBOX_MEMBER_ROW_HEIGHT },
  row: { height: INBOX_ROW_HEIGHT, flexDirection: "row", alignItems: "center", gap: space.md, paddingLeft: space.md },
  rowSurface: { backgroundColor: colors.surface1 },
  divider: { position: "absolute", top: 0, left: DIVIDER_LEFT, right: 0, height: hairline, backgroundColor: colors.border },
  toneStrip: { position: "absolute", left: 0, top: space.md, bottom: space.md, width: 4, borderTopRightRadius: radius.xs, borderBottomRightRadius: radius.xs },
  rowMuted: { opacity: 0.62 },
  body: { flex: 1, minWidth: 0, alignSelf: "stretch", justifyContent: "center", gap: space.xxs + 1, paddingRight: space.md },
  line: { flexDirection: "row", alignItems: "center", gap: space.sm },
  who: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: space.xs },
  name: { ...type.h3, color: colors.textPrimary, flexShrink: 1 },
  nameUnread: { fontFamily: fonts.heading },
  aside: { ...type.caption, color: colors.textTertiary, flexShrink: 4, maxWidth: "42%" },
  asideWide: { flex: 1, maxWidth: "100%" },
  kind: { height: 16, paddingHorizontal: space.xs + 1, borderRadius: radius.xs, justifyContent: "center", backgroundColor: colors.brandDim },
  kindText: { ...type.micro, color: colors.brandAccent },
  time: { ...type.numSm, color: wa.listMeta },
  timeUnread: { color: wa.unreadTime, fontFamily: fonts.bold },

  previewRow: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: space.xs },
  previewIcon: { width: 18, height: 18, borderRadius: radius.xs, alignItems: "center", justifyContent: "center", backgroundColor: colors.brandDim },
  preview: { ...type.bodySm, color: wa.listMeta, flex: 1 },
  previewWho: { fontFamily: fonts.semibold, color: colors.textSecondary },
  previewUnread: { color: colors.textSecondary },
  previewDeleted: { fontStyle: "italic" },
  draft: { color: colors.danger, fontFamily: fonts.semibold },
  match: { color: colors.brandAccent, fontFamily: fonts.semibold },

  marks: { flexDirection: "row", alignItems: "center", gap: space.s, flexShrink: 0 },
  await: { flexDirection: "row", alignItems: "center", gap: 2, height: 18, paddingHorizontal: space.xs + 1, borderRadius: radius.pill, backgroundColor: colors.warnDim },
  awaitText: { ...type.micro, color: colors.warn },
  memberHot: { borderColor: colors.warn },
  memberIcon: { backgroundColor: colors.warn },
  memberMeta: { color: colors.warn },
  mention: { width: 20, height: 20, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.live },
  badge: { minWidth: 22, height: 22, paddingHorizontal: space.s, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  badgeFill: { borderRadius: radius.pill },
  badgeMuted: { backgroundColor: wa.badgeMuted },
  badgeText: { ...type.numSmStrong, color: palette.textOnBrand },
  badgeTextMuted: { color: wa.onBadgeMuted },
  dot: { width: 12, height: 12, borderRadius: radius.pill, backgroundColor: colors.brand },


  /* Kaydırma karoları: satırın altında, kart köşeleriyle kırpılır. */
  swipeLayer: { ...StyleSheet.absoluteFillObject, flexDirection: "row", alignItems: "center", paddingHorizontal: space.xl },
  swipeLeft: { justifyContent: "flex-start" },
  swipeRight: { justifyContent: "flex-end" },
  swipeContent: { alignItems: "center", gap: space.xxs },
  swipeSlot: { width: 76, height: 56 },
  swipeCenter: { justifyContent: "center" },
  swipeLabel: { ...type.micro, color: colors.onDark },

  startChip: { width: 32, height: 32, marginRight: space.md, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.brandDim },

  archiveWrap: { height: INBOX_ARCHIVE_HEIGHT, paddingHorizontal: layout.screenPadding, paddingBottom: space.sm },
  archive: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.md,
    borderRadius: radius.lg,
    backgroundColor: colors.glass,
    borderWidth: hairline,
    borderColor: colors.glassLine,
  },
  archiveIcon: { width: 32, height: 32, borderRadius: radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: colors.brandDim },
  archiveBody: { flex: 1, minWidth: 0 },
  archiveLabel: { ...type.label, color: colors.textPrimary },
  archiveMeta: { ...type.caption, color: colors.textTertiary },
  archiveCount: { ...type.numSmStrong, color: colors.brandAccent },

  section: { height: INBOX_SECTION_HEIGHT, flexDirection: "row", alignItems: "center", gap: space.s, paddingHorizontal: layout.screenPadding, paddingTop: space.sm },
  sectionMark: { width: 3, height: 12, borderRadius: radius.pill, backgroundColor: colors.brand },
  sectionText: { ...type.overline, color: colors.textSecondary },
  sectionCountPill: { minWidth: 18, height: 16, paddingHorizontal: space.xs, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.brandDim },
  sectionCount: { ...type.nano, color: colors.brandAccent },
  note: { height: INBOX_NOTE_HEIGHT, flexDirection: "row", alignItems: "center", gap: space.s, paddingHorizontal: layout.screenPadding },
  noteText: { ...type.bodySm, color: colors.textSecondary },
  rail: { height: QUICK_RAIL_HEIGHT, paddingTop: space.xs },
  railHead: { height: 22, flexDirection: "row", alignItems: "center", gap: space.s, paddingHorizontal: layout.screenPadding },
  railSpacer: { flex: 1 },
  railUnread: { ...type.caption, color: colors.textTertiary },
  railUnreadNum: { ...type.numSmStrong, color: colors.brandAccent },
  railTrack: { gap: space.xs, paddingHorizontal: layout.screenPadding - space.xs, paddingTop: space.sm },
  railItem: { width: 66, alignItems: "center", gap: space.xs },
  railName: { ...type.caption, color: colors.textSecondary, maxWidth: 64 },
  railNameUnread: { color: colors.textPrimary, fontFamily: fonts.semibold },
  railBadge: { position: "absolute", top: -2, right: -4, minWidth: 20, height: 20, paddingHorizontal: space.xs, borderRadius: radius.pill, borderWidth: 2, borderColor: colors.bg, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  railBadgeText: { ...type.nano, color: palette.textOnBrand },
  skeletonAvatar: { width: AVATAR_BOX, alignItems: "center" },
  skeletonPreview: { marginTop: space.xs },
});
