/**
 * EKİPMAN ETİKET SAYFASI (web /ekipman/:tag → ?bolum=envanter&etiket=EQ-0042)
 *
 * Etiketteki kısa bağlantı: etiket no, barkod ya da seri no ile kartı bulur
 * ve doğrudan ekipman kartına yönlendirir. Bulunamazsa nedenini söyler ve
 * envantere dönmeyi önerir. Yetki: equipment.view.
 */

import { useQuery } from "@tanstack/react-query";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import React from "react";

import { AdminScreen } from "@/components/admin";
import { EQ_ROUTE } from "@/components/admin/equipment/EqKit";
import { EmptyState, Skeleton } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { eqKeys, lookupEqItem } from "@/lib/api/admin/equipment";

export default function EquipmentTagScreen() {
  const { tag } = useLocalSearchParams<{ tag: string }>();
  const router = useRouter();
  const code = String(tag ?? "").trim();
  const query = useQuery({ queryKey: [...eqKeys.all, "lookup", code], queryFn: () => lookupEqItem(code), enabled: Boolean(code), retry: false });

  if (query.data) return <Redirect href={{ pathname: `${EQ_ROUTE}/kalem/[id]`, params: { id: String(query.data.id) } } as never} />;
  return (
    <AdminScreen app="ekipman" title={code || "Etiket"} subtitle="Ekipman etiketi" permission={["equipment.view"]} scroll={false}>
      {query.isLoading ? (
        <Skeleton height={120} />
      ) : (
        <EmptyState
          icon="barcode-outline"
          title="Ekipman bulunamadı"
          body={query.error ? errorText(query.error, "Etiket çözülemedi.") : "Bu etiket numarasına ait kart yok."}
          action={{ label: "Envantere git", onPress: () => router.replace(EQ_ROUTE as never) }}
        />
      )}
    </AdminScreen>
  );
}
