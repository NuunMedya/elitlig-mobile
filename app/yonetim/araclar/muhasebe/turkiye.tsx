/**
 * TÜRKİYE GENELİ MUHASEBE — web Muhasebe → Türkiye Geneli
 * (nationalAccounting/NationalAccounting.js).
 *
 * Merkezin illerden alacağı maç başı ücretlerin defteri.
 *   İller          — devreden, maç, tahakkuk, tahsilat, kalan borç, son ödeme;
 *                    ile dokununca il hesabı (ay ay, sezon satırları, düzeltme)
 *   Aylık tablo    — il × ay: maç sayısı, tahakkuk, tahsilat ya da bakiye
 *   Tahsilatlar    — hangi tarihte hangi ilden ne alındığı
 *   Maç başı ücret — genel / il / il + sezon (bayilik) tarifeleri
 * Tahakkuk = oynanan maç × maç başı ücret. Satır tutarı elle düzeltilir,
 * aya ek kalem (eksi: indirim) eklenir.
 *
 * ERİŞİM: national_accounting.view + Türkiye geneli rol (sunucu
 * NATIONWIDE_ONLY ile reddeder). Yazma: national_accounting.manage.
 * Aylık tablo telefonda il başına ay şeridi olarak çizilir (web'de matris).
 *
 * DÜZEN: en üstte Türkiye toplamları (koyu sahne: sayarak gelen ödemesi gereken ·
 * ödenen · kalan borç + tahsilat çubuğu), hemen altında İller listesi. Her il kartı
 * web tablosunun bütün sütunlarını taşır (devreden, maç, tahakkuk, tahsilat, kalan
 * borç, son ödeme) ve kalan borca / tahakkuka / tahsilata / ada göre sıralanır.
 * Dönem, hesap şeridi ve ekle düğmeleri listenin altında / başlıktadır. Özet'teki
 * Türkiye kartı aynı sorguyu (useNationalStatement) paylaşır.
 */

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { AdminScreen, Panel, RecordCard, StatRow, confirmAction, useAdminMutation } from "@/components/admin";
import { CityDetail, MonthRangeFields, NaEntrySheet, NaRateSheet, NationalWarnings, type NaEntryDialog } from "@/components/admin/accounting/national";
import { AccountStrip, Muted, Note } from "@/components/admin/accounting/parts";
import { CityCard, NationalStage } from "@/components/admin/accounting/ozet/NationalParts";
import { PillTabs } from "@/components/admin/accounting/shell/PillTabs";
import { NATIONAL_KEY, useNationalStatement } from "@/components/admin/accounting/useNational";
import { TransferSheet } from "@/components/admin/accounting/financeSheets";
import { shareCsv } from "@/components/admin/accounting/share";
import { Button, Chip, ChipGroup, EmptyState, Input, Reveal, SegmentedControl, SkeletonCard, Tabs, Touchable } from "@/components/ui";
import { hasAnyPermission } from "@/lib/admin/access";
import { errorText } from "@/lib/admin/errors";
import { formatDate } from "@/lib/admin/format";
import {
  NATIONAL_ACCOUNTING_PERMISSIONS,
  NATIONAL_PRESETS,
  RATE_SCOPES,
  createTransfer,
  isNationwideRole,
  listAccounts,
  monthLabel,
  money,
  naCreateEntry,
  naCreateRate,
  naOptions,
  naRates,
  naRemoveEntry,
  naRemoveRate,
  naUpdateEntry,
  naUpdateRate,
  nationalCitiesCsv,
  nationalLinesCsv,
  shortMonth,
  type NaEntry,
  type NaEntryBody,
  type NaOptions,
  type NaRate,
  type NaRateBody,
} from "@/lib/api/admin/accounting";
import { useAuth } from "@/providers/AuthProvider";
import { colors, radius, space, textScale, type, upperTR } from "@/theme";

type Tab = "cities" | "monthly" | "payments" | "rates";
type Metric = "matchCount" | "due" | "paid" | "balance";
const EMPTY_OPTIONS: NaOptions = { cities: [], seasons: [], paymentMethods: [], kinds: [] };
const KEY = NATIONAL_KEY;
type CitySort = "balance" | "due" | "paid" | "matchCount" | "name";

export default function NationalAccountingScreen() {
  const auth = useAuth();
  const qc = useQueryClient();
  const nationwide = isNationwideRole(auth.user);
  const canManage = hasAnyPermission(auth.user, ["national_accounting.manage"]);
  const [tab, setTab] = useState<Tab>("cities");
  const [preset, setPreset] = useState("year");
  const [range, setRange] = useState(() => NATIONAL_PRESETS[0].range());
  const [cityId, setCityId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<CitySort>("balance");
  const [metric, setMetric] = useState<Metric>("matchCount");
  const [entry, setEntry] = useState<NaEntryDialog | null>(null);
  const [rate, setRate] = useState<{ rate?: NaRate; initial?: Partial<NaRate> } | null>(null);
  const [transfer, setTransfer] = useState(false);

  const statement = useNationalStatement(range, nationwide);
  const rates = useQuery({ queryKey: [...KEY, "rates"], queryFn: naRates, enabled: nationwide });
  const opts = useQuery({ queryKey: [...KEY, "options"], queryFn: naOptions, enabled: nationwide, staleTime: 10 * 60_000 });
  const accounts = useQuery({ queryKey: ["admin", "finance", "accounts"], queryFn: () => listAccounts(), retry: false });
  const options = { ...EMPTY_OPTIONS, ...(opts.data || {}) };
  const data = statement.data;
  const totals = data?.totals;
  const rateList = rates.data?.items || [];
  const city = data && cityId ? data.cities.find((c) => c.cityId === cityId) || null : null;
  const visibleCities = useMemo(() => {
    const n = search.trim().toLocaleLowerCase("tr-TR");
    const list = data ? data.cities.filter((c) => !n || c.name.toLocaleLowerCase("tr-TR").includes(n)) : [];
    return [...list].sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name, "tr") : b[sort] - a[sort] || a.name.localeCompare(b.name, "tr")));
  }, [data, search, sort]);

  const invalidate = [[...KEY], ["admin", "finance"]];
  const saveEntry = useAdminMutation(({ body, id }: { body: NaEntryBody; id?: number | null }) => (id ? naUpdateEntry(id, body) : naCreateEntry(body)), {
    success: (r) => r?.message || "Kaydedildi.",
    invalidate,
    silentError: true,
  });
  const removeEntry = useAdminMutation((id: number) => naRemoveEntry(id), { success: "Kayıt silindi.", invalidate });
  const saveRate = useAdminMutation(({ body, id }: { body: NaRateBody; id?: number }) => (id ? naUpdateRate(id, body) : naCreateRate(body)), {
    success: (r) => r?.message || "Kaydedildi.",
    invalidate,
    silentError: true,
  });
  const removeRate = useAdminMutation((id: number) => naRemoveRate(id), { success: "Maç başı ücret silindi.", invalidate });
  const saveTransfer = useAdminMutation((v: { body: Parameters<typeof createTransfer>[0]; message: string }) => createTransfer(v.body), {
    success: (_r, v) => v.message,
    invalidate: [["admin", "finance"]],
    silentError: true,
  });

  const addEntry = (kind: "payment" | "charge") => setEntry({ kind, initial: city ? { cityId: city.cityId } : {} });
  const editEntry = (e: NaEntry) => setEntry({ kind: e.kind, initial: e, id: e.id });
  const askRemoveEntry = async () => {
    if (!entry?.id) return;
    if (await confirmAction({ title: "Bu kayıt silinsin mi?", confirmLabel: "Sil", destructive: true })) {
      removeEntry.mutate(entry.id);
      setEntry(null);
    }
  };
  const askRemoveRate = async () => {
    if (!rate?.rate) return;
    if (await confirmAction({ title: "Maç başı ücret silinsin mi?", message: "Hesaplar kalan tarifelere göre yeniden yapılır.", confirmLabel: "Sil", destructive: true })) {
      removeRate.mutate(rate.rate.id);
      setRate(null);
    }
  };

  const refresh = () => void qc.invalidateQueries({ queryKey: [...KEY] });

  return (
    <AdminScreen
      app="muhasebe"
      title={city ? `${city.name} hesabı` : "Türkiye Geneli"}
      subtitle="İl tahsilatları ve maç başı ücretler"
      permission={NATIONAL_ACCOUNTING_PERMISSIONS}
      onRefresh={refresh}
      refreshing={statement.isRefetching}
      actions={[
        ...(canManage && nationwide
          ? [
              { icon: "cash-outline" as const, accessibilityLabel: "Tahsilat ekle", onPress: () => addEntry("payment") },
              { icon: "add" as const, accessibilityLabel: "Kalem ekle", onPress: () => addEntry("charge") },
            ]
          : []),
        ...(data && !city
          ? [{ icon: "share-outline" as const, accessibilityLabel: "İller CSV paylaş", onPress: () => void shareCsv(`turkiye-muhasebe-${data.range.from}-${data.range.to}.csv`, nationalCitiesCsv(data)) }]
          : []),
      ]}
    >
      {!nationwide ? (
        <EmptyState icon="lock-closed-outline" title="Türkiye geneli yetkililere açık" body="Türkiye geneli muhasebe yalnızca Türkiye geneli rollere açıktır." variant="inline" />
      ) : (
        <>
          {city ? <Button label="Tüm iller" icon="arrow-back" variant="ghost" size="sm" onPress={() => setCityId(null)} /> : null}

          {data && totals && !city ? (
            <Reveal index={0}>
              <NationalStage data={data} />
            </Reveal>
          ) : null}

          {!city ? (
            <Tabs
              items={[
                { key: "cities", label: "İller" },
                { key: "monthly", label: "Aylık tablo" },
                { key: "payments", label: "Tahsilatlar" },
                { key: "rates", label: "Maç başı ücretler" },
              ]}
              value={tab}
              onChange={setTab}
              distribute="scroll"
            />
          ) : null}

          {statement.isLoading && !data ? (
            <>
              <SkeletonCard />
              <SkeletonCard />
            </>
          ) : statement.error && !data ? (
            <Note tone="danger" icon="alert-circle-outline" text={errorText(statement.error)} action={{ label: "Tekrar dene", onPress: refresh }} />
          ) : !data || !totals ? null : city ? (
            <CityDetail
              city={city}
              options={options}
              canManage={canManage}
              onEditEntry={editEntry}
              onOverride={(line) =>
                setEntry({
                  kind: "override",
                  initial: { cityId: line.cityId, period: line.period, seasonId: line.seasonId, amount: line.override ? line.override.amount : line.calculated, note: line.override?.note || "", line },
                  id: line.override?.id ?? null,
                })
              }
              onAddRate={(initial) => setRate({ initial })}
              onEditRate={(r) => setRate({ rate: r })}
            />
          ) : (
            <>
              <NationalWarnings unassigned={data.unassignedMatches} noRates={!rates.isLoading && !rateList.length} canManage={canManage} onRates={() => setTab("rates")} />

              {tab === "cities" ? (
                <>
                  <PillTabs
                    scroll
                    items={[
                      { key: "balance", label: "Kalan borç" },
                      { key: "due", label: "Ödemesi gereken" },
                      { key: "paid", label: "Ödenen" },
                      { key: "matchCount", label: "Maç" },
                      { key: "name", label: "Ad" },
                    ]}
                    value={sort}
                    onChange={setSort}
                  />
                  <Input variant="search" leadingIcon="search" value={search} onChangeText={setSearch} placeholder="İl ara" autoCapitalize="none" />
                  {visibleCities.length ? (
                    visibleCities.map((c, i) => <CityCard key={c.cityId} city={c} index={i} replayKey={`${range.from}-${range.to}`} onPress={() => setCityId(c.cityId)} />)
                  ) : (
                    <Muted>Bu dönemde maçı ya da hesabı olan il yok.</Muted>
                  )}
                  <View style={styles.totalCard}>
                    <Text style={styles.totalTitle} {...textScale.dense}>
                      Türkiye toplamı
                    </Text>
                    <View style={styles.totalGrid}>
                      <Total label="Devreden" value={money(totals.opening)} />
                      <Total label="Maç" value={String(totals.matchCount)} />
                      <Total label="Tahakkuk" value={money(totals.due)} />
                      <Total label="Tahsilat" value={money(totals.paid)} color={colors.win} />
                      <Total label="Kalan borç" value={money(totals.balance)} color={totals.balance > 0 ? colors.danger : colors.win} />
                    </View>
                  </View>
                  <Button label="Sezon satırları CSV" icon="share-outline" size="sm" variant="ghost" onPress={() => void shareCsv(`turkiye-muhasebe-satirlar-${data.range.from}-${data.range.to}.csv`, nationalLinesCsv(data))} />
                </>
              ) : null}

              {tab === "monthly" ? (
                <Panel title="İl × ay">
                  <SegmentedControl
                    items={[
                      { key: "matchCount", label: "Maç" },
                      { key: "due", label: "Tahakkuk" },
                      { key: "paid", label: "Tahsilat" },
                      { key: "balance", label: "Bakiye" },
                    ]}
                    value={metric}
                    onChange={setMetric}
                    stretch
                    size="sm"
                  />
                  {data.cities.map((c) => (
                    <View key={c.cityId} style={styles.matrixRow}>
                      <Touchable onPress={() => setCityId(c.cityId)} style={styles.matrixHead} accessibilityRole="button">
                        <Text style={styles.strong} {...textScale.dense}>
                          {c.name}
                        </Text>
                        <Text style={styles.num} {...textScale.dense}>
                          {metric === "matchCount" ? c.matchCount : money(metric === "balance" ? c.balance : c[metric])}
                        </Text>
                      </Touchable>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cells}>
                        {c.months.map((m) => (
                          <View key={m.period} style={styles.cell}>
                            <Text style={styles.cellLabel} {...textScale.badge}>
                              {shortMonth(m.period)}
                            </Text>
                            <Text style={[styles.cellValue, metric === "balance" ? { color: m.balance > 0 ? colors.danger : m.balance < 0 ? colors.win : colors.textPrimary } : null]} {...textScale.badge}>
                              {metric === "matchCount" ? m.matchCount || "·" : m[metric] ? money(m[metric]) : "·"}
                            </Text>
                          </View>
                        ))}
                      </ScrollView>
                    </View>
                  ))}
                  {metric !== "balance" ? (
                    <View style={styles.matrixRow}>
                      <View style={styles.matrixHead}>
                        <Text style={styles.strong} {...textScale.dense}>
                          Toplam
                        </Text>
                        <Text style={styles.num} {...textScale.dense}>
                          {metric === "matchCount" ? totals.matchCount : money(totals[metric])}
                        </Text>
                      </View>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cells}>
                        {data.monthly.map((m) => (
                          <View key={m.period} style={styles.cell}>
                            <Text style={styles.cellLabel} {...textScale.badge}>
                              {shortMonth(m.period)}
                            </Text>
                            <Text style={styles.cellValue} {...textScale.badge}>
                              {metric === "matchCount" ? m.matchCount : money(m[metric])}
                            </Text>
                          </View>
                        ))}
                      </ScrollView>
                    </View>
                  ) : null}
                </Panel>
              ) : null}

              {tab === "payments" ? (
                <Panel title={`Tahsilatlar · toplam ${money(totals.paid)}`}>
                  {data.payments.length ? (
                    data.payments.map((e) => (
                      <RecordCard
                        key={e.id}
                        title={e.cityName || "İl"}
                        subtitle={[options.paymentMethods.find((m) => m.key === e.paymentMethod)?.label, e.title, e.note].filter(Boolean).join(" · ") || null}
                        meta={formatDate(e.date)}
                        icon="cash-outline"
                        iconTone="win"
                        value={money(e.amount)}
                        valueTone="win"
                        onPress={canManage ? () => editEntry(e) : () => setCityId(e.cityId)}
                        onLongPress={() => setCityId(e.cityId)}
                      />
                    ))
                  ) : (
                    <Muted>Bu dönemde tahsilat yok.</Muted>
                  )}
                </Panel>
              ) : null}

              {tab === "rates" ? (
                <Panel title="Maç başı ücretler" action={canManage ? { label: "Ücret ekle", onPress: () => setRate({}) } : undefined}>
                  <Muted>Her il + ay + sezon için en özel ücret uygulanır: il + sezon &gt; il &gt; genel. Ücret değişince yeni ücreti başladığı aydan itibaren ekleyin; önceki aylar eski ücretle kalır.</Muted>
                  {rateList.length ? (
                    rateList.map((r) => (
                      <RecordCard
                        key={r.id}
                        title={r.cityName || "Tüm iller"}
                        subtitle={[r.seasonName ? `${r.seasonName}${r.leagueName ? ` · ${r.leagueName}` : ""}` : null, r.validFrom ? `${monthLabel(r.validFrom)}'dan itibaren` : "Baştan beri", r.note].filter(Boolean).join(" · ")}
                        icon="pricetag-outline"
                        value={money(r.fee)}
                        badges={[{ label: RATE_SCOPES[r.scope] || r.scope, tone: r.scope === "season" ? "brand" : r.scope === "city" ? "info" : "neutral" }]}
                        onPress={canManage ? () => setRate({ rate: r }) : undefined}
                      />
                    ))
                  ) : (
                    <Muted>Henüz ücret tanımlanmadı.</Muted>
                  )}
                </Panel>
              ) : null}
            </>
          )}
        </>
      )}

      {nationwide ? (
        <>
          <ChipGroup scrollable contentPadding={0}>
            {NATIONAL_PRESETS.map((p) => (
              <Chip key={p.key} label={p.label} size="sm" selected={preset === p.key} onPress={() => { setPreset(p.key); setRange(p.range()); }} />
            ))}
          </ChipGroup>
          <MonthRangeFields from={range.from} to={range.to} onChange={(r) => { setPreset("custom"); setRange(r); }} />
          {accounts.data ? <AccountStrip accounts={(accounts.data.items || []).filter((a) => !a.archived)} scope="national" onTransfer={() => setTransfer(true)} /> : null}
        </>
      ) : null}

      <NaEntrySheet
        dialog={entry}
        options={options}
        onClose={() => setEntry(null)}
        onSave={(body, id) => saveEntry.mutateAsync({ body, id })}
        onDelete={entry?.id ? () => void askRemoveEntry() : undefined}
      />
      <NaRateSheet
        visible={rate != null}
        rate={rate?.rate}
        initial={rate?.initial}
        options={options}
        onClose={() => setRate(null)}
        onSave={(body, id) => saveRate.mutateAsync({ body, id })}
        onDelete={rate?.rate ? () => void askRemoveRate() : undefined}
      />
      <TransferSheet
        visible={transfer}
        onClose={() => setTransfer(false)}
        accounts={(accounts.data?.items || []).filter((a) => !a.archived)}
        onSubmit={(body, message) => saveTransfer.mutateAsync({ body, message })}
      />
    </AdminScreen>
  );
}

function Total({ label, value, color = colors.textPrimary }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.totalCell}>
      <Text style={styles.totalLabel} numberOfLines={1} {...textScale.badge}>
        {upperTR(label)}
      </Text>
      <Text style={[styles.totalValue, { color }]} numberOfLines={1} adjustsFontSizeToFit {...textScale.badge}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  totalCard: { gap: space.sm, padding: space.lg, borderRadius: radius.xl, backgroundColor: colors.surface2 },
  totalTitle: { ...type.h3, color: colors.textPrimary },
  totalGrid: { flexDirection: "row", flexWrap: "wrap", rowGap: space.md },
  totalCell: { width: "33.33%", gap: space.xxs, paddingRight: space.xs },
  totalLabel: { ...type.micro, color: colors.textTertiary },
  totalValue: { ...type.tableNumStrong },
  strong: { ...type.label, color: colors.textPrimary },
  num: { ...type.numSmStrong, color: colors.textPrimary },
  matrixRow: { gap: space.xs, paddingVertical: space.xs },
  matrixHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cells: { gap: space.xs },
  cell: { minWidth: 64, padding: space.xs, borderRadius: radius.sm, backgroundColor: colors.surface2, gap: 2 },
  cellLabel: { ...type.micro, color: colors.textTertiary },
  cellValue: { ...type.caption, color: colors.textPrimary },
});
