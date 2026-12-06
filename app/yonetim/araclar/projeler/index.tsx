/**
 * PROJELER — Araçlar → Projeler ana sayfası (web ProjectsHome karşılığı).
 *
 * Alt çubuk: Projeler · Takip · (+ yeni proje) · Portföy · Menü.
 *   Projeler  koyu sahne (aktif / geciken / bu hafta biten / açık aday sayarak
 *             gelir, portföy halkası dolar), dikkat şeridi, animasyonlu durum
 *             halkası + ilerleme çubukları, arama + süzgeç sayfası, proje
 *             kartları (renk, simge, ilerleme çubuğu, sahip, sıradaki adım).
 *             Kartı sola kaydır = arşivle (geri al), basılı tut = tüm işlemler.
 *   Takip     tüm projelerde aranacak kişiler (tek dokunuş ara / WhatsApp),
 *             bana atanan ve yaklaşan adımlar (sağa kaydır = tamamla), sorular.
 *   Portföy   tüm projelerin + projeden bağımsız portföy kayıtları.
 *   Menü      görünümler, süzgeç / sıralama, arşiv, CSV.
 * "Yeni proje" şablondan (Organizasyon sezonu öne çıkar) ya da boş açılır.
 *
 * DERİN BAĞLANTI: ?gorunum=projeler|takip|portfoy (eski) ya da ?bolum=…
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { ActionSheet, AdminScreen, RecordCard, ToggleField, confirmAction, type SheetAction } from "@/components/admin";
import { GlobalPortfolio } from "@/components/admin/projects/Portfolio";
import { NewProjectSheet } from "@/components/admin/projects/NewProjectSheet";
import { SectionTitle, SoftCard } from "@/components/admin/projects/shell/HomeKit";
import { ListAttention, ListHero, PortfolioCharts } from "@/components/admin/projects/shell/ListParts";
import { portfolioStats } from "@/components/admin/projects/shell/portfolioStats";
import { ContactActions, Help, Pill, ProgressBar, SubHead, shareCsv } from "@/components/admin/projects/ui";
import { ProjectTimelineBoard } from "@/components/admin/projects/timeline/ProjectGantt";
import { Ring } from "@/components/admin/tools/charts/Ring";
import { PillTabBar } from "@/components/admin/tools/PillTabBar";
import { SwipeRow } from "@/components/admin/tools/SwipeRow";
import {
  Avatar,
  Badge,
  BottomSheet,
  Button,
  Chip,
  ChipGroup,
  EmptyState,
  ErrorState,
  IconTile,
  Input,
  Reveal,
  SegmentedControl,
  SkeletonCard,
  Touchable,
  useToast,
  withAlpha,
} from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { formatMoney } from "@/lib/admin/format";
import {
  PROJECT_STATUSES,
  PROJECT_STATUS_META,
  dueLabel,
  isLeadOverdue,
  matches,
  projectIcon,
  todayIso,
  toCsv,
  whenLabel,
  type ProjectTab,
} from "@/lib/admin/projectUtils";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import {
  duplicateProject,
  getFollowups,
  leaveProject,
  listProjects,
  projectKeys,
  removeProject,
  updateItem,
  updateProject,
  type Project,
  type ProjectStatus,
} from "@/lib/api/admin/projects";
import { colors, elevate, haptics, hairline, radius, space, textScale, type, upperTR } from "@/theme";

type View3 = "projeler" | "takip" | "portfoy";
type SortKey = "recent" | "progress" | "overdue" | "end" | "name";
const DAY_OPTIONS = [
  { key: "0", label: "Bugün" },
  { key: "7", label: "7 gün" },
  { key: "30", label: "30 gün" },
];
const SORTS: { key: SortKey; label: string }[] = [
  { key: "recent", label: "Son güncellenen" },
  { key: "overdue", label: "En çok geciken" },
  { key: "progress", label: "İlerleme" },
  { key: "end", label: "Bitiş tarihi" },
  { key: "name", label: "Ad" },
];
const VIEW_KEY = "projects.view";
const APP = TOOL_APPS.projeler;

export default function ProjectsHome() {
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"" | ProjectStatus>("");
  const [archived, setArchived] = useState(false);
  const [sort, setSort] = useState<SortKey>("recent");
  const [days, setDays] = useState("7");
  const [creating, setCreating] = useState(false);
  const [menuFor, setMenuFor] = useState<Project | null>(null);
  const [filters, setFilters] = useState(false);
  const [menu, setMenu] = useState(false);
  const [view, setViewState] = useState<View3>("projeler");

  // Görünüm: eski ?gorunum= / ?bolum= bağlantıları ve son seçim.
  const params = useLocalSearchParams<{ gorunum?: string; bolum?: string }>();
  const wanted = params.gorunum || params.bolum;
  useEffect(() => {
    if (wanted === "takip" || wanted === "portfoy" || wanted === "projeler") {
      setViewState(wanted);
      return;
    }
    void AsyncStorage.getItem(VIEW_KEY).then((v) => {
      if (v === "takip" || v === "portfoy" || v === "projeler") setViewState(v);
    });
  }, [wanted]);
  const setView = (v: View3) => {
    setViewState(v);
    void AsyncStorage.setItem(VIEW_KEY, v).catch(() => undefined);
  };

  const list = useQuery({ queryKey: projectKeys.list(archived), queryFn: () => listProjects(archived ? "all" : "0").then((r) => r.items ?? []) });
  const follow = useQuery({ queryKey: projectKeys.followups(Number(days)), queryFn: () => getFollowups(Number(days)) });

  const items = list.data;
  const stats = useMemo(() => portfolioStats(items), [items]);
  const shown = useMemo(() => {
    const rows = (items || []).filter((p) => (!status || p.status === status) && matches(q, p.name, p.description, p.owner_name));
    const by: Record<SortKey, (a: Project, b: Project) => number> = {
      recent: () => 0,
      progress: (a, b) => (b.stats?.steps?.progress || 0) - (a.stats?.steps?.progress || 0),
      overdue: (a, b) => (b.stats?.steps?.overdue || 0) - (a.stats?.steps?.overdue || 0),
      end: (a, b) => String(a.end_date || "9999").localeCompare(String(b.end_date || "9999")),
      name: (a, b) => a.name.localeCompare(b.name, "tr"),
    };
    return sort === "recent" ? rows : [...rows].sort(by[sort]);
  }, [items, status, q, sort]);
  const overdueCalls = (follow.data?.leads || []).filter((l) => isLeadOverdue(l)).length;
  const followCount = (follow.data?.leads.length || 0) + (follow.data?.steps.length || 0);
  const filterCount = (status ? 1 : 0) + (archived ? 1 : 0) + (sort !== "recent" ? 1 : 0);

  const open = (id: number, extra: Record<string, string | number> = {}) =>
    router.push({ pathname: "/yonetim/araclar/projeler/[id]", params: { id: String(id), ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, String(v)])) } } as never);

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["admin", "projects", "list"] });
    void queryClient.invalidateQueries({ queryKey: ["admin", "projects", "followups"] });
  };

  const act = async (fn: () => Promise<unknown>, ok: string, undo?: () => Promise<unknown>) => {
    try {
      await fn();
      toast.show({
        message: ok,
        tone: "success",
        ...(undo ? { action: { label: "Geri al", onPress: () => void undo().then(refreshAll).catch(() => undefined) } } : {}),
      });
      refreshAll();
    } catch (err) {
      toast.show({ message: errorText(err, "İşlem tamamlanamadı."), tone: "danger" });
    }
  };

  const archive = (p: Project) =>
    void act(
      () => updateProject(p.id, { archived: !p.archived }),
      p.archived ? "Proje arşivden çıkarıldı." : "Proje arşivlendi.",
      () => updateProject(p.id, { archived: p.archived })
    );

  const menuActions = (p: Project): SheetAction[] => {
    const canEdit = p.access?.can_edit !== false;
    const owner = Boolean(p.access?.is_owner);
    const tab = (sekme: ProjectTab) => () => open(p.id, { sekme });
    return [
      { label: "Projeyi aç", icon: "arrow-forward", onPress: () => open(p.id) },
      { label: "Süreç", icon: "git-branch-outline", onPress: tab("surec") },
      { label: "Kişiler", icon: "people-outline", onPress: tab("kisiler") },
      { label: "Bütçe", icon: "cash-outline", onPress: tab("butce") },
      { label: "Maliyet", icon: "calculator-outline", onPress: tab("maliyet") },
      { label: "Akış", icon: "chatbubbles-outline", onPress: tab("akis") },
      { label: "Teklifler", icon: "document-text-outline", onPress: tab("teklifler") },
      {
        label: "Kopyasını oluştur",
        icon: "copy-outline",
        onPress: () =>
          void act(async () => {
            const res = await duplicateProject(p.id, { name: `${p.name} (kopya)` });
            toast.show({ message: `Kopya oluşturuldu: ${res.item?.name || p.name} (${res.created?.steps ?? 0} adım).`, tone: "success" });
          }, "Kopya hazır."),
      },
      { label: p.archived ? "Arşivden çıkar" : "Arşivle", icon: p.archived ? "archive-outline" : "archive", hidden: !canEdit, onPress: () => archive(p) },
      { label: "Ayarlar", icon: "options-outline", hidden: !canEdit, onPress: tab("ayarlar") },
      owner
        ? {
            label: "Projeyi sil",
            icon: "trash-outline",
            danger: true,
            onPress: async () => {
              const ok = await confirmAction({
                title: "Proje silinsin mi?",
                message: `"${p.name}" kalıcı olarak silinecek: adımlar, kişiler, sorular ve tüm geçmiş. Portföy kayıtları korunur.`,
                confirmLabel: "Kalıcı olarak sil",
                destructive: true,
              });
              if (ok) void act(() => removeProject(p.id), "Proje silindi.");
            },
          }
        : {
            label: "Projeden ayrıl",
            icon: "exit-outline",
            danger: true,
            onPress: async () => {
              const ok = await confirmAction({ title: "Projeden ayrılınsın mı?", message: `"${p.name}" projesine erişiminiz kalkacak.`, confirmLabel: "Ayrıl", destructive: true });
              if (ok) void act(() => leaveProject(p.id), "Projeden ayrıldınız.");
            },
          },
    ];
  };

  const completeStep = (s: { id: number; project_id: number; title: string }) => {
    haptics.success();
    void act(
      () => updateItem(s.project_id, "steps", s.id, { status: "done" }),
      `"${s.title}" tamamlandı.`,
      () => updateItem(s.project_id, "steps", s.id, { status: "todo" })
    );
  };

  const exportCsv = () =>
    void shareCsv(
      "projeler",
      toCsv<Project>(
        [
          ["Proje", (p) => p.name],
          ["Durum", (p) => PROJECT_STATUS_META[p.status]?.label],
          ["Sahip", (p) => p.owner_name],
          ["Başlangıç", (p) => p.start_date],
          ["Bitiş", (p) => p.end_date],
          ["İlerleme %", (p) => p.stats?.steps?.progress ?? 0],
          ["Adım", (p) => `${p.stats?.steps?.done ?? 0}/${p.stats?.steps?.total ?? 0}`],
          ["Geciken adım", (p) => p.stats?.steps?.overdue ?? 0],
          ["Açık soru", (p) => p.stats?.open_questions ?? 0],
        ],
        shown
      )
    );

  const refreshing = list.isRefetching || follow.isRefetching;
  const addLabel = "Yeni proje";

  return (
    <View style={styles.root}>
      <AdminScreen
        app="projeler"
        title="Projeler"
        subtitle="Süreç, sorumlular, aranan kişiler, sorular ve portföy"
        onRefresh={() => {
          void list.refetch();
          void follow.refetch();
          void queryClient.invalidateQueries({ queryKey: projectKeys.portfolio });
        }}
        refreshing={refreshing}
      >
        {view === "projeler" ? (
          <>
            {list.isLoading ? (
              [0, 1, 2].map((i) => <SkeletonCard key={i} />)
            ) : (
              <>
                <Reveal index={0}>
                  <ListHero
                    stats={stats}
                    onStat={(key) => {
                      if (key === "active") {
                        setStatus("active");
                        setSort("recent");
                      } else if (key === "ending") {
                        setStatus("");
                        setSort("end");
                      } else setView("takip");
                    }}
                  />
                </Reveal>
                <Reveal index={1}>
                  <ListAttention stats={stats} questions={follow.data ? follow.data.questions.length : null} onProject={(id, extra) => open(id, extra)} onFollow={() => setView("takip")} />
                </Reveal>
                <Reveal index={2} style={styles.section}>
                  <SectionTitle icon="calendar" title="Proje takvimi" help="timeline" />
                  <ProjectTimelineBoard onOpenProject={(id, extra) => open(id, extra)} />
                </Reveal>
                <Reveal index={3}>
                  <PortfolioCharts stats={stats} onProject={(id) => open(id)} />
                </Reveal>
              </>
            )}

            <Reveal index={4}>
              <SectionTitle icon="git-branch" title="Tüm projeler" count={list.isLoading ? undefined : shown.length} style={styles.listTitle} />
            </Reveal>
            <View style={styles.searchRow}>
              <View style={styles.flex}>
                <Input variant="search" value={q} onChangeText={setQ} placeholder="Proje ara…" />
              </View>
              <Touchable
                feedback="icon"
                haptic="selection"
                onPress={() => setFilters(true)}
                style={[styles.filterBtn, filterCount ? styles.filterOn : null]}
                accessibilityRole="button"
                accessibilityLabel={filterCount ? `Süzgeç ve sıralama, ${filterCount} etkin` : "Süzgeç ve sıralama"}
              >
                <Ionicons name="options-outline" size={22} color={filterCount ? APP.onAccent : colors.textSecondary} />
                {filterCount ? (
                  <View style={styles.filterBadge}>
                    <Text style={styles.filterBadgeText} {...textScale.badge}>
                      {filterCount}
                    </Text>
                  </View>
                ) : null}
              </Touchable>
            </View>
            {filterCount ? (
              <ChipGroup contentPadding={0}>
                {status ? <Chip label={PROJECT_STATUS_META[status].label} size="sm" selected onDismiss={() => setStatus("")} /> : null}
                {archived ? <Chip label="Arşiv dahil" size="sm" selected onDismiss={() => setArchived(false)} /> : null}
                {sort !== "recent" ? <Chip label={SORTS.find((x) => x.key === sort)?.label || ""} icon="swap-vertical-outline" size="sm" selected onDismiss={() => setSort("recent")} /> : null}
              </ChipGroup>
            ) : null}

            {list.isLoading ? null : list.error ? (
              <ErrorState error={list.error} onRetry={() => void list.refetch()} variant="inline" />
            ) : !shown.length ? (
              <EmptyState
                variant="inline"
                icon="git-branch-outline"
                title={items?.length ? "Eşleşen proje yok" : "İlk projenizi açın"}
                body={items?.length ? "Arama ya da süzgeci değiştirin." : "Organizasyon sezonu şablonu aşamaları ve adımlarıyla hazır gelir; her adım düzenlenebilir."}
                action={items?.length ? { label: "Süzgeçleri temizle", onPress: () => { setQ(""); setStatus(""); setSort("recent"); } } : { label: "Yeni proje", onPress: () => setCreating(true) }}
              />
            ) : (
              shown.map((p, i) => (
                <Reveal key={p.id} index={i + 5}>
                  <SwipeRow
                    rounded
                    left={p.access?.can_edit !== false ? { label: p.archived ? "Arşivden çıkar" : "Arşivle", icon: "archive-outline", color: colors.warn, onTrigger: () => archive(p) } : undefined}
                  >
                    <ProjectCard p={p} onPress={() => open(p.id)} onLongPress={() => setMenuFor(p)} onMore={() => setMenuFor(p)} />
                  </SwipeRow>
                </Reveal>
              ))
            )}
          </>
        ) : null}

        {view === "takip" ? (
          <>
            <Reveal index={0}>
              <SoftCard tint={overdueCalls ? colors.danger : undefined}>
                <SectionTitle icon="notifications" title="Takip" help="followup" count={followCount} />
                <Text style={styles.muted} {...textScale.dense}>
                  Bugün yapman gerekenler: aramalar, sana atanan adımlar ve cevap bekleyen sorular.
                </Text>
                <SegmentedControl items={DAY_OPTIONS} value={days} onChange={setDays} size="sm" />
                <View style={styles.statusLine}>
                  <Ionicons name={overdueCalls ? "alert-circle" : "checkmark-circle"} size={16} color={overdueCalls ? colors.danger : colors.win} />
                  <Text style={[styles.statusText, { color: overdueCalls ? colors.danger : colors.win }]} {...textScale.dense}>
                    {overdueCalls ? `${overdueCalls} gecikmiş arama var.` : "Gecikmiş arama yok."}
                  </Text>
                </View>
              </SoftCard>
            </Reveal>
            {follow.isLoading ? (
              [0, 1, 2].map((i) => <SkeletonCard key={i} />)
            ) : follow.error ? (
              <ErrorState error={follow.error} onRetry={() => void follow.refetch()} variant="inline" />
            ) : (
              <>
                <SubHead icon="call-outline" title="Aranacaklar" count={follow.data?.leads.length || 0} right={<Help k="contact" />} />
                {!follow.data?.leads.length ? (
                  <EmptyState compact variant="inline" icon="cafe-outline" title="Arama listesi boş" body="Görüşme sonucu girdiğinizde sonraki arama tarihi burada görünür." />
                ) : (
                  follow.data.leads.map((l) => (
                    <RecordCard
                      key={`l${l.id}`}
                      accentColor={l.project_color}
                      title={l.company ? `${l.name} · ${l.company}` : l.name}
                      subtitle={`${whenLabel(l.next_action_at)} · ${l.next_action || l.stage_label || ""}`}
                      meta={l.project_name}
                      badges={[isLeadOverdue(l) ? { label: "Gecikti", tone: "danger" } : null]}
                      onPress={() => open(l.project_id, { sekme: "kisiler", kisi: l.id })}
                      trailing={<ContactActions phone={l.phone} name={l.name} />}
                    />
                  ))
                )}
                <SubHead icon="list-outline" title="Adımlar" count={follow.data?.steps.length || 0} right={<Help k="step" />} />
                {!follow.data?.steps.length ? (
                  <EmptyState compact variant="inline" icon="checkmark-done-outline" title="Yaklaşan adım yok" body="Size atanan ve son tarihi yaklaşan adımlar burada." />
                ) : (
                  follow.data.steps.map((s) => (
                    <SwipeRow key={`s${s.id}`} rounded right={{ label: "Tamamla", icon: "checkmark-circle-outline", color: colors.win, onTrigger: () => completeStep(s) }}>
                      <RecordCard
                        accentColor={s.project_color}
                        title={s.title}
                        subtitle={`${s.due_date ? dueLabel(s.due_date) : "Tarihsiz"}${s.responsible?.length ? ` · ${s.responsible.join(", ")}` : ""}`}
                        meta={s.project_name}
                        badges={[s.due_date && s.due_date < todayIso() ? { label: "Gecikti", tone: "danger" } : null]}
                        onPress={() => open(s.project_id, { sekme: "surec", adim: s.id })}
                      />
                    </SwipeRow>
                  ))
                )}
                <SubHead icon="help-circle-outline" title="Açık sorular" count={follow.data?.questions.length || 0} />
                {!follow.data?.questions.length ? (
                  <EmptyState compact variant="inline" icon="chatbubbles-outline" title="Açık soru yok" body="Cevap bekleyen sorular ve ihtiyaçlar burada." />
                ) : (
                  follow.data.questions.map((x) => (
                    <RecordCard
                      key={`q${x.id}`}
                      accentColor={x.project_color}
                      title={x.question}
                      subtitle={`${x.category || "Soru"}${x.due_date ? ` · ${dueLabel(x.due_date)}` : ""}`}
                      meta={x.project_name}
                      onPress={() => open(x.project_id, { sekme: "sorular", soru: x.id })}
                    />
                  ))
                )}
              </>
            )}
          </>
        ) : null}

        {view === "portfoy" ? (
          <>
            <Reveal index={0}>
              <SectionTitle icon="briefcase" title="Portföy" help="portfolio" />
            </Reveal>
            <GlobalPortfolio projects={items || []} onOpenProject={(id) => open(id, { sekme: "portfoy" })} />
          </>
        ) : null}

        <NewProjectSheet visible={creating} onClose={() => setCreating(false)} onCreated={(item) => { setCreating(false); open(item.id); }} />
        <ActionSheet visible={menuFor != null} onClose={() => setMenuFor(null)} title={menuFor?.name} actions={menuFor ? menuActions(menuFor) : []} />
      </AdminScreen>

      <PillTabBar<string>
        app="projeler"
        left={[
          { key: "projeler", label: "Projeler", icon: "git-branch-outline", iconOn: "git-branch", badge: stats.overdue || undefined },
          { key: "takip", label: "Takip", icon: "notifications-outline", iconOn: "notifications", badge: followCount || undefined },
        ]}
        right={[
          { key: "portfoy", label: "Portföy", icon: "briefcase-outline", iconOn: "briefcase" },
          { key: "menu", label: "Menü", icon: "grid-outline", iconOn: "grid" },
        ]}
        value={menu || filters ? "menu" : view}
        onSelect={(key) => {
          if (key === "menu") setMenu(true);
          else setView(key as View3);
        }}
        onAdd={() => setCreating(true)}
        addLabel={addLabel}
      />

      <BottomSheet
        visible={filters}
        onClose={() => setFilters(false)}
        title="Süzgeç ve sıralama"
        snap="content"
        footer={
          <View style={styles.footer}>
            <Button label="Temizle" variant="ghost" onPress={() => { setStatus(""); setArchived(false); setSort("recent"); }} disabled={!filterCount} />
            <View style={styles.flex} />
            <Button label={`${shown.length} projeyi göster`} onPress={() => setFilters(false)} />
          </View>
        }
      >
        <Text style={styles.overline} {...textScale.badge}>{upperTR("Durum")}</Text>
        <View style={styles.wrapRow}>
          <Chip label="Tümü" selected={!status} onPress={() => setStatus("")} />
          {PROJECT_STATUSES.map((k) => (
            <Chip key={k} label={PROJECT_STATUS_META[k].label} icon={PROJECT_STATUS_META[k].icon} selected={status === k} onPress={() => setStatus(status === k ? "" : k)} />
          ))}
        </View>
        <Text style={styles.overline} {...textScale.badge}>{upperTR("Sıralama")}</Text>
        <View style={styles.wrapRow}>
          {SORTS.map((x) => (
            <Chip key={x.key} label={x.label} selected={sort === x.key} onPress={() => setSort(x.key)} />
          ))}
        </View>
        <ToggleField label="Arşivlenenleri de göster" value={archived} onChange={setArchived} />
      </BottomSheet>

      <BottomSheet visible={menu} onClose={() => setMenu(false)} title="Projeler menüsü" snap="full">
        <Text style={styles.overline} {...textScale.badge}>GÖRÜNÜMLER</Text>
        <View style={styles.grid}>
          {(
            [
              { key: "projeler", title: "Projeler", hint: "Kartlar, hero ve grafikler", icon: "git-branch-outline", tone: "cyan", count: stats.live.length },
              { key: "takip", title: "Takip", hint: "Aranacaklar, adımlar, sorular", icon: "notifications-outline", tone: "gold", count: followCount },
              { key: "portfoy", title: "Portföy", hint: "Kazanılan kayıtlar", icon: "briefcase-outline", tone: "violet", count: 0 },
            ] as const
          ).map((c) => (
            <Touchable
              key={c.key}
              feedback="card"
              haptic="light"
              onPress={() => { setView(c.key); setMenu(false); }}
              style={[styles.menuCard, view === c.key ? { borderColor: APP.accent, backgroundColor: APP.accentSoft } : null]}
              accessibilityRole="button"
              accessibilityState={{ selected: view === c.key }}
              accessibilityLabel={`${c.title}${c.count ? `, ${c.count}` : ""}. ${c.hint}`}
            >
              <View style={styles.menuTop}>
                <IconTile icon={c.icon} tone={c.tone} size={44} />
                {c.count ? <Text style={styles.count} {...textScale.badge}>{c.count}</Text> : null}
              </View>
              <Text style={styles.menuTitle} numberOfLines={1} {...textScale.dense}>{c.title}</Text>
              <Text style={styles.muted} numberOfLines={2} {...textScale.dense}>{c.hint}</Text>
            </Touchable>
          ))}
        </View>
        <Text style={styles.overline} {...textScale.badge}>İŞLEMLER</Text>
        <View style={styles.actions}>
          {[
            { key: "new", icon: "add-circle-outline", label: "Yeni proje", hint: "Şablondan ya da boş", onPress: () => { setMenu(false); setTimeout(() => setCreating(true), 250); } },
            { key: "filter", icon: "options-outline", label: "Süzgeç ve sıralama", hint: "Durum, ilerleme, bitiş tarihi", onPress: () => { setMenu(false); setView("projeler"); setTimeout(() => setFilters(true), 250); } },
            { key: "arch", icon: "archive-outline", label: archived ? "Arşivi gizle" : "Arşivi göster", hint: "Arşivlenen projeleri listeye kat", onPress: () => { setArchived(!archived); setView("projeler"); setMenu(false); } },
            { key: "csv", icon: "share-outline", label: "Projeleri CSV paylaş", hint: `${shown.length} proje`, onPress: () => { setMenu(false); exportCsv(); } },
          ].map((a) => (
            <Touchable key={a.key} feedback="row" haptic="light" onPress={a.onPress} style={styles.action} accessibilityRole="button" accessibilityLabel={`${a.label}. ${a.hint}`}>
              <View style={styles.actionIcon}>
                <Ionicons name={a.icon as keyof typeof Ionicons.glyphMap} size={20} color={APP.accent} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.menuTitle} {...textScale.dense}>{a.label}</Text>
                <Text style={styles.muted} numberOfLines={2} {...textScale.dense}>{a.hint}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
            </Touchable>
          ))}
        </View>
      </BottomSheet>
    </View>
  );
}

/** Proje kartı: proje renginde degrade baş (simge, ad, durum, ilerleme halkası),
    dört rakam, sahip avatarı ve sıradaki adım. */
function ProjectCard({ p, onPress, onLongPress, onMore }: { p: Project; onPress: () => void; onLongPress: () => void; onMore: () => void }) {
  const s = p.stats;
  const st = PROJECT_STATUS_META[p.status] || PROJECT_STATUS_META.active;
  const steps = s?.steps || { total: 0, done: 0, progress: 0, overdue: 0 };
  const calls = (s?.leads?.due || 0) + (s?.suppliers?.due || 0);
  const net = s?.finance ? s.finance.estimate_net : null;
  const tint = p.color || colors.brand;
  return (
    <Touchable
      feedback="card"
      onPress={onPress}
      onLongPress={onLongPress}
      style={[styles.card, elevate(1), { borderColor: withAlpha(tint, 0.28) }, p.archived ? styles.cardMuted : null]}
      accessibilityRole="button"
      accessibilityLabel={`${p.name}. ${st.label}. İlerleme yüzde ${steps.progress}. ${steps.done}/${steps.total} adım`}
      accessibilityActions={[{ name: "more", label: "İşlemler" }]}
      onAccessibilityAction={() => onMore()}
    >
      <LinearGradient colors={[withAlpha(tint, 0.34), withAlpha(tint, 0.04)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.cardHead}>
        <View style={[styles.cardIcon, { backgroundColor: tint }]}>
          <Ionicons name={projectIcon(p.icon)} size={20} color={colors.onDark} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.cardTitle} numberOfLines={1} {...textScale.dense}>
            {p.name}
          </Text>
          {p.description ? (
            <Text style={styles.cardDesc} numberOfLines={1} {...textScale.dense}>
              {p.description}
            </Text>
          ) : null}
          <View style={styles.cardPills}>
            <Pill label={st.label} color={st.color} icon={st.icon} />
            {p.archived ? <Badge label="Arşiv" size="xs" /> : null}
            {p.access?.role === "viewer" ? <Badge label="İzleyici" tone="info" size="xs" /> : null}
          </View>
        </View>
        <Ring value={steps.progress / 100} size={50} stroke={6} color={steps.progress >= 100 ? colors.win : tint} track={withAlpha(tint, 0.2)} replayKey={`card-${p.id}-${steps.progress}`} accessibilityLabel={`İlerleme yüzde ${steps.progress}`}>
          <Text style={[styles.pct, { color: steps.progress >= 100 ? colors.win : colors.textPrimary }]} {...textScale.badge}>
            %{steps.progress}
          </Text>
        </Ring>
        <Touchable feedback="icon" onPress={onMore} style={styles.more} accessibilityRole="button" accessibilityLabel={`${p.name} işlemleri`}>
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.textSecondary} />
        </Touchable>
      </LinearGradient>
      <View style={styles.cardBody}>
        <View style={styles.figures}>
          <Figure icon="git-commit-outline" label="Adım" value={`${steps.done}/${steps.total}`} />
          <Figure icon="people-outline" label="Kişi" value={String(s?.leads?.total ?? 0)} alert={calls ? `${calls} ara` : null} />
          <Figure icon="help-circle-outline" label="Soru" value={String(s?.open_questions ?? 0)} />
          <Figure icon="cash-outline" label="Bütçe" value={net == null ? "—" : formatMoney(net, true)} tone={net == null ? undefined : net >= 0 ? colors.win : colors.danger} />
        </View>
        <View style={styles.nextRow}>
          {p.owner_name ? <Avatar name={p.owner_name} size={22} /> : null}
          {p.member_count ? (
            <Text style={styles.members} {...textScale.badge}>
              +{p.member_count}
            </Text>
          ) : null}
          <Ionicons name={s?.next_due?.overdue ? "alert-circle" : "flag-outline"} size={14} color={s?.next_due?.overdue ? colors.danger : colors.textTertiary} />
          <Text style={[styles.nextText, s?.next_due?.overdue ? { color: colors.danger } : null]} numberOfLines={1} {...textScale.dense}>
            {s?.next_due ? `${dueLabel(s.next_due.due_date)} · ${s.next_due.title}` : "Tarihli adım yok"}
          </Text>
          {steps.overdue > 0 ? <Badge label={`${steps.overdue} geciken`} tone="danger" size="xs" /> : null}
          {s?.mine ? <Badge label={`${s.mine} bende`} tone="brand" size="xs" /> : null}
        </View>
      </View>
    </Touchable>
  );
}

function Figure({ icon, label, value, tone, alert }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string; tone?: string; alert?: string | null }) {
  return (
    <View style={styles.figure}>
      <View style={styles.figureHead}>
        <Ionicons name={icon} size={11} color={colors.textTertiary} />
        <Text style={styles.figureLabel} numberOfLines={1} {...textScale.badge}>
          {upperTR(label)}
        </Text>
      </View>
      <Text style={[styles.figureValue, tone ? { color: tone } : null]} numberOfLines={1} adjustsFontSizeToFit {...textScale.badge}>
        {value}
      </Text>
      {alert ? (
        <Text style={styles.figureAlert} numberOfLines={1} {...textScale.badge}>
          {alert}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1, minWidth: 0 },
  muted: { ...type.bodySm, color: colors.textTertiary },
  overline: { ...type.overline, color: colors.textTertiary, marginTop: space.lg, marginBottom: space.sm },
  section: { gap: space.sm },
  listTitle: { marginTop: space.xs },
  statusLine: { flexDirection: "row", alignItems: "center", gap: space.xs },
  statusText: { ...type.label },
  searchRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  filterBtn: { width: 48, height: 48, borderRadius: radius.lg, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border, ...elevate(1) },
  filterOn: { backgroundColor: APP.accent, borderColor: APP.accent },
  filterBadge: { position: "absolute", top: -4, right: -4, minWidth: 18, height: 18, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.danger, paddingHorizontal: space.xxs },
  filterBadgeText: { ...type.nano, color: colors.onDark },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  footer: { flexDirection: "row", alignItems: "center", gap: space.sm },
  card: { borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1, overflow: "hidden" },
  cardMuted: { opacity: 0.7 },
  cardHead: { flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.md },
  cardIcon: { width: 46, height: 46, borderRadius: radius.lg, alignItems: "center", justifyContent: "center", ...elevate(2) },
  cardTitle: { ...type.h3, color: colors.textPrimary },
  cardDesc: { ...type.caption, color: colors.textSecondary, marginTop: 1 },
  cardPills: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.xs, marginTop: space.xs },
  pct: { ...type.labelXs },
  more: { width: 36, height: 44, marginRight: -space.xs, alignItems: "center", justifyContent: "center" },
  cardBody: { gap: space.sm, padding: space.md, paddingTop: space.sm },
  figures: { flexDirection: "row", gap: space.xs },
  figure: { flex: 1, gap: 2, paddingVertical: space.xs, paddingHorizontal: space.sm, borderRadius: radius.md, backgroundColor: colors.surface2 },
  figureHead: { flexDirection: "row", alignItems: "center", gap: 3 },
  figureLabel: { ...type.nano, color: colors.textTertiary },
  figureValue: { ...type.tableNumStrong, color: colors.textPrimary },
  figureAlert: { ...type.nano, color: colors.warn },
  nextRow: { flexDirection: "row", alignItems: "center", gap: space.xs, paddingTop: space.sm, borderTopWidth: hairline, borderTopColor: colors.separator },
  members: { ...type.labelXs, color: colors.textTertiary },
  nextText: { ...type.caption, color: colors.textSecondary, flex: 1 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  menuCard: { width: "48%", flexGrow: 1, minHeight: 124, gap: space.xs, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  menuTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  count: { ...type.metricSm, color: colors.textPrimary },
  menuTitle: { ...type.h3, color: colors.textPrimary },
  actions: { gap: space.sm, paddingBottom: space.lg },
  action: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  actionIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: APP.accentSoft },
});
