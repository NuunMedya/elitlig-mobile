/**
 * BUGÜN SAHNESİ — koyu sahne: sıradaki (ya da süren) etkinliğin canlı geri
 * sayımı, bugünün zaman çizelgesi ve önümüzdeki 7 günün yoğunluk çubukları.
 * Çubuğa dokununca o günün görünümü açılır; çizelge satırına dokununca
 * etkinlik açılır. Geri sayım dakikada bir tazelenir.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useDraw } from "@/components/admin/tools/charts/motion";
import { CountNumber } from "@/components/admin/tools/charts/CountText";
import { STAGE_TONE } from "@/components/admin/tools/ToolKit";
import { Aurora, Touchable } from "@/components/ui";
import { eventColor } from "@/lib/admin/toolPalette";
import type { AgendaOccurrence } from "@/lib/api/admin/tools";
import { colors, hairline, radius, space, textScale, type, upperTR } from "@/theme";

import { formatClock } from "../agendaUtils";
import { countdownText, nextUp, todayTimeline, weekLoad, whenText, type DayLoad } from "./ajandaStats";

const BAR_MAX = 64;

export function AjandaHero({
  items,
  weekItems,
  dateText,
  onOpen,
  onDay,
  onCreate,
}: {
  /** Önümüzdeki günlerin birleşik listesi (geri sayım için). */
  items: AgendaOccurrence[];
  /** Bugünden itibaren 7 gün (yoğunluk için). */
  weekItems: AgendaOccurrence[];
  dateText: string;
  onOpen: (item: AgendaOccurrence) => void;
  onDay: (day: Date) => void;
  onCreate: () => void;
}) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const up = nextUp(items, now);
  const timeline = todayTimeline(items, now);
  const load = weekLoad(weekItems, now, 7, now);
  const todayCount = timeline.length;
  const left = timeline.filter((row) => row.state !== "past").length;
  const count = up ? countdownText(up.ms) : null;

  return (
    <View style={styles.stage}>
      <LinearGradient colors={colors.gradientAdminStage} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <Aurora variant="stage" />
      <Text style={styles.overline} numberOfLines={1} {...textScale.badge}>
        {upperTR(`Bugün · ${dateText}`)}
      </Text>

      {up && count ? (
        <Touchable feedback="chip" haptic="selection" onPress={() => onOpen(up.item)} style={styles.next} accessibilityRole="button" accessibilityLabel={`${up.live ? "Şu an" : "Sıradaki"}: ${up.item.title}. ${count.big} ${count.unit}`}>
          <View style={styles.countBox}>
            <Text style={[styles.countBig, up.live ? { color: STAGE_TONE.win } : null]} {...textScale.badge}>
              {count.big}
            </Text>
            {count.unit ? (
              <Text style={styles.countUnit} {...textScale.badge}>
                {up.live ? `${count.unit} kaldı` : count.unit}
              </Text>
            ) : null}
          </View>
          <View style={styles.flex}>
            <Text style={styles.nextLabel} {...textScale.badge}>
              {up.live ? "ŞU AN SÜRÜYOR" : "SIRADAKİ"}
            </Text>
            <Text style={styles.nextTitle} numberOfLines={2} {...textScale.dense}>
              {up.item.title}
            </Text>
            <Text style={styles.nextMeta} numberOfLines={1} {...textScale.dense}>
              {whenText(up.item, now)}
              {up.item.location ? ` · ${up.item.location}` : ""}
            </Text>
          </View>
          {up.item.remind_minutes != null ? <Ionicons name="notifications" size={16} color={colors.onDarkMuted} /> : null}
        </Touchable>
      ) : (
        <Touchable feedback="chip" haptic="light" onPress={onCreate} style={styles.next} accessibilityRole="button" accessibilityLabel="Etkinlik ekle">
          <View style={styles.emptyIcon}>
            <Ionicons name="calendar-clear-outline" size={26} color={STAGE_TONE.accent} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.nextTitle} {...textScale.dense}>
              Yaklaşan saatli etkinlik yok
            </Text>
            <Text style={styles.nextMeta} {...textScale.dense}>
              Dokun ya da (+) ile ekle. Yazarak da olur: “yarın 14:00 toplantı”.
            </Text>
          </View>
        </Touchable>
      )}

      <View style={styles.block}>
        <View style={styles.blockHead}>
          <Text style={styles.blockTitle} {...textScale.badge}>
            BUGÜNÜN ÇİZELGESİ
          </Text>
          <Text style={styles.blockMeta} {...textScale.badge}>
            {todayCount ? `${left} kaldı · ${todayCount} kayıt` : "boş gün"}
          </Text>
        </View>
        {timeline.length ? (
          timeline.slice(0, 6).map((row, index, arr) => {
            const color = eventColor(row.item);
            const past = row.state === "past";
            return (
              <Touchable
                key={row.item.occurrence_key}
                feedback="row"
                onPress={() => onOpen(row.item)}
                style={styles.tlRow}
                accessibilityRole="button"
                accessibilityLabel={`${row.item.all_day || row.item.source !== "event" ? "Gün boyu" : formatClock(row.item.occurrence_start)} ${row.item.title}`}
              >
                <Text style={[styles.tlTime, past ? styles.dim : null]} {...textScale.badge}>
                  {row.item.source === "event" && !row.item.all_day ? formatClock(row.item.occurrence_start) : "gün"}
                </Text>
                <View style={styles.rail}>
                  <View style={[styles.railLine, index === 0 ? styles.railFirst : null, index === arr.length - 1 ? styles.railLast : null]} />
                  <View style={[styles.railDot, { backgroundColor: past ? colors.inkPill : color }, row.state === "live" || row.state === "next" ? { borderColor: color, borderWidth: 2, backgroundColor: colors.adminBar } : null]} />
                </View>
                <Text style={[styles.tlTitle, past ? styles.dim : null, past ? styles.strike : null]} numberOfLines={1} {...textScale.dense}>
                  {row.item.title}
                </Text>
                {row.state === "live" ? <Text style={styles.liveTag} {...textScale.badge}>ŞİMDİ</Text> : null}
              </Touchable>
            );
          })
        ) : (
          <Text style={styles.blockMeta} {...textScale.dense}>
            Bugün için kayıt yok.
          </Text>
        )}
        {timeline.length > 6 ? (
          <Text style={styles.blockMeta} {...textScale.badge}>
            +{timeline.length - 6} kayıt daha
          </Text>
        ) : null}
      </View>

      <View style={styles.block}>
        <View style={styles.blockHead}>
          <Text style={styles.blockTitle} {...textScale.badge}>
            ÖNÜMÜZDEKİ 7 GÜN
          </Text>
          <View style={styles.total}>
            <CountNumber value={weekItems.length} style={styles.totalNum} />
            <Text style={styles.blockMeta} {...textScale.badge}> kayıt</Text>
          </View>
        </View>
        <Bars load={load} onDay={onDay} />
      </View>
    </View>
  );
}

function Bars({ load, onDay }: { load: DayLoad[]; onDay: (day: Date) => void }) {
  const p = useDraw("hero-bars", 200, 800);
  const max = Math.max(1, ...load.map((d) => d.count));
  return (
    <View style={styles.bars}>
      {load.map((d) => {
        const h = d.count ? Math.max(6, (d.count / max) * BAR_MAX) : 3;
        const heavy = d.count >= 5 || d.hours >= 6;
        return (
          <Touchable
            key={d.day.toISOString()}
            feedback="chip"
            haptic="selection"
            onPress={() => onDay(d.day)}
            style={styles.barCol}
            accessibilityRole="button"
            accessibilityLabel={`${d.label} ${d.day.getDate()}: ${d.count} kayıt${d.hours ? `, yaklaşık ${Math.round(d.hours * 10) / 10} saat` : ""}`}
          >
            <Text style={[styles.barCount, d.count ? null : styles.dim]} {...textScale.badge}>
              {d.count}
            </Text>
            <View style={styles.barTrack}>
              <View style={[styles.bar, { height: h * p, backgroundColor: d.isToday ? STAGE_TONE.accent : heavy ? STAGE_TONE.warn : colors.onDarkMuted, opacity: d.count ? 1 : 0.4 }]} />
            </View>
            <Text style={[styles.barLabel, d.isToday ? { color: STAGE_TONE.accent } : null]} {...textScale.badge}>
              {d.isToday ? "Bugün" : d.label}
            </Text>
          </Touchable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: space.xxs },
  stage: { borderRadius: radius.xxl, overflow: "hidden", backgroundColor: colors.adminBar, padding: space.lg, gap: space.md, borderWidth: hairline, borderColor: colors.inkTileBorder },
  overline: { ...type.overline, color: colors.onDarkMuted },
  next: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 84, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.inkTile, borderWidth: hairline, borderColor: colors.inkTileBorder },
  countBox: { minWidth: 74, alignItems: "center" },
  countBig: { ...type.scoreLg, color: colors.onDark },
  countUnit: { ...type.micro, color: colors.onDarkMuted },
  nextLabel: { ...type.overline, color: STAGE_TONE.accent },
  nextTitle: { ...type.h2, color: colors.onDark },
  nextMeta: { ...type.caption, color: colors.onDarkMuted },
  emptyIcon: { width: 54, height: 54, borderRadius: radius.lg, alignItems: "center", justifyContent: "center", backgroundColor: colors.inkPill },
  block: { gap: space.xs, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.inkTile, borderWidth: hairline, borderColor: colors.inkTileBorder },
  blockHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  blockTitle: { ...type.overline, color: colors.onDarkMuted },
  blockMeta: { ...type.caption, color: colors.onDarkMuted },
  total: { flexDirection: "row", alignItems: "baseline" },
  totalNum: { ...type.metricSm, color: colors.onDark },
  tlRow: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 44 },
  tlTime: { width: 40, ...type.tableNumStrong, color: colors.onDark },
  rail: { width: 14, alignSelf: "stretch", alignItems: "center", justifyContent: "center" },
  railLine: { position: "absolute", top: 0, bottom: 0, width: 2, backgroundColor: colors.inkPill },
  railFirst: { top: "50%" },
  railLast: { bottom: "50%" },
  railDot: { width: 10, height: 10, borderRadius: radius.pill },
  tlTitle: { flex: 1, ...type.h3, color: colors.onDark },
  dim: { color: colors.onDarkMuted },
  strike: { textDecorationLine: "line-through" },
  liveTag: { ...type.nano, color: STAGE_TONE.win },
  bars: { flexDirection: "row", alignItems: "flex-end", gap: space.xs, paddingTop: space.xs },
  barCol: { flex: 1, alignItems: "center", gap: space.xxs, minHeight: 44 },
  barCount: { ...type.numSmStrong, color: colors.onDark },
  barTrack: { height: BAR_MAX, justifyContent: "flex-end", width: "100%", alignItems: "center" },
  bar: { width: "62%", borderRadius: radius.xs },
  barLabel: { ...type.micro, color: colors.onDarkMuted },
});
