/**
 * MAÇ DEĞERLENDİRMELERİ — personel ve sosyal medya performans denetimi.
 *
 * Web: pages/management/evaluations/MatchEvaluations.js. Sekmeler yetkiye
 * göre açılır:
 *   Özet          dönem kartı, form kapsaması, rol ve kriter tabloları (evaluations.view)
 *   Maçlar        maç maç tablo: her rolün skoru / durumu (herkes)
 *   Personel      kişi bazında dönem tablosu → karne (evaluations.view)
 *   Bekleyenler   doldurulmamış formlar, en eski önce → "Doldur" (herkes)
 *   Formlar       maç ve hafta formlarını doldurma (herkes)
 *   Karşılaştırma iller / ligler / sezonlar endeksi (evaluations.view)
 *   Sorular       sorular, ağırlık, bonus / kesinti (evaluations.manage)
 *
 * Ortak süzgeçler başlık şeridindedir: dönem (hazır ya da özel aralık), il,
 * lig, sezon; tablo sekmelerinde ayrıca rol ve kişi. Lig seçilince sezon
 * listesi daralır, sezon seçilince ligi de seçilir (web ile aynı kural).
 */

import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { AdminScreen, DateSheet, OptionSheet } from "@/components/admin";
import { CompareTab } from "@/components/admin/evaluations/CompareTab";
import { FormsTab } from "@/components/admin/evaluations/FormsTab";
import { MatchTableTab } from "@/components/admin/evaluations/MatchTableTab";
import { PendingTab } from "@/components/admin/evaluations/PendingTab";
import { QuestionsTab } from "@/components/admin/evaluations/QuestionsTab";
import { StaffTableTab } from "@/components/admin/evaluations/StaffTableTab";
import { SummaryTab } from "@/components/admin/evaluations/SummaryTab";
import { Chip, ChipGroup, Tabs, type TabItem } from "@/components/ui";
import { hasAnyPermission } from "@/lib/admin/access";
import {
  CUSTOM_PERIOD,
  FALLBACK_AREAS,
  formatDay,
  getCityOptions,
  getCompetitionOptions,
  getEvalMeta,
  getPendingList,
  getStaffOptions,
  PERIOD_PRESETS,
  presetRange,
  tableKey,
  type PeriodKey,
  type TableFilter,
} from "@/lib/api/admin/evaluations";
import { useAuth } from "@/providers/AuthProvider";
import { colors, space, textScale, type } from "@/theme";

const PERMS = ["evaluations.view", "evaluations.submit", "evaluations.manage"] as const;

type TabKey = "summary" | "matches" | "staff" | "pending" | "forms" | "compare" | "questions";

const TABLE_TABS: TabKey[] = ["summary", "matches", "staff", "pending"];

export default function EvaluationsScreen() {
  const auth = useAuth();
  const canView = hasAnyPermission(auth.user, ["evaluations.view"]);
  const canSubmit = hasAnyPermission(auth.user, ["evaluations.submit"]);
  const canManage = hasAnyPermission(auth.user, ["evaluations.manage"]);

  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<TabKey>(
    params.tab === "questions" && canManage ? "questions" : canView ? "summary" : "pending"
  );
  const [period, setPeriod] = useState<PeriodKey | typeof CUSTOM_PERIOD>("30");
  const [custom, setCustom] = useState(() => presetRange("30"));
  const [cityId, setCityId] = useState("");
  const [leagueId, setLeagueId] = useState("");
  const [seasonId, setSeasonId] = useState("");
  const [area, setArea] = useState("");
  const [staffId, setStaffId] = useState("");
  // Özetteki karoya dokununca Maçlar sekmesi o durumla açılır.
  const [matchStatus, setMatchStatus] = useState<{ value: string; seq: number }>({ value: "", seq: 0 });
  const [sheet, setSheet] = useState<null | "period" | "from" | "to" | "city" | "league" | "season" | "area" | "staff">(null);

  const meta = useQuery({ queryKey: ["admin", "evaluations", "meta"], queryFn: getEvalMeta, staleTime: 300_000 });
  const cities = useQuery({ queryKey: ["admin", "evaluations", "cityOptions"], queryFn: getCityOptions, staleTime: 300_000 });
  const competitions = useQuery({
    queryKey: ["admin", "evaluations", "competitionOptions", cityId],
    queryFn: () => getCompetitionOptions(cityId),
    staleTime: 120_000,
  });

  const areas = meta.data?.areas?.length ? meta.data.areas : FALLBACK_AREAS;
  const nationwide = Boolean(cities.data?.nationwide);
  const cityItems = cities.data?.items ?? [];
  const showCityPicker = nationwide && cityItems.length > 1;
  const cityName = cityItems.find((c) => String(c.id) === cityId)?.name ?? null;
  const leagues = competitions.data?.leagues ?? [];
  const seasons = (competitions.data?.seasons ?? []).filter((s) => !leagueId || String(s.leagueId) === leagueId);
  const league = leagues.find((l) => String(l.id) === leagueId) ?? null;
  const season = (competitions.data?.seasons ?? []).find((s) => String(s.id) === seasonId) ?? null;

  const staffOptions = useQuery({ queryKey: ["admin", "evaluations", "staffOptions"], queryFn: getStaffOptions, staleTime: 300_000, enabled: sheet === "staff" || Boolean(staffId) });
  const staffName = staffOptions.data?.find((p) => String(p.id) === staffId)?.fullName ?? (staffId ? `Personel #${staffId}` : null);
  const areaLabel = areas.find((a) => a.key === area)?.label ?? null;

  const range = useMemo(() => (period === CUSTOM_PERIOD ? custom : presetRange(period)), [period, custom]);
  const scope = useMemo(() => ({ cityId, leagueId, seasonId }), [cityId, leagueId, seasonId]);
  const filter = useMemo<TableFilter>(() => ({ ...range, ...scope, area, staffId }), [range, scope, area, staffId]);

  // Bekleyenler sekmesindeki sayaç (aynı sorgu sekmede de kullanılır, önbellek ortak).
  const pending = useQuery({ queryKey: tableKey("pending", filter), queryFn: () => getPendingList(filter), staleTime: 60_000 });
  const pendingCount = pending.data ? pending.data.summary.slotCount + pending.data.summary.weekCount : 0;

  const pickLeague = (id: string) => {
    setLeagueId(id);
    // Lig değişince o lige ait olmayan sezon seçimi kalkar.
    const own = (competitions.data?.seasons ?? []).some((s) => String(s.id) === seasonId && String(s.leagueId) === id);
    if (!own) setSeasonId("");
  };
  const pickSeason = (id: string) => {
    setSeasonId(id);
    const owner = (competitions.data?.seasons ?? []).find((s) => String(s.id) === id)?.leagueId;
    if (owner) setLeagueId(String(owner));
  };
  const pickCity = (id: string) => {
    setCityId(id);
    setLeagueId("");
    setSeasonId("");
  };

  const tabs: TabItem<TabKey>[] = [
    ...(canView ? [{ key: "summary" as const, label: "Özet" }] : []),
    { key: "matches", label: "Maçlar" },
    ...(canView ? [{ key: "staff" as const, label: "Personel" }] : []),
    { key: "pending", label: "Bekleyenler", badge: pendingCount || undefined },
    { key: "forms", label: "Formlar" },
    ...(canView ? [{ key: "compare" as const, label: "Karşılaştırma" }] : []),
    ...(canManage ? [{ key: "questions" as const, label: "Sorular ve Ücretler" }] : []),
  ];
  const activeTab = tabs.some((t) => t.key === tab) ? tab : tabs[0].key;
  const tableTab = TABLE_TABS.includes(activeTab);
  const periodTab = tableTab || activeTab === "compare";
  const filterLabels = [cityName, league?.name, season?.name, ...(tableTab ? [areaLabel, staffName] : [])].filter(Boolean);
  const periodLabel =
    period === CUSTOM_PERIOD ? `${formatDay(custom.from, false)} – ${formatDay(custom.to, false)}` : PERIOD_PRESETS.find((p) => p.key === period)?.label ?? "Dönem";
  const activeCount = [cityId, leagueId, seasonId, ...(tableTab ? [area, staffId] : [])].filter(Boolean).length;
  const clearAll = () => {
    pickCity("");
    setArea("");
    setStaffId("");
  };

  const filters = (
    <ChipGroup scrollable contentPadding={0}>
      {periodTab ? <Chip size="sm" icon="calendar-outline" label={periodLabel} selected={period === CUSTOM_PERIOD} onPress={() => setSheet("period")} /> : null}
      {showCityPicker ? (
        <Chip size="sm" icon="location-outline" label={cityName ?? "Tüm iller"} selected={Boolean(cityId)} onPress={() => setSheet("city")} onDismiss={cityId ? () => pickCity("") : undefined} />
      ) : null}
      {leagues.length ? (
        <Chip size="sm" icon="trophy-outline" label={league?.name ?? "Tüm ligler"} selected={Boolean(leagueId)} onPress={() => setSheet("league")} onDismiss={leagueId ? () => pickLeague("") : undefined} />
      ) : null}
      {seasons.length || seasonId ? (
        <Chip size="sm" icon="albums-outline" label={season?.name ?? "Tüm sezonlar"} selected={Boolean(seasonId)} onPress={() => setSheet("season")} onDismiss={seasonId ? () => setSeasonId("") : undefined} />
      ) : null}
      {tableTab ? (
        <Chip size="sm" icon="layers-outline" label={areaLabel ?? "Tüm roller"} selected={Boolean(area)} onPress={() => setSheet("area")} onDismiss={area ? () => setArea("") : undefined} />
      ) : null}
      {tableTab ? (
        <Chip size="sm" icon="person-outline" label={staffName ?? "Tüm kişiler"} selected={Boolean(staffId)} onPress={() => setSheet("staff")} onDismiss={staffId ? () => setStaffId("") : undefined} />
      ) : null}
      {activeCount > 1 ? <Chip size="sm" icon="close-circle-outline" label={`Temizle (${activeCount})`} onPress={clearAll} /> : null}
    </ChipGroup>
  );

  return (
    <AdminScreen
      title="Maç değerlendirmeleri"
      subtitle="Personel ve sosyal medya performans formları"
      permission={PERMS}
      bottom={tabs.length > 1 ? <Tabs<TabKey> items={tabs} value={activeTab} onChange={setTab} distribute="scroll" /> : undefined}
    >
      {activeTab !== "questions" ? filters : null}
      {filterLabels.length && activeTab !== "questions" ? (
        <Text style={styles.filterNote} {...textScale.long}>
          Süzülüyor: {filterLabels.join(" · ")}
          {leagueId || seasonId ? ` · yalnız bu ${seasonId ? "sezonun" : "ligin"} maç formları sayılır.` : ""}
        </Text>
      ) : null}

      <View style={styles.body}>
        {activeTab === "summary" ? (
          <SummaryTab
            filter={filter}
            onOpenMatches={(status) => {
              setMatchStatus((prev) => ({ value: status ?? "", seq: prev.seq + 1 }));
              setTab("matches");
            }}
            onOpenPending={() => setTab("pending")}
          />
        ) : null}
        {activeTab === "matches" ? (
          <MatchTableTab key={matchStatus.seq} filter={filter} initialStatus={matchStatus.value} showCity={showCityPicker && !cityId} canSubmit={canSubmit} />
        ) : null}
        {activeTab === "staff" ? <StaffTableTab filter={filter} /> : null}
        {activeTab === "pending" ? <PendingTab filter={filter} showCity={showCityPicker && !cityId} canSubmit={canSubmit} /> : null}
        {activeTab === "forms" ? <FormsTab scope={scope} cityName={cityName} showCity={showCityPicker && !cityId} nationwide={showCityPicker} /> : null}
        {activeTab === "compare" ? (
          <CompareTab
            range={range}
            scope={scope}
            nationwide={nationwide}
            onOpenCity={(id) => {
              pickCity(id);
              setTab(canView ? "summary" : "matches");
            }}
            onOpenLeague={(id) => {
              pickLeague(id);
              setTab(canView ? "summary" : "matches");
            }}
            onOpenSeason={(id) => {
              pickSeason(id);
              setTab(canView ? "summary" : "matches");
            }}
          />
        ) : null}
        {activeTab === "questions" ? <QuestionsTab areas={areas} /> : null}
      </View>

      <OptionSheet<string>
        visible={sheet === "period"}
        onClose={() => setSheet(null)}
        title="Dönem"
        options={[
          ...PERIOD_PRESETS.map((p) => ({ value: p.key as string, label: p.label })),
          { value: CUSTOM_PERIOD, label: "Özel aralık…", hint: period === CUSTOM_PERIOD ? periodLabel : "Başlangıç ve bitiş günü seç" },
        ]}
        value={period}
        onSelect={(v) => {
          if (v === CUSTOM_PERIOD) {
            setCustom(range);
            setSheet("from");
            return;
          }
          if (v) setPeriod(v as PeriodKey);
          setSheet(null);
        }}
      />
      <DateSheet
        visible={sheet === "from"}
        onClose={() => setSheet(null)}
        title="Başlangıç günü"
        value={custom.from}
        onSelect={(v) => {
          if (v) {
            const from = v.slice(0, 10);
            setCustom((prev) => ({ from, to: prev.to < from ? from : prev.to }));
          }
          setSheet("to");
        }}
      />
      <DateSheet
        visible={sheet === "to"}
        onClose={() => setSheet(null)}
        title="Bitiş günü"
        value={custom.to}
        onSelect={(v) => {
          if (v) {
            const to = v.slice(0, 10);
            setCustom((prev) => (to < prev.from ? { from: to, to: prev.from } : { from: prev.from, to }));
          }
          setPeriod(CUSTOM_PERIOD);
          setSheet(null);
        }}
      />
      <OptionSheet<string>
        visible={sheet === "area"}
        onClose={() => setSheet(null)}
        title="Rol"
        clearable
        options={areas.map((a) => ({ value: a.key, label: a.label, hint: a.period === "week" ? "Haftalık" : null }))}
        value={area || null}
        onSelect={(v) => {
          setArea((v as string | null) ?? "");
          setSheet(null);
        }}
      />
      <OptionSheet<string>
        visible={sheet === "staff"}
        onClose={() => setSheet(null)}
        title="Kişi"
        searchable
        clearable
        options={(staffOptions.data ?? []).map((p) => ({
          value: String(p.id),
          label: p.fullName,
          hint: [p.duties.map((d) => areas.find((a) => a.key === d)?.label ?? d).join(", "), p.status !== "active" ? "pasif" : null].filter(Boolean).join(" · ") || null,
        }))}
        value={staffId || null}
        onSelect={(v) => {
          setStaffId((v as string | null) ?? "");
          setSheet(null);
        }}
      />
      <OptionSheet<string>
        visible={sheet === "city"}
        onClose={() => setSheet(null)}
        title="İl"
        searchable
        clearable
        options={cityItems.map((c) => ({ value: String(c.id), label: c.name }))}
        value={cityId || null}
        onSelect={(v) => {
          pickCity((v as string | null) ?? "");
          setSheet(null);
        }}
      />
      <OptionSheet<string>
        visible={sheet === "league"}
        onClose={() => setSheet(null)}
        title="Lig"
        searchable
        clearable
        options={leagues.map((l) => ({
          value: String(l.id),
          label: `${l.name}${l.archived ? " (arşiv)" : ""}`,
          hint: showCityPicker && !cityId ? l.city : null,
        }))}
        value={leagueId || null}
        onSelect={(v) => {
          pickLeague((v as string | null) ?? "");
          setSheet(null);
        }}
      />
      <OptionSheet<string>
        visible={sheet === "season"}
        onClose={() => setSheet(null)}
        title="Sezon"
        searchable
        clearable
        options={seasons.map((s) => ({ value: String(s.id), label: `${s.name}${s.archived ? " (arşiv)" : ""}`, hint: leagueId ? null : s.leagueName }))}
        value={seasonId || null}
        onSelect={(v) => {
          pickSeason((v as string | null) ?? "");
          setSheet(null);
        }}
      />
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.md },
  filterNote: { ...type.caption, color: colors.textSecondary },
});
