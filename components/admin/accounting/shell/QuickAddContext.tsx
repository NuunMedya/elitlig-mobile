/**
 * HIZLI EKLE BAĞLAMI — Muhasebe kabuğundaki (+) sayfasını her sekmeden açar.
 *
 * Sayfa `app/yonetim/araclar/muhasebe/_layout.tsx` içinde tek kez çizilir;
 * ekranlar yalnız `useQuickAdd().open()` çağırır.
 */

import { createContext, useContext } from "react";

export type QuickKind = "expense" | "income" | "transfer";

export interface QuickAddOptions {
  kind?: QuickKind;
  /** Hesap çipinin önceden seçileceği hesap (virmanda kaynak hesap). */
  accountId?: number;
}

export interface QuickAddApi {
  open: (options?: QuickAddOptions) => void;
}

export const QuickAddContext = createContext<QuickAddApi>({ open: () => undefined });

export const useQuickAdd = () => useContext(QuickAddContext);
