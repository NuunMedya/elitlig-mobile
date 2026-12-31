/**
 * "SONUÇ NE OLDU?" — aramadan dönünce kendiliğinden açılan sayfa.
 *
 * Tuşlar sayfanın ALTINDA, başparmağın altındadır; not ve süre üsttedir. Adım
 * istemeyen sonuç (cevap yok, meşgul…) tek dokunuşta kaydedilir. Geri arama,
 * neden ve saat seçimleri aynı sayfada ikinci adım olarak açılır.
 *
 * Kayıt giden kutusundan geçer (lib/admin/callOutbox.ts): bağlantı zayıfsa 4
 * saniye beklenir, sonra görevli sıradakine geçer; kayıt arkada gönderilir.
 */

import { useQueryClient } from "@tanstack/react-query";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { DateSheet, confirmAction } from "@/components/admin";
import { BottomSheet, Button, Chip, ErrorState, Input, Skeleton, Touchable } from "@/components/ui";
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  DECLINE_REASONS,
  DESK_OUTCOMES,
  NOTE_MAX,
  SALES_MINOR,
  SALES_OUTCOMES,
  clockOf,
  dayTitle,
  draftFromBody,
  dueText,
  durationText,
  groupShow,
  nextCallPresets,
  resultBody,
  slotText,
  stepDuration,
  type DeskItem,
  type OutcomeDef,
  type ShowSlot,
} from "@/lib/admin/callDesk";
import { UNSTORED, callOutbox } from "@/lib/admin/callOutbox";
import { errorText } from "@/lib/admin/errors";
import type { OutboxEntry } from "@/lib/admin/outboxCore";
import { deskKeys } from "@/lib/api/admin/callDesk";
import { salesDetails, salesKeys, type SalesResultResponse } from "@/lib/api/admin/sales";
import { ApiError } from "@/lib/http";
import { uuid } from "@/lib/offline/net";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { BigKey, NoteStrip, type DeskEnv, type IconName } from "./deskParts";
import { useLeagueChoice } from "./useLeagueChoice";
import { useSlots } from "./useSlots";

/** Bu kadar beklenir; sonra sıradakine geçilir, kayıt arkada sürer. */
const PATIENCE = 4000;
const LEGACY_MAX_SLOTS = 5;

export interface SavedResult {
  item: DeskItem;
  label: string;
  message: string;
  queued: boolean;
  entry: OutboxEntry;
}

interface SameTeam {
  team_id: number;
  team_name: string;
}

export function OutcomeSheet({
  item,
  seconds: initialSeconds,
  sales,
  city,
  fix,
  env,
  visible,
  onClose,
  onNotCalled,
  onStillTalking,
  onSaved,
}: {
  item: DeskItem | null;
  seconds: number;
  /** Aramanın yapıldığı sunucu biçimi; sonuç bununla yazılır, ekrandaki hâlle değil. */
  sales: boolean;
  /** Aramanın yapıldığı il (ülke geneli yetkilide). */
  city: number | undefined;
  /** "Çöz": reddedilen kayıt aynı alanlarla açılır. */
  fix?: OutboxEntry | null;
  env: DeskEnv;
  visible: boolean;
  /** Sayfayı kapat; arama yapıldıysa "sonuç bekliyor" olarak kalır. */
  onClose: () => void;
  /** Aranmadı: bekleyen kayıt da düşer. */
  onNotCalled: () => void;
  onStillTalking: () => void;
  onSaved: (result: SavedResult) => void;
}) {
  const queryClient = useQueryClient();
  // Sayfa her arama için ayrı `key` ile kurulur: kapanıp açılınca yazılanlar durur.
  const [draft] = useState(() => (fix ? draftFromBody(fix.body, sales) : null));
  const outcomes = sales ? SALES_OUTCOMES : DESK_OUTCOMES;
  const [seconds, setSeconds] = useState(draft?.seconds ?? initialSeconds);
  const [note, setNote] = useState(draft?.note ?? "");
  const [step, setStep] = useState<OutcomeDef | null>(() => [...outcomes, ...(sales ? SALES_MINOR : [])].find((o) => o.key === draft?.outcome && o.step) ?? null);
  const [picked, setPicked] = useState<ShowSlot[]>([]);
  const [followUp, setFollowUp] = useState<Date | null>(draft?.outcome === "offered" && draft.at && draft.at > new Date() ? draft.at : null);
  const [minor, setMinor] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(fix?.error ?? null);
  const [sameName, setSameName] = useState<SameTeam[]>(fix?.code === "TEAM_EXISTS" ? ((fix.details as SameTeam[]) ?? []) : []);
  /** Aynı anda iki kayıt başlamasın (durum güncellenmeden gelen ikinci dokunuş). */
  const saving = useRef(false);

  const presets = useMemo(() => (visible ? nextCallPresets() : []), [visible, step]); // eslint-disable-line react-hooks/exhaustive-deps
  const { query: slotQuery, slots } = useSlots(sales, city, visible && step?.step === "slot");
  const days = useMemo(() => groupShow(slots), [slots]);
  // Rakip bekleyenler günden bağımsız en üstte; takımın kendi beklediği saat seçilemez.
  const half = days.flatMap((day) => day.half).filter((x) => !(item?.kind === "team" && x.opponent?.team_id === item.id));
  const reasons = env.meta?.reasons?.length ? env.meta.reasons : DECLINE_REASONS;
  const booking = step?.key === "booked";
  const many = !sales;
  const league = useLeagueChoice({ sales, city, cityId: city ?? env.cityId, slot: picked[0]?.half ? picked[0] : null, who: item, enabled: visible && booking, initial: draft?.league });

  // Reddedilen kaydın saati hâlâ boşsa seçili gelir.
  const wanted = useRef(draft?.hasSlot && !fix?.code?.startsWith("SLOT_") ? draft : null);
  useEffect(() => {
    if (!wanted.current || !slots.length) return;
    setPicked(wanted.current.pick(slots));
    wanted.current = null;
  }, [slots]);

  if (!item) return null;

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: salesKeys.all });
    void queryClient.invalidateQueries({ queryKey: deskKeys.all });
  };
  const save = async (def: OutcomeDef, extra: { at?: Date; reason?: string; slots?: ShowSlot[]; teamId?: number; createAnyway?: boolean } = {}) => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setFailure(null);
    const id = uuid();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const body = resultBody(item, sales, {
        outcome: def.key,
        note,
        reason: extra.reason,
        at: extra.at,
        slots: extra.slots ?? [],
        seconds,
        league: booking ? league.ids : null,
        teamId: extra.teamId,
        createAnyway: extra.createAnyway,
        cityId: city,
      });
      const entry = {
        id,
        type: sales ? ("sales" as const) : ("desk" as const),
        itemKey: item.key,
        title: item.name,
        label: def.label,
        body: body as unknown as Record<string, unknown>,
        idempotent: sales,
      };
      const sending = callOutbox.submit<SalesResultResponse>(entry, { replace: fix?.id });
      const patience = new Promise<"slow">((resolve) => {
        timer = setTimeout(() => resolve("slow"), PATIENCE);
      });
      const result = await Promise.race([sending, patience]);
      if (result === "slow") {
        callOutbox.detach(id);
        void sending.then(refresh, () => undefined);
      }
      const saved = result !== "slow" && result.status === "saved" ? result.data : null;
      onSaved({
        item,
        label: def.label,
        message: !saved ? (callOutbox.stored() ? "Telefonda saklandı, bağlantı gelince gönderilecek." : UNSTORED) : booking ? saved.message : "",
        queued: !saved,
        entry: { ...entry, createdAt: Date.now(), uncertain: false, state: "waiting", attempts: 0 },
      });
      refresh();
    } catch (error) {
      const code = error instanceof ApiError ? error.code : undefined;
      if (code === "TEAM_EXISTS") setSameName(salesDetails(error));
      if (code?.startsWith("SLOT_")) {
        setPicked([]);
        void slotQuery.refetch();
      }
      setFailure(errorText(error));
    } finally {
      clearTimeout(timer);
      saving.current = false;
      setBusy(false);
    }
  };

  const choose = (def: OutcomeDef) => {
    setFailure(null);
    if (!def.step) return void save(def);
    setPicked([]);
    setFollowUp(null);
    setSameName([]);
    setStep(def);
  };

  const toggleSlot = (slot: ShowSlot) => {
    setFailure(null);
    setSameName([]);
    setPicked((list) => {
      if (list.some((s) => s.key === slot.key)) return list.filter((s) => s.key !== slot.key);
      return many ? [...list, slot].slice(-LEGACY_MAX_SLOTS) : [slot];
    });
  };

  const failureLine = failure ? <NoteStrip icon="alert-circle-outline" tone="danger" text={failure} /> : null;

  /* ── alt alan ── */
  let footer: React.ReactNode;
  if (!step) {
    footer = (
      <View style={s.footer}>
        {failureLine}
        {minor ? (
          <View style={s.grid}>
            {SALES_MINOR.map((o) => (
              <BigKey key={o.key} icon={o.icon as IconName} label={o.label} tone={o.tone} disabled={busy} onPress={() => choose(o)} style={s.cell} />
            ))}
          </View>
        ) : null}
        <View style={s.grid}>
          {outcomes.map((o) => (
            <BigKey key={o.key} icon={o.icon as IconName} label={o.label} tone={o.tone} disabled={busy} onPress={() => choose(o)} style={s.cell} />
          ))}
        </View>
      </View>
    );
  } else {
    const slotLabel = booking ? "Maçı kaydet" : picked.length ? "Kaydet" : "Saat seçmeden kaydet";
    footer = (
      <View style={s.footer}>
        {failureLine}
        <View style={s.footRow}>
          <Button label="Geri" variant="secondary" size="lg" onPress={() => setStep(null)} disabled={busy} />
          {step.step === "slot" ? (
            <Button
              label={slotLabel}
              size="lg"
              loading={busy}
              disabled={booking && (!picked.length || !league.ready)}
              onPress={() => void save(step, { slots: picked, at: followUp ?? undefined })}
              style={s.flex}
            />
          ) : step.step === "reason" ? (
            <Button label="Neden yazmadan kaydet" size="lg" variant="secondary" loading={busy} onPress={() => void save(step)} style={s.flex} />
          ) : step.step === "confirm" ? (
            <Button label="Aranmasın olarak kaydet" size="lg" variant="danger" loading={busy} onPress={() => void save(step)} style={s.flex} />
          ) : step.optional ? (
            <Button label="Zaman seçmeden kaydet" size="lg" variant="secondary" loading={busy} onPress={() => void save(step)} style={s.flex} />
          ) : (
            <Button label="Başka gün, saat" size="lg" variant="secondary" icon="calendar-outline" loading={busy} onPress={() => setDateOpen(true)} style={s.flex} />
          )}
        </View>
      </View>
    );
  }

  /* ── gövde ── */
  let body: React.ReactNode;
  if (!step) {
    body = (
      <View style={s.body}>
        <View style={s.durationRow}>
          <Text style={s.durationLabel} {...textScale.dense}>
            Süre (yaklaşık)
          </Text>
          <Touchable feedback="icon" onPress={() => setSeconds((v) => stepDuration(v, -1))} style={s.stepper} accessibilityRole="button" accessibilityLabel="Süreyi azalt">
            <Ionicons name="remove" size={20} color={colors.textPrimary} />
          </Touchable>
          <Text style={s.duration} {...textScale.badge}>
            {durationText(seconds)}
          </Text>
          <Touchable feedback="icon" onPress={() => setSeconds((v) => stepDuration(v, 1))} style={s.stepper} accessibilityRole="button" accessibilityLabel="Süreyi artır">
            <Ionicons name="add" size={20} color={colors.textPrimary} />
          </Touchable>
        </View>
        <Input value={note} onChangeText={setNote} placeholder="Not: yazın ya da klavyeden söyleyin" multiline maxLength={NOTE_MAX} accessibilityLabel="Görüşme notu" />
        <View style={s.links}>
          {fix ? null : <LinkButton label="Görüşme sürüyor" onPress={onStillTalking} />}
          {sales ? <LinkButton label={minor ? "Daha az" : "Diğer sonuçlar"} onPress={() => setMinor((v) => !v)} /> : null}
          {fix ? (
            <LinkButton
              label="Kaydı sil"
              onPress={() =>
                void confirmAction({ title: "Bekleyen kayıt silinsin mi?", message: `${fix.title} için yazılan “${fix.label}” sonucu gönderilmeden silinir.`, confirmLabel: "Sil", cancelLabel: "Kalsın", destructive: true }).then((yes) => {
                  if (!yes) return;
                  void callOutbox.remove(fix.id);
                  onClose();
                })
              }
            />
          ) : (
            <LinkButton label="Aramadım" onPress={onNotCalled} />
          )}
        </View>
      </View>
    );
  } else if (step.step === "time") {
    body = (
      <View style={s.chips}>
        {presets.map((preset) => (
          <Touchable
            key={preset.key}
            feedback="card"
            haptic="medium"
            disabled={busy}
            onPress={() => void save(step, { at: preset.at })}
            style={s.preset}
            accessibilityRole="button"
            accessibilityLabel={`${preset.label}, kaydet`}
          >
            <Text style={s.presetTitle} {...textScale.badge}>
              {preset.label}
            </Text>
            <Text style={s.presetSub} {...textScale.badge}>
              {dueText(preset.at.toISOString())}
            </Text>
          </Touchable>
        ))}
        {step.optional ? (
          <Touchable feedback="card" disabled={busy} onPress={() => setDateOpen(true)} style={s.preset} accessibilityRole="button" accessibilityLabel="Başka gün ve saat seç">
            <Text style={s.presetTitle} {...textScale.badge}>
              Başka gün, saat
            </Text>
          </Touchable>
        ) : null}
      </View>
    );
  } else if (step.step === "reason") {
    body = (
      <View style={s.chips}>
        {reasons.map((r) => (
          <Touchable key={r.key} feedback="card" haptic="medium" disabled={busy} onPress={() => void save(step, { reason: r.key })} style={s.preset} accessibilityRole="button" accessibilityLabel={`${r.label}, kaydet`}>
            <Text style={s.presetTitle} {...textScale.badge}>
              {r.label}
            </Text>
          </Touchable>
        ))}
      </View>
    );
  } else if (step.step === "confirm") {
    body = (
      <Text style={s.text} {...textScale.long}>
        {item.name} bir daha arama sırasına ve kampanyalara girmez. 30 dakika içinde geri alabilirsiniz.
      </Text>
    );
  } else {
    const slot = picked[0];
    body = (
      <View style={s.body}>
        {booking && slot ? (
          <NoteStrip
            icon="football-outline"
            tone="win"
            text={
              slot.half && slot.opponent
                ? `${slotText({ ...slot, venue_name: slot.venueName })}. Rakip ${slot.opponent.team_name}.`
                : `${slotText({ ...slot, venue_name: slot.venueName })}. Saat takıma ayrılır, rakip beklenir.`
            }
          />
        ) : null}
        {league.field}
        {sameName.map((team) => (
          <Button key={team.team_id} label={`Kayıtlı takım: ${team.team_name}`} variant="secondary" disabled={busy || !picked.length || !league.ready} onPress={() => void save(step, { slots: picked, teamId: team.team_id })} />
        ))}
        {sameName.length ? <Button label="Hayır, yeni takım aç" variant="ghost" disabled={busy || !picked.length || !league.ready} onPress={() => void save(step, { slots: picked, createAnyway: true })} /> : null}
        {step.key === "offered" ? (
          <View style={s.block}>
            <Text style={s.head} {...textScale.dense}>
              Ne zaman sorayım?
            </Text>
            <View style={s.wrap}>
              {presets.map((preset) => {
                const on = followUp?.getTime() === preset.at.getTime();
                return <Chip key={preset.key} label={preset.label} selected={on} onPress={() => setFollowUp(on ? null : preset.at)} />;
              })}
            </View>
          </View>
        ) : null}
        <Text style={s.head} {...textScale.dense}>
          {booking ? "Hangi saat?" : many ? "Uyan saatler (isteğe bağlı)" : "Teklif edilen saat (isteğe bağlı)"}
        </Text>
        {slotQuery.isLoading ? (
          <View style={s.block}>
            <Skeleton height={44} radius="lg" />
            <Skeleton height={44} radius="lg" />
          </View>
        ) : slotQuery.error && !slots.length ? (
          <ErrorState variant="inline" error={slotQuery.error} onRetry={() => void slotQuery.refetch()} />
        ) : !days.length ? (
          <Text style={s.text} {...textScale.long}>
            Önümüzdeki 10 günde boş saat yok.
          </Text>
        ) : (
          <>
          {half.map((slotItem) => (
            <SlotPick key={slotItem.key} slot={slotItem} selected={picked.some((x) => x.key === slotItem.key)} onPress={() => toggleSlot(slotItem)} />
          ))}
          {days.filter((day) => day.openCount).map((day) => (
            <View key={day.date} style={s.block}>
              <Text style={s.day} {...textScale.dense}>
                {dayTitle(day.date)}
              </Text>
              {day.venues.map((venue) => (
                <View key={venue.id} style={s.venue}>
                  <Text style={s.venueName} numberOfLines={1} {...textScale.dense}>
                    {venue.name}
                  </Text>
                  <View style={s.wrap}>
                    {venue.slots.map((slotItem) => (
                      <HourKey key={slotItem.key} slot={slotItem} selected={picked.some((x) => x.key === slotItem.key)} onPress={() => toggleSlot(slotItem)} />
                    ))}
                  </View>
                </View>
              ))}
            </View>
          ))}
          </>
        )}
      </View>
    );
  }

  return (
      <BottomSheet
        visible={visible}
        onClose={busy ? () => undefined : onClose}
        title={step ? `${step.label}: ${item.name}` : `${item.name} ile sonuç ne oldu?`}
        snap={step?.step === "slot" ? "full" : "content"}
        footer={footer}
      >
        {body}
        <DateSheet
          visible={dateOpen}
          onClose={() => setDateOpen(false)}
          title="Ne zaman arayalım?"
          withTime
          value={null}
          onSelect={(value) => {
            const at = value ? new Date(value) : null;
            if (!at || !step) return;
            if (at.getTime() <= Date.now()) return setFailure("Geçmiş bir saat seçildi. İleri bir saat seçin.");
            void save(step, { at });
          }}
        />
      </BottomSheet>
  );
}

function LinkButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Touchable feedback="icon" onPress={onPress} style={s.link} accessibilityRole="button" accessibilityLabel={label}>
      <Text style={s.linkText} {...textScale.badge}>
        {label}
      </Text>
    </Touchable>
  );
}

/** Rakip bekleyen saat: tam satır. */
function SlotPick({ slot, selected, onPress }: { slot: ShowSlot; selected: boolean; onPress: () => void }) {
  const held = slot.hold && !slot.hold.mine;
  return (
    <Touchable feedback="card" onPress={onPress} disabled={Boolean(held)} style={[s.slotRow, selected ? s.on : null, held ? s.off : null]} accessibilityRole="button" accessibilityState={{ selected, disabled: Boolean(held) }}>
      <Text style={s.slotHour} {...textScale.badge}>
        {clockOf(slot.hour, slot.minute)}
      </Text>
      <View style={s.flex}>
        <Text style={s.slotTitle} numberOfLines={1} {...textScale.dense}>
          {slot.opponent ? `Rakip hazır: ${slot.opponent.team_name}` : "Rakip bekliyor"}
        </Text>
        <Text style={s.slotSub} numberOfLines={1} {...textScale.dense}>
          {[dayTitle(slot.date), held ? `${slot.hold?.by} tutuyor` : slot.venueName].join(" · ")}
        </Text>
      </View>
      {selected ? <Ionicons name="checkmark-circle" size={22} color={colors.win} /> : null}
    </Touchable>
  );
}

export function HourKey({ slot, selected, onPress }: { slot: ShowSlot; selected?: boolean; onPress: () => void }) {
  const held = Boolean(slot.hold);
  const locked = held && !slot.hold?.mine;
  return (
    <Touchable
      feedback="card"
      onPress={onPress}
      style={[s.hour, selected ? s.on : null, locked ? s.off : null]}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${clockOf(slot.hour, slot.minute)}, ${slot.venueName}${held ? `, ${slot.hold?.mine ? "siz" : slot.hold?.by} tutuyor` : ""}`}
    >
      {held ? <Ionicons name="lock-closed" size={13} color={slot.hold?.mine ? colors.brandAccent : colors.textTertiary} /> : null}
      <Text style={s.hourText} {...textScale.badge}>
        {clockOf(slot.hour, slot.minute)}
      </Text>
    </Touchable>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  body: { gap: space.md },
  footer: { gap: space.sm },
  footRow: { flexDirection: "row", gap: space.sm },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  cell: { flexBasis: "30%", flexGrow: 1 },
  durationRow: { flexDirection: "row", alignItems: "center", gap: space.xs },
  durationLabel: { ...type.bodySm, color: colors.textSecondary, flex: 1 },
  duration: { ...type.label, color: colors.textPrimary, minWidth: 84, textAlign: "center" },
  stepper: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2, borderWidth: hairline, borderColor: colors.border },
  links: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  link: { minHeight: 44, justifyContent: "center", paddingHorizontal: space.xs },
  linkText: { ...type.label, color: colors.brandAccent },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  preset: {
    flexBasis: "46%",
    flexGrow: 1,
    minHeight: 56,
    justifyContent: "center",
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
  },
  presetTitle: { ...type.label, color: colors.textPrimary },
  presetSub: { ...type.caption, color: colors.textSecondary },
  text: { ...type.body, color: colors.textSecondary },
  block: { gap: space.sm },
  head: { ...type.h4, color: colors.textPrimary },
  day: { ...type.label, color: colors.textSecondary },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  venue: { gap: space.xs },
  venueName: { ...type.caption, color: colors.textSecondary },
  slotRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: 56,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface1,
  },
  slotHour: { ...type.metricSm, color: colors.textPrimary },
  slotTitle: { ...type.label, color: colors.textPrimary },
  slotSub: { ...type.caption, color: colors.textSecondary },
  hour: {
    minWidth: 58,
    minHeight: 44,
    flexDirection: "row",
    gap: space.xxs,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface1,
  },
  hourText: { ...type.numSmStrong, color: colors.textPrimary },
  on: { borderColor: colors.win, backgroundColor: colors.surface2 },
  off: { opacity: 0.5 },
});
