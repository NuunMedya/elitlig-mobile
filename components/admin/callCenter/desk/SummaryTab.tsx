/** ÖZET — bugünkü hedefim, ekip ve gün sonu; altta çağrı merkezinin diğer bölümlerine geçiş. */

import { useQuery } from "@tanstack/react-query";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { LineRow, Lines } from "@/components/admin/tools/ToolKit";
import { ErrorState, GradientBar, SectionHeader, Skeleton } from "@/components/ui";
import { deskKeys, getDeskDay } from "@/lib/api/admin/callDesk";
import { getSalesBoard, salesKeys, type SalesDesk } from "@/lib/api/admin/sales";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { TabScroll, type DeskEnv, type IconName } from "./deskParts";

export interface DeskLink {
  label: string;
  hint: string;
  icon: IconName;
  onPress: () => void;
}

export function SummaryTab({ env, today, links }: { env: DeskEnv; today: SalesDesk["today"] | null; links: DeskLink[] }) {
  const day = useQuery({ queryKey: deskKeys.day(), queryFn: getDeskDay });
  const board = useQuery({ queryKey: salesKeys.board(env.city), queryFn: () => getSalesBoard(env.city), enabled: env.sales });
  const d = day.data;
  const mineLegacy = d?.calls.people.find((p) => Number(p.user_id) === env.userId);
  const mine = env.sales ? today : d ? { calls: mineLegacy?.calls ?? 0, reached: mineLegacy?.reached ?? 0, matches: mineLegacy?.matches ?? 0, target: null } : null;
  const people = (env.sales ? board.data?.agents : d?.calls.people) ?? [];
  const goals = mine
    ? [
        { label: "Arama", value: mine.calls, target: mine.target?.calls },
        { label: "Ulaşılan", value: mine.reached, target: mine.target?.reached },
        { label: "Maç", value: mine.matches, target: mine.target?.matches },
      ]
    : [];
  const left = d?.left ? d.left.overdue + d.left.today + d.left.new + d.left.after : 0;

  return (
    <TabScroll onRefresh={() => Promise.all([day.refetch(), env.sales ? board.refetch() : null])}>
      <SectionHeader title="Bugün ben" inset="flush" />
      {mine ? (
        <View style={s.card}>
          {goals.map((g) => (
            <View key={g.label} style={s.goal}>
              <View style={s.row}>
                <Text style={s.label} {...textScale.dense}>
                  {g.label}
                </Text>
                <Text style={s.value} {...textScale.badge}>
                  {g.target ? `${g.value} / ${g.target}` : g.value}
                </Text>
              </View>
              {g.target ? <GradientBar value={Math.min(1, g.value / g.target)} /> : null}
            </View>
          ))}
          {env.sales && !goals.some((g) => g.target) ? (
            <Text style={s.hint} {...textScale.long}>
              Günlük hedef verilmemiş. Hedefler web yönetiminden girilir.
            </Text>
          ) : null}
        </View>
      ) : (
        <Skeleton height={120} radius="xl" />
      )}

      <SectionHeader title="Ekip" meta="bugün" inset="flush" />
      {board.error && env.sales && !board.data ? (
        <ErrorState variant="inline" error={board.error} onRetry={() => void board.refetch()} />
      ) : people.length ? (
        <Lines>
          {people.map((p, i) => (
            <LineRow key={`${p.name}-${i}`} avatar={{ name: p.name }} title={p.name} sub={`${p.reached} ulaşılan, ${p.matches} maç`} value={String(p.calls)} valueSub="arama" />
          ))}
        </Lines>
      ) : (
        <Text style={s.hint} {...textScale.long}>
          {(env.sales ? board.isLoading : day.isLoading) ? "Yükleniyor…" : "Bugün henüz arama kaydı yok."}
        </Text>
      )}

      <SectionHeader title="Gün sonu" meta={env.city ? "bütün iller" : undefined} inset="flush" />
      {day.error && !d ? (
        <ErrorState variant="inline" error={day.error} onRetry={() => void day.refetch()} />
      ) : !d ? (
        <Skeleton height={160} radius="xl" />
      ) : (
        <View style={s.card}>
          <Fact label="Bugünkü maç" value={d.matches.length} />
          <Fact label="İptal edilen" value={d.calls.cancelled} />
          <Fact label="Yarınki maç" value={d.tomorrow.matches} />
          <Fact label="Yarın iki takımı da teyitli" value={d.tomorrow.matches ? `${d.tomorrow.confirmed} / ${d.tomorrow.matches}` : "–"} />
          <Fact label="Yarın rakip bekleyen" value={d.tomorrow.half} />
          <Fact label="Yarın boş saat" value={d.tomorrow.open} />
          {d.left ? <Fact label="Bugünden kalan arama" value={left} last /> : null}
        </View>
      )}

      <SectionHeader title="Diğer bölümler" inset="flush" />
      <Lines>
        {links.map((l) => (
          <LineRow key={l.label} icon={l.icon} tone="cyan" title={l.label} sub={l.hint} chevron onPress={l.onPress} />
        ))}
      </Lines>
    </TabScroll>
  );
}

const Fact = ({ label, value, last }: { label: string; value: string | number; last?: boolean }) => (
  <View style={[s.row, s.fact, last ? s.noLine : null]}>
    <Text style={s.label} {...textScale.dense}>
      {label}
    </Text>
    <Text style={s.value} {...textScale.badge}>
      {value}
    </Text>
  </View>
);

const s = StyleSheet.create({
  card: { gap: space.sm, padding: space.md, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  goal: { gap: space.xs },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md },
  fact: { paddingVertical: space.xs, borderBottomWidth: hairline, borderBottomColor: colors.separator },
  noLine: { borderBottomWidth: 0 },
  label: { ...type.body, color: colors.textSecondary, flexShrink: 1 },
  value: { ...type.numSmStrong, color: colors.textPrimary },
  hint: { ...type.bodySm, color: colors.textTertiary },
});
