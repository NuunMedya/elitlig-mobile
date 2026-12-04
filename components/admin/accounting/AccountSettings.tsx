/**
 * HESAP AYARLARI — Hesaplar listesinin "Hesap aç" akışı ile hesap ayrıntısının
 * ayar menüsünü (Düzenle · Yetkiler · Arşivle · Sil) tek yerde toplar.
 *
 * `const settings = useAccountSettings(meta)` → `settings.openNew()`,
 * `settings.openMenu(hesap)`; `settings.element` ekranın içinde bir kez çizilir.
 * Silinen/arşivlenen hesap için `onGone` çağrılır (ayrıntı sayfası geri döner).
 */

import React, { useState } from "react";

import { ActionSheet, confirmAction, useAdminMutation, type SheetAction } from "@/components/admin";
import { AccessSheet, AccountSheet } from "@/components/admin/accounting/financeSheets";
import {
  createAccount,
  removeAccount,
  setAccountAccess,
  updateAccount,
  type FinanceAccount,
} from "@/lib/api/admin/accounting";

type Meta = React.ComponentProps<typeof AccountSheet>["meta"];

export function useAccountSettings(meta: Meta | undefined, { onGone }: { onGone?: () => void } = {}) {
  const [menu, setMenu] = useState<FinanceAccount | null>(null);
  const [editing, setEditing] = useState<FinanceAccount | "new" | null>(null);
  const [access, setAccess] = useState<FinanceAccount | null>(null);

  const invalidate = [["admin", "finance"]];
  const save = useAdminMutation(
    ({ body, id }: { body: Parameters<typeof createAccount>[0]; id?: number }) => (id ? updateAccount(id, body) : createAccount(body)),
    { success: (_r, v) => (v.id ? "Hesap güncellendi." : "Hesap açıldı."), invalidate, silentError: true }
  );
  const saveAccess = useAdminMutation(({ id, body }: { id: number; body: Parameters<typeof setAccountAccess>[1] }) => setAccountAccess(id, body), {
    success: "Hesap yetkileri kaydedildi.",
    invalidate,
    silentError: true,
  });
  const archive = useAdminMutation((a: FinanceAccount) => updateAccount(a.id, { archived: true } as never), {
    success: (_r, a) => `"${a.name}" arşivlendi.`,
    invalidate,
  });
  const remove = useAdminMutation((a: FinanceAccount) => removeAccount(a.id), {
    success: (res) => (res?.archived ? res.message || "Hesap arşivlendi." : "Hesap kaldırıldı."),
    invalidate,
  });

  const actions = (a: FinanceAccount): SheetAction[] => [
    { label: "Düzenle", icon: "create-outline", onPress: () => setEditing(a) },
    { label: "Yetkiler", icon: "shield-checkmark-outline", hint: a.shared_with ? `${a.shared_with} kişi / rol / ekip` : "Kimler görür, kimler kayıt girer", onPress: () => setAccess(a) },
    { label: "Arşivle", icon: "archive-outline", onPress: () => void archive.mutateAsync(a).then(() => onGone?.()).catch(() => undefined) },
    {
      label: "Sil",
      icon: "trash-outline",
      danger: true,
      hint: "Hareketi varsa arşivlenir",
      onPress: async () => {
        if (await confirmAction({ title: "Hesap kaldırılsın mı?", message: `"${a.name}" kaldırılacak. Hareket ya da virman geçmişi varsa arşivlenir.`, confirmLabel: "Kaldır", destructive: true })) {
          void remove.mutateAsync(a).then(() => onGone?.()).catch(() => undefined);
        }
      },
    },
  ];

  const element = (
    <>
      <ActionSheet visible={menu != null} onClose={() => setMenu(null)} title={menu ? `${menu.name} · Hesap ayarları` : undefined} actions={menu ? actions(menu) : []} />
      {meta ? (
        <AccountSheet
          visible={editing != null}
          onClose={() => setEditing(null)}
          account={editing && editing !== "new" ? editing : null}
          meta={meta}
          onSubmit={(body) => save.mutateAsync({ body, id: editing && editing !== "new" ? editing.id : undefined })}
        />
      ) : null}
      <AccessSheet visible={access != null} account={access} onClose={() => setAccess(null)} onSubmit={(body) => saveAccess.mutateAsync({ id: access!.id, body })} />
    </>
  );

  return { openNew: () => setEditing("new"), openMenu: (a: FinanceAccount) => setMenu(a), element };
}
