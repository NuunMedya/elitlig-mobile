/**
 * SOHBETLER — WhatsApp düzeninde sohbet listesi (web ve masaüstü Mesajlar ile
 * aynı süzgeçler ve kurallar).
 *
 *   · BAŞLIK: büyük "Mesajlar", sağda çıplak eylemler (bildirim zili, yeni
 *     sohbet, menü). Okunmamış özeti cümleyle değil hap sayaçları ve satır
 *     rozetleriyle söylenir. Çizimi `InboxChrome.tsx` içindedir.
 *   · ARAMA: başlığın altındaki alana dokununca ekranı devralır; sonuçlar
 *     SOHBETLER (ad eşleşmesi, arşiv dahil) · KİŞİLER (rehberde olup henüz
 *     sohbeti olmayanlar; dokununca sohbet açılır) · MESAJLAR (2+ harf, tüm
 *     sohbetlerin mesajları; dokununca sohbet o mesajda açılır) diye gruplanır.
 *   · SÜZGEÇLER: Tümü · Okunmamış · Sabitlenen · Gruplar · Üye mesajları
 *     (messages.view) · Arşiv. Haplar listeyle birlikte kayar.
 *   · SATIR: `InboxRow.tsx` — 54 px avatar, ad + saat, tik + önizleme, sağda
 *     bahsetme / sessiz / sabit / okunmamış sayacı; satırlar arasında ayraç yok.
 *     Sabitlenenler üsttedir; arşiv varsa en üstte "Arşivlenmiş" satırı durur.
 *   · SIRALAMA (tek kural, `lib/chatUtils.ts`): her listede (sohbetler, üye
 *     mesajları, arama, arşiv, hızlı erişim) son mesaj zamanına göre en yeni
 *     üstte. Yalnız elle sabitlenenler ayrı "Sabitlenen" grubunda üstte durur,
 *     kendi içinde de en yeni üsttedir. Okunmamış / bekleyen / sessiz olmak
 *     sırayı DEĞİŞTİRMEZ; durum renkle söylenir (mor şerit + sayaç, turuncu
 *     bekleyen, soluk sessiz, tik renkleri). Özet karoları ve renk lejantı
 *     `InboxSummary.tsx`tedir. Yeni mesajla satır en üste kayar
 *     (Reanimated `itemLayoutAnimation`; "hareketi azalt"ta kapalı).
 *   · KAYDIRMA: sağa çek → okundu / okunmadı, daha uzağa → sabitle; sola çek →
 *     arşivle, daha uzağa → sessiz. Aynı eylemler uzun basma menüsünde de vardır.
 *     Üye mesajında yalnız okundu kaydırması. (Çoklu seçim yoktur.)
 *   · Sağ altta yüzen "yeni sohbet" düğmesi; menüde yeni grup, yıldızlı
 *     mesajlar, tümünü okundu say, mesaj tercihleri, engellenenler, (yetkiyle)
 *     arama kayıtları.
 *
 * ÜYE MESAJLARI: üyelerin "ElitLig Yönetimi" sohbetleri ortak gelen kutusudur
 * (/api/admin/chat); Yanıt bekleyen / Okunmamış / Takımlar / Oyuncular /
 * Üyeler alt süzgeci. Satırda gönderen (kişi / takım · il) ve "Bekliyor · 3 sa"
 * rozeti; okunmamış ve en uzun bekleyen üstte. Sohbetlerim listesinin başında
 * okunmamış ya da yanıt bekleyen varsa göze çarpan "Üye mesajları" satırı
 * durur. Eski talep
 * kartıyla biten ve ekip (staff) sohbetleri burada listelenmez — ekip
 * sohbetleri zaten kişisel listededir (masaüstü `inboxThreads` kuralı).
 *
 * PERFORMANS: liste sanaldır ve satır yükseklikleri sabittir (`getItemLayout`).
 * Satır `memo`dur; yazıyor…, taslak ve çevrimiçi durumunu satır KENDİ okur
 * (useSyncExternalStore) — bu olaylar listeyi yeniden çizmez. Satırlara giriş
 * animasyonu yalnız ilk 8 satırda (Reveal) vardır.
 */

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Redirect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, BackHandler, Keyboard, StyleSheet, View, type FlatList, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import ReAnimated, { LinearTransition } from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { ChatPrefsSheet } from "@/components/chat/ChatPrefsSheet";
import { FILTER_BAR_HEIGHT, FilterPills, InboxFab, InboxHeader, type FilterPillItem, type InboxHeaderAction } from "@/components/chat/InboxChrome";
import { InboxLegend, InboxSummary, LEGEND_HEIGHT, SUMMARY_HEIGHT } from "@/components/chat/InboxSummary";
import { PresenceBridge } from "@/components/chat/inboxPresence";
import {
  ArchiveRow,
  ConversationRow,
  MemberInboxRow,
  HitRow,
  INBOX_ARCHIVE_HEIGHT,
  INBOX_NOTE_HEIGHT,
  INBOX_MEMBER_ROW_HEIGHT,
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
import { ActionMenu, type MessageMenuItem } from "@/components/chat/MessageSheets";
import { useConversationActions } from "@/components/chat/useConversationActions";
import { ChatStatusBar, EmptyState, ErrorState, errorMessage, useRefresh } from "@/components/chat/kit";
import { Reveal, useFabAutoHide, useReduceMotion, useToast } from "@/components/ui";
import { useAdminConversations, useConversations } from "@/hooks/useChat";
import { hasAnyPermission } from "@/lib/admin/access";
import { adminChat, getDirectory, openConversation, searchMessages, type ChatConversation, type ChatSearchHit, type ChatUser } from "@/lib/api/chat";
import { byRecency, chatCounts, filterChats, isUnread, lastActivity, sortChats, splitPinned, type ChatFilter } from "@/lib/chatUtils";
import { isAwaiting, sortMemberThreads } from "@/lib/memberInbox";
import { queryKeys } from "@/lib/queryKeys";
import { useAuth } from "@/providers/AuthProvider";
import { colors } from "@/lib/chatPalette";
import { duration, easing, space, upperTR } from "@/theme";

type Filter = ChatFilter | "inbox";
export type InboxKind = "all" | "awaiting" | "unread" | "team" | "player" | "member";

const INBOX_KINDS: [InboxKind, string][] = [
  ["all", "Tümü"],
  ["awaiting", "Yanıt bekleyen"],
  ["unread", "Okunmamış"],
  ["team", "Takımlar"],
  ["player", "Oyuncular"],
  ["member", "Üyeler"],
];
const inKind = (item: ChatConversation, kind: InboxKind) =>
  kind === "all" ? true : kind === "awaiting" ? isAwaiting(item) : kind === "unread" ? isUnread(item) : (item.entity?.kind ?? "member") === kind;
const INBOX_SUB_HEIGHT = FILTER_BAR_HEIGHT - space.sm;
const MAX_PEOPLE = 8;
const MAX_HITS = 40;
const normalize = (value: string) => value.toLocaleLowerCase("tr-TR");

type Row =
  | { type: "archive"; key: string; count: number; unread: number }
  | { type: "members"; key: string; unread: number; awaiting: number }
  | { type: "chat"; key: string; conversation: ChatConversation; inbox: boolean; position?: RowPosition }
  | { type: "section"; key: string; title: string; count?: number; icon?: keyof typeof Ionicons.glyphMap }
  | { type: "hit"; key: string; hit: ChatSearchHit; position?: RowPosition }
  | { type: "person"; key: string; user: ChatUser; position?: RowPosition }
  | { type: "note"; key: string; text: string };

/** Hızlı erişim şeridindeki en çok sohbet. */
const MAX_RAIL = 10;

/**
 * Ardışık sohbet / sonuç / kişi satırları tek kart olur: ilk satır üst, son
 * satır alt köşeleri yuvarlar. Bölüm başlığı, not ve arşiv satırı kartı böler.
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

const rowHeight = (row: Row): number =>
  row.type === "archive" || row.type === "members" ? INBOX_ARCHIVE_HEIGHT : row.type === "section" ? INBOX_SECTION_HEIGHT : row.type === "note" ? INBOX_NOTE_HEIGHT : row.type === "chat" && row.inbox ? INBOX_MEMBER_ROW_HEIGHT : INBOX_ROW_HEIGHT;

export interface ChatInboxProps {
  /** Açılışta "Üye mesajları" süzgeci seçili gelir (messages.view gerekir). */
  admin?: boolean;
  /** Üye mesajlarında açılış alt süzgeci (ör. "awaiting": yanıt bekleyenler). */
  inboxView?: InboxKind;
  /** Sekme kökünde çizilir: geri oku yoktur, güvenli alanı ekran verir. */
  embedded?: boolean;
  /** Başlıkta "yeni sohbet" ve menüden ÖNCE duran eylemler (ör. bildirim zili). */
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

  const meId = auth.user?.id ?? null;
  const canInbox = auth.isManagement && hasAnyPermission(auth.user, ["messages.view"]);
  const canCalls = auth.isManagement && hasAnyPermission(auth.user, ["messages.calls_view"]);
  const [filter, setFilter] = useState<Filter>(admin && canInbox ? "inbox" : "all");
  const [inboxKind, setInboxKind] = useState<InboxKind>(inboxView ?? "all");
  const [searching, setSearching] = useState(false);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [rowMenu, setRowMenu] = useState<{ conversation: ChatConversation; inbox: boolean } | null>(null);

  useEffect(() => {
    if (admin && canInbox) setFilter("inbox");
  }, [admin, canInbox]);
  useEffect(() => {
    if (inboxView) setInboxKind(inboxView);
  }, [inboxView]);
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
  const inboxAwaiting = useMemo(() => inboxList.filter(isAwaiting).length, [inboxList]);
  const byId = useMemo(() => new Map(conversations.map((item) => [item.id, item])), [conversations]);

  const deepSearch = Boolean(auth.user) && searching && query.length >= 2 && filter !== "inbox";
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
  [conversations, counts.archive, counts.archiveUnread, filter, hits.data, hits.isFetching, inboxAwaiting, inboxKind, inboxList, inboxUnread, people, query, searching]);
  function buildRows(): Row[] {
    const out: Row[] = [];
    const needle = normalize(query);
    const inboxRows = () =>
      sortMemberThreads(
        inboxList
          .filter((item) => inKind(item, inboxKind))
          .filter((item) => !needle || normalize(`${item.title} ${item.subtitle ?? ""} ${item.entity?.name ?? ""} ${item.member?.person_name ?? ""} ${item.member?.city ?? ""} ${item.last_message?.body ?? ""}`).includes(needle)),
      );

    if (searching) {
      if (!needle) return out;
      if (filter === "inbox") {
        const found = inboxRows();
        if (found.length) out.push({ type: "section", key: "s-inbox", title: "Üye mesajları", count: found.length });
        found.forEach((conversation) => out.push({ type: "chat", key: `i${conversation.id}`, conversation, inbox: true }));
        return out;
      }
      const chats = conversations.slice().sort(byRecency).filter((item) => normalize(`${item.title} ${item.subtitle ?? ""} ${item.other_user?.team_name ?? ""} ${item.entity?.name ?? ""}`).includes(needle));
      if (chats.length) {
        out.push({ type: "section", key: "s-chats", title: "Sohbetler", count: chats.length });
        chats.forEach((conversation) => out.push({ type: "chat", key: `p${conversation.id}`, conversation, inbox: false }));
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

    if (filter === "inbox") {
      inboxRows().forEach((conversation) => out.push({ type: "chat", key: `i${conversation.id}`, conversation, inbox: true }));
      return out;
    }
    if (filter === "all" && (inboxUnread > 0 || inboxAwaiting > 0)) out.push({ type: "members", key: "members", unread: inboxUnread, awaiting: inboxAwaiting });
    if (filter === "all" && counts.archive > 0) out.push({ type: "archive", key: "archive", count: counts.archive, unread: counts.archiveUnread });
    const sorted = filterChats(conversations, filter, "");
    const { pinned, rest } = splitPinned(sorted);
    const grouped = filter !== "archive" && filter !== "pinned" && pinned.length > 0 && rest.length > 0;
    if (grouped) out.push({ type: "section", key: "s-pinned", title: "Sabitlenen", count: pinned.length, icon: "pin" });
    pinned.forEach((conversation) => out.push({ type: "chat", key: `p${conversation.id}`, conversation, inbox: false }));
    if (grouped) out.push({ type: "section", key: "s-recent", title: "Son mesajlar", count: rest.length });
    rest.forEach((conversation) => out.push({ type: "chat", key: `p${conversation.id}`, conversation, inbox: false }));
    return out;
  }

  /* Hızlı erişim: sabitlenenler önce, sonra en yeni konuşmalar (okunmamış sırayı değiştirmez). */
  const showRail = !searching && filter === "all" && conversations.filter((item) => !item.archived).length >= 3;
  const railItems = useMemo(
    () =>
      showRail
        ? sortChats(conversations.filter((item) => !item.archived)).slice(0, MAX_RAIL)
        : [],
    [conversations, showRail],
  );
  const unreadMessages = useMemo(() => conversations.filter((item) => !item.archived && !item.muted).reduce((sum, item) => sum + (item.unread || 0), 0), [conversations]);

  /* Başlık özeti: okunmamış · yanıt bekleyen · bugün (bulunulan listeye göre). */
  const summary = useMemo(() => {
    const scope = filter === "inbox" ? inboxList : conversations.filter((item) => !item.archived);
    const todayKey = new Date().toDateString();
    return {
      unread: filter === "inbox" ? inboxUnread : counts.unread,
      awaiting: canInbox ? inboxAwaiting : null,
      today: scope.filter((item) => lastActivity(item) > 0 && new Date(lastActivity(item)).toDateString() === todayKey).length,
    };
  }, [canInbox, conversations, counts.unread, filter, inboxAwaiting, inboxList, inboxUnread]);

  /* Sabit yükseklikler: satırın konumu ölçmeden bilinir. */
  const headerHeight = searching ? 0 : (showRail ? QUICK_RAIL_HEIGHT : 0) + SUMMARY_HEIGHT + (legendOpen ? LEGEND_HEIGHT : 0) + FILTER_BAR_HEIGHT + (filter === "inbox" ? INBOX_SUB_HEIGHT : 0) + LIST_GAP;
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

  const activeQuery = filter === "inbox" ? inboxQuery : memberQuery;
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
  const compose = useCallback(() => router.push((filter === "inbox" ? "/yonetim/sohbet/yeni" : "/sohbet/yeni") as never), [filter, router]);
  const showArchive = useCallback(() => setFilter("archive"), []);
  const showMembers = useCallback(() => {
    setFilter("inbox");
    setInboxKind(inboxAwaiting > 0 ? "awaiting" : "unread");
  }, [inboxAwaiting]);

  const showUnread = useCallback(() => {
    if (filter === "inbox") setInboxKind("unread");
    else setFilter("unread");
  }, [filter]);
  const toggleLegend = useCallback(() => setLegendOpen((value) => !value), []);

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
      onScroll?.(event);
      fab.onScroll(event);
    },
    [fab, onScroll],
  );

  const renderRow = useCallback(
    (item: Row) => {
      switch (item.type) {
        case "archive":
          return <ArchiveRow count={item.count} unread={item.unread} onPress={showArchive} />;
        case "members":
          return <MemberInboxRow unread={item.unread} awaiting={item.awaiting} onPress={showMembers} />;
        case "section":
          return <InboxSection title={upperTR(item.title)} count={item.count} icon={item.icon} />;
        case "note":
          return <InboxNote text={item.text} />;
        case "hit":
          return <HitRow hit={item.hit} conversation={byId.get(item.hit.conversation_id)} query={query} onPress={openHit} position={item.position} />;
        case "person":
          return <PersonRow user={item.user} query={query} onPress={openPerson} position={item.position} />;
        default:
          return <ConversationRow conversation={item.conversation} inbox={item.inbox} meId={meId} onPress={open} onLongPress={onLongPress} position={item.position} onSwipe={onSwipe} />;
      }
    },
    [byId, meId, onLongPress, onSwipe, open, openHit, openPerson, query, showArchive, showMembers],
  );
  /* İlk 8 satır sırayla aşağıdan belirir; süzgeç değişince yeniden oynar. */
  const renderItem = useCallback(
    ({ item, index }: { item: Row; index: number }) => (
      <Reveal index={index} limit={8} distance={14} replayKey={searching ? "ara" : filter}>
        {renderRow(item)}
      </Reveal>
    ),
    [filter, renderRow, searching],
  );

  /* ---------- menüler ---------- */
  const markAllRead = useCallback(() => {
    const unread = conversations.filter((item) => !item.archived && isUnread(item));
    unread.forEach((item) => actions.markRead(item));
    toast.show({ message: unread.length ? `${unread.length} sohbet okundu sayıldı.` : "Okunmamış sohbet yok.", tone: "success" });
  }, [actions, conversations, toast]);

  const listMenu: MessageMenuItem[] = [
    { key: "group", label: "Yeni grup", icon: "people-outline", onPress: () => router.push({ pathname: "/sohbet/yeni", params: { sekme: "grup" } }) },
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

  /* ---------- başlık ve haplar ---------- */
  const openMenu = useCallback(() => setMenuOpen(true), []);
  const barActions = useMemo<InboxHeaderAction[]>(
    () => [
      ...(headerActions ?? []),
      { icon: "create-outline", onPress: compose, accessibilityLabel: "Yeni sohbet" },
      { icon: "ellipsis-vertical", onPress: openMenu, accessibilityLabel: "Mesajlar menüsü: yeni grup, yıldızlı mesajlar, ayarlar" },
    ],
    [compose, headerActions, openMenu],
  );

  const filterItems = useMemo<FilterPillItem<Filter>[]>(() => {
    const items: (FilterPillItem<Filter> | false)[] = [
      { key: "all", label: "Tümü" },
      { key: "unread", label: "Okunmamış", count: counts.unread || undefined },
      (counts.pinned > 0 || filter === "pinned") && { key: "pinned", label: "Sabitlenen", count: counts.pinned || undefined },
      { key: "groups", label: "Gruplar", count: counts.groups || undefined },
      canInbox && { key: "inbox", label: "Üye mesajları", icon: "file-tray-full-outline", count: inboxUnread || inboxAwaiting || undefined },
      (counts.archive > 0 || filter === "archive") && { key: "archive", label: "Arşiv", count: counts.archive || undefined },
    ];
    return items.filter(Boolean) as FilterPillItem<Filter>[];
  }, [canInbox, counts.archive, counts.groups, counts.pinned, counts.unread, filter, inboxAwaiting, inboxUnread]);

  const kindItems = useMemo<FilterPillItem<InboxKind>[]>(
    () =>
      INBOX_KINDS.map(([key, label]) => ({
        key,
        label,
        count:
          key === "all"
            ? undefined
            : key === "awaiting" || key === "unread"
              ? inboxList.filter((item) => inKind(item, key)).length || undefined
              : inboxList.filter((item) => inKind(item, key) && isUnread(item)).length || undefined,
      })),
    [inboxList],
  );

  const pickFilter = useCallback((next: Filter) => {
    setFilter(next);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, []);

  const chips = useMemo(
    () =>
      searching ? null : (
        <View style={styles.listHead}>
          <InboxSummary
            unread={summary.unread}
            awaiting={summary.awaiting}
            today={summary.today}
            activeFilter={filter === "unread" || (filter === "inbox" && inboxKind === "unread") ? "unread" : filter === "inbox" && inboxKind === "awaiting" ? "awaiting" : null}
            onUnread={showUnread}
            onAwaiting={showMembers}
            legendOpen={legendOpen}
            onToggleLegend={toggleLegend}
          />
          {legendOpen ? <InboxLegend /> : null}
          {showRail ? <QuickRail items={railItems} unread={unreadMessages} onPress={open} /> : null}
          <FilterPills items={filterItems} value={filter} onChange={pickFilter} accessibilityLabel="Sohbet süzgeçleri" />
          {filter === "inbox" ? <FilterPills items={kindItems} value={inboxKind} onChange={setInboxKind} secondary accessibilityLabel="Üye mesajı türü" /> : null}
        </View>
      ),
    [filter, filterItems, inboxKind, kindItems, legendOpen, open, pickFilter, railItems, searching, showMembers, showRail, showUnread, summary, toggleLegend, unreadMessages],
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
        <InboxHeader title="Mesajlar" actions={headerActions ?? []} searchable={false} searching={false} value="" placeholder="" onChangeText={setSearch} onOpenSearch={openSearch} onCloseSearch={closeSearch} />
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
    : filter === "inbox" ? (inboxKind === "awaiting" ? "Yanıt bekleyen üye mesajı yok" : inboxKind === "unread" ? "Okunmamış üye mesajı yok" : "Üye mesajı yok")
      : filter === "archive" ? "Arşiv boş"
        : filter === "unread" ? "Okunmamış sohbet yok"
          : filter === "groups" ? "Henüz grup yok"
            : filter === "pinned" ? "Sabitlenen sohbet yok" : "Henüz sohbet yok";
  const emptyBody = searching
    ? "Başka bir ad ya da kelime dene."
    : filter === "inbox" ? "Takım, oyuncu ve üyelerin Elitlig Yönetimi'ne yazdığı mesajlar burada toplanır. Onay bekleyen talepler Talepler'dedir."
      : filter === "all" ? (auth.isManagement ? "Yönetimdeki arkadaşların, takım başkanları, oyuncular ve üyelerle yazışmaya başla." : "Yönetimle, takımınla ve takım arkadaşlarınla yazışmaya başla.")
        : "Bütün sohbetlerine dönmek için Tümü'ne dokun.";

  const empty = searchEmpty ? (
    <EmptyState
      icon="search-outline"
      title={filter === "inbox" ? "Üye mesajlarında ara" : "Sohbet, kişi ya da mesaj ara"}
      body={filter === "inbox" ? "Takım, oyuncu ya da üye adını yaz." : "Ad yaz ya da bir mesajda geçen kelimeyi ara; sonuca dokununca sohbet o mesajda açılır."}
      variant="inline"
    />
  ) : searchBusy ? (
    <InboxNote text="Aranıyor…" />
  ) : (
    <EmptyState
      icon={searching ? "search-outline" : filter === "inbox" ? "file-tray-outline" : filter === "archive" ? "archive-outline" : "chatbubbles-outline"}
      title={emptyTitle}
      body={emptyBody}
      variant={searching ? "inline" : "screen"}
      action={searching ? undefined : filter === "all" ? { label: "Yeni sohbet", onPress: compose } : filter === "inbox" ? undefined : { label: "Tümünü göster", onPress: () => setFilter("all") }}
    />
  );

  const content = (
    <View style={styles.pane}>
      <ChatStatusBar />
      <PresenceBridge userIds={presenceIds} />
      <InboxHeader
        title="Mesajlar"
        onBack={embedded ? undefined : router.back}
        actions={barActions}
        searching={searching}
        value={search}
        placeholder={filter === "inbox" ? "Takım, oyuncu ya da üye ara" : "Ara…"}
        searchLabel={filter === "inbox" ? undefined : "Sohbetlerde ve mesajlarda ara"}
        onChangeText={setSearch}
        onOpenSearch={openSearch}
        onCloseSearch={closeSearch}
      />
      {activeQuery.isError && rows.length > 0 ? <ErrorState error={activeQuery.error} onRetry={refetch} variant="banner" /> : null}
      {activeQuery.isLoading ? (
        <View style={styles.pane}>
          {chips}
          <InboxSkeleton />
        </View>
      ) : activeQuery.isError && rows.length === 0 && !searching ? (
        <View style={styles.pane}>
          {chips}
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
            ListHeaderComponent={chips}
            ListEmptyComponent={empty}
          />
        </Animated.View>
      )}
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
/** Süzgeç şeridi ile ilk kart arasındaki boşluk. */
const LIST_GAP = space.xs;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  pane: { flex: 1 },
  /* Alt boşluk: son satır yüzen düğmenin altında kalmasın. */
  list: { paddingBottom: space.giant * 2, flexGrow: 1 },
  listHead: { paddingBottom: LIST_GAP },
});
