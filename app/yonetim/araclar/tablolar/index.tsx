/**
 * ARAÇLAR → TABLOLAR (web /yonetim/araclar/tablolar — Spreadsheets.js)
 *
 * GİRİŞ (Tablolarım): koyu özet sahnesi (tablo / sayfa / dolu hücre sayıları,
 * 7 günlük etkinlik çizgisi), "Son açılanlar", "Şablonlar" ve "Paylaşılanlar"
 * şeritleri, altında tüm dosyalar (kart ya da liste; arama, sıralama).
 *
 * ALT ÇUBUK: Tablolar · Son · (+) yeni tablo · Paylaşılan · Menü. Menü bütün
 * bölümleri (Yıldızlı, Şablonlar dahil), görünümü, sıralamayı ve hızlı
 * işlemleri büyük kartlarla açar. DERİN BAĞLANTI: ?bolum=mine|recent|starred|
 * shared|templates.
 *
 * DOSYA İŞLEMLERİ: ⋯ düğmesi ya da kartta basılı tutma → menü (aç, paylaş, ad,
 * yıldız, CSV / Excel olarak paylaş, kendi kopyam, sil / ayrıl). Basılı tutunca
 * çoklu seçim açılır (toplu yıldız, sil, ayrıl). Sağa kaydır: yıldızla; sola
 * kaydır: sil / ayrıl (onaylı). Panodan (Excel / CSV kopyası) içe aktarma.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import {
  ActionSheet,
  AdminScreen,
  FormSheet,
  OptionSheet,
  confirmAction,
  useAdminMutation,
} from "@/components/admin";
import { ShareSheet } from "@/components/admin/sheets/ShareSheet";
import { shareCsv, shareXlsx } from "@/components/admin/sheets/shareFile";
import { FileCard, FileRow, RecentCard, SelectionBar, SheetsHero, Strip, TemplateTile, isMine, sheetStats, type BulkAction } from "@/components/admin/sheets/shell/ListParts";
import { NewSheetSheet, SORT_LABELS, SheetsMenu, type SheetLayout, type SheetSection, type SheetSort } from "@/components/admin/sheets/shell/ListSheets";
import { readRecentSheets } from "@/components/admin/sheets/shell/sheetRecents";
import { PillTabBar } from "@/components/admin/tools/PillTabBar";
import { SwipeRow } from "@/components/admin/tools/SwipeRow";
import { useToolSection, type ToolSectionDef } from "@/components/admin/tools/ToolSectionBar";
import { EmptyState, ErrorState, Input, Reveal, SkeletonCard, Touchable, useToast } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import {
  TEMPLATES,
  addr,
  blankSheet,
  blockFromText,
  createEvaluator,
  sheetToCsv,
  workbookFromCsv,
  type Cell,
  type SheetTemplate,
  type Workbook,
} from "@/lib/admin/sheetEngine";
import { workbookToXlsx } from "@/lib/admin/xlsxExport";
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
import { colors, haptics, layout, radius, space, textScale, type } from "@/theme";

const LAYOUT_KEY = "elitlig.sheets.layout";
const SORT_KEY = "elitlig.sheets.sort";
const fileBase = (title: string) => title.replace(/[\\/:*?"<>|]/g, "").trim() || "tablo";
const tr = (s: string) => s.toLocaleLowerCase("tr-TR");

type ExportKind = "csv" | "xlsx";

export default function SheetsScreen() {
  const router = useRouter();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [picker, setPicker] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menu, setMenu] = useState<SheetMeta | null>(null);
  const [renaming, setRenaming] = useState<SheetMeta | null>(null);
  const [sharing, setSharing] = useState<{ item: SheetMeta; shares: SheetShare[] } | null>(null);
  const [pageOf, setPageOf] = useState<{ item: SheetMeta; book: Workbook } | null>(null);
  const [busy, setBusy] = useState(false);
  const [layoutMode, setLayoutMode] = useState<SheetLayout>("card");
  const [sort, setSort] = useState<SheetSort>("recent");
  const [recentIds, setRecentIds] = useState<number[]>([]);
  const [selected, setSelected] = useState<Set<number> | null>(null);
  const exportKind = useRef<ExportKind>("csv");

  const query = useQuery({ queryKey: ["admin", "sheets", "list"], queryFn: listSheets });
  const items = useMemo(() => query.data?.items ?? [], [query.data]);
  const refetch = query.refetch;

  // Cihazdaki son açılanlar ve görünüm tercihleri.
  useEffect(() => {
    void readRecentSheets().then(setRecentIds);
    void AsyncStorage.getItem(LAYOUT_KEY).then((v) => (v === "list" || v === "card") && setLayoutMode(v));
    void AsyncStorage.getItem(SORT_KEY).then((v) => (v === "recent" || v === "name" || v === "size") && setSort(v));
  }, []);
  // Düzenleyiciden dönünce son açılanlar ve liste tazelenir.
  const focused = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (focused.current) {
        void refetch();
        void readRecentSheets().then(setRecentIds);
      }
      focused.current = true;
    }, [refetch])
  );

  const stats = useMemo(() => sheetStats(items), [items]);
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  const sections: ToolSectionDef<SheetSection>[] = [
    { key: "mine", label: "Tablolar", icon: "grid-outline", badge: stats.files },
    { key: "recent", label: "Son", icon: "time-outline" },
    { key: "starred", label: "Yıldızlı", icon: "star-outline", badge: stats.starred },
    { key: "shared", label: "Paylaşılan", icon: "people-outline", badge: stats.shared },
    { key: "templates", label: "Şablonlar", icon: "albums-outline" },
  ];
  const [section, setSectionRaw] = useToolSection(sections, { storageKey: "sheets.section", fallback: "mine" });
  const setSection = (next: SheetSection) => {
    setQ("");
    setSelected(null);
    setSectionRaw(next);
  };

  const recents = useMemo(() => recentIds.map((id) => byId.get(id)).filter((x): x is SheetMeta => Boolean(x)), [recentIds, byId]);

  const sorted = useCallback(
    (list: SheetMeta[]) => {
      const out = [...list];
      if (sort === "name") out.sort((a, b) => a.title.localeCompare(b.title, "tr"));
      else if (sort === "size") out.sort((a, b) => b.cell_count - a.cell_count);
      else out.sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
      return out;
    },
    [sort]
  );

  const listed = useMemo(() => {
    const needle = tr(q.trim());
    let base: SheetMeta[];
    if (section === "recent") {
      // Son açılanlar; hiç açılmamışsa en son değişenler.
      base = recents.length ? recents : sorted(items).slice(0, 12);
    } else if (section === "starred") base = sorted(items.filter((i) => i.starred));
    else if (section === "shared") base = sorted(items.filter((i) => !isMine(i)));
    else base = sorted(items.filter(isMine));
    return needle ? base.filter((i) => tr(i.title).includes(needle) || tr(i.owner?.name || "").includes(needle)) : base;
  }, [items, q, section, recents, sorted]);

  const invalidate = [["admin", "sheets"]];

  const create = async (title: string, data: Workbook) => {
    setBusy(true);
    try {
      const { item } = await createSheet(title, data);
      setPicker(false);
      void refetch();
      haptics.success();
      router.push(`/yonetim/araclar/tablolar/${item.id}` as never);
    } catch (error) {
      toast.show({ message: errorText(error, "Tablo oluşturulamadı."), tone: "danger" });
    } finally {
      setBusy(false);
    }
  };

  const fromTemplate = (tpl: SheetTemplate) => void create(tpl.key === "blank" ? "Adsız tablo" : tpl.name, tpl.build());
  const blank = () => void create("Adsız tablo", { sheets: [blankSheet("Sayfa1")] });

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

  const open = useCallback((item: SheetMeta) => router.push(`/yonetim/araclar/tablolar/${item.id}` as never), [router]);

  const star = useAdminMutation((item: SheetMeta) => updateSheet(item.id, { starred: !item.starred }), { invalidate });
  const toggleStar = useCallback(
    (item: SheetMeta) => {
      haptics.select();
      star.mutate(item, {
        onSuccess: () =>
          toast.show({
            message: item.starred ? "Yıldız kaldırıldı." : "Yıldızlandı.",
            tone: "success",
            action: { label: "Geri al", onPress: () => void updateSheet(item.id, { starred: item.starred }).then(() => refetch()).catch(() => undefined) },
          }),
      });
    },
    [star, toast, refetch]
  );
  const rename = useAdminMutation((v: { id: number; title: string }) => updateSheet(v.id, { title: v.title }), { success: "Dosya adı değişti.", invalidate });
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

  const exportFile = async (item: SheetMeta, kind: ExportKind, book?: Workbook, si?: number) => {
    try {
      const data = book ?? (await getSheet(item.id)).item.data;
      if (kind === "csv") {
        if (si == null && data.sheets.length > 1) {
          exportKind.current = "csv";
          setPageOf({ item, book: data });
          return;
        }
        const index = si ?? 0;
        await shareCsv(`${fileBase(item.title)} - ${data.sheets[index].name}`, sheetToCsv(data, index));
      } else {
        await shareXlsx(fileBase(item.title), workbookToXlsx(data, createEvaluator(data), { title: item.title }));
      }
    } catch (error) {
      toast.show({ message: errorText(error, kind === "csv" ? "CSV oluşturulamadı." : "Excel dosyası oluşturulamadı."), tone: "danger" });
    }
  };

  const askDelete = useCallback(
    async (item: SheetMeta) => {
      if (await confirmAction({ title: "Tablo silinsin mi?", message: `"${item.title}" kalıcı olarak silinir.`, confirmLabel: "Sil", destructive: true })) remove.mutate(item);
    },
    [remove]
  );
  const askLeave = useCallback(
    async (item: SheetMeta) => {
      if (await confirmAction({ title: "Paylaşımdan ayrıl", message: `"${item.title}" tablosuna erişimin kaldırılır. Sahibi seni yeniden ekleyebilir.`, confirmLabel: "Ayrıl", destructive: true })) leave.mutate(item);
    },
    [leave]
  );
  const dropFile = useCallback((item: SheetMeta) => void (isMine(item) ? askDelete(item) : askLeave(item)), [askDelete, askLeave]);

  /* — çoklu seçim — */
  const selecting = selected != null;
  const startSelect = useCallback((item: SheetMeta) => {
    haptics.medium();
    setSelected(new Set([item.id]));
  }, []);
  const press = useCallback(
    (item: SheetMeta) => {
      if (selected) {
        setSelected((cur) => {
          if (!cur) return cur;
          const next = new Set(cur);
          if (next.has(item.id)) next.delete(item.id);
          else next.add(item.id);
          return next.size ? next : null;
        });
      } else open(item);
    },
    [selected, open]
  );
  const picked = useMemo(() => items.filter((i) => selected?.has(i.id)), [items, selected]);
  const bulkStar = async () => {
    const own = picked.filter(isMine);
    const next = own.some((i) => !i.starred);
    await Promise.allSettled(own.map((i) => updateSheet(i.id, { starred: next })));
    toast.show({ message: next ? `${own.length} tablo yıldızlandı.` : "Yıldızlar kaldırıldı.", tone: "success" });
    setSelected(null);
    void refetch();
  };
  const bulkDrop = async () => {
    const own = picked.filter(isMine).length;
    const other = picked.length - own;
    const ok = await confirmAction({
      title: `${picked.length} dosya`,
      message: [own ? `${own} tablo kalıcı olarak silinir.` : "", other ? `${other} paylaşımdan ayrılırsın.` : ""].filter(Boolean).join(" "),
      confirmLabel: own ? "Sil" : "Ayrıl",
      destructive: true,
    });
    if (!ok) return;
    await Promise.allSettled(picked.map((i) => (isMine(i) ? deleteSheet(i.id) : leaveSheet(i.id))));
    toast.show({ message: "İşlem tamamlandı.", tone: "success" });
    setSelected(null);
    void refetch();
  };
  const bulkActions: BulkAction[] = [
    { key: "star", icon: "star-outline", label: picked.filter(isMine).length && picked.filter(isMine).every((i) => i.starred) ? "Yıldızı kaldır" : "Yıldızla", onPress: () => void bulkStar(), disabled: !picked.some(isMine) },
    { key: "drop", icon: "trash-outline", label: picked.every((i) => !isMine(i)) ? "Ayrıl" : "Sil", onPress: () => void bulkDrop(), danger: true },
  ];

  const renderFile = (item: SheetMeta) => {
    const own = isMine(item);
    const Cmp = layoutMode === "list" ? FileRow : FileCard;
    return (
      <SwipeRow
        key={item.id}
        rounded
        right={own && !selecting ? { label: item.starred ? "Yıldızı kaldır" : "Yıldızla", icon: item.starred ? "star-outline" : "star", color: colors.warn, onTrigger: () => toggleStar(item) } : undefined}
        left={!selecting ? { label: own ? "Sil" : "Ayrıl", icon: own ? "trash" : "exit", onTrigger: () => dropFile(item) } : undefined}
      >
        <Cmp item={item} selecting={selecting} selected={Boolean(selected?.has(item.id))} onPress={press} onLongPress={startSelect} onMenu={setMenu} onStar={toggleStar} />
      </SwipeRow>
    );
  };

  const own = menu ? isMine(menu) : false;
  const counts = { mine: stats.files, recent: recents.length || undefined, starred: stats.starred, shared: stats.shared };
  const loading = query.isLoading;
  const empty = !loading && !query.error && items.length === 0;

  /* — içerik — */

  const searchBox = (
    <Input variant="search" leadingIcon="search" value={q} onChangeText={setQ} placeholder="Dosya ara" autoCapitalize="none" autoCorrect={false} returnKeyType="search" />
  );

  const listHeader = (title: string, extra?: string) => (
    <View style={styles.listHead}>
      <Text style={styles.listTitle} {...textScale.dense}>
        {title}
      </Text>
      <Text style={styles.listCount} {...textScale.dense}>
        {extra}
      </Text>
      <View style={styles.flex} />
      <Touchable
        feedback="icon"
        haptic="selection"
        onPress={() => {
          const next: SheetLayout = layoutMode === "card" ? "list" : "card";
          setLayoutMode(next);
          void AsyncStorage.setItem(LAYOUT_KEY, next).catch(() => undefined);
        }}
        style={styles.iconBtn}
        accessibilityLabel={layoutMode === "card" ? "Liste görünümüne geç" : "Kart görünümüne geç"}
      >
        <Ionicons name={layoutMode === "card" ? "list-outline" : "albums-outline"} size={22} color={colors.textSecondary} />
      </Touchable>
    </View>
  );

  const emptyFor = (): React.ReactNode => {
    if (q)
      return <EmptyState icon="search-outline" title="Aramaya uyan dosya yok" body="Başka bir sözcük dene." variant="inline" />;
    if (section === "starred")
      return <EmptyState icon="star-outline" title="Yıldızlı tablo yok" body="Sık kullandığın tabloları yıldızla; burada hep elinin altında olsun." action={{ label: "Tablolarıma git", onPress: () => setSection("mine") }} variant="inline" />;
    if (section === "shared")
      return <EmptyState icon="people-outline" title="Paylaşılan tablo yok" body="Ekip arkadaşların bir tabloyu seninle paylaştığında burada görünür." variant="inline" />;
    if (section === "recent")
      return <EmptyState icon="time-outline" title="Henüz tablo açmadın" body="Açtığın tablolar burada sıralanır." action={{ label: "Yeni tablo", onPress: () => setPicker(true) }} variant="inline" />;
    return <EmptyState icon="grid-outline" title="Henüz tablo yok" body="Aidat, bütçe, puan durumu, katılım… Hazır formüllü bir şablonla başla." action={{ label: "Yeni tablo", onPress: () => setPicker(true) }} variant="inline" />;
  };

  let body: React.ReactNode;
  if (query.error && !items.length) {
    body = <ErrorState error={query.error} onRetry={() => void refetch()} variant="inline" />;
  } else if (loading) {
    body = [0, 1, 2].map((i) => <SkeletonCard key={i} />);
  } else if (section === "templates") {
    body = (
      <>
        <Text style={styles.intro} {...textScale.dense}>
          Boş bir tabloyla ya da hazır formüllü bir şablonla başla.
        </Text>
        <View style={styles.tplGrid}>
          {TEMPLATES.map((tpl) => (
            <TemplateTile key={tpl.key} tpl={tpl} fluid disabled={busy} onPress={() => fromTemplate(tpl)} />
          ))}
        </View>
      </>
    );
  } else if (section === "mine" && !q && !selecting) {
    const sharedList = sorted(items.filter((i) => !isMine(i)));
    const mineList = sorted(items.filter(isMine));
    body = empty ? (
      <>
        <Reveal index={0}>
          <SheetsHero stats={stats} onStat={setSection} />
        </Reveal>
        <Strip title="Şablonlarla başla" icon="albums-outline" action="Tümü" onAction={() => setSection("templates")}>
          {TEMPLATES.filter((t) => t.key !== "blank").map((tpl) => (
            <TemplateTile key={tpl.key} tpl={tpl} disabled={busy} onPress={() => fromTemplate(tpl)} />
          ))}
        </Strip>
        {emptyFor()}
      </>
    ) : (
      <>
        <Reveal index={0}>
          <SheetsHero stats={stats} onStat={setSection} />
        </Reveal>
        {recents.length ? (
          <Reveal index={1}>
            <Strip title="Son açılanlar" icon="time-outline" action="Tümü" onAction={() => setSection("recent")}>
              {recents.slice(0, 8).map((item) => (
                <RecentCard key={item.id} item={item} onPress={() => open(item)} onMenu={() => setMenu(item)} />
              ))}
            </Strip>
          </Reveal>
        ) : null}
        <Reveal index={2}>
          <Strip title="Şablonlar" icon="albums-outline" action="Tümü" onAction={() => setSection("templates")}>
            {TEMPLATES.filter((t) => t.key !== "blank").map((tpl) => (
              <TemplateTile key={tpl.key} tpl={tpl} disabled={busy} onPress={() => fromTemplate(tpl)} />
            ))}
          </Strip>
        </Reveal>
        {sharedList.length ? (
          <Reveal index={3}>
            <Strip title="Seninle paylaşılanlar" icon="people-outline" action="Tümü" onAction={() => setSection("shared")}>
              {sharedList.slice(0, 8).map((item) => (
                <RecentCard key={item.id} item={item} onPress={() => open(item)} onMenu={() => setMenu(item)} />
              ))}
            </Strip>
          </Reveal>
        ) : null}
        {listHeader("Tüm tablolarım", `${mineList.length} dosya · ${SORT_LABELS[sort].toLocaleLowerCase("tr-TR")}`)}
        {searchBox}
        {mineList.map(renderFile)}
      </>
    );
  } else {
    const titles: Record<string, string> = { mine: "Tablolarım", recent: "Son açılanlar", starred: "Yıldızlı", shared: "Paylaşılanlar" };
    body = (
      <>
        {listHeader(titles[section] ?? "Tablolar", `${listed.length} dosya`)}
        {searchBox}
        {listed.length ? listed.map(renderFile) : emptyFor()}
      </>
    );
  }

  const barValue: SheetSection | "menu" | null = menuOpen ? "menu" : section === "mine" || section === "recent" || section === "shared" ? section : null;

  return (
    <View style={styles.root}>
      <AdminScreen
        app="tablolar"
        title="Tablolar"
        subtitle={selecting ? `${selected?.size ?? 0} dosya seçili` : "Formüllü hesap tabloları"}
        onRefresh={() => {
          void refetch();
          void readRecentSheets().then(setRecentIds);
        }}
        refreshing={query.isRefetching}
        actions={[{ icon: "clipboard-outline", onPress: () => void fromClipboard(), accessibilityLabel: "Panodan içe aktar" }]}
      >
        {body}
      </AdminScreen>

      {selecting ? (
        <SelectionBar
          count={selected?.size ?? 0}
          actions={bulkActions}
          onClose={() => setSelected(null)}
          onAll={() => setSelected(new Set(listed.map((i) => i.id)))}
        />
      ) : (
        <PillTabBar<string>
          app="tablolar"
          left={[
            { key: "mine", label: "Tablolar", icon: "grid-outline", iconOn: "grid" },
            { key: "recent", label: "Son", icon: "time-outline", iconOn: "time" },
          ]}
          right={[
            { key: "shared", label: "Paylaşılan", icon: "people-outline", iconOn: "people" },
            { key: "menu", label: "Menü", icon: "ellipsis-horizontal-circle-outline", iconOn: "ellipsis-horizontal-circle" },
          ]}
          value={barValue}
          onSelect={(key) => {
            if (key === "menu") setMenuOpen(true);
            else setSection(key as SheetSection);
          }}
          onAdd={() => setPicker(true)}
          addLabel="Yeni tablo"
        />
      )}

      <SheetsMenu
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        section={section}
        counts={counts}
        layout={layoutMode}
        sort={sort}
        onSection={(s) => {
          setMenuOpen(false);
          setSection(s);
        }}
        onLayout={(l) => {
          setLayoutMode(l);
          void AsyncStorage.setItem(LAYOUT_KEY, l).catch(() => undefined);
        }}
        onSort={(s) => {
          setSort(s);
          void AsyncStorage.setItem(SORT_KEY, s).catch(() => undefined);
        }}
        onNew={() => {
          setMenuOpen(false);
          setTimeout(() => setPicker(true), 280);
        }}
        onClipboard={() => {
          setMenuOpen(false);
          void fromClipboard();
        }}
        onSelect={() => {
          setMenuOpen(false);
          if (section === "templates") setSection("mine");
          const firstItem = listed[0] ?? items[0];
          if (firstItem) setSelected(new Set([firstItem.id]));
          else toast.show({ message: "Seçilecek tablo yok.", tone: "warn" });
        }}
      />

      <NewSheetSheet
        visible={picker}
        onClose={() => setPicker(false)}
        busy={busy}
        onBlank={blank}
        onTemplate={fromTemplate}
        onClipboard={() => {
          setPicker(false);
          void fromClipboard();
        }}
      />

      <ActionSheet
        visible={menu != null}
        onClose={() => setMenu(null)}
        title={menu?.title}
        actions={[
          { label: "Aç", icon: "open-outline", onPress: () => menu && open(menu) },
          {
            label: "Paylaş",
            icon: "person-add-outline",
            hint: menu?.share_count ? `${menu.share_count} kişiyle paylaşıldı` : undefined,
            onPress: () => menu && void openShare(menu),
            hidden: !own,
          },
          { label: "Yeniden adlandır", icon: "create-outline", onPress: () => setRenaming(menu), hidden: !own },
          { label: menu?.starred ? "Yıldızı kaldır" : "Yıldızla", icon: menu?.starred ? "star" : "star-outline", onPress: () => menu && toggleStar(menu), hidden: !own },
          { label: "Excel (.xlsx) olarak paylaş", icon: "document-outline", hint: "Tüm sayfalar, formül ve biçimlerle", onPress: () => menu && void exportFile(menu, "xlsx") },
          { label: "CSV olarak paylaş", icon: "document-text-outline", onPress: () => menu && void exportFile(menu, "csv") },
          { label: "Kendi kopyamı oluştur", icon: "copy-outline", onPress: () => menu && duplicate.mutate(menu) },
          { label: "Birden çok dosya seç", icon: "checkmark-done-outline", onPress: () => menu && startSelect(menu) },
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
        visible={pageOf != null}
        onClose={() => setPageOf(null)}
        title="Hangi sayfa?"
        options={(pageOf?.book.sheets ?? []).map((s, i) => ({ value: i, label: s.name }))}
        onSelect={(v) => {
          const pick = pageOf;
          if (pick && typeof v === "number") setTimeout(() => void exportFile(pick.item, "csv", pick.book, v), 250);
        }}
      />

      {sharing ? <ShareSheet visible onClose={() => setSharing(null)} sheetId={sharing.item.id} title={sharing.item.title} initialShares={sharing.shares} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  listHead: { flexDirection: "row", alignItems: "center", gap: space.sm, marginTop: space.sm },
  listTitle: { ...type.h2, color: colors.textPrimary },
  listCount: { ...type.caption, color: colors.textTertiary },
  iconBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.pill },
  intro: { ...type.bodySm, color: colors.textSecondary },
  tplGrid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, paddingBottom: layout.screenPadding },
});
