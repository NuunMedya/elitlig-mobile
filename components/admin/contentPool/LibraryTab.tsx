/**
 * KAYITLAR — ekibin stüdyo projeleri ve ortak klasörlerdeki hazır içerikler.
 * Karta dokununca uygulama içi stüdyoda açılır; bağlantı paylaşma, taşıma,
 * kopyalama, yeniden adlandırma ve silme sağdaki üç noktadadır.
 */

import * as Clipboard from "expo-clipboard";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { Share, StyleSheet, Text, View } from "react-native";

import { ActionSheet, AdminList, confirmAction, FormSheet, useAdminMutation, type FieldDef, type SheetAction } from "@/components/admin";
import { FolderCard, PresetCard, ProjectCard } from "@/components/admin/broadcast/PoolParts";
import { Button, SegmentedControl, useToast } from "@/components/ui";
import { hasAnyPermission } from "@/lib/admin/access";
import { formatDate } from "@/lib/admin/format";
import {
  copyContentPreset,
  deleteContentFolder,
  deleteContentPreset,
  getContentLibrary,
  getStudioProjects,
  studioProjectWebUrl,
  templateById,
  templateWebUrl,
  updateContentFolder,
  updateContentPreset,
  type ContentFolder,
  type ContentPreset,
  type StudioProject,
} from "@/lib/api/admin/contentPool";
import { useAuth } from "@/providers/AuthProvider";
import { colors, layout, radius, space, textScale, type } from "@/theme";

import { studioRoute } from "./poolJobs";

type Form = { kind: "folder"; folder: ContentFolder } | { kind: "rename"; preset: ContentPreset } | { kind: "move" | "copy"; preset: ContentPreset };
type Section = "projeler" | "klasorler";

const fold = (text: string) => text.toLocaleLowerCase("tr-TR");

export function LibraryTab({ initialSection = "projeler" }: { initialSection?: Section }) {
  const auth = useAuth();
  const toast = useToast();
  const router = useRouter();
  const canSeeLibrary = hasAnyPermission(auth.user, ["content.library.view", "content.library.manage"]);
  const canManage = hasAnyPermission(auth.user, ["content.library.manage"]);

  const [section, setSection] = useState<Section>(initialSection);
  const [projectFilter, setProjectFilter] = useState<"" | "mine">("");
  const [projectQ, setProjectQ] = useState("");
  const [folderId, setFolderId] = useState<number | null>(null);
  const [menu, setMenu] = useState<{ title: string; actions: SheetAction[] } | null>(null);
  const [form, setForm] = useState<Form | null>(null);

  const library = useQuery({ queryKey: ["admin", "contentPool", "library"], queryFn: getContentLibrary, enabled: canSeeLibrary && section === "klasorler" });
  const folders = useMemo(() => library.data ?? [], [library.data]);
  const folder = folders.find((f) => f.id === folderId) ?? null;
  const editableFolders = folders.filter((f) => f.canEdit);
  const projects = useQuery({
    queryKey: ["admin", "studio", "projects", projectFilter],
    queryFn: () => getStudioProjects(projectFilter === "mine"),
    enabled: section === "projeler",
  });

  const openPreset = (p: ContentPreset) => router.push(studioRoute({ sablon: p.templateId, hazir: p.id }) as never);

  const copy = async (url: string) => {
    await Clipboard.setStringAsync(url);
    toast.show({ message: "Bağlantı kopyalandı.", tone: "success" });
  };
  const linkActions = (title: string, url: string): SheetAction[] => [
    { label: "Bağlantıyı paylaş", icon: "share-social-outline", onPress: () => void Share.share({ message: `${title}\n${url}`, url }) },
    { label: "Bağlantıyı kopyala", icon: "copy-outline", onPress: () => void copy(url) },
  ];

  /* ───────────── mutasyonlar ───────────── */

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

  const projectMenu = (p: StudioProject) => setMenu({ title: p.name, actions: linkActions(p.name, studioProjectWebUrl(p.id)) });

  const presetMenu = (p: ContentPreset, owner: ContentFolder) => {
    const name = templateById(p.templateId)?.name ?? p.templateId;
    const url = templateWebUrl(p.templateId, p.id);
    const editable = canManage && owner.canEdit;
    setMenu({
      title: p.title,
      actions: [
        { label: "Stüdyoda aç", hint: `${name} · kayıtlı seçimlerle`, icon: "color-wand-outline", onPress: () => openPreset(p) },
        ...linkActions(p.title, url),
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

  const projectList = useMemo(() => {
    const needle = fold(projectQ);
    return (projects.data ?? []).filter((p) => !needle || fold(`${p.name} ${p.folder} ${p.city} ${p.ownerName ?? ""}`).includes(needle));
  }, [projectQ, projects.data]);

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

  const switcher =
    canSeeLibrary && !folder ? (
      <View style={styles.switcher}>
        <SegmentedControl<Section>
          items={[
            { key: "projeler", label: "Projeler" },
            { key: "klasorler", label: "Klasörler" },
          ]}
          value={section}
          onChange={setSection}
          size="sm"
        />
      </View>
    ) : null;

  const renderBody = () => {
    if (section === "projeler") {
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
          summary={projects.data ? `${projectList.length} proje` : null}
          keyExtractor={(p) => String(p.id)}
          emptyIcon="albums-outline"
          emptyTitle={projectQ ? "Sonuç bulunamadı" : "Henüz proje yok"}
          emptyBody={projectQ ? `“${projectQ}” için eşleşen proje yok.` : "İçerik Stüdyosu'nda kaydedilen tasarımlar burada listelenir."}
          renderItem={({ item }) => (
            <ProjectCard
              item={item}
              meta={[[item.city, item.folder].filter(Boolean).join(" / "), item.ownerName, item.updatedAt ? formatDate(item.updatedAt) : null].filter(Boolean).join(" · ") || null}
              onPress={() => router.push(studioRoute({ project: item.id }) as never)}
              onMore={() => projectMenu(item)}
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
          summary={`${folder.presets.length} içerik`}
          keyExtractor={(p) => String(p.id)}
          emptyIcon="albums-outline"
          emptyTitle="Klasör boş"
          renderItem={({ item }) => (
            <PresetCard
              item={item}
              meta={[item.updatedAt ? formatDate(item.updatedAt) : null, item.updatedByName].filter(Boolean).join(" · ") || null}
              onPress={() => openPreset(item)}
              onMore={() => presetMenu(item, folder)}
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
        summary={library.data ? `${folders.length} klasör` : null}
        keyExtractor={(f) => String(f.id)}
        emptyIcon="folder-open-outline"
        emptyTitle="Klasör yok"
        emptyBody="Yeni tasarımlar Projeler bölümünde tutulur."
        renderItem={({ item }) => <FolderCard item={item} onPress={() => setFolderId(item.id)} onLongPress={canManage && item.canEdit ? () => folderMenu(item) : undefined} />}
      />
    );
  };

  return (
    <>
      {switcher}
      <View style={styles.body}>{renderBody()}</View>
      <ActionSheet visible={menu != null} onClose={() => setMenu(null)} title={menu?.title} actions={menu?.actions ?? []} />
      <FormSheet visible={form != null} onClose={() => setForm(null)} title={formTitle} fields={formFields} initial={formInitial} snap={form?.kind === "folder" ? "half" : "content"} onSubmit={submitForm} />
    </>
  );
}

const styles = StyleSheet.create({
  switcher: { paddingHorizontal: layout.screenPadding, paddingTop: space.sm },
  body: { flex: 1 },
  folderHead: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.brandDim },
  folderTitle: { flex: 1, minWidth: 160, gap: 2 },
  title: { ...type.h3, color: colors.textPrimary },
  meta: { ...type.caption, color: colors.textTertiary },
});
