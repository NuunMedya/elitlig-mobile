/**
 * MUHASEBE ÖZET — alt çubuğun ilk sekmesi (web AccountingHub'ın telefon karşılığı).
 *
 * TEK SAHNE: toplam bakiye (dönen rakam) + dönem anahtarı (Bu ay / Geçen ay /
 * 3 ay) + gelir · gider · net ve önceki döneme göre değişim.
 * Altında: aylık gelir/gider grafiği (dokununca ayın değerleri), "Dikkat
 * gerektirenler" (tek dokunuşla öde / tahsil et), hesap rayı ve son hareketler
 * (satıra dokunmak o kaydın düzenleme formunu açar).
 *
 * Kayıt eklemek (+) düğmesindedir (alt çubuk, `useQuickAdd`); bu ekranda ayrı
 * hızlı kutu, FAB ya da "Defterler" karoları yoktur.
 *
 * GÖRÜNÜRLÜK web visibleSections ile aynı: Maç Muhasebesi alt çubukta
 * accounting.* yetkisiyle, Türkiye Geneli (5. sekme değilse) aşağıdaki
 * "Diğer defterler" satırında görünür.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { AdminScreen } from "@/components/admin";
import { AttentionCard } from "@/components/admin/accounting/ozet/Attention";
import { TrendChart } from "@/components/admin/accounting/ozet/TrendChart";
import { useQuickAdd } from "@/components/admin/accounting/shell/QuickAddContext";
import { Note } from "@/components/admin/accounting/parts";
import { Delta, LineRow, Lines, StageChip, ToolStage, categoryVisual } from "@/components/admin/tools/ToolKit";
import { EmptyState, Reveal, SectionHeader, Skeleton, SkeletonCard, SkeletonListRow, Touchable, withAlpha } from "@/components/ui";
import { hasAnyPermission } from "@/lib/admin/access";
import { errorText } from "@/lib/admin/errors";
import { formatDate } from "@/lib/admin/format";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import {
  KIND_ICON,
  LEDGER_TYPE_LABELS,
  SCOPE_BOOK,
  SCOPE_LABEL,
  compactMoney,
  getLedger,
  ledgerPeriodRange,
  listAccounts,
  money,
  monthLabel,
  todayKey,
  visibleSections,
} from "@/lib/api/admin/accounting";
import { useAuth } from "@/providers/AuthProvider";
import { colors, hairline, layout, radius, space, textScale, type, upperTR } from "@/theme";

const APP = TOOL_APPS.muhasebe;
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
  const auth = useAuth();
  const router = useRouter();
  const quick = useQuickAdd();
  const now = useMemo(() => new Date(), []);
  const [period, setPeriod] = useState<Period>("this_month");
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const sections = visibleSections(auth.user, (perms) => hasAnyPermission(auth.user, perms));
  const hasMac = sections.some((s) => s.key === "mac");
  const turkiye = sections.find((s) => s.key === "turkiye");

  useEffect(() => {
    AsyncStorage.getItem(PERIOD_KEY)
      .then((v) => {
        if (v && PERIODS.some((p) => p.key === v)) setPeriod(v as Period);
      })
      .catch(() => undefined);
  }, []);
  const choosePeriod = (key: Period) => {
    setPeriod(key);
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

  const summary = ledger.data?.summary;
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
  const selected = selectedMonth ? trend.find((t) => t.month === selectedMonth) : null;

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
            <ToolStage
              icon="wallet"
              tone="mint"
              overline="Toplam bakiye · tüm hesaplar"
              value={money(total)}
              valueTone={total < 0 ? "danger" : undefined}
              caption={`${accounts.length} hesap · görebildikleriniz`}
              chips={
                <View style={styles.periodRow} accessibilityRole="tablist">
                  {PERIODS.map((p) => (
                    <Touchable
                      key={p.key}
                      feedback="chip"
                      haptic="selection"
                      onPress={() => choosePeriod(p.key)}
                      hitSlop={space.sm}
                      style={[styles.period, period === p.key ? styles.periodOn : null]}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: period === p.key }}
                      accessibilityLabel={p.label}
                    >
                      <Text style={[styles.periodText, period === p.key ? styles.periodTextOn : null]} {...textScale.badge}>
                        {p.label}
                      </Text>
                    </Touchable>
                  ))}
                </View>
              }
              stats={
                summary
                  ? [
                      { label: "Gelir", value: compactMoney(summary.income), tone: "win" },
                      { label: "Gider", value: compactMoney(summary.expense), tone: "danger" },
                      { label: summary.net >= 0 ? "Net kâr" : "Net zarar", value: compactMoney(summary.net), tone: summary.net >= 0 ? "win" : "danger" },
                    ]
                  : undefined
              }
            >
              {summary ? (
                <View style={styles.netLine}>
                  {deltaPct != null ? <Delta onDark value={deltaPct} text={`%${Math.abs(Math.round(deltaPct))}`} /> : null}
                  <Text style={styles.netText} numberOfLines={1} {...textScale.dense}>
                    {deltaPct != null ? `önceki döneme göre · net ${periodCaption}` : `Net sonuç · ${periodCaption}`}
                  </Text>
                </View>
              ) : (
                <Skeleton height={14} width="60%" />
              )}
            </ToolStage>
          </Reveal>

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
                    <Text style={styles.readout} numberOfLines={1} accessibilityLiveRegion="polite" {...textScale.dense}>
                      {selected
                        ? `${monthLabel(selected.month)} · Gelir ${compactMoney(selected.income)} · Gider ${compactMoney(selected.expense)} · Net ${compactMoney(selected.income - selected.expense)}`
                        : "Bir aya dokunarak değerlerini görün"}
                    </Text>
                    {year.isLoading && !trend.length ? (
                      <Skeleton height={168} radius="md" />
                    ) : trend.length ? (
                      <TrendChart data={trend} active={months} selected={selectedMonth} onSelect={(m) => setSelectedMonth((cur) => (cur === m ? null : m))} replayKey={period} />
                    ) : (
                      <Text style={styles.readout} {...textScale.long}>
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
              <SectionHeader title="Hesaplarım" meta={`${accounts.length}`} inset="flush" action={{ label: "Tümü", onPress: () => router.push(`${HOME}/hesaplar` as never) }} />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.railScroller} contentContainerStyle={styles.rail}>
                {accounts.map((a, index) => (
                  <Reveal key={a.id} index={index} axis="x">
                    <Touchable
                      feedback="card"
                      onPress={() => router.push({ pathname: `${HOME}/hesap/[id]`, params: { id: String(a.id) } } as never)}
                      style={styles.account}
                      accessibilityRole="button"
                      accessibilityLabel={`${a.name}, ${SCOPE_LABEL[a.scope]}: ${money(a.balance)}`}
                    >
                      <LinearGradient colors={[withAlpha(a.color || colors.brand, 0.34), withAlpha(a.color || colors.brand, 0.06)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
                      <View style={styles.accountHead}>
                        <View style={[styles.accountIcon, { backgroundColor: a.color || colors.brand }]}>
                          <Ionicons name={KIND_ICON[a.kind] || "wallet-outline"} size={15} color={colors.onDark} />
                        </View>
                        <Text style={styles.accountScope} numberOfLines={1} {...textScale.badge}>
                          {upperTR(SCOPE_LABEL[a.scope])}
                        </Text>
                      </View>
                      <Text style={styles.accountName} numberOfLines={1} {...textScale.dense}>
                        {a.name}
                      </Text>
                      <Text style={[styles.accountValue, a.balance < 0 ? { color: colors.danger } : null]} numberOfLines={1} adjustsFontSizeToFit {...textScale.badge}>
                        {money(a.balance)}
                      </Text>
                      {a.pending && (a.pending.income || a.pending.expense) ? (
                        <Text style={styles.accountMeta} numberOfLines={1} {...textScale.badge}>
                          Bekleyen {a.pending.income ? `+${compactMoney(a.pending.income)}` : ""}
                          {a.pending.income && a.pending.expense ? " / " : ""}
                          {a.pending.expense ? `−${compactMoney(a.pending.expense)}` : ""}
                        </Text>
                      ) : (
                        <Text style={styles.accountMeta} numberOfLines={1} {...textScale.badge}>
                          {SCOPE_BOOK[a.scope]}
                        </Text>
                      )}
                    </Touchable>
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

          {turkiye && hasMac ? (
            <View style={styles.section}>
              <SectionHeader title="Diğer defterler" inset="flush" />
              <Lines>
                <LineRow icon="earth-outline" tone="gold" title={turkiye.label} sub={turkiye.hint} chevron onPress={() => router.push(turkiye.route as never)} />
              </Lines>
            </View>
          ) : null}
        </>
      )}
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm, marginTop: space.sm },
  periodRow: { flexDirection: "row", gap: space.xs },
  period: {
    minHeight: 32,
    justifyContent: "center",
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: colors.inkPill,
    borderWidth: hairline,
    borderColor: colors.inkPillBorder,
  },
  periodOn: { backgroundColor: colors.onDark, borderColor: colors.onDark },
  periodText: { ...type.labelXs, color: colors.onDarkMuted },
  periodTextOn: { color: colors.inkBlock },
  netLine: { flexDirection: "row", alignItems: "center", gap: space.sm },
  netText: { ...type.caption, color: colors.onDarkMuted, flex: 1 },
  card: { gap: space.sm, padding: space.lg, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  cardTitle: { ...type.h3, color: colors.textPrimary },
  legend: { flexDirection: "row", alignItems: "center", gap: space.xs },
  dot: { width: 8, height: 8, borderRadius: radius.pill },
  legendText: { ...type.micro, color: colors.textSecondary, marginRight: space.sm },
  readout: { ...type.caption, color: colors.textSecondary, minHeight: 15 },
  railScroller: { marginHorizontal: -layout.screenPadding },
  rail: { gap: space.sm, paddingHorizontal: layout.screenPadding },
  account: {
    width: 176,
    minHeight: 132,
    gap: space.xxs,
    padding: space.md,
    borderRadius: radius.xl,
    borderWidth: hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface1,
    overflow: "hidden",
  },
  accountHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: space.sm },
  accountIcon: { width: 30, height: 30, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  accountScope: { ...type.nano, color: colors.textSecondary },
  accountName: { ...type.labelSm, color: colors.textSecondary },
  accountValue: { ...type.metric, color: colors.textPrimary },
  accountMeta: { ...type.micro, color: colors.textTertiary },
});
