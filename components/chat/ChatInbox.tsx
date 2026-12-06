/**
 * SOHBETLER — tek, sade gelen kutusu.
 *
 *   · VARSAYILAN GÖRÜNÜM: başlık + arama + TEK liste. Kişisel sohbetler ve
 *     (yönetim yetkisinde) üye mesajları AYNI listede, son mesaja göre en yeni
 *     üstte akar. Süzgeç sırası, özet karoları, hızlı erişim şeridi, kutu
 *     satırları ve renk lejantı yoktur.
 *   · SIRALAMA (tek kural, `lib/chatUtils.ts`): son mesaj zamanı, en yeni üstte.
 *     Yalnız elle sabitlenenler başta durur (bölüm başlığı olmadan, raptiye
 *     simgesiyle). Okunmamış / bekleyen / sessiz olmak sırayı DEĞİŞTİRMEZ.
 *   · DURUM: okunmamış → kalın ad, mor saat ve sayaç; yanıt bekleyen üye
 *     mesajı → altın nokta ve süre; üye mesajı → ad yanında ince tür etiketi
 *     (Takım · Ankara). Üye mesajına dokununca yönetim adına yanıt ekranı
 *     (`/yonetim/sohbet/[id]`, `inbox: true`) açılır.
 *   · İKİNCİL KONTROL: yalnız başlıktaki ⋯ menüsü (Okunmamış · Gruplar · Yanıt
 *     bekleyenler · Üye mesajları · Arşiv · ayarlar). Açılan görünüm başlığın
 *     altında kapatılabilir tek etiketle belirtilir. Arşiv ayrıca listenin
 *     en altında küçük bir satırdır.
 *   · GİZLİ GÖRÜNÜMLER (derin bağlantı): `admin` → Üye mesajları, `inboxView`
 *     ("awaiting" · "unread" · "team" · "player" · "member") → ilgili görünüm.
 *   · ARAMA: büyük başlık altındaki alana dokununca çubuk arama alanına döner;
 *     sonuçlar SOHBETLER (üye mesajları dahil) · KİŞİLER · MESAJLAR diye gruplanır.
 *   · KAYDIRMA: sağa çek → okundu / okunmadı, daha uzağa → sabitle; sola çek →
 *     arşivle, daha uzağa → sessiz. Üye mesajında yalnız okundu. Aynı eylemler
 *     uzun basma menüsünde de vardır.
 *   · HAREKET: büyük başlık kayarken kompakt çubuğa dönüşür, ilk satırlar sırayla
 *     belirir, yeni mesajla satır yumuşakça en üste kayar (Reanimated
 *     `itemLayoutAnimation`); "hareketi azalt"ta hepsi kapalıdır.
 *
 * PERFORMANS: liste sanaldır ve satır yükseklikleri sabittir (`getItemLayout`).
 * Satır `memo`dur; yazıyor…, taslak ve çevrimiçi durumunu satır KENDİ okur.
 */

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Redirect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, BackHandler, Keyboard, StyleSheet, View, type FlatList, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import ReAnimated, { LinearTransition } from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { ChatPrefsSheet } from "@/components/chat/ChatPrefsSheet";
import { BAR_HEIGHT, InboxFab, InboxHeader, InboxLargeTitle, LARGE_TITLE_HEIGHT, VIEW_CHIP_HEIGHT, type InboxHeaderAction } from "@/components/chat/InboxChrome";
import { InboxEmpty } from "@/components/chat/InboxEmpty";
import { PresenceBridge } from "@/components/chat/inboxPresence";
import {
  ArchiveRow,
  ConversationRow,
  HitRow,
  INBOX_ARCHIVE_HEIGHT,
  INBOX_NOTE_HEIGHT,
  INBOX_ROW_HEIGHT,
  INBOX_SECTION_HEIGHT,
  InboxNote,
  InboxSection,
  InboxSkeleton,
  PersonRow,
  type SwipeAction,
} from "@/components/chat/InboxRow";
import { ActionMenu, type MessageMenuItem } from "@/components/chat/MessageSheets";
import { useConversationActions } from "@/components/chat/useConversationActions";
import { ChatStatusBar, ErrorState, errorMessage, useRefresh } from "@/components/chat/kit";
import { Reveal, useFabAutoHide, useReduceMotion, useToast } from "@/components/ui";
import { useAdminConversations, useConversations } from "@/hooks/useChat";
import { hasAnyPermission } from "@/lib/admin/access";
import { adminChat, getDirectory, openConversation, searchMessages, type ChatConversation, type ChatSearchHit, type ChatUser } from "@/lib/api/chat";
import { byRecency, chatCounts, filterChats, isUnread, lastActivity, splitPinned } from "@/lib/chatUtils";
import { isAwaiting, sortMemberThreads } from "@/lib/memberInbox";
import { queryKeys } from "@/lib/queryKeys";
import { useAuth } from "@/providers/AuthProvider";
import { colors } from "@/lib/chatPalette";
import { duration, easing, space, upperTR } from "@/theme";

/** Görünüm: varsayılan "all" tek listedir; ötekiler menüden / derin bağlantıdan açılır. */
type InboxView = "all" | "unread" | "groups" | "archive" | "awaiting" | "members";
export type InboxKind = "all" | "awaiting" | "unread" | "team" | "player" | "member";

const VIEW_LABEL: Record<Exclude<InboxView, "all">, string> = {
  unread: "Okunmamış",
  groups: "Gruplar",
  archive: "Arşiv",
  awaiting: "Yanıt bekleyenler",
  members: "Üye mesajları",
};
const inKind = (item: ChatConversation, kind: InboxKind) =>
  kind === "all" ? true : kind === "awaiting" ? isAwaiting(item) : kind === "unread" ? isUnread(item) : (item.entity?.kind ?? "member") === kind;
const MAX_PEOPLE = 8;
const MAX_HITS = 40;
const normalize = (value: string) => value.toLocaleLowerCase("tr-TR");

type Row =
  | { type: "archive"; key: string; count: number; unread: number }
  | { type: "chat"; key: string; conversation: ChatConversation; inbox: boolean }
  | { type: "section"; key: string; title: string; count?: number }
  | { type: "hit"; key: string; hit: ChatSearchHit }
  | { type: "person"; key: string; user: ChatUser }
  | { type: "note"; key: string; text: string };

type Entry = { conversation: ChatConversation; inbox: boolean };

const rowHeight = (row: Row): number =>
  row.type === "archive" ? INBOX_ARCHIVE_HEIGHT : row.type === "section" ? INBOX_SECTION_HEIGHT : row.type === "note" ? INBOX_NOTE_HEIGHT : INBOX_ROW_HEIGHT;

export interface ChatInboxProps {
  /** Açılışta "Üye mesajları" görünümü (messages.view gerekir). */
  admin?: boolean;
  /** Açılış görünümü: "awaiting" yanıt bekleyenler, "unread" okunmamışlar, team / player / member türe göre üye mesajları. */
  inboxView?: InboxKind;
  /** Sekme kökünde çizilir: geri oku yoktur, güvenli alanı ekran verir. */
  embedded?: boolean;
  /** Çubukta ⋯ menüsünden ÖNCE duran eylemler (ör. bildirim zili). */
  headerActions?: InboxHeaderAction[];
  /** Liste kaydırma olayı (isteğe bağlı dinleyici). */
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
}

export function ChatInbox({ admin = false, inboxView, embedded = false, headerActions, onScroll }: ChatInboxProps) {
  const auth = useAuth();
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const actions = useConversationActions();
  const reduceMotion = useReduceMotion();
  const fab = useFabAutoHide();
  const listRef = useRef<FlatList<Row>>(null);
  const scrollY = useRef(new Animated.Value(0)).current;

  const meId = auth.user?.id ?? null;
  const canInbox = auth.isManagement && hasAnyPermission(auth.user, ["messages.view"]);
  const canCalls = auth.isManagement && hasAnyPermission(auth.user, ["messages.calls_view"]);
  /** Derin bağlantıdan gelen açılış görünümü ve (gizli) üye türü süzgeci. */
  const initial = useMemo<{ view: InboxView; kind: InboxKind }>(() => {
    if (!canInbox || (!admin && !inboxView)) return { view: inboxView === "unread" ? "unread" : "all", kind: "all" };
    if (inboxView === "awaiting") return { view: "awaiting", kind: "all" };
    if (inboxView === "unread") return { view: "unread", kind: "all" };
    if (inboxView === "team" || inboxView === "player" || inboxView === "member") return { view: "members", kind: inboxView };
    return { view: admin ? "members" : "all", kind: "all" };
  }, [admin, canInbox, inboxView]);
  const [view, setView] = useState<InboxView>(initial.view);
  const [inboxKind, setInboxKind] = useState<InboxKind>(initial.kind);
  const [searching, setSearching] = useState(false);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [rowMenu, setRowMenu] = useState<{ conversation: ChatConversation; inbox: boolean } | null>(null);

  /* Derin bağlantı parametreleri sonradan değişirse görünüm onlara uyar. */
  const seen = useRef(`${initial.view}|${initial.kind}`);
  useEffect(() => {
    const key = `${initial.view}|${initial.kind}`;
    if (seen.current === key) return;
    seen.current = key;
    setView(initial.view);
    setInboxKind(initial.kind);
  }, [initial]);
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
  // Android geri tuşu: önce aramayı kapatır.
  useEffect(() => {
    if (!searching) return undefined;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      closeSearch();
      return true;
    });
    return () => sub.remove();
  }, [closeSearch, searching]);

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
  const byId = useMemo(() => new Map(conversations.map((item) => [item.id, item])), [conversations]);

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
    const seenIds = new Set<number>();
    const out: ChatUser[] = [];
    [...(data.staff ?? []), ...data.managers, ...data.players, ...(data.members ?? [])].forEach((user) => {
      if (user.user_id === meId || known.has(user.user_id) || seenIds.has(user.user_id)) return;
      seenIds.add(user.user_id);
      out.push(user);
    });
    return out.slice(0, MAX_PEOPLE);
  }, [deepSearch, directory.data, meId, presenceIds]);

  const rows = useMemo<Row[]>(() => buildRows(), // eslint-disable-next-line react-hooks/exhaustive-deps
  [conversations, counts.archive, counts.archiveUnread, hits.data, hits.isFetching, inboxKind, inboxList, people, query, searching, view]);
  function buildRows(): Row[] {
    const out: Row[] = [];
    const needle = normalize(query);
    const personal = (list: ChatConversation[]): Entry[] => list.map((conversation) => ({ conversation, inbox: false }));
    const member = (list: ChatConversation[]): Entry[] => list.map((conversation) => ({ conversation, inbox: true }));
    const newest = (list: Entry[]) => list.slice().sort((a, b) => byRecency(a.conversation, b.conversation));
    const push = (entry: Entry) => out.push({ type: "chat", key: `${entry.inbox ? "i" : "p"}${entry.conversation.id}`, conversation: entry.conversation, inbox: entry.inbox });
    const memberText = (item: ChatConversation) => `${item.title} ${item.subtitle ?? ""} ${item.entity?.name ?? ""} ${item.member?.person_name ?? ""} ${item.member?.city ?? ""} ${item.last_message?.body ?? ""}`;

    if (searching) {
      if (!needle) return out;
      const chats = newest([
        ...personal(conversations.filter((item) => normalize(`${item.title} ${item.subtitle ?? ""} ${item.other_user?.team_name ?? ""} ${item.entity?.name ?? ""}`).includes(needle))),
        ...member(sortMemberThreads(inboxList.filter((item) => normalize(memberText(item)).includes(needle)))),
      ]);
      if (chats.length) {
        out.push({ type: "section", key: "s-chats", title: "Sohbetler", count: chats.length });
        chats.forEach(push);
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

    if (view === "members" || view === "awaiting") {
      newest(member(sortMemberThreads(inboxList.filter((item) => inKind(item, view === "awaiting" ? "awaiting" : inboxKind))))).forEach(push);
      return out;
    }
    if (view === "archive") {
      personal(filterChats(conversations, "archive", "")).forEach(push);
      return out;
    }
    if (view === "groups") {
      personal(filterChats(conversations, "groups", "")).forEach(push);
      return out;
    }
    if (view === "unread") {
      const mine = splitPinned(filterChats(conversations, "unread", ""));
      personal(mine.pinned).forEach(push);
      newest([...personal(mine.rest), ...member(inboxList.filter(isUnread))]).forEach(push);
      return out;
    }
    /* Varsayılan: sabitlenenler başta, sonra kişisel + üye mesajları tek akışta. */
    const { pinned, rest } = splitPinned(filterChats(conversations, "all", ""));
    personal(pinned).forEach(push);
    newest([...personal(rest), ...member(inboxList)]).forEach(push);
    if (counts.archive > 0) out.push({ type: "archive", key: "archive", count: counts.archive, unread: counts.archiveUnread });
    return out;
  }

  const unreadTotal = counts.unread + inboxUnread;

  /* Sabit yükseklikler: satırın konumu ölçmeden bilinir. */
  const headerHeight = searching ? BAR_HEIGHT : LARGE_TITLE_HEIGHT + (view !== "all" ? VIEW_CHIP_HEIGHT : 0);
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

  const activeQuery = view === "members" || view === "awaiting" ? inboxQuery : memberQuery;
  const refetch = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.chatConversations() });
    if (canInbox) void queryClient.invalidateQueries({ queryKey: ["chat", "admin"] });
  }, [canInbox, queryClient]);
  const refresh = useRefresh(refetch, { refreshing: activeQuery.isRefetching });

  /* ---------- gezinme ---------- */
  const open = useCallback(
    (conversation: ChatConversation, inbox: boolean) => {
      if (inbox) router.push(`/yonetim/sohbet/${conversation.id}` as never);
      else router.push({ pathname: "/sohbet/[id]", params: { id: String(conversation.id) } });
    },
    [router],
  );
  const openHit = useCallback((hit: ChatSearchHit) => router.push({ pathname: "/sohbet/[id]", params: { id: String(hit.conversation_id), mesaj: String(hit.id) } }), [router]);
  const onLongPress = useCallback((conversation: ChatConversation, inbox: boolean) => setRowMenu({ conversation, inbox }), []);
  const compose = useCallback(() => router.push((view === "members" || view === "awaiting" ? "/yonetim/sohbet/yeni" : "/sohbet/yeni") as never), [router, view]);
  const showArchive = useCallback(() => setView("archive"), []);
  const backToAll = useCallback(() => {
    setView("all");
    setInboxKind("all");
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, []);
  const pickView = useCallback((next: InboxView) => {
    setView(next);
    setInboxKind("all");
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
          router.push({ pathname: "/sohbet/[id]", params: { id: String(conversation.id) } });
        })
        .catch((error: unknown) => toast.show({ message: errorMessage(error), tone: "danger" }))
        .finally(() => {
          opening.current = false;
        });
    },
    [queryClient, router, toast],
  );

  /* Kaydırma eylemleri: uzun basma menüsündeki aynı eylemler. */
  const onSwipe = useCallback(
    (conversation: ChatConversation, action: SwipeAction, inbox = false) => {
      if (action === "archive") actions.archive(conversation);
      else if (action === "pin") actions.pin(conversation);
      else if (action === "mute") actions.mute(conversation);
      else if (action === "read") {
        if (inbox) {
          void adminChat
            .markRead(conversation.id)
            .then(() => void queryClient.invalidateQueries({ queryKey: ["chat", "admin"] }))
            .catch((error: unknown) => toast.show({ message: errorMessage(error), tone: "danger" }));
        } else actions.markRead(conversation);
      } else actions.markUnread(conversation);
    },
    [actions, queryClient, toast],
  );

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollY.setValue(event.nativeEvent.contentOffset.y);
      onScroll?.(event);
      fab.onScroll(event);
    },
    [fab, onScroll, scrollY],
  );

  const renderRow = useCallback(
    (item: Row) => {
      switch (item.type) {
        case "archive":
          return <ArchiveRow count={item.count} unread={item.unread} onPress={showArchive} />;
        case "section":
          return <InboxSection title={upperTR(item.title)} count={item.count} />;
        case "note":
          return <InboxNote text={item.text} />;
        case "hit":
          return <HitRow hit={item.hit} conversation={byId.get(item.hit.conversation_id)} query={query} onPress={openHit} />;
        case "person":
          return <PersonRow user={item.user} query={query} onPress={openPerson} />;
        default:
          return <ConversationRow conversation={item.conversation} inbox={item.inbox} meId={meId} onPress={open} onLongPress={onLongPress} onSwipe={onSwipe} />;
      }
    },
    [byId, meId, onLongPress, onSwipe, open, openHit, openPerson, query, showArchive],
  );
  /* İlk 9 satır sırayla aşağıdan belirir; görünüm değişince yeniden oynar. */
  const renderItem = useCallback(
    ({ item, index }: { item: Row; index: number }) => (
      <Reveal index={index} limit={9} distance={12} replayKey={searching ? "ara" : view}>
        {renderRow(item)}
      </Reveal>
    ),
    [renderRow, searching, view],
  );

  /* ---------- menüler ---------- */
  const markAllRead = useCallback(() => {
    const unread = conversations.filter((item) => !item.archived && isUnread(item));
    unread.forEach((item) => actions.markRead(item));
    toast.show({ message: unread.length ? `${unread.length} sohbet okundu sayıldı.` : "Okunmamış sohbet yok.", tone: "success" });
  }, [actions, conversations, toast]);

  const listMenu: MessageMenuItem[] = [
    ...(view !== "all" ? [{ key: "all", label: "Tüm mesajlar", icon: "chatbubbles-outline" as const, onPress: backToAll }] : []),
    ...(view !== "unread" ? [{ key: "v-unread", label: "Okunmamış", icon: "mail-unread-outline" as const, onPress: () => pickView("unread") }] : []),
    ...(view !== "groups" ? [{ key: "v-groups", label: "Gruplar", icon: "people-outline" as const, onPress: () => pickView("groups") }] : []),
    ...(canInbox && view !== "awaiting" ? [{ key: "v-awaiting", label: "Yanıt bekleyenler", icon: "time-outline" as const, onPress: () => pickView("awaiting") }] : []),
    ...(canInbox && view !== "members" ? [{ key: "v-members", label: "Üye mesajları", icon: "file-tray-full-outline" as const, onPress: () => pickView("members") }] : []),
    ...(view !== "archive" ? [{ key: "v-archive", label: "Arşiv", icon: "archive-outline" as const, onPress: () => pickView("archive") }] : []),
    { key: "group", label: "Yeni grup", icon: "person-add-outline", onPress: () => router.push({ pathname: "/sohbet/yeni", params: { sekme: "grup" } }) },
    { key: "starred", label: "Yıldızlı mesajlar", icon: "star-outline", onPress: () => router.push("/sohbet/yildizli" as never) },
    { key: "read", label: "Tümünü okundu say", icon: "checkmark-done-outline", onPress: markAllRead },
    ...(canCalls ? [{ key: "calls", label: "Arama kayıtları", icon: "recording-outline" as const, onPress: () => router.push("/yonetim/kayitlar") }] : []),
    ...(auth.isManagement ? [] : [{ key: "prefs", label: "Kimden mesaj kabul edeyim?", icon: "options-outline" as const, onPress: () => setPrefsOpen(true) }]),
    { key: "blocks", label: "Engellenenler", icon: "ban-outline", onPress: () => router.push("/engellenenler" as never) },
  ];

  const rowMenuItems = useMemo<MessageMenuItem[]>(() => {
    if (!rowMenu) return [];
    const c = rowMenu.conversation;
    if (rowMenu.inbox) {
      return isUnread(c)
        ? [
            {
              key: "read",
              label: "Okundu olarak işaretle",
              icon: "checkmark-done-outline",
              onPress: () =>
                void adminChat
                  .markRead(c.id)
                  .then(() => void queryClient.invalidateQueries({ queryKey: ["chat", "admin"] }))
                  .catch((error: unknown) => toast.show({ message: errorMessage(error), tone: "danger" })),
            },
          ]
        : [];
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
  }, [actions, queryClient, rowMenu, toast]);

  /* ---------- başlık ---------- */
  const openMenu = useCallback(() => setMenuOpen(true), []);
  const barActions = useMemo<InboxHeaderAction[]>(
    () => [...(headerActions ?? []), { icon: "ellipsis-horizontal", onPress: openMenu, accessibilityLabel: "Mesajlar menüsü: görünümler, yeni grup, yıldızlı mesajlar, ayarlar" }],
    [headerActions, openMenu],
  );

  const viewChip = view === "all" ? null : { label: VIEW_LABEL[view], onClear: backToAll };
  const listHead = searching ? (
    <View style={styles.barSpace} />
  ) : (
    <InboxLargeTitle title="Mesajlar" unread={unreadTotal} placeholder={canInbox ? "Sohbet, üye ya da mesaj ara" : "Sohbet, kişi ya da mesaj ara"} searchLabel="Sohbetlerde ve mesajlarda ara" onOpenSearch={openSearch} view={viewChip} inset={!embedded} />
  );

  /* ---------- ilk çizim: liste bir kez belirir ---------- */
  const fade = useRef(new Animated.Value(0)).current;
  const ready = !activeQuery.isLoading;
  useEffect(() => {
    if (!ready) return;
    Animated.timing(fade, { toValue: 1, duration: reduceMotion ? duration.instant : duration.base, easing: easing.decelerate, useNativeDriver: true }).start();
  }, [fade, ready, reduceMotion]);

  /* ---------- misafir ---------- */
  if (!auth.user) {
    if (!embedded) return <Redirect href="/giris" />;
    return (
      <View style={styles.pane}>
        <ChatStatusBar />
        <InboxHeader title="Mesajlar" actions={headerActions ?? []} searchable={false} searching={false} value="" placeholder="" onChangeText={setSearch} onCloseSearch={closeSearch} />
        <View style={styles.guest}>
          <InboxEmpty icon="chatbubbles-outline" title="Mesajların hesabına bağlı" body="Yönetimle, takımınla ve takım arkadaşlarınla yazışmak için giriş yap." action={{ label: "Giriş yap", onPress: () => router.push("/giris") }} />
        </View>
      </View>
    );
  }

  const searchEmpty = searching && !query;
  const searchBusy = searching && Boolean(query) && (search.trim() !== query || (deepSearch && (hits.isFetching || directory.isFetching)));
  const emptyTitle = searching
    ? "Sonuç bulunamadı"
    : view === "members" ? "Üye mesajı yok"
      : view === "awaiting" ? "Yanıt bekleyen mesaj yok"
        : view === "archive" ? "Arşiv boş"
          : view === "unread" ? "Okunmamış mesaj yok"
            : view === "groups" ? "Henüz grup yok" : "Henüz mesaj yok";
  const emptyBody = searching
    ? "Başka bir ad ya da kelime dene."
    : view === "members" || view === "awaiting" ? "Takım, oyuncu ve üyelerin ElitLig Yönetimi'ne yazdığı mesajlar burada toplanır."
      : view === "all" ? (auth.isManagement ? "Yönetimdeki arkadaşların, takım başkanları, oyuncular ve üyelerle yazışmaya başla." : "Yönetimle, takımınla ve takım arkadaşlarınla yazışmaya başla.")
        : "Tüm mesajlarına dönmek için başlığın altındaki etikete dokun.";

  const empty = searchEmpty ? (
    <InboxEmpty icon="search-outline" title={canInbox ? "Sohbet, üye ya da mesaj ara" : "Sohbet, kişi ya da mesaj ara"} body="Ad yaz ya da bir mesajda geçen kelimeyi ara; sonuca dokununca sohbet o mesajda açılır." />
  ) : searchBusy ? (
    <InboxNote text="Aranıyor…" />
  ) : (
    <InboxEmpty
      icon={searching ? "search-outline" : view === "archive" ? "archive-outline" : view === "members" || view === "awaiting" ? "file-tray-outline" : "chatbubbles-outline"}
      title={emptyTitle}
      body={emptyBody}
      action={searching ? undefined : view === "all" ? { label: "Yeni sohbet", icon: "create-outline", onPress: compose } : view === "members" || view === "awaiting" ? undefined : { label: "Tüm mesajlar", onPress: backToAll }}
    />
  );

  const content = (
    <View style={styles.pane}>
      <ChatStatusBar />
      <PresenceBridge userIds={presenceIds} />
      {activeQuery.isError && rows.length > 0 ? (
        <View style={styles.banner}>
          <ErrorState error={activeQuery.error} onRetry={refetch} variant="banner" />
        </View>
      ) : null}
      {activeQuery.isLoading ? (
        <View style={styles.pane}>
          {listHead}
          <InboxSkeleton />
        </View>
      ) : activeQuery.isError && rows.length === 0 && !searching ? (
        <View style={styles.pane}>
          {listHead}
          <ErrorState error={activeQuery.error} onRetry={refetch} />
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
            onScroll={handleScroll}
            scrollEventThrottle={16}
            contentContainerStyle={styles.list}
            refreshControl={searching ? undefined : refresh.control}
            initialNumToRender={11}
            maxToRenderPerBatch={8}
            updateCellsBatchingPeriod={50}
            windowSize={9}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={listHead}
            ListEmptyComponent={empty}
          />
        </Animated.View>
      )}
      <InboxHeader
        title="Mesajlar"
        onBack={embedded ? undefined : router.back}
        actions={barActions}
        searching={searching}
        value={search}
        placeholder={canInbox ? "Sohbet, üye ya da mesaj ara" : "Sohbet, kişi ya da mesaj ara"}
        searchLabel="Sohbetlerde ve mesajlarda ara"
        scrollY={scrollY}
        onChangeText={setSearch}
        onCloseSearch={closeSearch}
      />
      <InboxFab visible={fab.visible && !searching} bottom={(embedded ? 0 : insets.bottom) + space.lg} onPress={compose} />
      <ActionMenu visible={menuOpen} title="Mesajlar" items={listMenu} onClose={() => setMenuOpen(false)} />
      <ActionMenu visible={Boolean(rowMenu) && rowMenuItems.length > 0} title={rowMenu?.conversation.title} items={rowMenuItems} onClose={() => setRowMenu(null)} />
      {auth.isManagement ? null : <ChatPrefsSheet visible={prefsOpen} onClose={() => setPrefsOpen(false)} />}
    </View>
  );

  if (embedded) return content;
  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      {content}
    </SafeAreaView>
  );
}

const keyOf = (item: Row) => item.key;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  pane: { flex: 1, backgroundColor: colors.bg },
  guest: { flex: 1, paddingTop: BAR_HEIGHT },
  banner: { position: "absolute", top: BAR_HEIGHT, left: 0, right: 0, zIndex: 4 },
  barSpace: { height: BAR_HEIGHT },
  /* Alt boşluk: son satır yüzen düğmenin altında kalmasın. */
  list: { paddingBottom: space.giant * 2, flexGrow: 1 },
});
