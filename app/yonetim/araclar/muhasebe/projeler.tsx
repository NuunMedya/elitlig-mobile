/**
 * PROJE MALİYETLERİ — web Muhasebe → Proje maliyetleri (tools/accounting/ProjectCosts.js).
 *
 * Erişilen her proje için planlanan ↔ gerçekleşen gider / gelir ve fark.
 * Planlanan: projenin maliyet hesabı varsa o, yoksa proje bütçesindeki tahminler.
 * Gerçekleşen: ödenen kayıtlar + muhasebeye işlenmemiş kalemlerin gerçekleşeni.
 * Üstte toplamlar (dönen rakam), altta proje kartları; karta dokunmak projeyi açar.
 * Gider fazlası ve gelir eksiği kırmızı, aksi yeşil. Başlıktaki paylaş eylemi CSV verir.
 */

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { AdminScreen } from "@/components/admin";
import { Note } from "@/components/admin/accounting/parts";
import { GrowBar } from "@/components/admin/accounting/charts/MiniTrend";
import { shareCsv } from "@/components/admin/accounting/share";
import { ToolStage } from "@/components/admin/tools/ToolKit";
import { Chip, ChipGroup, EmptyState, Reveal, Skeleton, SkeletonCard, Touchable } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { getProjectCosts, money, projectCostsCsv, todayKey, type ProjectCostRow } from "@/lib/api/admin/accounting";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

export default function ProjectCostsScreen() {
  const router = useRouter();
  const [archived, setArchived] = useState(false);
  const query = useQuery({ queryKey: ["admin", "project-costs", archived], queryFn: () => getProjectCosts(archived), placeholderData: (p) => p });
  const data = query.data;
  const t = data?.totals;

  return (
    <AdminScreen
      app="muhasebe"
      title="Proje maliyetleri"
      subtitle="Planlanan · gerçekleşen · fark"
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
      actions={data?.items.length ? [{ icon: "share-outline", accessibilityLabel: "CSV paylaş", onPress: () => void shareCsv(`proje-maliyetleri-${todayKey()}.csv`, projectCostsCsv(data.items)) }] : undefined}
    >
      <ChipGroup scrollable contentPadding={0}>
        <Chip label="Arşivdeki projeler de" size="sm" icon="archive-outline" selected={archived} onPress={() => setArchived((v) => !v)} />
      </ChipGroup>

      {query.isLoading ? (
        <>
          <Skeleton height={150} radius="xl" />
          <SkeletonCard />
          <SkeletonCard />
        </>
      ) : query.error && !data ? (
        <Note tone="danger" icon="alert-circle-outline" text={errorText(query.error)} action={{ label: "Tekrar dene", onPress: () => void query.refetch() }} />
      ) : data && t ? (
        <>
          <Reveal index={0}>
            <ToolStage
              icon="git-network"
              tone="signature"
              overline={`Gerçekleşen net · ${t.count} proje`}
              value={money(t.actual_net)}
              valueTone={t.actual_net < 0 ? "danger" : undefined}
              caption={`Plan ${money(t.planned_net)}`}
              stats={[
                { label: "Plan. gider", value: money(t.planned_expense) },
                { label: "Gerçek gider", value: money(t.actual_expense), tone: t.expense_diff > 0 ? "danger" : "win" },
                { label: "Gerçek gelir", value: money(t.actual_income), tone: "win" },
              ]}
            />
          </Reveal>

          {data.items.length ? (
            data.items.map((p, i) => (
              <Reveal key={p.id} index={i + 1}>
                <ProjectCard row={p} index={i} onPress={() => router.push({ pathname: "/yonetim/araclar/projeler/[id]", params: { id: String(p.id) } } as never)} />
              </Reveal>
            ))
          ) : (
            <EmptyState icon="git-network-outline" title="Proje yok" body="Projelerdeki maliyet hesabı ve bütçe kayıtları burada proje bazında karşılaştırılır." variant="inline" />
          )}
        </>
      ) : null}
    </AdminScreen>
  );
}

/** Fark: gider fazlası ve gelir eksiği kırmızı, aksi yeşil. */
function Diff({ value, inverse }: { value: number; inverse?: boolean }) {
  if (!value) return <Text style={[styles.val, { color: colors.textTertiary }]} {...textScale.badge}>—</Text>;
  const bad = inverse ? value < 0 : value > 0;
  return (
    <Text style={[styles.val, { color: bad ? colors.danger : colors.win }]} numberOfLines={1} adjustsFontSizeToFit {...textScale.badge}>
      {value > 0 ? "+" : "−"}
      {money(Math.abs(value))}
    </Text>
  );
}

function Cell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.cell}>
      <Text style={styles.label} numberOfLines={1} {...textScale.badge}>
        {label}
      </Text>
      {children}
    </View>
  );
}

function ProjectCard({ row: p, index, onPress }: { row: ProjectCostRow; index: number; onPress: () => void }) {
  const ratio = p.planned_expense > 0 ? p.actual_expense / p.planned_expense : 0;
  return (
    <Touchable feedback="card" haptic="light" onPress={onPress} style={styles.card} accessibilityRole="button" accessibilityLabel={`${p.name}. Projeyi aç`}>
      <View style={styles.head}>
        <View style={[styles.dot, p.color ? { backgroundColor: p.color } : { backgroundColor: colors.brand }]} />
        <View style={styles.flex}>
          <Text style={styles.name} numberOfLines={1} {...textScale.dense}>
            {p.name}
          </Text>
          <Text style={styles.sub} numberOfLines={2} {...textScale.dense}>
            {p.source === "costs" ? "Maliyet hesabından" : "Bütçe kayıtlarından"}
            {p.budget_limit != null ? ` · tavan ${money(p.budget_limit)}` : ""}
            {p.per_participant != null ? ` · katılımcı başı ${money(p.per_participant)}` : ""}
          </Text>
        </View>
      </View>
      <GrowBar ratio={ratio} color={ratio > 1 ? colors.danger : colors.win} height={6} delay={150 + index * 70} replayKey={String(p.id)} />
      <View style={styles.grid}>
        <Cell label="GİDER (PLAN)"><Text style={styles.val} numberOfLines={1} adjustsFontSizeToFit {...textScale.badge}>{money(p.planned_expense)}</Text></Cell>
        <Cell label="GİDER (GERÇEK)"><Text style={[styles.val, { color: colors.danger }]} numberOfLines={1} adjustsFontSizeToFit {...textScale.badge}>{money(p.actual_expense)}</Text></Cell>
        <Cell label="GİDER FARKI"><Diff value={p.expense_diff} /></Cell>
        <Cell label="GELİR (PLAN)"><Text style={styles.val} numberOfLines={1} adjustsFontSizeToFit {...textScale.badge}>{money(p.planned_income)}</Text></Cell>
        <Cell label="GELİR (GERÇEK)"><Text style={[styles.val, { color: colors.win }]} numberOfLines={1} adjustsFontSizeToFit {...textScale.badge}>{money(p.actual_income)}</Text></Cell>
        <Cell label="GELİR FARKI"><Diff value={p.income_diff} inverse /></Cell>
      </View>
      <View style={styles.foot}>
        <Text style={styles.sub} {...textScale.dense}>
          Net (plan {money(p.planned_net)})
        </Text>
        <Text style={[styles.net, { color: p.actual_net < 0 ? colors.danger : colors.win }]} numberOfLines={1} {...textScale.badge}>
          {money(p.actual_net)}
        </Text>
      </View>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: { gap: space.md, padding: space.lg, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  head: { flexDirection: "row", alignItems: "center", gap: space.sm },
  dot: { width: 12, height: 12, borderRadius: radius.pill },
  name: { ...type.h3, color: colors.textPrimary },
  sub: { ...type.caption, color: colors.textSecondary },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: space.md },
  cell: { width: "33.33%", gap: space.xxs, paddingRight: space.xs },
  label: { ...type.micro, color: colors.textTertiary },
  val: { ...type.tableNumStrong, color: colors.textPrimary },
  foot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: space.sm, borderTopWidth: hairline, borderTopColor: colors.border },
  net: { ...type.metricSm },
});
