/**
 * HABERLER — alttan açılan sayfalar: liste süzgeçleri ve "Yapay zekâ ile
 * haftalık özet taslağı" (web NewsManager.js: openWeekly / generateWeekly).
 */

import { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { SelectField, ToggleField } from "@/components/admin";
import { BottomSheet, Button, Chip, ChipGroup } from "@/components/ui";
import { WEEKLY_PERIODS, WEEKLY_TONES, type ScopeCity, type ScopeLeague, type ScopeSeason } from "@/lib/api/admin/news";
import { colors, space, textScale, type } from "@/theme";

export interface Catalog {
  cities: ScopeCity[];
  leagues: ScopeLeague[];
  seasons: ScopeSeason[];
}

/** Liste süzgeçleri — hepsi yüklenen haberler üzerinde istemcide uygulanır. */
export interface NewsListFilters {
  /** 0 = Türkiye geneli; null = hepsi. */
  cityId: number | null;
  leagueId: number | null;
  seasonId: number | null;
  period: "" | "7" | "30" | "90" | "month";
  noCover: boolean;
  pinned: boolean;
}

export const EMPTY_NEWS_FILTERS: NewsListFilters = { cityId: null, leagueId: null, seasonId: null, period: "", noCover: false, pinned: false };

export const NEWS_PERIODS: { value: NewsListFilters["period"]; label: string }[] = [
  { value: "", label: "Tüm zamanlar" },
  { value: "7", label: "Son 7 gün" },
  { value: "30", label: "Son 30 gün" },
  { value: "90", label: "Son 3 ay" },
  { value: "month", label: "Bu ay" },
];

export const activeNewsFilterCount = (f: NewsListFilters) =>
  Number(f.cityId != null) + Number(f.leagueId != null) + Number(f.seasonId != null) + Number(Boolean(f.period)) + Number(f.noCover) + Number(f.pinned);

export function applyNewsFilters<T extends { city_id: number | null; league_id: number | null; season_id: number | null; cover_image_url: string | null; pinned: boolean; published_at: string | null; created_at: string }>(
  items: T[],
  f: NewsListFilters,
  now = new Date(),
): T[] {
  const from = (() => {
    if (!f.period) return null;
    if (f.period === "month") return new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    return now.getTime() - Number(f.period) * 86_400_000;
  })();
  return items.filter((n) => {
    if (f.cityId != null && (f.cityId === 0 ? n.city_id != null : n.city_id !== f.cityId)) return false;
    if (f.leagueId != null && n.league_id !== f.leagueId) return false;
    if (f.seasonId != null && n.season_id !== f.seasonId) return false;
    if (f.noCover && n.cover_image_url) return false;
    if (f.pinned && !n.pinned) return false;
    if (from != null) {
      const t = new Date(n.published_at || n.created_at).getTime();
      if (!(t >= from)) return false;
    }
    return true;
  });
}

const TÜRKIYE = 0;

function useScopeOptions(catalog: Catalog | undefined, cityId: number | null, leagueId: number | null) {
  return useMemo(() => {
    const cities = (catalog?.cities ?? []).map((c) => ({ value: c.id, label: c.city_name }));
    const leagues = (catalog?.leagues ?? [])
      .filter((l) => cityId != null && cityId !== TÜRKIYE && l.city_id === cityId)
      .map((l) => ({ value: l.id, label: l.league_name }));
    const seasons = (catalog?.seasons ?? [])
      .filter((s) => leagueId != null && s.league_id === leagueId)
      .map((s) => ({ value: s.id, label: s.season_name }));
    return { cities, leagues, seasons };
  }, [catalog, cityId, leagueId]);
}

export function NewsFilterSheet({
  visible,
  value,
  catalog,
  nationwide,
  onClose,
  onApply,
}: {
  visible: boolean;
  value: NewsListFilters;
  catalog?: Catalog;
  nationwide: boolean;
  onClose: () => void;
  onApply: (next: NewsListFilters) => void;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    if (visible) setDraft(value);
  }, [visible, value]);
  const opts = useScopeOptions(catalog, draft.cityId, draft.leagueId);
  const cityOptions = [{ value: TÜRKIYE, label: "Türkiye geneli haberler" }, ...opts.cities];

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Haber süzgeçleri"
      snap="full"
      footer={
        <View style={styles.footer}>
          <Button label="Temizle" variant="ghost" onPress={() => setDraft(EMPTY_NEWS_FILTERS)} style={styles.footerButton} />
          <Button label="Uygula" icon="checkmark" onPress={() => onApply(draft)} style={styles.footerButton} />
        </View>
      }
    >
      <View style={styles.sheet}>
        {nationwide ? (
          <SelectField<number>
            label="İl"
            value={draft.cityId}
            onChange={(v) => setDraft((d) => ({ ...d, cityId: v, leagueId: null, seasonId: null }))}
            options={cityOptions}
            placeholder="Tüm iller"
            clearable
            icon="location-outline"
          />
        ) : null}
        <SelectField<number>
          label="Lig"
          value={draft.leagueId}
          onChange={(v) => setDraft((d) => ({ ...d, leagueId: v, seasonId: null }))}
          options={opts.leagues}
          placeholder={draft.cityId ? "Tüm ligler" : "Önce il seçin"}
          disabled={!draft.cityId}
          clearable
          icon="trophy-outline"
        />
        <SelectField<number>
          label="Sezon"
          value={draft.seasonId}
          onChange={(v) => setDraft((d) => ({ ...d, seasonId: v }))}
          options={opts.seasons}
          placeholder={draft.leagueId ? "Tüm sezonlar" : "Önce lig seçin"}
          disabled={!draft.leagueId}
          clearable
          icon="calendar-outline"
        />
        <Text style={styles.label} {...textScale.dense}>
          DÖNEM
        </Text>
        <ChipGroup contentPadding={0}>
          {NEWS_PERIODS.map((p) => (
            <Chip key={p.value || "all"} label={p.label} selected={draft.period === p.value} onPress={() => setDraft((d) => ({ ...d, period: p.value }))} />
          ))}
        </ChipGroup>
        <ToggleField label="Yalnız kapaksız haberler" value={draft.noCover} onChange={(v) => setDraft((d) => ({ ...d, noCover: v }))} hint="Kapak görseli olmayanlar." />
        <ToggleField label="Yalnız sabitlenenler" value={draft.pinned} onChange={(v) => setDraft((d) => ({ ...d, pinned: v }))} hint="Listenin başına sabitlenmiş haberler." />
        <Text style={styles.note} {...textScale.long}>
          Süzgeçler yüklenen haberler üzerinde çalışır; aşağı kaydırdıkça daha eski haberler de süzülür.
        </Text>
      </View>
    </BottomSheet>
  );
}

export interface WeeklyForm {
  cityId: number | null;
  leagueId: number | null;
  seasonId: number | null;
  days: string;
  tone: string;
}

export const EMPTY_WEEKLY: WeeklyForm = { cityId: null, leagueId: null, seasonId: null, days: "7", tone: "" };

export function WeeklyDraftSheet({
  visible,
  catalog,
  nationwide,
  ownCityId,
  busy,
  onClose,
  onCreate,
}: {
  visible: boolean;
  catalog?: Catalog;
  nationwide: boolean;
  ownCityId: number | null;
  busy: boolean;
  onClose: () => void;
  onCreate: (form: WeeklyForm) => void;
}) {
  const [form, setForm] = useState<WeeklyForm>(EMPTY_WEEKLY);
  useEffect(() => {
    if (visible) setForm({ ...EMPTY_WEEKLY, cityId: nationwide ? null : ownCityId });
  }, [visible, nationwide, ownCityId]);
  const cityId = nationwide ? form.cityId : ownCityId;
  const opts = useScopeOptions(catalog, cityId, form.leagueId);

  return (
    <BottomSheet
      visible={visible}
      onClose={() => !busy && onClose()}
      title="Haftalık özet taslağı"
      snap="full"
      footer={
        <View style={styles.footer}>
          <Button label="Vazgeç" variant="ghost" disabled={busy} onPress={onClose} style={styles.footerButton} />
          <Button
            label={busy ? "Yazılıyor…" : "Taslağı oluştur"}
            icon="sparkles-outline"
            loading={busy}
            onPress={() => onCreate({ ...form, cityId })}
            style={styles.footerButton}
          />
        </View>
      }
    >
      <View style={styles.sheet}>
        <Text style={styles.note} {...textScale.long}>
          Seçili kapsamda oynanan maçların skorlarından, gollerinden ve puan durumundan bir haber yazılır ve taslak olarak kaydedilir. Okuyup düzenledikten sonra yayına alın.
        </Text>
        {nationwide ? (
          <SelectField<number>
            label="İl"
            value={form.cityId}
            onChange={(v) => setForm((f) => ({ ...f, cityId: v, leagueId: null, seasonId: null }))}
            options={opts.cities}
            placeholder="Tüm iller"
            clearable
            icon="location-outline"
          />
        ) : null}
        <SelectField<number>
          label="Lig"
          value={form.leagueId}
          onChange={(v) => setForm((f) => ({ ...f, leagueId: v, seasonId: null }))}
          options={opts.leagues}
          placeholder={cityId ? "Tüm ligler" : "Önce il seçin"}
          disabled={!cityId}
          clearable
          icon="trophy-outline"
        />
        <SelectField<number>
          label="Sezon"
          value={form.seasonId}
          onChange={(v) => setForm((f) => ({ ...f, seasonId: v }))}
          options={opts.seasons}
          placeholder={form.leagueId ? "Tüm sezonlar" : "Önce lig seçin"}
          disabled={!form.leagueId}
          clearable
          icon="calendar-outline"
        />
        <Text style={styles.label} {...textScale.dense}>
          DÖNEM
        </Text>
        <ChipGroup contentPadding={0}>
          {WEEKLY_PERIODS.map((p) => (
            <Chip key={p.value} label={p.label} selected={form.days === p.value} onPress={() => setForm((f) => ({ ...f, days: p.value }))} />
          ))}
        </ChipGroup>
        <Text style={styles.label} {...textScale.dense}>
          TON
        </Text>
        <ChipGroup contentPadding={0}>
          {WEEKLY_TONES.map((t) => (
            <Chip key={t.label} label={t.label} selected={form.tone === t.value} onPress={() => setForm((f) => ({ ...f, tone: t.value }))} />
          ))}
        </ChipGroup>
        {busy ? (
          <Text style={styles.note} {...textScale.long}>
            Yazılıyor… bir dakika kadar sürebilir; ekranı kapatmayın.
          </Text>
        ) : null}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: space.md, paddingBottom: space.xl },
  label: { ...type.labelSm, color: colors.textTertiary, marginTop: space.sm },
  note: { ...type.caption, color: colors.textTertiary },
  footer: { flexDirection: "row", gap: space.sm },
  footerButton: { flex: 1 },
});
