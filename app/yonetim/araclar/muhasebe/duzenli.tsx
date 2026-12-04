/**
 * DÜZENLİ ÖDEMELER — web Muhasebe → Düzenli Ödemeler. Menüden açılır.
 *
 * Fatura, kira, maaş, abonelik, taksit: ay gezgini + beklenen / ödenen halkası,
 * geciken dönemler en üstte, tek dokunuşla "Ödendi", yeni düzenli ödeme ekleme.
 * Raporlar içindeki "Düzenli" sekmesiyle aynı bileşen (RecurringTab) kullanılır.
 */

import { useQueryClient } from "@tanstack/react-query";
import React, { useState } from "react";

import { AdminScreen } from "@/components/admin";
import { RecurringTab } from "@/components/admin/accounting/RecurringTab";
import { MonthBar } from "@/components/admin/accounting/shell/period";
import { currentPeriod, monthLabel, shiftPeriod } from "@/lib/api/admin/accounting";

export default function RecurringScreen() {
  const qc = useQueryClient();
  const [month, setMonth] = useState(currentPeriod());
  return (
    <AdminScreen
      app="muhasebe"
      title="Düzenli ödemeler"
      subtitle="Fatura · kira · maaş · abonelik"
      onRefresh={() => void qc.invalidateQueries({ queryKey: ["admin", "ledger", "recurring"] })}
    >
      <MonthBar label={monthLabel(month)} onPrev={() => setMonth((m) => shiftPeriod(m, -1))} onNext={() => setMonth((m) => shiftPeriod(m, 1))} />
      <RecurringTab month={month} compact />
    </AdminScreen>
  );
}
