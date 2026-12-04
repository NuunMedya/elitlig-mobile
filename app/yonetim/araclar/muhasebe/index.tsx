/**
 * MUHASEBE ÖZET — alt çubuğun ilk sekmesi (web AccountingHub'ın telefon karşılığı).
 *
 * Tek bakışta okunur, yukarıdan aşağıya altı parça:
 *   1. Kahraman: toplam bakiye (dönen rakam) + dönem seçici + dönemin gelir · gider · net.
 *   1b. Türkiye geneli kartı (yalnız Türkiye geneli rolü + yetkisi olana): ödemesi gereken,
 *      ödenen, kalan borç ve en çok borcu olan 3 il; dokununca Türkiye ekranı. Veri
 *      Türkiye ekranıyla aynı sorgudan (aynı queryKey) gelir.
 *   2. TEK ana grafik: 12 aylık gelir/gider alan grafiği (soldan çizilir; dokununca
 *      ayın tam değerleri). Dönem değişince yeniden canlanır.
 *   3. Dikkat şeridi: geciken/yaklaşan ödeme ve tahsilat (tek dokunuşla Öde / Tahsil et);
 *      hiçbiri yoksa yer kaplamaz.
 *   4. Hesap kartları (sayarak gelen bakiye + eğilim çizgisi).
 *   5. Son 5 hareket.
 * Kayıt eklemek (+) düğmesindedir; bütün bölümler alt çubuktaki "Menü"dedir (Raporlar başlıktaki eylemde de).
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { AdminScreen } from "@/components/admin";
import { AreaChart } from "@/components/admin/accounting/charts/AreaChart";
import { AccountCard, accountTint } from "@/components/admin/accounting/ozet/AccountCard";
import { AttentionCard } from "@/components/admin/accounting/ozet/Attention";
import { Hero } from "@/components/admin/accounting/ozet/Hero";
import { NationalCard } from "@/components/admin/accounting/ozet/NationalParts";
import { useMuhasebeEntries } from "@/components/admin/accounting/shell/MuhasebeMenu";
import { useQuickAdd } from "@/components/admin/accounting/shell/QuickAddContext";
import { Note } from "@/components/admin/accounting/parts";
import { LineRow, Lines, categoryVisual } from "@/components/admin/tools/ToolKit";
import { EmptyState, Reveal, SectionHeader, Skeleton, SkeletonCard, SkeletonListRow } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { formatDate } from "@/lib/admin/format";
import {
  LEDGER_TYPE_LABELS,
  getLedger,
  ledgerPeriodRange,
  listAccounts,
  money,
  monthLabel,
  shortMonth,
  todayKey,
} from "@/lib/api/admin/accounting";
import { colors, hairline, layout, radius, space, textScale, type } from "@/theme";

const HOME = "/yonetim/araclar/muhasebe";
const PERIOD_KEY = "muhasebe:ozet:period";

type Period = "this_month" | "last_month" | "last_3";
const PERIODS: { key: Period; label: string; caption: string }[] = [
  { key: "this_month", label: "Bu ay", caption: "bu ay" },
  { key: "last_month", label: "Geçen ay", caption: "geçen ay" },
  { key: "last_3", label: "3 ay", caption: "son 3 ay" },
];

const pad = (n: number) => String(n).padStart(2, "0");
const monthKeyOf = (y: number, m: number) => {
  const d = new Date(y, m, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};

/** Dönemin ay anahtarları; `back` kadar geriye kaydırılmış hâli önceki dönemdir. */
function periodMonths(period: Period, now: Date, back = 0): string[] {
  const y = now.getFullYear();
  const m = now.getMonth();
  const len = period === "last_3" ? 3 : 1;
  const end = period === "last_month" ? m - 1 : m;
  const out: string[] = [];
  for (let i = len - 1; i >= 0; i--) out.push(monthKeyOf(y, end - i - back * len));
  return out;
}

function periodRange(period: Period, now: Date) {
  if (period === "last_3") return { from: todayKey(new Date(now.getFullYear(), now.getMonth() - 2, 1)), to: todayKey(new Date(now.getFullYear(), now.getMonth() + 1, 0)) };
  return ledgerPeriodRange(period, now);
}

export default function AccountingHubScreen() {
  const router = useRouter();
  const quick = useQuickAdd();
  const { hasTr } = useMuhasebeEntries();
  const now = useMemo(() => new Date(), []);
  const [period, setPeriod] = useState<Period>("this_month");
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(PERIOD_KEY)
      .then((v) => {
        if (v && PERIODS.some((p) => p.key === v)) setPeriod(v as Period);
      })
      .catch(() => undefined);
  }, []);
  const choosePeriod = (key: string) => {
    setPeriod(key as Period);
    setSelectedMonth(null);
    AsyncStorage.setItem(PERIOD_KEY, key).catch(() => undefined);
  };

  const finance = useQuery({ queryKey: ["admin", "finance", "accounts"], queryFn: () => listAccounts() });
  const accounts = (finance.data?.items || []).filter((a) => !a.archived);

  /* Seçili dönemin özeti + 12 aylık eğilim; açık kayıtlar ve son hareketler için son 12 ay. */
  const range = useMemo(() => periodRange(period, now), [period, now]);
  const ledger = useQuery({ queryKey: ["admin", "ledger", range.from, range.to], queryFn: () => getLedger({ from: range.from || undefined, to: range.to || undefined }) });
  const yearRange = useMemo(() => ledgerPeriodRange("last_12", now), [now]);
  const year = useQuery({ queryKey: ["admin", "ledger", yearRange.from, yearRange.to], queryFn: () => getLedger({ from: yearRange.from || undefined, to: yearRange.to || undefined }) });

  const summary = ledger.data?.summary || undefined;
  const trend = useMemo(() => (year.data?.trend?.length ? year.data.trend : ledger.data?.trend) || [], [year.data, ledger.data]);
  const months = useMemo(() => periodMonths(period, now), [period, now]);
  const previous = useMemo(() => {
    const keys = periodMonths(period, now, 1);
    const rows = keys.map((k) => trend.find((t) => t.month === k));
    if (rows.some((r) => !r)) return null;
    return rows.reduce((s, r) => s + (r?.net || 0), 0);
  }, [period, now, trend]);
  const net = summary?.net ?? 0;
  const deltaPct = previous != null && previous !== 0 ? ((net - previous) / Math.abs(previous)) * 100 : null;
  const periodCaption = PERIODS.find((p) => p.key === period)?.caption || "";

  const recent = useMemo(
    () => [...(year.data?.items || [])].sort((a, b) => (b.entry_date || "").localeCompare(a.entry_date || "") || b.id - a.id).slice(0, 5),
    [year.data]
  );

  /* Grafik: aylar; imleç varsayılan olarak dönemin son ayında. */
  const labels = useMemo(() => trend.map((t) => shortMonth(t.month).split(" ")[0]), [trend]);
  const activeIdx = useMemo(() => months.map((m) => trend.findIndex((t) => t.month === m)).filter((i) => i >= 0), [months, trend]);
  const defaultIdx = activeIdx.length ? activeIdx[activeIdx.length - 1] : trend.length - 1;
  const selectedIdx = selectedMonth ? trend.findIndex((t) => t.month === selectedMonth) : defaultIdx;

  const total = finance.data?.totals?.all || 0;
  const financeError = finance.error ? errorText(finance.error) : null;
  const loading = finance.isLoading;
  const brandNew = !loading && !financeError && !ledger.isLoading && !accounts.length && !(year.data?.items || []).length;

  const editEntry = (id: number) => router.push({ pathname: `${HOME}/on-muhasebe`, params: { duzenle: String(id) } } as never);

  return (
    <AdminScreen
      app="muhasebe"
      title="Muhasebe"
      subtitle="Özet"
      onRefresh={() => {
        void finance.refetch();
        void ledger.refetch();
        void year.refetch();
      }}
      refreshing={finance.isRefetching || ledger.isRefetching}
      actions={[{ icon: "pie-chart-outline", accessibilityLabel: "Raporlar", onPress: () => router.push(`${HOME}/raporlar` as never) }]}
    >
      {loading ? (
        <>
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </>
      ) : financeError ? (
        <Note tone="danger" text={financeError} icon="alert-circle-outline" action={{ label: "Tekrar dene", onPress: () => void finance.refetch() }} />
      ) : (
        <>
          <Reveal index={0}>
            <Hero
              total={total}
              accountCount={accounts.length}
              periods={PERIODS}
              period={period}
              onPeriod={choosePeriod}
              summary={summary}
              deltaPct={deltaPct}
              periodCaption={periodCaption}
            />
          </Reveal>

          {hasTr ? (
            <Reveal index={1}>
              <NationalCard />
            </Reveal>
          ) : null}

          {brandNew ? (
            <EmptyState
              icon="wallet-outline"
              title="İlk kaydını ekle"
              body="Gelir ve giderlerini (+) ile saniyeler içinde kaydet; grafik ve özetler kendiliğinden dolar."
              action={{ label: "Kayıt ekle", onPress: () => quick.open() }}
              variant="inline"
            />
          ) : (
            <>
              {ledger.error || year.error ? (
                <Note tone="danger" text={errorText(ledger.error || year.error)} icon="alert-circle-outline" action={{ label: "Tekrar dene", onPress: () => { void ledger.refetch(); void year.refetch(); } }} />
              ) : (
                <Reveal index={1}>
                  <View style={styles.card}>
                    <View style={styles.cardHead}>
                      <Text style={styles.cardTitle} {...textScale.dense}>
                        Gelir ve gider
                      </Text>
                      <View style={styles.legend}>
                        <View style={[styles.dot, { backgroundColor: colors.win }]} />
                        <Text style={styles.legendText} {...textScale.badge}>Gelir</Text>
                        <View style={[styles.dot, { backgroundColor: colors.danger }]} />
                        <Text style={styles.legendText} {...textScale.badge}>Gider</Text>
                      </View>
                    </View>
                    {year.isLoading && !trend.length ? (
                      <Skeleton height={236} radius="md" />
                    ) : trend.length > 1 ? (
                      <AreaChart
                        labels={labels}
                        tipTitles={trend.map((t) => monthLabel(t.month))}
                        series={[
                          { key: "gelir", label: "Gelir", color: colors.win, values: trend.map((t) => t.income) },
                          { key: "gider", label: "Gider", color: colors.danger, values: trend.map((t) => t.expense) },
                        ]}
                        selected={selectedIdx >= 0 ? selectedIdx : null}
                        onSelect={(i) => setSelectedMonth(trend[i]?.month ?? null)}
                        active={activeIdx}
                        replayKey={period}
                        accessibilityLabel="Aylık gelir ve gider grafiği; bir aya dokunarak değerlerini görün"
                      />
                    ) : (
                      <Text style={styles.hint} {...textScale.long}>
                        Gerçekleşen kayıt eklendikçe grafik dolacak.
                      </Text>
                    )}
                  </View>
                </Reveal>
              )}

              <Reveal index={2}>
                <AttentionCard entries={year.data?.items || []} loading={year.isLoading} />
              </Reveal>
            </>
          )}

          {accounts.length ? (
            <View style={styles.section}>
              <SectionHeader title="Hesaplar" meta={`${accounts.length}`} inset="flush" action={{ label: "Tümü", onPress: () => router.push(`${HOME}/hesaplar` as never) }} />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.railScroller} contentContainerStyle={styles.rail}>
                {accounts.map((a, index) => (
                  <Reveal key={a.id} index={index} axis="x">
                    <AccountCard account={a} tint={accountTint(a, accounts)} layout="rail" replayKey={period} onPress={() => router.push({ pathname: `${HOME}/hesap/[id]`, params: { id: String(a.id) } } as never)} />
                  </Reveal>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {!brandNew ? (
            <View style={styles.section}>
              <SectionHeader title="Son hareketler" inset="flush" action={recent.length ? { label: "Tümü", onPress: () => router.push(`${HOME}/on-muhasebe` as never) } : undefined} />
              {year.isLoading ? (
                <>
                  <SkeletonListRow />
                  <SkeletonListRow />
                  <SkeletonListRow />
                </>
              ) : recent.length ? (
                <Lines>
                  {recent.map((e, index) => {
                    const visual = categoryVisual(e.category, e.type);
                    return (
                      <Reveal key={e.id} index={index}>
                        <LineRow
                          icon={visual.icon}
                          tone={visual.tone}
                          title={e.description || e.party || LEDGER_TYPE_LABELS[e.type]}
                          sub={[e.category, e.party].filter(Boolean).join(" · ") || null}
                          meta={formatDate(e.entry_date)}
                          metaIcon="time-outline"
                          value={`${e.type === "income" ? "+" : "−"}${money(e.amount)}`}
                          valueTone={e.type === "income" ? "win" : "danger"}
                          badge={e.status === "pending" ? { label: e.type === "income" ? "Tahsil edilecek" : "Ödenecek", tone: "warn" } : null}
                          onPress={() => editEntry(e.id)}
                        />
                      </Reveal>
                    );
                  })}
                </Lines>
              ) : (
                <EmptyState compact variant="inline" icon="receipt-outline" title="Kayıt yok" body="Gelir ve giderlerinizi (+) düğmesiyle ekleyin." />
              )}
            </View>
          ) : null}
        </>
      )}
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm, marginTop: space.sm },
  card: { gap: space.sm, padding: space.lg, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  cardTitle: { ...type.h3, color: colors.textPrimary },
  legend: { flexDirection: "row", alignItems: "center", gap: space.xs },
  dot: { width: 8, height: 8, borderRadius: radius.pill },
  legendText: { ...type.micro, color: colors.textSecondary, marginRight: space.sm },
  hint: { ...type.caption, color: colors.textSecondary },
  railScroller: { marginHorizontal: -layout.screenPadding },
  rail: { gap: space.sm, paddingHorizontal: layout.screenPadding },
});
