/**
 * EKİPMAN → KATEGORİ VE KONUM (web Settings; yalnız equipment.manage).
 * Ağaçlar girintili listelenir; ekleme / düzenleme alttan açılan formda,
 * silme onaylıdır (içindeki kartlar bir üst düzeye taşınır).
 */

import { useQueryClient } from "@tanstack/react-query";
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Panel, confirmAction, useAdminMutation } from "@/components/admin";
import { Button, Touchable } from "@/components/ui";
import Ionicons from "@expo/vector-icons/Ionicons";
import { LOCATION_KINDS, eqKeys, removeEqCategory, removeEqLocation, seedEqCategories, type EqCategory, type EqLocation } from "@/lib/api/admin/equipment";
import { colors, hairline, space, textScale, type } from "@/theme";

import { EqScroll } from "./shell/parts";
import { useEq } from "./EqKit";
import { CategorySheet, LocationSheet } from "./EqSheets";

export function EqSettingsSection({ onChanged }: { onChanged: () => void }) {
  const eq = useEq();
  const client = useQueryClient();
  const meta = eq.meta;
  const [cat, setCat] = useState<{ open: boolean; row: EqCategory | null }>({ open: false, row: null });
  const [loc, setLoc] = useState<{ open: boolean; row: EqLocation | null }>({ open: false, row: null });
  const done = () => {
    void client.invalidateQueries({ queryKey: eqKeys.all });
    onChanged();
  };
  const seed = useAdminMutation((_: void) => seedEqCategories(), { success: (r) => (r.added ? `${r.added} kategori eklendi.` : "Önerilen kategoriler zaten var."), onSuccess: done });
  const delCat = useAdminMutation((id: number) => removeEqCategory(id), { success: "Silindi.", onSuccess: done });
  const delLoc = useAdminMutation((id: number) => removeEqLocation(id), { success: "Silindi.", onSuccess: done });

  const askDelete = async (kind: "cat" | "loc", row: EqCategory | EqLocation) => {
    const ok = await confirmAction({
      title: kind === "cat" ? "Kategoriyi sil" : "Konumu sil",
      message: `"${row.path}" silinsin mi? İçindeki ${row.item_count ?? 0} ekipman ve alt ${kind === "cat" ? "kategoriler" : "konumlar"} bir üst düzeye taşınır.`,
      confirmLabel: "Sil",
      destructive: true,
    });
    if (!ok) return;
    if (kind === "cat") delCat.mutate(row.id);
    else delLoc.mutate(row.id);
  };

  return (
    <>
      <EqScroll onRefresh={done} refreshing={false}>
        <Panel title="Kategoriler" action={{ label: "Önerilenleri ekle", onPress: () => seed.mutate() }}>
          <Text style={styles.hint} {...textScale.dense}>Amortisman ömrü ve bakım aralığı kategoriye girilirse alt kategoriler ve kartlar devralır.</Text>
          {meta.categories.map((c) => (
            <TreeRow
              key={c.id}
              depth={c.depth}
              name={c.name}
              sub={`${c.item_count ? `${c.item_count} kart` : ""}${c.life_years ? ` · ${c.life_years} yıl` : ""}${c.maintenance_days ? ` · bakım ${c.maintenance_days} gün` : ""}`.replace(/^ · /, "")}
              onEdit={() => setCat({ open: true, row: c })}
              onDelete={() => void askDelete("cat", c)}
            />
          ))}
          {!meta.categories.length ? <Text style={styles.hint} {...textScale.dense}>Henüz kategori yok.</Text> : null}
          <Button label="Kategori ekle" icon="add" size="sm" variant="secondary" onPress={() => setCat({ open: true, row: null })} />
        </Panel>
        <Panel title="Konumlar">
          <Text style={styles.hint} {...textScale.dense}>
            Şehir › depo › raf gibi iç içe konumlar kurun; araçlar ve sahalar da konum olabilir.{meta.scope?.nationwide ? "" : ` Eklediğiniz konumlar ${meta.scope?.city_name || "ilinize"} bağlanır.`}
          </Text>
          {meta.locations.map((l) => (
            <TreeRow
              key={l.id}
              depth={l.depth}
              name={l.name}
              sub={`${LOCATION_KINDS[l.kind ?? ""] ?? ""}${l.item_count ? ` · ${l.item_count} kart` : ""}${l.address ? ` · ${l.address}` : ""}`.replace(/^ · /, "")}
              onEdit={l.can_edit ? () => setLoc({ open: true, row: l }) : undefined}
              onDelete={l.can_edit ? () => void askDelete("loc", l) : undefined}
            />
          ))}
          {!meta.locations.length ? <Text style={styles.hint} {...textScale.dense}>Henüz konum yok.</Text> : null}
          <Button label="Konum ekle" icon="add" size="sm" variant="secondary" onPress={() => setLoc({ open: true, row: null })} />
        </Panel>
        <Panel title="Kapsam ve yetkiler">
          <Text style={styles.hint} {...textScale.dense}>
            Kapsamınız: {meta.scope?.nationwide ? "Türkiye geneli" : `${meta.scope?.city_name || "ilinizin"} envanteri + genel envanter`}. Yetkiler (Kullanıcı yetkilendirme › Ekipman): görüntüleme ve arıza bildirme · zimmet / rezervasyon / bakım · kart ve ayar yönetimi.
          </Text>
        </Panel>
      </EqScroll>
      <CategorySheet visible={cat.open} onClose={() => setCat((s) => ({ ...s, open: false }))} meta={meta} category={cat.row} />
      <LocationSheet visible={loc.open} onClose={() => setLoc((s) => ({ ...s, open: false }))} meta={meta} location={loc.row} />
    </>
  );
}

function TreeRow({ depth, name, sub, onEdit, onDelete }: { depth: number; name: string; sub?: string; onEdit?: () => void; onDelete?: () => void }) {
  return (
    <View style={[styles.row, { paddingLeft: depth * space.lg }]}>
      <View style={styles.rowText}>
        <Text style={styles.name} numberOfLines={1} {...textScale.dense}>{name}</Text>
        {sub ? <Text style={styles.sub} numberOfLines={1} {...textScale.dense}>{sub}</Text> : null}
      </View>
      {onEdit ? (
        <Touchable onPress={onEdit} style={styles.icon} accessibilityRole="button" accessibilityLabel={`${name} düzenle`}>
          <Ionicons name="create-outline" size={20} color={colors.brandAccent} />
        </Touchable>
      ) : null}
      {onDelete ? (
        <Touchable onPress={onDelete} style={styles.icon} accessibilityRole="button" accessibilityLabel={`${name} sil`}>
          <Ionicons name="trash-outline" size={20} color={colors.danger} />
        </Touchable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hint: { ...type.bodySm, color: colors.textTertiary, paddingBottom: space.sm },
  row: { flexDirection: "row", alignItems: "center", minHeight: 48, borderTopWidth: hairline, borderTopColor: colors.separator },
  rowText: { flex: 1, gap: 1 },
  name: { ...type.h4, color: colors.textPrimary },
  sub: { ...type.caption, color: colors.textTertiary },
  icon: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
