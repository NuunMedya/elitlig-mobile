/**
 * NOT DEFTERİ — kişisel renkli notlar (web: /yonetim/araclar/not-defteri).
 *
 * Aracın kendi alt çubuğu vardır: Notlar · Sabit · (+) · Defterler · Menü.
 *
 *   NOTLAR     giriş özeti (görev halkası, sayılar, 14 günlük eğilim), dikkat
 *              şeridi, arama, defter çipleri, etiket çipleri ve akıcı renkli
 *              kart ızgarası (ya da liste). Sabitlenenler üstte ayrı bölümde.
 *   SABİT      yalnız sabitlenen notlar.
 *   (+)        hızlı not sayfası: yaz, #etiket, renk, defter, şablon; Notlar'da
 *              yeni not, Defterler sekmesinde yeni defter.
 *   DEFTERLER  defter ağacı (simge, renk, en çok 3 düzey), etiket bulutu, Arşiv /
 *              Çöp / Paylaşılan kısayolları.
 *   MENÜ       web'deki bütün akıllı listeler (Tüm notlar, Sabitlenenler, Son
 *              düzenlenenler, Görev içerenler, Benimle paylaşılanlar, Arşiv, Çöp
 *              kutusu), şablonlar, yeni liste / defter, görünüm ve sıralama,
 *              dışa aktarma, sesli hızlı not (Siri), çöpü boşaltma.
 *
 * KART: işaretlenebilir maddeler karttan TEK dokunuşla işaretlenir; sabitle
 * iğnesi kartta; liste görünümünde sağa kaydır = sabitle, sola kaydır =
 * arşivle; basılı tut = çoklu seçim (toplu sabitle / renk / etiket / arşivle /
 * çöpe taşı / deftere taşı / Markdown paylaş; hepsi "Geri al" ile geri alınır).
 * Silinen not çöp kutusuna gider (30 gün); çöpten geri alınır ya da kalıcı silinir.
 *
 * NOT AÇIKKEN: Markdown benzeri yazım + önizleme, biçim çubuğu, [[not bağlantısı]],
 * sürüm geçmişi, paylaşım (görüntüler / düzenler), proje ve kişi bağlama,
 * göreve çevirme, ajandaya ekleme, çoğaltma, Markdown / metin paylaşma.
 *
 * DERİN BAĞLANTI: ?not=<id> o notu açar; ?bolum= (all, pinned, recent, tasks,
 * shared, archived, trash) ve eski ?liste= (cop, arsiv…) ilgili listeyi açar.
 * UÇLAR: /api/tools/notes ve /api/tools/notes/notebooks (lib/api/admin/tools.ts).
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ActionSheet, AdminScreen, confirmAction, type SheetAction } from "@/components/admin";
import { PillTabBar } from "@/components/admin/tools/PillTabBar";
import { SwipeRow } from "@/components/admin/tools/SwipeRow";
import { NoteEditor, type EditorAction } from "@/components/admin/tools/notes/NoteEditor";
import { NoteSelectionBar } from "@/components/admin/tools/notes/NoteSelectionBar";
import { Masonry, NoteTile, useColumns, type TileTask } from "@/components/admin/tools/notes/NoteTile";
import { NotesAttention, NotesHero, notesStats } from "@/components/admin/tools/notes/NotesHero";
import { NotesMenu, type NoteLayout } from "@/components/admin/tools/notes/NotesMenu";
import { NotesBrowse } from "@/components/admin/tools/notes/NotesBrowse";
import {
  ColorSheet,
  EventSheet,
  LinksSheet,
  NotebookPicker,
  NotebookSheet,
  ShareSheet,
  TagSheet,
  TaskSheet,
  VersionsSheet,
  notebookDeleteCopy,
} from "@/components/admin/tools/notes/NoteSheets";
import { flushNoteSaves, noteSaverFor, useNoteSaverReady } from "@/components/admin/tools/notes/useNoteSaver";
import { useDrawingPreviews } from "@/components/admin/tools/notes/drawing/NoteDrawings";
import { QuickNoteSheet, type QuickNotePayload } from "@/components/admin/tools/notes/QuickNoteSheet";
import {
  SMART_LISTS,
  filterNotes,
  fromTemplate,
  isMine,
  isSmartList,
  listFromSlug,
  createRenameQueue,
  noteText,
  noteToMarkdown,
  notebookPath,
  notebookTree,
  notesToMarkdownFull,
  searchNotes,
  sortNotes,
  toggleTaskLine,
  findByTitle,
  type SmartList,
  type Sort,
} from "@/components/admin/tools/notes/noteUtils";
import { Chip, ChipGroup, EmptyState, ErrorState, Input, Reveal, SectionHeader, SkeletonCard, Touchable, useToast, withAlpha } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import {
  copyDrawings,
  createNote,
  deleteNote,
  destroyNote,
  emptyNoteTrash,
  leaveNote,
  listNotesFull,
  listNotesView,
  removeNotebook,
  restoreNote,
  toolKeys,
  getNote,
  relinkNote,
  updateNote,
  type Notebook,
  type NoteInput,
  type ToolNote,
} from "@/lib/api/admin/tools";
import { useLayout } from "@/lib/useLayout";
import { useAuth } from "@/providers/AuthProvider";
import { colors, hairline, radius, space, textScale, type } from "@/theme";
import Ionicons from "@expo/vector-icons/Ionicons";

const APP = TOOL_APPS["not-defteri"];
const LAYOUT_KEY = "elitlig:notes-layout";
const SORT_KEY = "elitlig:notes-sort";
const PAGE = 60;

type Tab = "notes" | "browse";
interface Scope {
  list: SmartList;
  notebookId: number | null;
  tag: string;
}
const BASE: Scope = { list: "all", notebookId: null, tag: "" };

interface FullData {
  items: ToolNote[];
  notebooks: Notebook[];
  trashCount: number;
}

/** Editörden açılan sayfa: kapanınca düzenleyiciye dönülür. */
type SheetKind = "versions" | "share" | "links" | "task" | "event";
interface OpenSheet {
  kind: SheetKind;
  noteId: number;
  selection?: string;
  returnToEditor: boolean;
}

export default function NotebookScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const auth = useAuth();
  const userId = auth.user?.id;
  const queryClient = useQueryClient();
  const { width, wide } = useLayout();
  /* Geniş tablet: solda liste, sağda açık not. */
  const listWidth = Math.round(Math.min(440, Math.max(360, width * 0.36)));
  const columns = useColumns(wide ? listWidth : undefined);
  const params = useLocalSearchParams<{ not?: string; bolum?: string; liste?: string; defter?: string }>();

  const [tab, setTab] = useState<Tab>("notes");
  const [scope, setScope] = useState<Scope>(() => ({ ...BASE, list: isSmartList(params.bolum) ? params.bolum : params.liste ? listFromSlug(params.liste) : "all" }));
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("updated");
  const [layout, setLayout] = useState<NoteLayout>("grid");
  const [shown, setShown] = useState(PAGE);
  const [selection, setSelection] = useState<Set<number> | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkMore, setBulkMore] = useState(false);
  const [editorId, setEditorId] = useState<number | null>(null);
  /** Az önce açılan notlar: boş bırakılırsa çöpe gitmeden silinir. */
  const fresh = useRef(new Set<number>());
  /** Tuvali hemen açılacak not. */
  const [drawFor, setDrawFor] = useState<number | null>(null);
  const [quick, setQuick] = useState<{ open: boolean; nonce: number; kind: "text" | "checklist" }>({ open: false, nonce: 0, kind: "text" });
  const [menuOpen, setMenuOpen] = useState(false);
  const [cardMenu, setCardMenu] = useState<ToolNote | null>(null);
  const [sheet, setSheet] = useState<OpenSheet | null>(null);
  const [notebookSheet, setNotebookSheet] = useState<{ initial: Partial<Notebook> } | null>(null);
  const [picker, setPicker] = useState<{ kind: "notebook" | "color" | "tag"; ids: number[] } | null>(null);
  const [reopenAfterNotebook, setReopenAfterNotebook] = useState<number | null>(null);

  /* Kalıcı tercihler (görünüm ve sıralama). */
  useEffect(() => {
    void Promise.all([AsyncStorage.getItem(LAYOUT_KEY), AsyncStorage.getItem(SORT_KEY)]).then(([l, s]) => {
      if (l === "grid" || l === "list") setLayout(l);
      if (s === "updated" || s === "created" || s === "title") setSort(s);
    });
  }, []);
  const chooseLayout = (next: NoteLayout) => {
    setLayout(next);
    void AsyncStorage.setItem(LAYOUT_KEY, next);
  };
  const chooseSort = (next: Sort) => {
    setSort(next);
    void AsyncStorage.setItem(SORT_KEY, next);
  };

  /* ───────────── veri ───────────── */
  const fullKey = toolKeys.notesFull();
  const full = useQuery({ queryKey: fullKey, queryFn: listNotesFull });
  const trashKey = toolKeys.notesView("trash");
  const trashQuery = useQuery({ queryKey: trashKey, queryFn: () => listNotesView("trash"), enabled: scope.list === "trash" && tab === "notes" });
  const items = useMemo(() => full.data?.items ?? [], [full.data]);
  const notebooks = useMemo(() => full.data?.notebooks ?? [], [full.data]);
  const trashItems = useMemo(() => trashQuery.data?.items ?? [], [trashQuery.data]);
  const trashCount = scope.list === "trash" && trashQuery.data ? trashItems.length : (full.data?.trashCount ?? 0);
  const stats = useMemo(() => notesStats(items, trashCount), [items, trashCount]);

  const setFull = useCallback(
    (fn: (d: FullData) => FullData) => queryClient.setQueryData<FullData>(fullKey, (d) => (d ? fn(d) : d)),
    [queryClient, fullKey]
  );
  const replaceLocal = useCallback((item: ToolNote) => setFull((d) => ({ ...d, items: d.items.map((n) => (n.id === item.id && !(item.version != null && n.version != null && item.version < n.version) ? { ...n, ...item } : n)) })), [setFull]);
  const refetchAll = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: toolKeys.notesAll() });
    void queryClient.invalidateQueries({ queryKey: toolKeys.overview() });
  }, [queryClient]);

  /* Çizimler: kart küçük resimleri. `null` = sunucu henüz çizimi tanımıyor. */
  const drawings = useDrawingPreviews();
  const canDraw = drawings.data !== null;
  const previewOf = useMemo(() => new Map((drawings.data ?? []).map((d) => [d.note_id, d])), [drawings.data]);
  const isDrawn = useCallback((n: ToolNote) => Boolean(previewOf.get(n.id)?.preview), [previewOf]);

  const findNote = useCallback((id: number | null) => (id == null ? null : (items.find((n) => n.id === id) ?? trashItems.find((n) => n.id === id) ?? null)), [items, trashItems]);
  const saver = useMemo(() => noteSaverFor(userId), [userId]);
  const saverReady = useNoteSaverReady(saver);
  const editorNote = saverReady ? findNote(editorId) : null;
  const sheetNote = sheet ? findNote(sheet.noteId) : null;

  /* ───────────── derin bağlantı: ?not= ───────────── */
  const openedLink = useRef<string | null>(null);
  useEffect(() => {
    const id = params.not;
    if (!id || openedLink.current === id || !full.data) return;
    openedLink.current = id;
    const found = items.find((n) => String(n.id) === id);
    if (found) setEditorId(found.id);
    else toast.show({ message: "Not bulunamadı ya da erişimin yok.", tone: "warn" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.not, full.data]);
  /* ?defter=<kimlik ya da ad> (ör. Sesli not'un "Maç talepleri" defteri) o defteri açar. */
  const openedNotebook = useRef<string | null>(null);
  useEffect(() => {
    const want = params.defter;
    if (!want || openedNotebook.current === want || !full.data) return;
    openedNotebook.current = want;
    const key = want.toLocaleLowerCase("tr-TR");
    const nb = notebooks.find((n) => String(n.id) === want || n.name.toLocaleLowerCase("tr-TR") === key);
    if (nb) setScope({ ...BASE, notebookId: nb.id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.defter, full.data]);
  useEffect(() => {
    if (isSmartList(params.bolum)) setScope({ ...BASE, list: params.bolum });
    else if (params.liste) setScope({ ...BASE, list: listFromSlug(params.liste) });
  }, [params.bolum, params.liste]);

  /* ───────────── kapsam, arama, sıralama ───────────── */
  const source = scope.list === "trash" ? trashItems : items;
  const scoped = useMemo(() => filterNotes(source, { ...scope, notebooks }), [source, scope, notebooks]);
  const results = useMemo(() => {
    if (query.trim()) return searchNotes(scoped, query);
    return sortNotes(scoped, sort, scope.list !== "trash").map((note) => ({ note, snippet: null as string | null }));
  }, [scoped, query, sort, scope.list]);
  useEffect(() => setShown(PAGE), [scope, query, sort]);

  const allTags = useMemo(() => {
    const map = new Map<string, number>();
    for (const n of items) if (!n.deleted_at && !n.archived) for (const t of n.tags || []) map.set(t, (map.get(t) || 0) + 1);
    return [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "tr"));
  }, [items]);
  const tagNames = useMemo(() => allTags.map(([t]) => t), [allTags]);
  const nbCounts = useMemo(() => {
    const map = new Map<number, number>();
    for (const n of items) if (!n.archived && !n.deleted_at && n.notebook_id != null) map.set(Number(n.notebook_id), (map.get(Number(n.notebook_id)) || 0) + 1);
    return map;
  }, [items]);
  const tree = useMemo(() => notebookTree(notebooks), [notebooks]);

  const counts = useMemo(() => {
    const out = {} as Record<SmartList, number>;
    for (const l of SMART_LISTS) out[l.key] = l.key === "trash" ? trashCount : filterNotes(items, { ...BASE, list: l.key, notebooks }).length;
    return out;
  }, [items, notebooks, trashCount]);

  const isBase = scope.list === "all" && scope.notebookId == null && !scope.tag;
  const inTrash = scope.list === "trash";
  const filtered = Boolean(query.trim());

  const openList = useCallback((key: SmartList) => {
    setScope({ ...BASE, list: key });
    setQuery("");
    setTab("notes");
    setMenuOpen(false);
    setSelection(null);
  }, []);
  const openFilter = useCallback((values: Partial<Scope>) => {
    setScope({ ...BASE, ...values });
    setQuery("");
    setTab("notes");
    setSelection(null);
  }, []);

  /* ───────────── tek not işlemleri ───────────── */
  /** Sürümsüz alanlar (sabitleme, renk, etiket, defter, arşiv, bağlantılar). Metin `saver` ile yazılır. */
  const patchNote = useCallback(
    async (note: ToolNote, values: NoteInput) => {
      const before = Object.fromEntries(Object.keys(values).map((k) => [k, note[k as keyof ToolNote]]));
      replaceLocal({ id: note.id, ...values } as ToolNote);
      try {
        replaceLocal(await updateNote(note.id, values));
        void queryClient.invalidateQueries({ queryKey: toolKeys.overview() });
      } catch (error) {
        replaceLocal({ id: note.id, ...before } as ToolNote);
        toast.show({ message: errorText(error, "Not güncellenemedi."), tone: "danger" });
      }
    },
    [replaceLocal, queryClient, toast]
  );

  /** Notlar bırakılınca eski adla verilmiş [[bağlantılar]] sunucuda çevrilir; bu cihazdaki metinle not yazılmaz. */
  const renames = useRef(createRenameQueue());
  const openNote = useRef<number | null>(null);
  openNote.current = editorId;
  const relink = useCallback(
    (openId: number | null) => {
      for (const { id, from } of renames.current.take(openId)) {
        relinkNote(id, from)
          .then((changed) => {
            changed.forEach(replaceLocal);
            if (changed.length) toast.show({ message: `${changed.length} nottaki bağlantı yeni ada güncellendi.`, tone: "success" });
          })
          .catch(() => undefined); // eski sunucu (404) ya da bağlantı yok: hiçbir not yazılmaz
      }
    },
    [replaceLocal, toast]
  );
  const relinkRef = useRef(relink);
  relinkRef.current = relink;
  useEffect(() => relinkRef.current(editorId), [editorId]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background") relinkRef.current(null);
    });
    return () => {
      openNote.current = null; // ekran kapandıktan sonra biten kayıt da bağlantıları çevirir
      sub.remove();
      relinkRef.current(null);
    };
  }, []);

  const addToTop = useCallback((item: ToolNote) => setFull((d) => ({ ...d, items: [item, ...d.items.filter((n) => n.id !== item.id)] })), [setFull]);

  /* Metin kaydı: not başına tek istek, sürüm denetimi (noteSave.ts). */
  const applyToEditor = useRef<((id: number, make: (d: ToolNote) => NoteInput | null) => boolean) | null>(null);
  useEffect(() => {
    saver.onSending = (id, changes) => replaceLocal({ id, ...changes } as ToolNote);
    saver.onSaved = (shown, before) => {
      replaceLocal(shown);
      void queryClient.invalidateQueries({ queryKey: toolKeys.overview() });
      renames.current.saved(shown.id, before.title, shown.title);
      relink(openNote.current);
    };
    saver.onStale = () => toast.show({ message: "Not başka yerde değişmişti; yenisi alındı. Görevi yeniden işaretle.", tone: "warn" });
    saver.onFailed = (id, status) => {
      if (id === openNote.current) return; // düzenleyicide yazıyor
      if (status.kind === "conflict") toast.show({ message: "Not başka yerde de değişmiş. Yazdıkların duruyor; hangisi kalsın?", tone: "warn", action: { label: "Aç", onPress: () => setEditorId(id) } });
      else if (status.kind === "error") toast.show({ message: errorText(status.error, "Not kaydedilemedi."), tone: "danger", action: { label: "Tekrar dene", onPress: () => void saver.flush(id) } });
    };
  }, [saver, replaceLocal, queryClient, relink, toast]);
  useEffect(() => saver.sync(items), [saver, items]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", () => flushNoteSaves());
    return () => {
      sub.remove();
      flushNoteSaves();
    };
  }, []);
  /* Not açılınca tazelenir: bilgisayarda az önce yazılan metin çakışmadan gelsin. */
  useEffect(() => {
    if (editorId == null) return;
    getNote(editorId)
      .then((item) => !item.deleted_at && replaceLocal(item))
      .catch(() => undefined);
  }, [editorId, replaceLocal]);

  const keepMine = useCallback(
    async (mine: ToolNote, theirs: ToolNote) => {
      // Öteki sürüm kendi cihazımızdansa geçmişe girmeyebilir: kopyası saklanır (web ile aynı).
      if (!theirs.updated_by_name && (theirs.body || "").trim() && (theirs.body || "") !== (mine.body || "")) {
        try {
          addToTop(await createNote({ kind: theirs.kind, title: `${(theirs.title || "Başlıksız not").slice(0, 170)} (diğer sürüm)`, body: theirs.body, checklist: theirs.checklist, tags: theirs.tags }));
        } catch (error) {
          toast.show({ message: errorText(error, "Diğer sürümün kopyası oluşturulamadı; kayıt yapılmadı."), tone: "danger" });
          return;
        }
      }
      await saver.keepMine(mine.id, { kind: mine.kind, title: mine.title, body: mine.body, checklist: mine.checklist });
    },
    [saver, addToTop, toast]
  );
  const takeTheirs = useCallback(
    async (mine: ToolNote, keep: "note" | "clipboard") => {
      try {
        if (keep === "note") addToTop(await createNote({ kind: mine.kind, title: `${(mine.title || "Başlıksız not").slice(0, 170)} (benim yazdıklarım)`, body: mine.body, checklist: mine.checklist, tags: mine.tags, emoji: mine.emoji }));
        else if (!(await Clipboard.setStringAsync(noteText(mine)))) throw new Error("clipboard");
      } catch (error) {
        toast.show({ message: keep === "note" ? errorText(error, "Yeni not oluşturulamadı.") : "Panoya kopyalanamadı.", tone: "danger" });
        return;
      }
      if (saver.takeTheirs(mine.id, mine)) toast.show({ message: keep === "note" ? "Yazdıkların yeni nota alındı." : "Yazdıkların panoda.", tone: "success" });
      else toast.show({ message: "Bu sırada yazmaya devam ettin; yeniden seç.", tone: "warn" });
    },
    [saver, addToTop, toast]
  );

  const toggleTask = useCallback(
    (note: ToolNote, task: TileTask, checklist: boolean) => {
      const make = (n: ToolNote): NoteInput | null => {
        if (checklist) return n.checklist[task.index]?.text === task.text ? { checklist: n.checklist.map((c, i) => (i === task.index ? { ...c, done: !c.done } : c)) } : null;
        const body = n.body || "";
        return (body.split("\n")[task.index] || "").trimEnd().endsWith(task.text.trimEnd()) ? { body: toggleTaskLine(body, task.index) } : null;
      };
      if (applyToEditor.current?.(note.id, make)) return;
      if (saver.status(note.id).kind === "conflict") return setEditorId(note.id);
      const changes = make(saver.latest(note));
      if (!changes) return;
      saver.edit(note, changes, { soft: true });
      void saver.flush(note.id);
    },
    [saver]
  );

  const trashOne = useCallback(
    async (note: ToolNote) => {
      try {
        await deleteNote(note.id);
        setFull((d) => ({ ...d, items: d.items.filter((n) => n.id !== note.id), trashCount: d.trashCount + 1 }));
        void queryClient.invalidateQueries({ queryKey: trashKey });
        toast.show({
          message: "Not çöp kutusuna taşındı.",
          tone: "success",
          action: {
            label: "Geri al",
            onPress: () =>
              void restoreNote(note.id)
                .then(refetchAll)
                .catch((e) => toast.show({ message: errorText(e), tone: "danger" })),
          },
        });
      } catch (error) {
        toast.show({ message: errorText(error, "Not silinemedi."), tone: "danger" });
      }
    },
    [setFull, queryClient, trashKey, toast, refetchAll]
  );

  const archiveOne = useCallback(
    async (note: ToolNote) => {
      const next = !note.archived;
      await patchNote(note, { archived: next });
      toast.show({
        message: next ? "Not arşivlendi." : "Not arşivden çıkarıldı.",
        tone: "success",
        action: { label: "Geri al", onPress: () => void patchNote({ ...note, archived: next }, { archived: !next }) },
      });
    },
    [patchNote, toast]
  );

  const restoreOne = useCallback(
    async (note: ToolNote) => {
      try {
        await restoreNote(note.id);
        toast.show({ message: "Not geri alındı.", tone: "success" });
        refetchAll();
      } catch (error) {
        toast.show({ message: errorText(error, "Not geri alınamadı."), tone: "danger" });
      }
    },
    [toast, refetchAll]
  );

  const destroyOne = useCallback(
    async (note: ToolNote) => {
      const ok = await confirmAction({ title: "Kalıcı olarak silinsin mi?", message: `“${note.title || "Başlıksız not"}” geri alınamaz.`, confirmLabel: "Kalıcı sil", destructive: true });
      if (!ok) return;
      try {
        await destroyNote(note.id);
        toast.show({ message: "Not kalıcı olarak silindi.", tone: "success" });
        refetchAll();
      } catch (error) {
        toast.show({ message: errorText(error, "Not silinemedi."), tone: "danger" });
      }
    },
    [toast, refetchAll]
  );

  const emptyTrash = useCallback(async () => {
    if (!trashCount) return;
    const ok = await confirmAction({ title: "Çöp kutusu boşaltılsın mı?", message: `${trashCount} not kalıcı olarak silinir. Bu işlem geri alınamaz.`, confirmLabel: "Boşalt", destructive: true });
    if (!ok) return;
    try {
      await emptyNoteTrash();
      toast.show({ message: "Çöp kutusu boşaltıldı.", tone: "success" });
      refetchAll();
    } catch (error) {
      toast.show({ message: errorText(error, "Çöp kutusu boşaltılamadı."), tone: "danger" });
    }
  }, [trashCount, toast, refetchAll]);

  const duplicate = useCallback(
    async (note: ToolNote) => {
      try {
        const copy = await createNote({
          kind: note.kind,
          title: note.title ? `${note.title} (kopya)` : "",
          body: note.body || "",
          checklist: note.checklist,
          tags: note.tags,
          color: note.color,
          emoji: note.emoji,
          notebook_id: note.notebook_id ?? null,
          pinned: false,
        });
        addToTop(copy);
        if (previewOf.has(note.id)) {
          await copyDrawings(copy.id, note.id);
          void queryClient.invalidateQueries({ queryKey: toolKeys.noteDrawingsAll() });
        }
        toast.show({ message: "Not çoğaltıldı.", tone: "success" });
      } catch (error) {
        toast.show({ message: errorText(error, "Not çoğaltılamadı."), tone: "danger" });
      }
    },
    [addToTop, toast, previewOf, queryClient]
  );

  const copyText = useCallback(
    async (note: ToolNote) => {
      await Clipboard.setStringAsync(noteText(note));
      toast.show({ message: "Not panoya kopyalandı.", tone: "success" });
    },
    [toast]
  );
  const shareMarkdown = useCallback(
    (list: ToolNote[]) => {
      if (!list.length) return;
      const message = list.length === 1 ? noteToMarkdown(list[0], notebooks) : notesToMarkdownFull(list, notebooks);
      Share.share({ title: list.length === 1 ? list[0].title || "Not" : "Elitlig notlar", message }).catch(() => toast.show({ message: "Paylaşım açılamadı.", tone: "danger" }));
    },
    [notebooks, toast]
  );

  const leave = useCallback(
    async (note: ToolNote) => {
      const ok = await confirmAction({ title: "Paylaşımdan ayrılınsın mı?", message: "Bu not listenden kalkar.", confirmLabel: "Ayrıl", destructive: true });
      if (!ok) return;
      try {
        await leaveNote(note.id);
        setFull((d) => ({ ...d, items: d.items.filter((n) => n.id !== note.id) }));
        toast.show({ message: "Paylaşımdan ayrıldınız.", tone: "success" });
      } catch (error) {
        toast.show({ message: errorText(error, "Ayrılamadınız."), tone: "danger" });
      }
    },
    [setFull, toast]
  );

  /* ───────────── oluşturma ───────────── */
  const openCreated = useCallback(
    (item: ToolNote) => {
      addToTop(item);
      if (["archived", "trash", "shared"].includes(scope.list)) setScope(BASE);
      setQuery("");
      fresh.current.add(item.id);
      setEditorId(item.id);
    },
    [addToTop, scope.list]
  );

  const defaults = useCallback(
    (extra: QuickNotePayload): QuickNotePayload => ({
      ...extra,
      notebook_id: extra.notebook_id !== undefined ? extra.notebook_id : scope.notebookId,
      tags: scope.tag && !(extra.tags ?? []).some((t) => t.toLocaleLowerCase("tr-TR") === scope.tag.toLocaleLowerCase("tr-TR")) ? [...(extra.tags ?? []), scope.tag] : extra.tags,
    }),
    [scope.notebookId, scope.tag]
  );

  const saveQuick = useCallback(
    async (input: QuickNotePayload) => {
      const item = await createNote(defaults(input));
      addToTop(item);
      if (["archived", "trash", "shared"].includes(scope.list)) setScope(BASE);
      setQuick((q) => ({ ...q, open: false }));
      toast.show({ message: "Not kaydedildi.", tone: "success" });
      void queryClient.invalidateQueries({ queryKey: toolKeys.overview() });
      return true;
    },
    [defaults, addToTop, scope.list, toast, queryClient]
  );

  const createFromTemplate = useCallback(
    async (key: string) => {
      setQuick((q) => ({ ...q, open: false }));
      setMenuOpen(false);
      try {
        const draft = fromTemplate(key);
        const item = await createNote(defaults({ ...draft, title: draft.title || "Yeni not" }));
        openCreated(item);
      } catch (error) {
        toast.show({ message: errorText(error, "Not oluşturulamadı."), tone: "danger" });
      }
    },
    [defaults, openCreated, toast]
  );

  const createDrawingNote = useCallback(async () => {
    setMenuOpen(false);
    try {
      const item = await createNote(defaults({ title: "", body: "" }));
      openCreated(item);
      setDrawFor(item.id);
    } catch (error) {
      toast.show({ message: errorText(error, "Not oluşturulamadı."), tone: "danger" });
    }
  }, [defaults, openCreated, toast]);

  const openQuick = useCallback((kind: "text" | "checklist" = "text") => setQuick((q) => ({ open: true, nonce: q.nonce + 1, kind })), []);

  const openByTitle = useCallback(
    async (title: string) => {
      const target = findByTitle(items, title);
      if (target) {
        setEditorId(null);
        setTimeout(() => setEditorId(target.id), 120);
        return;
      }
      if (!title.trim()) return;
      try {
        const item = await createNote({ title: title.trim(), body: "" });
        addToTop(item);
        toast.show({ message: `“${title.trim()}” notu oluşturuldu.`, tone: "success" });
        setEditorId(null);
        setTimeout(() => setEditorId(item.id), 120);
      } catch (error) {
        toast.show({ message: errorText(error, "Not oluşturulamadı."), tone: "danger" });
      }
    },
    [items, addToTop, toast]
  );

  /* ───────────── düzenleyici eylemleri ───────────── */
  /** Yeni açılıp boş bırakılan not silinir. */
  const dropIfEmpty = useCallback(
    (id: number, empty: boolean) => {
      if (!fresh.current.delete(id) || !empty) return;
      saver.drop(id);
      setFull((d) => ({ ...d, items: d.items.filter((n) => n.id !== id) }));
      void destroyNote(id).catch(() => undefined);
    },
    [setFull, saver]
  );
  const closeEditor = useCallback(
    (empty: boolean) => {
      const id = editorId;
      setEditorId(null);
      if (id != null) dropIfEmpty(id, empty);
      if (id != null && saver.status(id).kind === "conflict") toast.show({ message: "Bu notta seçimin bekliyor. Yazdıkların bu cihazda duruyor.", tone: "warn" });
      void queryClient.invalidateQueries({ queryKey: toolKeys.overview() });
    },
    [editorId, dropIfEmpty, queryClient, saver, toast]
  );

  const openSheet = useCallback(
    (kind: SheetKind, note: ToolNote, selectionText?: string) => {
      // Bölmedeki not açık kalır; alt sayfadaki, üstüne yeni sayfa gelebilsin diye kapanır.
      setSheet({ kind, noteId: note.id, selection: selectionText, returnToEditor: !wide });
      if (!wide) setEditorId(null);
    },
    [wide]
  );
  const closeSheet = useCallback(() => {
    const back = sheet?.returnToEditor ? sheet.noteId : null;
    setSheet(null);
    if (back != null) setTimeout(() => setEditorId(back), 150);
  }, [sheet]);

  const onEditorAction = useCallback(
    async (kind: EditorAction, note: ToolNote, extra?: string) => {
      if (kind === "versions" || kind === "share" || kind === "links" || kind === "task" || kind === "event") return openSheet(kind, note, extra);
      if (kind === "duplicate") return void duplicate(note);
      if (kind === "markdown") return shareMarkdown([note]);
      if (kind === "copy") return void copyText(note);
      if (["archive", "restore", "destroy", "leave"].includes(kind)) fresh.current.delete(note.id);
      if (kind === "archive") {
        setEditorId(null);
        return void archiveOne(note);
      }
      if (kind === "trash") {
        const ok = await confirmAction({ title: "Not çöpe taşınsın mı?", message: "Not çöp kutusuna gider; 30 gün içinde geri alabilirsin.", confirmLabel: "Çöpe taşı", destructive: true });
        if (!ok) return;
        fresh.current.delete(note.id);
        setEditorId(null);
        return void trashOne(note);
      }
      if (kind === "restore") {
        setEditorId(null);
        return void restoreOne(note);
      }
      if (kind === "destroy") {
        setEditorId(null);
        return void destroyOne(note);
      }
      if (kind === "leave") {
        setEditorId(null);
        return void leave(note);
      }
      return undefined;
    },
    [openSheet, duplicate, shareMarkdown, copyText, archiveOne, trashOne, restoreOne, destroyOne, leave]
  );

  /* ───────────── toplu işlemler ───────────── */
  const selected = useMemo(() => (selection ? items.concat(trashItems).filter((n) => selection.has(n.id)) : []), [selection, items, trashItems]);
  const mine = useMemo(() => selected.filter(isMine), [selected]);

  const toggleSelect = useCallback((note: ToolNote) => {
    setSelection((prev) => {
      const next = new Set(prev ?? []);
      if (next.has(note.id)) next.delete(note.id);
      else next.add(note.id);
      return next;
    });
  }, []);

  /** Seçili kendi notlarına değer uygular; "Geri al" öncekini yazar. */
  const bulkPatch = useCallback(
    async (label: string, make: (n: ToolNote) => NoteInput, undo: (n: ToolNote) => NoteInput) => {
      const targets = mine;
      if (!targets.length) {
        toast.show({ message: "Seçilen notlar sana ait değil.", tone: "warn" });
        return;
      }
      setBulkBusy(true);
      targets.forEach((n) => replaceLocal({ ...n, ...make(n) } as ToolNote));
      const done = await Promise.allSettled(targets.map((n) => updateNote(n.id, make(n))));
      const failed = done.filter((r) => r.status === "rejected").length;
      done.forEach((r) => r.status === "fulfilled" && replaceLocal(r.value));
      setBulkBusy(false);
      refetchAll();
      toast.show({
        message: failed ? `${targets.length - failed} not güncellendi, ${failed} güncellenemedi.` : `${label} (${targets.length} not)`,
        tone: failed ? "warn" : "success",
        action: {
          label: "Geri al",
          onPress: () => {
            targets.forEach((n) => replaceLocal(n));
            void Promise.allSettled(targets.map((n) => updateNote(n.id, undo(n)))).then(refetchAll);
          },
        },
      });
    },
    [mine, replaceLocal, refetchAll, toast]
  );

  const bulkTrash = useCallback(async () => {
    const targets = mine;
    if (!targets.length) return;
    setBulkBusy(true);
    await Promise.allSettled(targets.map((n) => deleteNote(n.id)));
    setBulkBusy(false);
    setSelection(null);
    refetchAll();
    toast.show({
      message: `${targets.length} not çöp kutusuna taşındı.`,
      tone: "success",
      action: { label: "Geri al", onPress: () => void Promise.allSettled(targets.map((n) => restoreNote(n.id))).then(refetchAll) },
    });
  }, [mine, refetchAll, toast]);

  const bulkRestore = useCallback(async () => {
    setBulkBusy(true);
    await Promise.allSettled(selected.map((n) => restoreNote(n.id)));
    setBulkBusy(false);
    setSelection(null);
    refetchAll();
    toast.show({ message: `${selected.length} not geri alındı.`, tone: "success" });
  }, [selected, refetchAll, toast]);

  const bulkDestroy = useCallback(async () => {
    const ok = await confirmAction({ title: "Kalıcı olarak silinsin mi?", message: `${selected.length} not geri alınamaz.`, confirmLabel: "Kalıcı sil", destructive: true });
    if (!ok) return;
    setBulkBusy(true);
    await Promise.allSettled(selected.map((n) => destroyNote(n.id)));
    setBulkBusy(false);
    setSelection(null);
    refetchAll();
    toast.show({ message: "Seçilen notlar kalıcı olarak silindi.", tone: "success" });
  }, [selected, refetchAll, toast]);

  /* ───────────── defter işlemleri ───────────── */
  const deleteNotebook = useCallback(
    async (nb: Notebook) => {
      const copy = notebookDeleteCopy(nb, notebooks);
      const ok = await confirmAction({ title: copy.title, message: copy.message, confirmLabel: "Sil", destructive: true });
      if (!ok) return;
      try {
        await removeNotebook(nb.id);
        setNotebookSheet(null);
        if (scope.notebookId === nb.id) setScope(BASE);
        refetchAll();
        toast.show({ message: "Defter silindi.", tone: "success" });
      } catch (error) {
        toast.show({ message: errorText(error, "Defter silinemedi."), tone: "danger" });
      }
    },
    [notebooks, scope.notebookId, refetchAll, toast]
  );

  /* ───────────── kart menüsü ───────────── */
  const cardActions: SheetAction[] = cardMenu
    ? inTrash || cardMenu.deleted_at
      ? [
          { label: "Geri al", icon: "arrow-undo-outline", onPress: () => void restoreOne(cardMenu) },
          { label: "Metni kopyala", icon: "copy-outline", onPress: () => void copyText(cardMenu) },
          { label: "Kalıcı sil", icon: "close-circle-outline", danger: true, onPress: () => void destroyOne(cardMenu) },
        ]
      : [
          { label: "Aç", icon: "create-outline", onPress: () => setEditorId(cardMenu.id) },
          { label: cardMenu.pinned ? "Sabitlemeyi kaldır" : "Sabitle", icon: "pin-outline", hidden: !isMine(cardMenu), onPress: () => void patchNote(cardMenu, { pinned: !cardMenu.pinned }) },
          { label: "Renk ver", icon: "color-palette-outline", hidden: cardMenu.access === "viewer", onPress: () => setPicker({ kind: "color", ids: [cardMenu.id] }) },
          { label: "Deftere taşı", icon: "folder-outline", hidden: !isMine(cardMenu), onPress: () => setPicker({ kind: "notebook", ids: [cardMenu.id] }) },
          { label: "Paylaş…", icon: "person-add-outline", hidden: !isMine(cardMenu), onPress: () => setSheet({ kind: "share", noteId: cardMenu.id, returnToEditor: false }) },
          { label: "Yapılacaklar'a görev ekle", icon: "checkmark-circle-outline", onPress: () => setSheet({ kind: "task", noteId: cardMenu.id, returnToEditor: false }) },
          { label: "Ajandaya etkinlik ekle", icon: "calendar-outline", onPress: () => setSheet({ kind: "event", noteId: cardMenu.id, returnToEditor: false }) },
          { label: "Metni kopyala", icon: "copy-outline", onPress: () => void copyText(cardMenu) },
          { label: "Markdown olarak paylaş", icon: "share-outline", onPress: () => shareMarkdown([cardMenu]) },
          { label: "Çoğalt", icon: "duplicate-outline", hidden: !isMine(cardMenu), onPress: () => void duplicate(cardMenu) },
          { label: cardMenu.archived ? "Arşivden çıkar" : "Arşivle", icon: cardMenu.archived ? "arrow-undo-outline" : "archive-outline", hidden: !isMine(cardMenu), onPress: () => void archiveOne(cardMenu) },
          { label: "Çöpe taşı", icon: "trash-outline", danger: true, hidden: !isMine(cardMenu), onPress: () => void trashOne(cardMenu) },
          { label: "Paylaşımdan ayrıl", icon: "log-out-outline", danger: true, hidden: isMine(cardMenu), onPress: () => void leave(cardMenu) },
        ]
    : [];

  const bulkMoreActions: SheetAction[] = [
    { label: "Deftere taşı", icon: "folder-outline", onPress: () => setPicker({ kind: "notebook", ids: mine.map((n) => n.id) }) },
    { label: "Markdown olarak paylaş", icon: "share-outline", onPress: () => shareMarkdown(selected) },
  ];

  /* ───────────── çizim ───────────── */
  const loadingFirst = full.isLoading;
  const loadError = full.error && !full.data;
  const visible = results.slice(0, shown);
  const scopeTitle =
    scope.notebookId != null ? notebookPath(notebooks, scope.notebookId) || "Defter" : scope.tag ? `#${scope.tag}` : (SMART_LISTS.find((l) => l.key === scope.list)?.label ?? "Notlar");
  const emptyCopy: Record<SmartList, { icon: keyof typeof Ionicons.glyphMap; title: string; body: string }> = {
    all: { icon: "bulb-outline", title: "İlk notunu yaz", body: "(+) ile saniyeler içinde not al; ya da bir şablonla başla." },
    pinned: { icon: "pin-outline", title: "Sabitlenen not yok", body: "Kartın iğnesine dokun ya da kartı sağa kaydır; burada ve listenin en üstünde durur." },
    recent: { icon: "time-outline", title: "Son 7 günde not yok", body: "Yakın zamanda düzenlediğin notlar burada, en yenisi üstte." },
    tasks: { icon: "checkbox-outline", title: "Açık görevi olan not yok", body: "Nota “- [ ] görev” satırı ya da liste ekle; açık görevler burada toplanır." },
    shared: { icon: "people-outline", title: "Seninle paylaşılan not yok", body: "Ekip arkadaşların bir notu seninle paylaşınca burada görünür." },
    archived: { icon: "archive-outline", title: "Arşiv boş", body: "Arşivlediğin notlar burada saklanır; kartı sola kaydırarak arşivle." },
    trash: { icon: "trash-outline", title: "Çöp kutusu boş", body: "Silinen notlar 30 gün burada kalır, sonra kalıcı silinir." },
  };
  const trashLoading = inTrash && trashQuery.isLoading;

  const renderTile = (hit: { note: ToolNote; snippet: string | null }, index: number) => {
    const note = hit.note;
    const tile = (
      <NoteTile
        note={note}
        layout={layout}
        query={query.trim() || undefined}
        snippet={hit.snippet}
        notebooks={notebooks}
        drawing={previewOf.get(note.id)}
        selecting={selection != null}
        selected={selection ? selection.has(note.id) : wide && editorId === note.id}
        onOpen={(n) => setEditorId(n.id)}
        onSelect={toggleSelect}
        onToggleTask={toggleTask}
        onTogglePin={inTrash ? undefined : (n) => void patchNote(n, { pinned: !n.pinned })}
        onMore={(n) => (selection ? toggleSelect(n) : setCardMenu(n))}
        onTag={(t) => openFilter({ tag: t })}
      />
    );
    const swipeable = layout === "list" && !selection && !inTrash && isMine(note);
    return (
      <Reveal key={note.id} index={index} limit={8} distance={14}>
        {swipeable ? (
          <SwipeRow
            rounded
            right={{ label: note.pinned ? "Sabiti kaldır" : "Sabitle", icon: "pin", color: APP.accent, onTrigger: () => void patchNote(note, { pinned: !note.pinned }) }}
            left={{ label: note.archived ? "Arşivden çıkar" : "Arşivle", icon: "archive", color: colors.brandAccent, onTrigger: () => void archiveOne(note) }}
          >
            {tile}
          </SwipeRow>
        ) : (
          tile
        )}
      </Reveal>
    );
  };

  const renderGroup = (list: typeof visible, offset = 0) =>
    layout === "grid" ? (
      <Masonry items={list} columns={columns} drawn={isDrawn} render={(hit, i) => renderTile(hit, offset + i)} />
    ) : (
      <View style={styles.listGap}>{list.map((hit, i) => renderTile(hit, offset + i))}</View>
    );

  const showGroups = scope.list === "all" && !filtered && scope.notebookId == null && !scope.tag;
  const pinnedHits = showGroups ? visible.filter((h) => h.note.pinned) : [];
  const otherHits = showGroups && pinnedHits.length ? visible.filter((h) => !h.note.pinned) : visible;

  /* Özet telefonda listenin başında, geniş tablette boş duran sağ bölmededir. */
  const summary = loadingFirst ? null : (
    <>
      <Reveal index={0}>
        <NotesHero stats={stats} dateText={new Date().toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "long" })} onList={openList} />
      </Reveal>
      <Reveal index={1}>
        <NotesAttention stats={stats} onList={openList} onOpen={(n) => setEditorId(n.id)} />
      </Reveal>
    </>
  );

  const notesBody = (
    <>
      {isBase && !filtered && !wide ? summary : null}

      <Input
        variant="search"
        value={query}
        onChangeText={setQuery}
        placeholder={inTrash ? "Çöpte ara" : "Notlarda ara (başlık, metin, #etiket)"}
        leadingIcon="search"
        returnKeyType="search"
      />

      {tree.length && !inTrash ? (
        <ChipGroup contentPadding={0}>
          <Chip label="Tüm defterler" size="sm" icon="albums-outline" selected={scope.notebookId == null} onPress={() => setScope((s) => ({ ...s, notebookId: null }))} />
          {tree.map((nb) => (
            <Chip
              key={nb.id}
              label={`${nb.emoji ? `${nb.emoji} ` : ""}${"· ".repeat(nb.depth)}${nb.name}`}
              size="sm"
              icon={nb.emoji ? undefined : "folder-outline"}
              selected={scope.notebookId === nb.id}
              onPress={() => setScope((s) => ({ ...s, notebookId: s.notebookId === nb.id ? null : nb.id }))}
            />
          ))}
        </ChipGroup>
      ) : null}

      {allTags.length && !inTrash ? (
        <ChipGroup contentPadding={0}>
          {allTags.slice(0, 24).map(([name, count]) => (
            <Chip key={name} label={`#${name}`} count={count} size="sm" selected={scope.tag === name} onPress={() => setScope((s) => ({ ...s, tag: s.tag === name ? "" : name }))} />
          ))}
        </ChipGroup>
      ) : null}

      {!isBase ? (
        <View style={styles.scopeRow}>
          <Ionicons name={scope.notebookId != null ? "folder-open-outline" : scope.tag ? "pricetag-outline" : (SMART_LISTS.find((l) => l.key === scope.list)?.icon ?? "documents-outline")} size={20} color={APP.accent} />
          <Text style={styles.scopeTitle} numberOfLines={1} {...textScale.dense}>
            {scopeTitle}
          </Text>
          <Text style={styles.scopeCount} {...textScale.badge}>
            {results.length} not
          </Text>
          <Touchable feedback="chip" haptic="light" onPress={() => openFilter({})} style={styles.scopeClear} accessibilityRole="button" accessibilityLabel="Süzgeci temizle, tüm notlara dön">
            <Text style={styles.scopeClearText} {...textScale.dense}>
              Tüm notlar
            </Text>
          </Touchable>
        </View>
      ) : null}

      {inTrash ? (
        <View style={styles.info}>
          <Ionicons name="time-outline" size={16} color={colors.textTertiary} />
          <Text style={styles.infoText} {...textScale.dense}>
            Çöpteki notlar 30 gün sonra kalıcı silinir. Geri almak için nota dokun ya da basılı tutup seç.
          </Text>
        </View>
      ) : null}

      {loadingFirst || trashLoading ? (
        <View style={styles.listGap}>
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </View>
      ) : loadError ? (
        <ErrorState error={full.error} onRetry={full.refetch} />
      ) : results.length === 0 ? (
        <EmptyState
          variant="inline"
          icon={filtered ? "search-outline" : emptyCopy[scope.list].icon}
          title={filtered ? "Aramaya uyan not yok" : scope.notebookId != null || scope.tag ? "Bu süzgeçte not yok" : emptyCopy[scope.list].title}
          body={filtered ? "Farklı kelimeler dene; tüm kelimeler notta geçmelidir." : scope.notebookId != null || scope.tag ? "Süzgeci temizleyip tüm notlara dön ya da buraya yeni not ekle." : emptyCopy[scope.list].body}
          action={
            filtered
              ? { label: "Aramayı temizle", onPress: () => setQuery("") }
              : !["trash", "archived", "shared"].includes(scope.list)
                ? { label: "Yeni not", onPress: () => openQuick() }
                : undefined
          }
          secondaryAction={!filtered && !["trash", "archived", "shared"].includes(scope.list) ? { label: "Şablonla başla", onPress: () => setMenuOpen(true) } : undefined}
        />
      ) : (
        <>
          {pinnedHits.length ? (
            <View style={styles.group}>
              <SectionHeader title="Sabitlenenler" meta={String(pinnedHits.length)} size="group" inset="flush" />
              {renderGroup(pinnedHits)}
            </View>
          ) : null}
          <View style={styles.group}>
            {pinnedHits.length && otherHits.length ? <SectionHeader title="Diğer notlar" meta={String(otherHits.length)} size="group" inset="flush" /> : null}
            {otherHits.length ? renderGroup(otherHits, pinnedHits.length) : null}
          </View>
          {results.length > shown ? (
            <Touchable feedback="card" haptic="light" onPress={() => setShown((n) => n + PAGE)} style={styles.more} accessibilityRole="button" accessibilityLabel="Daha fazla not göster">
              <Text style={styles.moreText} {...textScale.dense}>
                {results.length - shown} not daha göster
              </Text>
            </Touchable>
          ) : null}
        </>
      )}
    </>
  );

  const browseBody = (
    <NotesBrowse
      tree={tree}
      counts={nbCounts}
      tags={allTags}
      shortcuts={[
        { key: "archived", label: "Arşiv", icon: "archive-outline", count: counts.archived },
        { key: "trash", label: "Çöp", icon: "trash-outline", count: counts.trash },
        { key: "shared", label: "Paylaşılan", icon: "people-outline", count: counts.shared },
      ]}
      activeNotebook={scope.notebookId}
      activeTag={scope.tag}
      onOpenNotebook={(id) => openFilter({ notebookId: id })}
      onEditNotebook={(nb) => setNotebookSheet({ initial: nb })}
      onNewNotebook={() => setNotebookSheet({ initial: {} })}
      onOpenTag={(t) => openFilter({ tag: t })}
      onList={openList}
    />
  );

  const subtitle = inTrash
    ? trashCount
      ? `${trashCount} not çöpte`
      : undefined
    : stats.total
      ? [`${stats.total} not`, stats.tasksOpen ? `${stats.tasksOpen} açık görev` : null].filter(Boolean).join(" · ")
      : undefined;

  const actions =
    tab === "browse"
      ? [{ icon: "folder-open-outline" as const, onPress: () => setNotebookSheet({ initial: {} }), accessibilityLabel: "Yeni defter" }]
      : inTrash
        ? trashCount
          ? [{ icon: "trash-bin-outline" as const, onPress: () => void emptyTrash(), accessibilityLabel: "Çöp kutusunu boşalt", tone: "danger" as const }]
          : []
        : [
            { icon: (layout === "grid" ? "list-outline" : "grid-outline") as keyof typeof Ionicons.glyphMap, onPress: () => chooseLayout(layout === "grid" ? "list" : "grid"), accessibilityLabel: layout === "grid" ? "Liste görünümü" : "Izgara görünümü" },
            ...(canDraw ? [{ icon: "brush-outline" as const, onPress: () => void createDrawingNote(), accessibilityLabel: "Yeni çizim notu" }] : []),
            { icon: "mic-outline" as const, onPress: () => router.push("/yonetim/araclar/sesli-not"), accessibilityLabel: "Sesli hızlı not (Siri)" },
          ];

  const barValue = menuOpen ? "menu" : tab === "browse" ? "browse" : scope.list === "pinned" && scope.notebookId == null && !scope.tag ? "pinned" : isBase ? "notes" : null;
  const barTabs = {
    left: [
      { key: "notes" as const, label: "Notlar", icon: "documents-outline" as const, iconOn: "documents" as const },
      { key: "pinned" as const, label: "Sabit", icon: "pin-outline" as const, iconOn: "pin" as const },
    ],
    right: [
      { key: "browse" as const, label: "Defterler", icon: "folder-open-outline" as const, iconOn: "folder-open" as const },
      { key: "menu" as const, label: "Menü", icon: "grid-outline" as const, iconOn: "grid" as const },
    ],
  };

  const pickerNotes = picker ? items.filter((n) => picker.ids.includes(n.id)) : [];

  return (
    <View style={[styles.root, wide ? styles.split : null]}>
      <View style={wide ? [styles.listPane, { width: listWidth }] : styles.fill}>
      <AdminScreen
        app="not-defteri"
        title="Not defteri"
        subtitle={subtitle}
        actions={actions}
        onRefresh={() => {
          void full.refetch();
          if (inTrash) void trashQuery.refetch();
        }}
        refreshing={full.isRefetching}
      >
        {tab === "browse" ? browseBody : notesBody}
      </AdminScreen>

      {auth.user ? (
        selection ? (
          <NoteSelectionBar
            count={selection.size}
            busy={bulkBusy}
            mode={inTrash ? "trash" : "normal"}
            allPinned={mine.length > 0 && mine.every((n) => n.pinned)}
            archivedView={scope.list === "archived"}
            onClose={() => setSelection(null)}
            onAll={() => setSelection(new Set(results.map((r) => r.note.id)))}
            onPin={() => {
              const pin = !mine.every((n) => n.pinned);
              void bulkPatch(pin ? "Sabitlendi" : "Sabitleme kaldırıldı", () => ({ pinned: pin }), (n) => ({ pinned: n.pinned }));
            }}
            onColor={() => setPicker({ kind: "color", ids: mine.map((n) => n.id) })}
            onTag={() => setPicker({ kind: "tag", ids: mine.map((n) => n.id) })}
            onArchive={() => {
              const next = scope.list !== "archived";
              void bulkPatch(next ? "Arşivlendi" : "Arşivden çıkarıldı", () => ({ archived: next }), (n) => ({ archived: n.archived })).then(() => setSelection(null));
            }}
            onTrash={() => void bulkTrash()}
            onMore={() => setBulkMore(true)}
            onRestore={() => void bulkRestore()}
            onDestroy={() => void bulkDestroy()}
          />
        ) : (
          <PillTabBar
            app="not-defteri"
            left={barTabs.left}
            right={barTabs.right}
            value={barValue}
            onSelect={(key) => {
              if (key === "menu") setMenuOpen(true);
              else if (key === "browse") {
                setTab("browse");
                setSelection(null);
              } else if (key === "pinned") openList("pinned");
              else openList("all");
            }}
            onAdd={() => (tab === "browse" ? setNotebookSheet({ initial: {} }) : openQuick())}
            addLabel={tab === "browse" ? "Yeni defter" : "Yeni not"}
          />
        )
      ) : null}

      </View>

      <NoteEditor
        visible={editorId != null && editorNote != null}
        pane={wide}
        note={editorNote}
        notes={items}
        notebooks={notebooks}
        tagSuggestions={tagNames}
        drawNew={drawFor != null && drawFor === editorId}
        onDrawOpened={() => setDrawFor(null)}
        onClose={closeEditor}
        onLeave={dropIfEmpty}
        saver={saver}
        applyRef={applyToEditor}
        onKeepMine={keepMine}
        onTakeTheirs={takeTheirs}
        onAction={(kind, note, extra) => void onEditorAction(kind, note, extra)}
        onOpenTitle={(title) => void openByTitle(title)}
        onCreateNotebook={() => {
          setReopenAfterNotebook(editorId);
          // Defter kaydedilince not yeni defterle yeniden açılır; boş olsa da silinmemeli.
          if (editorId != null && wide) fresh.current.delete(editorId);
          setEditorId(null);
          setTimeout(() => setNotebookSheet({ initial: {} }), 150);
        }}
      />
      {wide && !editorNote ? (
        <ScrollView style={styles.placeholder} contentContainerStyle={[styles.placeholderContent, { paddingTop: insets.top + space.xxl }]}>
          {loadError ? null : summary}
          <EmptyState
            variant="inline"
            icon="document-text-outline"
            title="Bir not seç"
            body={canDraw ? "Soldan bir not aç, yeni not yaz ya da kalemle çiz." : "Soldan bir not aç ya da yeni not yaz."}
            action={{ label: "Yeni not", onPress: () => openQuick() }}
            secondaryAction={canDraw ? { label: "Yeni çizim", onPress: () => void createDrawingNote() } : undefined}
          />
        </ScrollView>
      ) : null}

      <QuickNoteSheet
        visible={quick.open}
        nonce={quick.nonce}
        initialKind={quick.kind}
        notebooks={notebooks}
        defaultNotebook={scope.notebookId}
        defaultTag={scope.tag}
        onClose={() => setQuick((q) => ({ ...q, open: false }))}
        onSave={saveQuick}
        onDetailed={async (input) => {
          const item = await createNote(defaults(input));
          setQuick((q) => ({ ...q, open: false }));
          openCreated(item);
        }}
        onTemplate={(key) => void createFromTemplate(key)}
      />

      <NotesMenu
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        current={tab === "notes" && scope.notebookId == null && !scope.tag ? scope.list : null}
        counts={counts}
        layout={layout}
        sort={sort}
        notebookCount={notebooks.length}
        onList={openList}
        onBrowse={() => {
          setMenuOpen(false);
          setTab("browse");
        }}
        onLayout={chooseLayout}
        onSort={chooseSort}
        onTemplates={() => {
          setMenuOpen(false);
          setTimeout(() => openQuick(), 200);
        }}
        onNewDrawing={
          canDraw
            ? () => {
                setMenuOpen(false);
                setTimeout(() => void createDrawingNote(), 250);
              }
            : undefined
        }
        onNewList={() => {
          setMenuOpen(false);
          setTimeout(() => openQuick("checklist"), 200);
        }}
        onNewNotebook={() => {
          setMenuOpen(false);
          setTimeout(() => setNotebookSheet({ initial: {} }), 200);
        }}
        onExport={() => {
          setMenuOpen(false);
          shareMarkdown(results.map((r) => r.note));
        }}
        onVoice={() => {
          setMenuOpen(false);
          router.push("/yonetim/araclar/sesli-not");
        }}
        onEmptyTrash={() => {
          setMenuOpen(false);
          void emptyTrash();
        }}
      />

      <ShareSheet
        visible={sheet?.kind === "share"}
        note={sheetNote}
        onClose={closeSheet}
        onSaved={(shares) => {
          if (sheetNote) replaceLocal({ ...sheetNote, share_count: shares.length });
          closeSheet();
        }}
      />
      <VersionsSheet
        visible={sheet?.kind === "versions"}
        note={sheetNote}
        onClose={closeSheet}
        onRestored={(item) => {
          replaceLocal(item);
          toast.show({ message: "Sürüm geri yüklendi.", tone: "success" });
          setSheet(null);
          setEditorId(null);
          setTimeout(() => setEditorId(item.id), 200);
        }}
      />
      <TaskSheet
        visible={sheet?.kind === "task"}
        note={sheetNote}
        selection={sheet?.selection}
        onClose={closeSheet}
        onDone={(message) => {
          toast.show({ message, tone: "success" });
          closeSheet();
        }}
      />
      <EventSheet
        visible={sheet?.kind === "event"}
        note={sheetNote}
        onClose={closeSheet}
        onDone={(message) => {
          toast.show({ message, tone: "success" });
          closeSheet();
        }}
      />
      <LinksSheet
        visible={sheet?.kind === "links"}
        note={sheetNote}
        onClose={closeSheet}
        onSave={(values) => {
          if (sheetNote) void patchNote(sheetNote, values);
          toast.show({ message: "Bağlantılar kaydedildi.", tone: "success" });
          closeSheet();
        }}
      />

      <NotebookSheet
        visible={notebookSheet != null}
        initial={notebookSheet?.initial ?? null}
        notebooks={notebooks}
        onClose={() => {
          setNotebookSheet(null);
          if (reopenAfterNotebook != null) {
            const id = reopenAfterNotebook;
            setReopenAfterNotebook(null);
            setTimeout(() => setEditorId(id), 150);
          }
        }}
        onSaved={(item, edited) => {
          setFull((d) => ({ ...d, notebooks: edited ? d.notebooks.map((n) => (n.id === item.id ? { ...n, ...item } : n)) : [...d.notebooks, item] }));
          setNotebookSheet(null);
          toast.show({ message: edited ? "Defter kaydedildi." : "Defter oluşturuldu.", tone: "success" });
          if (!edited && reopenAfterNotebook == null) openFilter({ notebookId: item.id });
          if (reopenAfterNotebook != null) {
            const id = reopenAfterNotebook;
            setReopenAfterNotebook(null);
            const target = items.find((n) => n.id === id);
            if (target) void patchNote(target, { notebook_id: item.id });
            setTimeout(() => setEditorId(id), 150);
          }
        }}
        onDeleted={(nb) => void deleteNotebook(nb)}
      />

      <NotebookPicker
        visible={picker?.kind === "notebook"}
        notebooks={notebooks}
        value={pickerNotes.length === 1 ? (pickerNotes[0].notebook_id ?? null) : undefined}
        onClose={() => setPicker(null)}
        onPick={(id) => {
          const ids = picker?.ids ?? [];
          setPicker(null);
          const targets = items.filter((n) => ids.includes(n.id));
          if (targets.length === 1) void patchNote(targets[0], { notebook_id: id });
          else
            void bulkPatchTargets(targets, "Deftere taşındı", () => ({ notebook_id: id }), (n) => ({ notebook_id: n.notebook_id ?? null }));
          setSelection(null);
        }}
        onCreate={() => {
          setPicker(null);
          setTimeout(() => setNotebookSheet({ initial: {} }), 150);
        }}
      />
      <ColorSheet
        visible={picker?.kind === "color"}
        count={picker?.ids.length ?? 0}
        onClose={() => setPicker(null)}
        onPick={(color) => {
          const ids = picker?.ids ?? [];
          setPicker(null);
          const targets = items.filter((n) => ids.includes(n.id));
          if (targets.length === 1) void patchNote(targets[0], { color: color || null });
          else void bulkPatchTargets(targets, "Renk verildi", () => ({ color: color || null }), (n) => ({ color: n.color }));
          setSelection(null);
        }}
      />
      <TagSheet
        visible={picker?.kind === "tag"}
        count={picker?.ids.length ?? 0}
        suggestions={tagNames}
        onClose={() => setPicker(null)}
        onAdd={(tag) => {
          const ids = picker?.ids ?? [];
          setPicker(null);
          const targets = items.filter((n) => ids.includes(n.id));
          void bulkPatchTargets(
            targets,
            "Etiket eklendi",
            (n) => ({ tags: n.tags.some((t) => t.toLocaleLowerCase("tr-TR") === tag.toLocaleLowerCase("tr-TR")) ? n.tags : [...n.tags, tag].slice(0, 12) }),
            (n) => ({ tags: n.tags })
          );
          setSelection(null);
        }}
      />

      <ActionSheet visible={cardMenu != null} onClose={() => setCardMenu(null)} title={cardMenu?.title || "Not"} actions={cardActions} />
      <ActionSheet visible={bulkMore} onClose={() => setBulkMore(false)} title={`${selection?.size ?? 0} not`} actions={bulkMoreActions} />
    </View>
  );

  /** Seçimden bağımsız hedef listesiyle toplu yazma (renk / etiket / defter seçicileri). */
  async function bulkPatchTargets(targets: ToolNote[], label: string, make: (n: ToolNote) => NoteInput, undo: (n: ToolNote) => NoteInput) {
    const own = targets.filter(isMine);
    const list = own.length ? own : targets.filter((n) => n.access !== "viewer");
    if (!list.length) return;
    list.forEach((n) => replaceLocal({ ...n, ...make(n) } as ToolNote));
    const done = await Promise.allSettled(list.map((n) => updateNote(n.id, make(n))));
    done.forEach((r) => r.status === "fulfilled" && replaceLocal(r.value));
    refetchAll();
    const failed = done.filter((r) => r.status === "rejected").length;
    toast.show({
      message: failed ? `${list.length - failed} not güncellendi, ${failed} güncellenemedi.` : `${label} (${list.length} not)`,
      tone: failed ? "warn" : "success",
      action: {
        label: "Geri al",
        onPress: () => {
          list.forEach((n) => replaceLocal(n));
          void Promise.allSettled(list.map((n) => updateNote(n.id, undo(n)))).then(refetchAll);
        },
      },
    });
  }
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  fill: { flex: 1 },
  split: { flexDirection: "row" },
  placeholderContent: { flexGrow: 1, width: "100%", maxWidth: 620, alignSelf: "center", gap: space.md, paddingHorizontal: space.xl, paddingBottom: space.xxl },
  listPane: { overflow: "hidden" },
  placeholder: { flex: 1, borderLeftWidth: hairline, borderLeftColor: colors.border },
  listGap: { gap: space.sm },
  group: { gap: space.sm },
  scopeRow: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 44 },
  scopeTitle: { ...type.h2, color: colors.textPrimary, flexShrink: 1 },
  scopeCount: { ...type.numSmStrong, color: colors.textTertiary, flex: 1 },
  scopeClear: { minHeight: 44, justifyContent: "center", paddingHorizontal: space.md, borderRadius: radius.pill, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  scopeClearText: { ...type.labelSm, color: APP.accent },
  info: { flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.md, borderRadius: radius.lg, backgroundColor: colors.surface2 },
  infoText: { ...type.caption, color: colors.textSecondary, flex: 1 },
  more: { minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: withAlpha(colors.surface1, 1) },
  moreText: { ...type.label, color: APP.accent },
});

