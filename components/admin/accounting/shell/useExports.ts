/**
 * DIŞA AKTAR — web Muhasebe başlığındaki "Excel'e aktar" işlemlerinin mobil
 * karşılığı. Her seçenek veriyi o anda çeker, CSV'ye çevirir ve sistem paylaşım
 * sayfasını açar (Excel, Drive, WhatsApp, e-posta).
 */

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

import type { SheetAction } from "@/components/admin";
import { shareCsv } from "@/components/admin/accounting/share";
import { nationalStatementKey } from "@/components/admin/accounting/useNational";
import { useToast } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import {
  NATIONAL_PRESETS,
  getLedger,
  getProjectCosts,
  getRecurring,
  ledgerCsv,
  ledgerPeriodRange,
  nationalCitiesCsv,
  nationalLinesCsv,
  naStatement,
  projectCostsCsv,
  recurringCsv,
  todayKey,
} from "@/lib/api/admin/accounting";

export function useExportActions(hasTr: boolean): SheetAction[] {
  const toast = useToast();
  const qc = useQueryClient();

  const run = useCallback(
    async (work: () => Promise<{ name: string; csv: string; empty: boolean }>) => {
      try {
        const out = await work();
        if (out.empty) {
          toast.show({ message: "Dışa aktarılacak kayıt yok.", tone: "neutral" });
          return;
        }
        await shareCsv(out.name, out.csv);
      } catch (error) {
        toast.show({ message: errorText(error), tone: "danger" });
      }
    },
    [toast]
  );

  return useMemo<SheetAction[]>(() => {
    const day = todayKey();
    return [
      {
        label: "Hareketler (son 12 ay)",
        icon: "receipt-outline",
        onPress: () =>
          void run(async () => {
            const range = ledgerPeriodRange("last_12", new Date());
            const data = await getLedger({ from: range.from || undefined, to: range.to || undefined });
            return { name: `hareketler-${range.from || "tum"}-${range.to || day}.csv`, csv: ledgerCsv(data.items), empty: !data.items.length };
          }),
      },
      {
        label: "Düzenli ödemeler",
        icon: "repeat-outline",
        onPress: () =>
          void run(async () => {
            const data = await getRecurring();
            return { name: `duzenli-odemeler-${day}.csv`, csv: recurringCsv(data.items || []), empty: !(data.items || []).length };
          }),
      },
      {
        label: "Proje maliyetleri",
        icon: "git-network-outline",
        onPress: () =>
          void run(async () => {
            const data = await getProjectCosts();
            return { name: `proje-maliyetleri-${day}.csv`, csv: projectCostsCsv(data.items), empty: !data.items.length };
          }),
      },
      {
        label: "Türkiye geneli · iller (bu yıl)",
        icon: "earth-outline",
        hidden: !hasTr,
        onPress: () =>
          void run(async () => {
            const range = NATIONAL_PRESETS[0].range();
            const data = await qc.fetchQuery({ queryKey: nationalStatementKey(range), queryFn: () => naStatement(range), staleTime: 30_000 });
            return { name: `turkiye-muhasebe-${range.from}-${range.to}.csv`, csv: nationalCitiesCsv(data), empty: !data.cities.length };
          }),
      },
      {
        label: "Türkiye geneli · sezon satırları (bu yıl)",
        icon: "list-outline",
        hidden: !hasTr,
        onPress: () =>
          void run(async () => {
            const range = NATIONAL_PRESETS[0].range();
            const data = await qc.fetchQuery({ queryKey: nationalStatementKey(range), queryFn: () => naStatement(range), staleTime: 30_000 });
            return { name: `turkiye-muhasebe-satirlar-${range.from}-${range.to}.csv`, csv: nationalLinesCsv(data), empty: !data.cities.length };
          }),
      },
    ];
  }, [run, hasTr, qc]);
}
