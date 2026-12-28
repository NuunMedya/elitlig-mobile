/**
 * SOHBETLER — tek akışlı sohbet listesi (web ve masaüstü Mesajlar ile aynı kurallar).
 *
 *   · ÜST: büyük başlık (görünüm adı) + arama + bildirim zili; yalnız "Tümü"nde
 *     altında hızlı erişim şeridi. Süzgeç sırası, özet karoları ve renk lejantı
 *     YOKTUR: bütün süzgeçleme Mesajlar'a özel alt çubuktadır
 *     (`MessagesTabBar.tsx`: Tümü · Okunmamış · (+) · Gruplar · Daha; geri: soldan sağa kenar kaydırması (useEdgeSwipeBack) ve Android geri tuşu).
 *   · GÖRÜNÜMLER (`MessagesView`): all · unread · groups · pinned · archive ·
 *     awaiting (yalnız `messages.view`). Tümü / Okunmamış alt çubukta, Sabitlenen /
 *     Arşiv / Yanıt bekleyen "Daha" sayfasındadır.
 *   · TEK LİSTE: üye yazışmaları (yönetim ortak gelen kutusu, `messages.view`)
 *     kişisel sohbetlerle AYNI listede, son mesaj zamanına göre en yeni üstte
 *     akar; satırda ince bir tür etiketi (Takım / Oyuncu / Üye) taşırlar. Üye
 *     yazışması açılınca yanıt yönetim adına gider (`/yonetim/sohbet/[id]`).
 *   · SIRALAMA (tek kural, `lib/chatUtils.ts`): her görünümde en yeni üstte;
 *     yalnız elle sabitlenenler başta durur, kendi içinde de en yeni üsttedir.
 *     Okunmamış / bekleyen / sessiz olmak sırayı DEĞİŞTİRMEZ; durum satırın
 *     görünümüyle söylenir (`InboxRow.tsx`: marka tonlu zemin, sol şerit, kalın
 *     ad, dolgun sayaç). Yeni mesajla satır en üste kayar (Reanimated
 *     `itemLayoutAnimation`; "hareketi azalt"ta kapalı).
 *   · ARAMA: başlıktaki arama alanı ekranı devralır; sonuçlar SOHBETLER (üye
 *     yazışmaları ve arşiv dahil) · KİŞİLER · MESAJLAR (2+ harf) diye gruplanır.
 *   · KAYDIRMA: sağa çek → okundu / okunmadı, daha uzağa → sabitle; sola çek →
 *     arşivle, daha uzağa → sessiz. Aynı eylemler uzun basma menüsünde de vardır.
 *     Üye yazışmasında yalnız okundu kaydırması.
 *   · SAĞLAMLIK: sohbete girerken satır ve rozetler iyimser güncellenir
 *     (`lib/chatInboxCache.ts`); sekme yeniden odaklanınca önbellek doğrulanır;
 *     soketle gelen mesaj satırı üste taşır ve rozeti artırır (`useChatRealtime`).
 *     Çekip yenileme ve Android geri tuşu (arama ▸ Tümü ▸ önceki sekme) çalışır.
 *
 * PERFORMANS: liste sanaldır ve satır yükseklikleri sabittir (`getItemLayout`).
 * Satır `memo`dur; yazıyor…, taslak ve çevrimiçi durumunu satır KENDİ okur.
 * Satırlara giriş animasyonu yalnız ilk 8 satırda (Reveal) vardır.
 */

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Redirect, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, BackHandler, Keyboard, StyleSheet, View, type FlatList, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import ReAnimated, { LinearTransition } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { ChatPrefsSheet } from "@/components/chat/ChatPrefsSheet";
import { InboxHeader, type InboxHeaderAction } from "@/components/chat/InboxChrome";
import { PresenceBridge } from "@/components/chat/inboxPresence";
import {
  ConversationRow,
  HitRow,
  INBOX_NOTE_HEIGHT,
  INBOX_ROW_HEIGHT,
  INBOX_SECTION_HEIGHT,
  InboxNote,
  InboxSection,
  InboxSkeleton,
  PersonRow,
  QUICK_RAIL_HEIGHT,
  QuickRail,
  type RowPosition,
  type SwipeAction,
} from "@/components/chat/InboxRow";
import { MessagesMoreSheet, type MoreEntry } from "@/components/chat/MessagesMoreSheet";
import { useEdgeSwipeBack } from "@/components/chat/useEdgeSwipeBack";
import { MessagesTabBar, MORE_VIEWS, VIEW_TITLE, type MessagesView } from "@/components/chat/MessagesTabBar";
import { ActionMenu, type MessageMenuItem } from "@/components/chat/MessageSheets";
import { useConversationActions } from "@/components/chat/useConversationActions";
import { ChatStatusBar, EmptyState, ErrorState, errorMessage, useRefresh } from "@/components/chat/kit";
import { Reveal, useReduceMotion, useToast } from "@/components/ui";
import { useAdminConversations, useConversations } from "@/hooks/useChat";
import { hasAnyPermission } from "@/lib/admin/access";
import { adminChat, getDirectory, openConversation, searchMessages, type ChatConversation, type ChatSearchHit, type ChatUser } from "@/lib/api/chat";
import { colors } from "@/lib/chatPalette";
import { optimisticOpen, refreshInbox } from "@/lib/chatInboxCache";
import { byRecency, chatCounts, isGroupChat, isUnread, sortChats, splitPinned } from "@/lib/chatUtils";
import { isAwaiting } from "@/lib/memberInbox";
import { messagesReturnTab } from "@/lib/messagesNav";
import { queryKeys } from "@/lib/queryKeys";
import { ADMIN_HOME, MEMBER_HOME, useAdminMode } from "@/providers/AdminModeProvider";
import { useAuth } from "@/providers/AuthProvider";
import { duration, easing, space, upperTR } from "@/theme";

export type { MessagesView };

const MAX_PEOPLE = 8;
const MAX_HITS = 40;
const normalize = (value: string) => value.toLocaleLowerCase("tr-TR");

type Row =
  | { type: "chat"; key: string; conversation: ChatConversation; inbox: boolean; position?: RowPosition }
  | { type: "section"; key: string; title: string; count?: number; icon?: keyof typeof Ionicons.glyphMap }
  | { type: "hit"; key: string; hit: ChatSearchHit; position?: RowPosition }
  | { type: "person"; key: string; user: ChatUser; position?: RowPosition }
  | { type: "note"; key: string; text: string };

/** Hızlı erişim şeridindeki en çok sohbet. */
const MAX_RAIL = 10;

/**
 * Ardışık sohbet / sonuç / kişi satırları tek kart olur: ilk satır üst, son
 * satır alt köşeleri yuvarlar. Bölüm başlığı ve not kartı böler.
 */
function withPositions(rows: Row[]): Row[] {
  const carded = (row: Row | undefined) => row?.type === "chat" || row?.type === "hit" || row?.type === "person";
  return rows.map((row, index) => {
    if (!carded(row)) return row;
    const prev = carded(rows[index - 1]);
    const next = carded(rows[index + 1]);
    const position: RowPosition = prev ? (next ? "middle" : "last") : next ? "first" : "single";
    return { ...row, position } as Row;
  });
}

const rowHeight = (row: Row): number => (row.type === "section" ? INBOX_SECTION_HEIGHT : row.type === "note" ? INBOX_NOTE_HEIGHT : INBOX_ROW_HEIGHT);

/** Listeden açılmak istenen sohbet. */
export interface OpenChatTarget {
  id: number;
  /** Yönetimin ortak kutusundaki üye yazışması. */
  admin: boolean;
  /** Gidilecek mesaj (arama sonucu). */
  message?: number;
}

export interface ChatInboxProps {
  /** Verilirse sohbet yeni ekranda değil burada açılır (tablette yan pano). */
  onOpenChat?: (target: OpenChatTarget) => void;
  /** Yan panoda açık sohbet; satırı vurgulanır. */
  activeChat?: OpenChatTarget | null;
  /** Açılış görünümü (derin bağlantılar: `?bolum=bekleyen` → "awaiting"). */
  view?: MessagesView;
  /** Sekme kökünde çizilir: güvenli alanı ekran verir, alt çubuk görünür. */
  embedded?: boolean;
  /** Başlıkta arama düğmesinden SONRA duran eylemler (ör. bildirim zili). */
  headerActions?: InboxHeaderAction[];
  /** Liste kaydırma olayı (isteğe bağlı dinleyici). */
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
}

export function ChatInbox({ view: initialView = "all", embedded = false, headerActions, onScroll, onOpenChat, activeChat }: ChatInboxProps) {
  const auth = useAuth();
  const router = useRouter();
  const toast = useToast();
  const mode = useAdminMode();
  const queryClient = useQueryClient();
  const actions = useConversationActions();
  const reduceMotion = useReduceMotion();
  const listRef = useRef<FlatList<Row>>(null);

  const meId = auth.user?.id ?? null;
  const canInbox = auth.isManagement && hasAnyPermission(auth.user, ["messages.view"]);
  const canCalls = auth.isManagement && hasAnyPermission(auth.user, ["messages.calls_view"]);
  // Yanıt bekleyenler yalnız üye yazışması yetkisinde vardır.
  const startView: MessagesView = initialView === "awaiting" && !canInbox ? "all" : initialView;
  const [view, setView] = useState<MessagesView>(startView);
  const [searching, setSearching] = useState(false);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [rowMenu, setRowMenu] = useState<{ conversation: ChatConversation; inbox: boolean } | null>(null);

  useEffect(() => {
    setView(startView);
  }, [startView]);
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  /* ---------- arama kipi ---------- */
  const openSearch = useCallback(() => {
    setSearching(true);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, []);
  const closeSearch = useCallback(() => {
    Keyboard.dismiss();
    setSearching(false);
    setSearch("");
    setQuery("");
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, []);

  /* ---------- çıkış: geldiği ana sekmeye ---------- */
  const exit = useCallback(() => {
    const target = messagesReturnTab();
    const adminTab = Boolean(target?.startsWith("yonetim-"));
    // Mod değiştiyse eski moddan kalan sekmeye değil, bulunulan modun ana ekranına dön.
    if (target && target !== "yonetim-isler" && adminTab === mode.adminActive) router.navigate(`/(tabs)/${target}` as never);
    else router.navigate((mode.adminActive ? ADMIN_HOME : MEMBER_HOME) as never);
  }, [mode.adminActive, router]);

  // Soldan sağa kenar kaydırması: Mesajlar'dan çık (arama açıkken kapalı).
  const edgeSwipe = useEdgeSwipeBack(exit, { enabled: embedded && !searching, reduce: reduceMotion });

  // Android geri tuşu: önce arama, sonra Tümü görünümü, sonra önceki sekme.
  useEffect(() => {
    if (!embedded) return undefined;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (searching) closeSearch();
      else if (view !== "all") setView("all");
      else exit();
      return true;
    });
    return () => sub.remove();
  }, [closeSearch, embedded, exit, searching, view]);

  /* ---------- veri ---------- */
  const memberQuery = useConversations();
  const inboxQuery = useAdminConversations({ enabled: canInbox });
  const conversations = useMemo(() => memberQuery.data?.conversations ?? [], [memberQuery.data]);
  /** Ortak gelen kutusu: yalnız üyelerin yönetim sohbetleri, gerçek mesajı olanlar. */
  const inboxList = useMemo(
    () =>
      canInbox
        ? (inboxQuery.data?.conversations ?? []).filter((item) => {
            const last = item.last_message as (ChatConversation["last_message"] & { audience?: string | null }) | null;
            return item.type === "management" && item.entity?.kind !== "staff" && Boolean(last) && last?.kind !== "notification" && last?.audience !== "management";
          })
        : [],
    [canInbox, inboxQuery.data],
  );
  const counts = useMemo(() => chatCounts(conversations), [conversations]);
  const inboxUnread = useMemo(() => inboxList.filter(isUnread).length, [inboxList]);
  const inboxAwaiting = useMemo(() => inboxList.filter(isAwaiting).length, [inboxList]);
  const unreadTotal = counts.unread + inboxUnread;
  const byId = useMemo(() => new Map(conversations.map((item) => [item.id, item])), [conversations]);
  /** Üye yazışması mı, kişisel sohbet mi? (aynı kimlik iki listede varsa kişisel kazanır) */
  const inboxIds = useMemo(() => new Set(inboxList.filter((item) => !byId.has(item.id)).map((item) => item.id)), [byId, inboxList]);
  /** Tek akış: kişisel sohbetler + üye yazışmaları. */
  const merged = useMemo(() => [...conversations, ...inboxList.filter((item) => inboxIds.has(item.id))], [conversations, inboxIds, inboxList]);

  const deepSearch = Boolean(auth.user) && searching && query.length >= 2;
  const hits = useQuery({
    queryKey: ["chat", "search", query] as const,
    queryFn: () => searchMessages(query),
    enabled: deepSearch,
    staleTime: 20_000,
    retry: false,
  });
  const directory = useQuery({
    queryKey: [...queryKeys.chatDirectory(query), "member"] as const,
    queryFn: () => getDirectory(query),
    enabled: deepSearch,
    staleTime: 15_000,
    retry: false,
  });

  const presenceIds = useMemo(() => conversations.filter((item) => item.type === "direct" && item.other_user).map((item) => (item.other_user as NonNullable<ChatConversation["other_user"]>).user_id), [conversations]);

  /** Rehberde adı eşleşen, henüz birebir sohbeti olmayan kişiler. */
  const people = useMemo<ChatUser[]>(() => {
    const data = directory.data;
    if (!deepSearch || !data) return [];
    const known = new Set(presenceIds);
    const seen = new Set<number>();
    const out: ChatUser[] = [];
    [...(data.staff ?? []), ...data.managers, ...data.players, ...(data.members ?? [])].forEach((user) => {
      if (user.user_id === meId || known.has(user.user_id) || seen.has(user.user_id)) return;
      seen.add(user.user_id);
      out.push(user);
    });
    return out.slice(0, MAX_PEOPLE);
  }, [deepSearch, directory.data, meId, presenceIds]);

  const rows = useMemo<Row[]>(() => withPositions(buildRows()), // eslint-disable-next-line react-hooks/exhaustive-deps
  [conversations, merged, inboxIds, view, hits.data, hits.isFetching, people, query, searching]);
  function buildRows(): Row[] {
    const out: Row[] = [];
    const needle = normalize(query);
    const chatRow = (conversation: ChatConversation): Row => {
      const inbox = inboxIds.has(conversation.id);
      return { type: "chat", key: `${inbox ? "i" : "p"}${conversation.id}`, conversation, inbox };
    };

    if (searching) {
      if (!needle) return out;
      // Arama: arşiv ve üye yazışmaları dahil, en yeni üstte.
      const chats = merged
        .slice()
        .sort(byRecency)
        .filter((item) => normalize(`${item.title} ${item.subtitle ?? ""} ${item.other_user?.team_name ?? ""} ${item.entity?.name ?? ""} ${item.member?.person_name ?? ""} ${item.member?.city ?? ""}`).includes(needle));
      if (chats.length) {
        out.push({ type: "section", key: "s-chats", title: "Sohbetler", count: chats.length });
        chats.forEach((conversation) => out.push(chatRow(conversation)));
      }
      if (people.length) {
        out.push({ type: "section", key: "s-people", title: "Kişiler", count: people.length });
        people.forEach((user) => out.push({ type: "person", key: `u${user.user_id}`, user }));
      }
      if (query.length >= 2) {
        const found = (hits.data ?? []).slice().sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime() || b.id - a.id).slice(0, MAX_HITS);
        if (found.length) {
          out.push({ type: "section", key: "s-hits", title: "Mesajlar", count: found.length });
          found.forEach((hit) => out.push({ type: "hit", key: `h${hit.id}`, hit }));
        } else if (hits.isFetching) out.push({ type: "note", key: "n-hits", text: "Mesajlarda aranıyor…" });
      }
      return out;
    }

    const scope = view === "archive" ? conversations.filter((item) => item.archived) : view === "awaiting" ? inboxList.filter(isAwaiting) : merged.filter((item) => !item.archived);
    const shown = scope.filter((item) => {
      if (view === "unread") return isUnread(item);
      if (view === "groups") return isGroupChat(item) && !inboxIds.has(item.id);
      if (view === "pinned") return Boolean(item.pinned);
      return true;
    });
    const sorted = sortChats(shown);
    const { pinned, rest } = splitPinned(sorted);
    const grouped = view === "all" && pinned.length > 0 && rest.length > 0;
    if (grouped) out.push({ type: "section", key: "s-pinned", title: "Sabitlenen", count: pinned.length, icon: "pin" });
    pinned.forEach((conversation) => out.push(chatRow(conversation)));
    if (grouped) out.push({ type: "section", key: "s-recent", title: "Son mesajlar", count: rest.length });
    rest.forEach((conversation) => out.push(chatRow(conversation)));
    return out;
  }

  /* Hızlı erişim (yalnız Tümü): sabitlenenler önce, sonra en yeni konuşmalar. */
  const showRail = !searching && view === "all" && conversations.filter((item) => !item.archived).length >= 3;
  const railItems = useMemo(() => (showRail ? sortChats(conversations.filter((item) => !item.archived)).slice(0, MAX_RAIL) : []), [conversations, showRail]);
  const unreadMessages = useMemo(
    () => merged.filter((item) => !item.archived && !item.muted).reduce((sum, item) => sum + (Number(item.unread) || 0), 0),
    [merged],
  );

  /* Sabit yükseklikler: satırın konumu ölçmeden bilinir. */
  const headerHeight = searching ? 0 : (showRail ? QUICK_RAIL_HEIGHT : 0) + LIST_GAP;
  const offsets = useMemo(() => {
    const out = new Array<number>(rows.length);
    let y = 0;
    rows.forEach((row, index) => {
      out[index] = y;
      y += rowHeight(row);
    });
    return out;
  }, [rows]);
  const getItemLayout = useCallback(
    (data: ArrayLike<Row> | null | undefined, index: number) => ({ length: data?.[index] ? rowHeight(data[index]) : INBOX_ROW_HEIGHT, offset: headerHeight + (offsets[index] ?? 0), index }),
    [headerHeight, offsets],
  );

  const refetch = useCallback(() => refreshInbox(queryClient, canInbox), [canInbox, queryClient]);
  const refresh = useRefresh(refetch, { refreshing: memberQuery.isRefetching || inboxQuery.isRefetching });

  // Sekme / ekran yeniden odaklanınca (sohbetten dönünce) önbellek doğrulanır.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      refreshInbox(queryClient, canInbox);
    }, [canInbox, queryClient]),
  );

  /* ---------- gezinme ---------- */
  const openTarget = useCallback(
    (target: OpenChatTarget) => {
      if (onOpenChat) onOpenChat(target);
      else if (target.admin) router.push(`/yonetim/sohbet/${target.id}` as never);
      else router.push({ pathname: "/sohbet/[id]", params: { id: String(target.id), ...(target.message ? { mesaj: String(target.message) } : {}) } });
    },
    [onOpenChat, router],
  );
  const open = useCallback(
    (conversation: ChatConversation, inbox: boolean) => {
      optimisticOpen(queryClient, conversation, inbox);
      openTarget({ id: conversation.id, admin: inbox });
    },
    [openTarget, queryClient],
  );
  const openHit = useCallback((hit: ChatSearchHit) => openTarget({ id: hit.conversation_id, admin: false, message: hit.id }), [openTarget]);
  const onLongPress = useCallback((conversation: ChatConversation, inbox: boolean) => setRowMenu({ conversation, inbox }), []);
  // Yanıt bekleyenler görünümünde (+) yönetim adına yeni yazışma açar; başka her yerde kişisel sohbet.
  const compose = useCallback(() => router.push((view === "awaiting" ? "/yonetim/sohbet/yeni" : "/sohbet/yeni") as never), [router, view]);

  const pickView = useCallback((next: MessagesView) => {
    setView(next);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, []);

  const opening = useRef(false);
  const openPerson = useCallback(
    (user: ChatUser) => {
      if (opening.current) return;
      opening.current = true;
      void openConversation({ type: "direct", user_id: user.user_id })
        .then(({ conversation }) => {
          void queryClient.invalidateQueries({ queryKey: queryKeys.chatConversations() });
          openTarget({ id: conversation.id, admin: false });
        })
        .catch((error: unknown) => toast.show({ message: errorMessage(error), tone: "danger" }))
        .finally(() => {
          opening.current = false;
        });
    },
    [openTarget, queryClient, toast],
  );

  /** Üye yazışmasını okundu say (yönetim API'si) — iyimser, hata olursa yeniden yüklenir. */
  const markInboxRead = useCallback(
    (conversation: ChatConversation) => {
      optimisticOpen(queryClient, conversation, true);
      void adminChat
        .markRead(conversation.id)
        .then(() => void queryClient.invalidateQueries({ queryKey: ["chat", "admin"] }))
        .catch((error: unknown) => {
          void queryClient.invalidateQueries({ queryKey: ["chat", "admin"] });
          toast.show({ message: errorMessage(error), tone: "danger" });
        });
    },
    [queryClient, toast],
  );

  /* Kaydırma eylemleri: uzun basma menüsündeki aynı eylemler. */
  const onSwipe = useCallback(
    (conversation: ChatConversation, action: SwipeAction, inbox = false) => {
      if (action === "archive") actions.archive(conversation);
      else if (action === "pin") actions.pin(conversation);
      else if (action === "mute") actions.mute(conversation);
      else if (action === "read") {
        if (inbox) markInboxRead(conversation);
        else actions.markRead(conversation);
      } else actions.markUnread(conversation);
    },
    [actions, markInboxRead],
  );

  const renderRow = useCallback(
    (item: Row) => {
      switch (item.type) {
        case "section":
          return <InboxSection title={upperTR(item.title)} count={item.count} icon={item.icon} />;
        case "note":
          return <InboxNote text={item.text} />;
        case "hit":
          return <HitRow hit={item.hit} conversation={byId.get(item.hit.conversation_id)} query={query} onPress={openHit} position={item.position} />;
        case "person":
          return <PersonRow user={item.user} query={query} onPress={openPerson} position={item.position} />;
        default:
          return <ConversationRow conversation={item.conversation} inbox={item.inbox} meId={meId} onPress={open} onLongPress={onLongPress} position={item.position} onSwipe={onSwipe} active={activeChat?.id === item.conversation.id && activeChat.admin === item.inbox} />;
      }
    },
    [activeChat, byId, meId, onLongPress, onSwipe, open, openHit, openPerson, query],
  );
  /* İlk 8 satır sırayla aşağıdan belirir; görünüm değişince yeniden oynar. */
  const renderItem = useCallback(
    ({ item, index }: { item: Row; index: number }) => (
      <Reveal index={index} limit={8} distance={14} replayKey={searching ? "ara" : view}>
        {renderRow(item)}
      </Reveal>
    ),
    [renderRow, searching, view],
  );

  /* ---------- Daha sayfası ---------- */
  const markAllRead = useCallback(() => {
    const unread = conversations.filter((item) => !item.archived && isUnread(item));
    unread.forEach((item) => actions.markRead(item));
    inboxList.filter(isUnread).forEach(markInboxRead);
    const total = unread.length + inboxUnread;
    toast.show({ message: total ? `${total} sohbet okundu sayıldı.` : "Okunmamış sohbet yok.", tone: "success" });
  }, [actions, conversations, inboxList, inboxUnread, markInboxRead, toast]);

  const moreViews = useMemo<MoreEntry[]>(
    () => [
      { key: "pinned", label: VIEW_TITLE.pinned, hint: "Başa tuttuğun sohbetler", icon: "pin-outline", count: counts.pinned || undefined, view: "pinned", selected: view === "pinned" },
      { key: "archive", label: VIEW_TITLE.archive, hint: "Sakladığın sohbetler", icon: "archive-outline", count: counts.archive || undefined, view: "archive", selected: view === "archive" },
      ...(canInbox ? [{ key: "awaiting", label: VIEW_TITLE.awaiting, hint: "Üyelerden yanıt bekleyen yazışmalar", icon: "time-outline" as const, count: inboxAwaiting || undefined, view: "awaiting" as const, selected: view === "awaiting" }] : []),
    ],
    [canInbox, counts.archive, counts.pinned, inboxAwaiting, view],
  );
  const moreActions = useMemo<MoreEntry[]>(
    () => [
      { key: "group", label: "Yeni grup", icon: "people-outline", onPress: () => router.push({ pathname: "/sohbet/yeni", params: { sekme: "grup" } }) },
      ...(canInbox ? [{ key: "as-mgmt", label: "Yönetim adına yaz", hint: "Üye, takım ya da oyuncuya ElitLig Yönetimi olarak", icon: "megaphone-outline" as const, onPress: () => router.push("/yonetim/sohbet/yeni" as never) }] : []),
      { key: "starred", label: "Yıldızlı mesajlar", icon: "star-outline", onPress: () => router.push("/sohbet/yildizli" as never) },
      ...(canCalls ? [{ key: "calls", label: "Arama kayıtları", icon: "recording-outline" as const, onPress: () => router.push("/yonetim/kayitlar" as never) }] : []),
      auth.isManagement
        ? { key: "prefs", label: "Mesaj ayarları", hint: "Bildirim tercihleri", icon: "settings-outline" as const, onPress: () => router.push("/bildirim-tercihleri" as never) }
        : { key: "prefs", label: "Mesaj ayarları", hint: "Kimden mesaj kabul edeyim?", icon: "options-outline" as const, onPress: () => setPrefsOpen(true) },
      { key: "blocks", label: "Engellenenler", icon: "ban-outline", onPress: () => router.push("/engellenenler" as never) },
      { key: "read", label: "Tümünü okundu say", icon: "checkmark-done-outline", count: unreadTotal || undefined, onPress: markAllRead },
    ],
    [auth.isManagement, canCalls, canInbox, markAllRead, router, unreadTotal],
  );

  const rowMenuItems = useMemo<MessageMenuItem[]>(() => {
    if (!rowMenu) return [];
    const c = rowMenu.conversation;
    if (rowMenu.inbox) {
      return isUnread(c) ? [{ key: "read", label: "Okundu olarak işaretle", icon: "checkmark-done-outline", onPress: () => markInboxRead(c) }] : [];
    }
    const items: (MessageMenuItem | false)[] = [
      !c.archived && { key: "pin", label: c.pinned ? "Sabitlemeyi kaldır" : "Sohbeti sabitle", icon: "pin-outline", onPress: () => actions.pin(c) },
      { key: "mute", label: c.muted ? "Bildirimleri aç" : "Sessize al", icon: c.muted ? "notifications-outline" : "notifications-off-outline", onPress: () => actions.mute(c) },
      { key: "archive", label: c.archived ? "Arşivden çıkar" : "Sohbeti arşivle", icon: "archive-outline", onPress: () => actions.archive(c) },
      isUnread(c)
        ? { key: "read", label: "Okundu olarak işaretle", icon: "checkmark-done-outline", onPress: () => actions.markRead(c) }
        : { key: "unread", label: "Okunmadı olarak işaretle", icon: "ellipse", onPress: () => actions.markUnread(c) },
      c.type === "group" && { key: "leave", label: "Gruptan çık", icon: "exit-outline", danger: true, onPress: () => actions.leave(c) },
      !c.is_admin_feed && { key: "delete", label: "Sohbeti sil", icon: "trash-outline", danger: true, onPress: () => actions.remove(c) },
    ];
    return items.filter(Boolean) as MessageMenuItem[];
  }, [actions, markInboxRead, rowMenu]);

  /* ---------- ilk çizim: liste bir kez belirir ---------- */
  const fade = useRef(new Animated.Value(0)).current;
  const ready = !memberQuery.isLoading;
  useEffect(() => {
    if (!ready) return;
    Animated.timing(fade, { toValue: 1, duration: reduceMotion ? duration.instant : duration.base, easing: easing.decelerate, useNativeDriver: true }).start();
  }, [fade, ready, reduceMotion]);

  const headerBar = useMemo(() => headerActions ?? [], [headerActions]);

  /* ---------- misafir ---------- */
  if (!auth.user) {
    if (!embedded) return <Redirect href="/giris" />;
    return (
      <View style={styles.pane}>
        <ChatStatusBar />
        <InboxHeader title="Mesajlar" actions={headerBar} searchable={false} searching={false} value="" placeholder="" onChangeText={setSearch} onOpenSearch={openSearch} onCloseSearch={closeSearch} />
        <EmptyState
          icon="chatbubbles-outline"
          title="Mesajların hesabına bağlı"
          body="Yönetimle, takımınla ve takım arkadaşlarınla yazışmak için giriş yap."
          action={{ label: "Giriş yap", onPress: () => router.push("/giris") }}
        />
      </View>
    );
  }

  const searchEmpty = searching && !query;
  const searchBusy = searching && Boolean(query) && (search.trim() !== query || (deepSearch && (hits.isFetching || directory.isFetching)));
  const emptyTitle = searching
    ? "Sonuç bulunamadı"
    : view === "awaiting" ? "Yanıt bekleyen yazışma yok"
      : view === "archive" ? "Arşiv boş"
        : view === "unread" ? "Hepsi okundu"
          : view === "groups" ? "Henüz grup yok"
            : view === "pinned" ? "Sabitlenen sohbet yok" : "Henüz sohbet yok";
  const emptyBody = searching
    ? "Başka bir ad ya da kelime dene."
    : view === "awaiting" ? "Üyelerin Elitlig Yönetimi'ne yazdığı ve henüz yanıtlamadığın mesajlar burada toplanır."
      : view === "unread" ? "Okunmamış mesajın kalmadı. Yeni mesaj gelince burada görünür."
        : view === "archive" ? "Arşivlediğin sohbetler burada saklanır. Yeni mesaj gelirse sohbet geri döner."
          : view === "groups" ? "Bir grup kurunca ya da gruba eklenince burada görünür."
            : view === "pinned" ? "Bir sohbeti sağa kaydırıp uzağa çekerek ya da basılı tutarak sabitleyebilirsin."
              : auth.isManagement ? "Yönetimdeki arkadaşların, takım başkanları, oyuncular ve üyelerle yazışmaya başla." : "Yönetimle, takımınla ve takım arkadaşlarınla yazışmaya başla.";

  const empty = searchEmpty ? (
    <EmptyState icon="search-outline" title="Sohbet, kişi ya da mesaj ara" body="Ad yaz ya da bir mesajda geçen kelimeyi ara; sonuca dokununca sohbet o mesajda açılır." variant="inline" />
  ) : searchBusy ? (
    <InboxNote text="Aranıyor…" />
  ) : (
    <EmptyState
      icon={searching ? "search-outline" : view === "awaiting" ? "time-outline" : view === "archive" ? "archive-outline" : view === "unread" ? "checkmark-done-outline" : view === "pinned" ? "pin-outline" : view === "groups" ? "people-outline" : "chatbubbles-outline"}
      title={emptyTitle}
      body={emptyBody}
      variant={searching ? "inline" : "screen"}
      action={searching ? undefined : view === "all" ? { label: "Yeni sohbet", onPress: compose } : { label: "Tümünü göster", onPress: () => setView("all") }}
    />
  );

  const listHead = (
    <View style={styles.listHead}>{showRail ? <QuickRail items={railItems} unread={unreadMessages} onPress={open} /> : null}</View>
  );

  const content = (
    <Animated.View style={[styles.pane, embedded ? edgeSwipe.style : null]} {...(embedded ? edgeSwipe.panHandlers : {})}>
      <ChatStatusBar />
      <PresenceBridge userIds={presenceIds} />
      <InboxHeader
        title={VIEW_TITLE[view]}
        onBack={embedded ? undefined : router.back}
        actions={headerBar}
        searching={searching}
        value={search}
        placeholder="Sohbet, kişi ya da mesaj ara"
        searchLabel="Sohbetlerde ve mesajlarda ara"
        onChangeText={setSearch}
        onOpenSearch={openSearch}
        onCloseSearch={closeSearch}
      />
      {memberQuery.isError && rows.length > 0 ? <ErrorState error={memberQuery.error} onRetry={refetch} variant="banner" /> : null}
      {memberQuery.isLoading ? (
        <View style={styles.pane}>
          {listHead}
          <InboxSkeleton />
        </View>
      ) : memberQuery.isError && rows.length === 0 && !searching ? (
        <View style={styles.pane}>
          <ErrorState error={memberQuery.error} onRetry={refetch} />
        </View>
      ) : (
        <Animated.View style={[styles.pane, { opacity: fade }]}>
          <ReAnimated.FlatList
            ref={listRef as never}
            itemLayoutAnimation={reduceMotion ? undefined : LinearTransition.duration(duration.medium)}
            data={rows}
            keyExtractor={keyOf}
            renderItem={renderItem}
            getItemLayout={getItemLayout}
            onScroll={onScroll}
            scrollEventThrottle={32}
            contentContainerStyle={styles.list}
            refreshControl={searching ? undefined : refresh.control}
            initialNumToRender={10}
            maxToRenderPerBatch={8}
            updateCellsBatchingPeriod={50}
            windowSize={9}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={searching ? null : listHead}
            ListEmptyComponent={empty}
          />
        </Animated.View>
      )}
      {embedded ? (
        <MessagesTabBar
          value={view}
          unread={unreadTotal}
          moreAttention={canInbox && inboxAwaiting > 0 && !MORE_VIEWS.includes(view)}
          hidden={searching}
          onSelect={pickView}
          onAdd={compose}
          onMore={() => setMoreOpen(true)}
        />
      ) : null}
      <MessagesMoreSheet visible={moreOpen} views={moreViews} actions={moreActions} onClose={() => setMoreOpen(false)} onSelectView={pickView} />
      <ActionMenu visible={Boolean(rowMenu) && rowMenuItems.length > 0} title={rowMenu?.conversation.title} items={rowMenuItems} onClose={() => setRowMenu(null)} />
      {auth.isManagement ? null : <ChatPrefsSheet visible={prefsOpen} onClose={() => setPrefsOpen(false)} />}
    </Animated.View>
  );

  if (embedded) return content;
  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      {content}
    </SafeAreaView>
  );
}

const keyOf = (item: Row) => item.key;
/** Başlık ile ilk kart arasındaki boşluk. */
const LIST_GAP = space.xs;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  pane: { flex: 1 },
  /* Alt boşluk: son satır alt çubuğun hemen üstünde nefes alsın. */
  list: { paddingBottom: space.xxl, flexGrow: 1 },
  listHead: { paddingBottom: LIST_GAP },
});
