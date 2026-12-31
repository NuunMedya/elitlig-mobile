/**
 * TEYİT — yarının (ve ayarlanan günlerin) maçları. Her takım için tek dokunuş:
 * Geliyor / Cevap yok / Gelmiyor. "Gelmiyor" maçı değiştirdiği için nedeniyle
 * ayrı sayfada onaylanır ve bağlantı ister; diğer ikisi giden kutusundan geçer.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import React, { useMemo, useState } from "react";
import { StyleSheet, Switch, Text, View } from "react-native";

import { BottomSheet, Button, Chip, EmptyState, ErrorState, Input, Skeleton, Touchable, useToast } from "@/components/ui";
import { clockOf, dayTitle, slotText } from "@/lib/admin/callDesk";
import { UNSTORED, callOutbox, useCallOutbox } from "@/lib/admin/callOutbox";
import { errorText } from "@/lib/admin/errors";
import { dialNumber } from "@/lib/admin/dial";
import { waNumber } from "@/lib/api/admin/contacts";
import { cancelDeskMatch, deskKeys, type ConfirmMatch, type ConfirmSaved, type ConfirmStatus, type ConfirmTeam, type DeskControl } from "@/lib/api/admin/callDesk";
import { uuid } from "@/lib/offline/net";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { BigKey, NoteStrip, TabScroll, useOpenUrl, type DeskEnv } from "./deskParts";

export interface ConfirmCall {
  slot: ConfirmMatch["slot"];
  canCancel: boolean;
  teamId: number;
  teamName: string;
  /** Önceki teyit; "Geri al" ona döner. */
  before?: { status: ConfirmStatus; note?: string };
}

export const confirmKey = (c: Pick<ConfirmCall, "slot" | "teamId">) => `confirm:${c.slot.venue_public_id}|${c.slot.date}|${c.slot.hour}|${c.slot.minute}|${c.teamId}`;

const STATUS = {
  confirmed: { label: "Geliyor", icon: "checkmark-circle" as const, color: colors.win },
  no_answer: { label: "Cevap yok", icon: "call-outline" as const, color: colors.warn },
  messaged: { label: "Mesaj attım", icon: "chatbubble-outline" as const, color: colors.info },
};

export function ConfirmTab({ env, query, data, notice, onBegin, onCancel }: { env: DeskEnv; query: UseQueryResult<DeskControl>; /** Seçili ilin maçları. */ data: DeskControl | undefined; notice: React.ReactNode; onBegin: (call: ConfirmCall) => void; onCancel: (call: ConfirmCall) => void }) {
  const openUrl = useOpenUrl();
  const send = useConfirm(env.sales);
  const outbox = useCallOutbox();
  const pending = useMemo(() => new Map(outbox.filter((e) => e.type === "confirm" && !e.cancelled && !e.undoFailed && !e.expired).map((e) => [e.itemKey, String(e.body.status)])), [outbox]);

  const days = useMemo(() => {
    const map = new Map<string, ConfirmMatch[]>();
    (data?.matches ?? []).forEach((m) => map.set(m.slot.date, [...(map.get(m.slot.date) ?? []), m]));
    return [...map.entries()].sort(([a], [b]) => (a < b ? -1 : 1));
  }, [data]);

  const statusOf = (match: ConfirmMatch, team: ConfirmTeam) => pending.get(confirmKey({ slot: match.slot, teamId: team.team_id })) ?? team.confirmation?.status ?? null;

  return (
    <TabScroll onRefresh={() => query.refetch()}>
      {notice}
      {query.isLoading ? (
        [0, 1, 2].map((i) => <Skeleton key={i} height={150} radius="xl" />)
      ) : query.error && !data ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : !days.length ? (
        <EmptyState icon="checkmark-done-outline" title="Teyit edilecek maç yok" body="Yakın günlerde takımı yazılmış saat bulunmuyor." />
      ) : (
        days.map(([date, matches]) => {
          const all = matches.flatMap((m) => m.teams.map((t) => statusOf(m, t)));
          return (
            <View key={date} style={s.day}>
              <View>
                <Text style={s.dayTitle} {...textScale.dense}>
                  {dayTitle(date)}
                </Text>
                <Text style={s.sub} {...textScale.dense}>
                  {`${all.filter((x) => x === "confirmed").length} / ${all.length} takım geliyor`}
                </Text>
              </View>
              {matches.map((match) => (
                <View key={`${match.slot.venue_public_id}|${match.slot.hour}|${match.slot.minute}`} style={s.card}>
                  <Text style={s.when} numberOfLines={1} {...textScale.dense}>
                    {`${clockOf(match.slot.hour, match.slot.minute)}  ${match.slot.venue_name}`}
                  </Text>
                  {match.teams.map((team, index) => {
                    const contact = data?.teams?.[team.team_id];
                    const phone = contact?.manager?.phone || contact?.whatsapp || "";
                    const wa = contact?.whatsapp || phone;
                    const call: ConfirmCall = { slot: match.slot, canCancel: match.can_cancel, teamId: team.team_id, teamName: team.team_name, before: team.confirmation ? { status: team.confirmation.status, note: team.confirmation.note } : undefined };
                    const status = statusOf(match, team);
                    const meta = status ? STATUS[status as keyof typeof STATUS] : null;
                    return (
                      <View key={team.team_id} style={[s.team, index ? s.teamLine : null]}>
                        <View style={s.row}>
                          <View style={s.flex}>
                            <Text style={s.name} numberOfLines={1} {...textScale.dense}>
                              {team.team_name}
                            </Text>
                            <Text style={[s.sub, meta ? { color: meta.color } : null]} numberOfLines={1} {...textScale.dense}>
                              {meta
                                ? [meta.label, team.confirmation?.by, status === "no_answer" && (team.confirmation?.attempts ?? 0) > 1 ? `${team.confirmation?.attempts}. deneme` : ""].filter(Boolean).join(" · ")
                                : contact?.manager?.name || "Teyit bekliyor"}
                            </Text>
                          </View>
                          <RoundKey icon="logo-whatsapp" label={`${team.team_name}, WhatsApp`} disabled={!wa} onPress={() => void openUrl(`https://wa.me/${waNumber(wa)}?text=${encodeURIComponent(`Merhaba, ${slotText(match.slot)} maçınız için teyit almak istedik. Geliyor musunuz?`)}`, "WhatsApp açılamadı.")} />
                          <RoundKey
                            icon="call"
                            label={`${team.team_name}, ara`}
                            disabled={!phone}
                            strong
                            onPress={() => {
                              if (env.canManage) onBegin(call);
                              void openUrl(`tel:${dialNumber(phone)}`, "Arama başlatılamadı.");
                            }}
                          />
                        </View>
                        {env.canManage ? (
                          <View style={s.row}>
                            <BigKey icon="close-circle-outline" label="Gelmiyor" tone="danger" onPress={() => onCancel(call)} style={s.key} />
                            <BigKey icon="call-outline" label="Cevap yok" tone="warn" selected={status === "no_answer"} onPress={() => void send(call, "no_answer")} style={s.key} />
                            <BigKey icon="checkmark-circle-outline" label="Geliyor" tone="win" selected={status === "confirmed"} onPress={() => void send(call, "confirmed")} style={s.key} />
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              ))}
            </View>
          );
        })
      )}
    </TabScroll>
  );
}

function RoundKey({ icon, label, onPress, disabled, strong }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; disabled?: boolean; strong?: boolean }) {
  return (
    <Touchable feedback="icon" haptic="light" onPress={onPress} disabled={disabled} style={[s.round, disabled ? s.off : null]} accessibilityRole="button" accessibilityLabel={label}>
      <Ionicons name={icon} size={20} color={strong ? colors.brandAccent : colors.textPrimary} />
    </Touchable>
  );
}

const LOCK_MS = 1500;
const locks = new Map<string, number>();

/** Teyidi kaydet; bağlantı yoksa kutuda bekler. Hata toast olarak görünür. */
export function useConfirm(sales: boolean) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return async (call: ConfirmCall, status: "confirmed" | "no_answer", seconds = 0): Promise<boolean> => {
    // Çift dokunuş iki arama yazmasın; başka yanıta geçmek serbesttir.
    const lock = `${confirmKey(call)}|${status}`;
    if (Date.now() - (locks.get(lock) ?? 0) < LOCK_MS) return false;
    locks.set(lock, Date.now() + 60_000);
    const base = { venueId: call.slot.venue_public_id, date: call.slot.date, hour: call.slot.hour, minute: call.slot.minute, teamId: call.teamId };
    const entry = {
      id: uuid(),
      type: "confirm" as const,
      itemKey: confirmKey(call),
      title: call.teamName,
      label: STATUS[status].label,
      body: { ...base, status, durationSeconds: seconds || undefined },
      idempotent: sales,
      before: call.before,
    };
    try {
      const result = await callOutbox.submit<ConfirmSaved>(entry);
      const queued = result.status === "queued";
      toast.show({
        message: queued ? `${call.teamName}: ${STATUS[status].label}. ${callOutbox.stored() ? "Bağlantı gelince gönderilecek." : UNSTORED}` : `${call.teamName}: ${STATUS[status].label}.`,
        tone: queued ? "warn" : "success",
        duration: 6000,
        action: result.status === "saved" && result.data.repeated ? undefined : {
          label: "Geri al",
          onPress: () =>
            void callOutbox
              .cancel({ ...entry, createdAt: 0, uncertain: false, state: "waiting", attempts: 0 })
              .then(() => locks.delete(lock))
              .catch((error) => toast.show({ message: errorText(error), tone: "danger" }))
              .finally(() => void queryClient.invalidateQueries({ queryKey: deskKeys.all })),
        },
      });
      return true;
    } catch (error) {
      toast.show({ message: errorText(error), tone: "danger" });
      return false;
    } finally {
      locks.set(lock, Date.now());
      void queryClient.invalidateQueries({ queryKey: deskKeys.all });
    }
  };
}

/** Teyit aramasından dönünce: üç büyük tuş. */
export function ConfirmReturnSheet({ call, seconds, sales, onClose, onDone, onCancel }: { call: ConfirmCall | null; seconds: number; sales: boolean; /** Kapat; arama "sonuç bekliyor" olarak kalır. */ onClose: () => void; onDone: () => void; onCancel: (call: ConfirmCall) => void }) {
  const send = useConfirm(sales);
  if (!call) return null;
  const pick = (status: "confirmed" | "no_answer") => {
    onDone();
    void send(call, status, seconds);
  };
  return (
    <BottomSheet
      visible
      onClose={onClose}
      title={`${call.teamName} geliyor mu?`}
      footer={
        <View style={s.row}>
          <BigKey icon="close-circle-outline" label="Gelmiyor" tone="danger" onPress={() => onCancel(call)} style={s.key} />
          <BigKey icon="call-outline" label="Cevap yok" tone="warn" onPress={() => pick("no_answer")} style={s.key} />
          <BigKey icon="checkmark-circle-outline" label="Geliyor" tone="win" onPress={() => pick("confirmed")} style={s.key} />
        </View>
      }
    >
      <Text style={s.text} {...textScale.long}>
        {slotText(call.slot)}
      </Text>
      <Button label="Aramadım" variant="ghost" onPress={onDone} />
    </BottomSheet>
  );
}

export function CancelSheet({ call, reasons, onClose, onOpenProgram }: { call: ConfirmCall | null; reasons: { key: string; label: string }[]; onClose: () => void; onOpenProgram: () => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [keep, setKeep] = useState(true);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  if (!call) return null;
  const save = async () => {
    if (!reason) return;
    setBusy(true);
    setFailure(null);
    try {
      const result = await cancelDeskMatch({
        venueId: call.slot.venue_public_id,
        date: call.slot.date,
        hour: call.slot.hour,
        minute: call.slot.minute,
        by: "team",
        teamId: call.teamId,
        reason,
        note: note.trim(),
        keepOpponent: keep,
      });
      onClose();
      toast.show({ message: result.message, tone: "success" });
      void queryClient.invalidateQueries({ queryKey: ["admin"] });
    } catch (error) {
      setFailure(errorText(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <BottomSheet
      visible
      onClose={busy ? () => undefined : onClose}
      title={`${call.teamName} gelmiyor`}
      footer={
        <View style={s.gap}>
          {failure ? <NoteStrip icon="alert-circle-outline" tone="danger" text={failure} /> : null}
          {call.canCancel ? (
            <Button fullWidth label="Takımı maçtan çıkar" variant="danger" size="lg" loading={busy} disabled={!reason} onPress={() => void save()} />
          ) : (
            <Button
              fullWidth
              label="Saha programını aç"
              size="lg"
              onPress={() => {
                onClose();
                onOpenProgram();
              }}
            />
          )}
        </View>
      }
    >
      <View style={s.gapL}>
        <Text style={s.text} {...textScale.long}>
          {slotText(call.slot)}
        </Text>
        {call.canCancel ? (
          <>
            <Text style={s.name} {...textScale.dense}>
              Neden gelmiyor?
            </Text>
            <View style={s.wrap}>
              {reasons.map((r) => (
                <Chip key={r.key} label={r.label} selected={reason === r.key} onPress={() => setReason(r.key)} />
              ))}
            </View>
            <Input value={note} onChangeText={setNote} placeholder="Not (isteğe bağlı)" multiline maxLength={500} accessibilityLabel="İptal notu" />
            <View style={s.row}>
              <Text style={[s.text, s.flex]} {...textScale.long}>
                Rakip saatte kalsın, yeni rakip aransın
              </Text>
              <Switch value={keep} onValueChange={setKeep} trackColor={{ true: colors.brand, false: colors.surface3 }} accessibilityLabel="Rakip saatte kalsın" />
            </View>
          </>
        ) : (
          <NoteStrip icon="information-circle-outline" tone="warn" text="Bu maç buradan değiştirilemiyor. Saha programından düzenleyin." />
        )}
      </View>
    </BottomSheet>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  gap: { gap: space.sm },
  gapL: { gap: space.md },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  day: { gap: space.sm },
  dayTitle: { ...type.h3, color: colors.textPrimary },
  sub: { ...type.caption, color: colors.textSecondary },
  card: { gap: space.md, padding: space.md, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  when: { ...type.label, color: colors.textSecondary },
  team: { gap: space.sm },
  teamLine: { borderTopWidth: hairline, borderTopColor: colors.separator, paddingTop: space.md },
  name: { ...type.h4, color: colors.textPrimary },
  text: { ...type.body, color: colors.textSecondary },
  round: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  off: { opacity: 0.35 },
  key: { flex: 1, minHeight: 56 },
});
