/**
 * KALEM SEÇİCİ — alt çubuktaki (+) ve menü eylemleri için: zimmet verilecek,
 * rezerve edilecek, arıza bildirilecek ya da bakım kaydı açılacak kalemi
 * aramayla bulur. Zimmet ve rezervasyonda birden çok kalem seçilir; arıza ve
 * bakımda dokunmak yeter. Zimmette yalnız depodaki kalemler listelenir.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { BottomSheet, Button, EmptyState, ErrorState, Input, SkeletonCard, Touchable } from "@/components/ui";
import { STATUS_META, eqKeys, listEqItems, type EqItem } from "@/lib/api/admin/equipment";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { colors, hairline, layout, radius, space, textScale, type } from "@/theme";

const APP = TOOL_APPS.ekipman;

export type PickMode = "assign" | "reserve" | "fault" | "maint";

const COPY: Record<PickMode, { title: string; hint: string; cta: string; multi: boolean }> = {
  assign: { title: "Zimmet verilecek kalem", hint: "Depodaki kalemler listelenir. Birden çok kalem seçebilirsiniz.", cta: "Zimmetle", multi: true },
  reserve: { title: "Rezerve edilecek kalem", hint: "Maç ya da etkinlik için ayırmak istediğiniz kalemleri seçin.", cta: "Rezerve et", multi: true },
  fault: { title: "Arızalı kalem", hint: "Arıza bildirilecek kalemi seçin.", cta: "", multi: false },
  maint: { title: "Bakım kaydı", hint: "Bakım ya da onarım kaydı açılacak kalemi seçin.", cta: "", multi: false },
};

export function EqPicker({ visible, onClose, mode, onPick }: { visible: boolean; onClose: () => void; mode: PickMode; onPick: (items: EqItem[]) => void }) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<EqItem[]>([]);
  const copy = COPY[mode];
  useEffect(() => {
    if (!visible) {
      setQ("");
      setPicked([]);
    }
  }, [visible]);
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  const query = useQuery({
    queryKey: [...eqKeys.all, "picker", mode, debounced],
    queryFn: () => listEqItems({ q: debounced || undefined, status: mode === "assign" ? "in_stock" : undefined, page_size: 40, sort: "name" }),
    enabled: visible,
  });
  const items = query.data?.items ?? [];
  const has = (id: number) => picked.some((p) => p.id === id);
  const press = (item: EqItem) => {
    if (!copy.multi) {
      onPick([item]);
      return;
    }
    setPicked((cur) => (cur.some((p) => p.id === item.id) ? cur.filter((p) => p.id !== item.id) : [...cur, item]));
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={copy.title}
      snap="full"
      footer={copy.multi ? <Button label={picked.length ? `${copy.cta} (${picked.length})` : copy.cta} icon="arrow-forward" disabled={!picked.length} onPress={() => onPick(picked)} fullWidth /> : undefined}
    >
      <View style={styles.body}>
        <Text style={styles.hint} {...textScale.dense}>
          {copy.hint}
        </Text>
        <Input variant="search" value={q} onChangeText={setQ} placeholder="Ad, etiket no, seri no…" autoCorrect={false} autoCapitalize="none" />
        {query.isLoading ? (
          [0, 1, 2].map((i) => <SkeletonCard key={i} />)
        ) : query.error ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} variant="inline" />
        ) : !items.length ? (
          <EmptyState variant="inline" compact icon="cube-outline" title={debounced ? "Eşleşen kalem yok" : mode === "assign" ? "Depoda kalem yok" : "Kalem yok"} body={debounced ? "Aramayı değiştirin." : undefined} />
        ) : (
          items.map((item) => {
            const on = has(item.id);
            const st = STATUS_META[item.status];
            return (
              <Touchable
                key={item.id}
                feedback="row"
                haptic="selection"
                onPress={() => press(item)}
                style={[styles.row, on ? { borderColor: APP.accent, backgroundColor: APP.accentSoft } : null]}
                accessibilityRole={copy.multi ? "checkbox" : "button"}
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${item.name}, ${item.asset_tag}, ${st.label}`}
              >
                {copy.multi ? (
                  <View style={[styles.mark, on ? { backgroundColor: APP.accent, borderColor: APP.accent } : null]}>{on ? <Ionicons name="checkmark" size={16} color={APP.onAccent} /> : null}</View>
                ) : (
                  <Ionicons name={st.icon} size={20} color={colors.textTertiary} />
                )}
                <View style={styles.text}>
                  <Text style={styles.title} numberOfLines={1} {...textScale.dense}>
                    {item.name}
                  </Text>
                  <Text style={styles.sub} numberOfLines={1} {...textScale.dense}>
                    {item.asset_tag}
                    {item.location_path ? ` · ${item.location_path}` : ""}
                    {copy.multi ? "" : ` · ${st.label}`}
                  </Text>
                </View>
              </Touchable>
            );
          })
        )}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.sm, paddingBottom: layout.screenPadding },
  hint: { ...type.bodySm, color: colors.textSecondary },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 56, padding: space.md, borderRadius: radius.lg, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  mark: { width: 26, height: 26, borderRadius: radius.pill, borderWidth: 2, borderColor: colors.textTertiary, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, minWidth: 0, gap: 1 },
  title: { ...type.h4, color: colors.textPrimary },
  sub: { ...type.caption, color: colors.textTertiary },
});
