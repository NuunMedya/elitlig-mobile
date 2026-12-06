/**
 * PROJE AYRINTISI — Araçlar → Projeler → <proje> (web ProjectDetail karşılığı).
 *
 * Alt çubuk: Genel · Süreç · (+) · Kişiler · Menü. Menü, web'deki 12 bölümün
 * hepsini (Genel bakış, Süreç, Kişiler, Sorular, Bütçe, Maliyet, Akış,
 * İletişim, Portföy, Teklifler, Sponsorluk, Ayarlar) ve ikincil eylemleri
 * (içe/dışa aktar, arşivle, sohbet grubu…) büyük kartlarla açar. Ortadaki (+)
 * bulunulan bölüme göre ekler. Çoklu seçimde çubuk toplu işlem çubuğuna döner.
 *
 * DERİN BAĞLANTI (web adres parametreleriyle aynı adlar):
 *   ?sekme=genel|surec|kisiler|butce|maliyet|akis|sorular|iletisim|portfoy|
 *          teklifler|sponsorluk|ayarlar
 *   &adim=<id>          adım ayrıntısı açık
 *   &adim=<id>&arac=1   adımın proje içi aracı açık (sekme o adıma süzülü)
 *   &kisi=<id>          kişi kartı açık
 *   &asama=<anahtar>    Kişiler aşama süzgeci   &tur=musteri|tedarik
 *   &takip=1            Kişiler "bugün aranacak" süzgeci
 *   &soru=<id>          soru vurgulu            &asamaid=<id> süreçte o aşama
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Share, StyleSheet, Text, View } from "react-native";

import { AdminScreen, confirmAction } from "@/components/admin";
import { Activity } from "@/components/admin/projects/Activity";
import { BriefSection } from "@/components/admin/projects/Brief";
import { DatesSection } from "@/components/admin/projects/Dates";
import { Budget } from "@/components/admin/projects/Budget";
import { Costs } from "@/components/admin/projects/Costs";
import { DirectoryImportSheet } from "@/components/admin/projects/DirectoryImport";
import { Feed } from "@/components/admin/projects/Feed";
import { ImportLeadsSheet, ImportStepsSheet } from "@/components/admin/projects/ImportSheets";
import { Proposals, Sponsorship } from "@/components/admin/projects/Sales";
import { BulkBar, type BulkBarSpec } from "@/components/admin/projects/shell/BulkBar";
import { DetailHero } from "@/components/admin/projects/shell/DetailHero";
import { DetailMenu, type MenuAction } from "@/components/admin/projects/shell/DetailMenu";
import { ADD_KINDS, QuickAdd, TAB_DEFAULT_ADD, type AddKind } from "@/components/admin/projects/shell/QuickAdd";
import { useFeedUnread } from "@/components/admin/projects/useLifecycle";
import { PillTabBar, type PillTab } from "@/components/admin/tools/PillTabBar";
import { LeadSheet } from "@/components/admin/projects/LeadSheet";
import { Leads } from "@/components/admin/projects/Leads";
import { Overview } from "@/components/admin/projects/Overview";
import { PortfolioList } from "@/components/admin/projects/Portfolio";
import { Process } from "@/components/admin/projects/Process";
import { ProjectProvider, useProject, type ProjectNav, type TabParams } from "@/components/admin/projects/ProjectContext";
import { Questions } from "@/components/admin/projects/Questions";
import { Settings } from "@/components/admin/projects/Settings";
import { StepSheet } from "@/components/admin/projects/StepSheet";
import { Pill, ProgressBar, shareCsv } from "@/components/admin/projects/ui";
import { Button, EmptyState, ErrorState, Reveal, SkeletonCard, SkeletonHero, useToast } from "@/components/ui";
import { formatDate } from "@/lib/admin/format";
import { LEAD_EXPORT, PROJECT_STATUS_META, STEP_EXPORT, SUPPLIER_EXPORT, TOOL_META, isProjectTab, stageOf, toCsv, type ProjectTab } from "@/lib/admin/projectUtils";
import { openChatGroup } from "@/lib/api/admin/projectLifecycle";
import { errorText } from "@/lib/admin/errors";
import { getProject, projectKeys, type Lead, type Step } from "@/lib/api/admin/projects";
import { ApiError } from "@/lib/http";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { SECTION_BY_KEY } from "@/components/admin/projects/shell/sections";

type RouteParams = {
  id?: string;
  sekme?: string;
  adim?: string;
  arac?: string;
  kisi?: string;
  asama?: string;
  tur?: string;
  takip?: string;
  soru?: string;
  asamaid?: string;
};

const num = (v: string | undefined) => (v && /^\d+$/.test(v) ? Number(v) : null);

export default function ProjectDetailScreen() {
  const router = useRouter();
  const toast = useToast();
  const params = useLocalSearchParams<RouteParams>();
  const id = num(params.id) ?? 0;
  const query = useQuery({ queryKey: projectKeys.detail(id), queryFn: () => getProject(id), enabled: id > 0 });

  /* --------------------------- gezinme durumu --------------------------- */
  const [tab, setTab] = useState<ProjectTab>(isProjectTab(params.sekme) ? params.sekme : "genel");
  const [tabParams, setTabParams] = useState<TabParams>({});
  const [version, setVersion] = useState(0);
  const [stepId, setStepId] = useState<number | null>(null);
  const [leadId, setLeadId] = useState<number | null>(null);
  const [toolStepId, setToolStepId] = useState<number | null>(null);
  const [bulk, setBulk] = useState<BulkBarSpec | null>(null);
  const [compose, setCompose] = useState<{ kind: string; nonce: number } | null>(null);
  // Ekleme isteği kısa ömürlüdür: sekme açılıp tüketir, sonra silinir (eski istek yeniden tetiklenmesin).
  useEffect(() => {
    if (!compose) return undefined;
    const t = setTimeout(() => setCompose(null), 1500);
    return () => clearTimeout(t);
  }, [compose]);

  // Adres parametreleri değişince (bildirim, başka ekrandan bağlantı) durumu kur.
  const routeKey = JSON.stringify([params.sekme, params.adim, params.arac, params.kisi, params.asama, params.tur, params.takip, params.soru, params.asamaid]);
  useEffect(() => {
    const adim = num(params.adim);
    const toolMode = params.arac === "1" && adim != null;
    setTab(isProjectTab(params.sekme) ? params.sekme : adim && !toolMode ? "surec" : params.kisi ? "kisiler" : "genel");
    setTabParams({
      asama: params.asama || undefined,
      tur: params.tur === "tedarik" ? "tedarik" : params.tur === "musteri" ? "musteri" : undefined,
      takip: params.takip === "1" || undefined,
      soru: num(params.soru) ?? undefined,
      asamaid: num(params.asamaid) ?? undefined,
    });
    setVersion((v) => v + 1);
    setToolStepId(toolMode ? adim : null);
    setStepId(toolMode ? null : adim);
    setLeadId(num(params.kisi));
  }, [routeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const data = query.data;
  const step = data && stepId ? data.steps.find((s) => s.id === stepId) ?? null : null;
  const lead = data && leadId ? data.leads.find((l) => l.id === leadId) ?? null : null;
  const toolStep = data && toolStepId ? data.steps.find((s) => s.id === toolStepId) ?? null : null;

  // Silinmiş adım / kişi bağlantısı: alt sayfayı kapat, söyle.
  const warned = useRef<string | null>(null);
  useEffect(() => {
    if (!data) return;
    if (stepId && !step && warned.current !== `s${stepId}`) {
      warned.current = `s${stepId}`;
      toast.show({ message: "Adım bulunamadı (silinmiş olabilir).", tone: "danger" });
      setStepId(null);
    }
    if (leadId && !lead && warned.current !== `l${leadId}`) {
      warned.current = `l${leadId}`;
      toast.show({ message: "Kişi bulunamadı (silinmiş olabilir).", tone: "danger" });
      setLeadId(null);
    }
  }, [data, stepId, step, leadId, lead, toast]);

  // Web'de toolStep internal tool tab'ı; mobilde aynı sekmeye geçer, o adıma süzülür.
  const openTool = useCallback(
    (s: Step) => {
      const meta = s.tool ? TOOL_META[s.tool] : null;
      if (!meta) return;
      if (meta.internal && meta.tab) {
        setStepId(null);
        setToolStepId(s.id);
        setTab(meta.tab);
        setTabParams(
          s.tool === "leads" || s.tool === "suppliers"
            ? { tur: s.tool === "suppliers" ? "tedarik" : "musteri", asama: s.tool_ref || undefined }
            : {}
        );
        setVersion((v) => v + 1);
        return;
      }
      if (meta.route) router.push(meta.route as never);
      else toast.show({ message: `${meta.label} aracının mobil karşılığı yok; web panelinden açın.`, tone: "neutral" });
    },
    [router, toast]
  );

  const nav = useMemo<ProjectNav>(
    () => ({
      tab,
      params: tabParams,
      version,
      go: (key, extra = {}) => {
        setTab(key);
        setTabParams(extra);
        setToolStepId(null);
        setStepId(null);
        setLeadId(null);
        setVersion((v) => v + 1);
      },
      openStep: (sid) => { setLeadId(null); setStepId(sid); },
      closeStep: () => setStepId(null),
      openLead: (lid) => { setStepId(null); setLeadId(lid); },
      closeLead: () => setLeadId(null),
      toolStep,
      openTool,
      closeTool: () => setToolStepId(null),
    }),
    [tab, tabParams, version, toolStep, openTool]
  );

  /* ------------------------------- çizim ------------------------------- */
  if (!data) {
    const notFound = query.error instanceof ApiError && (query.error.status === 404 || query.error.status === 403);
    return (
      <AdminScreen app="projeler" title="Proje" onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
        {query.isLoading || id <= 0 ? (
          id <= 0 ? (
            <EmptyState icon="alert-circle-outline" title="Proje açılamadı" body="Bağlantıdaki proje numarası geçersiz." />
          ) : (
            <>
              <SkeletonHero />
              <SkeletonCard />
              <SkeletonCard />
            </>
          )
        ) : notFound ? (
          <EmptyState
            icon="alert-circle-outline"
            title="Proje açılamadı"
            body="Proje bulunamadı ya da erişiminiz yok."
            action={{ label: "Projelere dön", onPress: () => router.replace("/yonetim/araclar/projeler" as never) }}
          />
        ) : (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        )}
      </AdminScreen>
    );
  }

  return (
    <ProjectProvider id={id} data={data} nav={nav} setBulk={setBulk} compose={compose}>
      <DetailBody refreshing={query.isRefetching} onRefresh={() => void query.refetch()} step={step} lead={lead} onCloseStep={() => setStepId(null)} onCloseLead={() => setLeadId(null)} bulk={bulk} onCompose={(kind) => setCompose({ kind, nonce: Date.now() })} />
    </ProjectProvider>
  );
}

function DetailBody({
  refreshing,
  onRefresh,
  step,
  lead,
  onCloseStep,
  onCloseLead,
  bulk,
  onCompose,
}: {
  refreshing: boolean;
  onRefresh: () => void;
  step: Step | null;
  lead: Lead | null;
  onCloseStep: () => void;
  onCloseLead: () => void;
  bulk: BulkBarSpec | null;
  onCompose: (kind: string) => void;
}) {
  const { id, data, stats, canEdit, isOwner, nav, settings, project, ops, notify, personName } = useProject();
  const router = useRouter();
  const p = project;
  const st = PROJECT_STATUS_META[p.status] || PROJECT_STATUS_META.active;
  const s = stats;
  const unread = useFeedUnread(id, nav.tab === "akis");
  const [menuOpen, setMenuOpen] = useState(false);
  const [chooser, setChooser] = useState(false);
  const [addKind, setAddKind] = useState<string | null>(null);
  const [importSteps, setImportSteps] = useState(false);
  const [importLeads, setImportLeads] = useState(false);
  const [directory, setDirectory] = useState(false);

  const openQuestions = data.questions.filter((q) => q.status === "open").length;
  const counts: Partial<Record<ProjectTab, number>> = {
    surec: s.steps.overdue || undefined,
    kisiler: s.leads.due + s.suppliers.due || undefined,
    sorular: openQuestions || undefined,
    akis: unread || undefined,
    portfoy: data.portfolio.length || undefined,
  };
  const alerts: Partial<Record<ProjectTab, boolean>> = { surec: true, kisiler: true, sorular: true, akis: true };
  const toolStep = nav.toolStep;
  const toolMeta = toolStep?.tool ? TOOL_META[toolStep.tool] : null;
  // Araç modundaki sekme adımın aracına aitse süz; kullanıcı başka sekmeye geçtiyse bırak.
  const scoped = toolStep && toolMeta?.tab === nav.tab ? toolStep : null;
  const toolStage =
    scoped && (scoped.tool === "leads" || scoped.tool === "suppliers") && scoped.tool_ref
      ? stageOf(settings, scoped.tool_ref, scoped.tool === "suppliers" ? "supplier" : "customer")
      : null;

  const subtitle = [
    st.label,
    p.start_date || p.end_date ? `${p.start_date ? formatDate(p.start_date) : "…"} – ${p.end_date ? formatDate(p.end_date) : "…"}` : null,
    p.owner_name ? `${p.owner_name}${data.members.length ? ` + ${data.members.length} üye` : ""}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  /* ------------------------------- alt çubuk ------------------------------- */
  const pill = (key: ProjectTab, badge?: number): PillTab<string> => {
    const def = SECTION_BY_KEY[key];
    return { key, label: def.label.replace("Genel bakış", "Genel"), icon: def.icon, iconOn: def.iconOn, badge };
  };
  const left = [pill("genel"), pill("surec", counts.surec)];
  const right: PillTab<string>[] = [pill("kisiler", counts.kisiler), { key: "menu", label: "Menü", icon: "grid-outline", iconOn: "grid", badge: (unread || openQuestions) || undefined }];
  const mainTabs: string[] = ["genel", "surec", "kisiler"];
  const barValue = menuOpen || !mainTabs.includes(nav.tab) ? "menu" : nav.tab;

  const addFor = (kind: string) => {
    const k = ADD_KINDS.find((x) => x.key === kind);
    if (!k) return;
    if (k.tab) {
      if (nav.tab !== k.tab) nav.go(k.tab);
      onCompose(k.key);
    } else {
      setAddKind(k.key);
    }
  };
  const onAdd = () => {
    if (!canEdit && !["akis", "iletisim"].includes(nav.tab)) {
      notify("Bu projede yalnız görüntüleme yetkiniz var.", "neutral");
      return;
    }
    const kind = TAB_DEFAULT_ADD[nav.tab];
    if (kind) addFor(kind);
    else setChooser(true);
  };
  const route = (k: AddKind) => {
    setChooser(false);
    addFor(k.key);
  };

  /* ------------------------------- menü eylemleri ------------------------------- */
  const close = (fn: () => void) => () => {
    setMenuOpen(false);
    setTimeout(fn, 250);
  };
  const actions: MenuAction[] = [
    { key: "brief", icon: "id-card-outline", label: "Künyeyi düzenle", hint: "Tarih, mekân, hedef kitle, hedefler, riskler", hidden: !canEdit, onPress: close(() => { nav.go("genel"); onCompose("brief"); }) },
    { key: "imp-steps", icon: "clipboard-outline", label: "Adımları tablodan aktar", hint: "Excel / CSV satırlarını yapıştırın", hidden: !canEdit, onPress: close(() => setImportSteps(true)) },
    { key: "imp-leads", icon: "download-outline", label: "Kişileri tablodan aktar", hint: "Müşteri adaylarını toplu ekleyin", hidden: !canEdit, onPress: close(() => setImportLeads(true)) },
    { key: "imp-dir", icon: "book-outline", label: "Rehberden kişi aktar", hint: "Rehberim, Elitlig üye rehberi, portföy", hidden: !canEdit, onPress: close(() => setDirectory(true)) },
    {
      key: "exp-steps",
      icon: "share-outline",
      label: "Adımları CSV olarak paylaş",
      hint: `${data.steps.length} adım`,
      onPress: close(() => void shareCsv(`${p.name} - adimlar`, toCsv(STEP_EXPORT(data.phases, personName), data.steps))),
    },
    {
      key: "exp-leads",
      icon: "share-social-outline",
      label: "Kişileri CSV olarak paylaş",
      hint: `${data.leads.length} kayıt`,
      onPress: close(() => {
        const customers = data.leads.filter((l) => l.kind !== "supplier");
        const suppliers = data.leads.filter((l) => l.kind === "supplier");
        void shareCsv(`${p.name} - kisiler`, toCsv(LEAD_EXPORT(settings, personName), customers));
        if (suppliers.length) void shareCsv(`${p.name} - tedarik`, toCsv(SUPPLIER_EXPORT(settings, personName), suppliers));
      }),
    },
    {
      key: "summary",
      icon: "paper-plane-outline",
      label: "Proje özetini paylaş",
      hint: "İlerleme, geciken ve açık işler",
      onPress: close(() =>
        void Share.share({
          message: `${p.name} (${st.label})\nİlerleme: %${s.steps.progress} (${s.steps.done}/${s.steps.total} adım)\nGeciken: ${s.steps.overdue} · Açık soru: ${openQuestions} · Açık kişi: ${s.leads.open}`,
        })
      ),
    },
    {
      key: "chat",
      icon: "chatbubbles-outline",
      label: "Proje sohbet grubu",
      hint: "Ekibi Mesajlar'da toplar",
      onPress: close(async () => {
        try {
          const res = await openChatGroup(id);
          if (res.conversation_id) router.push(`/yonetim/sohbet/${res.conversation_id}` as never);
        } catch (err) {
          notify(errorText(err, "Sohbet grubu açılamadı."), "danger");
        }
      }),
    },
    {
      key: "archive",
      icon: "archive-outline",
      label: p.archived ? "Arşivden çıkar" : "Projeyi arşivle",
      hint: p.archived ? "Projeler listesinde yeniden görünür" : "Listeden kalkar, veriler korunur",
      hidden: !canEdit || !isOwner,
      onPress: close(async () => {
        if (!p.archived && !(await confirmAction({ title: "Proje arşivlensin mi?", message: p.name, confirmLabel: "Arşivle" }))) return;
        const item = await ops.saveProject({ archived: !p.archived });
        if (item) notify(item.archived ? "Proje arşivlendi." : "Proje arşivden çıkarıldı.");
      }),
    },
    { key: "more", icon: "copy-outline", label: "Çoğalt, şablon, sil", hint: "Ayarlar bölümünde", onPress: () => { setMenuOpen(false); nav.go("ayarlar"); } },
  ];

  return (
    <View style={styles.root}>
      <AdminScreen app="projeler" title={p.name} subtitle={subtitle} onRefresh={onRefresh} refreshing={refreshing}>
        {nav.tab === "genel" ? (
          <Reveal index={0}>
            <DetailHero />
          </Reveal>
        ) : (
          <View style={styles.head}>
            <View style={styles.headRow}>
              <Pill label={SECTION_BY_KEY[nav.tab].label} color={colors.brandAccent} icon={SECTION_BY_KEY[nav.tab].icon} />
              <Pill label={st.label} color={st.color} icon={st.icon} />
              {!canEdit ? <Pill label="Yalnız görüntüleme" color={colors.textSecondary} icon="eye-outline" /> : null}
              {p.archived ? <Pill label="Arşivde" color={colors.textSecondary} icon="archive-outline" /> : null}
              <View style={styles.flex} />
              <Text style={styles.progress} {...textScale.badge}>%{s.steps.progress}</Text>
              <Text style={styles.progressSub} {...textScale.dense}>{s.steps.done}/{s.steps.total} adım</Text>
            </View>
            <ProgressBar value={s.steps.progress} color={p.color} thin />
          </View>
        )}

        {scoped && toolMeta ? (
          <View style={styles.banner}>
            <View style={styles.flex}>
              <Text style={styles.bannerTitle} numberOfLines={1} {...textScale.dense}>{toolMeta.label} · {scoped.title}</Text>
              <Text style={styles.bannerSub} numberOfLines={1} {...textScale.dense}>
                Adımın aracı{toolStage ? ` · aşama: ${toolStage.label}` : ""} · kayıtlar bu adıma bağlanır
              </Text>
            </View>
            <Button label="Adıma dön" size="sm" variant="secondary" onPress={() => { const sid = scoped.id; nav.closeTool(); nav.openStep(sid); }} />
            <Button label="Tümü" size="sm" variant="ghost" onPress={() => nav.closeTool()} />
          </View>
        ) : null}

        {nav.tab === "genel" ? (
          <>
            <BriefSection />
            <Overview />
          </>
        ) : null}
        {nav.tab === "surec" ? <Process /> : null}
        {nav.tab === "tarihler" ? <DatesSection /> : null}
        {nav.tab === "kisiler" ? (
          <Leads
            key={`leads-${scoped ? scoped.id : "all"}`}
            fixedKind={scoped ? (scoped.tool === "suppliers" ? "supplier" : "customer") : null}
            initialStage={scoped?.tool_ref || ""}
          />
        ) : null}
        {nav.tab === "butce" ? <Budget stepId={scoped?.id ?? null} /> : null}
        {nav.tab === "maliyet" ? <Costs /> : null}
        {nav.tab === "akis" ? <Feed /> : null}
        {nav.tab === "sorular" ? <Questions stepId={scoped?.id ?? null} /> : null}
        {nav.tab === "iletisim" ? <Activity stepId={scoped?.id ?? null} /> : null}
        {nav.tab === "portfoy" ? <ProjectPortfolio /> : null}
        {nav.tab === "teklifler" ? <Proposals /> : null}
        {nav.tab === "sponsorluk" ? <Sponsorship /> : null}
        {nav.tab === "ayarlar" ? <Settings /> : null}

        <StepSheet step={step} onClose={onCloseStep} />
        <LeadSheet lead={lead} stepId={toolStep && (toolStep.tool === "leads" || toolStep.tool === "suppliers") ? toolStep.id : null} onClose={onCloseLead} />
        <ImportStepsSheet visible={importSteps} onClose={() => setImportSteps(false)} />
        <ImportLeadsSheet visible={importLeads} onClose={() => setImportLeads(false)} kind="customer" />
        <DirectoryImportSheet visible={directory} onClose={() => setDirectory(false)} kind="customer" />
      </AdminScreen>

      {bulk ? (
        <BulkBar {...bulk} />
      ) : (
        <PillTabBar<string>
          app="projeler"
          left={left}
          right={right}
          value={barValue}
          onSelect={(key) => {
            if (key === "menu") setMenuOpen(true);
            else nav.go(key as ProjectTab);
          }}
          onAdd={onAdd}
          addLabel={TAB_DEFAULT_ADD[nav.tab] ? `Ekle: ${ADD_KINDS.find((k) => k.key === TAB_DEFAULT_ADD[nav.tab])?.label}` : "Ekle"}
        />
      )}

      <DetailMenu
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        title={p.name}
        current={nav.tab}
        counts={counts}
        alerts={alerts}
        onSelect={(tab) => {
          setMenuOpen(false);
          nav.go(tab);
        }}
        actions={actions}
      />
      <QuickAdd chooser={chooser} kind={addKind} onKind={(k) => { setAddKind(k); if (k) setChooser(false); }} onClose={() => setChooser(false)} onRoute={route} />
    </View>
  );
}

/** Proje içi portföy (o projenin kayıtları). */
function ProjectPortfolio() {
  const { data, ops, canEdit, settings, notify } = useProject();
  return (
    <PortfolioList
      items={data.portfolio}
      categories={settings.portfolio_categories}
      canEdit={canEdit}
      canAdd={canEdit}
      title={`${data.item.name} - portfoy`}
      onAdd={async (body) => {
        const item = await ops.addPortfolio(body);
        if (!item) throw new Error("Portföy kaydı eklenemedi.");
        notify("Portföye eklendi.");
      }}
      onSave={async (pid, body) => {
        const item = await ops.savePortfolio(pid, body);
        if (!item) throw new Error("Portföy kaydı güncellenemedi.");
        notify("Portföy kaydı güncellendi.");
      }}
      onRemove={async (pid) => {
        if (await ops.removePortfolio(pid)) notify("Portföy kaydı silindi.");
      }}
    />
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  head: { gap: space.sm },
  headRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: space.xs },
  progress: { ...type.tableNumStrong, color: colors.textPrimary },
  progressSub: { ...type.caption, color: colors.textTertiary },
  banner: { flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.brandDim, borderWidth: hairline, borderColor: colors.brandBorder },
  bannerTitle: { ...type.label, color: colors.textPrimary },
  bannerSub: { ...type.caption, color: colors.textSecondary },
});
