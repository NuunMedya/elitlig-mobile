import { useQuery } from "@tanstack/react-query";
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { SelectField } from "@/components/admin";
import type { ShowSlot } from "@/lib/admin/callDesk";
import { getLeagueOptions, salesKeys, type LeagueOption } from "@/lib/api/admin/sales";
import { useScope } from "@/providers/ScopeProvider";
import { colors, space, textScale, type } from "@/theme";

const NONE = "yok";
const valueOf = (x: { league_id: number; season_id: number }) => `${x.league_id}:${x.season_id}`;

/**
 * Maçın yazılacağı lig ve sezon. Sunucunun önerisi hazır gelir ve nedeni
 * yazılır; öneri yoksa görevli seçer. Üst menüde açık olan lig kendiliğinden
 * kullanılmaz, yalnız eski sunucuda seçenek olarak sunulur. Seçim, saat
 * değişse de korunur.
 */
export function useLeagueChoice({ sales, city, cityId, slot, who, enabled, initial }: { sales: boolean; city?: number; cityId: number | null; slot: ShowSlot | null; who: { kind: string; id: number } | null; enabled: boolean; initial?: LeagueIds | null }) {
  const scope = useScope();
  const [chosen, setChosen] = useState<string | null>(initial ? valueOf(initial) : null);
  const on = enabled && Boolean(slot);
  const query = useQuery({
    queryKey: salesKeys.league(city, slot?.key ?? "", who ? `${who.kind}:${who.id}` : ""),
    queryFn: () => getLeagueOptions({ venue_id: slot!.venueId, date: slot!.date, hour: slot!.hour, minute: slot!.minute, kind: who?.kind, id: who?.id, city_id: city }),
    enabled: on && sales,
    staleTime: 60_000,
  });
  const inScope: LeagueOption[] =
    (cityId == null || cityId === scope.cityId) && scope.leagueId && scope.seasonId ? [{ league_id: scope.leagueId, season_id: scope.seasonId, league_name: scope.leagueLabel || "Lig", season_name: scope.seasonLabel || "Sezon" }] : [];
  const items = query.data?.items ?? (!sales || query.data === null ? inScope : []);
  const suggested = query.data?.suggested ?? null;
  // Listede kalmayan eski seçim gönderilmez.
  const kept = chosen === NONE || items.some((x) => valueOf(x) === chosen) ? chosen : null;
  const value = kept ?? (suggested ? valueOf(suggested) : null);
  const ids = value && value !== NONE ? items.find((x) => valueOf(x) === value) : undefined;
  const loading = on && sales && query.isLoading;

  const field = !on ? null : (
    <View style={s.gap}>
      <SelectField<string>
        label="Lig ve sezon"
        value={value}
        onChange={(v) => setChosen(v)}
        options={[...items.map((x) => ({ value: valueOf(x), label: `${x.league_name}, ${x.season_name}` })), { value: NONE, label: "Ligsiz kaydet" }]}
        placeholder={loading ? "Yükleniyor…" : "Lig ve sezon seçin"}
        disabled={loading}
      />
      <Text style={s.hint} {...textScale.long}>
        {query.error ? "Ligler yüklenemedi. Ligsiz kaydedip fikstüre sonra Program’dan ekleyebilirsiniz." : value === NONE ? "Maç fikstüre eklenmez; sonra Program’dan eklenir." : !kept && suggested ? `Öneri: ${suggested.reason}.` : value ? "Maç bu ligin fikstürüne eklenir." : "Maçın hangi ligde oynanacağını seçin."}
      </Text>
    </View>
  );
  return { field, ready: !on || Boolean(value), ids: on && ids ? { league_id: ids.league_id, season_id: ids.season_id } : null };
}
export interface LeagueIds {
  league_id: number;
  season_id: number;
}

const s = StyleSheet.create({
  gap: { gap: space.xs },
  hint: { ...type.caption, color: colors.textSecondary },
});
