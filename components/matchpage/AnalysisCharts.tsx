/**
 * MAÇ ANALİZİ GRAFİKLERİ — istatistik sekmesinin grafik katmanı.
 *
 * Hepsi reji panelinin kaydettiği olaylardan (`lib/matchAnalytics.ts`)
 * beslenir ve react-native-svg ile çizilir. Taraf renkleri sabittir: ev
 * sahibi `accent`, deplasman `slate` (StatBar ve takım cetveliyle aynı).
 * Veri olmayan grafik hiç çizilmez; çağıran `analysis.hasPressure` gibi
 * bayraklara bakıp bileşeni koşullu koyar.
 */

import React, { memo, useCallback, useMemo, useState } from "react";
import { StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import Svg, { ClipPath, Circle, Defs, Line, Path, Polygon, Rect, Text as SvgText } from "react-native-svg";

import { StatBar } from "@/components/ui";
import { formatPercent } from "@/lib/format";
import type { AKind, LeaderRow, MatchAnalysis, Pair, Side, Totals } from "@/lib/matchAnalytics";
import { colors, displayName, fonts, hairline, radius, space, textScale, type, upperTR } from "@/theme";
import { PaperCard } from "./parts";

const sideColor = (side: Side) => (side === "home" ? colors.accent : colors.slate);

/** Kapsayıcı genişliğini ölçer; ilk ölçüme kadar 0 döner (grafik çizilmez). */
function useWidth() {
  const [width, setWidth] = useState(0);
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const next = Math.round(event.nativeEvent.layout.width);
    setWidth((prev) => (prev === next ? prev : next));
  }, []);
  return { width, onLayout };
}

const Caption = memo(function Caption({ children }: { children: string }) {
  return (
    <Text style={styles.caption} {...textScale.dense}>
      {children}
    </Text>
  );
});

const Overline = memo(function Overline({ children }: { children: string }) {
  return (
    <Text style={styles.overline} {...textScale.badge}>
      {upperTR(children)}
    </Text>
  );
});

/* ===================== ÖNE ÇIKANLAR ===================== */

export const InsightGrid = memo(function InsightGrid({ items }: { items: MatchAnalysis["insights"] }) {
  if (!items.length) return null;
  return (
    <View style={styles.insightGrid}>
      {items.map((item) => (
        <View key={item.key} style={styles.insight} accessible accessibilityLabel={`${item.label}: ${item.value}`}>
          <Text style={styles.insightValue} numberOfLines={2} {...textScale.dense}>
            {displayName(item.value)}
          </Text>
          <Overline>{item.label}</Overline>
        </View>
      ))}
    </View>
  );
});

/* ===================== MAÇ AKIŞI (dakika şeridi) ===================== */

const FLOW_H = 156;
const PAD_X = 14;

const BIG_KINDS: AKind[] = ["goal", "ownGoal", "yellow", "red"];

export const FlowChart = memo(function FlowChart({ analysis }: { analysis: MatchAnalysis }) {
  const { width, onLayout } = useWidth();
  const { axisMax, events } = analysis;
  const mid = FLOW_H / 2 - 8;

  const marks = useMemo(() => {
    const timed = events.filter((event) => event.minute != null && ([...BIG_KINDS, "chance"] as AKind[]).includes(event.kind));
    return timed;
  }, [events]);

  const inner = Math.max(1, width - PAD_X * 2);
  const xOf = (minute: number) => PAD_X + (Math.min(axisMax, Math.max(0, minute)) / axisMax) * inner;

  const shapes = useMemo(() => {
    const placed: Record<Side, { x: number; level: number }[]> = { home: [], away: [] };
    return marks.map((event) => {
      const x = xOf(event.minute as number);
      const lane: Side = event.kind === "chance" ? event.teamSide : event.kind === "ownGoal" || event.kind === "goal" ? event.side : event.teamSide;
      if (event.kind === "chance") return { event, x, lane, level: -1 };
      const near = placed[lane].filter((item) => Math.abs(item.x - x) < 15).length;
      const level = Math.min(3, near);
      placed[lane].push({ x, level });
      return { event, x, lane, level };
    });
    // xOf yalnız width/axisMax'a bağlı
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marks, width, axisMax]);

  const ticks = useMemo(() => Array.from({ length: axisMax / 10 + 1 }, (_, i) => i * 10), [axisMax]);
  const goalCount = events.filter((event) => event.kind === "goal" || event.kind === "ownGoal").length;
  const cardCount = events.filter((event) => event.kind === "yellow" || event.kind === "red").length;

  return (
    <View onLayout={onLayout} accessible accessibilityLabel={`Maç akışı: ${goalCount} gol, ${cardCount} kart dakikaya göre dizildi`}>
      {width > 0 ? (
        <Svg width={width} height={FLOW_H}>
          {/* Dakika ızgarası */}
          {ticks.map((minute) => (
            <React.Fragment key={minute}>
              <Line x1={xOf(minute)} x2={xOf(minute)} y1={6} y2={FLOW_H - 18} stroke={colors.separator} strokeWidth={1} />
              <SvgText
                x={xOf(minute)}
                y={FLOW_H - 4}
                fontSize={10}
                fontFamily={fonts.medium}
                fill={colors.textTertiary}
                textAnchor="middle"
              >
                {String(minute)}
              </SvgText>
            </React.Fragment>
          ))}
          <Line x1={PAD_X} x2={width - PAD_X} y1={mid} y2={mid} stroke={colors.border} strokeWidth={2} />
          {shapes.map(({ event, x, lane, level }) => {
            const dir = lane === "home" ? -1 : 1;
            if (event.kind === "chance") {
              return <Circle key={event.id} cx={x} cy={mid + dir * 7} r={3} fill={sideColor(lane)} fillOpacity={0.45} />;
            }
            const cy = mid + dir * (20 + level * 17);
            const stem = <Line x1={x} x2={x} y1={mid} y2={cy} stroke={sideColor(lane)} strokeWidth={1} strokeOpacity={0.5} />;
            if (event.kind === "yellow" || event.kind === "red") {
              return (
                <React.Fragment key={event.id}>
                  {stem}
                  <Rect
                    x={x - 4.5}
                    y={cy - 6.5}
                    width={9}
                    height={13}
                    rx={2}
                    fill={event.kind === "red" ? colors.danger : colors.yellowCard}
                  />
                </React.Fragment>
              );
            }
            return (
              <React.Fragment key={event.id}>
                {stem}
                <Circle
                  cx={x}
                  cy={cy}
                  r={7}
                  fill={event.kind === "ownGoal" ? colors.surface1 : sideColor(lane)}
                  stroke={sideColor(lane)}
                  strokeWidth={2}
                />
                <Circle cx={x} cy={cy} r={2.4} fill={event.kind === "ownGoal" ? sideColor(lane) : colors.surface1} />
              </React.Fragment>
            );
          })}
        </Svg>
      ) : (
        <View style={{ height: FLOW_H }} />
      )}
      <View style={styles.legendRow}>
        <LegendDot color={colors.accent} label="Ev sahibi" />
        <LegendDot color={colors.slate} label="Deplasman" />
        <LegendDot color={colors.textTertiary} label="Gol" ring />
        <LegendDot color={colors.yellowCard} label="Sarı" square />
        <LegendDot color={colors.danger} label="Kırmızı" square />
        <LegendDot color={colors.textTertiary} label="Tehlike" small />
      </View>
    </View>
  );
});

const LegendDot = memo(function LegendDot({
  color,
  label,
  ring,
  square,
  small,
}: {
  color: string;
  label: string;
  ring?: boolean;
  square?: boolean;
  small?: boolean;
}) {
  return (
    <View style={styles.legendItem}>
      <View
        style={[
          small ? styles.legendSmall : square ? styles.legendSquare : styles.legendCircle,
          ring ? { borderWidth: 2, borderColor: color } : { backgroundColor: color },
          small ? { opacity: 0.6 } : null,
        ]}
      />
      <Text style={styles.legendText} {...textScale.badge}>
        {label}
      </Text>
    </View>
  );
});

/* ===================== BASKI GRAFİĞİ ===================== */

const PRESS_H = 150;

export const PressureChart = memo(function PressureChart({ analysis }: { analysis: MatchAnalysis }) {
  const { width, onLayout } = useWidth();
  const { buckets, pressureShare } = analysis;
  const mid = 62;
  const max = Math.max(1, ...buckets.map((bucket) => Math.max(bucket.home, bucket.away)));
  const unit = (mid - 18) / max;
  const slot = Math.max(1, (width - PAD_X * 2) / buckets.length);
  const barW = Math.min(26, slot * 0.58);

  const homePct = pressureShare == null ? null : Math.round(pressureShare * 100);
  const summary = buckets
    .filter((bucket) => bucket.home || bucket.away)
    .map((bucket) => `${bucket.from}-${bucket.to}. dakika ev sahibi ${bucket.home}, deplasman ${bucket.away}`)
    .join("; ");

  return (
    <View>
      {homePct != null ? (
        <View style={styles.shareBlock}>
          <View style={styles.shareHead}>
            <Text style={[styles.sharePct, { color: colors.accentText }]} {...textScale.dense}>{`%${homePct}`}</Text>
            <Overline>Baskı payı</Overline>
            <Text style={[styles.sharePct, { color: colors.textSecondary }]} {...textScale.dense}>{`%${100 - homePct}`}</Text>
          </View>
          <View style={styles.shareTrack}>
            <View style={{ flex: Math.max(0.001, homePct), backgroundColor: colors.accent }} />
            <View style={{ width: 2 }} />
            <View style={{ flex: Math.max(0.001, 100 - homePct), backgroundColor: colors.slate }} />
          </View>
        </View>
      ) : null}
      <View onLayout={onLayout} accessible accessibilityLabel={`Hücum baskısı, 10 dakikalık dilimler. ${summary}`}>
        {width > 0 ? (
          <Svg width={width} height={PRESS_H}>
            <Line x1={PAD_X} x2={width - PAD_X} y1={mid} y2={mid} stroke={colors.border} strokeWidth={2} />
            {buckets.map((bucket, index) => {
              const cx = PAD_X + slot * index + slot / 2;
              const hh = bucket.home * unit;
              const ah = bucket.away * unit;
              return (
                <React.Fragment key={bucket.from}>
                  {bucket.home > 0 ? (
                    <>
                      <Rect x={cx - barW / 2} y={mid - hh - 2} width={barW} height={hh} rx={4} fill={colors.accent} />
                      <SvgText x={cx} y={mid - hh - 6} fontSize={10} fontFamily={fonts.bold} fill={colors.accentText} textAnchor="middle">
                        {String(bucket.home)}
                      </SvgText>
                    </>
                  ) : null}
                  {bucket.away > 0 ? (
                    <>
                      <Rect x={cx - barW / 2} y={mid + 2} width={barW} height={ah} rx={4} fill={colors.slate} />
                      <SvgText x={cx} y={mid + ah + 14} fontSize={10} fontFamily={fonts.bold} fill={colors.textSecondary} textAnchor="middle">
                        {String(bucket.away)}
                      </SvgText>
                    </>
                  ) : null}
                  <SvgText
                    x={cx}
                    y={PRESS_H - 6}
                    fontSize={10}
                    fontFamily={fonts.medium}
                    fill={colors.textTertiary}
                    textAnchor="middle"
                  >
                    {`${bucket.from}–${bucket.to}`}
                  </SvgText>
                </React.Fragment>
              );
            })}
          </Svg>
        ) : (
          <View style={{ height: PRESS_H }} />
        )}
      </View>
    </View>
  );
});

/* ===================== SKOR AKIŞI ===================== */

const SCORE_H = 96;

export const ScoreFlowChart = memo(function ScoreFlowChart({ analysis }: { analysis: MatchAnalysis }) {
  const { width, onLayout } = useWidth();
  const { scoreSteps, axisMax } = analysis;
  const mid = SCORE_H / 2;
  const maxAbs = Math.max(1, ...scoreSteps.map((step) => Math.abs(step.diff)));
  const unit = (mid - 14) / maxAbs;
  const inner = Math.max(1, width - PAD_X * 2);
  const xOf = (minute: number) => PAD_X + (Math.min(axisMax, Math.max(0, minute)) / axisMax) * inner;
  const yOf = (diff: number) => mid - diff * unit;

  const { line, area } = useMemo(() => {
    let prev = 0;
    let d = `M ${xOf(0)} ${yOf(0)}`;
    let poly = `${xOf(0)},${mid}`;
    poly += ` ${xOf(0)},${yOf(0)}`;
    scoreSteps.forEach((step) => {
      d += ` L ${xOf(step.minute)} ${yOf(prev)} L ${xOf(step.minute)} ${yOf(step.diff)}`;
      poly += ` ${xOf(step.minute)},${yOf(prev)} ${xOf(step.minute)},${yOf(step.diff)}`;
      prev = step.diff;
    });
    const endMinute = Math.max(axisMax, 0);
    d += ` L ${xOf(endMinute)} ${yOf(prev)}`;
    poly += ` ${xOf(endMinute)},${yOf(prev)} ${xOf(endMinute)},${mid}`;
    return { line: d, area: poly };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scoreSteps, width, axisMax]);

  return (
    <View onLayout={onLayout} accessible accessibilityLabel="Skor farkının dakikaya göre değişimi">
      {width > 0 ? (
        <Svg width={width} height={SCORE_H}>
          <Defs>
            <ClipPath id="scoreUp">
              <Rect x={0} y={0} width={width} height={mid} />
            </ClipPath>
            <ClipPath id="scoreDown">
              <Rect x={0} y={mid} width={width} height={SCORE_H - mid} />
            </ClipPath>
          </Defs>
          <Polygon points={area} fill={colors.accent} fillOpacity={0.22} clipPath="url(#scoreUp)" />
          <Polygon points={area} fill={colors.slate} fillOpacity={0.28} clipPath="url(#scoreDown)" />
          <Line x1={PAD_X} x2={width - PAD_X} y1={mid} y2={mid} stroke={colors.border} strokeWidth={1.5} />
          <Path d={line} stroke={colors.textPrimary} strokeWidth={2} fill="none" strokeLinejoin="round" />
          {scoreSteps.map((step, index) => (
            <Circle key={index} cx={xOf(step.minute)} cy={yOf(step.diff)} r={4} fill={sideColor(step.side)} stroke={colors.surface1} strokeWidth={1.5} />
          ))}
        </Svg>
      ) : (
        <View style={{ height: SCORE_H }} />
      )}
      <View style={styles.axisRow}>
        <Text style={styles.legendText} {...textScale.badge}>0'</Text>
        <Text style={styles.legendText} {...textScale.badge}>{`${Math.round(axisMax / 2)}'`}</Text>
        <Text style={styles.legendText} {...textScale.badge}>{`${axisMax}'`}</Text>
      </View>
    </View>
  );
});

/* ===================== HALKA (yüzde) ===================== */

const RING = 76;
const STROKE = 9;

export const PercentRing = memo(function PercentRing({
  value,
  color,
  label,
  sub,
}: {
  /** 0–1; null → "—" */
  value: number | null;
  color: string;
  label: string;
  sub: string;
}) {
  const r = (RING - STROKE) / 2;
  const c = 2 * Math.PI * r;
  const filled = value == null ? 0 : Math.max(0, Math.min(1, value)) * c;
  return (
    <View
      style={styles.ringCol}
      accessible
      accessibilityLabel={`${label}: ${value == null ? "veri yok" : formatPercent(value, { ratio: true })}. ${sub}`}
    >
      <View style={{ width: RING, height: RING }}>
        <Svg width={RING} height={RING}>
          <Circle cx={RING / 2} cy={RING / 2} r={r} stroke={colors.surface3} strokeWidth={STROKE} fill="none" />
          {filled > 0 ? (
            <Circle
              cx={RING / 2}
              cy={RING / 2}
              r={r}
              stroke={color}
              strokeWidth={STROKE}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={`${filled} ${c}`}
              transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
            />
          ) : null}
        </Svg>
        <View style={styles.ringCenter}>
          <Text style={styles.ringValue} {...textScale.badge}>
            {value == null ? "—" : formatPercent(value, { ratio: true })}
          </Text>
        </View>
      </View>
      <Text style={styles.ringName} numberOfLines={1} {...textScale.dense}>
        {label}
      </Text>
      <Text style={styles.ringSub} numberOfLines={2} {...textScale.dense}>
        {sub}
      </Text>
    </View>
  );
});

/* ===================== VERİMLİLİK + KALECİ ===================== */

export const EfficiencySection = memo(function EfficiencySection({
  analysis,
  homeName,
  awayName,
}: {
  analysis: MatchAnalysis;
  homeName: string;
  awayName: string;
}) {
  const { efficiency, totals } = analysis;
  const attacks = totals.attacks;
  const goalsNoOwn = {
    home: totals.goals.home - totals.ownGoals.away,
    away: totals.goals.away - totals.ownGoals.home,
  };
  const showConversion = attacks.home + attacks.away > 0 && (efficiency.conversion.home != null || efficiency.conversion.away != null);
  return (
    <>
      {showConversion || efficiency.shotsOnTarget ? (
        <>
          <PaperCard padded style={styles.cardGap}>
            <Overline>Hücum verimliliği</Overline>
            {efficiency.shotsOnTarget ? (
              <StatBar label="İsabetli şut" home={efficiency.shotsOnTarget.home} away={efficiency.shotsOnTarget.away} />
            ) : null}
            <StatBar label="Hücum hamlesi" home={attacks.home} away={attacks.away} />
            {showConversion ? (
              <View style={styles.ringRow}>
                <PercentRing
                  value={efficiency.conversion.home}
                  color={colors.accent}
                  label={displayName(homeName)}
                  sub={`${goalsNoOwn.home} gol / ${attacks.home} hamle`}
                />
                <Text style={styles.ringMid} {...textScale.badge}>
                  {upperTR("Gol dönüşümü")}
                </Text>
                <PercentRing
                  value={efficiency.conversion.away}
                  color={colors.slate}
                  label={displayName(awayName)}
                  sub={`${goalsNoOwn.away} gol / ${attacks.away} hamle`}
                />
              </View>
            ) : null}
            <Caption>
              Hücum hamlesi, reji panelinde girilen tehlike ve gol sayısıdır. İsabetli şut, gol ile rakip kalecinin kurtarışlarının toplamıdır.
            </Caption>
          </PaperCard>
        </>
      ) : null}
      {efficiency.keeper ? (
        <PaperCard padded style={styles.cardGap}>
          <Overline>Kaleci performansı</Overline>
          <StatBar label="Kurtarış" home={totals.saves.home} away={totals.saves.away} />
          <View style={styles.ringRow}>
            {efficiency.keeper.map((entry, index) => (
              <React.Fragment key={entry.side}>
                {index === 1 ? (
                  <Text style={styles.ringMid} {...textScale.badge}>
                    {upperTR("Kurtarış oranı")}
                  </Text>
                ) : null}
                <PercentRing
                  value={entry.rate}
                  color={sideColor(entry.side)}
                  label={displayName(entry.side === "home" ? homeName : awayName)}
                  sub={`${entry.saves} kurtarış · ${entry.conceded} yenen gol`}
                />
              </React.Fragment>
            ))}
          </View>
        </PaperCard>
      ) : null}
    </>
  );
});

/* ===================== DEVRELER ===================== */

const HALF_ROWS: { label: string; pick: (totals: Totals) => Pair }[] = [
  { label: "Gol", pick: (t) => t.goals },
  { label: "Hücum hamlesi", pick: (t) => t.attacks },
  { label: "Kurtarış", pick: (t) => t.saves },
  { label: "Faul", pick: (t) => t.fouls },
  {
    label: "Kart",
    pick: (t) => ({ home: t.yellow.home + t.red.home, away: t.yellow.away + t.red.away }),
  },
];

export const HalvesSection = memo(function HalvesSection({ halves }: { halves: NonNullable<MatchAnalysis["halves"]> }) {
  const blocks = [
    { title: "1. yarı", totals: halves.first },
    { title: "2. yarı", totals: halves.second },
  ].map((block) => ({
    ...block,
    rows: HALF_ROWS.map((row) => ({ label: row.label, ...row.pick(block.totals) })).filter(
      (row) => row.home > 0 || row.away > 0,
    ),
  }));
  if (blocks.every((block) => !block.rows.length)) return null;
  return (
    <PaperCard padded style={styles.cardGap}>
      {blocks.map((block, index) =>
        block.rows.length ? (
          <View key={block.title} style={index > 0 ? styles.halfGap : null}>
            <Overline>{block.title}</Overline>
            {block.rows.map((row) => (
              <StatBar key={row.label} label={row.label} home={row.home} away={row.away} />
            ))}
          </View>
        ) : null,
      )}
    </PaperCard>
  );
});

/* ===================== GOL TÜRLERİ ===================== */

export const GoalTypesSection = memo(function GoalTypesSection({ rows }: { rows: MatchAnalysis["goalTypes"] }) {
  if (!rows.length) return null;
  return (
    <PaperCard padded style={styles.cardGap}>
      {rows.map((row) => (
        <StatBar key={row.key} label={row.label} home={row.home} away={row.away} />
      ))}
    </PaperCard>
  );
});

/* ===================== OYUNCU LİDERLERİ ===================== */

export const LeadersSection = memo(function LeadersSection({
  rows,
  nameOf,
  onOpenPlayer,
}: {
  rows: LeaderRow[];
  nameOf: (playerId?: number | null) => string | null;
  onOpenPlayer?: (playerId: number) => void;
}) {
  const resolved = rows
    .map((row) => ({ row, names: row.playerIds.map((id) => ({ id, name: nameOf(id) })).filter((item) => item.name) }))
    .filter((item) => item.names.length > 0);
  if (!resolved.length) return null;
  return (
    <PaperCard style={styles.leaders}>
      {resolved.map(({ row, names }, index) => {
        const label = names.length > 2 ? `${names.length} oyuncu` : names.map((item) => displayName(item.name)).join(" · ");
        return (
          <View key={row.key} style={[styles.leaderRow, index > 0 ? styles.ruled : null]}>
            <View style={[styles.leaderKey, { backgroundColor: sideColor(row.side) }]} />
            <View style={styles.leaderTexts}>
              <Overline>{row.label}</Overline>
              <Text
                style={styles.leaderName}
                numberOfLines={1}
                {...textScale.dense}
                onPress={names.length === 1 && onOpenPlayer ? () => onOpenPlayer(names[0].id) : undefined}
              >
                {label}
              </Text>
            </View>
            <Text style={styles.leaderCount} {...textScale.badge}>
              {row.count}
            </Text>
          </View>
        );
      })}
    </PaperCard>
  );
});

/* ===================== STİLLER ===================== */

const styles = StyleSheet.create({
  cardGap: {
    gap: space.sm,
    marginBottom: space.md,
  },
  halfGap: {
    marginTop: space.lg,
  },
  caption: {
    ...type.caption,
    color: colors.textTertiary,
    paddingTop: space.xs,
  },
  overline: {
    ...type.overline,
    color: colors.textTertiary,
  },
  insightGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
  },
  insight: {
    flexGrow: 1,
    flexBasis: "46%",
    gap: space.xxs,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface2,
  },
  insightValue: {
    ...type.h3,
    color: colors.textPrimary,
  },
  legendRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.md,
    paddingTop: space.sm,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  legendText: {
    ...type.caption,
    color: colors.textTertiary,
  },
  legendCircle: {
    width: 10,
    height: 10,
    borderRadius: radius.pill,
  },
  legendSmall: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
  },
  legendSquare: {
    width: 8,
    height: 11,
    borderRadius: 2,
  },
  axisRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: PAD_X - 4,
  },
  shareBlock: {
    gap: space.xs,
    paddingBottom: space.md,
  },
  shareHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sharePct: {
    ...type.numSmStrong,
    fontFamily: fonts.bold,
  },
  shareTrack: {
    flexDirection: "row",
    height: 8,
    borderRadius: radius.pill,
    overflow: "hidden",
    backgroundColor: colors.surface3,
  },
  ringRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    paddingTop: space.md,
  },
  ringCol: {
    flex: 1,
    alignItems: "center",
    gap: space.xxs,
  },
  ringMid: {
    ...type.overline,
    color: colors.textTertiary,
    width: 64,
    textAlign: "center",
    paddingTop: space.xl,
  },
  ringCenter: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  ringValue: {
    ...type.numSmStrong,
    fontFamily: fonts.bold,
    color: colors.textPrimary,
  },
  ringName: {
    ...type.labelXs,
    color: colors.textPrimary,
    textAlign: "center",
  },
  ringSub: {
    ...type.caption,
    color: colors.textTertiary,
    textAlign: "center",
  },
  leaders: {
    paddingHorizontal: space.lg,
  },
  leaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: 56,
  },
  ruled: {
    borderTopWidth: hairline,
    borderTopColor: colors.separator,
  },
  leaderKey: {
    width: 4,
    height: 28,
    borderRadius: radius.pill,
  },
  leaderTexts: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  leaderName: {
    ...type.h3,
    color: colors.textPrimary,
  },
  leaderCount: {
    ...type.scoreMd,
    color: colors.textPrimary,
  },
});
