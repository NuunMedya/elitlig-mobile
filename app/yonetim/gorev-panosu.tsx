/**
 * YAPILACAKLAR — web /yonetim/yapilacaklar sayfasının yerel karşılığı.
 *
 * Tek arayüz: menüden (/yonetim/gorevler) ve alt menüdeki "İşler" sekmesinden
 * AYNI ekran açılır (kendi alt çubuğu: Bugün · Liste · (+) · Plan · Menü).
 *
 *   BUGÜN  ilerleme halkası (bugün tamamlanan / toplam), sayarak gelen sayılar,
 *          son 14 günün tamamlama trendi, dikkat şeridi, bugünün işleri.
 *   LİSTE  akıllı listeler (çip şeridi ya da Menü): Bugün, Bu hafta, Gecikmiş,
 *          Yaklaşan, Kendime, Tüm işler · Bana atananlar, Atadıklarım, Maç
 *          görevleri · Görüşme takipleri · Ekip takibi · her etiket · Tamamlanan.
 *          Görünüm: Liste (zaman / durum / gün / kişi gruplu, katlanır) ya da Pano
 *          (Yapılacak · Sürüyor · Tamamlandı; kartın "Taşı" menüsüyle).
 *   PLAN   14 günlük iş yükü şeridi + seçilen günün işleri.
 *   (+)    hızlı ekle sayfası: başlık + doğal dil + tek dokunuşluk çipler.
 *   MENÜ   bütün listeler, etiketler, görünüm, süzgeç, ekibe görev ata, maç
 *          görevlendir (staff.assign), tamamlananları arşivle.
 *
 * SATIR: halkaya dokun = tamamla (onay animasyonu, haptic, satır kayarak solar),
 * sağa kaydır = tamamla, sola kaydır = yarına ertele, "⋯" = hızlı eylemler,
 * basılı tut = çoklu seçim (toplu tamamla / ertele / önemli / sabitle / arşivle / sil).
 * Veri: GET /api/todos?view=board; özetler ondan türetilir (yeni uç yok).
 *
 * Bildirimden ya da ajandadan `?id=` ile gelinirse kart açık başlar; `?list=`
 * ve eski `?tab=` doğrudan Liste bölümünü açar.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { ActionSheet, AdminScreen, SegmentField, confirmAction, type SheetAction } from "@/components/admin";
import { PillTabBar } from "@/components/admin/tools/PillTabBar";
import { ToolTabs } from "@/components/admin/tools/ToolApp";
import { AttentionStrip } from "@/components/admin/tools/todo/ozet/AttentionStrip";
import { TodayHero } from "@/components/admin/tools/todo/ozet/TodayHero";
import { TrendCard } from "@/components/admin/tools/todo/ozet/TrendCard";
import { QuickAddSheet, type QuickAddPayload } from "@/components/admin/tools/todo/QuickAddSheet";
import { SelectionBar } from "@/components/admin/tools/todo/SelectionBar";
import { TeamOverview } from "@/components/admin/tools/todo/TeamOverview";
import { TodoComposerSheet, type ComposerState } from "@/components/admin/tools/todo/TodoComposerSheet";
import { BoardCard, PersonDot, ProgressBar, TodoRow } from "@/components/admin/tools/todo/TodoCards";
import { TodoDetailSheet } from "@/components/admin/tools/todo/TodoDetailSheet";
import { TodoMenu } from "@/components/admin/tools/todo/TodoMenu";
import { TodoPlan } from "@/components/admin/tools/todo/TodoPlan";
import { completionTrend, newAssigned, todayStats } from "@/components/admin/tools/todo/stats";
import {
  COLUMNS,
  FIXED_GROUPING,
  KIND_FILTERS,
  PERSONAL_VIEWS,
  STATUS_LABELS,
  TEAM_VIEWS,
  VIEWS,
  buildGroups,
  endOfDay,
  formatDue,
  inView,
  isDelegated,
  isDueToday,
  isLate,
  labelView,
  matchesSearch,
  openCount,
  orderAfterDrop,
  sortColumn,
  sortRows,
  viewLabel,
  type GroupBy,
  type RowGroup,
} from "@/components/admin/tools/todo/boardUtils";
import {
  BottomSheet,
  Chip,
  EmptyState,
  ErrorState,
  GradientBar,
  IconTile,
  Input,
  Reveal,
  SectionHeader,
  SkeletonCard,
  SkeletonListRow,
  Touchable,
  refreshControlProps,
  useRefresh,
  useToast,
} from "@/components/ui";
import { useAppActive } from "@/hooks/useLiveFavoriteCount";
import { errorText } from "@/lib/admin/errors";
import {
  archiveDoneTodos,
  bulkTodos,
  createTodo,
  deleteTodo,
  getBoardTodos,
  getTodoAssignees,
  getTodoCatalog,
  reorderTodos,
  todoKeys,
  updateTodoFull,
  type TodoBulkAction,
  type TodoCreateInput,
  type TodoPatch,
  type TodoStatus,
  type TodoTask,
} from "@/lib/api/todos";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { useAuth } from "@/providers/AuthProvider";
import { colors, haptics, hairline, layout, radius, space, textScale, type, upperTR } from "@/theme";
import Ionicons from "@expo/vector-icons/Ionicons";

const APP = TOOL_APPS.gorevler;
const MODE_KEY = "todo:view";
const LIST_KEY = "todo:list";
const GROUP_KEY = "todo:groupBy";
const COLLAPSE_KEY = "todo:collapsed";

type Section = "ozet" | "liste" | "plan";

const EMPTY: Record<string, { icon: keyof typeof Ionicons.glyphMap; title: string; text: string }> = {
  today: { icon: "sunny-outline", title: "Bugün için planlı iş yok", text: "Yukarıya yazdığın iş bugüne eklenir. İleriye dönük işler Yaklaşan listesinde." },
  upcoming: { icon: "calendar-outline", title: "Tarihli iş yok", text: "Bir işe gün verdiğinde burada gün gün sıralanır." },
  week: { icon: "calendar-number-outline", title: "Bu hafta bitecek iş yok", text: "Pazar gününe kadar son tarihi olan işler burada toplanır." },
  late: { icon: "checkmark-circle-outline", title: "Geciken iş yok", text: "Son tarihi geçen işler burada toplanır; şu an hepsi yolunda." },
  self: { icon: "person-outline", title: "Kendine eklediğin iş yok", text: "Yukarıya yazdığın iş kendi listene eklenir." },
  all: { icon: "clipboard-outline", title: "Listen boş", text: "İlk işini yukarıdaki kutuya yaz. Sana atanan görevler ve maç görevlerin de burada belirir." },
  assigned_to_me: { icon: "file-tray-outline", title: "Sana atanmış görev yok", text: "Ekipten biri sana görev verdiğinde burada belirir." },
  assigned_by_me: { icon: "paper-plane-outline", title: "Henüz kimseye görev vermedin", text: "Ekibe verdiğin görevleri burada kişi kişi, ne kadarının bittiğiyle izlersin." },
  system: { icon: "mic-outline", title: "Maç görevi yok", text: "Bir maça görevlendirildiğinde kartı kendiliğinden buraya düşer." },
  done: { icon: "checkmark-done-outline", title: "Henüz tamamlanan yok", text: "Bitirdiğin işler 30 gün burada durur." },
  label: { icon: "pricetag-outline", title: "Bu etiketle kart kalmadı", text: "Yukarıya yazdığın iş bu etiketle eklenir." },
};

type Row = { type: "group"; group: RowGroup; closed: boolean } | { type: "task"; task: TodoTask; hidePerson: boolean };

export default function TodoBoardScreen() {
  const router = useRouter();
  const toast = useToast();
  const auth = useAuth();
  const queryClient = useQueryClient();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ id?: string; list?: string; tab?: string }>();
  const appActive = useAppActive();
  // Eski "Görevlerim" bağlantıları (?tab=assigned|done) ilgili listeye açılır.
  const paramList = params.list || (params.tab === "assigned" ? "assigned_by_me" : params.tab === "done" ? "done" : "");

  const [section, setSection] = useState<Section>(paramList ? "liste" : "ozet");
  const [menuOpen, setMenuOpen] = useState(false);
  const [quick, setQuick] = useState<{ open: boolean; nonce: number }>({ open: false, nonce: 0 });
  const [selection, setSelection] = useState<Set<number> | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkMore, setBulkMore] = useState(false);
  const [mode, setMode] = useState<"list" | "board">("list");
  const [list, setList] = useState<string>(paramList || "all");
  const [groupBy, setGroupBy] = useState<"date" | "status">("date");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [openId, setOpenId] = useState<number | null>(params.id ? Number(params.id) : null);
  const [composer, setComposer] = useState<ComposerState | null>(null);
  const [moving, setMoving] = useState<TodoTask | null>(null);
  const [menu, setMenu] = useState<TodoTask | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const [m, l, g, c] = await Promise.all([
          AsyncStorage.getItem(MODE_KEY),
          AsyncStorage.getItem(LIST_KEY),
          AsyncStorage.getItem(GROUP_KEY),
          AsyncStorage.getItem(COLLAPSE_KEY),
        ]);
        if (m === "board" || m === "list") setMode(m);
        if (l && !paramList) setList(JSON.parse(l));
        if (g === "status" || g === "date") setGroupBy(g);
        if (c) setCollapsed(JSON.parse(c));
      } catch {
        /* varsayılanlar */
      }
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (params.id) setOpenId(Number(params.id));
  }, [params.id]);
  useEffect(() => {
    if (paramList) {
      setList(paramList);
      setSection("liste");
    }
  }, [paramList]);

  const remember = (key: string, value: string) => void AsyncStorage.setItem(key, value).catch(() => undefined);

  const boardKey = todoKeys.board();
  const boardQuery = useQuery({ queryKey: boardKey, queryFn: getBoardTodos, staleTime: 15_000, refetchInterval: appActive ? 60_000 : false });
  const catalogQuery = useQuery({ queryKey: todoKeys.catalog(), queryFn: getTodoCatalog, staleTime: 5 * 60_000 });
  const peopleQuery = useQuery({
    queryKey: todoKeys.assignees(""),
    queryFn: () => getTodoAssignees(""),
    staleTime: 5 * 60_000,
    enabled: Boolean(catalogQuery.data?.canAssign),
  });
  const people = peopleQuery.data ?? [];
  const catalog = catalogQuery.data;
  const canAssign = Boolean(catalog?.canAssign);
  const canOversee = Boolean(catalog?.canOversee);
  const canAssignCrew = Boolean(catalog?.canAssignCrew);
  const items = useMemo(() => boardQuery.data ?? [], [boardQuery.data]);

  const refresh = useRefresh(
    () => {
      void queryClient.invalidateQueries({ queryKey: todoKeys.all });
    },
    { refreshing: boardQuery.isRefetching }
  );

  /** Önbelleği gelen kartlarla günceller (arşivlenenler düşer). */
  const upsert = useCallback(
    (incoming: TodoTask | TodoTask[]) => {
      const listIn = (Array.isArray(incoming) ? incoming : [incoming]).filter(Boolean);
      if (!listIn.length) return;
      queryClient.setQueryData<TodoTask[]>(boardKey, (prev = []) => {
        const map = new Map(prev.map((row) => [row.id, row] as const));
        listIn.forEach((item) => {
          if (item.archived) map.delete(item.id);
          else map.set(item.id, item);
        });
        return [...map.values()];
      });
      // Diğer görev ekranları (Görevlerim, özetler) tazelensin.
      void queryClient.invalidateQueries({ queryKey: todoKeys.summary() });
      void queryClient.invalidateQueries({ queryKey: ["admin", "todos", "list"] });
    },
    [queryClient, boardKey]
  );
  const setLocal = (fn: (prev: TodoTask[]) => TodoTask[]) => queryClient.setQueryData<TodoTask[]>(boardKey, (prev = []) => fn(prev));

  const fail = (error: unknown, fallback: string) => toast.show({ message: errorText(error, fallback), tone: "danger" });

  /** Durum değişimi: önce ekranda, sonra sunucuda; hata olursa geri al. */
  const handleStatus = useCallback(
    async (task: TodoTask, status: TodoStatus) => {
      setLocal((prev) =>
        prev.map((row) =>
          row.id === task.id ? { ...row, status, statusLabel: STATUS_LABELS[status], completedAt: status === "done" ? new Date().toISOString() : null } : row
        )
      );
      try {
        const { item: saved, spawned } = await updateTodoFull(task.id, { status });
        upsert(spawned ? [saved, spawned] : saved);
        if (status === "done") {
          toast.show({ message: spawned ? `“${task.title}” tamamlandı; sonraki tekrar ${formatDue(spawned.dueAt) || "eklendi"}.` : `“${task.title}” tamamlandı.`, tone: "success", action: { label: "Geri al", onPress: () => void handleStatus(saved, task.status) } });
        }
      } catch (error) {
        upsert(task);
        fail(error, "Durum değiştirilemedi.");
      }
    },
    [upsert] // eslint-disable-line react-hooks/exhaustive-deps
  );

  /** Pano taşıma: sütun ve sıra. */
  const handleMove = async (task: TodoTask, status: TodoStatus, orderedIds: number[]) => {
    const positions = new Map(orderedIds.map((id, index) => [id, index] as const));
    setLocal((prev) =>
      prev.map((row) => {
        if (row.id === task.id) {
          return { ...row, status, statusLabel: STATUS_LABELS[status], position: positions.get(task.id), completedAt: status === "done" ? row.completedAt || new Date().toISOString() : null };
        }
        return positions.has(row.id) && row.permissions?.canChangeStatus ? { ...row, position: positions.get(row.id) } : row;
      })
    );
    try {
      upsert(await reorderTodos({ status, ids: orderedIds, moved_id: task.id }));
    } catch (error) {
      void boardQuery.refetch();
      fail(error, "Kart taşınamadı.");
    }
  };

  const patchTask = useCallback(
    async (task: TodoTask, payload: TodoPatch) => {
      const { item: saved, spawned } = await updateTodoFull(task.id, payload);
      upsert(spawned ? [saved, spawned] : saved);
      if (payload.archived) toast.show({ message: "Kart arşivlendi.", tone: "success" });
      else if (spawned) toast.show({ message: `Tekrar eden iş: sonraki kart ${formatDue(spawned.dueAt) || "eklendi"}.`, tone: "success" });
      return saved;
    },
    [upsert, toast]
  );

  const knownLabels = useMemo(() => {
    const map = new Map<string, { text: string; color: string; count: number }>();
    items.forEach((item) =>
      (item.labels || []).forEach((entry) => {
        const key = entry.text.toLocaleLowerCase("tr-TR");
        if (!map.has(key)) map.set(key, { ...entry, count: 0 });
        if (item.status !== "done") map.get(key)!.count += 1;
      })
    );
    return [...map.values()].sort((a, b) => a.text.localeCompare(b.text, "tr"));
  }, [items]);

  // Kayıtlı liste artık yoksa (etiket silindi, yetki yok) "Tüm işler"e düş.
  const current = useMemo(() => {
    const label = viewLabel(list);
    if (label) return knownLabels.some((e) => e.text === label) || boardQuery.isLoading ? list : "all";
    if (list === "team") return canOversee ? "team" : "all";
    return VIEWS[list] ? list : "all";
  }, [list, knownLabels, boardQuery.isLoading, canOversee]);
  const currentLabel = viewLabel(current);
  const currentLabelEntry = currentLabel ? knownLabels.find((e) => e.text === currentLabel) : null;

  const chooseList = (next: string) => {
    setList(next);
    remember(LIST_KEY, JSON.stringify(next));
  };

  const counts = useMemo(() => {
    const result: Record<string, number> = { open: 0, overdue: 0, dueToday: 0 };
    [...PERSONAL_VIEWS, ...TEAM_VIEWS, "followups", "done"].forEach((key) => {
      result[key] = openCount(items, key);
    });
    items.forEach((item) => {
      if (item.status === "done" || isDelegated(item)) return;
      result.open += 1;
      if (isLate(item)) result.overdue += 1;
      else if (isDueToday(item)) result.dueToday += 1;
    });
    return result;
  }, [items]);

  const inList = useMemo(() => items.filter((item) => inView(item, current)), [items, current]);
  const visible = useMemo(() => inList.filter((item) => (!kind || item.kind === kind) && matchesSearch(item, search)), [inList, kind, search]);
  const filtered = Boolean(search || kind);

  const fixedGrouping = FIXED_GROUPING[current];
  const rowsGroupBy: GroupBy = fixedGrouping || groupBy;
  const boardAllowed = current !== "done" && current !== "team";
  const shownMode = boardAllowed ? mode : "list";
  const showSystem = counts.system > 0 || canAssignCrew;
  const progress = { done: inList.filter((i) => i.status === "done").length, total: inList.length };
  const showRing = !["all", "upcoming", "done", "team"].includes(current) && progress.total > 0;

  const headline =
    boardQuery.isLoading && !items.length
      ? "Yükleniyor…"
      : counts.open === 0
        ? "Bekleyen işin yok"
        : // Başlık altı tek satırdır: en önemli sayı başta, kısa kelimelerle
          // (dar ekranda "toplam 8 a…" diye kesiliyordu).
          [`${counts.open} açık`, counts.overdue ? `${counts.overdue} geciken` : null, counts.dueToday ? `bugün ${counts.dueToday}` : null].filter(Boolean).join(" · ");

  /* ───────────── ekleme ───────────── */

  const create = async (payload: TodoCreateInput) => {
    const created = await createTodo({ ...payload, kind: payload.kind ?? "task" });
    upsert(created);
    return created;
  };

  const handleQuickAdd = async ({ labels: typed = [], ...payload }: QuickAddPayload) => {
    const labelColor = (text: string) => knownLabels.find((entry) => entry.text === text)?.color || "gray";
    const labels = [
      ...(currentLabelEntry ? [{ text: currentLabelEntry.text, color: currentLabelEntry.color }] : []),
      ...typed.filter((text) => text !== currentLabelEntry?.text).map((text) => ({ text, color: labelColor(text) })),
    ];
    try {
      const created = await create({ kind: "task", ...payload, ...(labels.length ? { labels } : {}) });
      const hidden = created.some((item) => !inView(item, current)) || (kind && created.some((item) => item.kind !== kind)) || search;
      const assigned = payload.assignee_ids?.length ? created.map((item) => item.owner?.name).filter(Boolean).join(", ") : "";
      toast.show({
        message: assigned ? `${assigned} kişisine görev atandı.` : hidden ? "Eklendi; şu anki liste ya da süzgeç yüzünden burada görünmüyor olabilir." : "Listene eklendi.",
        tone: "success",
      });
      return true;
    } catch (error) {
      fail(error, "Kart eklenemedi.");
      return false;
    }
  };

  const handleColumnAdd = async (status: TodoStatus, title: string) => {
    try {
      await create({ kind: "task", title, status });
      return true;
    } catch (error) {
      fail(error, "Kart eklenemedi.");
      return false;
    }
  };

  const handleArchiveDone = async () => {
    const ok = await confirmAction({
      title: "Tamamlananlar kaldırılsın mı?",
      message: "Tamamladığın kartlar listeden kaldırılır. Başkasına atadığın kartlar kalır.",
      confirmLabel: "Arşivle",
    });
    if (!ok) return;
    try {
      const result = await archiveDoneTodos();
      setLocal((prev) => prev.filter((row) => !(row.status === "done" && row.permissions?.isOwner)));
      toast.show({ message: result?.message || "Tamamlananlar arşivlendi.", tone: "success" });
    } catch (error) {
      fail(error, "Arşivlenemedi.");
    }
  };

  const handleRemove = async (task: TodoTask) => {
    const ok = await confirmAction({ title: "Kart silinsin mi?", message: `“${task.title}” kalıcı olarak silinir.`, confirmLabel: "Sil", destructive: true });
    if (!ok) return;
    try {
      await deleteTodo(task.id);
      setLocal((prev) => prev.filter((row) => row.id !== task.id));
      setOpenId(null);
      toast.show({ message: "Kart silindi.", tone: "success" });
      void queryClient.invalidateQueries({ queryKey: todoKeys.summary() });
    } catch (error) {
      fail(error, "Kart silinemedi.");
    }
  };

  const openComposer = (extra: ComposerState = {}) => {
    setOpenId(null);
    setComposer(extra);
  };

  /* ───────────── taşıma menüsü ───────────── */

  const columns = useMemo(
    () => COLUMNS.map((column) => ({ ...column, cards: sortColumn(visible.filter((item) => item.status === column.key), column.key) })),
    [visible]
  );

  const moveActions: SheetAction[] = (() => {
    if (!moving) return [];
    const colIndex = COLUMNS.findIndex((c) => c.key === moving.status);
    const column = columns[colIndex];
    const index = column ? column.cards.findIndex((c) => c.id === moving.id) : -1;
    const prev = COLUMNS[colIndex - 1];
    const next = COLUMNS[colIndex + 1];
    const toColumn = (key: TodoStatus) => {
      const target = columns.find((c) => c.key === key);
      void handleMove(moving, key, orderAfterDrop(target?.cards ?? [], moving.id, 0));
    };
    return [
      { label: `${prev?.title ?? ""} sütununa taşı`, icon: "arrow-back", hidden: !prev, onPress: () => prev && toColumn(prev.key) },
      { label: `${next?.title ?? ""} sütununa taşı`, icon: "arrow-forward", hidden: !next, onPress: () => next && toColumn(next.key) },
      {
        label: "En üste al",
        icon: "arrow-up-circle-outline",
        hidden: index <= 0,
        onPress: () => column && void handleMove(moving, moving.status, orderAfterDrop(column.cards, moving.id, 0)),
      },
      {
        label: "Bir yukarı",
        icon: "chevron-up",
        hidden: index <= 0,
        onPress: () => column && void handleMove(moving, moving.status, orderAfterDrop(column.cards, moving.id, index - 1)),
      },
      {
        label: "Bir aşağı",
        icon: "chevron-down",
        hidden: !column || index < 0 || index >= column.cards.length - 1,
        onPress: () => column && void handleMove(moving, moving.status, orderAfterDrop(column.cards, moving.id, index + 1)),
      },
      { label: "Kartı aç", icon: "open-outline", onPress: () => setOpenId(moving.id) },
    ];
  })();

  /* ───────────── basılı tut: hızlı eylemler ───────────── */

  const quickPatch = (task: TodoTask, payload: TodoPatch, message: string) =>
    void patchTask(task, payload)
      .then(() => {
        if (!payload.archived) toast.show({ message, tone: "success" });
      })
      .catch((error) => fail(error, "Kart güncellenemedi."));

  const menuActions: SheetAction[] = (() => {
    if (!menu) return [];
    const task = menu;
    const canStatus = Boolean(task.permissions?.canChangeStatus);
    const canEdit = Boolean(task.permissions?.canEdit);
    const done = task.status === "done";
    return [
      { label: "Tamamla", icon: "checkmark-circle-outline", hidden: !canStatus || done, onPress: () => void handleStatus(task, "done") },
      { label: "Başladım (sürüyor)", icon: "play-outline", hidden: !canStatus || task.status !== "open", onPress: () => void handleStatus(task, "in_progress") },
      { label: "Duraklat", icon: "pause-outline", hidden: !canStatus || task.status !== "in_progress", onPress: () => void handleStatus(task, "open") },
      { label: "Yeniden aç", icon: "refresh-outline", hidden: !canStatus || !done, onPress: () => void handleStatus(task, "open") },
      { label: "Bugüne al", icon: "sunny-outline", hidden: !canEdit || done, onPress: () => quickPatch(task, { due_at: endOfDay(0).toISOString() }, "Bugüne alındı.") },
      { label: "Yarına ertele", icon: "arrow-redo-outline", hidden: !canEdit || done, onPress: () => quickPatch(task, { due_at: endOfDay(1).toISOString() }, "Yarına ertelendi.") },
      { label: "Haftaya ertele", icon: "calendar-outline", hidden: !canEdit || done, onPress: () => quickPatch(task, { due_at: endOfDay(7).toISOString() }, "Bir hafta ertelendi.") },
      {
        label: task.priority === "high" ? "Önceliği normale çek" : "Önemli olarak işaretle",
        icon: "flag-outline",
        hidden: !canEdit || done,
        onPress: () => quickPatch(task, { priority: task.priority === "high" ? "normal" : "high" }, task.priority === "high" ? "Öncelik normale çekildi." : "Önemli olarak işaretlendi."),
      },
      {
        label: task.pinned ? "Sabitlemeyi kaldır" : "Üste sabitle",
        icon: "pin-outline",
        hidden: !task.permissions?.isOwner,
        onPress: () => quickPatch(task, { pinned: !task.pinned }, task.pinned ? "Sabitleme kaldırıldı." : "Üste sabitlendi."),
      },
      { label: "Düzenle", icon: "create-outline", hidden: !canEdit, onPress: () => openComposer({ task }) },
      { label: "Sil", icon: "trash-outline", danger: true, hidden: !task.permissions?.canDelete, onPress: () => void handleRemove(task) },
    ];
  })();


  const boardAddAllowed = !["assigned_to_me", "assigned_by_me", "system", "done", "team", "late"].includes(current);
  const visibleTaskIds = visible.map((item) => item.id);
  const changeMode = (next: "list" | "board") => {
    setMode(next);
    remember(MODE_KEY, next);
  };

  /* ───────────── bölüm, hızlı ekle, çoklu seçim ───────────── */

  /** Bir akıllı listeyi Liste bölümünde açar. */
  const openList = (key: string) => {
    chooseList(key);
    setSection("liste");
    setMenuOpen(false);
    setSelection(null);
  };

  const openQuick = () => setQuick({ open: true, nonce: Date.now() });

  const quickDefaults = {
    defaultWhen: (current === "today" || section === "ozet" ? "today" : current === "upcoming" ? "tomorrow" : "") as "" | "today" | "tomorrow",
    placeholder: section === "ozet" || current === "today" ? "Bugün ne yapacaksın? Örn. 14:00 sahayı ara !" : undefined,
    hint: currentLabelEntry && section === "liste" ? `“${currentLabelEntry.text}” etiketiyle eklenir` : undefined,
  };

  const startSelect = (task: TodoTask) => {
    haptics.medium();
    setSelection(new Set([task.id]));
  };
  const toggleSelect = useCallback((task: TodoTask) => {
    setSelection((prev) => {
      if (!prev) return prev;
      const next = new Set(prev);
      if (next.has(task.id)) next.delete(task.id);
      else next.add(task.id);
      return next;
    });
  }, []);

  const runBulk = async (action: TodoBulkAction, value: unknown, message: string) => {
    if (!selection?.size || bulkBusy) return;
    const ids = [...selection];
    setBulkBusy(true);
    try {
      const result = await bulkTodos({ ids, action, value });
      if (result.items?.length) upsert(result.items);
      if (result.deleted?.length) {
        setLocal((prev) => prev.filter((row) => !result.deleted.includes(row.id)));
        void queryClient.invalidateQueries({ queryKey: todoKeys.summary() });
      }
      const failed = result.failed?.length ?? 0;
      haptics.success();
      toast.show({ message: failed ? `${ids.length - failed} kart güncellendi, ${failed} kartta yetki yok.` : message, tone: failed ? "warn" : "success" });
      setSelection(null);
    } catch (error) {
      fail(error, "Toplu işlem yapılamadı.");
    } finally {
      setBulkBusy(false);
    }
  };

  const bulkMoreActions: SheetAction[] = [
    { label: "Üste sabitle", icon: "pin-outline", onPress: () => void runBulk("pin", true, "Üste sabitlendi.") },
    { label: "Sabitlemeyi kaldır", icon: "pin", onPress: () => void runBulk("pin", false, "Sabitleme kaldırıldı.") },
    { label: "Haftaya ertele", icon: "calendar-outline", onPress: () => void runBulk("due", endOfDay(7).toISOString(), "Bir hafta ertelendi.") },
    { label: "Yeniden aç", icon: "refresh-outline", onPress: () => void runBulk("status", "open", "Yeniden açıldı.") },
    { label: "Arşivle", icon: "archive-outline", onPress: () => void runBulk("archive", null, "Arşivlendi.") },
    {
      label: "Sil",
      icon: "trash-outline",
      danger: true,
      onPress: () =>
        void confirmAction({ title: "Seçilen kartlar silinsin mi?", message: `${selection?.size ?? 0} kart kalıcı olarak silinir.`, confirmLabel: "Sil", destructive: true }).then((ok) => {
          if (ok) void runBulk("delete", null, "Silindi.");
        }),
    },
  ];

  const snooze = (task: TodoTask) => quickPatch(task, { due_at: endOfDay(1).toISOString() }, "Yarına ertelendi.");

  /** Ortak satır: tamamla / kaydır / ⋯ / çoklu seçim. */
  const renderTask = (task: TodoTask, index: number, hidePerson = false) => (
    <Reveal key={task.id} index={index} limit={8} distance={14}>
      <TodoRow
        task={task}
        hidePerson={hidePerson}
        onOpen={(t) => setOpenId(t.id)}
        onStatus={handleStatus}
        onMenu={setMenu}
        onSnooze={snooze}
        selecting={selection != null}
        selected={selection?.has(task.id)}
        onToggleSelect={toggleSelect}
        onStartSelect={startSelect}
      />
    </Reveal>
  );

  /* ───────────── Bugün (özet) ───────────── */

  const stats = useMemo(() => todayStats(items), [items]);
  const trend = useMemo(() => completionTrend(items), [items]);
  const fresh = useMemo(() => newAssigned(items), [items]);
  const todayRows = useMemo(() => sortRows(items.filter((item) => inView(item, "today") && item.status !== "done"), "today"), [items]);
  const dateText = useMemo(() => new Date().toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long" }), []);
  const loadingFirst = boardQuery.isLoading && !items.length;

  const menuKeys = [
    ...PERSONAL_VIEWS.map((key) => key as string),
    "assigned_to_me",
    "assigned_by_me",
    ...(showSystem ? ["system"] : []),
    ...(counts.followups > 0 || current === "followups" ? ["followups"] : []),
    ...(canOversee ? ["team"] : []),
    "done",
  ];
  /* ───────────── liste satırları ───────────── */

  const rows = useMemo<Row[]>(() => {
    const groups = buildGroups(visible, rowsGroupBy);
    const out: Row[] = [];
    for (const group of groups) {
      const closed = collapsed[group.key] ?? Boolean(group.collapsed);
      out.push({ type: "group", group, closed });
      if (!closed) group.cards.forEach((task) => out.push({ type: "task", task, hidePerson: Boolean(group.person) }));
    }
    return out;
  }, [visible, rowsGroupBy, collapsed]);

  const toggleGroup = (group: RowGroup) =>
    setCollapsed((prev) => {
      const next = { ...prev, [group.key]: !(prev[group.key] ?? Boolean(group.collapsed)) };
      remember(COLLAPSE_KEY, JSON.stringify(next));
      return next;
    });


  const empty = EMPTY[currentLabel ? "label" : current] ?? EMPTY.all;
  const meta = currentLabel ? { title: currentLabel, icon: "pricetag-outline" as const, hint: "Bu etiketi taşıyan kartlar" } : VIEWS[current];
  const openCard = openId ? items.find((item) => item.id === openId) ?? null : null;
  const clearFilters = () => {
    setSearch("");
    setKind("");
  };

  const listHeader = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <IconTile icon={meta.icon} tone={current === "done" ? "mint" : current === "today" ? "gold" : currentLabel ? "pink" : "violet"} size={40} glow={false} />
        <View style={styles.flex}>
          <Text style={styles.listTitle} {...textScale.dense}>
            {meta.title}
          </Text>
          <Text style={styles.muted} {...textScale.dense}>
            {meta.hint}
          </Text>
        </View>
        {showRing ? (
          <View style={styles.ring}>
            <ProgressBar done={progress.done} total={progress.total} />
          </View>
        ) : null}
      </View>
      <Input variant="search" value={search} onChangeText={setSearch} placeholder="Ara: başlık, oyuncu, takım, kişi…" leadingIcon="search" size="sm" />
      {filtered ? (
        <View style={styles.activeRow}>
          <Text style={[styles.muted, styles.flex]} {...textScale.dense}>
            {visible.length} / {inList.length} kart gösteriliyor
          </Text>
          {kind ? <Chip label={KIND_FILTERS.find((k) => k.key === kind)?.label ?? kind} size="sm" selected onDismiss={() => setKind("")} /> : null}
          <Touchable feedback="none" onPress={clearFilters} accessibilityRole="button">
            <Text style={styles.link} {...textScale.dense}>
              Temizle
            </Text>
          </Touchable>
        </View>
      ) : null}
      {current === "assigned_by_me" && canAssign ? (
        <Touchable feedback="card" onPress={() => openComposer({ audience: "team" })} style={styles.assignCta} accessibilityRole="button">
          <IconTile icon="paper-plane" tone="violet" size={40} />
          <View style={styles.flex}>
            <Text style={styles.h4} {...textScale.dense}>
              Ekibe yeni görev ver
            </Text>
            <Text style={styles.muted} {...textScale.dense}>
              Bir ya da birden fazla kişiye aynı anda atayabilirsin
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
        </Touchable>
      ) : null}
    </View>
  );

  const emptyNode = boardQuery.isLoading ? (
    <SkeletonListRow count={6} avatar={false} />
  ) : boardQuery.error ? (
    <ErrorState error={boardQuery.error} onRetry={boardQuery.refetch} />
  ) : filtered && !visible.length ? (
    <EmptyState variant="inline" icon="search-outline" title="Süzgece uyan kart yok" action={{ label: "Süzgeçleri temizle", onPress: clearFilters }} />
  ) : (
    <EmptyState
      variant="inline"
      icon={empty.icon}
      title={empty.title}
      body={empty.text}
      action={
        current === "today" && counts.upcoming > 0
          ? { label: `Yaklaşan ${counts.upcoming} işe bak`, onPress: () => chooseList("upcoming") }
          : current !== "done" && current !== "team" && current !== "system" && current !== "assigned_to_me"
            ? { label: "İş ekle", onPress: openQuick }
            : undefined
      }
    />
  );

  const refreshControl = <RefreshControl {...refreshControlProps(refresh.refreshing, refresh.onRefresh)} />;

  let body: ReactNode;
  if (section === "ozet") {
    body = null;
  } else if (section === "plan") {
    body = null;
  } else if (current === "team") {
    body = (
      <ScrollView contentContainerStyle={[styles.list, styles.gapMd]} refreshControl={refreshControl}>
        <View style={styles.titleRow}>
          <IconTile icon="people-outline" tone="cyan" size={40} glow={false} />
          <View style={styles.flex}>
            <Text style={styles.listTitle} {...textScale.dense}>
              Ekip takibi
            </Text>
            <Text style={styles.muted} {...textScale.dense}>
              Kim neyi yaptı, ne kaldı
            </Text>
          </View>
        </View>
        <TeamOverview />
      </ScrollView>
    );
  } else if (shownMode === "board") {
    const colWidth = Math.min(width - layout.screenPadding * 2, 360);
    body = (
      <ScrollView contentContainerStyle={styles.boardWrap} refreshControl={refreshControl} keyboardShouldPersistTaps="handled">
        <View style={styles.boardHead}>{listHeader}</View>
        {visible.length ? (
          <ScrollView horizontal snapToInterval={colWidth + space.md} decelerationRate="fast" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.columns}>
            {columns.map((column) => {
              const late = column.cards.filter((c) => c.overdue && c.status !== "done").length;
              return (
                <View key={column.key} style={[styles.column, { width: colWidth }]}>
                  <View style={styles.colHead}>
                    <Text style={styles.colTitle} {...textScale.dense}>
                      {column.title}
                    </Text>
                    <Text style={styles.colCount} {...textScale.badge}>
                      {column.cards.length}
                    </Text>
                    {late ? (
                      <Text style={styles.late} {...textScale.badge}>
                        {late} geciken
                      </Text>
                    ) : null}
                    <View style={styles.flex} />
                    {column.key === "done" && column.cards.length ? (
                      <Touchable feedback="none" onPress={handleArchiveDone} accessibilityRole="button" accessibilityLabel="Tamamlananları arşivle">
                        <Text style={styles.link} {...textScale.dense}>
                          Arşivle
                        </Text>
                      </Touchable>
                    ) : null}
                  </View>
                  <Text style={styles.muted} {...textScale.dense}>
                    {column.hint}
                  </Text>
                  {column.cards.map((task, index) => (
                    <Reveal key={task.id} index={index} limit={6} distance={12}>
                      <BoardCard task={task} onOpen={(t) => setOpenId(t.id)} onMove={setMoving} />
                    </Reveal>
                  ))}
                  {!column.cards.length ? (
                    <Text style={styles.colEmpty} {...textScale.long}>
                      {column.key === "done" ? "Bitirdiğin kartlar burada toplanır." : "Kart yok. Buraya taşıyabilir ya da ekleyebilirsin."}
                    </Text>
                  ) : null}
                  {boardAddAllowed ? <ColumnAdd onAdd={(title) => handleColumnAdd(column.key, title)} /> : null}
                </View>
              );
            })}
          </ScrollView>
        ) : (
          <View style={styles.boardHead}>{emptyNode}</View>
        )}
      </ScrollView>
    );
  } else {
    body = (
      <FlatList
        data={visible.length ? rows : []}
        keyExtractor={(row) => (row.type === "group" ? `g-${row.group.key}` : `t-${row.task.id}`)}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        refreshControl={refreshControl}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={emptyNode}
        renderItem={({ item, index }) =>
          item.type === "group" ? (
            <GroupHeader group={item.group} closed={item.closed} onToggle={() => toggleGroup(item.group)} onArchive={item.group.archive ? handleArchiveDone : undefined} />
          ) : (
            renderTask(item.task, index, item.hidePerson)
          )
        }
        ItemSeparatorComponent={() => <View style={styles.sep} />}
      />
    );
  }

  const listChips = [
    ...PERSONAL_VIEWS.map((key) => ({ key: key as string, label: VIEWS[key].title, icon: VIEWS[key].icon, count: counts[key], alert: (key === "today" || key === "late") && counts.overdue > 0 })),
    ...(counts.followups > 0 || current === "followups" ? [{ key: "followups", label: VIEWS.followups.title, icon: VIEWS.followups.icon, count: counts.followups, alert: false }] : []),
    ...TEAM_VIEWS.filter((key) => key !== "system" || showSystem).map((key) => ({ key: key as string, label: VIEWS[key].title, icon: VIEWS[key].icon, count: counts[key], alert: false })),
    ...(canOversee ? [{ key: "team", label: VIEWS.team.title, icon: VIEWS.team.icon, count: 0, alert: false }] : []),
    ...knownLabels.map((label) => ({ key: labelView(label.text) as string, label: label.text, icon: "pricetag" as const, count: label.count, alert: false })),
    { key: "done", label: VIEWS.done.title, icon: VIEWS.done.icon, count: counts.done, alert: false },
  ];

  const actions =
    section === "liste"
      ? [
          ...(boardAllowed
            ? [
                {
                  icon: (mode === "board" ? "list-outline" : "albums-outline") as keyof typeof Ionicons.glyphMap,
                  onPress: () => changeMode(mode === "board" ? "list" : "board"),
                  accessibilityLabel: mode === "board" ? "Liste görünümü" : "Pano görünümü",
                },
              ]
            : []),
          { icon: "options-outline" as const, onPress: () => setFiltersOpen(true), accessibilityLabel: "Süzgeç ve gruplama", badge: kind ? ("dot" as const) : undefined },
        ]
      : canOversee
        ? [{ icon: "people-outline" as const, onPress: () => openList("team"), accessibilityLabel: "Ekip takibi" }]
        : [];

  const sectionTabs = {
    left: [
      { key: "ozet" as const, label: "Bugün", icon: "sunny-outline" as const, iconOn: "sunny" as const, badge: counts.overdue || undefined },
      { key: "liste" as const, label: "Liste", icon: "list-outline" as const, iconOn: "list" as const },
    ],
    right: [
      { key: "plan" as const, label: "Plan", icon: "calendar-outline" as const, iconOn: "calendar" as const },
      { key: "menu" as const, label: "Menü", icon: "grid-outline" as const, iconOn: "grid" as const },
    ],
  };

  const loadError = boardQuery.error && !items.length;

  return (
    <View style={styles.root}>
      <AdminScreen
        app="gorevler"
        title="Yapılacaklar"
        subtitle={headline}
        scroll={section !== "liste"}
        onRefresh={section !== "liste" ? () => void queryClient.invalidateQueries({ queryKey: todoKeys.all }) : undefined}
        refreshing={boardQuery.isRefetching}
        actions={actions}
        bottom={section === "liste" ? <ToolTabs app="gorevler" items={listChips.map((chip) => ({ key: chip.key, label: chip.label, icon: chip.icon, count: chip.count || undefined, alert: chip.alert }))} value={current} onChange={chooseList} /> : undefined}
      >
        {section === "ozet" ? (
          loadingFirst ? (
            <>
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </>
          ) : loadError ? (
            <ErrorState error={boardQuery.error} onRetry={boardQuery.refetch} />
          ) : (
            <>
              <Reveal index={0}>
                <TodayHero stats={stats} dateText={dateText} onList={openList} />
              </Reveal>
              <Reveal index={1}>
                <AttentionStrip stats={stats} items={items} fresh={fresh} onList={openList} />
              </Reveal>
              <Reveal index={2}>
                <TrendCard days={trend.days} total={trend.total} previous={trend.previous} />
              </Reveal>
              <View style={styles.section}>
                <SectionHeader title="Bugünün işleri" meta={todayRows.length ? `${todayRows.length}` : undefined} inset="flush" action={todayRows.length ? { label: "Tümü", onPress: () => openList("today") } : undefined} />
                {todayRows.length ? (
                  <View style={styles.rowsGap}>{todayRows.slice(0, 5).map((task, index) => renderTask(task, index + 3))}</View>
                ) : (
                  <EmptyState
                    variant="inline"
                    icon={stats.total && stats.done === stats.total ? "checkmark-done-outline" : "sunny-outline"}
                    title={stats.total && stats.done === stats.total ? "Bugünün hepsi bitti" : "Bugün için planlı iş yok"}
                    body={stats.total && stats.done === stats.total ? "Yarının işlerine Plan'dan bakabilirsin." : "İlk işini (+) ile saniyeler içinde ekle."}
                    action={{ label: "İş ekle", onPress: openQuick }}
                  />
                )}
              </View>
            </>
          )
        ) : section === "plan" ? (
          loadingFirst ? (
            <SkeletonListRow count={5} avatar={false} />
          ) : loadError ? (
            <ErrorState error={boardQuery.error} onRetry={boardQuery.refetch} />
          ) : (
            <TodoPlan items={items} renderRow={(task, index) => renderTask(task, index)} onAdd={openQuick} />
          )
        ) : (
          body
        )}

        <TodoDetailSheet
          task={openCard}
          catalog={catalog}
          knownLabels={knownLabels}
          onClose={() => setOpenId(null)}
          onPatch={patchTask}
          onChange={upsert}
          onEdit={(task) => openComposer({ task })}
          onRemove={handleRemove}
        />

        <TodoComposerSheet
          state={composer}
          canAssign={canAssign}
          onClose={() => setComposer(null)}
          onCreate={async (input) => {
            const created = await create(input);
            const others = created.filter((item) => item.owner?.id !== auth.user?.id);
            toast.show({
              message: others.length ? `${others.length} kişiye görev atandı; “Atadıklarım” listesinden izleyebilirsin.` : "Listene eklendi.",
              tone: "success",
            });
          }}
          onUpdate={async (task, payload) => {
            await patchTask(task, payload);
            toast.show({ message: "Kart güncellendi.", tone: "success" });
          }}
        />

        <ActionSheet visible={menu != null} onClose={() => setMenu(null)} title={menu?.title} actions={menuActions} />
        <ActionSheet visible={moving != null} onClose={() => setMoving(null)} title={moving ? `Taşı: ${moving.title}` : "Taşı"} actions={moveActions} />
        <ActionSheet visible={bulkMore} onClose={() => setBulkMore(false)} title={`${selection?.size ?? 0} kart`} actions={bulkMoreActions} />

        <BottomSheet visible={filtersOpen} onClose={() => setFiltersOpen(false)} title="Süzgeç ve gruplama" snap="content">
          <View style={styles.filterBody}>
            <Text style={styles.label} {...textScale.dense}>
              Kart türü
            </Text>
            <View style={styles.wrapChips}>
              {KIND_FILTERS.map((k) => (
                <Chip key={k.key || "all"} label={k.label} size="sm" selected={kind === k.key} onPress={() => setKind(k.key)} />
              ))}
            </View>
            {shownMode === "list" && !fixedGrouping ? (
              <SegmentField
                label="Gruplama"
                value={groupBy}
                onChange={(v) => {
                  setGroupBy(v);
                  remember(GROUP_KEY, v);
                }}
                options={[
                  { key: "date", label: "Tarihe göre" },
                  { key: "status", label: "Duruma göre" },
                ]}
              />
            ) : null}
          </View>
        </BottomSheet>
      </AdminScreen>

      {auth.user ? (
        selection ? (
          <SelectionBar
            count={selection.size}
            busy={bulkBusy}
            onClose={() => setSelection(null)}
            onAll={() => setSelection(new Set(visibleTaskIds))}
            onComplete={() => void runBulk("status", "done", "Tamamlandı.")}
            onToday={() => void runBulk("due", endOfDay(0).toISOString(), "Bugüne alındı.")}
            onTomorrow={() => void runBulk("due", endOfDay(1).toISOString(), "Yarına ertelendi.")}
            onImportant={() => void runBulk("priority", "high", "Önemli olarak işaretlendi.")}
            onMore={() => setBulkMore(true)}
          />
        ) : (
          <PillTabBar
            app="gorevler"
            left={sectionTabs.left}
            right={sectionTabs.right}
            value={menuOpen ? "menu" : section}
            onSelect={(key) => {
              if (key === "menu") setMenuOpen(true);
              else setSection(key);
            }}
            onAdd={openQuick}
            addLabel="Yeni iş ekle"
          />
        )
      ) : null}

      <QuickAddSheet
        visible={quick.open}
        nonce={quick.nonce}
        onClose={() => setQuick((q) => ({ ...q, open: false }))}
        onAdd={handleQuickAdd}
        onDetailed={(title, ids) => openComposer({ title, audience: ids.length ? "team" : "me", assigneeIds: ids })}
        defaultWhen={quickDefaults.defaultWhen}
        placeholder={quickDefaults.placeholder}
        hint={quickDefaults.hint}
        people={canAssign ? people : undefined}
        canAssign={canAssign}
      />

      <TodoMenu
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        current={section === "liste" ? current : ""}
        counts={counts}
        keys={menuKeys}
        labels={knownLabels.map((label) => ({ text: label.text, count: label.count }))}
        mode={mode}
        boardAllowed={boardAllowed || section !== "liste"}
        canAssign={canAssign}
        canAssignCrew={canAssignCrew}
        hasDone={counts.done > 0}
        onList={openList}
        onMode={(next) => {
          changeMode(next);
          setSection("liste");
          setMenuOpen(false);
        }}
        onFilters={() => {
          setMenuOpen(false);
          setSection("liste");
          setFiltersOpen(true);
        }}
        onAssign={() => {
          setMenuOpen(false);
          openComposer({ audience: "team" });
        }}
        onCrew={() => {
          setMenuOpen(false);
          router.push("/yonetim/toplu-atama" as never);
        }}
        onArchiveDone={() => {
          setMenuOpen(false);
          void handleArchiveDone();
        }}
      />
    </View>
  );
}

/* ═══════════════════════════ PARÇALAR ═══════════════════════════ */

function GroupHeader({ group, closed, onToggle, onArchive }: { group: RowGroup; closed: boolean; onToggle: () => void; onArchive?: () => void }) {
  const share = group.person && group.cards.length ? (group.done ?? 0) / group.cards.length : null;
  const toneColor = group.tone === "danger" ? colors.danger : group.tone === "accent" ? colors.brandAccent : colors.textSecondary;
  return (
    <View style={styles.group}>
      <View style={styles.groupLine}>
        <Touchable feedback="row" onPress={onToggle} style={styles.groupMain} accessibilityRole="button" accessibilityState={{ expanded: !closed }}>
          <View style={[styles.groupRail, { backgroundColor: toneColor }]} />
          {group.person ? <PersonDot person={group.person} size={22} /> : null}
          <Text style={[styles.groupTitle, { color: toneColor }]} numberOfLines={1} {...textScale.dense}>
            {upperTR(group.title)}
          </Text>
          <View style={[styles.groupCount, group.tone === "danger" ? styles.groupCountDanger : null]}>
            <Text style={[styles.colCount, group.tone === "danger" ? styles.dangerText : null]} {...textScale.badge}>
              {group.cards.length}
            </Text>
          </View>
          {group.hint ? (
            <Text style={[styles.muted, styles.flex]} numberOfLines={1} {...textScale.dense}>
              {group.hint}
            </Text>
          ) : (
            <View style={styles.flex} />
          )}
          <Ionicons name={closed ? "chevron-down" : "chevron-up"} size={16} color={colors.textTertiary} />
        </Touchable>
        {onArchive && !closed ? (
          <Touchable feedback="none" onPress={onArchive} accessibilityRole="button" accessibilityLabel="Tamamlananları arşivle">
            <Text style={styles.link} {...textScale.dense}>
              Arşivle
            </Text>
          </Touchable>
        ) : null}
      </View>
      {share != null ? <GradientBar value={share} height={4} gradient={colors.tileTones.mint} /> : null}
    </View>
  );
}

function ColumnAdd({ onAdd }: { onAdd: (title: string) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  if (!open) {
    return (
      <Touchable feedback="row" onPress={() => setOpen(true)} style={styles.colAdd} accessibilityRole="button">
        <Ionicons name="add" size={18} color={colors.textSecondary} />
        <Text style={styles.muted} {...textScale.dense}>
          Kart ekle
        </Text>
      </Touchable>
    );
  }
  const submit = async () => {
    const value = title.trim();
    if (!value || busy) return;
    setBusy(true);
    const ok = await onAdd(value);
    setBusy(false);
    if (ok) setTitle("");
  };
  return (
    <View style={styles.colAddBox}>
      <Input value={title} onChangeText={setTitle} placeholder="Kart başlığı" autoFocus maxLength={200} onSubmitEditing={submit} returnKeyType="done" size="sm" />
      <View style={styles.activeRow}>
        <Touchable feedback="none" onPress={() => { setOpen(false); setTitle(""); }} accessibilityRole="button">
          <Text style={styles.muted} {...textScale.dense}>
            Vazgeç
          </Text>
        </Touchable>
        <View style={styles.flex} />
        <Touchable feedback="none" onPress={submit} disabled={busy || !title.trim()} accessibilityRole="button">
          <Text style={styles.link} {...textScale.dense}>
            Ekle
          </Text>
        </Touchable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  section: { gap: space.sm },
  rowsGap: { gap: space.sm },
  list: { paddingHorizontal: layout.screenPadding, paddingTop: space.md, paddingBottom: space.giant, flexGrow: 1 },
  gapMd: { gap: space.md },
  sep: { height: space.sm },
  header: { gap: space.md, marginBottom: space.md },
  titleRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  listTitle: { ...type.h2, color: colors.textPrimary },
  ring: { width: 96 },
  muted: { ...type.caption, color: colors.textTertiary },
  h4: { ...type.h4, color: colors.textPrimary },
  label: { ...type.label, color: colors.textSecondary },
  link: { ...type.labelSm, color: APP.accent },
  activeRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  assignCta: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.md,
    borderRadius: radius.xl,
    borderWidth: hairline,
    borderColor: colors.brandBorder,
    backgroundColor: colors.brandDim,
  },
  group: { gap: space.s, paddingTop: space.lg, paddingBottom: space.xxs },
  groupLine: { flexDirection: "row", alignItems: "center", gap: space.sm },
  groupMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: space.sm },
  groupRail: { width: 3, height: 13, borderRadius: radius.pill },
  groupTitle: { ...type.overline, maxWidth: "55%" },
  groupCount: { minWidth: 22, paddingHorizontal: space.s, height: 20, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface3 },
  groupCountDanger: { backgroundColor: colors.dangerDim },
  dangerText: { color: colors.danger },
  accentText: { color: colors.brandAccent },
  groupBar: { height: 3, borderRadius: radius.pill, backgroundColor: colors.surface3, overflow: "hidden" },
  groupBarFill: { height: 3, backgroundColor: colors.win },
  colCount: { ...type.numSmStrong, color: colors.textTertiary },
  boardWrap: { paddingTop: space.md, paddingBottom: space.giant },
  boardHead: { paddingHorizontal: layout.screenPadding },
  columns: { paddingHorizontal: layout.screenPadding, gap: space.md },
  column: {
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surface2,
    alignSelf: "flex-start",
  },
  colHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
  colTitle: { ...type.h3, color: colors.textPrimary },
  late: { ...type.micro, color: colors.danger },
  colEmpty: { ...type.bodySm, color: colors.textTertiary, paddingVertical: space.md },
  colAdd: { flexDirection: "row", alignItems: "center", gap: space.xs, paddingVertical: space.sm },
  colAddBox: { gap: space.sm },
  filterBody: { gap: space.md },
  wrapChips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  crewRow: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.md, borderTopWidth: hairline, borderTopColor: colors.separator },
});
