/**
 * AJANDA GÖRÜNÜMLERİ — ay ızgarası, saat ızgarası (hafta/gün), gün listesi
 * ve 60 günlük liste. Web elitlig-client tools/Agenda.js MonthView, TimeGrid,
 * DayList ve ListView'in mobil karşılığı.
 *
 * GECE TEMASI: ay ızgarası cam kartta, bugün imza degradeli daire, seçili
 * gün halka; etkinlik noktaları renkli kapsül. Gün listesi etkinlik
 * renginde yarı saydam kartlar: büyük Archivo saat, tür IconTile'ı, yer.
 *
 * MOBİL UYARLAMA: ay hücresi telefonda ~48px olduğundan etkinlik başlığı
 * yerine renkli noktalar çizilir; seçili günün listesi ızgaranın altında
 * durur (web'de yan panel). Hücreye basılı tutmak o güne yeni etkinlik açar
 * (web'de çift tıklama). Saat ızgarasında boş alana dokunmak o saate
 * etkinlik açar.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";

import { LinearGradient } from "expo-linear-gradient";

import { IconTile, Touchable, withAlpha, type IconTileTone } from "@/components/ui";
import { presetColor, rangeText } from "@/lib/admin/projectTimeline";
import { eventColor } from "@/lib/admin/toolPalette";
import { EVENT_CATEGORY_LABELS, RECURRENCE_LABELS, type AgendaOccurrence, type AgendaPeriodBand } from "@/lib/api/admin/tools";
import { colors, hairline, radius, space, textScale, type, upperTR } from "@/theme";

import { SwipeRow } from "./SwipeRow";

import {
  WEEKDAYS,
  formatClock,
  isoDate,
  itemsOnDay,
  layoutLanes,
  monthGrid,
  relativeDayLocal,
  sameDay,
  startOfDay,
} from "./agendaUtils";

const HOUR_PX = 52;

/** Etkinlik türü → IconTile simgesi ve tonu (kart kimliği). */
const CATEGORY_ICON: Record<string, { icon: keyof typeof Ionicons.glyphMap; tone: IconTileTone }> = {
  general: { icon: "calendar-outline", tone: "signature" },
  match: { icon: "football-outline", tone: "mint" },
  meeting: { icon: "people-outline", tone: "violet" },
  training: { icon: "fitness-outline", tone: "cyan" },
  deadline: { icon: "alarm-outline", tone: "red" },
  payment: { icon: "card-outline", tone: "gold" },
  personal: { icon: "person-outline", tone: "pink" },
};

/** Proje öğesi türü → etiket ve simge (web agendaProjects.js PROJECT_KINDS). */
export const PROJECT_KINDS: Record<string, { label: string; icon: keyof typeof Ionicons.glyphMap }> = {
  project_start: { label: "Proje başlangıcı", icon: "flag-outline" },
  project_end: { label: "Proje bitişi", icon: "checkmark-done-outline" },
  step: { label: "Proje adımı", icon: "git-branch-outline" },
  deadline: { label: "Adım son günü", icon: "hourglass-outline" },
  question: { label: "Soru son tarihi", icon: "help-circle-outline" },
  lead: { label: "Görüşme takibi", icon: "call-outline" },
};

/** Gün sütununda saatli blok çizilecek mi (yalnız saatli etkinlikler). */
const isTimedBlock = (item: AgendaOccurrence) => item.source === "event" && !item.all_day;

/** Öğenin alt satırı: tür · aşama · proje adı (proje öğeleri) ya da tür · yer · tekrar. */
function subtitleOf(item: AgendaOccurrence): string {
  if (item.source === "todo") return "Yapılacak";
  if (item.source === "project") return [PROJECT_KINDS[item.kind ?? "step"]?.label, item.phase_name, item.project?.name].filter(Boolean).join(" · ");
  return `${EVENT_CATEGORY_LABELS[item.category] ?? "Genel"}${item.location ? ` · ${item.location}` : ""}${item.recurrence && item.recurrence !== "none" ? ` · ${RECURRENCE_LABELS[item.recurrence]}` : ""}`;
}

/* ═══════════════════════════ PROJE DÖNEM BANTLARI ═══════════════════════════ */

const isoOf = (day: Date) => `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
/** O güne denk gelen proje dönemleri / kilometre taşları. */
export const bandsOnDay = (bands: AgendaPeriodBand[] | undefined, day: Date) => {
  const iso = isoOf(day);
  return (bands ?? []).filter((b) => b.start_date <= iso && b.end_date >= iso);
};

/** Seçili gün altındaki "Proje dönemleri" listesi. */
export function DayBands({ bands, day, onOpen }: { bands?: AgendaPeriodBand[]; day: Date; onOpen: (band: AgendaPeriodBand) => void }) {
  const list = bandsOnDay(bands, day);
  if (!list.length) return null;
  return (
    <View style={styles.bandList}>
      <Text style={styles.bandHead} {...textScale.badge}>{upperTR("Proje dönemleri")}</Text>
      {list.map((b) => (
        <Touchable key={b.occurrence_key} feedback="row" haptic="light" onPress={() => onOpen(b)} style={styles.bandRow} accessibilityRole="button" accessibilityLabel={`${b.project.name}: ${b.name}, ${rangeText({ kind: b.kind, start_date: b.start_date, end_date: b.end_date })}`}>
          <View style={[styles.bandSwatch, { backgroundColor: presetColor(b.preset, b.color) }]} />
          <View style={styles.flex}>
            <Text style={styles.bandTitle} numberOfLines={1} {...textScale.dense}>{b.name}</Text>
            <Text style={styles.bandSub} numberOfLines={1} {...textScale.dense}>{b.project.name} · {rangeText({ kind: b.kind, start_date: b.start_date, end_date: b.end_date }, false)}</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
        </Touchable>
      ))}
    </View>
  );
}

/* ═══════════════════════════ AY ═══════════════════════════ */

export const MonthView = memo(function MonthView({
  cursor,
  items,
  selected,
  onSelect,
  onCreate,
  bands,
}: {
  bands?: AgendaPeriodBand[];
  cursor: Date;
  items: AgendaOccurrence[];
  selected: Date;
  onSelect: (day: Date) => void;
  onCreate: (day: Date) => void;
}) {
  const days = useMemo(() => monthGrid(cursor.getFullYear(), cursor.getMonth()), [cursor]);
  const today = new Date();
  return (
    <View style={styles.month}>
      <View style={styles.weekRow}>
        {WEEKDAYS.map((name, i) => (
          <Text key={name} style={[styles.wd, i >= 5 ? styles.wdWeekend : null]} {...textScale.badge}>
            {upperTR(name)}
          </Text>
        ))}
      </View>
      {Array.from({ length: 6 }, (_, week) => (
        <View key={week} style={styles.weekRow}>
          {days.slice(week * 7, week * 7 + 7).map((day) => {
            const list = itemsOnDay(items, day);
            const outside = day.getMonth() !== cursor.getMonth();
            const isToday = sameDay(day, today);
            const isSelected = sameDay(day, selected);
            return (
              <Touchable
                key={day.toISOString()}
                feedback="none"
                haptic="selection"
                onPress={() => onSelect(day)}
                onLongPress={() => onCreate(day)}
                style={[styles.cell, isSelected ? styles.cellSelected : null]}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={`${day.toLocaleDateString("tr-TR", { day: "numeric", month: "long" })}, ${list.length} etkinlik`}
                accessibilityHint="Seçmek için dokun, etkinlik eklemek için basılı tut"
              >
                <View style={[styles.num, isSelected && !isToday ? styles.numSelected : null]}>
                  {isToday ? <LinearGradient colors={colors.gradientSignature} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, styles.numFill]} /> : null}
                  <Text
                    style={[styles.numText, outside ? styles.outside : null, isToday ? styles.numTodayText : null]}
                    {...textScale.badge}
                  >
                    {day.getDate()}
                  </Text>
                </View>
                <View style={styles.dots}>
                  {list.slice(0, 3).map((item) => (
                    <View
                      key={item.occurrence_key}
                      style={[styles.dot, { backgroundColor: eventColor(item) }, item.source !== "event" ? styles.dotTodo : null]}
                    />
                  ))}
                </View>
                {list.length > 3 ? (
                  <Text style={styles.more} {...textScale.badge}>
                    +{list.length - 3}
                  </Text>
                ) : null}
                <View style={styles.bandBars}>
                  {bandsOnDay(bands, day).slice(0, 2).map((b) => (
                    <View key={b.occurrence_key} style={[styles.bandBar, { backgroundColor: presetColor(b.preset, b.color) }]} />
                  ))}
                </View>
              </Touchable>
            );
          })}
        </View>
      ))}
    </View>
  );
});

/* ═══════════════════════════ SAAT IZGARASI ═══════════════════════════ */

export function TimeGrid({
  days,
  items,
  onCreate,
  onOpen,
  bands,
}: {
  bands?: AgendaPeriodBand[];
  days: Date[];
  items: AgendaOccurrence[];
  onCreate: (day: Date, hour: number) => void;
  onOpen: (item: AgendaOccurrence) => void;
}) {
  const scrollRef = useRef<ScrollView>(null);
  const [now, setNow] = useState(() => new Date());
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const startHour = days.some((d) => sameDay(d, new Date())) ? Math.max(0, new Date().getHours() - 1.5) : 7.5;
    const t = setTimeout(() => scrollRef.current?.scrollTo({ y: HOUR_PX * startHour, animated: false }), 0);
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => {
      clearTimeout(t);
      clearInterval(timer);
    };
  }, []);
  const hours = Array.from({ length: 24 }, (_, h) => h);
  const gutter = 40;
  const colWidth = width ? (width - gutter) / days.length : 0;
  const single = days.length === 1;

  return (
    <View style={styles.time} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
      <View style={styles.timeHead}>
        <View style={{ width: gutter }} />
        {days.map((day) => {
          const allDay = itemsOnDay(items, day).filter((item) => !isTimedBlock(item));
          const isToday = sameDay(day, now);
          return (
            <View key={day.toISOString()} style={[styles.timeDay, { width: colWidth || undefined }]}>
              {!single ? (
                <>
                  <Text style={[styles.timeWd, isToday ? styles.todayText : null]} {...textScale.badge}>
                    {WEEKDAYS[(day.getDay() + 6) % 7]}
                  </Text>
                  <Text style={[styles.timeNum, isToday ? styles.todayText : null]} {...textScale.badge}>
                    {day.getDate()}
                  </Text>
                </>
              ) : null}
              {bandsOnDay(bands, day).slice(0, single ? 4 : 2).map((b) => (
                <View key={b.occurrence_key} style={[styles.headBand, { backgroundColor: withAlpha(presetColor(b.preset, b.color), 0.25), borderColor: presetColor(b.preset, b.color) }]} accessibilityLabel={`Proje dönemi: ${b.title}`}>
                  <Text style={styles.allDayText} numberOfLines={1} {...textScale.badge}>{single ? b.title : b.name}</Text>
                </View>
              ))}
              {allDay.slice(0, single ? 6 : 2).map((item) => (
                <Touchable
                  key={item.occurrence_key}
                  feedback="chip"
                  onPress={() => onOpen(item)}
                  style={[styles.allDay, { backgroundColor: withAlpha(eventColor(item), 0.2), borderColor: eventColor(item) }, item.source !== "event" ? styles.dashed : null]}
                  accessibilityLabel={`${item.source === "todo" ? "Yapılacak" : item.source === "project" ? "Proje" : "Tüm gün"}: ${item.title}`}
                >
                  <Text style={styles.allDayText} numberOfLines={1} {...textScale.badge}>
                    {item.title}
                  </Text>
                </Touchable>
              ))}
              {allDay.length > (single ? 6 : 2) ? (
                <Text style={styles.more} {...textScale.badge}>
                  +{allDay.length - (single ? 6 : 2)}
                </Text>
              ) : null}
            </View>
          );
        })}
      </View>
      <ScrollView ref={scrollRef} style={styles.timeScroll} nestedScrollEnabled>
        <View style={[styles.grid, { height: HOUR_PX * 24 }]}>
          <View style={{ width: gutter }}>
            {hours.map((h) => (
              <Text key={h} style={[styles.hour, { top: h * HOUR_PX - 6 }]} {...textScale.badge}>
                {h ? `${String(h).padStart(2, "0")}:00` : ""}
              </Text>
            ))}
          </View>
          {days.map((day) => {
            const timed = itemsOnDay(items, day).filter(isTimedBlock);
            const boxes = layoutLanes(timed, day);
            return (
              <Touchable
                key={day.toISOString()}
                feedback="none"
                onPress={(event) => onCreate(day, Math.max(0, Math.min(23, Math.floor(event.nativeEvent.locationY / HOUR_PX))))}
                style={[styles.col, { width: colWidth || undefined }]}
                accessibilityLabel={`${day.toLocaleDateString("tr-TR", { weekday: "long", day: "numeric" })} — etkinlik eklemek için dokun`}
              >
                {hours.map((h) => (
                  <View key={h} pointerEvents="none" style={[styles.line, { top: h * HOUR_PX }]} />
                ))}
                {sameDay(day, now) ? (
                  <View pointerEvents="none" style={[styles.now, { top: ((now.getHours() * 60 + now.getMinutes()) / 60) * HOUR_PX }]} />
                ) : null}
                {boxes.map(({ item, lane, lanes, top, height }) => {
                  const color = eventColor(item);
                  const laneWidth = colWidth ? (colWidth - 2) / lanes : 0;
                  return (
                    <Touchable
                      key={item.occurrence_key}
                      feedback="card"
                      onPress={() => onOpen(item)}
                      style={[
                        styles.block,
                        {
                          top: (top / 60) * HOUR_PX,
                          height: Math.max(22, (height / 60) * HOUR_PX - 2),
                          left: 1 + lane * laneWidth,
                          width: laneWidth ? laneWidth - 2 : undefined,
                          backgroundColor: withAlpha(color, 0.22),
                          borderLeftColor: color,
                        },
                      ]}
                      accessibilityLabel={`${formatClock(item.occurrence_start)} ${item.title}`}
                    >
                      <Text style={styles.blockTitle} numberOfLines={single ? 2 : 3} {...textScale.badge}>
                        {item.title}
                      </Text>
                      {single || lanes === 1 ? (
                        <Text style={styles.blockMeta} numberOfLines={1} {...textScale.badge}>
                          {formatClock(item.occurrence_start)}
                          {item.occurrence_end ? ` – ${formatClock(item.occurrence_end)}` : ""}
                          {single && item.location ? ` · ${item.location}` : ""}
                        </Text>
                      ) : null}
                    </Touchable>
                  );
                })}
              </Touchable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

/* ═══════════════════════════ GÜN LİSTESİ ═══════════════════════════ */

export function DayList({
  items,
  onOpen,
  emptyText,
  onPostpone,
  onDelete,
}: {
  items: AgendaOccurrence[];
  onOpen: (item: AgendaOccurrence) => void;
  emptyText?: string;
  /** Sağa kaydırınca: etkinliği ertele (yalnız etkinlik satırlarında). */
  onPostpone?: (item: AgendaOccurrence) => void;
  /** Sola kaydırınca: etkinliği sil. */
  onDelete?: (item: AgendaOccurrence) => void;
}) {
  if (!items.length) {
    return emptyText ? (
      <Text style={styles.empty} {...textScale.long}>
        {emptyText}
      </Text>
    ) : null;
  }
  return (
    <View style={styles.dayList}>
      {items.map((item) => {
        const isEvent = item.source === "event";
        const row = <DayItem item={item} onOpen={onOpen} />;
        if (!isEvent || (!onPostpone && !onDelete)) return <React.Fragment key={item.occurrence_key}>{row}</React.Fragment>;
        return (
          <SwipeRow
            key={item.occurrence_key}
            rounded
            right={onPostpone ? { label: "Yarına", icon: "arrow-redo-outline", color: colors.warn, onTrigger: () => onPostpone(item) } : undefined}
            left={onDelete ? { label: "Sil", icon: "trash-outline", onTrigger: () => onDelete(item) } : undefined}
          >
            {row}
          </SwipeRow>
        );
      })}
    </View>
  );
}

function DayItem({ item, onOpen }: { item: AgendaOccurrence; onOpen: (item: AgendaOccurrence) => void }) {
  const isEvent = item.source === "event";
  const color = eventColor(item);
  const kind = item.source === "project" ? PROJECT_KINDS[item.kind ?? "step"] : null;
  const icon: keyof typeof Ionicons.glyphMap = item.source === "todo" ? "checkbox-outline" : kind ? kind.icon : CATEGORY_ICON[item.category]?.icon ?? "calendar-outline";
  const tone: IconTileTone = isEvent ? CATEGORY_ICON[item.category]?.tone ?? "signature" : "neutral";
  return (
    <Touchable
      feedback="card"
      onPress={() => onOpen(item)}
      style={[styles.dayItem, { backgroundColor: isEvent ? withAlpha(color, 0.1) : colors.surface1, borderColor: withAlpha(color, 0.3) }]}
      accessibilityRole="button"
      accessibilityLabel={`${isEvent && !item.all_day ? formatClock(item.occurrence_start) : "Gün boyu"} ${item.title}`}
    >
      <View style={[styles.bar, { backgroundColor: color }, !isEvent ? styles.barTodo : null]} />
      <View style={styles.dayTime}>
        <Text style={styles.dayTimeText} {...textScale.badge}>
          {item.source === "todo" ? "Son" : item.source === "project" ? "Plan" : item.all_day ? "Tüm" : formatClock(item.occurrence_start)}
        </Text>
        <Text style={styles.dayTimeEnd} {...textScale.badge}>
          {item.source === "todo" ? formatClock(item.occurrence_start) : isEvent && item.occurrence_end && !item.all_day ? formatClock(item.occurrence_end) : "gün"}
        </Text>
      </View>
      <IconTile icon={icon} tone={tone} size={36} glow={false} />
      <View style={styles.dayMain}>
        <Text style={styles.dayTitle} numberOfLines={2} {...textScale.dense}>
          {item.title}
        </Text>
        <View style={styles.dayMetaRow}>
          <Ionicons name={item.location ? "location-outline" : "pricetag-outline"} size={12} color={colors.textTertiary} />
          <Text style={styles.dayMeta} numberOfLines={1} {...textScale.dense}>
            {subtitleOf(item)}
          </Text>
          {item.remind_minutes != null && isEvent ? <Ionicons name="notifications-outline" size={12} color={colors.textTertiary} accessibilityLabel="hatırlatmalı" /> : null}
          {item.recurrence && item.recurrence !== "none" ? <Ionicons name="repeat" size={12} color={colors.textTertiary} accessibilityLabel="tekrarlanan" /> : null}
        </View>
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
    </Touchable>
  );
}

/* ═══════════════════════════ LİSTE (60 GÜN) ═══════════════════════════ */

export function groupByDay(items: AgendaOccurrence[]): { key: string; title: string; hint: string; items: AgendaOccurrence[] }[] {
  const map = new Map<string, AgendaOccurrence[]>();
  for (const item of items) {
    const key = isoDate(new Date(item.occurrence_start));
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(item);
  }
  return [...map.entries()].map(([key, list]) => {
    const [y, m, d] = key.split("-").map(Number);
    const date = new Date(y, m - 1, d, 12);
    return {
      key,
      title: relativeDayLocal(date),
      hint: date.toLocaleDateString("tr-TR", { day: "numeric", month: "long" }),
      items: itemsOnDay(list, startOfDay(date)),
    };
  });
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  bandList: { gap: space.xs },
  bandHead: { ...type.overline, color: colors.textTertiary },
  bandRow: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 48, paddingHorizontal: space.sm, borderRadius: radius.md, backgroundColor: colors.surface2 },
  bandSwatch: { width: 6, alignSelf: "stretch", borderRadius: radius.sm, marginVertical: space.xs },
  bandTitle: { ...type.label, color: colors.textPrimary },
  bandSub: { ...type.caption, color: colors.textSecondary },
  bandBars: { alignSelf: "stretch", gap: 2, marginTop: 2, paddingHorizontal: 2 },
  bandBar: { height: 3, borderRadius: 2 },
  headBand: { borderWidth: hairline, borderRadius: radius.sm, paddingHorizontal: 2 },
  month: { gap: 2, padding: space.sm, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  weekRow: { flexDirection: "row" },
  wd: { flex: 1, textAlign: "center", ...type.nano, color: colors.textTertiary, paddingVertical: space.xs },
  wdWeekend: { color: colors.brandAccent },
  cell: {
    flex: 1,
    height: 54,
    alignItems: "center",
    paddingTop: space.xs,
    gap: space.xxs,
    borderRadius: radius.sm,
  },
  cellSelected: { backgroundColor: colors.brandDim },
  num: { width: 30, height: 30, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  numFill: { borderRadius: radius.pill },
  numSelected: { borderWidth: 1.5, borderColor: colors.brandAccent },
  numText: { ...type.tableNum, color: colors.textPrimary },
  numTodayText: { color: colors.onDark },
  outside: { color: colors.textDisabled },
  dots: { flexDirection: "row", gap: 3 },
  dot: { width: 8, height: 4, borderRadius: 2 },
  dotTodo: { borderRadius: 1 },
  more: { ...type.nano, color: colors.textTertiary },

  time: { flex: 1 },
  timeHead: {
    flexDirection: "row",
    borderBottomWidth: hairline,
    borderBottomColor: colors.separator,
    paddingBottom: space.xs,
  },
  timeDay: { alignItems: "stretch", gap: 2, paddingHorizontal: 1 },
  timeWd: { ...type.micro, color: colors.textTertiary, textAlign: "center" },
  timeNum: { ...type.tableNumStrong, color: colors.textPrimary, textAlign: "center" },
  todayText: { color: colors.brandAccent },
  allDay: { borderRadius: radius.xs, borderLeftWidth: 3, paddingHorizontal: 3, paddingVertical: 1 },
  dashed: { borderStyle: "dashed", borderWidth: 1 },
  allDayText: { ...type.nano, color: colors.textPrimary },
  timeScroll: { flex: 1 },
  grid: { flexDirection: "row" },
  hour: { position: "absolute", right: space.xs, ...type.nano, color: colors.textTertiary },
  col: { height: HOUR_PX * 24, borderLeftWidth: hairline, borderLeftColor: colors.separator },
  line: { position: "absolute", left: 0, right: 0, height: hairline, backgroundColor: colors.separator },
  now: { position: "absolute", left: 0, right: 0, height: 2, backgroundColor: colors.live },
  block: {
    position: "absolute",
    borderRadius: radius.xs,
    borderLeftWidth: 3,
    paddingHorizontal: 3,
    paddingVertical: 2,
    overflow: "hidden",
  },
  blockTitle: { ...type.labelXs, color: colors.textPrimary },
  blockMeta: { ...type.nano, color: colors.textSecondary },

  empty: { ...type.bodySm, color: colors.textTertiary, paddingVertical: space.md },
  dayList: { gap: space.sm },
  dayItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    minHeight: 64,
    paddingVertical: space.sm,
    paddingRight: space.md,
    borderRadius: radius.lg,
    borderWidth: hairline,
    overflow: "hidden",
  },
  bar: { width: 4, alignSelf: "stretch" },
  barTodo: { opacity: 0.6 },
  dayTime: { width: 50, alignItems: "center" },
  dayTimeText: { ...type.metricSm, color: colors.textPrimary },
  dayTimeEnd: { ...type.numSm, color: colors.textTertiary },
  dayMain: { flex: 1, gap: 2 },
  dayTitle: { ...type.h4, color: colors.textPrimary },
  dayMetaRow: { flexDirection: "row", alignItems: "center", gap: space.xs },
  dayMeta: { flex: 1, ...type.caption, color: colors.textTertiary },
});
