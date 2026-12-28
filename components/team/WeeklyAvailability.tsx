/**
 * HAFTALIK MÜSAİTLİK — takım başkanı (web: WeeklyAvailability).
 *
 * Her hafta gerçek tarihleriyle ayrı doldurulur: bir hafta pazar, öbür hafta
 * perşembe müsait olunabilir. Telefon için gün gün düzenleme:
 *   · üstte hafta gezgini (önceki / sonraki / bu hafta),
 *   · 7 günlük şerit (tarih + durum noktası); bir güne dokununca o gün açılır,
 *   · seçili günün saat çipleri: dokundukça boş → uygun → zorda kalırsak → boş,
 *   · gün işlemleri: tüm gün uygun / zorda kalırsak, müsait değil, temizle,
 *     önceki günü kopyala, bu günü sonraki günlere uygula; gün notu,
 *   · hafta işlemleri: geçen haftayı kopyala, şablonu uygula, şablon olarak kaydet.
 * Geçmiş günler salt okunur. "Kaydet" haftayı doldurulmuş yapar; işaretsiz
 * günler o hafta müsait değil sayılır.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useEffect, useMemo, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { Badge, Button, EmptyState, ErrorState, Skeleton, Touchable, useToast } from "@/components/ui";
import {
  cellsFromRanges,
  rangesFromCells,
  rangesText,
  statusFromRanges,
  type DayStatus,
  type HourRow,
  type Level,
  type TimeRange,
} from "@/lib/availabilityWeek";
import { getMyWeek, saveMyTemplate, saveMyWeek, type MyWeekDay, type WeekDayInput } from "@/lib/api/availability";
import { formatDateShort } from "@/lib/format";
import { ApiError } from "@/lib/http";
import { frame, colors, hairline, layout, radius, space, textScale, type } from "@/theme";

type Source = "manual" | "template" | "copy";

interface Draft {
  status: "no" | null;
  cells: Record<string, Level>;
  note: string;
  source: Source;
  touched: boolean;
  original: MyWeekDay;
}

const NEXT: Record<string, Level | undefined> = { none: "yes", yes: "maybe", maybe: undefined };

function toDraft(day: MyWeekDay, hours: HourRow[]): Draft {
  return {
    status: day.status === "no" ? "no" : null,
    cells: day.status === "no" ? {} : cellsFromRanges(day.ranges, hours),
    note: day.note || "",
    source: (day.source as Source) || "manual",
    touched: false,
    original: day,
  };
}

function toPayload(day: MyWeekDay, draft: Draft, hours: HourRow[]): WeekDayInput {
  if (!draft.touched) {
    return { date: day.date, status: day.status, ranges: day.ranges ?? [], note: day.note ?? "", source: (day.source as Source) || "manual" };
  }
  if (draft.status === "no") return { date: day.date, status: "no", ranges: [], note: draft.note, source: draft.source };
  const ranges = rangesFromCells(draft.cells, hours);
  return { date: day.date, status: statusFromRanges(ranges), ranges, note: draft.note, source: draft.source };
}

const dayState = (draft: Draft | undefined): DayStatus | null => {
  if (!draft) return null;
  if (draft.status === "no") return "no";
  const values = Object.values(draft.cells);
  if (!values.length) return null;
  return values.includes("yes") ? "yes" : "maybe";
};

const DOT: Record<string, string> = { yes: colors.win, maybe: colors.warn, no: colors.danger };

export function WeeklyAvailability({ top }: { top?: React.ReactNode }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [week, setWeek] = useState<string | undefined>(undefined);
  const [drafts, setDrafts] = useState<Record<string, Draft> | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  const query = useQuery({ queryKey: ["takim", "availability-week", week ?? "current"], queryFn: () => getMyWeek(week) });
  const data = query.data;
  const hours = useMemo(() => data?.hours ?? [], [data]);
  const days = useMemo(() => data?.days ?? [], [data]);

  // Sunucu verisi geldikçe taslak kurulur; kaydedilmemiş değişiklik ezilmez.
  useEffect(() => {
    if (!data || dirty) return;
    setDrafts(Object.fromEntries(data.days.map((d) => [d.date, toDraft(d, data.hours)])));
    setSelected((current) => (current && data.days.some((d) => d.date === current) ? current : (data.days.find((d) => d.editable)?.date ?? data.days[0]?.date ?? null)));
  }, [data, dirty]);

  const save = useMutation({
    mutationFn: () => {
      if (!data || !drafts) throw new Error("Veri yok");
      const list = data.days
        .filter((d) => d.editable)
        .map((d) => toPayload(d, drafts[d.date], data.hours))
        .filter((d) => d.status || d.ranges.length || d.note);
      return saveMyWeek({ week_start: data.week_start, days: list });
    },
    onSuccess: async (res) => {
      toast.show({ message: res.message, tone: "success" });
      try {
        await queryClient.refetchQueries({ queryKey: ["takim", "availability-week"] });
        setDirty(false);
      } catch {
        // Yenileme düşerse ekrandaki (kaydedilmiş) taslak kalır.
      }
    },
    onError: (error) => toast.show({ message: error instanceof ApiError ? error.userMessage : "Hafta kaydedilemedi.", tone: "danger" }),
  });

  const saveTemplate = useMutation({
    mutationFn: () => {
      if (!data || !drafts) throw new Error("Veri yok");
      const tpl: Record<string, TimeRange[]> = {};
      data.days.forEach((d) => {
        const p = toPayload(d, drafts[d.date], data.hours);
        if (p.status !== "no" && p.ranges.length) tpl[String(d.weekday)] = p.ranges;
      });
      return saveMyTemplate({ days: tpl });
    },
    onSuccess: (res) => {
      toast.show({ message: res.message, tone: "success" });
      void queryClient.invalidateQueries({ queryKey: ["takim", "availability-week"] });
    },
    onError: (error) => toast.show({ message: error instanceof ApiError ? error.userMessage : "Şablon kaydedilemedi.", tone: "danger" }),
  });

  const goWeek = (target: string | undefined) => {
    if (!target || target === data?.week_start) return;
    const go = () => {
      setDirty(false);
      setDrafts(null);
      setSelected(null);
      setWeek(target);
    };
    if (!dirty) return go();
    Alert.alert("Kaydedilmemiş değişiklik", "Bu haftadaki değişiklikler kaydedilmedi. Yine de başka haftaya geçilsin mi?", [
      { text: "Vazgeç", style: "cancel" },
      { text: "Geç", style: "destructive", onPress: go },
    ]);
  };

  const patch = (date: string, next: (draft: Draft) => Draft, source?: Source) => {
    const day = days.find((d) => d.date === date);
    if (!day?.editable) return;
    setDirty(true);
    setDrafts((current) => {
      if (!current?.[date]) return current;
      const updated = next(current[date]);
      return { ...current, [date]: { ...updated, touched: true, source: source ?? updated.source } };
    });
  };

  const fullDay = (level: Level) => Object.fromEntries(hours.map((h) => [h.start, level])) as Record<string, Level>;

  const fromServerDay = (status: DayStatus | null, ranges: TimeRange[]) =>
    status === "no" ? { status: "no" as const, cells: {} } : { status: null, cells: cellsFromRanges(ranges, hours) };

  const applyToWeek = (source: Source, pick: (day: MyWeekDay) => { status: DayStatus | null; ranges: TimeRange[] }) => {
    days.filter((d) => d.editable).forEach((day) => {
      const from = pick(day);
      patch(day.date, (draft) => ({ ...draft, ...fromServerDay(from.status, from.ranges) }), source);
    });
  };

  if (query.isLoading || (data && !drafts)) {
    return (
      <View style={styles.pad}>
        {top}
        <Skeleton height={64} radius="xl" />
        <Skeleton height={300} radius="xl" />
      </View>
    );
  }
  if (query.isError || !data || !drafts) {
    return (
      <View style={styles.flex}>
        {top ? <View style={styles.pad}>{top}</View> : null}
        <ErrorState error={query.error} onRetry={query.refetch} />
      </View>
    );
  }

  const weeks = data.weeks;
  const index = weeks.findIndex((w) => w.start === data.week_start);
  const prev = index > 0 ? weeks[index - 1].start : undefined;
  const next = index >= 0 && index < weeks.length - 1 ? weeks[index + 1].start : undefined;
  const current = weeks.find((w) => w.is_current)?.start;
  const readOnly = !days.some((d) => d.editable);
  const day = days.find((d) => d.date === selected) ?? days[0];
  const draft = day ? drafts[day.date] : undefined;
  const dayIndex = day ? days.indexOf(day) : -1;
  const hasTemplate = Boolean(data.template?.source && Object.keys(data.template.days ?? {}).length);
  const hasPrevious = data.previous?.days?.some((d) => d.status || d.ranges?.length);
  const marked = days.filter((d) => dayState(drafts[d.date])).length;

  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {top}
        <View style={styles.card}>
          <View style={styles.weekRow}>
            <Touchable onPress={() => goWeek(prev)} disabled={!prev} style={[styles.navBtn, !prev && styles.disabled]} accessibilityRole="button" accessibilityLabel="Önceki hafta">
              <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
            </Touchable>
            <View style={styles.flexCenter}>
              <Text style={styles.weekLabel} {...textScale.dense}>{data.label}</Text>
              <Text style={styles.muted} {...textScale.dense}>
                {data.week_start === current ? "Bu hafta" : data.is_past ? "Geçmiş hafta" : "Gelecek hafta"}
              </Text>
            </View>
            <Touchable onPress={() => goWeek(next)} disabled={!next} style={[styles.navBtn, !next && styles.disabled]} accessibilityRole="button" accessibilityLabel="Sonraki hafta">
              <Ionicons name="chevron-forward" size={20} color={colors.textPrimary} />
            </Touchable>
          </View>
          <View style={styles.badges}>
            {data.filled ? (
              <Badge label={`Dolduruldu${data.saved_at ? ` · ${formatDateShort(data.saved_at)}` : ""}`} tone="win" size="xs" />
            ) : (
              <Badge label={hasTemplate ? "Doldurulmadı · yönetim şablonu görüyor" : "Henüz doldurulmadı"} tone="warn" size="xs" />
            )}
            {dirty ? <Badge label="Kaydedilmemiş değişiklik" tone="info" size="xs" /> : null}
            {current && data.week_start !== current ? <Button label="Bu hafta" size="sm" variant="ghost" onPress={() => goWeek(current)} /> : null}
          </View>
          {readOnly ? <Text style={styles.muted} {...textScale.long}>Bu haftanın günleri geçti; yalnızca görüntülenebilir.</Text> : null}
        </View>

        {/* Gün şeridi */}
        <View style={styles.strip} accessibilityRole="tablist">
          {days.map((d) => {
            const state = dayState(drafts[d.date]);
            const active = d.date === day?.date;
            return (
              <Touchable
                key={d.date}
                onPress={() => setSelected(d.date)}
                style={[styles.dayChip, active && styles.dayChipActive, d.past && styles.dayPast]}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${d.label} ${d.date_label}: ${state === "yes" ? "uygun" : state === "maybe" ? "zorda kalırsak" : state === "no" ? "müsait değil" : "işaretsiz"}`}
              >
                <Text style={[styles.dayShort, active && styles.dayTextActive]} {...textScale.badge}>{d.short}</Text>
                <Text style={[styles.dayNum, active && styles.dayTextActive]} {...textScale.badge}>{d.date.slice(8)}</Text>
                <View style={[styles.dot, state ? { backgroundColor: DOT[state] } : null]} />
              </Touchable>
            );
          })}
        </View>

        {day && draft ? (
          <View style={styles.card}>
            <View style={styles.dayHead}>
              <Text style={styles.dayTitle} {...textScale.dense}>{`${day.label}, ${day.date_label}`}</Text>
              {day.today ? <Badge label="Bugün" tone="brand" size="xs" /> : null}
              {!day.editable ? <Badge label="Geçti" tone="neutral" size="xs" /> : null}
            </View>
            {!hours.length ? (
              <EmptyState icon="location-outline" title="Saha yok" body="İline açık saha olunca saatler burada listelenir." />
            ) : (
              <>
                <Text style={styles.muted} {...textScale.long}>
                  Maça başlayabileceğiniz saatlere dokunun: bir dokunuş uygun, iki dokunuş zorda kalırsak, üç dokunuş temizler.
                </Text>
                <View style={styles.hours}>
                  {hours.map((h) => {
                    const state = draft.status === "no" ? "no" : draft.cells[h.start] ?? "none";
                    return (
                      <Touchable
                        key={h.start}
                        feedback="icon"
                        haptic="selection"
                        disabled={!day.editable}
                        onPress={() =>
                          patch(day.date, (dr) => {
                            const cells = { ...dr.cells };
                            const following = NEXT[dr.status === "no" ? "none" : cells[h.start] ?? "none"];
                            if (following) cells[h.start] = following;
                            else delete cells[h.start];
                            return { ...dr, status: null, cells };
                          }, "manual")
                        }
                        style={[styles.hour, state === "yes" && styles.hourYes, state === "maybe" && styles.hourMaybe, state === "no" && styles.hourNo, !day.editable && styles.disabled]}
                        accessibilityRole="button"
                        accessibilityLabel={`${day.label} ${h.label}: ${state === "yes" ? "uygun" : state === "maybe" ? "zorda kalırsak" : state === "no" ? "müsait değil" : "işaretsiz"}`}
                      >
                        <Text style={[styles.hourText, (state === "yes" || state === "maybe") && styles.hourTextOn]} {...textScale.badge}>{h.label}</Text>
                        {state === "yes" ? <Ionicons name="checkmark" size={13} color={colors.onDark} /> : state === "maybe" ? <Ionicons name="help" size={13} color={colors.onDark} /> : null}
                      </Touchable>
                    );
                  })}
                </View>
              </>
            )}
            {day.editable ? (
              <View style={styles.actions}>
                <Button label="Tüm gün uygun" size="sm" variant="secondary" onPress={() => patch(day.date, (dr) => ({ ...dr, status: null, cells: fullDay("yes") }), "manual")} />
                <Button label="Zorda kalırsak" size="sm" variant="secondary" onPress={() => patch(day.date, (dr) => ({ ...dr, status: null, cells: fullDay("maybe") }), "manual")} />
                <Button label="Müsait değil" size="sm" variant="secondary" onPress={() => patch(day.date, (dr) => ({ ...dr, status: "no", cells: {} }), "manual")} />
                <Button label="Temizle" size="sm" variant="ghost" onPress={() => patch(day.date, (dr) => ({ ...dr, status: null, cells: {} }), "manual")} />
                {dayIndex > 0 ? (
                  <Button
                    label="Önceki günü kopyala"
                    size="sm"
                    variant="ghost"
                    icon="copy-outline"
                    onPress={() => {
                      const src = drafts[days[dayIndex - 1].date];
                      patch(day.date, (dr) => ({ ...dr, status: src.status, cells: { ...src.cells } }), "copy");
                    }}
                  />
                ) : null}
                {dayIndex < days.length - 1 ? (
                  <Button
                    label="Sonraki günlere uygula"
                    size="sm"
                    variant="ghost"
                    icon="arrow-forward-outline"
                    onPress={() => days.slice(dayIndex + 1).forEach((d) => patch(d.date, (dr) => ({ ...dr, status: draft.status, cells: { ...draft.cells } }), "copy"))}
                  />
                ) : null}
              </View>
            ) : null}
            <TextInput
              style={styles.note}
              value={draft.note}
              editable={day.editable}
              maxLength={data.limits?.max_note ?? 200}
              placeholder={day.editable ? "Gün notu (isteğe bağlı): “saat 9'dan sonra”" : "Not yok"}
              placeholderTextColor={colors.textTertiary}
              onChangeText={(value) => patch(day.date, (dr) => ({ ...dr, note: value }))}
              accessibilityLabel={`${day.label} notu`}
            />
          </View>
        ) : null}

        {!readOnly ? (
          <View style={styles.card}>
            <Text style={styles.dayTitle} {...textScale.dense}>Hızlı doldur</Text>
            <View style={styles.actions}>
              <Button
                label="Geçen haftayı kopyala"
                size="sm"
                variant="secondary"
                icon="copy-outline"
                disabled={!hasPrevious}
                onPress={() => {
                  const byWeekday = new Map(data.previous.days.map((d) => [d.weekday, d]));
                  applyToWeek("copy", (d) => {
                    const src = byWeekday.get(d.weekday);
                    return { status: src?.status ?? null, ranges: src?.ranges ?? [] };
                  });
                  toast.show({ message: `${data.previous.label} haftası kopyalandı. Kontrol edip kaydedin.`, tone: "neutral" });
                }}
              />
              <Button
                label="Şablonu uygula"
                size="sm"
                variant="secondary"
                icon="color-wand-outline"
                disabled={!hasTemplate}
                onPress={() => {
                  applyToWeek("template", (d) => ({ status: null, ranges: data.template.days[String(d.weekday)] ?? [] }));
                  toast.show({ message: "Şablon bu haftaya uygulandı. Kontrol edip kaydedin.", tone: "neutral" });
                }}
              />
              <Button label="Şablon olarak kaydet" size="sm" variant="ghost" icon="bookmark-outline" loading={saveTemplate.isPending} onPress={() => saveTemplate.mutate()} />
            </View>
            {hasTemplate ? (
              <Text style={styles.muted} {...textScale.long}>
                {`Şablonunuz (${data.template.source === "custom" ? "kendi şablonunuz" : "saha tablonuzdaki saatler"}): `}
                {days
                  .map((d) => ({ d, r: data.template.days[String(d.weekday)] ?? [] }))
                  .filter((x) => x.r.length)
                  .map((x) => `${x.d.short} ${rangesText(x.r)}`)
                  .join(" · ") || "boş"}
              </Text>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
      {!readOnly ? (
        <View style={styles.bar}>
          <Text style={[styles.muted, styles.flex]} numberOfLines={2} {...textScale.dense}>
            {marked ? `${marked} gün işaretli` : "Hiç gün işaretlenmedi: kaydederseniz bu hafta müsait değilsiniz."}
          </Text>
          <Button
            label={data.filled ? "Kaydet" : "Haftayı kaydet"}
            icon="save-outline"
            onPress={() => save.mutate()}
            loading={save.isPending}
            disabled={save.isPending || (!dirty && data.filled)}
          />
        </View>
      ) : null}
    </View>
  );
}


const styles = StyleSheet.create({
  flex: { flex: 1 },
  flexCenter: { flex: 1, alignItems: "center" },
  pad: { padding: layout.screenPadding, gap: space.md },
  content: { ...frame.page, paddingHorizontal: layout.screenPadding, paddingTop: space.md, paddingBottom: space.giant, gap: space.md },
  card: {
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.xl,
    borderWidth: hairline,
    borderColor: colors.glassLine,
    backgroundColor: colors.surface1,
  },
  weekRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  navBtn: { width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  disabled: { opacity: 0.4 },
  weekLabel: { ...type.h3, color: colors.textPrimary },
  muted: { ...type.caption, color: colors.textTertiary },
  badges: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.s },
  strip: { flexDirection: "row", gap: space.xs },
  dayChip: {
    flex: 1,
    minHeight: 64,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    borderRadius: radius.md,
    borderWidth: hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface1,
  },
  dayChipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  dayPast: { opacity: 0.55 },
  dayShort: { ...type.caption, color: colors.textSecondary },
  dayNum: { ...type.labelSm, color: colors.textPrimary },
  dayTextActive: { color: colors.textOnBrand },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.surface3 },
  dayHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
  dayTitle: { ...type.h4, color: colors.textPrimary },
  hours: { flexDirection: "row", flexWrap: "wrap", gap: space.s },
  hour: {
    width: "23%",
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    borderRadius: radius.sm,
    borderWidth: hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
  },
  hourYes: { backgroundColor: colors.win, borderColor: colors.win },
  hourMaybe: { backgroundColor: colors.warn, borderColor: colors.warn },
  hourNo: { borderColor: colors.danger, borderStyle: "dashed" },
  hourText: { ...type.labelSm, color: colors.textSecondary },
  hourTextOn: { color: colors.onDark },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.s },
  note: {
    minHeight: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
    color: colors.textPrimary,
    ...type.body,
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: layout.screenPadding,
    paddingVertical: space.md,
    borderTopWidth: hairline,
    borderTopColor: colors.separator,
    backgroundColor: colors.bg,
  },
});
