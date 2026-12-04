/**
 * TAKIM MÜSAİTLİĞİ — HAFTALIK (web TeamAvailabilityWeek).
 * GET /api/team-availability/admin/week · POST /admin/week/remind
 *
 * Seçilen haftada takımların tarihli müsaitliği:
 *   · gün şeridi + saat listesi: o gün her saatte kaç takım müsait; saate
 *     dokununca takımlar (uygun / zorda kalırsak, tahmini mi) listelenir,
 *   · saha süzgeci: sahaya "uymaz" diyen düşer, "zorda kalırsak" diyen en fazla
 *     zorda kalırsak sayılır; "şablon tahminleri" kapatılabilir,
 *   · iki takımın ortak saatleri,
 *   · doldurmayanlar + hatırlatma (venues.manage → can_manage).
 * Haftayı doldurmamış takımlar şablondan tahmin edilir ve öyle işaretlenir.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import React, { useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";

import { confirmAction, useAdminMutation } from "@/components/admin";
import { OpsGroup, StatusTiles } from "@/components/admin/matches/opsKit";
import { Badge, BottomSheet, Button, Chip, ChipGroup, ErrorState, Skeleton, Touchable } from "@/components/ui";
import { timeAgo } from "@/lib/admin/format";
import { getAdminWeek, remindAdminWeek, type AdminWeekResponse, type AdminWeekTeam } from "@/lib/api/availability";
import { commonRanges, levelAt, rangeLabel, rangesText, toMinutes, withPreference, type Level, type TimeRange } from "@/lib/availabilityWeek";
import { colors, hairline, layout, radius, space, textScale, type } from "@/theme";

const KEY = ["admin", "availability-week"] as const;
const SOURCE_LABELS: Record<AdminWeekTeam["source"], string> = {
  week: "Bu haftayı doldurdu",
  template: "Kendi şablonundan tahmin",
  venues: "Saha tablosundan tahmin",
  none: "Bilgi yok",
};

/** Takımın bir gündeki aralıkları (saha süzgeci uygulanmış). */
function dayRanges(team: AdminWeekTeam, date: string, venueId: number | null): TimeRange[] {
  const day = team.days?.[date];
  if (!day || day.status === "no") return [];
  if (!venueId) return day.ranges ?? [];
  const pref = team.venue_prefs?.[String(venueId)] ?? null;
  if (pref === "no") return [];
  return (day.ranges ?? [])
    .map((r) => ({ ...r, status: withPreference(r.status, pref) }))
    .filter((r): r is TimeRange => Boolean(r.status));
}

export function AvailabilityWeekView({ top }: { top?: React.ReactNode }) {
  const [week, setWeek] = useState<string | undefined>(undefined);
  const query = useQuery({ queryKey: [...KEY, week ?? "current"], queryFn: () => getAdminWeek(week) });
  const data = query.data;
  const [venueId, setVenueId] = useState<number | null>(null);
  const [estimates, setEstimates] = useState(true);
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [pair, setPair] = useState<[number | null, number | null]>([null, null]);

  const teams = useMemo(() => (data?.teams ?? []).filter((t) => estimates || t.filled), [data, estimates]);
  const selectedDay = data?.days.find((d) => d.date === day) ?? data?.days.find((d) => d.today) ?? data?.days[0];

  const levelOf = (team: AdminWeekTeam, date: string, start: string): Level | null => levelAt(dayRanges(team, date, venueId), toMinutes(start));
  const perHour = useMemo(() => {
    if (!data || !selectedDay) return [];
    return data.hours.map((h) => {
      let yes = 0;
      let maybe = 0;
      teams.forEach((t) => {
        const l = levelAt(dayRanges(t, selectedDay.date, venueId), toMinutes(h.start));
        if (l === "yes") yes += 1;
        else if (l === "maybe") maybe += 1;
      });
      return { hour: h, yes, maybe };
    });
  }, [data, selectedDay, teams, venueId]);
  const maxHour = Math.max(1, ...perHour.map((x) => x.yes + x.maybe));

  const remind = useAdminMutation((ids: number[] | undefined) => remindAdminWeek({ week_start: data!.week_start, team_ids: ids }), {
    success: (res) => res?.message || "Hatırlatma gönderildi.",
    invalidate: [KEY],
  });

  if (query.isLoading) {
    return (
      <View style={styles.pad}>
        {top}
        <Skeleton height={60} radius="xl" />
        <Skeleton height={280} radius="xl" />
      </View>
    );
  }
  if (query.isError || !data) {
    return (
      <View style={styles.flex}>
        {top ? <View style={styles.pad}>{top}</View> : null}
        <ErrorState error={query.error} onRetry={query.refetch} />
      </View>
    );
  }

  const index = data.weeks.findIndex((w) => w.start === data.week_start);
  const prev = index > 0 ? data.weeks[index - 1].start : undefined;
  const next = index >= 0 && index < data.weeks.length - 1 ? data.weeks[index + 1].start : undefined;
  const current = data.weeks.find((w) => w.is_current)?.start;
  const goWeek = (target?: string) => {
    if (!target) return;
    setWeek(target);
    setDay(null);
    setSlot(null);
  };
  const missing = data.teams.filter((t) => !t.filled);
  const canRemind = data.can_manage && !data.is_past;
  const slotTeams =
    slot && selectedDay
      ? teams
          .map((t) => ({ t, level: levelOf(t, selectedDay.date, slot) }))
          .filter((x): x is { t: AdminWeekTeam; level: Level } => Boolean(x.level))
          .sort((a, b) => (a.level === b.level ? Number(b.t.filled) - Number(a.t.filled) : a.level === "yes" ? -1 : 1))
      : [];
  const teamA = data.teams.find((t) => t.team.id === pair[0]) ?? null;
  const teamB = data.teams.find((t) => t.team.id === pair[1]) ?? null;
  const common =
    teamA && teamB
      ? data.days
          .map((d) => ({ d, ranges: commonRanges(dayRanges(teamA, d.date, venueId), dayRanges(teamB, d.date, venueId), data.hours) }))
          .filter((x) => x.ranges.length)
      : null;
  const pickPair = (id: number) =>
    setPair(([a, b]) => (a === id ? [b, null] : b === id ? [a, null] : a == null ? [id, b] : b == null ? [a, id] : [b, id]));

  const askRemindAll = async () => {
    const ok = await confirmAction({
      title: "Hatırlatma gönder",
      message: `${missing.length} takımın yöneticisine ${data.label} haftası için bildirim gider. Son 6 saatte hatırlatılanlara tekrar gönderilmez.`,
      confirmLabel: "Gönder",
    });
    if (ok) remind.mutate(undefined);
  };

  return (
    <>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={query.refetch} />}>
        {top}
        <View style={styles.weekRow}>
          <Touchable onPress={() => goWeek(prev)} disabled={!prev} style={[styles.navBtn, !prev && styles.off]} accessibilityRole="button" accessibilityLabel="Önceki hafta">
            <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
          </Touchable>
          <View style={styles.center}>
            <Text style={styles.title} {...textScale.dense}>{data.label}</Text>
            <Text style={styles.muted} {...textScale.dense}>
              {data.week_start === current ? "Bu hafta" : data.is_past ? "Geçmiş hafta" : "Gelecek hafta"}
            </Text>
          </View>
          <Touchable onPress={() => goWeek(next)} disabled={!next} style={[styles.navBtn, !next && styles.off]} accessibilityRole="button" accessibilityLabel="Sonraki hafta">
            <Ionicons name="chevron-forward" size={20} color={colors.textPrimary} />
          </Touchable>
        </View>
        {current && current !== data.week_start ? <Button label="Bu haftaya dön" size="sm" variant="ghost" onPress={() => goWeek(current)} /> : null}

        <StatusTiles
          items={[
            { key: "filled", label: "Dolduran", value: data.totals.filled, tone: "win", icon: "checkmark-done-outline" },
            { key: "missing", label: "Doldurmayan", value: data.totals.missing, tone: "warn", icon: "hourglass-outline" },
            { key: "reminded", label: "Hatırlatılan", value: data.totals.reminded, tone: "info", icon: "notifications-outline" },
          ]}
        />

        <ChipGroup scrollable contentPadding={0}>
          <Chip label="Tüm sahalar" size="sm" selected={venueId == null} onPress={() => setVenueId(null)} />
          {data.venues.map((v) => (
            <Chip key={v.id} label={v.name} size="sm" selected={venueId === v.id} onPress={() => setVenueId(v.id)} />
          ))}
        </ChipGroup>
        <ChipGroup scrollable={false} contentPadding={0}>
          <Chip label="Şablon tahminleri dahil" size="sm" icon="color-wand-outline" selected={estimates} onPress={() => setEstimates((v) => !v)} />
        </ChipGroup>

        <OpsGroup title="Kimler müsait?" icon="flame" tone="mint" hint="Gün seçin, saate dokunun: o saatte maça çıkabilecek takımlar açılır.">
          <View style={styles.strip}>
            {data.days.map((d) => {
              const active = d.date === selectedDay?.date;
              const count = teams.filter((t) => dayRanges(t, d.date, venueId).length).length;
              return (
                <Touchable
                  key={d.date}
                  onPress={() => {
                    setDay(d.date);
                    setSlot(null);
                  }}
                  style={[styles.dayChip, active && styles.dayChipOn, d.past && styles.past]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`${d.label} ${d.date_label}: ${count} takım müsait`}
                >
                  <Text style={[styles.dayShort, active && styles.onBrand]} {...textScale.badge}>{d.short}</Text>
                  <Text style={[styles.dayNum, active && styles.onBrand]} {...textScale.badge}>{d.date.slice(8)}</Text>
                  <Text style={[styles.dayCount, active && styles.onBrand]} {...textScale.badge}>{count}</Text>
                </Touchable>
              );
            })}
          </View>
          {perHour.map(({ hour, yes, maybe }) => (
            <Touchable
              key={hour.start}
              onPress={() => setSlot(hour.start)}
              style={styles.hourRow}
              accessibilityRole="button"
              accessibilityLabel={`${selectedDay?.label} ${hour.label}: ${yes} uygun, ${maybe} zorda kalırsak`}
            >
              <Text style={styles.hourLabel} {...textScale.badge}>{hour.label}</Text>
              <View style={styles.track}>
                {yes ? <View style={{ flex: yes / maxHour, backgroundColor: colors.win }} /> : null}
                {maybe ? <View style={{ flex: maybe / maxHour, backgroundColor: colors.warn }} /> : null}
                <View style={{ flex: Math.max(0, 1 - (yes + maybe) / maxHour) }} />
              </View>
              <Text style={styles.hourCount} {...textScale.badge}>{yes + maybe}</Text>
            </Touchable>
          ))}
        </OpsGroup>

        <OpsGroup title="Ortak saat bul" icon="git-merge-outline" tone="violet" hint="İki takım seçin (üçüncü seçim ilkinin yerine geçer).">
          <ChipGroup scrollable contentPadding={0}>
            {data.teams.map((t) => (
              <Chip key={t.team.id} label={t.team.name} size="sm" selected={pair.includes(t.team.id)} onPress={() => pickPair(t.team.id)} />
            ))}
          </ChipGroup>
          {!common ? (
            <Text style={styles.muted} {...textScale.dense}>İki takım seçin.</Text>
          ) : !common.length ? (
            <Text style={styles.muted} {...textScale.dense}>Bu hafta ortak müsait oldukları saat yok.</Text>
          ) : (
            common.map(({ d, ranges }) => (
              <Text key={d.date} style={styles.body} {...textScale.dense}>
                <Text style={styles.bold}>{`${d.label} ${d.date_label}: `}</Text>
                {rangesText(ranges)}
              </Text>
            ))
          )}
          {common && (!teamA?.filled || !teamB?.filled) ? (
            <Text style={styles.muted} {...textScale.dense}>Haftayı doldurmayan takım şablondan tahmin edildi.</Text>
          ) : null}
        </OpsGroup>

        <OpsGroup
          title={`Doldurmayanlar (${missing.length})`}
          icon="notifications"
          tone="gold"
          hint={data.is_past ? "Geçmiş hafta: hatırlatma gönderilemez." : "Hatırlatma panel ve telefon bildirimi olarak gider."}
          right={canRemind && missing.length ? <Button label="Hepsine" size="sm" icon="notifications-outline" onPress={() => void askRemindAll()} loading={remind.isPending && remind.variables === undefined} /> : null}
        >
          {!missing.length ? (
            <Text style={styles.muted} {...textScale.dense}>Bütün takımlar bu haftayı doldurdu.</Text>
          ) : (
            missing.map((t) => (
              <View key={t.team.id} style={styles.missingRow}>
                <View style={styles.flex}>
                  <Text style={styles.body} numberOfLines={1} {...textScale.dense}>{t.team.name}</Text>
                  <Text style={styles.muted} numberOfLines={1} {...textScale.dense}>
                    {[SOURCE_LABELS[t.source], t.reminded_at ? `hatırlatıldı ${timeAgo(t.reminded_at)}` : null, t.has_manager ? null : "panel yöneticisi yok"].filter(Boolean).join(" · ")}
                  </Text>
                </View>
                {canRemind && t.has_manager ? (
                  <Button
                    label="Hatırlat"
                    size="sm"
                    variant="secondary"
                    onPress={() => remind.mutate([t.team.id])}
                    loading={remind.isPending && remind.variables?.[0] === t.team.id}
                    accessibilityLabel={`${t.team.name} takımına hatırlat`}
                  />
                ) : null}
              </View>
            ))
          )}
        </OpsGroup>
      </ScrollView>

      <BottomSheet visible={slot != null} onClose={() => setSlot(null)} title={selectedDay && slot ? `${selectedDay.label} ${selectedDay.date_label} · ${data.hours.find((h) => h.start === slot)?.label ?? slot}` : undefined} snap="half">
        <View style={styles.sheet}>
          {!slotTeams.length ? (
            <Text style={styles.muted} {...textScale.dense}>Bu saatte müsait takım yok.</Text>
          ) : (
            slotTeams.map(({ t, level }) => {
              const note = selectedDay ? t.days?.[selectedDay.date]?.note : "";
              const ranges = selectedDay ? dayRanges(t, selectedDay.date, venueId) : [];
              return (
                <View key={t.team.id} style={styles.teamRow}>
                  <View style={[styles.dot, { backgroundColor: level === "yes" ? colors.win : colors.warn }]} />
                  <View style={styles.flex}>
                    <Text style={styles.body} numberOfLines={1} {...textScale.dense}>{t.team.name}</Text>
                    <Text style={styles.muted} numberOfLines={2} {...textScale.dense}>
                      {[ranges.map(rangeLabel).join(", "), note ? `“${note}”` : null].filter(Boolean).join(" · ")}
                    </Text>
                  </View>
                  <Badge label={level === "yes" ? "Uygun" : "Zorda kalırsak"} tone={level === "yes" ? "win" : "warn"} size="xs" />
                  {!t.filled ? <Badge label="tahmini" tone="neutral" size="xs" /> : null}
                </View>
              );
            })
          )}
        </View>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: "center" },
  pad: { padding: layout.screenPadding, gap: space.md },
  content: { paddingHorizontal: layout.screenPadding, paddingTop: space.md, paddingBottom: space.giant, gap: space.md },
  weekRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  navBtn: { width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  off: { opacity: 0.4 },
  title: { ...type.h3, color: colors.textPrimary },
  muted: { ...type.caption, color: colors.textTertiary },
  body: { ...type.body, color: colors.textPrimary },
  bold: { fontFamily: type.label.fontFamily },
  strip: { flexDirection: "row", gap: space.xs, marginBottom: space.sm },
  dayChip: {
    flex: 1,
    minHeight: 62,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    borderWidth: hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
  },
  dayChipOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  past: { opacity: 0.55 },
  dayShort: { ...type.caption, color: colors.textSecondary },
  dayNum: { ...type.labelSm, color: colors.textPrimary },
  dayCount: { ...type.micro, color: colors.textTertiary },
  onBrand: { color: colors.textOnBrand },
  hourRow: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 40 },
  hourLabel: { width: 44, ...type.labelSm, color: colors.textSecondary },
  track: { flex: 1, height: 12, flexDirection: "row", borderRadius: radius.pill, overflow: "hidden", backgroundColor: colors.surface3 },
  hourCount: { width: 28, textAlign: "right", ...type.labelSm, color: colors.textPrimary },
  missingRow: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingVertical: space.xs },
  sheet: { gap: space.sm, paddingBottom: space.xl },
  teamRow: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingVertical: space.xs, borderBottomWidth: hairline, borderBottomColor: colors.separator },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
