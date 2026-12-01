/**
 * MAÇLAR — alt çubuğun beşinci sekmesi (accounting.* yetkisi). Gövde
 * `components/admin/accounting/match/MatchAccounting.tsx`'tedir; Genel Bakış ve
 * Raporlar görünümleri Raporlar → Maç raporları altındadır.
 */

import { MatchAccounting } from "@/components/admin/accounting/match/MatchAccounting";

export default function MatchAccountingScreen() {
  return <MatchAccounting mode="main" />;
}
