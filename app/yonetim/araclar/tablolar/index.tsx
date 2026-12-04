/**
 * ARAÇLAR → TABLOLAR (web /yonetim/araclar/tablolar — Spreadsheets.js)
 *
 * Hesap tablosu dosyaları: şablondan ya da boş oluşturma, panodan (Excel /
 * CSV kopyası) içe aktarma, yıldızlama, yeniden adlandırma, kendi kopyamı
 * oluşturma, paylaşım (görüntüleyici / düzenleyici), CSV olarak paylaşma,
 * silme ve paylaşılanlardan ayrılma. Dosyaya dokununca düzenleyici açılır.
 *
 * Aracın alt menüsü: Tablolarım · Yıldızlı · Paylaşılan · Şablonlar. Yıldızlı
 * ve Paylaşılan istemci tarafında süzülür (sunucu tek liste döner). Uzun basma
 * ya da sağdaki menü düğmesi dosya işlemlerini açar.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import {
  ActionSheet,
  AdminList,
  AdminScreen,
  FormSheet,
  OptionSheet,
  RecordCard,
  confirmAction,
  useAdminMutation,
  type BadgeSpec,
} from "@/components/admin";
import { ToolFab } from "@/components/admin/tools/ToolApp";
import { ToolSectionBar, useToolSection, type ToolSectionDef } from "@/components/admin/tools/ToolSectionBar";
import { ShareSheet } from "@/components/admin/sheets/ShareSheet";
import { shareCsv } from "@/components/admin/sheets/shareFile";
import { Badge, BottomSheet, Touchable, useToast } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { formatDateTime } from "@/lib/admin/format";
import {
  TEMPLATES,
  addr,
  blankSheet,
  blockFromText,
  sheetToCsv,
  workbookFromCsv,
  type Cell,
  type SheetTemplate,
  type Workbook,
} from "@/lib/admin/sheetEngine";
import {
  createSheet,
  deleteSheet,
  getSheet,
  leaveSheet,
  listSheets,
  updateSheet,
  type SheetMeta,
  type SheetShare,
} from "@/lib/api/admin/sheets";
import { colors, hairline, layout, radius, space, textScale, type } from "@/theme";

type Row = { kind: "header"; key: string; label: string } | { kind: "sheet"; key: string; item: SheetMeta };

type Section = "mine" | "starred" | "shared" | "templates";

const fileBase = (title: string) => title.replace(/[\\/:*?"<>|]/g, "").trim() || "tablo";

export default function SheetsScreen() {
  const router = useRouter();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [picker, setPicker] = useState(false);
  const [menu, setMenu] = useState<SheetMeta | null>(null);
  const [renaming, setRenaming] = useState<SheetMeta | null>(null);
  const [sharing, setSharing] = useState<{ item: SheetMeta; shares: SheetShare[] } | null>(null);
  const [csvPick, setCsvPick] = useState<{ item: SheetMeta; book: Workbook } | null>(null);
  const [busy, setBusy] = useState(false);

  const query = useQuery({ queryKey: ["admin", "sheets", "list"], queryFn: listSheets });
  const items = useMemo(() => query.data?.items ?? [], [query.data]);

  const isMine = (i: SheetMeta) => (i.access || "owner") === "owner";
  const counts = useMemo(
    () => ({
      mine: items.filter(isMine).length,
      starred: items.filter((i) => i.starred).length,
      shared: items.filter((i) => !isMine(i)).length,
    }),
    [items]
  );
  const sections: ToolSectionDef<Section>[] = [
    { key: "mine", label: "Tablolarım", icon: "grid-outline", badge: counts.mine },
    { key: "starred", label: "Yıldızlı", icon: "star-outline", badge: counts.starred },
    { key: "shared", label: "Paylaşılan", icon: "people-outline", badge: counts.shared },
    { key: "templates", label: "Şablonlar", icon: "albums-outline" },
  ];
  const [section, setSection] = useToolSection(sections, { storageKey: "sheets.section", fallback: "mine" });

  const rows = useMemo<Row[]>(() => {
    const needle = q.trim().toLocaleLowerCase("tr-TR");
    const inSection = items.filter((i) => (section === "starred" ? i.starred : section === "shared" ? !isMine(i) : isMine(i)));
    const found = inSection.filter(
      (i) => !needle || i.title.toLocaleLowerCase("tr-TR").includes(needle) || (i.owner?.name || "").toLocaleLowerCase("tr-TR").includes(needle)
    );
    return found.map((item) => ({ kind: "sheet" as const, key: `s${item.id}`, item }));
  }, [items, q, section]);

  const invalidate = [["admin", "sheets"]];

  const create = async (title: string, data: Workbook) => {
    setBusy(true);
    try {
      const { item } = await createSheet(title, data);
      setPicker(false);
      void query.refetch();
      router.push(`/yonetim/araclar/tablolar/${item.id}` as never);
    } catch (error) {
      toast.show({ message: errorText(error, "Tablo oluşturulamadı."), tone: "danger" });
    } finally {
      setBusy(false);
    }
  };

  const fromTemplate = (tpl: SheetTemplate) => void create(tpl.key === "blank" ? "Adsız tablo" : tpl.name, tpl.build());

  /** Panodaki tablo (Excel'den kopya = sekme ayraçlı, ya da CSV metni) yeni dosya olur. */
  const fromClipboard = async () => {
    const text = await Clipboard.getStringAsync().catch(() => "");
    if (!text.trim()) {
      toast.show({ message: "Panoda içe aktarılacak tablo yok. Excel'den hücreleri kopyalayıp yeniden dene.", tone: "warn" });
      return;
    }
    const name = "İçe aktarılan tablo";
    if (text.includes("\t")) {
      const block = blockFromText(text);
      const cells: Record<string, Cell> = {};
      block.rows.slice(0, 1000).forEach((row, r) =>
        row.slice(0, 52).forEach((cell, c) => {
          if (cell.v !== "") cells[addr(c, r)] = { v: cell.v.startsWith("=") ? `'${cell.v}` : cell.v };
        })
      );
      const cols = Math.min(52, Math.max(26, ...block.rows.map((r) => r.length)));
      await create(name, { sheets: [{ ...blankSheet("Sayfa1"), rows: Math.min(1000, Math.max(100, block.rows.length + 20)), cols, cells }] });
    } else {
      await create(name, workbookFromCsv(text, "Sayfa1"));
    }
  };

  const star = useAdminMutation((item: SheetMeta) => updateSheet(item.id, { starred: !item.starred }), {
    success: (_r, item) => (item.starred ? "Yıldız kaldırıldı." : "Yıldızlandı."),
    invalidate,
  });
  const rename = useAdminMutation((v: { id: number; title: string }) => updateSheet(v.id, { title: v.title }), {
    success: "Dosya adı değişti.",
    invalidate,
  });
  const remove = useAdminMutation((item: SheetMeta) => deleteSheet(item.id), { success: "Tablo silindi.", invalidate });
  const leave = useAdminMutation((item: SheetMeta) => leaveSheet(item.id), { success: "Paylaşımdan ayrıldın.", invalidate });
  const duplicate = useAdminMutation(
    async (item: SheetMeta) => {
      const { item: full } = await getSheet(item.id);
      return createSheet(`${item.title} (kopya)`.slice(0, 120), full.data);
    },
    { success: "Kopyan oluşturuldu.", invalidate }
  );

  const openShare = async (item: SheetMeta) => {
    try {
      const { item: full } = await getSheet(item.id);
      setSharing({ item, shares: full.shares || [] });
    } catch (error) {
      toast.show({ message: errorText(error, "Paylaşım bilgisi alınamadı."), tone: "danger" });
    }
  };

  const exportCsv = async (item: SheetMeta, book?: Workbook, si?: number) => {
    try {
      const data = book ?? (await getSheet(item.id)).item.data;
      if (si == null && data.sheets.length > 1) {
        setCsvPick({ item, book: data });
        return;
      }
      const index = si ?? 0;
      await shareCsv(`${fileBase(item.title)} - ${data.sheets[index].name}`, sheetToCsv(data, index));
    } catch (error) {
      toast.show({ message: errorText(error, "CSV oluşturulamadı."), tone: "danger" });
    }
  };

  const askDelete = async (item: SheetMeta) => {
    if (await confirmAction({ title: "Tablo silinsin mi?", message: `"${item.title}" kalıcı olarak silinir.`, confirmLabel: "Sil", destructive: true })) remove.mutate(item);
  };
  const askLeave = async (item: SheetMeta) => {
    if (
      await confirmAction({
        title: "Paylaşımdan ayrıl",
        message: `"${item.title}" tablosuna erişimin kaldırılır. Sahibi seni yeniden ekleyebilir.`,
        confirmLabel: "Ayrıl",
        destructive: true,
      })
    )
      leave.mutate(item);
  };


  const templateList = (
    <View style={styles.templates}>
      <Text style={styles.intro} {...textScale.dense}>
        Boş bir tabloyla ya da hazır formüllü bir şablonla başla.
      </Text>
      {TEMPLATES.map((tpl) => (
        <Touchable key={tpl.key} onPress={() => fromTemplate(tpl)} disabled={busy} style={styles.template} accessibilityLabel={tpl.name}>
          <View style={styles.tplIcon}>
            <Ionicons name={tpl.icon} size={20} color={colors.brandAccent} />
          </View>
          <View style={styles.tplMain}>
            <Text style={styles.tplName} {...textScale.dense}>
              {tpl.name}
            </Text>
            <Text style={styles.tplDesc} {...textScale.dense}>
              {tpl.description}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
        </Touchable>
      ))}
      <Touchable onPress={() => void fromClipboard()} disabled={busy} style={styles.template} accessibilityLabel="Panodan içe aktar">
        <View style={styles.tplIcon}>
          <Ionicons name="clipboard-outline" size={20} color={colors.brandAccent} />
        </View>
        <View style={styles.tplMain}>
          <Text style={styles.tplName} {...textScale.dense}>
            Panodan içe aktar
          </Text>
          <Text style={styles.tplDesc} {...textScale.dense}>
            Excel / Google E-Tablolar'dan kopyalanan hücreler ya da CSV metni.
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
      </Touchable>
    </View>
  );

  const own = menu ? (menu.access || "owner") === "owner" : false;

  return (
    <AdminScreen
      app="tablolar"
      title="Tablolar"
      subtitle="Formüllü hesap tabloları"
      scroll={false}
      actions={[{ icon: "clipboard-outline", onPress: () => void fromClipboard(), accessibilityLabel: "Panodan içe aktar" }]}
      appTabs={<ToolSectionBar app="tablolar" sections={sections} value={section} onChange={setSection} />}
      overlay={
        section === "templates" ? null : <ToolFab app="tablolar" label="Yeni tablo" onPress={() => setPicker(true)} accessibilityLabel="Yeni tablo" />
      }
    >
      {section === "templates" ? (
        <ScrollView contentContainerStyle={styles.templatesPage} keyboardShouldPersistTaps="handled">
          {templateList}
        </ScrollView>
      ) : (
      <AdminList<Row>
        data={rows}
        loading={query.isLoading}
        error={query.error}
        onRetry={() => void query.refetch()}
        refreshing={query.isRefetching}
        onRefresh={() => void query.refetch()}
        search={q}
        onSearch={setQ}
        searchPlaceholder="Dosya ara"
        summary={rows.length ? `${rows.length} dosya` : null}
        emptyIcon={section === "starred" ? "star-outline" : section === "shared" ? "people-outline" : "grid-outline"}
        emptyTitle={q ? "Aramaya uyan dosya yok" : section === "starred" ? "Yıldızlı tablo yok" : section === "shared" ? "Paylaşılan tablo yok" : "Henüz tablo yok"}
        emptyBody={
          q
            ? undefined
            : section === "starred"
              ? "Sık kullandığın tabloları yıldızla; burada hep elinin altında olsun."
              : section === "shared"
                ? "Ekip arkadaşların bir tabloyu seninle paylaştığında burada görünür."
                : "Aidat, bütçe, puan durumu, katılım… Hazır formüllü bir şablonla başla."
        }
        emptyAction={q || section === "shared" ? undefined : section === "starred" ? { label: "Tablolarıma git", onPress: () => setSection("mine") } : { label: "Yeni tablo", onPress: () => setPicker(true) }}
        keyExtractor={(r) => r.key}
        renderItem={({ item }) =>
          item.kind === "header" ? (
            <Text style={styles.section} {...textScale.dense}>
              {item.label}
            </Text>
          ) : (
            <SheetCard
              item={item.item}
              onPress={() => router.push(`/yonetim/araclar/tablolar/${item.item.id}` as never)}
              onMenu={() => setMenu(item.item)}
              onStar={() => star.mutate(item.item)}
            />
          )
        }
      />
      )}

      <BottomSheet visible={picker} onClose={() => setPicker(false)} title="Yeni tablo">
        {templateList}
      </BottomSheet>

      <ActionSheet
        visible={menu != null}
        onClose={() => setMenu(null)}
        title={menu?.title}
        actions={[
          { label: "Aç", icon: "open-outline", onPress: () => menu && router.push(`/yonetim/araclar/tablolar/${menu.id}` as never) },
          {
            label: "Paylaş",
            icon: "person-add-outline",
            hint: menu?.share_count ? `${menu.share_count} kişiyle paylaşıldı` : undefined,
            onPress: () => menu && void openShare(menu),
            hidden: !own,
          },
          { label: "Yeniden adlandır", icon: "create-outline", onPress: () => setRenaming(menu), hidden: !own },
          { label: menu?.starred ? "Yıldızı kaldır" : "Yıldızla", icon: menu?.starred ? "star" : "star-outline", onPress: () => menu && star.mutate(menu), hidden: !own },
          { label: "CSV olarak paylaş", icon: "document-text-outline", onPress: () => menu && void exportCsv(menu) },
          { label: "Kendi kopyamı oluştur", icon: "copy-outline", onPress: () => menu && duplicate.mutate(menu) },
          own
            ? { label: "Sil", icon: "trash-outline", danger: true, onPress: () => menu && void askDelete(menu) }
            : { label: "Paylaşımdan ayrıl", icon: "exit-outline", danger: true, onPress: () => menu && void askLeave(menu) },
        ]}
      />

      <FormSheet
        visible={renaming != null}
        onClose={() => setRenaming(null)}
        title="Yeniden adlandır"
        fields={[{ key: "title", label: "Dosya adı", kind: "text", required: true, maxLength: 120 }]}
        initial={{ title: renaming?.title ?? "" }}
        onSubmit={(v) => (renaming ? rename.mutateAsync({ id: renaming.id, title: String(v.title).trim() }) : undefined)}
      />

      <OptionSheet<number>
        visible={csvPick != null}
        onClose={() => setCsvPick(null)}
        title="Hangi sayfa?"
        options={(csvPick?.book.sheets ?? []).map((s, i) => ({ value: i, label: s.name }))}
        onSelect={(v) => {
          const pick = csvPick;
          if (pick && typeof v === "number") setTimeout(() => void exportCsv(pick.item, pick.book, v), 250);
        }}
      />

      {sharing ? (
        <ShareSheet
          visible
          onClose={() => setSharing(null)}
          sheetId={sharing.item.id}
          title={sharing.item.title}
          initialShares={sharing.shares}
        />
      ) : null}
    </AdminScreen>
  );
}

const SheetCard = React.memo(function SheetCard({
  item,
  onPress,
  onMenu,
  onStar,
}: {
  item: SheetMeta;
  onPress: () => void;
  onMenu: () => void;
  onStar: () => void;
}) {
  const own = (item.access || "owner") === "owner";
  const badges: BadgeSpec[] = [
    ...(!own ? [{ label: item.access === "editor" ? "Düzenleyici" : "Görüntüleyici", tone: item.access === "editor" ? ("brand" as const) : ("neutral" as const), icon: item.access === "editor" ? ("create-outline" as const) : ("eye-outline" as const) }] : []),
    ...(own && item.share_count ? [{ label: `${item.share_count} kişiyle paylaşıldı`, tone: "info" as const, icon: "people-outline" as const }] : []),
  ];
  return (
    <Touchable feedback="card" onPress={onPress} onLongPress={onMenu} style={styles.card} accessibilityRole="button" accessibilityLabel={`${item.title}, ${item.sheet_count} sayfa, ${item.cell_count} dolu hücre`}>
      {/* Mini ızgara önizlemesi: tablo kimliği (dolu hücre oranıyla koyulaşır). */}
      <View style={styles.preview}>
        {Array.from({ length: 12 }, (_, i) => (
          <View key={i} style={[styles.previewCell, i < 3 ? styles.previewHead : i % 3 === 2 && i / 3 < Math.min(4, 1 + item.cell_count / 40) ? styles.previewSum : null]} />
        ))}
      </View>
      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={2} {...textScale.dense}>
          {item.title}
        </Text>
        <View style={styles.figures}>
          <Text style={styles.figure} {...textScale.badge}>
            <Text style={styles.figureNum}>{item.sheet_count}</Text> sayfa
          </Text>
          <Text style={styles.figure} {...textScale.badge}>
            <Text style={styles.figureNum}>{item.cell_count}</Text> hücre
          </Text>
        </View>
        <View style={styles.metaRow}>
          <Ionicons name="time-outline" size={11} color={colors.textTertiary} />
          <Text style={styles.meta} numberOfLines={1} {...textScale.dense}>
            {formatDateTime(item.updatedAt)}
            {!own && item.owner?.name ? ` · Sahibi ${item.owner.name}` : item.updated_by_name ? ` · ${item.updated_by_name}` : ""}
          </Text>
        </View>
        {badges.length ? (
          <View style={styles.badges}>
            {badges.map((b) => (
              <Badge key={b.label} label={b.label} tone={b.tone} icon={b.icon} size="xs" />
            ))}
          </View>
        ) : null}
      </View>
      <View style={styles.trailing}>
        {own ? (
          <Touchable onPress={onStar} hitSlop={8} feedback="icon" accessibilityLabel={item.starred ? "Yıldızı kaldır" : "Yıldızla"}>
            <Ionicons name={item.starred ? "star" : "star-outline"} size={20} color={item.starred ? colors.star : colors.textTertiary} />
          </Touchable>
        ) : null}
        <Touchable onPress={onMenu} hitSlop={8} feedback="icon" accessibilityLabel={`${item.title} işlemleri`}>
          <Ionicons name="ellipsis-vertical" size={18} color={colors.textSecondary} />
        </Touchable>
      </View>
    </Touchable>
  );
});

const styles = StyleSheet.create({
  section: { ...type.overline, color: colors.textTertiary, paddingTop: space.sm },
  trailing: { alignItems: "center", gap: space.md, alignSelf: "stretch", justifyContent: "space-between", paddingVertical: space.xxs },
  card: { flexDirection: "row", gap: space.md, padding: space.md, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  preview: { width: 58, height: 64, flexDirection: "row", flexWrap: "wrap", gap: 2, padding: 4, borderRadius: radius.md, backgroundColor: colors.winDim, borderWidth: hairline, borderColor: colors.border, alignContent: "flex-start" },
  previewCell: { width: 14, height: 11, borderRadius: 2, backgroundColor: colors.surface3 },
  previewHead: { backgroundColor: colors.win },
  previewSum: { backgroundColor: colors.tileTones.mint[0], opacity: 0.6 },
  body: { flex: 1, minWidth: 0, gap: 3 },
  title: { ...type.h4, color: colors.textPrimary },
  figures: { flexDirection: "row", gap: space.md },
  figure: { ...type.caption, color: colors.textTertiary },
  figureNum: { ...type.numSmStrong, color: colors.textPrimary },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 3 },
  meta: { ...type.caption, color: colors.textTertiary, flex: 1 },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: space.xs, marginTop: 2 },
  templates: { gap: space.sm, paddingBottom: space.lg },
  templatesPage: { padding: layout.screenPadding, paddingBottom: space.giant },
  intro: { ...type.bodySm, color: colors.textSecondary },
  template: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface1,
    borderWidth: hairline,
    borderColor: colors.border,
  },
  tplIcon: { width: 40, height: 40, borderRadius: radius.sm, backgroundColor: colors.brandDim, alignItems: "center", justifyContent: "center" },
  tplMain: { flex: 1, gap: 2 },
  tplName: { ...type.h4, color: colors.textPrimary },
  tplDesc: { ...type.caption, color: colors.textTertiary },
});
