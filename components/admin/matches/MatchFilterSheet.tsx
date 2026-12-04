/**
 * MAÇ SÜZGEÇLERİ — alttan açılan sayfa (web: Editor_Matches.js araç çubuğu).
 * Saha, tarih (ön ayar ya da özel aralık), "istatistiği eksik", "sonucu eksik"
 * ve sıralama. Değişiklikler "Uygula" ile işlenir; "Temizle" hepsini sıfırlar.
 */

import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { DateField, SelectField, ToggleField } from "@/components/admin";
import { BottomSheet, Button, Chip, ChipGroup } from "@/components/ui";
import { colors, space, textScale, type } from "@/theme";

import { DATE_PRESETS, DEFAULT_MATCH_FILTERS, SORT_OPTIONS, type DatePreset, type MatchFilters } from "./matchFilters";

export function MatchFilterSheet({
  visible,
  value,
  venues,
  counts,
  onClose,
  onApply,
}: {
  visible: boolean;
  value: MatchFilters;
  venues: string[];
  counts: { noStats: number; noScore: number };
  onClose: () => void;
  onApply: (next: MatchFilters) => void;
}) {
  const [draft, setDraft] = useState<MatchFilters>(value);
  useEffect(() => {
    if (visible) setDraft(value);
  }, [visible, value]);
  const set = (patch: Partial<MatchFilters>) => setDraft((d) => ({ ...d, ...patch }));

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Maç süzgeçleri"
      snap="full"
      footer={
        <View style={styles.footer}>
          <Button label="Temizle" variant="ghost" onPress={() => setDraft(DEFAULT_MATCH_FILTERS)} style={styles.footerButton} />
          <Button label="Uygula" icon="checkmark" onPress={() => onApply(draft)} style={styles.footerButton} />
        </View>
      }
    >
      <View style={styles.sheet}>
        <SelectField<string>
          label="Saha"
          value={draft.venue}
          onChange={(v) => set({ venue: v })}
          options={venues.map((v) => ({ value: v, label: v }))}
          placeholder="Tüm sahalar"
          clearable
          icon="location-outline"
        />

        <Text style={styles.label} {...textScale.dense}>
          TARİH
        </Text>
        <ChipGroup contentPadding={0}>
          {DATE_PRESETS.map((p) => (
            <Chip
              key={p.key || "all"}
              label={p.label}
              selected={draft.date === p.key}
              onPress={() => set({ date: p.key as DatePreset, ...(p.key !== "custom" ? { from: null, to: null } : {}) })}
            />
          ))}
        </ChipGroup>
        {draft.date === "custom" ? (
          <>
            <DateField label="Başlangıç" value={draft.from} onChange={(v) => set({ from: v })} clearable placeholder="Başlangıç yok" />
            <DateField label="Bitiş" value={draft.to} onChange={(v) => set({ to: v })} clearable placeholder="Bitiş yok" />
          </>
        ) : null}

        <Text style={styles.label} {...textScale.dense}>
          EKSİKLER
        </Text>
        <ToggleField label={`Sonucu eksik (${counts.noScore})`} value={draft.noScore} onChange={(v) => set({ noScore: v })} hint="Tarihi geçmiş, skoru girilmemiş maçlar." />
        <ToggleField label={`İstatistiği eksik (${counts.noStats})`} value={draft.noStats} onChange={(v) => set({ noStats: v })} hint="Oyuncu istatistiği girilmemiş maçlar." />

        <Text style={styles.label} {...textScale.dense}>
          SIRALAMA
        </Text>
        <ChipGroup contentPadding={0}>
          {SORT_OPTIONS.map((s) => (
            <Chip key={s.key} label={s.label} selected={draft.sort === s.key} onPress={() => set({ sort: s.key })} />
          ))}
        </ChipGroup>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: space.md, paddingBottom: space.xl },
  label: { ...type.labelSm, color: colors.textTertiary, marginTop: space.sm },
  footer: { flexDirection: "row", gap: space.sm },
  footerButton: { flex: 1 },
});
