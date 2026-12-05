/**
 * ODAK İSTATİSTİĞİ — son 14 günün odak dakikaları (animasyonlu çubuklar; bir
 * güne dokununca ayrıntısı), son 7 gün özeti, seri ve oturum geçmişi.
 * Web "İstatistik" bölümünün karşılığı; oturum geçmişi mobile özgü ek.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { CountNumber } from "@/components/admin/tools/charts/CountText";
import { useDraw } from "@/components/admin/tools/charts/motion";
import { lastFocusDays, type FocusHistory, type FocusSession } from "@/components/admin/tools/focusUtils";
import { EmptyState, Reveal, Touchable, withAlpha } from "@/components/ui";
import { FOCUS_COLORS } from "@/lib/admin/toolPalette";
import { colors, hairline, radius, space, textScale, type, upperTR } from "@/theme";

const BAR_AREA = 120;

const relative = (at: number, now: number) => {
  const min = Math.max(0, Math.round((now - at) / 60000));
  if (min < 1) return "şimdi";
  if (min < 60) return `${min} dk önce`;
  const hours = Math.round(min / 60);
  if (hours < 24) return `${hours} sa önce`;
  const days = Math.round(hours / 24);
  return days === 1 ? "dün" : `${days} gün önce`;
};

export function FocusStats({
  history,
  sessions,
  todayKey,
  goal,
  onStart,
}: {
  history: FocusHistory;
  sessions: FocusSession[];
  todayKey: string;
  /** Uzun molaya kadar tur sayısı (günlük hedef göstergesi). */
  goal: number;
  onStart: () => void;
}) {
  const days = lastFocusDays(history, 14, todayKey);
  const week = days.slice(-7);
  const weekMinutes = week.reduce((n, d) => n + d.minutes, 0);
  const weekSessions = week.reduce((n, d) => n + d.sessions, 0);
  const streak = (() => {
    // Bugün henüz tur yoksa seri dünden sayılır (gün bitmeden seri sıfırlanmış görünmesin).
    let n = 0;
    let i = days.length - 1;
    if (days[i].sessions === 0) i -= 1;
    for (; i >= 0 && days[i].sessions > 0; i -= 1) n += 1;
    return n;
  })();
  const max = Math.max(1, ...days.map((d) => d.minutes));
  const [selected, setSelected] = useState<number | null>(null);
  const pick = days[selected ?? days.length - 1];
  const p = useDraw("bars", 100, 800);
  const now = Date.now();
  const empty = weekSessions === 0;

  return (
    <>
      <Reveal index={0}>
        <View style={styles.kpis}>
          <Kpi value={weekMinutes} label="Son 7 gün dk" color={FOCUS_COLORS.focus} />
          <Kpi value={weekSessions} label="Son 7 gün tur" color={FOCUS_COLORS.long} />
          <Kpi value={streak} label="Gün üst üste" color={FOCUS_COLORS.short} />
        </View>
      </Reveal>

      <Reveal index={1}>
        <View style={styles.card}>
          <View style={styles.head}>
            <View style={styles.flex}>
              <Text style={styles.title} {...textScale.dense}>
                Günlük odak
              </Text>
              <Text style={styles.sub} numberOfLines={1} {...textScale.dense}>
                Son 14 gün · dakika
              </Text>
            </View>
            <View style={styles.pick}>
              <Text style={styles.pickValue} numberOfLines={1} {...textScale.badge}>
                {pick.minutes} dk · {pick.sessions} tur
              </Text>
              <Text style={styles.sub} numberOfLines={1} {...textScale.dense}>
                {pick.label}
              </Text>
            </View>
          </View>
          <View style={styles.bars} accessibilityRole="list" accessibilityLabel="Son 14 günün odak dakikaları; bir güne dokunarak ayrıntısını görün">
            {days.map((d, i) => {
              const isToday = d.day === todayKey;
              const on = i === (selected ?? days.length - 1);
              const h = Math.max(d.minutes ? 6 : 3, (d.minutes / max) * BAR_AREA * p);
              return (
                <Touchable
                  key={d.day}
                  feedback="none"
                  haptic="selection"
                  onPress={() => setSelected(i)}
                  style={styles.col}
                  accessibilityRole="button"
                  accessibilityLabel={`${d.label}: ${d.minutes} dakika, ${d.sessions} tur`}
                  accessibilityState={{ selected: on }}
                >
                  <View style={styles.barSlot}>
                    <View
                      style={[
                        styles.bar,
                        { height: h, backgroundColor: d.minutes ? (on || isToday ? FOCUS_COLORS.focus : withAlpha(FOCUS_COLORS.focus, 0.45)) : colors.surface3 },
                      ]}
                    />
                  </View>
                  <Text style={[styles.barLabel, isToday ? styles.barToday : null]} {...textScale.badge}>
                    {d.short}
                  </Text>
                </Touchable>
              );
            })}
          </View>
          {empty ? (
            <Text style={styles.sub} {...textScale.long}>
              Henüz odak turu yok. Pomodoro'dan ilk turunu başlat; çubuklar dolacak.
            </Text>
          ) : null}
        </View>
      </Reveal>

      <Reveal index={2}>
        <View style={styles.card}>
          <Text style={styles.title} {...textScale.dense}>
            Oturum geçmişi
          </Text>
          {sessions.length ? (
            sessions.slice(0, 20).map((s, i) => (
              <View key={s.id} style={[styles.session, i ? styles.sessionDivided : null]}>
                <View style={styles.sessionIcon}>
                  <Ionicons name="checkmark" size={16} color={FOCUS_COLORS.focus} />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.sessionTitle} numberOfLines={1} {...textScale.dense}>
                    {s.task || "Odak oturumu"}
                  </Text>
                  <Text style={styles.sub} numberOfLines={1} {...textScale.dense}>
                    {relative(s.at, now)}
                  </Text>
                </View>
                <Text style={styles.sessionMin} {...textScale.badge}>
                  {s.minutes} dk
                </Text>
              </View>
            ))
          ) : (
            <EmptyState compact variant="inline" icon="timer-outline" title="Tamamlanan oturum yok" body={`Bir odak turunu sonuna kadar bitirince burada listelenir. Hedef: günde ${goal} tur.`} action={{ label: "Odaklanmaya başla", onPress: onStart }} />
          )}
        </View>
      </Reveal>
    </>
  );
}

function Kpi({ value, label, color }: { value: number; label: string; color: string }) {
  return (
    <View style={styles.kpi}>
      <CountNumber value={value} style={[styles.kpiValue, { color }]} />
      <Text style={styles.kpiLabel} numberOfLines={2} {...textScale.badge}>
        {upperTR(label)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  kpis: { flexDirection: "row", gap: space.sm },
  kpi: { flex: 1, minHeight: 84, justifyContent: "flex-end", gap: space.xxs, padding: space.md, borderRadius: radius.lg, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  kpiValue: { ...type.metric },
  kpiLabel: { ...type.nano, color: colors.textTertiary },
  card: { gap: space.md, padding: space.lg, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: space.md },
  title: { ...type.h3, color: colors.textPrimary },
  sub: { ...type.caption, color: colors.textTertiary },
  pick: { alignItems: "flex-end", maxWidth: "55%" },
  pickValue: { ...type.scoreSm, color: colors.textPrimary },
  bars: { flexDirection: "row", alignItems: "flex-end", gap: space.xxs },
  col: { flex: 1, alignItems: "center", gap: space.xs, minHeight: 44 },
  barSlot: { height: BAR_AREA, width: "100%", justifyContent: "flex-end", alignItems: "center" },
  bar: { width: "70%", borderRadius: radius.sm },
  barLabel: { ...type.nano, color: colors.textTertiary },
  barToday: { color: FOCUS_COLORS.focus },
  session: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.sm },
  sessionDivided: { borderTopWidth: hairline, borderTopColor: colors.separator },
  sessionIcon: { width: 32, height: 32, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: withAlpha(FOCUS_COLORS.focus, 0.14) },
  sessionTitle: { ...type.h4, color: colors.textPrimary },
  sessionMin: { ...type.scoreSm, color: colors.textPrimary },
});
