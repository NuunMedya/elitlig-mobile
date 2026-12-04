/**
 * ARAÇLAR → EKİPMAN (web /yonetim/araclar/ekipman — tools/equipment/*)
 *
 * Organizasyonun ortak demirbaş envanteri. Alt menü (araç kabuğu):
 *   Pano · Envanter · Zimmet (kimde ne var) · Bakım · Rezervasyon ·
 *   Hareketler · Ayarlar (kategori ve konum; yalnız equipment.manage).
 *
 * Etiket / barkod: kamera paketi (expo-camera) kurulu olmadığından okuma
 * elle girişle yapılır (başlıktaki barkod simgesi); el tipi okuyucu ya da
 * etiketteki /ekipman/EQ-0042 bağlantısı da aynı kartı açar.
 *
 * Yetki: equipment.view (kapıda); düğmeler equipment.assign / equipment.manage
 * (sunucunun `meta.permissions` yanıtı). Sunucu her yazmada yeniden denetler.
 */

import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StyleSheet } from "react-native";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { AdminScreen } from "@/components/admin";
import { EqProvider, EQ_ROUTE, type EqApi } from "@/components/admin/equipment/EqKit";
import { EqDashboardSection, EqHistorySection, EqHoldersSection, EqMaintenanceSection, EqReservationsSection } from "@/components/admin/equipment/EqBoards";
import { EqInventorySection } from "@/components/admin/equipment/EqInventory";
import { EqSettingsSection } from "@/components/admin/equipment/EqSettings";
import { TagSheet } from "@/components/admin/equipment/EqSheets";
import { ToolFab } from "@/components/admin/tools/ToolApp";
import { ToolSectionBar, useToolSection, type ToolSectionDef } from "@/components/admin/tools/ToolSectionBar";
import { EmptyState, ErrorState, Skeleton, useToast } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { eqKeys, getEqDashboard, getEqMeta, lookupEqItem, type EqFilter } from "@/lib/api/admin/equipment";
import { ApiError } from "@/lib/http";
import { layout } from "@/theme";

type SectionKey = "pano" | "envanter" | "zimmet" | "bakim" | "rezervasyon" | "gecmis" | "ayarlar";
const PERMS = ["equipment.view"];

export default function EquipmentScreen() {
  const router = useRouter();
  const toast = useToast();
  const params = useLocalSearchParams<{ etiket?: string }>();
  const meta = useQuery({ queryKey: [...eqKeys.all, "meta"], queryFn: getEqMeta, retry: false });
  const dash = useQuery({ queryKey: [...eqKeys.all, "dashboard"], queryFn: getEqDashboard, enabled: Boolean(meta.data) });
  const eqApi = useRef<EqApi | null>(null);
  const [tagOpen, setTagOpen] = useState(false);
  const [preset, setPreset] = useState<{ filter: Partial<EqFilter> | null; key: number }>({ filter: null, key: 0 });
  const t = dash.data?.totals;
  const manage = Boolean(meta.data?.permissions.manage);

  const sections: ToolSectionDef<SectionKey>[] = useMemo(() => {
    const maint = (t?.maintenance_overdue ?? 0) + (t?.open_faults ?? 0);
    return [
      { key: "pano", label: "Pano", icon: "speedometer-outline" },
      { key: "envanter", label: "Envanter", icon: "cube-outline", badge: t?.items },
      { key: "zimmet", label: "Kimde ne var", short: "Zimmet", icon: "person-outline", badge: t?.overdue_returns || t?.open_assignments, alert: Boolean(t?.overdue_returns) },
      { key: "bakim", label: "Bakım", icon: "construct-outline", badge: maint || t?.maintenance_due, alert: maint > 0 },
      { key: "rezervasyon", label: "Rezervasyon", short: "Rezerve", icon: "calendar-outline", badge: t?.reservations_upcoming },
      { key: "gecmis", label: "Hareketler", icon: "time-outline" },
      { key: "ayarlar", label: "Kategori ve konum", short: "Ayarlar", icon: "git-network-outline", hidden: !manage },
    ];
  }, [t, manage]);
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
    (filter: Record<string, unknown>) => {
      setPreset((p) => ({ filter: { status: [], ...filter } as Partial<EqFilter>, key: p.key + 1 }));
      setSection("envanter");
    },
    [setSection]
  );

  const forbidden = meta.error instanceof ApiError && meta.error.status === 403;
  const reload = () => {
    void meta.refetch();
    void dash.refetch();
  };

  return (
    <AdminScreen
      app="ekipman"
      title="Ekipman"
      subtitle={meta.data ? `${meta.data.scope?.nationwide ? "Türkiye geneli" : `${meta.data.scope?.city_name || "İl"} + genel`} envanter` : "Envanter, zimmet, rezervasyon ve bakım"}
      permission={PERMS}
      scroll={false}
      actions={meta.data ? [{ icon: "barcode-outline", onPress: () => setTagOpen(true), accessibilityLabel: "Etiket ya da barkod ile ekipman aç" }] : undefined}
      appTabs={meta.data ? <ToolSectionBar app="ekipman" sections={sections} value={section} onChange={setSection} /> : undefined}
      overlay={
        meta.data && manage && (section === "envanter" || section === "pano") ? (
          <ToolFab app="ekipman" icon="add" label="Yeni ekipman" accessibilityLabel="Yeni ekipman ekle" onPress={() => eqApi.current?.edit(null)} />
        ) : null
      }
    >
      {meta.isLoading ? (
        <Skeleton height={120} style={styles.pad} />
      ) : forbidden ? (
        <EmptyState icon="lock-closed-outline" title="Ekipman aracına erişiminiz yok" body='Envanteri görmek için Kullanıcı yetkilendirme ekranından "Ekipman › Envanteri görüntüleme" yetkisi verilmelidir.' />
      ) : meta.error || !meta.data ? (
        <ErrorState error={meta.error} onRetry={reload} />
      ) : (
        <EqProvider meta={meta.data} apiRef={eqApi} onGo={(s) => setSection(s as SectionKey)} onGoInventory={goInventory}>
          {section === "pano" ? <EqDashboardSection /> : null}
          {section === "envanter" ? <EqInventorySection preset={preset.filter} presetKey={preset.key} /> : null}
          {section === "zimmet" ? <EqHoldersSection /> : null}
          {section === "bakim" ? <EqMaintenanceSection /> : null}
          {section === "rezervasyon" ? <EqReservationsSection /> : null}
          {section === "gecmis" ? <EqHistorySection /> : null}
          {section === "ayarlar" && manage ? <EqSettingsSection onChanged={reload} /> : null}
          <TagSheet visible={tagOpen} onClose={() => setTagOpen(false)} onSubmit={openByCode} />
        </EqProvider>
      )}
    </AdminScreen>
  );
}

const styles = StyleSheet.create({ pad: { margin: layout.screenPadding } });
