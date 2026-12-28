/**
 * AJANDA VE TAKVİM — kişisel etkinlikler (web: /yonetim/araclar/ajanda).
 *
 * Kendi alt çubuğu: Bugün · Hafta · (+) etkinlik · Ay · Menü.
 *
 *   BUGÜN  sıradaki etkinliğin canlı geri sayımı, bugünün zaman çizelgesi,
 *          önümüzdeki 7 günün yoğunluk çubukları, dikkat şeridi (çakışma,
 *          bugün son günü olan işler, kapalı hatırlatma) ve sonraki günler.
 *   HAFTA  saat ızgarası; yana kaydırınca haftalar yaylanarak değişir.
 *   AY     ay ızgarası; yana kaydırınca aylar yaylanarak değişir, güne dokununca
 *          altında o günün listesi açılır, basılı tutunca o güne etkinlik eklenir.
 *   MENÜ   Gün · Yaklaşanlar (60 gün) görünümleri, türlere / Yapılacaklara /
 *          projelere göre süzme, hatırlatma bildirimi, hızlı işlemler.
 *   (+)    hızlı etkinlik: "yarın 14:00 takım toplantısı 1 saat @ofis her hafta"
 *          (gün, saat, süre, yer, tür, tekrar, hatırlatma yazıdan anlaşılır).
 *
 * SATIR: sağa kaydır = yarına ertele, sola kaydır = sil (geri al düğmeli);
 * dokun = düzenle. Tekrarlananlarda ertele/sil tüm tekrarlara uygulanır.
 * Yapılacaklar kartları ve proje tarihleri takvimde (kesik/köşeli işaretle)
 * görünür; dokununca kendi ekranında açılır.
 *
 * MOBİL KARŞILIKLAR: web'deki çift tıklama -> hücreye basılı tutma; .ics
 * indirme -> telefon takvimine ekleme; "sayfa açıkken bildirim" -> yerel
 * bildirim (uygulama kapalıyken de çalar, isteğe bağlı).
 *
 * UÇLAR: GET /api/tools/events?from&to (items, todos, projects),
 * POST/PATCH/DELETE /api/tools/events.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Alert, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";

import { AdminScreen, confirmAction } from "@/components/admin";
import { DayBands, DayList, MonthView, TimeGrid, bandsOnDay, groupByDay } from "@/components/admin/tools/AgendaViews";
import { AjandaAttention } from "@/components/admin/tools/ajanda/AjandaAttention";
import { AjandaHero } from "@/components/admin/tools/ajanda/AjandaHero";
import { AjandaMenu, type AjandaView, type MenuProject } from "@/components/admin/tools/ajanda/AjandaMenu";
import { PagedSwipe, type PagedSwipeHandle } from "@/components/admin/tools/ajanda/PagedSwipe";
import { QuickEventSheet } from "@/components/admin/tools/ajanda/QuickEventSheet";
import { disableReminders, enableReminders, exportToDeviceCalendar, readNotifyPref, syncReminders } from "@/components/admin/tools/agendaDevice";
import {
  addDays,
  blankForm,
  eventPayload,
  formFromEvent,
  itemsOnDay,
  rangeFor,
  relativeDayLocal,
  shiftCursor,
  startOfDay,
  titleFor,
  weekDays,
  type AgendaView,
  type EventForm,
} from "@/components/admin/tools/agendaUtils";
import { EventSheet } from "@/components/admin/tools/EventSheet";
import { ProjectTimelineBoard } from "@/components/admin/projects/timeline/ProjectGantt";
import { PillTabBar } from "@/components/admin/tools/PillTabBar";
import { EmptyState, ErrorState, Reveal, SectionHeader, SkeletonCard, Touchable, refreshControlProps, useRefresh, useToast } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import {
  EVENT_CATEGORIES,
  createEvent,
  deleteEvent,
  listEvents,
  toolKeys,
  updateEvent,
  type AgendaOccurrence,
  type EventCategory,
  type EventInput,
  type EventsResponse,
} from "@/lib/api/admin/tools";
import { useAuth } from "@/providers/AuthProvider";
import { frame, colors, haptics, layout, radius, space, textScale, touchSlop, type } from "@/theme";

const VIEW_KEY = "tools:agenda:view:v2";
const HIDDEN_KEY = "tools:agenda:hidden";
const TODOS_KEY = "tools:agenda:todos";
const PROJECTS_KEY = "tools:agenda:projects";
const HIDDEN_PROJECTS_KEY = "tools:agenda:hiddenProjects";
const VIEWS: AjandaView[] = ["today", "week", "day", "month", "list", "projects"];

const TABS = {
  left: [
    { key: "today" as const, label: "Bugün", icon: "sunny-outline" as const, iconOn: "sunny" as const },
    { key: "week" as const, label: "Hafta", icon: "calendar-number-outline" as const, iconOn: "calendar-number" as const },
  ],
  right: [
    { key: "month" as const, label: "Ay", icon: "calendar-outline" as const, iconOn: "calendar" as const },
    { key: "menu" as const, label: "Menü", icon: "grid-outline" as const, iconOn: "grid" as const },
  ],
};

/** Sunucudan gelen proje / iş öğelerinde eksik alanları tamamlar (web normalizeAgendaItems). */
const normalize = (list: AgendaOccurrence[] | undefined): AgendaOccurrence[] =>
  (list ?? [])
    .filter((item) => item && (item.occurrence_start || item.start_at))
    .map((item) => {
      const start = item.occurrence_start || item.start_at!;
      return { ...item, occurrence_start: start, occurrence_end: item.occurrence_end || item.end_at || null, occurrence_key: item.occurrence_key || `${item.source}:${item.id ?? item.title}:${start}` };
    });

export default function AgendaScreen() {
  const router = useRouter();
  const toast = useToast();
  const auth = useAuth();
  const queryClient = useQueryClient();
  const pager = useRef<PagedSwipeHandle>(null);

  const [view, setViewState] = useState<AjandaView>("today");
  const [cursor, setCursor] = useState(() => new Date());
  const [selected, setSelected] = useState(() => startOfDay(new Date()));
  const [hidden, setHidden] = useState<EventCategory[]>([]);
  const [showTodos, setShowTodos] = useState(true);
  const [showProjects, setShowProjects] = useState(true);
  const [hiddenProjects, setHiddenProjects] = useState<number[]>([]);
  const [notify, setNotify] = useState(false);
  const [editor, setEditor] = useState<EventForm | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [quick, setQuick] = useState({ open: false, nonce: 0 });

  // Cihazda hatırlanan görünüm ve süzgeçler.
  useEffect(() => {
    void (async () => {
      try {
        const [v, h, t, p, hp] = await Promise.all([
          AsyncStorage.getItem(VIEW_KEY),
          AsyncStorage.getItem(HIDDEN_KEY),
          AsyncStorage.getItem(TODOS_KEY),
          AsyncStorage.getItem(PROJECTS_KEY),
          AsyncStorage.getItem(HIDDEN_PROJECTS_KEY),
        ]);
        if (v && VIEWS.includes(v as AjandaView)) setViewState(v as AjandaView);
        if (h) setHidden(JSON.parse(h));
        if (t != null) setShowTodos(t !== "0");
        if (p != null) setShowProjects(p !== "0");
        if (hp) setHiddenProjects(JSON.parse(hp));
      } catch {
        /* bellek okunamadı: varsayılanlar */
      }
      setNotify(await readNotifyPref());
    })();
  }, []);
  const remember = (key: string, value: string) => void AsyncStorage.setItem(key, value).catch(() => undefined);

  const setView = (next: AjandaView, day: Date = selected) => {
    setViewState(next);
    remember(VIEW_KEY, next);
    if (next === "day" || next === "week" || next === "month") setCursor(day);
  };

  /* ───── veri ───── */
  const needsRange = view !== "today" && view !== "projects";
  const range = useMemo(() => rangeFor((view === "today" || view === "projects" ? "list" : view) as AgendaView, view === "list" ? startOfDay(cursor) : cursor), [view, cursor]);
  const eventsQuery = useQuery({
    queryKey: toolKeys.events(range.from.toISOString(), range.to.toISOString()),
    queryFn: () => listEvents(range.from, range.to),
    placeholderData: keepPreviousData,
    enabled: needsRange,
  });
  // "Bugün" sahnesi: bugünden itibaren 14 gün (geri sayım, çizelge, yoğunluk).
  const heroFrom = startOfDay(new Date());
  const heroTo = new Date(addDays(heroFrom, 14).getTime() - 1);
  const heroQuery = useQuery({
    queryKey: toolKeys.events(heroFrom.toISOString(), heroTo.toISOString()),
    queryFn: () => listEvents(heroFrom, heroTo),
  });
  const refresh = useRefresh(
    () => {
      if (needsRange) void eventsQuery.refetch();
      void heroQuery.refetch();
    },
    { refreshing: view === "today" ? heroQuery.isRefetching : eventsQuery.isRefetching }
  );

  const compose = useCallback(
    (data: EventsResponse | undefined) => {
      const events = (data?.items ?? []).filter((item) => !hidden.includes(item.category));
      const projects = showProjects ? normalize(data?.projects).filter((item) => !hiddenProjects.includes(item.project?.id ?? -1)) : [];
      const all = [...events, ...(showTodos ? normalize(data?.todos) : []), ...projects];
      return all.sort((a, b) => a.occurrence_start.localeCompare(b.occurrence_start));
    },
    [hidden, showTodos, showProjects, hiddenProjects]
  );
  const data = eventsQuery.data;
  const bands = useMemo(
    () => (showProjects ? (data?.project_periods ?? []).filter((b) => !hiddenProjects.includes(b.project?.id ?? -1)) : []),
    [data, showProjects, hiddenProjects]
  );
  const items = useMemo(() => compose(data), [compose, data]);
  const heroItems = useMemo(() => compose(heroQuery.data), [compose, heroQuery.data]);

  // Menüdeki proje listesi: iki sorgudaki proje öğelerinden.
  const projectList = useMemo<MenuProject[]>(() => {
    const map = new Map<number, MenuProject>();
    [...normalize(data?.projects), ...normalize(heroQuery.data?.projects)].forEach((item) => {
      const id = item.project?.id;
      if (id == null) return;
      if (!map.has(id)) map.set(id, { id, name: item.project?.name || "Proje", color: item.project?.color || item.color || colors.textTertiary, count: 0 });
      map.get(id)!.count += 1;
    });
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "tr"));
  }, [data, heroQuery.data]);

  // Hatırlatmalar: yüklenen aralıklar cihaz bildirimleriyle eşitlenir.
  useEffect(() => {
    if (notify && data) void syncReminders(data.items, range.from, range.to);
  }, [notify, data, range]);
  useEffect(() => {
    if (notify && heroQuery.data) void syncReminders(heroQuery.data.items, heroFrom, heroTo);
  }, [notify, heroQuery.data]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ───── yazma ───── */
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: toolKeys.eventsAll() });
    void queryClient.invalidateQueries({ queryKey: toolKeys.overview() });
  };
  const fail = (error: unknown, fallback: string) => toast.show({ message: errorText(error, fallback), tone: "danger" });

  /** Önbellekten etkinliği (tüm tekrarlarıyla) anında çıkarır. */
  const dropFromCache = (id: number) =>
    queryClient.setQueriesData<EventsResponse>({ queryKey: toolKeys.eventsAll() }, (prev) => (prev && Array.isArray(prev.items) ? { ...prev, items: prev.items.filter((item) => item.id !== id) } : prev));

  const saveEvent = async (payload: EventInput, id?: number) => {
    try {
      const result = id ? await updateEvent(id, payload) : await createEvent(payload);
      invalidate();
      toast.show({ message: id ? "Etkinlik güncellendi." : "Etkinlik eklendi.", tone: "success" });
      return result;
    } catch (error) {
      fail(error, "Etkinlik kaydedilemedi.");
      throw error;
    }
  };

  const quickAdd = async (form: EventForm): Promise<boolean> => {
    try {
      const created = await createEvent(eventPayload(form));
      invalidate();
      haptics.success();
      toast.show({
        message: `“${created.title}” eklendi.`,
        tone: "success",
        action: {
          label: "Geri al",
          onPress: () => {
            void deleteEvent(created.id).then(invalidate).catch((error) => fail(error, "Geri alınamadı."));
          },
        },
      });
      return true;
    } catch (error) {
      fail(error, "Etkinlik eklenemedi.");
      return false;
    }
  };

  const doDelete = async (item: AgendaOccurrence) => {
    const snapshot = eventPayload(formFromEvent(item as AgendaOccurrence & { id: number }));
    dropFromCache(item.id);
    try {
      await deleteEvent(item.id);
      invalidate();
      toast.show({
        message: "Etkinlik silindi.",
        tone: "success",
        action: {
          label: "Geri al",
          onPress: () => {
            void createEvent(snapshot).then(invalidate).catch((error) => fail(error, "Geri alınamadı."));
          },
        },
      });
    } catch (error) {
      invalidate();
      fail(error, "Etkinlik silinemedi.");
    }
  };

  const askDelete = async (item: AgendaOccurrence) => {
    const repeating = item.recurrence && item.recurrence !== "none";
    if (repeating) {
      const ok = await confirmAction({ title: "Tüm tekrarlar silinsin mi?", message: "Tekrarlanan etkinliğin bütün tekrarları silinir.", confirmLabel: "Sil", destructive: true });
      if (!ok) return;
    }
    await doDelete(item);
  };

  /** Etkinliği bir gün ileri alır (tekrarlananda seri bir gün kayar). */
  const postpone = async (item: AgendaOccurrence) => {
    const startIso = item.start_at || item.occurrence_start;
    const endIso = item.end_at || null;
    const repeating = item.recurrence && item.recurrence !== "none";
    if (repeating) {
      const ok = await confirmAction({ title: "Tekrarlar bir gün ertelensin mi?", message: "Tekrarlanan etkinliğin tüm tekrarları bir gün kayar.", confirmLabel: "Ertele" });
      if (!ok) return;
    }
    const next = addDays(new Date(startIso), 1).toISOString();
    const nextEnd = endIso ? addDays(new Date(endIso), 1).toISOString() : undefined;
    try {
      await updateEvent(item.id, { start_at: next, ...(nextEnd ? { end_at: nextEnd } : {}) });
      invalidate();
      haptics.success();
      toast.show({
        message: "Etkinlik yarına ertelendi.",
        tone: "success",
        action: {
          label: "Geri al",
          onPress: () => {
            void updateEvent(item.id, { start_at: startIso, ...(endIso ? { end_at: endIso } : {}) }).then(invalidate).catch((error) => fail(error, "Geri alınamadı."));
          },
        },
      });
    } catch (error) {
      invalidate();
      fail(error, "Etkinlik ertelenemedi.");
    }
  };

  const openCreate = useCallback((day: Date = selected, hour: number | null = null) => setEditor(blankForm(day, hour)), [selected]);
  const openQuick = () => setQuick((q) => ({ open: true, nonce: q.nonce + 1 }));
  const openItem = useCallback(
    (item: AgendaOccurrence) => {
      if (item.source === "todo") {
        router.push({ pathname: "/yonetim/gorev-panosu", params: { id: String(item.id) } });
        return;
      }
      if (item.source === "project") {
        const link = item.link;
        const projectId = link?.project_id ?? item.project?.id;
        if (!projectId) {
          router.push("/yonetim/araclar/projeler" as never);
          return;
        }
        router.push({
          pathname: "/yonetim/araclar/projeler/[id]",
          params: {
            id: String(projectId),
            ...(link?.tab ? { sekme: link.tab === "takvim" ? "tarihler" : link.tab } : {}),
            ...(link?.step_id ? { adim: String(link.step_id) } : {}),
            ...(link?.question_id ? { soru: String(link.question_id) } : {}),
            ...(link?.lead_id ? { kisi: String(link.lead_id) } : {}),
          },
        } as never);
        return;
      }
      setEditor(formFromEvent(item as AgendaOccurrence & { id: number }));
    },
    [router]
  );

  /* ───── gezinme ───── */
  const goToday = () => {
    const now = new Date();
    setCursor(now);
    setSelected(startOfDay(now));
  };
  const step = (direction: 1 | -1) => {
    const next = shiftCursor(view as AgendaView, cursor, direction);
    setCursor(next);
    if (view === "day" || view === "week") setSelected(startOfDay(next));
    if (view === "month") setSelected(new Date(next.getFullYear(), next.getMonth(), 1));
  };
  const showDay = (day: Date) => {
    setSelected(startOfDay(day));
    setView("day", day);
  };

  const askDeleteForm = async (form: EventForm) => {
    const ok = await confirmAction({
      title: form.recurrence !== "none" ? "Tüm tekrarlar silinsin mi?" : "Etkinlik silinsin mi?",
      message: form.recurrence !== "none" ? "Tekrarlanan etkinliğin bütün tekrarları silinir." : undefined,
      confirmLabel: "Sil",
      destructive: true,
    });
    if (!ok || !form.id) return;
    setEditor(null);
    try {
      await deleteEvent(form.id);
      invalidate();
      toast.show({ message: "Etkinlik silindi.", tone: "success" });
    } catch (error) {
      fail(error, "Etkinlik silinemedi.");
    }
  };

  const exportEvent = async (payload: EventInput) => {
    try {
      const result = await exportToDeviceCalendar(payload);
      if (result === "ok") toast.show({ message: "Etkinlik telefon takvimine eklendi.", tone: "success" });
      else if (result === "denied") Alert.alert("Takvim izni gerekli", "Etkinliği eklemek için Ayarlar'dan takvim erişimine izin verin.");
      else toast.show({ message: "Yazılabilir bir takvim bulunamadı.", tone: "warn" });
    } catch {
      toast.show({ message: "Etkinlik telefon takvimine yazılamadı.", tone: "danger" });
    }
  };

  const toggleNotify = async (value: boolean) => {
    if (value) {
      const ok = await enableReminders();
      setNotify(ok);
      toast.show(ok ? { message: "Hatırlatmalar bu telefona bildirim olarak gelecek.", tone: "success" } : { message: "Bildirim izni verilmedi.", tone: "warn" });
    } else {
      await disableReminders();
      setNotify(false);
    }
  };

  const toggleCategory = (key: EventCategory) =>
    setHidden((current) => {
      const next = current.includes(key) ? current.filter((k) => k !== key) : [...current, key];
      remember(HIDDEN_KEY, JSON.stringify(next));
      return next;
    });
  const toggleTodos = () =>
    setShowTodos((v) => {
      remember(TODOS_KEY, v ? "0" : "1");
      return !v;
    });
  const toggleProjects = () =>
    setShowProjects((v) => {
      remember(PROJECTS_KEY, v ? "0" : "1");
      return !v;
    });
  const toggleProject = (id: number) =>
    setHiddenProjects((current) => {
      const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
      remember(HIDDEN_PROJECTS_KEY, JSON.stringify(next));
      return next;
    });
  const showAll = () => {
    setHidden([]);
    setShowTodos(true);
    setShowProjects(true);
    setHiddenProjects([]);
    remember(HIDDEN_KEY, "[]");
    remember(TODOS_KEY, "1");
    remember(PROJECTS_KEY, "1");
    remember(HIDDEN_PROJECTS_KEY, "[]");
  };
  const onlyMatches = () => {
    const next = EVENT_CATEGORIES.filter((key) => key !== "match");
    setHidden(next);
    setShowTodos(false);
    setShowProjects(false);
    remember(HIDDEN_KEY, JSON.stringify(next));
    remember(TODOS_KEY, "0");
    remember(PROJECTS_KEY, "0");
    setMenuOpen(false);
    setView("list");
    toast.show({ message: "Yalnız maçlar gösteriliyor.", tone: "success", action: { label: "Hepsini göster", onPress: showAll } });
  };

  const filterCount = hidden.length + (showTodos ? 0 : 1) + (showProjects ? 0 : 1) + hiddenProjects.length;
  const now = new Date();
  const nowStart = startOfDay(now);

  /* ───── gövde ───── */
  const refreshControl = <RefreshControl {...refreshControlProps(refresh.refreshing, refresh.onRefresh)} />;
  const activeQuery = view === "today" ? heroQuery : eventsQuery;
  const loadingFirst = activeQuery.isLoading && !(view === "today" ? heroQuery.data : data);
  const loadError = activeQuery.error && !(view === "today" ? heroQuery.data : data);

  const navBar = (
    <View style={styles.nav}>
      <Touchable feedback="icon" haptic="selection" onPress={() => pager.current?.go(-1)} hitSlop={touchSlop(28)} accessibilityLabel="Önceki">
        <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
      </Touchable>
      <Touchable feedback="chip" onPress={goToday} style={styles.navTitleBox} accessibilityRole="button" accessibilityLabel={`${titleFor(view as AgendaView, cursor)}. Bugüne git`}>
        <Text style={styles.navTitle} numberOfLines={1} {...textScale.dense}>
          {titleFor(view as AgendaView, cursor)}
        </Text>
      </Touchable>
      {eventsQuery.isFetching ? <ActivityIndicator size="small" color={colors.textTertiary} /> : null}
      <Touchable feedback="icon" haptic="selection" onPress={() => pager.current?.go(1)} hitSlop={touchSlop(28)} accessibilityLabel="Sonraki">
        <Ionicons name="chevron-forward" size={24} color={colors.textPrimary} />
      </Touchable>
    </View>
  );

  let body: ReactNode;
  if (view === "projects") {
    body = (
      <ScrollView contentContainerStyle={styles.scroll} refreshControl={refreshControl}>
        <ProjectTimelineBoard
          onOpenProject={(pid, extra) =>
            router.push({ pathname: "/yonetim/araclar/projeler/[id]", params: { id: String(pid), ...(extra?.sekme ? { sekme: extra.sekme } : {}) } } as never)
          }
        />
      </ScrollView>
    );
  } else if (loadError) {
    body = (
      <View style={styles.pad}>
        <ErrorState error={activeQuery.error} onRetry={activeQuery.refetch} />
      </View>
    );
  } else if (loadingFirst) {
    body = (
      <View style={[styles.pad, styles.gap]}>
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </View>
    );
  } else if (view === "today") {
    const weekEnd = addDays(nowStart, 7).getTime();
    const weekItems = heroItems.filter((item) => new Date(item.occurrence_start).getTime() < weekEnd);
    const later = groupByDay(heroItems.filter((item) => new Date(item.occurrence_start) >= addDays(nowStart, 1))).slice(0, 4);
    body = (
      <ScrollView contentContainerStyle={styles.scroll} refreshControl={refreshControl}>
        <Reveal index={0}>
          <AjandaHero
            items={heroItems}
            weekItems={weekItems}
            dateText={now.toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long" })}
            onOpen={openItem}
            onDay={showDay}
            onCreate={openQuick}
          />
        </Reveal>
        <Reveal index={1}>
          <AjandaAttention
            todayItems={itemsOnDay(heroItems, now)}
            notify={notify}
            now={now}
            onOpen={openItem}
            onTodos={() => router.push("/yonetim/gorev-panosu" as never)}
            onEnableNotify={() => void toggleNotify(true)}
          />
        </Reveal>
        {later.length ? (
          later.map((group, index) => (
            <Reveal key={group.key} index={index + 2} limit={6}>
              <View style={styles.group}>
                <SectionHeader title={group.title} meta={group.hint} size="group" inset="flush" uppercase={false} />
                <DayList items={group.items} onOpen={openItem} onPostpone={postpone} onDelete={askDelete} />
              </View>
            </Reveal>
          ))
        ) : (
          <EmptyState variant="inline" icon="calendar-clear-outline" title="Önümüzdeki günler boş" body="(+) ile etkinlik ekle. Yazarak da olur: “cuma 10:00 sahayı ziyaret”." />
        )}
      </ScrollView>
    );
  } else if (view === "month") {
    const today = new Date();
    const selectedItems = itemsOnDay(items, selected);
    body = (
      <>
        {navBar}
        <ScrollView contentContainerStyle={styles.scroll} refreshControl={refreshControl}>
          <PagedSwipe ref={pager} onStep={step}>
            <MonthView bands={bands} cursor={cursor} items={items} selected={selected} onSelect={setSelected} onCreate={(day) => { setSelected(day); openCreate(day); }} />
          </PagedSwipe>
          <View style={styles.dayPanel}>
            <View style={styles.dayHead}>
              <View style={styles.flex}>
                <Text style={styles.dayTitle} {...textScale.dense}>
                  {relativeDayLocal(selected)}
                </Text>
                <Text style={styles.daySub} {...textScale.dense}>
                  {selected.toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                </Text>
              </View>
              <Touchable feedback="icon" onPress={() => showDay(selected)} hitSlop={touchSlop(36)} accessibilityLabel="Günü saat saat aç" style={styles.dayBtn}>
                <Ionicons name="time-outline" size={20} color={colors.textPrimary} />
              </Touchable>
              <Touchable feedback="icon" onPress={() => openCreate(selected)} hitSlop={touchSlop(36)} accessibilityLabel="Seçili güne etkinlik ekle" style={styles.addBtn}>
                <Ionicons name="add" size={20} color={colors.onDark} />
              </Touchable>
            </View>
            <DayBands bands={bands} day={selected} onOpen={(b) => router.push({ pathname: "/yonetim/araclar/projeler/[id]", params: { id: String(b.project_id), sekme: "tarihler" } } as never)} />
            <DayList items={selectedItems} onOpen={openItem} onPostpone={postpone} onDelete={askDelete} emptyText={bandsOnDay(bands, selected).length ? "Bu gün için etkinlik yok." : "Bu gün için plan yok. Günü basılı tutarak ya da (+) ile ekleyebilirsin."} />
          </View>
          <Text style={styles.week} {...textScale.dense}>
            {items.filter((i) => new Date(i.occurrence_start) >= startOfDay(today) && new Date(i.occurrence_start) < addDays(startOfDay(today), 7)).length} kayıt önümüzdeki 7 günde
          </Text>
        </ScrollView>
      </>
    );
  } else if (view === "week" || view === "day") {
    body = (
      <>
        {navBar}
        <PagedSwipe ref={pager} onStep={step} fill style={styles.timeWrap}>
          <TimeGrid bands={bands} days={view === "week" ? weekDays(cursor) : [startOfDay(cursor)]} items={items} onCreate={(day, hour) => openCreate(day, hour)} onOpen={openItem} />
        </PagedSwipe>
      </>
    );
  } else {
    const groups = groupByDay(items);
    body = (
      <>
        {navBar}
        <PagedSwipe ref={pager} onStep={step} fill>
          <ScrollView contentContainerStyle={styles.scroll} refreshControl={refreshControl}>
            {groups.length ? (
              groups.map((group, index) => (
                <Reveal key={group.key} index={index} limit={6}>
                  <View style={styles.group}>
                    <SectionHeader title={group.title} meta={group.hint} size="group" inset="flush" uppercase={false} />
                    <DayList items={group.items} onOpen={openItem} onPostpone={postpone} onDelete={askDelete} />
                  </View>
                </Reveal>
              ))
            ) : (
              <EmptyState variant="inline" icon="calendar-clear-outline" title="Önündeki 60 gün boş" body="(+) ile bir etkinlik ekleyerek planlamaya başla." />
            )}
          </ScrollView>
        </PagedSwipe>
      </>
    );
  }

  const barValue = menuOpen ? "menu" : view === "today" || view === "week" || view === "month" ? view : null;

  return (
    <View style={styles.root}>
      <AdminScreen
        app="ajanda"
        title="Ajanda ve takvim"
        scroll={false}
        actions={[
          { icon: "today-outline", onPress: goToday, accessibilityLabel: "Bugüne git" },
          { icon: "funnel-outline", onPress: () => setMenuOpen(true), accessibilityLabel: "Süzgeçler ve menü", badge: filterCount || undefined },
        ]}
      >
        {body}

        <EventSheet
          visible={editor != null}
          initial={editor}
          onClose={() => setEditor(null)}
          onSubmit={(payload, id) => saveEvent(payload, id)}
          onDelete={askDeleteForm}
          onExport={exportEvent}
          onPostpone={(form) => {
            setEditor(null);
            if (form.id) void postpone({ id: form.id, start_at: eventPayload(form).start_at, end_at: eventPayload(form).end_at, recurrence: form.recurrence, occurrence_start: eventPayload(form).start_at } as AgendaOccurrence);
          }}
        />
      </AdminScreen>

      {auth.user ? (
        <PillTabBar
          app="ajanda"
          left={TABS.left}
          right={TABS.right}
          value={barValue}
          onSelect={(key) => {
            if (key === "menu") setMenuOpen(true);
            else setView(key);
          }}
          onAdd={openQuick}
          addLabel="Yeni etkinlik ekle"
        />
      ) : null}

      <QuickEventSheet
        visible={quick.open}
        nonce={quick.nonce}
        baseDay={view === "today" ? nowStart : selected}
        onClose={() => setQuick((q) => ({ ...q, open: false }))}
        onAdd={quickAdd}
        onDetailed={(form) => setEditor(form)}
      />

      <AjandaMenu
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        view={view}
        hidden={hidden}
        showTodos={showTodos}
        showProjects={showProjects}
        hiddenProjects={hiddenProjects}
        projects={projectList}
        notify={notify}
        onView={(next) => {
          setMenuOpen(false);
          setView(next);
        }}
        onToggleCategory={toggleCategory}
        onToggleTodos={toggleTodos}
        onToggleProjects={toggleProjects}
        onToggleProject={toggleProject}
        onNotify={(value) => void toggleNotify(value)}
        onToday={() => {
          goToday();
          setMenuOpen(false);
          if (view === "list" || view === "today") setView("today");
        }}
        onOnlyMatches={onlyMatches}
        onShowAll={showAll}
        onOpenTodos={() => {
          setMenuOpen(false);
          router.push("/yonetim/gorev-panosu" as never);
        }}
        onOpenProjects={() => {
          setMenuOpen(false);
          router.push("/yonetim/araclar/projeler" as never);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  nav: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: layout.screenPadding, paddingVertical: space.sm },
  navTitleBox: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center" },
  navTitle: { ...type.h3, color: colors.textPrimary, textAlign: "center" },
  pad: { paddingHorizontal: layout.screenPadding, paddingTop: space.md },
  gap: { gap: space.md },
  scroll: { ...frame.page, paddingHorizontal: layout.screenPadding, paddingBottom: space.giant * 2, paddingTop: space.sm, gap: space.md },
  timeWrap: { flex: 1, paddingHorizontal: space.sm, paddingBottom: space.sm },
  dayPanel: { gap: space.sm },
  addBtn: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.brand },
  dayBtn: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  dayHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
  flex: { flex: 1 },
  dayTitle: { ...type.h2, color: colors.textPrimary },
  daySub: { ...type.caption, color: colors.textTertiary },
  week: { ...type.caption, color: colors.textTertiary, textAlign: "center" },
  group: { gap: space.xs },
});
