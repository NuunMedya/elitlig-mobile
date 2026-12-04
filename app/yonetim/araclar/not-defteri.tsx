/**
 * NOT DEFTERİ — kişisel renkli notlar (web: /yonetim/araclar/not-defteri).
 *
 * NE: serbest metin ya da işaretlenebilir liste notları. Aracın kendi alt
 * menüsü vardır: Tümü · Sabitlenen · Son · Listeler · Etiketler · Paylaşılan ·
 * Arşiv · Çöp. Silinen not çöp kutusuna gider (30 gün sonra sunucu kalıcı
 * siler); çöpten geri alınır ya da kalıcı silinir, çöp tek dokunuşla boşalır.
 * Sabitlenenler "Tümü"nde üstte ayrı bölümde durur; arama ve sıralama vardır. Karta
 * dokununca alt sayfada düzenleyici açılır (yazarken kaydedilir); basılı
 * tutunca ya da "…" ile seçenekler: kopyala, çoğalt, paylaş, arşivle, sil.
 * Listedeki maddeler kartın üstünden de işaretlenebilir.
 *
 * DIŞA AKTARIM: web Markdown dosyası indirir; mobilde aynı Markdown metni
 * paylaşım sayfasıyla (Share) gönderilir.
 *
 * UÇLAR: GET/POST/PATCH/DELETE /api/tools/notes (lib/api/admin/tools.ts).
 */

import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, RefreshControl, Share, StyleSheet, Text, View } from "react-native";

import { ActionSheet, AdminScreen, confirmAction, useAdminMutation, type SheetAction } from "@/components/admin";
import { ToolFab } from "@/components/admin/tools/ToolApp";
import { ToolSectionBar, type ToolSectionDef } from "@/components/admin/tools/ToolSectionBar";
import { NoteCard } from "@/components/admin/tools/NoteParts";
import { NoteEditorSheet, draftFromNote, emptyDraft, type NoteDraft } from "@/components/admin/tools/NoteEditorSheet";
import {
  Chip,
  ChipGroup,
  EmptyState,
  ErrorState,
  Input,
  SectionHeader,
  SkeletonCard,
  Touchable,
  refreshControlProps,
  useRefresh,
  useToast,
} from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import {
  createNote,
  deleteNote,
  destroyNote,
  emptyNoteTrash,
  listNotes,
  listNotesView,
  restoreNote,
  noteText,
  notesToMarkdown,
  toolKeys,
  updateNote,
  type NoteInput,
  type ToolNote,
} from "@/lib/api/admin/tools";
import { colors, hairline, layout, radius, space, textScale, type } from "@/theme";
import Ionicons from "@expo/vector-icons/Ionicons";

type Sort = "updated" | "created" | "title";
const SORTS: { key: Sort; label: string }[] = [
  { key: "updated", label: "Son düzenlenen" },
  { key: "created", label: "Oluşturulma" },
  { key: "title", label: "Başlık (A-Z)" },
];

type Row =
  | { type: "header"; key: string; title: string; meta?: string }
  | { type: "note"; key: string; note: ToolNote }
  | { type: "tag"; key: string; tag: string; count: number };

/** Aracın alt menüsü (web Not Defteri'nin akıllı listeleriyle aynı adlar). */
type Section = "all" | "pinned" | "recent" | "lists" | "tags" | "shared" | "archive" | "trash";
const SECTION_KEY = "notes.section";

const isList = (note: ToolNote) => note.kind === "checklist" || note.checklist.length > 0;
const isShared = (note: ToolNote) => (note.access != null && note.access !== "owner") || (note.share_count ?? 0) > 0;
/** "Son": son 7 günde düzenlenen notlar. */
const RECENT_MS = 7 * 24 * 60 * 60 * 1000;
const isRecent = (note: ToolNote) => Date.now() - Date.parse(note.updatedAt || "") < RECENT_MS;
const isMine = (note: ToolNote) => !note.access || note.access === "owner";

const matchesQuery = (note: ToolNote, query: string) => {
  const q = query.trim().toLocaleLowerCase("tr-TR");
  if (!q) return true;
  return `${noteText(note)} ${(note.tags || []).join(" ")}`.toLocaleLowerCase("tr-TR").includes(q);
};

export default function NotebookScreen() {
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [section, setSectionState] = useState<Section>("all");
  const archived = section === "archive";
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState("");
  const [sort, setSort] = useState<Sort>("updated");
  const [editor, setEditor] = useState<NoteDraft | null>(null);
  const [menu, setMenu] = useState<ToolNote | null>(null);
  const [trashMenu, setTrashMenu] = useState<ToolNote | null>(null);

  const setSection = useCallback((next: Section) => {
    setSectionState(next);
    setTag("");
  }, []);

  const key = toolKeys.notes(archived);
  const notesQuery = useQuery({ queryKey: key, queryFn: () => listNotes(archived ? "1" : "0"), enabled: section !== "trash" });
  // Çöp: sekme sayacı için her zaman okunur (küçük liste).
  const trashKey = toolKeys.notesView("trash");
  const trashQuery = useQuery({ queryKey: trashKey, queryFn: () => listNotesView("trash"), staleTime: 30_000 });
  const trash = useMemo(() => trashQuery.data?.items ?? [], [trashQuery.data]);
  const notes = useMemo(() => notesQuery.data ?? [], [notesQuery.data]);

  // Site bağlantısı / derin bağlantı: ?not=<id> o notu bir kez açar.
  const { not: linkedNote } = useLocalSearchParams<{ not?: string }>();
  const openedLink = useRef<string | null>(null);
  useEffect(() => {
    if (!linkedNote || openedLink.current === linkedNote || !notesQuery.data) return;
    const found = notesQuery.data.find((n) => String(n.id) === linkedNote);
    if (found) {
      openedLink.current = linkedNote;
      setEditor(draftFromNote(found));
    } else if (!archived) {
      setSectionState("archive"); // arşivdeki bir not olabilir
    } else {
      openedLink.current = linkedNote; // bulunamadı (silinmiş ya da yetki yok): listeye dön
      setSectionState("all");
    }
  }, [linkedNote, notesQuery.data, archived]);

  const refresh = useRefresh(
    () => {
      void trashQuery.refetch();
      if (section !== "trash") void notesQuery.refetch();
    },
    { refreshing: notesQuery.isRefetching || trashQuery.isRefetching }
  );

  /** Önbellekteki notu yerinde değiştirir (anlık geri bildirim). */
  const replaceLocal = useCallback(
    (item: ToolNote) => queryClient.setQueryData<ToolNote[]>(key, (list) => list?.map((n) => (n.id === item.id ? item : n))),
    [queryClient, key]
  );
  const invalidate = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: toolKeys.notesAll() });
    void queryClient.invalidateQueries({ queryKey: toolKeys.overview() });
  }, [queryClient]);

  const create = useAdminMutation((input: NoteInput) => createNote(input), {
    success: "Not kaydedildi.",
    invalidate: [toolKeys.notesAll(), toolKeys.overview()],
  });
  const remove = useAdminMutation((id: number) => deleteNote(id), {
    success: "Not çöp kutusuna taşındı.",
    invalidate: [toolKeys.notesAll(), toolKeys.overview()],
  });
  const restore = useAdminMutation((id: number) => restoreNote(id), {
    success: "Not geri alındı.",
    invalidate: [toolKeys.notesAll(), toolKeys.overview()],
  });
  const destroy = useAdminMutation((id: number) => destroyNote(id), {
    success: "Not kalıcı olarak silindi.",
    invalidate: [toolKeys.notesAll()],
  });
  const empty = useAdminMutation(() => emptyNoteTrash(), {
    success: "Çöp kutusu boşaltıldı.",
    invalidate: [toolKeys.notesAll()],
  });
  const archiveMut = useAdminMutation((note: ToolNote) => updateNote(note.id, { archived: !note.archived }), {
    success: (_r, note) => (note.archived ? "Not arşivden çıkarıldı." : "Not arşivlendi."),
    invalidate: [toolKeys.notesAll(), toolKeys.overview()],
  });

  /** Kart üstü küçük değişiklik: önce ekranda, hata olursa geri al. */
  const patchNote = useCallback(
    async (note: ToolNote, values: NoteInput) => {
      replaceLocal({ ...note, ...values } as ToolNote);
      try {
        const saved = await updateNote(note.id, values);
        replaceLocal(saved);
        void queryClient.invalidateQueries({ queryKey: toolKeys.overview() });
      } catch (error) {
        replaceLocal(note);
        toast.show({ message: errorText(error, "Not güncellenemedi."), tone: "danger" });
      }
    },
    [replaceLocal, queryClient, toast]
  );

  const update = useCallback(
    async (id: number, input: NoteInput) => {
      const saved = await updateNote(id, input);
      replaceLocal(saved);
      void queryClient.invalidateQueries({ queryKey: toolKeys.overview() });
      return saved;
    },
    [replaceLocal, queryClient]
  );

  const askDelete = useCallback(
    async (id: number) => {
      const ok = await confirmAction({
        title: "Not çöpe taşınsın mı?",
        message: "Not çöp kutusuna gider; 30 gün içinde Çöp sekmesinden geri alabilirsiniz.",
        confirmLabel: "Çöpe taşı",
        destructive: true,
      });
      if (!ok) return;
      await remove.mutateAsync(id).catch(() => undefined);
      setEditor(null);
    },
    [remove]
  );

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const note of notes) for (const t of note.tags) counts.set(t, (counts.get(t) || 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [notes]);
  const tagNames = useMemo(() => allTags.map(([name]) => name), [allTags]);

  const rows = useMemo<Row[]>(() => {
    if (section === "tags" && !tag) {
      return allTags
        .filter(([name]) => !query.trim() || name.toLocaleLowerCase("tr-TR").includes(query.trim().toLocaleLowerCase("tr-TR")))
        .map(([name, count]) => ({ type: "tag" as const, key: `t-${name}`, tag: name, count }));
    }
    const source = section === "trash" ? trash : notes;
    const list = source.filter(
      (note) =>
        matchesQuery(note, query) &&
        (!tag || note.tags.includes(tag)) &&
        (section !== "pinned" || note.pinned) &&
        (section !== "recent" || isRecent(note)) &&
        (section !== "lists" || isList(note)) &&
        (section !== "shared" || isShared(note))
    );
    const sorted = [...list].sort((a, b) => {
      if (sort === "title") return (a.title || "").localeCompare(b.title || "", "tr");
      const k = sort === "created" ? "createdAt" : "updatedAt";
      return String(b[k]).localeCompare(String(a[k]));
    });
    if (section !== "all") return sorted.map((note) => ({ type: "note" as const, key: `n${note.id}`, note }));
    const pinned = sorted.filter((n) => n.pinned);
    const others = sorted.filter((n) => !n.pinned);
    const out: Row[] = [];
    if (pinned.length) {
      out.push({ type: "header", key: "h-pinned", title: "Sabitlenenler", meta: String(pinned.length) });
      pinned.forEach((note) => out.push({ type: "note", key: `n${note.id}`, note }));
      if (others.length) out.push({ type: "header", key: "h-others", title: "Diğer notlar", meta: String(others.length) });
    }
    others.forEach((note) => out.push({ type: "note", key: `n${note.id}`, note }));
    return out;
  }, [notes, trash, section, allTags, query, tag, sort]);

  const counts = useMemo(
    () => ({
      all: notes.length,
      pinned: notes.filter((n) => n.pinned).length,
      recent: notes.filter(isRecent).length,
      lists: notes.filter(isList).length,
      tags: allTags.length,
      shared: notes.filter(isShared).length,
    }),
    [notes, allTags]
  );
  const tabs: ToolSectionDef<Section>[] = [
    { key: "all", label: "Tümü", icon: "documents-outline", badge: archived ? undefined : counts.all },
    { key: "pinned", label: "Sabitlenen", icon: "pin-outline", badge: archived ? undefined : counts.pinned },
    { key: "recent", label: "Son", icon: "time-outline", badge: archived ? undefined : counts.recent },
    { key: "lists", label: "Listeler", icon: "checkbox-outline", badge: archived ? undefined : counts.lists },
    { key: "tags", label: "Etiketler", icon: "pricetags-outline", badge: archived ? undefined : counts.tags },
    { key: "shared", label: "Paylaşılan", icon: "people-outline", badge: archived ? undefined : counts.shared },
    { key: "archive", label: "Arşiv", icon: "archive-outline" },
    { key: "trash", label: "Çöp", icon: "trash-outline", badge: trash.length },
  ];

  const askEmptyTrash = async () => {
    if (!trash.length) return;
    const ok = await confirmAction({
      title: "Çöp kutusu boşaltılsın mı?",
      message: `${trash.length} not kalıcı olarak silinir. Bu işlem geri alınamaz.`,
      confirmLabel: "Boşalt",
      destructive: true,
    });
    if (ok) empty.mutate(undefined);
  };
  const askDestroy = async (note: ToolNote) => {
    const ok = await confirmAction({ title: "Kalıcı olarak silinsin mi?", message: "Bu not geri alınamaz.", confirmLabel: "Kalıcı sil", destructive: true });
    if (ok) destroy.mutate(note.id);
  };

  const exportAll = async () => {
    if (!notes.length) return;
    try {
      await Share.share({ title: "Elitlig notlar", message: notesToMarkdown(notes) });
    } catch {
      toast.show({ message: "Paylaşım açılamadı.", tone: "danger" });
    }
  };

  const mine = menu ? isMine(menu) : true;
  const menuActions: SheetAction[] = menu
    ? [
        { label: "Düzenle", icon: "create-outline", hidden: menu.access === "viewer", onPress: () => setEditor(draftFromNote(menu)) },
        { label: menu.pinned ? "Sabitlemeyi kaldır" : "Sabitle", icon: "pin-outline", hidden: !mine, onPress: () => void patchNote(menu, { pinned: !menu.pinned }) },
        {
          label: "Metni kopyala",
          icon: "copy-outline",
          onPress: async () => {
            await Clipboard.setStringAsync(noteText(menu));
            toast.show({ message: "Not panoya kopyalandı.", tone: "success" });
          },
        },
        {
          label: "Çoğalt",
          icon: "duplicate-outline",
          onPress: () =>
            create.mutate({
              kind: menu.kind,
              title: menu.title ? `${menu.title} (kopya)` : "",
              body: menu.body || "",
              checklist: menu.checklist,
              tags: menu.tags,
              color: menu.color,
              pinned: false,
            }),
        },
        { label: "Paylaş", icon: "share-outline", onPress: () => void Share.share({ message: noteText(menu) }).catch(() => undefined) },
        {
          label: menu.archived ? "Arşivden çıkar" : "Arşivle",
          icon: menu.archived ? "arrow-undo-outline" : "archive-outline",
          hidden: !mine,
          onPress: () => archiveMut.mutate(menu),
        },
        { label: "Çöpe taşı", icon: "trash-outline", danger: true, hidden: !mine, onPress: () => void askDelete(menu.id) },
      ]
    : [];
  const trashActions: SheetAction[] = trashMenu
    ? [
        { label: "Geri al", icon: "arrow-undo-outline", onPress: () => restore.mutate(trashMenu.id) },
        { label: "Metni kopyala", icon: "copy-outline", onPress: () => void Clipboard.setStringAsync(noteText(trashMenu)).then(() => toast.show({ message: "Not panoya kopyalandı.", tone: "success" })) },
        { label: "Kalıcı sil", icon: "close-circle-outline", danger: true, onPress: () => void askDestroy(trashMenu) },
      ]
    : [];
  const inTrash = section === "trash";
  const openNote = (note: ToolNote) => {
    if (inTrash) setTrashMenu(note);
    else if (note.access === "viewer") setMenu(note);
    else setEditor(draftFromNote(note));
  };

  const filtered = Boolean(query || tag);
  const loading = inTrash ? trashQuery.isLoading : notesQuery.isLoading;
  const loadError = inTrash ? trashQuery.error : notesQuery.error;
  const emptyCopy: Record<Section, { icon: keyof typeof Ionicons.glyphMap; title: string; body: string }> = {
    all: { icon: "bulb-outline", title: "İlk notunuzu yazın", body: "Yukarıdaki kutuya ya da + düğmesine dokunun." },
    recent: { icon: "time-outline", title: "Son 7 günde not yok", body: "Yakın zamanda düzenlediğin notlar burada, en yenisi üstte." },
    pinned: { icon: "pin-outline", title: "Sabitlenen not yok", body: "Bir notu basılı tutup Sabitle'ye dokunun; burada ve listenin en üstünde durur." },
    lists: { icon: "checkbox-outline", title: "Liste yok", body: "İşaretlenebilir liste için kutudaki onay kutusu simgesine dokunun." },
    tags: { icon: "pricetags-outline", title: "Etiket yok", body: "Notlara #etiket ekleyin; burada konularına göre gruplanır." },
    shared: { icon: "people-outline", title: "Paylaşılan not yok", body: "Web'deki Not defterinden bir notu ekip arkadaşlarınızla paylaşabilirsiniz." },
    archive: { icon: "archive-outline", title: "Arşiv boş", body: "Arşivlediğiniz notlar burada saklanır." },
    trash: { icon: "trash-outline", title: "Çöp kutusu boş", body: "Silinen notlar 30 gün burada kalır, sonra kalıcı silinir." },
  };

  return (
    <AdminScreen
      app="not-defteri"
      title="Not defteri"
      scroll={false}
      subtitle={inTrash ? (trash.length ? `${trash.length} not çöpte` : undefined) : notes.length ? `${notes.length} not` : undefined}
      actions={
        inTrash
          ? trash.length
            ? [{ icon: "trash-bin-outline", onPress: () => void askEmptyTrash(), accessibilityLabel: "Çöp kutusunu boşalt", tone: "danger" as const }]
            : []
          : [
              { icon: "mic-outline", onPress: () => router.push("/yonetim/araclar/sesli-not"), accessibilityLabel: "Sesli hızlı not (Siri)" },
              { icon: "share-outline", onPress: exportAll, accessibilityLabel: "Notları dışa aktar" },
            ]
      }
      appTabs={<ToolSectionBar app="not-defteri" sections={tabs} value={section} onChange={setSection} />}
      overlay={
        archived || inTrash ? null : (
          <ToolFab
            app="not-defteri"
            label={section === "lists" ? "Liste" : "Not"}
            onPress={() => setEditor(emptyDraft(section === "lists" ? "checklist" : undefined))}
            accessibilityLabel={section === "lists" ? "Yeni liste" : "Yeni not"}
          />
        )
      }
    >
      <FlatList
        data={rows}
        keyExtractor={(row) => row.key}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl {...refreshControlProps(refresh.refreshing, refresh.onRefresh)} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <Input
              variant="search"
              value={query}
              onChangeText={setQuery}
              placeholder={section === "tags" && !tag ? "Etiketlerde ara" : inTrash ? "Çöpte ara" : "Notlarda ara"}
              leadingIcon="search"
              returnKeyType="search"
            />
            {inTrash ? (
              <View style={styles.trashInfo}>
                <Ionicons name="time-outline" size={16} color={colors.textTertiary} />
                <Text style={styles.trashText} {...textScale.dense}>
                  Çöpteki notlar 30 gün sonra kalıcı silinir. Geri almak için nota dokunun.
                </Text>
              </View>
            ) : null}
            {section === "tags" && tag ? (
              <ChipGroup contentPadding={0}>
                <Chip label={`#${tag}`} size="md" selected onDismiss={() => setTag("")} icon="pricetag" />
              </ChipGroup>
            ) : null}
            {section === "tags" && !tag ? null : (
              <ChipGroup contentPadding={0}>
                {SORTS.map((s) => (
                  <Chip key={s.key} label={s.label} size="sm" selected={sort === s.key} onPress={() => setSort(s.key)} icon={sort === s.key ? "swap-vertical" : undefined} />
                ))}
              </ChipGroup>
            )}
            {allTags.length && (section === "all" || section === "archive" || section === "lists" || section === "pinned" || section === "recent") ? (
              <ChipGroup contentPadding={0}>
                <Chip label="Tümü" size="sm" selected={!tag} onPress={() => setTag("")} />
                {allTags.map(([name, count]) => (
                  <Chip key={name} label={`#${name}`} count={count} size="sm" selected={tag === name} onPress={() => setTag(tag === name ? "" : name)} />
                ))}
              </ChipGroup>
            ) : null}
            {section === "all" || section === "lists" ? (
              <View style={styles.quick}>
                <Touchable feedback="card" onPress={() => setEditor(emptyDraft())} style={styles.quickMain} accessibilityRole="button" accessibilityLabel="Yeni not">
                  <Text style={styles.quickText} {...textScale.dense}>
                    Not alın…
                  </Text>
                </Touchable>
                <Touchable feedback="icon" onPress={() => setEditor(emptyDraft("checklist"))} style={styles.quickIcon} accessibilityLabel="Yeni liste">
                  <Ionicons name="checkbox-outline" size={22} color={colors.textSecondary} />
                </Touchable>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <View style={styles.gap}>
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </View>
          ) : loadError ? (
            <ErrorState error={loadError} onRetry={inTrash ? trashQuery.refetch : notesQuery.refetch} />
          ) : (
            <EmptyState
              variant="inline"
              icon={filtered ? "search-outline" : emptyCopy[section].icon}
              title={filtered ? "Aramaya uyan not yok" : emptyCopy[section].title}
              body={filtered ? "Farklı bir kelime ya da etiket deneyin." : emptyCopy[section].body}
              action={filtered ? { label: "Aramayı temizle", onPress: () => { setQuery(""); setTag(""); } } : undefined}
            />
          )
        }
        renderItem={({ item }) =>
          item.type === "header" ? (
            <SectionHeader title={item.title} meta={item.meta} size="group" inset="flush" />
          ) : item.type === "tag" ? (
            <Touchable
              feedback="row"
              onPress={() => setTag(item.tag)}
              accessibilityRole="button"
              accessibilityLabel={`#${item.tag}, ${item.count} not`}
              style={styles.tagRow}
            >
              <Ionicons name="pricetag-outline" size={18} color={colors.textSecondary} />
              <Text style={styles.tagName} numberOfLines={1} {...textScale.dense}>
                #{item.tag}
              </Text>
              <Text style={styles.tagCount} {...textScale.badge}>
                {item.count}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
            </Touchable>
          ) : (
            <NoteCard
              note={item.note}
              onOpen={openNote}
              onToggleItem={(n, index) =>
                void patchNote(n, { checklist: n.checklist.map((entry, i) => (i === index ? { ...entry, done: !entry.done } : entry)) })
              }
              onTogglePin={inTrash ? undefined : (n) => (isMine(n) ? void patchNote(n, { pinned: !n.pinned }) : setMenu(n))}
              onMore={inTrash ? setTrashMenu : setMenu}
              onTag={(t) => {
                if (inTrash) return;
                if (section !== "archive") setSectionState("tags");
                setTag(t);
              }}
            />
          )
        }
        ItemSeparatorComponent={() => <View style={styles.sep} />}
      />

      <NoteEditorSheet
        visible={editor != null}
        initial={editor}
        tagSuggestions={tagNames}
        onClose={() => {
          setEditor(null);
          invalidate();
        }}
        onCreate={(input) => create.mutateAsync(input)}
        onUpdate={update}
        onDelete={(id) => void askDelete(id)}
        onArchive={(id) => {
          const note = notes.find((n) => n.id === id);
          if (note) archiveMut.mutate(note);
          setEditor(null);
        }}
      />

      <ActionSheet visible={menu != null} onClose={() => setMenu(null)} title={menu?.title || "Not"} actions={menuActions} />
      <ActionSheet visible={trashMenu != null} onClose={() => setTrashMenu(null)} title={trashMenu?.title || "Çöpteki not"} actions={trashActions} />
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  trashInfo: { flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.md, borderRadius: radius.lg, backgroundColor: colors.surface2 },
  trashText: { ...type.caption, color: colors.textSecondary, flex: 1 },
  tagRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: 52,
    paddingHorizontal: space.lg,
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface1,
  },
  tagName: { ...type.label, color: colors.textPrimary, flex: 1 },
  tagCount: { ...type.labelSm, color: colors.textTertiary },
  list: { paddingHorizontal: layout.screenPadding, paddingTop: space.md, paddingBottom: space.giant * 2, flexGrow: 1 },
  header: { gap: space.md, marginBottom: space.md },
  gap: { gap: space.md },
  sep: { height: space.sm },
  quick: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: radius.xl,
    borderWidth: hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface1,
  },
  quickMain: { flex: 1, paddingHorizontal: space.lg, paddingVertical: space.md },
  quickText: { ...type.body, color: colors.textTertiary },
  quickIcon: { paddingHorizontal: space.lg, paddingVertical: space.md },
});
