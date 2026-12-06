/**
 * ORTAK PROJE TAKVİMİ — her proje TEK satır.
 *
 * Satırın içinde: proje adı (dokununca proje açılır), dönemler tek yatay
 * çizgide renkli parçalar (çakışan aralık kesikli çizgi, kilometre taşı elmas),
 * çizginin altında tek satır "ElitLig · Ankara". Üstte ay ölçeği ve "bugün"
 * çizgisi; yatay kaydırma ve yakınlaştırma (hafta / ay / çeyrek / yıl).
 * Proje adları ve alt satır kaydırmada sabit kalır (üstte yüzer).
 * Parçaya dokununca ayrıntı sayfası açılır.
 *
 * Ajanda "Projeler" görünümü ve Projeler ana sayfası aynı bileşeni kullanır.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LayoutChangeEvent, ScrollView, StyleSheet, Text, View } from "react-native";
import Svg, { Line } from "react-native-svg";

import { BottomSheet, Button, EmptyState, ErrorState, SegmentedControl, SkeletonCard, Touchable, withAlpha } from "@/components/ui";
import {
  STATE_LABEL,
  ZOOMS,
  addIsoDays,
  dayLabel,
  dayNum,
  durationDays,
  overlapsOf,
  presetColor,
  rangeText,
  stateOf,
  subtitleOf,
  ticksOf,
  todayNum,
  zoomPx,
  type ZoomKey,
} from "@/lib/admin/projectTimeline";
import { getTimeline, timelineKeys, type Period, type TimelineProject } from "@/lib/api/admin/projectTimeline";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { SoftCard } from "../shell/HomeKit";
import { Help, Pill } from "../ui";
import { PeriodLines } from "./PeriodLines";

const HEADER_H = 32;
const ROW_H = 88;
const LINE_CY = 56;
const NAME_TOP = 4;
const LABEL_TOP = 30;
const SUB_TOP = 66;

export interface OpenProject {
  (id: number, extra?: { sekme?: string }): void;
}

interface Props {
  projects: TimelineProject[];
  onOpenProject: OpenProject;
  /** Kartın kendi yüzeyi (çakışma örtüsü bu renkle çizilir). */
  surface?: string;
}

export function ProjectGantt({ projects, onOpenProject, surface = colors.surface1 }: Props) {
  const [zoom, setZoom] = useState<ZoomKey>("month");
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<{ project: TimelineProject; period: Period } | null>(null);
  const scroller = useRef<ScrollView>(null);
  const px = zoomPx(zoom);
  const today = todayNum();

  const { from, to } = useMemo(() => {
    let lo = today - 21;
    let hi = today + 60;
    for (const p of projects) for (const x of p.periods) {
      lo = Math.min(lo, dayNum(x.start_date) - 7);
      hi = Math.max(hi, dayNum(x.end_date) + 14);
    }
    return { from: lo, to: hi };
  }, [projects, today]);

  const total = to - from + 1;
  const canvasW = Math.max(width, Math.ceil(total * px));
  const x = useCallback((d: number) => (d - from) * px, [from, px]);
  const height = HEADER_H + projects.length * ROW_H;
  const ticks = useMemo(() => ticksOf(from, to, zoom), [from, to, zoom]);

  const goToday = useCallback(
    (animated = true) => {
      if (!width) return;
      scroller.current?.scrollTo({ x: Math.max(0, x(today) - width * 0.3), animated });
    },
    [width, x, today]
  );
  // İlk açılışta ve yakınlaştırma değişince bugün görünür kalsın.
  useEffect(() => {
    const t = setTimeout(() => goToday(false), 30);
    return () => clearTimeout(t);
  }, [zoom, width, goToday]);

  return (
    <SoftCard padded={false} style={styles.wrap}>
      <View style={styles.bar}>
        <View style={styles.flex}>
          <SegmentedControl items={ZOOMS.map((z) => ({ key: z.key, label: z.label }))} value={zoom} onChange={setZoom} size="sm" />
        </View>
        <Touchable feedback="chip" haptic="selection" onPress={() => goToday(true)} style={styles.todayBtn} accessibilityRole="button" accessibilityLabel="Bugüne git">
          <Ionicons name="locate-outline" size={16} color={colors.danger} />
          <Text style={styles.todayText} {...textScale.badge}>Bugün</Text>
        </Touchable>
      </View>

      <View style={[styles.chart, { backgroundColor: surface }]} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
        <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator nestedScrollEnabled bounces={false} accessibilityLabel="Proje takvimi, yatay kaydırılır">
          <View style={{ width: canvasW, height }}>
            <Svg width={canvasW} height={height} style={StyleSheet.absoluteFill}>
              {ticks.map((t) => (
                <Line key={`g${t.day}`} x1={x(t.day)} x2={x(t.day)} y1={t.major ? 0 : HEADER_H - 8} y2={height} stroke={colors.border} strokeWidth={t.major ? 1 : 0.5} />
              ))}
              <Line x1={0} x2={canvasW} y1={HEADER_H} y2={HEADER_H} stroke={colors.borderStrong} strokeWidth={1} />
              {projects.map((p, i) => (
                <React.Fragment key={p.id}>
                  <Line x1={0} x2={canvasW} y1={HEADER_H + (i + 1) * ROW_H} y2={HEADER_H + (i + 1) * ROW_H} stroke={colors.border} strokeWidth={0.5} />
                  {p.periods.length ? (
                    <PeriodLines periods={p.periods} x={x} cy={HEADER_H + i * ROW_H + LINE_CY} px={px} cover={surface} />
                  ) : (
                    <Line x1={x(today - 14)} x2={x(today + 30)} y1={HEADER_H + i * ROW_H + LINE_CY} y2={HEADER_H + i * ROW_H + LINE_CY} stroke={colors.borderStrong} strokeWidth={2} strokeDasharray="3 5" />
                  )}
                </React.Fragment>
              ))}
              <Line x1={x(today) + px / 2} x2={x(today) + px / 2} y1={HEADER_H - 6} y2={height} stroke={colors.danger} strokeWidth={1.5} />
            </Svg>

            {ticks.map((t) => (
              <Text key={`l${t.day}`} style={[styles.tick, { left: x(t.day) + 4 }]} numberOfLines={1} {...textScale.badge}>
                {t.label}
              </Text>
            ))}
            <View style={[styles.todayTag, { left: Math.max(0, x(today) + px / 2 - 22) }]} pointerEvents="none">
              <Text style={styles.todayTagText} {...textScale.badge}>Bugün</Text>
            </View>

            {projects.map((p, i) => {
              const top = HEADER_H + i * ROW_H;
              return p.periods.map((per) => {
                const left = x(dayNum(per.start_date));
                const w = Math.max(per.kind === "milestone" ? 26 : 18, x(dayNum(per.end_date) + 1) - left);
                const label = per.kind !== "milestone" && w >= 64;
                return (
                  <Touchable
                    key={`h${per.id}`}
                    feedback="none"
                    onPress={() => setPicked({ project: p, period: per })}
                    style={[styles.hit, { left: per.kind === "milestone" ? left + px / 2 - 13 : left, top: top + LABEL_TOP, width: w }]}
                    accessibilityRole="button"
                    accessibilityLabel={`${p.name}: ${per.name}, ${rangeText(per)}`}
                  >
                    {label ? (
                      <Text style={styles.segLabel} numberOfLines={1} {...textScale.badge}>
                        {per.name}
                      </Text>
                    ) : null}
                  </Touchable>
                );
              });
            })}
          </View>
        </ScrollView>

        {/* Sabit katman: proje adı ve alt satır kaydırmada yerinde kalır. */}
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          {projects.map((p, i) => {
            const top = HEADER_H + i * ROW_H;
            const sub = subtitleOf(p);
            return (
              <React.Fragment key={p.id}>
                <Touchable
                  feedback="chip"
                  haptic="selection"
                  onPress={() => onOpenProject(p.id)}
                  style={[styles.name, { top: top + NAME_TOP, backgroundColor: withAlpha(surface, 0.9), maxWidth: Math.max(120, width - space.md * 2) }]}
                  accessibilityRole="button"
                  accessibilityLabel={`${p.name} projesini aç`}
                >
                  <View style={[styles.dot, { backgroundColor: p.color || colors.brand }]} />
                  <Text style={styles.nameText} numberOfLines={1} {...textScale.dense}>{p.name}</Text>
                  <Ionicons name="chevron-forward" size={13} color={colors.textTertiary} />
                </Touchable>
                <View style={[styles.sub, { top: top + SUB_TOP, backgroundColor: withAlpha(surface, 0.9), maxWidth: Math.max(120, width - space.md * 2) }]} pointerEvents="none">
                  <Text style={styles.subText} numberOfLines={1} {...textScale.dense}>
                    {sub || (p.periods.length ? "" : "Tarih eklenmedi")}
                  </Text>
                </View>
              </React.Fragment>
            );
          })}
        </View>
      </View>

      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={styles.swatchPeriod} />
          <Text style={styles.legendText} {...textScale.badge}>Dönem</Text>
          <Help k="period" />
        </View>
        <View style={styles.legendItem}>
          <View style={styles.swatchMile} />
          <Text style={styles.legendText} {...textScale.badge}>Kilometre taşı</Text>
          <Help k="milestone" />
        </View>
        <View style={styles.legendItem}>
          <View style={styles.swatchDash} />
          <Text style={styles.legendText} {...textScale.badge}>Çakışma</Text>
          <Help k="dashed" />
        </View>
      </View>

      <Detail picked={picked} onClose={() => setPicked(null)} onOpenProject={onOpenProject} />
    </SoftCard>
  );
}

/* ------------------------------ ayrıntı sayfası ------------------------------ */

function Detail({ picked, onClose, onOpenProject }: { picked: { project: TimelineProject; period: Period } | null; onClose: () => void; onOpenProject: OpenProject }) {
  // Kapanış animasyonunda içerik kaybolmasın.
  const last = useRef(picked);
  if (picked) last.current = picked;
  const cur = picked ?? last.current;
  const per = cur?.period;
  const proj = cur?.project;
  const overlaps = per && proj ? overlapsOf(proj.periods).filter((o) => o.a.id === per.id || o.b.id === per.id) : [];
  const state = per ? stateOf(per) : "future";
  const color = per ? presetColor(per.preset, per.color) : colors.brand;
  return (
    <BottomSheet
      visible={picked != null}
      onClose={onClose}
      title={per?.name}
      snap="content"
      footer={
        proj ? (
          <View style={styles.footer}>
            <Button label="Projeyi aç" variant="secondary" onPress={() => { onClose(); onOpenProject(proj.id); }} />
            {proj.can_edit !== false ? <Button label="Tarihleri düzenle" onPress={() => { onClose(); onOpenProject(proj.id, { sekme: "tarihler" }); }} /> : null}
          </View>
        ) : undefined
      }
    >
      {per && proj ? (
        <View style={styles.detail}>
          <View style={styles.detailPills}>
            <Pill label={per.kind === "milestone" ? "Kilometre taşı" : "Dönem"} color={color} icon={per.kind === "milestone" ? "diamond-outline" : "git-commit-outline"} />
            <Pill label={STATE_LABEL[state]} color={state === "now" ? colors.win : state === "past" ? colors.textSecondary : colors.info} />
          </View>
          <Text style={styles.detailProject} numberOfLines={1} {...textScale.dense}>{proj.name}{subtitleOf(proj) ? ` · ${subtitleOf(proj)}` : ""}</Text>
          <View style={styles.detailRow}>
            <Ionicons name="calendar-outline" size={16} color={colors.textTertiary} />
            <Text style={styles.detailText} {...textScale.dense}>{rangeText(per)}</Text>
          </View>
          {per.kind === "period" ? (
            <View style={styles.detailRow}>
              <Ionicons name="time-outline" size={16} color={colors.textTertiary} />
              <Text style={styles.detailText} {...textScale.dense}>{durationDays(per)} gün</Text>
            </View>
          ) : null}
          {per.description ? <Text style={styles.detailDesc} {...textScale.long}>{per.description}</Text> : null}
          {overlaps.map((o) => {
            const other = o.a.id === per.id ? o.b : o.a;
            return (
              <View key={other.id} style={styles.detailRow}>
                <Ionicons name="git-compare-outline" size={16} color={colors.warn} />
                <Text style={styles.detailText} {...textScale.dense}>
                  {other.name} ile çakışıyor ({dayLabel(addIsoDays("1970-01-01", o.start))} – {dayLabel(addIsoDays("1970-01-01", o.end))}, kesikli çizgi)
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}
    </BottomSheet>
  );
}

/* ------------------------------- veri sarmalı ------------------------------- */

/** Veriyi kendisi okur: iskelet, hata, boş durum ve takvim. */
export function ProjectTimelineBoard({ onOpenProject, surface }: { onOpenProject: OpenProject; surface?: string }) {
  const q = useQuery({ queryKey: timelineKeys.board(), queryFn: () => getTimeline(), staleTime: 30_000 });
  if (q.isLoading) return <SkeletonCard />;
  if (q.error && !q.data) return <ErrorState error={q.error} onRetry={() => void q.refetch()} variant="inline" />;
  const projects = q.data?.projects ?? [];
  if (!projects.length) {
    return <EmptyState variant="inline" icon="calendar-outline" title="Takvimde proje yok" body="Bir projeye Hazırlık, Organizasyon, Play-Off gibi dönemler ekleyin; hepsi burada tek çizgide görünür." />;
  }
  return (
    <View style={styles.gap}>
      <ProjectGantt projects={projects} onOpenProject={onOpenProject} surface={surface} />
      {projects.every((p) => !p.periods.length) ? (
        <Text style={styles.hint} {...textScale.dense}>Henüz hiçbir projede dönem yok. Proje içinde Tarihler bölümünden ekleyin.</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: space.md, gap: space.sm },
  legend: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: space.lg, rowGap: space.xs, paddingHorizontal: space.xs },
  legendItem: { flexDirection: "row", alignItems: "center", gap: space.xs },
  legendText: { ...type.labelXs, color: colors.textSecondary },
  swatchPeriod: { width: 18, height: 6, borderRadius: radius.pill, backgroundColor: colors.brand },
  swatchMile: { width: 8, height: 8, borderRadius: radius.none, backgroundColor: colors.danger, transform: [{ rotate: "45deg" }] },
  swatchDash: { width: 18, height: 0, borderTopWidth: 2, borderStyle: "dashed", borderColor: colors.textTertiary },
  gap: { gap: space.sm },
  flex: { flex: 1, minWidth: 0 },
  bar: { flexDirection: "row", alignItems: "center", gap: space.sm },
  todayBtn: { flexDirection: "row", alignItems: "center", gap: space.xs, minHeight: 36, paddingHorizontal: space.md, borderRadius: radius.pill, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  todayText: { ...type.labelXs, color: colors.danger },
  chart: { borderRadius: radius.lg, borderWidth: hairline, borderColor: colors.border, overflow: "hidden" },
  tick: { position: "absolute", top: 3, ...type.nano, color: colors.textTertiary },
  todayTag: { position: "absolute", top: HEADER_H - 16, paddingHorizontal: space.xs, borderRadius: radius.sm, backgroundColor: colors.danger },
  todayTagText: { ...type.nano, color: colors.onDark },
  hit: { position: "absolute", height: 36, justifyContent: "flex-start" },
  segLabel: { ...type.nano, color: colors.textSecondary },
  name: { position: "absolute", left: space.sm, flexDirection: "row", alignItems: "center", gap: space.xs, minHeight: 24, paddingHorizontal: space.xs, borderRadius: radius.sm },
  dot: { width: 8, height: 8, borderRadius: radius.pill },
  nameText: { ...type.label, color: colors.textPrimary, flexShrink: 1 },
  sub: { position: "absolute", left: space.sm, paddingHorizontal: space.xs, borderRadius: radius.sm },
  subText: { ...type.caption, color: colors.textSecondary },
  footer: { flexDirection: "row", gap: space.sm, justifyContent: "flex-end" },
  detail: { gap: space.sm, paddingBottom: space.md },
  detailPills: { flexDirection: "row", gap: space.xs, flexWrap: "wrap" },
  detailProject: { ...type.bodySm, color: colors.textSecondary },
  detailRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  detailText: { ...type.body, color: colors.textPrimary, flex: 1 },
  detailDesc: { ...type.bodySm, color: colors.textSecondary },
  hint: { ...type.caption, color: colors.textTertiary },
});
