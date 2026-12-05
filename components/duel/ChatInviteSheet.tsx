/**
 * "Mesajla davet et" alt sayfası — penaltı düellosu ve ELITELEAGUE için ortak.
 *
 * Kullanıcıyı Mesajlar sayfasına ATMAZ: açılır açılmaz davet edilebilecek
 * kişiler listelenir. Üstte arama, altında son sohbetler (en yeni üstte,
 * birebir + gruplar), sonra kişiler (rehber + takım arkadaşları / eski rakipler).
 *
 *   · Satıra dokun       → seç / bırak (çoklu seçim), altta "Gönder (n)".
 *   · Satırdaki uçak     → o kişiye hemen gönder (hızlı yol).
 *   · Gönderilen satır   → "Gönderildi" tiki; kullanıcı aynı ekranda kalır.
 *
 * GÖNDERİM
 *   penalti      createDuel({ via: "chat", conversation_id, game }) — sunucu
 *                sohbete düello kartını düşürür.
 *   eliteleague  Lobinin davet kodu + elitlig://duello/KOD bağlantısı
 *                (eliteShareText) sohbete düz mesaj olarak gider; bağlantıya
 *                dokunan lobiye katılır (JoinByCode → /eliteleague?duel=).
 *                Lobi ve kullanıcı yerinde kalır.
 * Sohbeti olmayan kişi için önce birebir sohbet açılır (odaya gidilmez).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, FlatList, StyleSheet, Text, View } from "react-native";

import { Avatar, BottomSheet, Button, EmptyState, Input, Reveal, SkeletonListRow, Touchable, errorMessage, useReduceMotion, useToast } from "@/components/ui";
import { getConversations, getDirectory, openConversation, sendMessage, type ChatConversation, type ChatUser } from "@/lib/api/chat";
import { createDuel, eliteShareText, getDuelCandidates, type DuelGame } from "@/lib/api/duels";
import { mediaUrl } from "@/lib/format";
import { haptics } from "@/lib/haptics";
import { queryKeys } from "@/lib/queryKeys";
import { colors, hairline, radius, space, spring, textScale, type } from "@/theme";

export interface ChatInviteSheetProps {
  visible: boolean;
  onClose: () => void;
  game: DuelGame;
  /** ELITELEAGUE: lobinin kodu ve paylaşım metni için gerekenler. */
  elite?: { code: string | null; hostName?: string | null; setupText?: string };
}

type Entry =
  | { kind: "conv"; key: string; conversationId: number; title: string; subtitle: string; avatar: string | null; userId: number | null }
  | { kind: "person"; key: string; userId: number; title: string; subtitle: string; avatar: string | null };
type Row = { kind: "header"; key: string; label: string } | Entry;

const SKIP_TYPES = new Set(["management", "admin"]);

const convKey = (id: number) => `c:${id}`;
const personKey = (id: number) => `u:${id}`;

function convSubtitle(conv: ChatConversation): string {
  if (conv.type === "group") return `Grup · ${conv.participants.length} kişi`;
  if (conv.type === "team") return "Takım sohbeti";
  return conv.other_user?.subtitle || "Birebir";
}

export function ChatInviteSheet({ visible, onClose, game, elite }: ChatInviteSheetProps) {
  const toast = useToast();
  const client = useQueryClient();
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [sent, setSent] = useState<Record<string, true>>({});
  const [busy, setBusy] = useState<Record<string, true>>({});

  /* Her açılışta temiz başla. */
  useEffect(() => {
    if (!visible) return;
    setSearch("");
    setTerm("");
    setSelected([]);
    setSent({});
    setBusy({});
  }, [visible]);
  useEffect(() => {
    const t = setTimeout(() => setTerm(search.trim().replace(/^@/, "")), 300);
    return () => clearTimeout(t);
  }, [search]);

  const convs = useQuery({ queryKey: [...queryKeys.chatConversations(), "invite"], queryFn: getConversations, enabled: visible, staleTime: 15_000 });
  const directory = useQuery({ queryKey: queryKeys.chatDirectory(term), queryFn: () => getDirectory(term), enabled: visible, staleTime: 60_000 });
  const candidates = useQuery({ queryKey: queryKeys.duelCandidates(term), queryFn: () => getDuelCandidates(term || undefined), enabled: visible, staleTime: 60_000 });

  const rows = useMemo<Row[]>(() => {
    const needle = term.toLocaleLowerCase("tr");
    const match = (text: string) => !needle || text.toLocaleLowerCase("tr").includes(needle);

    const recent = (convs.data?.conversations ?? [])
      .filter((c) => !SKIP_TYPES.has(c.type) && !c.is_admin_feed && !c.archived && c.can_write !== false && !c.blocked_by_me && !c.blocked_me && !c.removed)
      .filter((c) => match(c.title) || match(c.other_user?.name ?? ""))
      .sort((a, b) => Date.parse(b.last_message_at ?? b.created_at ?? "") - Date.parse(a.last_message_at ?? a.created_at ?? ""))
      .map<Entry>((c) => ({
        kind: "conv",
        key: convKey(c.id),
        conversationId: c.id,
        title: c.title,
        subtitle: convSubtitle(c),
        avatar: c.avatar ?? c.other_user?.avatar ?? null,
        userId: c.type === "direct" ? c.other_user?.user_id ?? null : null,
      }));
    const haveDirect = new Set(recent.map((r) => (r.kind === "conv" ? r.userId : null)).filter((v): v is number => v != null));

    const people = new Map<number, Entry>();
    const add = (id: number, title: string, subtitle: string, avatar: string | null) => {
      if (!id || haveDirect.has(id) || people.has(id)) return;
      people.set(id, { kind: "person", key: personKey(id), userId: id, title, subtitle, avatar });
    };
    for (const c of candidates.data?.items ?? []) {
      add(c.user_id, c.name, [c.teammate ? "Takım arkadaşın" : c.recent ? "Eski rakibin" : null, c.team_name].filter(Boolean).join(" · ") || (c.username ? `@${c.username}` : "Üye"), c.avatar);
    }
    const dir = directory.data;
    const users: ChatUser[] = [...(dir?.managers ?? []), ...(dir?.players ?? []), ...(dir?.staff ?? []), ...(dir?.members ?? [])];
    for (const u of users) add(u.user_id, u.name, u.subtitle || u.team_name || "Üye", u.avatar);

    const out: Row[] = [];
    if (recent.length) out.push({ kind: "header", key: "h-recent", label: "SON SOHBETLER" }, ...recent);
    if (people.size) out.push({ kind: "header", key: "h-people", label: needle ? "KİŞİLER" : "KİŞİLER VE TAKIM ARKADAŞLARI" }, ...people.values());
    return out;
  }, [convs.data, directory.data, candidates.data, term]);

  const entries = useMemo(() => new Map(rows.filter((r): r is Entry => r.kind !== "header").map((r) => [r.key, r])), [rows]);

  const toggle = useCallback((key: string) => {
    haptics.select();
    setSelected((cur) => (cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key]));
  }, []);

  /** Tek hedefe gönderir; başarıda true. */
  const deliver = useCallback(
    async (entry: Entry): Promise<boolean> => {
      try {
        let conversationId = entry.kind === "conv" ? entry.conversationId : 0;
        if (!conversationId && entry.kind === "person") {
          const { conversation } = await openConversation({ type: "direct", user_id: entry.userId });
          conversationId = conversation.id;
        }
        if (game === "eliteleague") {
          if (!elite?.code) throw new Error("Davet kodu henüz hazır değil.");
          await sendMessage(conversationId, { kind: "text", body: eliteShareText(elite.code, elite.hostName, elite.setupText) });
        } else {
          await createDuel({ via: "chat", conversation_id: conversationId, game: "penalti" });
        }
        return true;
      } catch (error) {
        toast.show({ message: `${entry.title}: ${errorMessage(error)}`, tone: "danger" });
        return false;
      }
    },
    [elite, game, toast],
  );

  const run = useCallback(
    async (keys: string[]) => {
      const targets = keys.map((k) => entries.get(k)).filter((e): e is Entry => Boolean(e));
      if (!targets.length) return;
      setBusy((cur) => ({ ...cur, ...Object.fromEntries(targets.map((t) => [t.key, true as const])) }));
      const results = await Promise.all(targets.map(async (t) => ({ t, ok: await deliver(t) })));
      const ok = results.filter((r) => r.ok).map((r) => r.t);
      setBusy((cur) => {
        const next = { ...cur };
        targets.forEach((t) => delete next[t.key]);
        return next;
      });
      if (ok.length) {
        haptics.success();
        setSent((cur) => ({ ...cur, ...Object.fromEntries(ok.map((t) => [t.key, true as const])) }));
        setSelected((cur) => cur.filter((k) => !ok.some((t) => t.key === k)));
        toast.show({
          message: ok.length === 1 ? `Davet ${ok[0].title} kişisine gönderildi.` : `Davet ${ok.length} sohbete gönderildi.`,
          tone: "success",
          icon: "paper-plane",
        });
        void client.invalidateQueries({ queryKey: queryKeys.chatConversations() });
        void client.invalidateQueries({ queryKey: queryKeys.duels() });
      }
    },
    [client, deliver, entries, toast],
  );

  const pending = selected.filter((k) => !sent[k]);
  const loading = (convs.isLoading || directory.isLoading) && !rows.length;
  const gameLabel = game === "eliteleague" ? "ELITELEAGUE maçına" : "penaltı düellosuna";

  const renderItem = useCallback(
    ({ item, index }: { item: Row; index: number }) => {
      if (item.kind === "header") {
        return (
          <Text style={styles.header} {...textScale.badge}>
            {item.label}
          </Text>
        );
      }
      return (
        <Reveal index={index} limit={9} distance={8}>
          <InviteRow
            entry={item}
            selected={selected.includes(item.key)}
            sent={Boolean(sent[item.key])}
            busy={Boolean(busy[item.key])}
            onToggle={toggle}
            onQuick={(key) => void run([key])}
          />
        </Reveal>
      );
    },
    [busy, run, selected, sent, toggle],
  );

  const footer = (
    <View style={styles.footer}>
      <Button
        label={pending.length ? `Gönder (${pending.length})` : "Kişi seç"}
        icon="paper-plane"
        fullWidth
        disabled={!pending.length}
        loading={pending.some((k) => busy[k])}
        onPress={() => void run(pending)}
        haptic="medium"
      />
    </View>
  );

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Mesajla davet et" snap="full" scrollable={false} footer={footer}>
      <View style={styles.wrap}>
      <Text style={styles.lead} {...textScale.long}>
        Sohbetten ya da kişiler arasından seç; {gameLabel} çağıran davet mesajı hemen gider. Bu ekrandan ayrılmazsın.
      </Text>
      <Input value={search} onChangeText={setSearch} placeholder="Kişi ya da sohbet ara" autoCapitalize="none" autoCorrect={false} variant="search" containerStyle={styles.search} accessibilityLabel="Kişi ya da sohbet ara" />
      {loading ? (
        <SkeletonListRow count={6} />
      ) : rows.length ? (
        <FlatList data={rows} keyExtractor={(r) => r.key} renderItem={renderItem} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} contentContainerStyle={styles.list} initialNumToRender={12} />
      ) : (
        <EmptyState
          icon="people-outline"
          title={term ? "Eşleşen kimse yok" : "Henüz kimse yok"}
          body={term ? "Başka bir ad ya da kullanıcı adı dene." : "Sohbetlerin ve takım arkadaşların burada listelenir."}
        />
      )}
      </View>
    </BottomSheet>
  );
}

/* ───────────────────────────── satır ───────────────────────────── */

const InviteRow = memo(function InviteRow({
  entry,
  selected,
  sent,
  busy,
  onToggle,
  onQuick,
}: {
  entry: Entry;
  selected: boolean;
  sent: boolean;
  busy: boolean;
  onToggle: (key: string) => void;
  onQuick: (key: string) => void;
}) {
  const reduce = useReduceMotion();
  const pop = useRef(new Animated.Value(selected || sent ? 1 : 0)).current;
  useEffect(() => {
    const to = selected || sent ? 1 : 0;
    if (reduce) {
      pop.setValue(to);
      return;
    }
    Animated.spring(pop, { toValue: to, ...spring.pop }).start();
  }, [pop, reduce, selected, sent]);
  const scale = pop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] });

  const stateLabel = sent ? "Gönderildi" : selected ? "Seçili" : "";
  return (
    <Touchable
      feedback="row"
      onPress={() => (sent || busy ? undefined : onToggle(entry.key))}
      disabled={sent || busy}
      style={[styles.row, selected ? styles.rowOn : null]}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: sent || busy }}
      accessibilityLabel={`${entry.title}. ${entry.subtitle}. ${stateLabel}`}
    >
      <Avatar name={entry.title} image={mediaUrl(entry.avatar)} size={44} />
      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={1} {...textScale.dense}>
          {entry.title}
        </Text>
        <Text style={sent ? styles.sentMeta : styles.meta} numberOfLines={1} {...textScale.dense}>
          {sent ? "Gönderildi" : entry.subtitle}
        </Text>
      </View>
      {sent ? (
        <Animated.View style={[styles.tick, styles.tickSent, { transform: [{ scale }], opacity: pop }]}>
          <Ionicons name="checkmark" size={18} color={colors.textOnStatus} />
        </Animated.View>
      ) : (
        <>
          <Animated.View style={[styles.tick, selected ? styles.tickOn : styles.tickOff]}>
            <Animated.View style={{ transform: [{ scale }], opacity: pop }}>
              <Ionicons name="checkmark" size={18} color={colors.textOnBrand} />
            </Animated.View>
          </Animated.View>
          <Touchable
            feedback="icon"
            haptic="medium"
            onPress={() => onQuick(entry.key)}
            disabled={busy}
            style={styles.quick}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={`${entry.title} kişisine hemen gönder`}
          >
            <Ionicons name={busy ? "hourglass-outline" : "paper-plane"} size={20} color={colors.brandAccent} />
          </Touchable>
        </>
      )}
    </Touchable>
  );
});

const styles = StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: space.lg + space.xxs },
  lead: { ...type.bodySm, color: colors.textSecondary, marginBottom: space.sm },
  search: { marginBottom: space.sm },
  list: { paddingBottom: space.lg },
  header: { ...type.overline, color: colors.textTertiary, marginTop: space.md, marginBottom: space.xs },
  row: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingVertical: space.sm,
    paddingHorizontal: space.sm,
    borderRadius: radius.md,
    borderBottomWidth: hairline,
    borderBottomColor: colors.separator,
  },
  rowOn: { backgroundColor: colors.brandDim },
  body: { flex: 1, minWidth: 0 },
  title: { ...type.h3, color: colors.textPrimary },
  meta: { ...type.bodySm, color: colors.textSecondary },
  sentMeta: { ...type.bodySm, color: colors.win },
  tick: { width: 28, height: 28, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  tickOff: { borderWidth: 2, borderColor: colors.borderStrong },
  tickOn: { backgroundColor: colors.brand, borderWidth: 2, borderColor: colors.brand },
  tickSent: { backgroundColor: colors.win },
  quick: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.brandDim },
  footer: { paddingBottom: space.md },
});
