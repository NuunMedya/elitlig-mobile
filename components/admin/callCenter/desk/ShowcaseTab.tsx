/**
 * VİTRİN — satılacak saatler. Rakip bekleyen saat tek takımla maça döner; o
 * yüzden en üstte, tam satır olarak durur. Boş saatler altında gün gün, saha
 * saha saat düğmeleridir.
 */

import { useQueryClient } from "@tanstack/react-query";
import React, { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { SelectField } from "@/components/admin";
import { BottomSheet, Button, EmptyState, ErrorState, Skeleton, Touchable, useToast } from "@/components/ui";
import { clockOf, dayTitle, groupShow, shareDayText, shareSlotText, slotText, type DeskItem, type ShowSlot } from "@/lib/admin/callDesk";
import { errorText } from "@/lib/admin/errors";
import { formatMoney } from "@/lib/admin/format";
import { bookSlotTeams, deskKeys } from "@/lib/api/admin/callDesk";
import { getTeamsForCity } from "@/lib/api/admin/matches";
import { holdSlot, releaseHold, salesKeys } from "@/lib/api/admin/sales";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { HourKey } from "./OutcomeSheet";
import { NoteStrip, TabScroll, useOpenUrl, type DeskEnv } from "./deskParts";
import { useLeagueChoice } from "./useLeagueChoice";
import { loadSlots, useSlots } from "./useSlots";

export function ShowcaseTab({ env, person, onOpenProgram }: { env: DeskEnv; /** Görüşülen kişi: saat onun adına tutulur. */ person: DeskItem | null; onOpenProgram: () => void }) {
  const { query, slots } = useSlots(env.sales, env.city);
  const days = useMemo(() => groupShow(slots), [slots]);
  const half = useMemo(() => days.flatMap((day) => day.half), [days]);
  const [open, setOpen] = useState<ShowSlot | null>(null);
  const openUrl = useOpenUrl();
  const share = (text: string) => void openUrl(`https://wa.me/?text=${encodeURIComponent(text)}`, "WhatsApp açılamadı.");
  // Sayfa açıkken liste tazelenirse güncel hâli gösterilir.
  const current = open ? (slots.find((x) => x.key === open.key) ?? open) : null;

  return (
    <TabScroll onRefresh={() => query.refetch()}>
      {query.isLoading ? (
        [0, 1, 2].map((i) => <Skeleton key={i} height={96} radius="xl" />)
      ) : query.error && !slots.length ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : !days.length ? (
        <EmptyState icon="calendar-clear-outline" title="Satılacak boş saat yok" body="Önümüzdeki 10 gün dolu ya da sahalara saat açılmamış." action={{ label: "Saha programını aç", onPress: onOpenProgram }} />
      ) : (
        <>
        {half.length ? (
          <View style={s.day}>
            <View>
              <Text style={s.dayTitle} {...textScale.dense}>
                Rakip bekleyenler
              </Text>
              <Text style={s.daySub} {...textScale.dense}>
                Bir takım bulununca maç tamam
              </Text>
            </View>
            {half.map((slot) => (
              <Touchable key={slot.key} feedback="card" onPress={() => setOpen(slot)} style={s.half} accessibilityRole="button">
                <Text style={s.hour} {...textScale.badge}>
                  {clockOf(slot.hour, slot.minute)}
                </Text>
                <View style={s.flex}>
                  <Text style={s.rowTitle} numberOfLines={1} {...textScale.dense}>
                    {slot.opponent?.team_name || "Bir takım"}
                  </Text>
                  <Text style={s.rowSub} numberOfLines={2} {...textScale.dense}>
                    {[dayTitle(slot.date), slot.venueName, slot.suitable ? `${slot.suitable} uygun kayıt` : ""].filter(Boolean).join(" · ")}
                  </Text>
                </View>
                <Text style={[s.tag, slot.hold ? s.tagHeld : null]} numberOfLines={1} {...textScale.badge}>
                  {slot.hold ? (slot.hold.mine ? "Sizde" : slot.hold.by) : "Rakip arıyor"}
                </Text>
              </Touchable>
            ))}
          </View>
        ) : null}
        {days.map((day) => (
          <View key={day.date} style={s.day}>
            <View style={s.dayHead}>
              <View style={s.flex}>
                <Text style={s.dayTitle} {...textScale.dense}>
                  {dayTitle(day.date)}
                </Text>
                <Text style={s.daySub} {...textScale.dense}>
                  {[day.half.length ? `${day.half.length} saat rakip bekliyor` : "", day.openCount ? `${day.openCount} boş saat` : ""].filter(Boolean).join(", ")}
                </Text>
              </View>
              <Button label="Paylaş" size="md" variant="secondary" icon="logo-whatsapp" onPress={() => share(shareDayText(day))} accessibilityLabel={`${dayTitle(day.date)} saatlerini WhatsApp'ta paylaş`} />
            </View>
            {day.venues.map((venue) => (
              <View key={venue.id} style={s.venue}>
                <Text style={s.rowSub} numberOfLines={1} {...textScale.dense}>
                  {[venue.name, venue.district].filter(Boolean).join(", ")}
                </Text>
                <View style={s.wrap}>
                  {venue.slots.map((slot) => (
                    <HourKey key={slot.key} slot={slot} onPress={() => setOpen(slot)} />
                  ))}
                </View>
              </View>
            ))}
          </View>
        ))}
        </>
      )}
      <SlotSheet key={current?.key ?? "none"} slot={current} env={env} person={person} onClose={() => setOpen(null)} onShare={share} />
    </TabScroll>
  );
}

function SlotSheet({ slot, env, person, onClose, onShare }: { slot: ShowSlot | null; env: DeskEnv; person: DeskItem | null; onClose: () => void; onShare: (text: string) => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [setup, setSetup] = useState(false);
  const [teams, setTeams] = useState<[number | null, number | null]>([null, null]);
  const [busy, setBusy] = useState<"hold" | "book" | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const league = useLeagueChoice({ sales: env.sales, city: env.city, cityId: env.cityId, slot, who: teams[1] ? { kind: "team", id: teams[1] } : null, enabled: setup && Boolean(teams[1]) });

  if (!slot) return null;
  const heldByOther = Boolean(slot.hold && !slot.hold.mine);
  const loadTeams = async (q: string) => {
    const list = await getTeamsForCity(env.cityName);
    const norm = (v: string) => v.toLocaleLowerCase("tr-TR");
    return list.filter((t) => norm(t.team_name || "").includes(norm(q))).slice(0, 60).map((t) => ({ value: Number(t.id), label: t.team_name || "Adsız takım" }));
  };
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: salesKeys.all });
    void queryClient.invalidateQueries({ queryKey: deskKeys.all });
  };
  const run = async (kind: "hold" | "book", fn: () => Promise<string>, close = false) => {
    setBusy(kind);
    setFailure(null);
    try {
      const message = await fn();
      if (close) onClose();
      toast.show({ message, tone: "success" });
    } catch (error) {
      setFailure(errorText(error));
    } finally {
      setBusy(null);
      refresh();
    }
  };

  const toggleHold = () =>
    run("hold", async () => {
      if (slot.hold?.mine) {
        await releaseHold(slot.hold.id, env.city);
        return "Saat bırakıldı.";
      }
      await holdSlot({ venue_id: slot.venueId, date: slot.date, hour: slot.hour, minute: slot.minute, kind: person?.kind, id: person?.id, minutes: 30, city_id: env.city });
      return person ? `Saat 30 dakika ${person.name} için sizde.` : "Saat 30 dakika sizde.";
    });

  const first = slot.half ? (slot.opponent?.team_id ?? null) : teams[0];
  const second = teams[1];
  const ready = Boolean(first && (!slot.half || second) && league.ready);
  const book = () =>
    run(
      "book",
      async () => {
        if (first === second) throw new Error("İki farklı takım seçin.");
        // Yazmadan hemen önce güncel duruma bak: saat bu arada dolmuş ya da tutulmuş olabilir.
        const fresh = (await loadSlots(env.sales, env.city)).find((x) => x.key === slot.key);
        if (!fresh || fresh.half !== slot.half || (fresh.opponent?.team_id ?? null) !== (slot.opponent?.team_id ?? null)) throw new Error("Bu saatin durumu değişti. Listeyi yenileyip yeniden seçin.");
        if (fresh.hold && !fresh.hold.mine) throw new Error(`Bu saati ${fresh.hold.by} tutuyor.`);
        const result = await bookSlotTeams(slot.venuePublicId || String(slot.venueId), {
          date: slot.date,
          hour: slot.hour,
          minute: slot.minute,
          homeTeamId: first!,
          awayTeamId: second,
          leagueId: league.ids?.league_id,
          seasonId: league.ids?.season_id,
        });
        return result.fixture_error || result.message;
      },
      true
    );

  const canBook = env.canManage && !heldByOther;
  return (
    <BottomSheet
      visible
      onClose={busy ? () => undefined : onClose}
      title={slotText(slot)}
      footer={
        <View style={s.sheet}>
          {failure ? <NoteStrip icon="alert-circle-outline" tone="danger" text={failure} /> : null}
          {setup ? (
            <View style={s.row}>
              <Button label="Geri" variant="secondary" size="lg" onPress={() => setSetup(false)} disabled={Boolean(busy)} />
              <Button label={slot.half || second ? "Maçı kaydet" : "Saati takıma ayır"} size="lg" loading={busy === "book"} disabled={!ready} onPress={() => void book()} style={s.flex} />
            </View>
          ) : (
            <>
              <View style={s.row}>
                {env.sales && env.canManage ? (
                  <Button label={slot.hold?.mine ? "Bırak" : "Tut (30 dk)"} variant="secondary" size="lg" loading={busy === "hold"} disabled={heldByOther} onPress={() => void toggleHold()} style={s.flex} />
                ) : null}
                <Button label="Paylaş" variant="secondary" size="lg" icon="logo-whatsapp" disabled={heldByOther} onPress={() => onShare(shareSlotText(slot))} style={s.flex} />
              </View>
              {env.canManage ? <Button fullWidth label="Maçı ayarla" size="lg" disabled={!canBook} onPress={() => setSetup(true)} /> : null}
            </>
          )}
        </View>
      }
    >
      <View style={s.sheet}>
        <Text style={s.info} {...textScale.long}>
          {[slot.venueName, slot.district].filter(Boolean).join(", ")}
        </Text>
        <Text style={s.info} {...textScale.long}>
          {slot.half ? `${slot.opponent?.team_name || "Bir takım"} rakip bekliyor.` : "Saat boş."}
          {slot.fee != null ? ` Ücret ${formatMoney(slot.fee)}.` : ""}
          {slot.suitable ? ` Bu saate uygun ${slot.suitable} kayıt var.` : ""}
        </Text>
        {slot.hold ? <NoteStrip icon="lock-closed-outline" tone={slot.hold.mine ? "brand" : "warn"} text={`${slot.hold.mine ? "Siz tutuyorsunuz" : `${slot.hold.by} tutuyor`}${slot.hold.for_name ? ` (${slot.hold.for_name})` : ""}, ${holdEnd(slot.hold.expires_at)}`} /> : null}
        {setup ? (
          <>
            {!slot.half ? (
              <SelectField label="Takım" value={teams[0]} onChange={(v) => setTeams(([, b]) => [v, b])} loadOptions={loadTeams} queryKey={["call-desk-teams", env.cityName]} placeholder="Takım seçin" />
            ) : null}
            <SelectField label={slot.half ? "Rakip" : "Rakip (isteğe bağlı)"} value={teams[1]} onChange={(v) => setTeams(([a]) => [a, v])} loadOptions={loadTeams} queryKey={["call-desk-teams", env.cityName]} placeholder="Takım seçin" clearable />
            {league.field}
            {!slot.half && !second ? (
              <Text style={s.rowSub} {...textScale.long}>
                Rakip seçmezseniz saat takıma ayrılır ve rakip beklenir.
              </Text>
            ) : null}
          </>
        ) : null}
      </View>
    </BottomSheet>
  );
}

const holdEnd = (value: string) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "kısa süreliğine." : `bitiş ${clockOf(d.getHours(), d.getMinutes())}.`;
};

const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: "row", gap: space.sm },
  sheet: { gap: space.sm },
  info: { ...type.body, color: colors.textPrimary },
  day: { gap: space.md, padding: space.md, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  dayHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
  dayTitle: { ...type.h4, color: colors.textPrimary },
  daySub: { ...type.caption, color: colors.textSecondary },
  half: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 56, paddingHorizontal: space.md, borderRadius: radius.lg, backgroundColor: colors.surface2 },
  hour: { ...type.metricSm, color: colors.textPrimary },
  rowTitle: { ...type.label, color: colors.textPrimary },
  rowSub: { ...type.caption, color: colors.textSecondary },
  tag: { ...type.labelXs, color: colors.warn, maxWidth: 96 },
  tagHeld: { color: colors.brandAccent },
  venue: { gap: space.xs },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
