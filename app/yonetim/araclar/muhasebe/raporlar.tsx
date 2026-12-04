/**
 * RAPORLAR — Özet'ten açılır; Maçlar yetkisi yoksa alt çubuğun beşinci sekmesidir.
 *
 *   Kategoriler  halka grafik + liste; satıra dokunmak Hareketler'i süzgeçli açar
 *   Cariler      arama + sıralama; satır Hareketler'i cariye göre süzer
 *   Düzenli      ay gezgini (getRecurring(ay)), beklenen / ödenen halkası,
 *                tek dokunuşla öde, düzenli ödeme ekle
 *   Maç          Genel Bakış + Raporlar (accounting.* yetkisiyle; MatchAccounting)
 *   Türkiye      il tahsilatları (yetki + Türkiye geneli rol) — Türkiye ekranına gider
 *
 * Tek "Paylaş" menüsü mevcut CSV dışa aktarımlarını toplar.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { ActionSheet, AdminScreen, type SheetAction } from "@/components/admin";
import { RecurringTab } from "@/components/admin/accounting/RecurringTab";
import { MatchAccounting } from "@/components/admin/accounting/match/MatchAccounting";
import { Note } from "@/components/admin/accounting/parts";
import { shareCsv } from "@/components/admin/accounting/share";
import { Donut, sliceColor } from "@/components/admin/accounting/charts/Donut";
import { GrowBar } from "@/components/admin/accounting/charts/MiniTrend";
import { MonthBar, PeriodBar, useLedgerPeriod } from "@/components/admin/accounting/shell/period";
import { PillTabs } from "@/components/admin/accounting/shell/PillTabs";
import { LineRow, Lines } from "@/components/admin/tools/ToolKit";
import { Button, EmptyState, Input, Skeleton, SkeletonListRow, Touchable } from "@/components/ui";
import { hasAnyPermission } from "@/lib/admin/access";
import { errorText } from "@/lib/admin/errors";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import {
  ACCOUNTING_PERMISSIONS,
  compactMoney,
  currentPeriod,
  getLedger,
  ledgerCsv,
  money,
  monthLabel,
  shiftPeriod,
  visibleSections,
  type EntryType,
  type LedgerSummary,
} from "@/lib/api/admin/accounting";
import { useAuth } from "@/providers/AuthProvider";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

const APP = TOOL_APPS.muhasebe;
const HOME = "/yonetim/araclar/muhasebe";
type Seg = "kategori" | "cari" | "duzenli" | "mac" | "turkiye";

export default function ReportsScreen() {
  const auth = useAuth();
  const params = useLocalSearchParams<{ sekme?: string }>();
  const sections = visibleSections(auth.user, (perms) => hasAnyPermission(auth.user, perms));
  const hasMac = hasAnyPermission(auth.user, ACCOUNTING_PERMISSIONS) && sections.some((s) => s.key === "mac");
  const hasTr = sections.some((s) => s.key === "turkiye");
  const [seg, setSeg] = useState<Seg>((["kategori", "cari", "duzenli", "mac", "turkiye"] as Seg[]).includes(params.sekme as Seg) ? (params.sekme as Seg) : "kategori");
  const [share, setShare] = useState(false);
  const [macExports, setMacExports] = useState<SheetAction[]>([]);

  const period = useLedgerPeriod("muhasebe:raporlar:period");
  const { range } = period;
  const ledger = useQuery({ queryKey: ["admin", "ledger", range.from, range.to], queryFn: () => getLedger({ from: range.from || undefined, to: range.to || undefined }) });

  const shareItems: SheetAction[] = [
    { label: "Hareketler (CSV)", icon: "receipt-outline", hidden: !ledger.data?.items.length, onPress: () => void shareCsv(`hareketler-${range.from || "tum"}-${range.to || "kayitlar"}.csv`, ledgerCsv(ledger.data?.items || [])) },
    ...(seg === "mac" ? macExports : []),
  ];

  const items = [
    { key: "kategori" as const, label: "Kategoriler" },
    { key: "cari" as const, label: "Cariler" },
    { key: "duzenli" as const, label: "Düzenli" },
    ...(hasMac ? [{ key: "mac" as const, label: "Maç" }] : []),
    ...(hasTr ? [{ key: "turkiye" as const, label: "Türkiye" }] : []),
  ];

  return (
    <AdminScreen
      app="muhasebe"
      title="Raporlar"
      subtitle={items.find((i) => i.key === seg)?.label}
      onRefresh={() => void ledger.refetch()}
      refreshing={ledger.isRefetching}
      actions={[{ icon: "share-outline", accessibilityLabel: "Paylaş", onPress: () => setShare(true) }]}
    >
      <PillTabs items={items} value={seg} onChange={setSeg} scroll={items.length > 3} />

      {seg === "kategori" || seg === "cari" ? (
        <>
          <PeriodBar period={period} />
          {ledger.isLoading ? (
            <>
              <Skeleton height={190} radius="xl" />
              <SkeletonListRow />
              <SkeletonListRow />
            </>
          ) : ledger.error ? (
            <Note tone="danger" text={errorText(ledger.error)} action={{ label: "Tekrar dene", onPress: () => void ledger.refetch() }} />
          ) : seg === "kategori" ? (
            <Categories summary={ledger.data?.summary || null} period={period.label} range={range} />
          ) : (
            <Parties summary={ledger.data?.summary || null} range={range} />
          )}
        </>
      ) : null}

      {seg === "duzenli" ? <Recurring /> : null}
      {seg === "mac" && hasMac ? <MatchAccounting mode="reports" embedded onExports={setMacExports} /> : null}
      {seg === "turkiye" && hasTr ? <TurkiyeCard /> : null}

      <ActionSheet visible={share} onClose={() => setShare(false)} title="Paylaş" actions={shareItems} />
    </AdminScreen>
  );
}

/* ------------------------------- kategoriler ------------------------------- */

function Categories({ summary, period, range }: { summary: LedgerSummary | null; period: string; range: { from: string; to: string } }) {
  const router = useRouter();
  const [kind, setKind] = useState<EntryType>("expense");
  const [selected, setSelected] = useState<number | null>(null);
  const rows = useMemo(() => {
    const list = (summary?.categories || []).filter((c) => c.type === kind && c.total > 0).sort((a, b) => b.total - a.total);
    return list;
  }, [summary, kind]);
  const total = rows.reduce((n, c) => n + c.total, 0);
  // Dönem/veri değişince eski dilim indeksi yeni listede olmayabilir → çökmesin.
  useEffect(() => setSelected(null), [range.from, range.to]);
  const sel = selected != null && selected < rows.length ? selected : null;
  const go = (name: string) => router.push({ pathname: `${HOME}/on-muhasebe`, params: { tur: kind, kategori: name, from: range.from, to: range.to } } as never);

  return (
    <>
      <PillTabs items={[{ key: "expense", label: "Gider" }, { key: "income", label: "Gelir" }]} value={kind} onChange={(k) => { setKind(k as EntryType); setSelected(null); }} />
      {rows.length ? (
        <>
          <View style={styles.card}>
            <Donut
              slices={rows.map((r) => ({ name: r.name, value: r.total }))}
              selected={sel}
              onSelect={(i) => setSelected((cur) => (cur === i ? null : i))}
              centerTop={sel != null ? rows[sel].name : `${kind === "expense" ? "Gider" : "Gelir"} · ${period}`}
              centerBottom={money(sel != null ? rows[sel].total : total)}
              replayKey={`${kind}-${range.from}-${range.to}-${rows.length}`}
            />
          </View>
          <Lines inset={20}>
            {rows.map((c, i) => (
              <Touchable
                key={c.name}
                feedback="row"
                onPress={() => go(c.name)}
                onLongPress={() => setSelected(i)}
                style={[styles.catRow, sel === i ? { backgroundColor: APP.accentSoft } : null]}
                accessibilityRole="button"
                accessibilityLabel={`${c.name}, ${money(c.total)}, yüzde ${Math.round((c.total / total) * 100)}. Hareketlerde göster`}
              >
                <View style={[styles.dot, { backgroundColor: sliceColor(i) }]} />
                <View style={styles.flex}>
                  <View style={styles.catTop}>
                    <Text style={styles.catName} numberOfLines={1} {...textScale.dense}>
                      {c.name}
                    </Text>
                    <Text style={styles.catAmount} numberOfLines={1} {...textScale.badge}>
                      {money(c.total)}
                    </Text>
                  </View>
                  <GrowBar ratio={c.total / (rows[0]?.total || 1)} color={sliceColor(i)} height={6} delay={200 + i * 90} replayKey={`${kind}-${range.from}-${range.to}`} />
                  <Text style={styles.catSub} {...textScale.dense}>
                    {c.count} kayıt · %{Math.round((c.total / total) * 100)}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
              </Touchable>
            ))}
          </Lines>
        </>
      ) : (
        <EmptyState icon="pie-chart-outline" title="Bu dönemde kategori yok" body={`${kind === "expense" ? "Gider" : "Gelir"} kaydı eklendikçe dağılım burada görünür.`} variant="inline" />
      )}
    </>
  );
}

/* --------------------------------- cariler --------------------------------- */

type Sort = "balance" | "receivable" | "payable" | "name";

function Parties({ summary, range }: { summary: LedgerSummary | null; range: { from: string; to: string } }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("balance");
  const list = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("tr-TR");
    const base = (summary?.parties || []).filter((p) => !q || p.name.toLocaleLowerCase("tr-TR").includes(q));
    const by: Record<Sort, (a: (typeof base)[number], b: (typeof base)[number]) => number> = {
      balance: (a, b) => Math.abs(b.balance) - Math.abs(a.balance),
      receivable: (a, b) => b.receivable - a.receivable,
      payable: (a, b) => b.payable - a.payable,
      name: (a, b) => a.name.localeCompare(b.name, "tr"),
    };
    return [...base].sort(by[sort]);
  }, [summary, query, sort]);

  return (
    <>
      <Input variant="search" leadingIcon="search" value={query} onChangeText={setQuery} placeholder="Cari ara…" autoCapitalize="none" />
      <PillTabs scroll items={[{ key: "balance", label: "Bakiye" }, { key: "receivable", label: "Alacak" }, { key: "payable", label: "Borç" }, { key: "name", label: "Ad" }]} value={sort} onChange={setSort} />
      {list.length ? (
        <Lines>
          {list.map((p) => (
            <LineRow
              key={p.name}
              avatar={{ name: p.name }}
              title={p.name}
              sub={`Tahsil ${compactMoney(p.income)} · Ödenen ${compactMoney(p.expense)}`}
              meta={`${p.count} kayıt${p.receivable ? ` · Alacak ${money(p.receivable)}` : ""}${p.payable ? ` · Borç ${money(p.payable)}` : ""}`}
              value={money(p.balance, { signed: true })}
              valueTone={p.balance >= 0 ? "win" : "danger"}
              chevron
              onPress={() => router.push({ pathname: `${HOME}/on-muhasebe`, params: { cari: p.name, from: range.from, to: range.to } } as never)}
            />
          ))}
        </Lines>
      ) : (
        <EmptyState icon="people-outline" title={query ? "Eşleşen cari yok" : "Cari bilgisi olan kayıt yok"} body="Kayıtlara cari (kişi / firma) yazdıkça bakiyeleri burada toplanır." variant="inline" />
      )}
    </>
  );
}

/* --------------------------------- düzenli --------------------------------- */

function Recurring() {
  const [month, setMonth] = useState(currentPeriod());
  return (
    <>
      <MonthBar label={monthLabel(month)} onPrev={() => setMonth((m) => shiftPeriod(m, -1))} onNext={() => setMonth((m) => shiftPeriod(m, 1))} />
      <RecurringTab month={month} compact />
    </>
  );
}

/* --------------------------------- türkiye --------------------------------- */

function TurkiyeCard() {
  const router = useRouter();
  return (
    <View style={styles.card}>
      <View style={styles.trHead}>
        <Ionicons name="earth-outline" size={26} color={APP.accent} />
        <View style={styles.flex}>
          <Text style={styles.catName} {...textScale.dense}>
            Türkiye geneli
          </Text>
          <Text style={styles.catSub} {...textScale.dense}>
            İl bazında tahsilat, borç ve aylık tablo
          </Text>
        </View>
      </View>
      <Button label="Türkiye geneli raporunu aç" icon="open-outline" onPress={() => router.push(`${HOME}/turkiye` as never)} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: { gap: space.md, padding: space.lg, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  catRow: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
  dot: { width: 12, height: 12, borderRadius: radius.pill },
  catTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  catName: { ...type.h4, color: colors.textPrimary, flexShrink: 1 },
  catSub: { ...type.caption, color: colors.textSecondary },
  catAmount: { ...type.tableNumStrong, color: colors.textPrimary },
  trHead: { flexDirection: "row", alignItems: "center", gap: space.md },
});
