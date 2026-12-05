/**
 * ARAÇLAR → EKİPMAN (web /yonetim/araclar/ekipman — tools/equipment/*)
 *
 * Organizasyonun ortak demirbaş envanteri. Alt çubuk (haplı, ortada bağlama
 * duyarlı +):  Pano · Envanter · (+) · Zimmet · Menü.
 *   Pano      koyu sahne (toplam, zimmette, bakımda, arızalı sayarak gelir;
 *             sağlam payı halkası), dikkat şeridi (geciken iade, bakım zamanı,
 *             arıza, düşük stok, garanti), durum halkası, değer ve dağılım
 *             çubukları.
 *   Envanter  arama + süzgeç sayfası, kalem kartında tek dokunuş zimmet ver /
 *             iade al, kaydırarak iade / bakım, basılı tutarak çoklu seçim ve
 *             toplu işlem çubuğu.
 *   Zimmet    kimde ne var; kaydırarak iade al / iade tarihi, ara, tutanak.
 *   Menü      Bakım, Rezervasyon, Hareketler, Kategori ve konum; etiket / barkod
 *             gir, süzgeçler, CSV, yeni kalem, önerilen kategoriler.
 * (+) bağlama göre: Pano → ne yapılacağı sorulur; Envanter → yeni kalem;
 * Zimmet → zimmet verilecek kalem seçici; Bakım → arıza; Rezervasyon → rezerve.
 *
 * DERİN BAĞLANTI: ?bolum=pano|envanter|zimmet|bakim|rezervasyon|gecmis|ayarlar,
 * ?etiket=EQ-0042 (kartı doğrudan açar), /ekipman/EQ-0042 ([tag].tsx).
 *
 * Etiket / barkod: kamera paketi (expo-camera) kurulu olmadığından okuma elle
 * girişle yapılır (menü ya da başlıktaki barkod simgesi); el tipi okuyucu ya da
 * etiketteki bağlantı da aynı kartı açar. Excel'den içe aktarma telefonda
 * sunulmaz (dosya seçici ve tablo ayrıştırıcı yerel paket gerektirir).
 *
 * Yetki: equipment.view (kapıda); düğmeler equipment.assign / equipment.manage
 * (sunucunun `meta.permissions` yanıtı). Sunucu her yazmada yeniden denetler.
 */

import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";

import { AdminScreen, useAdminMutation } from "@/components/admin";
import { EqProvider, EQ_ROUTE, type EqApi } from "@/components/admin/equipment/EqKit";
import { EqDashboardSection, EqHistorySection, EqHoldersSection, EqMaintenanceSection, EqReservationsSection } from "@/components/admin/equipment/EqBoards";
import { EqInventorySection } from "@/components/admin/equipment/EqInventory";
import { EqSettingsSection } from "@/components/admin/equipment/EqSettings";
import { TagSheet, useEqRefresh } from "@/components/admin/equipment/EqSheets";
import { EqMenu, EqQuickAdd, type MenuAction, type MenuSection, type QuickOption } from "@/components/admin/equipment/shell/EqMenu";
import { EqPicker, type PickMode } from "@/components/admin/equipment/shell/EqPicker";
import { EqSelectionBar, type EqBulkSpec } from "@/components/admin/equipment/shell/EqSelectionBar";
import { shareCsv } from "@/components/admin/evaluations/shareCsv";
import { PillTabBar } from "@/components/admin/tools/PillTabBar";
import { useToolSection, type ToolSectionDef } from "@/components/admin/tools/ToolSectionBar";
import { EmptyState, ErrorState, SkeletonCard, useToast } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { EMPTY_EQ_FILTER, eqFilterParams, eqItemsCsv, eqKeys, getEqDashboard, getEqMeta, listEqItems, lookupEqItem, seedEqCategories, type EqFilter, type EqItem } from "@/lib/api/admin/equipment";
import { ApiError } from "@/lib/http";
import { colors, layout } from "@/theme";

type SectionKey = "pano" | "envanter" | "zimmet" | "bakim" | "rezervasyon" | "gecmis" | "ayarlar";
const PERMS = ["equipment.view"];
const MENU_SECTIONS: SectionKey[] = ["bakim", "rezervasyon", "gecmis", "ayarlar"];

export default function EquipmentScreen() {
  const router = useRouter();
  const toast = useToast();
  const refresh = useEqRefresh();
  const params = useLocalSearchParams<{ etiket?: string }>();
  const meta = useQuery({ queryKey: [...eqKeys.all, "meta"], queryFn: getEqMeta, retry: false });
  const dash = useQuery({ queryKey: [...eqKeys.all, "dashboard"], queryFn: getEqDashboard, enabled: Boolean(meta.data) });
  const eqApi = useRef<EqApi | null>(null);
  const [tagOpen, setTagOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [quick, setQuick] = useState(false);
  const [picker, setPicker] = useState<PickMode | null>(null);
  const [filter, setFilter] = useState<EqFilter>(EMPTY_EQ_FILTER);
  const [filterSignal, setFilterSignal] = useState(0);
  const [bulk, setBulk] = useState<EqBulkSpec | null>(null);
  const t = dash.data?.totals;
  const manage = Boolean(meta.data?.permissions.manage);
  const assign = Boolean(meta.data?.permissions.assign);

  const sections: ToolSectionDef<SectionKey>[] = useMemo(
    () => [
      { key: "pano", label: "Pano", icon: "speedometer-outline" },
      { key: "envanter", label: "Envanter", icon: "cube-outline" },
      { key: "zimmet", label: "Zimmet", icon: "person-outline" },
      { key: "bakim", label: "Bakım", icon: "construct-outline" },
      { key: "rezervasyon", label: "Rezervasyon", icon: "calendar-outline" },
      { key: "gecmis", label: "Hareketler", icon: "time-outline" },
      { key: "ayarlar", label: "Kategori ve konum", icon: "git-network-outline", hidden: !manage },
    ],
    [manage]
  );
  const [section, setSection] = useToolSection<SectionKey>(sections, { storageKey: "ekipman.section", fallback: "pano" });

  const openByCode = useCallback(
    async (code: string) => {
      const clean = code.trim();
      if (!clean) return;
      try {
        const found = await lookupEqItem(clean);
        router.push({ pathname: `${EQ_ROUTE}/kalem/[id]`, params: { id: String(found.id) } } as never);
      } catch (e) {
        toast.show({ message: errorText(e, "Ekipman bulunamadı."), tone: "danger" });
        throw e;
      }
    },
    [router, toast]
  );
  const tagDone = useRef(false);
  useEffect(() => {
    if (params.etiket && meta.data && !tagDone.current) {
      tagDone.current = true;
      void openByCode(String(params.etiket)).catch(() => undefined);
    }
  }, [params.etiket, meta.data, openByCode]);

  const goInventory = useCallback(
    (next: Record<string, unknown>) => {
      setFilter({ ...EMPTY_EQ_FILTER, ...(next as Partial<EqFilter>), status: (next.status as string[] | undefined) ?? [] });
      setSection("envanter");
    },
    [setSection]
  );

  const seed = useAdminMutation((_: void) => seedEqCategories(), {
    success: (r) => (r.added ? `${r.added} kategori eklendi.` : "Önerilen kategoriler zaten var."),
    onSuccess: () => void refresh(),
  });
  const exportCsv = async () => {
    try {
      const data = await listEqItems({ ...eqFilterParams(filter), export: 1 });
      await shareCsv(`ekipman-envanteri-${new Date().toISOString().slice(0, 10)}.csv`, eqItemsCsv(data.items));
    } catch (e) {
      toast.show({ message: errorText(e, "Dışa aktarılamadı."), tone: "danger" });
    }
  };

  const forbidden = meta.error instanceof ApiError && meta.error.status === 403;
  const reload = () => {
    void meta.refetch();
    void dash.refetch();
  };

  /* ------------------------------ (+) ve menü ------------------------------ */

  // Sayfa kapanırken ikinci sayfayı hemen açmak bazı cihazlarda takılır: kısa bekleme.
  const later = (fn: () => void) => setTimeout(fn, 260);
  const afterPick = (items: EqItem[]) => {
    const mode = picker;
    setPicker(null);
    later(() => {
      const api = eqApi.current;
      if (!api || !items.length) return;
      if (mode === "assign") api.assign(items);
      else if (mode === "reserve") api.reserve(items);
      else if (mode === "fault") api.fault(items[0]);
      else if (mode === "maint") api.maintain(items[0]);
    });
  };

  const quickOptions: QuickOption[] = [
    ...(manage ? [{ key: "new", icon: "cube-outline" as const, label: "Yeni kalem", hint: "Envantere ekipman ekle", tone: "mint" as const, onPress: () => { setQuick(false); later(() => eqApi.current?.edit(null)); } }] : []),
    ...(assign ? [{ key: "assign", icon: "person-add-outline" as const, label: "Zimmet ver", hint: "Depodaki kalemi kişiye teslim et", tone: "violet" as const, onPress: () => { setQuick(false); later(() => setPicker("assign")); } }] : []),
    ...(assign ? [{ key: "reserve", icon: "calendar-outline" as const, label: "Rezerve et", hint: "Maç ya da etkinlik için ayır", tone: "cyan" as const, onPress: () => { setQuick(false); later(() => setPicker("reserve")); } }] : []),
    ...(assign ? [{ key: "maint", icon: "construct-outline" as const, label: "Bakım kaydı", hint: "Bakım ya da onarım gir", tone: "gold" as const, onPress: () => { setQuick(false); later(() => setPicker("maint")); } }] : []),
    { key: "fault", icon: "warning-outline" as const, label: "Arıza bildir", hint: "Bozuk ya da eksik kalemi bildir", tone: "red" as const, onPress: () => { setQuick(false); later(() => setPicker("fault")); } },
  ];

  const onAdd = () => {
    if (section === "envanter" && manage) eqApi.current?.edit(null);
    else if (section === "zimmet" && assign) setPicker("assign");
    else if (section === "bakim") setPicker("fault");
    else if (section === "rezervasyon" && assign) setPicker("reserve");
    else setQuick(true);
  };
  const addLabel = section === "envanter" && manage ? "Yeni kalem" : section === "zimmet" && assign ? "Zimmet ver" : section === "bakim" ? "Arıza bildir" : section === "rezervasyon" && assign ? "Rezerve et" : "Hızlı ekle";

  const maintCount = (t?.maintenance_overdue ?? 0) + (t?.open_faults ?? 0);
  const menuActions: MenuAction[] = [
    { key: "new", icon: "add-circle-outline", label: "Yeni kalem", hint: "Envantere ekipman ekle", hidden: !manage, onPress: () => { setMenu(false); later(() => eqApi.current?.edit(null)); } },
    { key: "tag", icon: "barcode-outline", label: "Etiket / barkod gir", hint: "Etiket no, barkod ya da seri no ile kartı aç", onPress: () => { setMenu(false); later(() => setTagOpen(true)); } },
    { key: "filter", icon: "options-outline", label: "Envanter süzgeçleri", hint: "Kategori, konum, zimmet, uyarı, sıralama", onPress: () => { setMenu(false); setSection("envanter"); later(() => setFilterSignal((n) => n + 1)); } },
    { key: "csv", icon: "share-outline", label: "Envanteri CSV paylaş", hint: "Mevcut süzgece uyan tüm kalemler", onPress: () => { setMenu(false); void exportCsv(); } },
    { key: "seed", icon: "sparkles-outline", label: "Önerilen kategorileri ekle", hint: "Kamera, bilgisayar, ses, saha ekipmanı gibi hazır ağaç", hidden: !manage, onPress: () => { setMenu(false); seed.mutate(); } },
  ];

  const inMenuSection = MENU_SECTIONS.includes(section);
  const selecting = Boolean(bulk) && section === "envanter";

  return (
    <View style={styles.root}>
      <AdminScreen
        app="ekipman"
        title="Ekipman"
        subtitle={meta.data ? `${meta.data.scope?.nationwide ? "Türkiye geneli" : `${meta.data.scope?.city_name || "İl"} + genel`} envanter` : "Envanter, zimmet, rezervasyon ve bakım"}
        permission={PERMS}
        scroll={false}
        actions={meta.data ? [{ icon: "barcode-outline", onPress: () => setTagOpen(true), accessibilityLabel: "Etiket ya da barkod ile ekipman aç" }] : undefined}
      >
        {meta.isLoading ? (
          <View style={styles.pad}>
            <SkeletonCard />
            <SkeletonCard />
          </View>
        ) : forbidden ? (
          <EmptyState icon="lock-closed-outline" title="Ekipman aracına erişiminiz yok" body='Envanteri görmek için Kullanıcı yetkilendirme ekranından "Ekipman › Envanteri görüntüleme" yetkisi verilmelidir.' />
        ) : meta.error || !meta.data ? (
          <ErrorState error={meta.error} onRetry={reload} />
        ) : (
          <EqProvider meta={meta.data} apiRef={eqApi} onGo={(s) => setSection(s as SectionKey)} onGoInventory={goInventory}>
            {section === "pano" ? <EqDashboardSection /> : null}
            {section === "envanter" ? <EqInventorySection filter={filter} setFilter={setFilter} filterSignal={filterSignal} publishBulk={setBulk} /> : null}
            {section === "zimmet" ? <EqHoldersSection /> : null}
            {section === "bakim" ? <EqMaintenanceSection /> : null}
            {section === "rezervasyon" ? <EqReservationsSection /> : null}
            {section === "gecmis" ? <EqHistorySection /> : null}
            {section === "ayarlar" && manage ? <EqSettingsSection onChanged={reload} /> : null}
            <TagSheet visible={tagOpen} onClose={() => setTagOpen(false)} onSubmit={openByCode} />
          </EqProvider>
        )}
      </AdminScreen>

      {meta.data ? (
        <>
          {selecting && bulk ? (
            <EqSelectionBar {...bulk} />
          ) : (
            <PillTabBar<string>
              app="ekipman"
              left={[
                { key: "pano", label: "Pano", icon: "speedometer-outline", iconOn: "speedometer" },
                { key: "envanter", label: "Envanter", icon: "cube-outline", iconOn: "cube" },
              ]}
              right={[
                { key: "zimmet", label: "Zimmet", icon: "person-outline", iconOn: "person", badge: t?.overdue_returns || undefined },
                { key: "menu", label: "Menü", icon: "grid-outline", iconOn: "grid", badge: maintCount || undefined },
              ]}
              value={menu || inMenuSection ? "menu" : section}
              onSelect={(key) => {
                if (key === "menu") setMenu(true);
                else setSection(key as SectionKey);
              }}
              onAdd={onAdd}
              addLabel={addLabel}
            />
          )}
          <EqMenu
            visible={menu}
            onClose={() => setMenu(false)}
            current={section}
            manage={manage}
            counts={{ bakim: maintCount || t?.maintenance_due || 0, rezervasyon: t?.reservations_upcoming ?? 0 }}
            alerts={{ bakim: maintCount > 0 }}
            onSelect={(key: MenuSection) => {
              setSection(key);
              setMenu(false);
            }}
            actions={menuActions}
          />
          <EqQuickAdd visible={quick} onClose={() => setQuick(false)} options={quickOptions} />
          <EqPicker visible={picker != null} onClose={() => setPicker(null)} mode={picker ?? "assign"} onPick={afterPick} />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  pad: { margin: layout.screenPadding, gap: layout.screenPadding },
});
