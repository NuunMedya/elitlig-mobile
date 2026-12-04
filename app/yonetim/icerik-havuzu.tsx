/**
 * İÇERİK HAVUZU = TASARIM STÜDYOSU (mobil) — web /icerik-havuzu ile aynı yapı.
 *
 * ÜÇ SEKME:
 *   TASARLA    içerik türleri (stüdyo galerisinin künyesi): kategori çipleri,
 *              arama. "Mobilde" rozetli türler telefonda üretilir:
 *                şablon seç → veri bağla (maç seç / seçili lig ve sezon) →
 *                yazı ekle → önizle → 1080 px PNG kaydet / paylaş.
 *              Diğer türler (ve aynı türün tam düzenlemesi) web'deki İçerik
 *              Stüdyosu'nda açılır.
 *   PROJELER   ekibin Tasarım Stüdyosu projeleri (sunucu): web stüdyosunda
 *              aç, bağlantıyı paylaş / kopyala.
 *   KLASÖRLER  eski İçerik Havuzu'nun ortak klasörleri ve hazır içerikleri
 *              (silinmedi). Hazır içerik web stüdyosunda kayıtlı seçimleriyle
 *              açılır. Yeni hazır içerik eklenmez (web'de de eklenmiyor);
 *              yeniden adlandırma, taşıma, kopyalama ve silme sürer.
 *
 * NEDEN MOBİLDE YERLİ ÜRETİM: web stüdyosu bir tuval (canvas) sahne motorudur
 * ve fare / geniş ekran için yapılmıştır; WebView içinde dar ekranda hem
 * yavaş hem kırılgandır, PNG'yi uygulamaya geri vermek de ayrı bir köprü
 * ister. Uygulamada ise maç, lig ve haftanın enleri sayfalarının kullandığı
 * yerli bir paylaşım stüdyosu (components/share) zaten var: aynı veriyle
 * 1080 px PNG çizip cihazın paylaşım menüsüne verir. İçerik havuzu bu motoru
 * kullanır; ileri düzenleme için web stüdyosuna bağlantı verir.
 */

import * as Clipboard from "expo-clipboard";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { Share, StyleSheet, Text, View } from "react-native";

import {
  ActionSheet,
  AdminList,
  AdminScreen,
  confirmAction,
  FormSheet,
  useAdminMutation,
  type FieldDef,
  type FilterOption,
  type SheetAction,
} from "@/components/admin";
import { FolderCard, PresetCard, ProjectCard, TemplateCard } from "@/components/admin/broadcast/PoolParts";
import { PoolMatchShare, usePoolMatches } from "@/components/admin/broadcast/PoolMatchShare";
import { CountTiles } from "@/components/admin/system/SysKit";
import { LeagueShare, type LeagueShareTab } from "@/components/share/LeagueShare";
import { Button, MatchCard, SegmentedControl, useToast } from "@/components/ui";
import { useTeamLogos } from "@/hooks/useTeamLogos";
import { hasAnyPermission } from "@/lib/admin/access";
import { formatDate } from "@/lib/admin/format";
import {
  CONTENT_TEMPLATES,
  copyContentPreset,
  deleteContentFolder,
  deleteContentPreset,
  getContentLibrary,
  getStudioProjects,
  studioProjectWebUrl,
  studioWebUrl,
  TEMPLATE_CATEGORY_LABELS,
  TEMPLATE_CATEGORY_ORDER,
  templateById,
  templateWebUrl,
  updateContentFolder,
  updateContentPreset,
  type ContentFolder,
  type ContentPreset,
  type ContentTemplate,
  type NativeKind,
  type StudioProject,
  type TemplateCategory,
} from "@/lib/api/admin/contentPool";
import { openLink } from "@/lib/links";
import type { ApiMatch } from "@/lib/types";
import { useAuth } from "@/providers/AuthProvider";
import { colors, radius, space, textScale, type } from "@/theme";

type Tab = "tasarla" | "projeler" | "klasorler";

type Form = { kind: "folder"; folder: ContentFolder } | { kind: "rename"; preset: ContentPreset } | { kind: "move" | "copy"; preset: ContentPreset };

const fold = (text: string) => text.toLocaleLowerCase("tr-TR");

/** Lig paylaşımına giden türler. */
const LEAGUE_TAB: Partial<Record<NativeKind, LeagueShareTab>> = { standings: "puan", players: "oyuncular", fixtures: "fikstur" };
/** Kendi ekranında paylaşım stüdyosu olan türler. */
const SCREEN_ROUTE: Partial<Record<NativeKind, "/haftanin-enleri" | "/oyuncu-karsilastir" | "/h2h">> = {
  weekly: "/haftanin-enleri",
  "player-compare": "/oyuncu-karsilastir",
  "team-compare": "/h2h",
};

export default function ContentPoolScreen() {
  const auth = useAuth();
  const toast = useToast();
  const router = useRouter();
  const teams = useTeamLogos();
  const canSeeLibrary = hasAnyPermission(auth.user, ["content.library.view", "content.library.manage"]);
  const canManage = hasAnyPermission(auth.user, ["content.library.manage"]);

  const [tab, setTab] = useState<Tab>("tasarla");
  const [category, setCategory] = useState<TemplateCategory | "">("");
  const [q, setQ] = useState("");
  const [projectFilter, setProjectFilter] = useState<"" | "mine">("");
  const [projectQ, setProjectQ] = useState("");
  const [folderId, setFolderId] = useState<number | null>(null);
  const [menu, setMenu] = useState<{ title: string; actions: SheetAction[] } | null>(null);
  const [form, setForm] = useState<Form | null>(null);

  /* Mobil üretim akışı */
  const [picking, setPicking] = useState<ContentTemplate | null>(null);
  const [matchQ, setMatchQ] = useState("");
  const [matchId, setMatchId] = useState<number | null>(null);
  const [leagueTab, setLeagueTab] = useState<LeagueShareTab | null>(null);

  const library = useQuery({ queryKey: ["admin", "contentPool", "library"], queryFn: getContentLibrary, enabled: canSeeLibrary && tab === "klasorler" });
  const folders = useMemo(() => library.data ?? [], [library.data]);
  const folder = folders.find((f) => f.id === folderId) ?? null;
  const editableFolders = folders.filter((f) => f.canEdit);

  const projects = useQuery({
    queryKey: ["admin", "studio", "projects", projectFilter],
    queryFn: () => getStudioProjects(projectFilter === "mine"),
    enabled: tab === "projeler",
  });

  const pool = usePoolMatches(picking != null);
  const scopeReady = pool.scope.ready;

  /* ───────────── paylaşım ───────────── */

  const share = (title: string, url: string) => void Share.share({ message: `${title}\n${url}`, url });
  const copy = async (url: string) => {
    await Clipboard.setStringAsync(url);
    toast.show({ message: "Bağlantı kopyalandı.", tone: "success" });
  };
  const linkActions = (title: string, url: string, openLabel = "Web stüdyosunda aç", hint?: string): SheetAction[] => [
    { label: openLabel, hint, icon: "open-outline", onPress: () => void openLink(url) },
    { label: "Bağlantıyı paylaş", icon: "share-social-outline", onPress: () => share(title, url) },
    { label: "Bağlantıyı kopyala", icon: "copy-outline", onPress: () => void copy(url) },
  ];

  /* ───────────── mobil üretim ───────────── */

  const startNative = (t: ContentTemplate) => {
    if (!t.native) return;
    const route = SCREEN_ROUTE[t.native];
    if (route) {
      router.push(route);
      return;
    }
    if (!scopeReady) {
      toast.show({ message: "Önce uygulamada il, lig ve sezon seç; tasarım o ligin verisiyle dolar.", tone: "warn" });
      return;
    }
    const lt = LEAGUE_TAB[t.native];
    if (lt) {
      setLeagueTab(lt);
      return;
    }
    setMatchQ("");
    setPicking(t);
  };

  const nativeHint = (t: ContentTemplate) =>
    t.native === "match"
      ? "Maçı seç; maç günü ya da maç sonucu tasarımları hazırlanır"
      : t.native && SCREEN_ROUTE[t.native]
        ? "İlgili ekranın paylaşım stüdyosu açılır"
        : "Seçili lig ve sezonun verisiyle";

  /* ───────────── mutasyonlar (eski klasörler) ───────────── */

  const inv = { invalidate: [["admin", "contentPool"]] as unknown[][] };
  const saveFolder = useAdminMutation((v: { id: number; name: string; description: string }) => updateContentFolder(v.id, { name: v.name, description: v.description }), {
    ...inv,
    success: "Klasör güncellendi.",
    silentError: true,
  });
  const removeFolder = useAdminMutation((f: ContentFolder) => deleteContentFolder(f.id), {
    ...inv,
    success: "Klasör silindi.",
    onSuccess: () => setFolderId(null),
  });
  const renamePreset = useAdminMutation((v: { id: number; title: string }) => updateContentPreset(v.id, { title: v.title }), {
    ...inv,
    success: "İçerik adı güncellendi.",
    silentError: true,
  });
  const movePreset = useAdminMutation((v: { preset: ContentPreset; target: number }) => updateContentPreset(v.preset.id, { folderId: v.target }), {
    ...inv,
    success: (_r, v) => `“${v.preset.title}” ${folders.find((f) => f.id === v.target)?.name ?? "klasöre"} klasörüne taşındı.`,
    silentError: true,
  });
  const copyPreset = useAdminMutation((v: { preset: ContentPreset; target: number }) => copyContentPreset(v.preset, v.target), {
    ...inv,
    success: (_r, v) => `“${v.preset.title}” ${folders.find((f) => f.id === v.target)?.name ?? "klasöre"} klasörüne kopyalandı.`,
    silentError: true,
  });
  const removePreset = useAdminMutation((p: ContentPreset) => deleteContentPreset(p.id), { ...inv, success: "İçerik silindi." });

  /* ───────────── menüler ───────────── */

  const templateMenu = (t: ContentTemplate) =>
    setMenu({
      title: t.name,
      actions: [
        { label: "Telefonda hazırla", hint: nativeHint(t), icon: "phone-portrait-outline", hidden: !t.native, onPress: () => startNative(t) },
        ...linkActions(t.name, templateWebUrl(t.id), "Web stüdyosunda aç", t.native ? "Bütün katmanlar ve yazılar düzenlenebilir" : "Önizle, düzenle ve PNG olarak indir"),
      ],
    });

  const projectMenu = (p: StudioProject) => setMenu({ title: p.name, actions: linkActions(p.name, studioProjectWebUrl(p.id)) });

  const presetMenu = (p: ContentPreset, owner: ContentFolder) => {
    const name = templateById(p.templateId)?.name ?? p.templateId;
    const url = templateWebUrl(p.templateId, p.id);
    const editable = canManage && owner.canEdit;
    setMenu({
      title: p.title,
      actions: [
        ...linkActions(p.title, url, "Web stüdyosunda aç", `${name} · kayıtlı seçimlerle`),
        { label: "Yeniden adlandır", icon: "create-outline", hidden: !editable, onPress: () => setForm({ kind: "rename", preset: p }) },
        {
          label: "Başka klasöre taşı",
          icon: "swap-horizontal-outline",
          hidden: !editable || !editableFolders.some((f) => f.id !== p.folderId),
          onPress: () => setForm({ kind: "move", preset: p }),
        },
        { label: "Klasöre kopyala", icon: "copy-outline", hidden: !canManage || !editableFolders.length, onPress: () => setForm({ kind: "copy", preset: p }) },
        {
          label: "Sil",
          icon: "trash-outline",
          danger: true,
          hidden: !editable,
          onPress: async () => {
            if (await confirmAction({ title: "İçerik silinsin mi?", message: `“${p.title}” silinecek.`, confirmLabel: "Sil", destructive: true })) removePreset.mutate(p);
          },
        },
      ],
    });
  };

  const folderMenu = (f: ContentFolder) =>
    setMenu({
      title: f.name,
      actions: [
        { label: "Yeniden adlandır", icon: "create-outline", hidden: !canManage || !f.canEdit, onPress: () => setForm({ kind: "folder", folder: f }) },
        {
          label: "Klasörü sil",
          icon: "trash-outline",
          danger: true,
          hidden: !canManage || !f.canEdit,
          onPress: async () => {
            const count = f.presets.length;
            const ok = await confirmAction({
              title: "Klasör silinsin mi?",
              message: count ? `“${f.name}” klasörü ve içindeki ${count} içerik silinecek. Bu işlem geri alınamaz.` : `“${f.name}” klasörü silinecek.`,
              confirmLabel: "Sil",
              destructive: true,
            });
            if (ok) removeFolder.mutate(f);
          },
        },
      ],
    });

  /* ───────────── listeler ───────────── */

  const templates = useMemo(() => {
    const needle = fold(q);
    return CONTENT_TEMPLATES.filter((t) => (!category || t.category === category) && (!needle || fold(`${t.name} ${t.description}`).includes(needle)));
  }, [category, q]);

  const categoryFilters: FilterOption[] = [
    { key: "", label: "Tümü", count: CONTENT_TEMPLATES.length },
    ...TEMPLATE_CATEGORY_ORDER.map((key) => ({
      key,
      label: TEMPLATE_CATEGORY_LABELS[key],
      count: CONTENT_TEMPLATES.filter((t) => t.category === key).length,
    })),
  ];

  const projectList = useMemo(() => {
    const needle = fold(projectQ);
    return (projects.data ?? []).filter((p) => !needle || fold(`${p.name} ${p.folder} ${p.city} ${p.ownerName ?? ""}`).includes(needle));
  }, [projectQ, projects.data]);

  const matchList = useMemo(() => {
    const needle = fold(matchQ);
    return pool.matches.filter((m) => !needle || fold(`${m.first_team_name} ${m.second_team_name} ${m.match_field ?? ""}`).includes(needle));
  }, [matchQ, pool.matches]);

  const nativeCount = CONTENT_TEMPLATES.filter((t) => t.native).length;

  const tabs = (
    <View style={styles.tabs}>
      <SegmentedControl<Tab>
        items={[
          { key: "tasarla", label: "Tasarla" },
          { key: "projeler", label: "Projeler" },
          ...(canSeeLibrary ? [{ key: "klasorler" as Tab, label: "Klasörler" }] : []),
        ]}
        value={tab}
        onChange={(next) => {
          setTab(next);
          setFolderId(null);
          setPicking(null);
        }}
        size="sm"
      />
    </View>
  );

  /* ───────────── formlar ───────────── */

  const folderOptions = (exclude?: number) => editableFolders.filter((f) => f.id !== exclude).map((f) => ({ value: f.id, label: f.name }));
  const formFields: FieldDef[] =
    form?.kind === "folder"
      ? [
          { key: "name", label: "Klasör adı", kind: "text", required: true, maxLength: 120 },
          { key: "description", label: "Açıklama", kind: "multiline", maxLength: 500 },
        ]
      : form?.kind === "rename"
        ? [{ key: "title", label: "Başlık", kind: "text", required: true, maxLength: 160 }]
        : form?.kind === "move" || form?.kind === "copy"
          ? [{ key: "target", label: form.kind === "move" ? "Taşınacak klasör" : "Kopyalanacak klasör", kind: "select", required: true, options: folderOptions(form.kind === "move" ? form.preset.folderId : undefined) }]
          : [];

  const formInitial = form?.kind === "folder" ? { name: form.folder.name, description: form.folder.description ?? "" } : form?.kind === "rename" ? { title: form.preset.title } : {};
  const formTitle = form?.kind === "folder" ? "Klasörü düzenle" : form?.kind === "rename" ? "Yeniden adlandır" : form?.kind === "move" ? "Başka klasöre taşı" : "Klasöre kopyala";

  const submitForm = async (v: Record<string, unknown>) => {
    if (!form) return;
    if (form.kind === "folder") return saveFolder.mutateAsync({ id: form.folder.id, name: String(v.name).trim(), description: String(v.description ?? "").trim() });
    if (form.kind === "rename") return renamePreset.mutateAsync({ id: form.preset.id, title: String(v.title).trim() });
    const payload = { preset: form.preset, target: Number(v.target) };
    return form.kind === "move" ? movePreset.mutateAsync(payload) : copyPreset.mutateAsync(payload);
  };

  /* ───────────── çizim ───────────── */

  const renderBody = () => {
    if (tab === "tasarla" && picking) {
      return (
        <AdminList<ApiMatch>
          data={matchList}
          loading={pool.isLoading}
          error={pool.error}
          onRetry={pool.refetch}
          refreshing={pool.isRefetching}
          onRefresh={pool.refetch}
          search={matchQ}
          onSearch={setMatchQ}
          searchPlaceholder="Takım ya da saha ara"
          extraHeader={
            <View style={styles.folderHead}>
              <Button label="Türler" icon="chevron-back" variant="ghost" size="sm" onPress={() => setPicking(null)} />
              <View style={styles.folderTitle}>
                <Text style={styles.title} numberOfLines={1} {...textScale.dense}>
                  {picking.name}: maçı seç
                </Text>
                <Text style={styles.meta} numberOfLines={2} {...textScale.dense}>
                  {[pool.scope.leagueLabel, pool.scope.seasonLabel].filter(Boolean).join(" · ")} · oynanmamış maçta Maç Günü, bitmiş maçta Maç Sonucu tasarımları
                </Text>
              </View>
            </View>
          }
          summary={pool.data ? `${matchList.length} maç · bugüne en yakın olan üstte` : null}
          keyExtractor={(m) => String(m.id)}
          emptyIcon="football-outline"
          emptyTitle="Maç bulunamadı"
          emptyBody={matchQ ? `“${matchQ}” için eşleşen maç yok.` : "Bu lig ve sezonda maç yok."}
          renderItem={({ item }) => (
            <MatchCard
              match={item}
              variant="compact"
              showDate
              homeLogo={teams.logoFor(item.home_team_id, item.first_team_name)}
              awayLogo={teams.logoFor(item.away_team_id, item.second_team_name)}
              onPress={() => setMatchId(item.id)}
            />
          )}
        />
      );
    }

    if (tab === "tasarla") {
      return (
        <AdminList<ContentTemplate>
          data={templates}
          search={q}
          onSearch={setQ}
          searchPlaceholder="İçerik türü ara"
          filters={categoryFilters}
          filter={category}
          onFilter={(key) => setCategory(key as TemplateCategory | "")}
          summary={`${templates.length} içerik türü · “Mobilde” rozetliler telefonda hazırlanıp paylaşılır, hepsi web'deki İçerik Stüdyosu'nda düzenlenir`}
          keyExtractor={(t) => t.id}
          emptyIcon="images-outline"
          emptyTitle="Sonuç bulunamadı"
          emptyBody={q ? `“${q}” için eşleşen içerik türü yok.` : undefined}
          extraHeader={
            <View style={styles.headerStack}>
              <CountTiles
                items={[
                  { key: "all", label: "İçerik türü", value: CONTENT_TEMPLATES.length, icon: "images-outline", tone: "brand" },
                  { key: "native", label: "Mobilde", value: nativeCount, icon: "phone-portrait-outline", tone: "accent" },
                  { key: "featured", label: "Öne çıkan", value: CONTENT_TEMPLATES.filter((t) => t.featured).length, icon: "sparkles-outline", tone: "warn" },
                ]}
              />
              <Button label="İçerik Stüdyosu'nu web'de aç" icon="open-outline" variant="secondary" size="sm" fullWidth onPress={() => void openLink(studioWebUrl())} />
            </View>
          }
          renderItem={({ item }) => <TemplateCard item={item} onPress={() => templateMenu(item)} />}
        />
      );
    }

    if (tab === "projeler") {
      return (
        <AdminList<StudioProject>
          data={projectList}
          loading={projects.isLoading}
          error={projects.error}
          onRetry={projects.refetch}
          refreshing={projects.isRefetching}
          onRefresh={projects.refetch}
          search={projectQ}
          onSearch={setProjectQ}
          searchPlaceholder="Proje, klasör ya da kişi ara"
          filters={[
            { key: "", label: "Ekibin projeleri" },
            { key: "mine", label: "Benimkiler" },
          ]}
          filter={projectFilter}
          onFilter={(key) => setProjectFilter(key === "mine" ? "mine" : "")}
          summary={projects.data ? `${projectList.length} proje · web'deki İçerik Stüdyosu'nda açılır` : null}
          keyExtractor={(p) => String(p.id)}
          emptyIcon="albums-outline"
          emptyTitle={projectQ ? "Sonuç bulunamadı" : "Henüz proje yok"}
          emptyBody={projectQ ? `“${projectQ}” için eşleşen proje yok.` : "İçerik Stüdyosu'nda kaydedilen tasarımlar burada listelenir."}
          renderItem={({ item }) => (
            <ProjectCard
              item={item}
              meta={[[item.city, item.folder].filter(Boolean).join(" / "), item.ownerName, item.updatedAt ? formatDate(item.updatedAt) : null].filter(Boolean).join(" · ") || null}
              onPress={() => projectMenu(item)}
            />
          )}
        />
      );
    }

    if (folder) {
      return (
        <AdminList<ContentPreset>
          data={folder.presets}
          loading={library.isLoading}
          error={library.error}
          onRetry={library.refetch}
          refreshing={library.isRefetching}
          onRefresh={library.refetch}
          extraHeader={
            <View style={styles.folderHead}>
              <Button label="Klasörler" icon="chevron-back" variant="ghost" size="sm" onPress={() => setFolderId(null)} />
              <View style={styles.folderTitle}>
                <Text style={styles.title} numberOfLines={1} {...textScale.dense}>
                  {folder.name}
                </Text>
                <Text style={styles.meta} numberOfLines={2} {...textScale.dense}>
                  {[folder.description, folder.canEdit ? "Düzenleyebilirsin" : `Sahibi: ${folder.ownerName || "başka bir yönetici"}`].filter(Boolean).join(" · ")}
                </Text>
              </View>
              {canManage && folder.canEdit ? <Button label="İşlemler" icon="ellipsis-horizontal" variant="secondary" size="sm" onPress={() => folderMenu(folder)} /> : null}
            </View>
          }
          summary={`${folder.presets.length} içerik · web stüdyosunda kayıtlı seçimleriyle açılır`}
          keyExtractor={(p) => String(p.id)}
          emptyIcon="albums-outline"
          emptyTitle="Klasör boş"
          renderItem={({ item }) => (
            <PresetCard
              item={item}
              meta={[item.updatedAt ? formatDate(item.updatedAt) : null, item.updatedByName].filter(Boolean).join(" · ") || null}
              onPress={() => presetMenu(item, folder)}
            />
          )}
        />
      );
    }

    return (
      <AdminList<ContentFolder>
        data={folders}
        loading={library.isLoading}
        error={library.error}
        onRetry={library.refetch}
        refreshing={library.isRefetching}
        onRefresh={library.refetch}
        summary={library.data ? `${folders.length} klasör · eski İçerik Havuzu'nda kaydedilen hazır içerikler` : null}
        keyExtractor={(f) => String(f.id)}
        emptyIcon="folder-open-outline"
        emptyTitle="Klasör yok"
        emptyBody="Yeni tasarımlar Projeler sekmesinde, İçerik Stüdyosu projeleri olarak tutulur."
        renderItem={({ item }) => <FolderCard item={item} onPress={() => setFolderId(item.id)} onLongPress={canManage && item.canEdit ? () => folderMenu(item) : undefined} />}
      />
    );
  };

  return (
    <AdminScreen title="İçerik havuzu" subtitle="Tasarım Stüdyosu · sosyal medya görselleri" permission={["content.pool"]} scroll={false} bottom={tabs}>
      {renderBody()}

      <ActionSheet visible={menu != null} onClose={() => setMenu(null)} title={menu?.title} actions={menu?.actions ?? []} />

      <FormSheet visible={form != null} onClose={() => setForm(null)} title={formTitle} fields={formFields} initial={formInitial} snap={form?.kind === "folder" ? "half" : "content"} onSubmit={submitForm} />

      <PoolMatchShare matchId={matchId} onClose={() => setMatchId(null)} />
      {leagueTab ? <LeagueShare visible tab={leagueTab} onClose={() => setLeagueTab(null)} editableText /> : null}
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  tabs: { paddingHorizontal: space.lg, paddingBottom: space.sm },
  headerStack: { gap: space.sm },
  folderHead: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.brandDim },
  folderTitle: { flex: 1, minWidth: 160, gap: 2 },
  title: { ...type.h3, color: colors.textPrimary },
  meta: { ...type.caption, color: colors.textTertiary },
});
