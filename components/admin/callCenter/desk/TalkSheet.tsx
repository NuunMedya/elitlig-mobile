/** KONUŞMA KARTI ve WHATSAPP METİNLERİ — telefonda konuşurken okunacak kısa adımlar ve hazır cevaplar. */

import { useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { BottomSheet, Button, Chip, EmptyState, ErrorState, Skeleton, Touchable } from "@/components/ui";
import { fillTalk, heldFor, slotText, suggestSlot, type DeskItem } from "@/lib/admin/callDesk";
import { errorText } from "@/lib/admin/errors";
import { formatMoney } from "@/lib/admin/format";
import { deskKeys, getDeskTexts } from "@/lib/api/admin/callDesk";
import { getPlaybook, holdSlot, salesKeys } from "@/lib/api/admin/sales";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { NoteStrip, type DeskEnv } from "./deskParts";
import { useSlots } from "./useSlots";

/** Takımın istediği saat yoksa vitrinden uygun bir saat önerilir. */
function useTalkVars(item: DeskItem | null, env: DeskEnv, enabled: boolean) {
  const { slots } = useSlots(env.sales, env.city, enabled && !item?.slot);
  const s = item?.slot ? null : suggestSlot(slots, item);
  const slot = item?.slot ?? (s ? { date: s.date, hour: s.hour, minute: s.minute, night: s.night, venue_name: s.venueName } : null);
  return {
    offer: s,
    vars: { team: item?.name, contact: item?.contactName, agent: env.agentName, slot, fee: s?.fee != null ? formatMoney(s.fee) : "" },
    hint: slot ? `${item?.slot ? "İstediği saat" : "Önerilen saat"}: ${slotText(slot)}${s?.half && s.opponent ? `, rakip ${s.opponent.team_name}` : ""}` : "",
  };
}

function useTexts(env: DeskEnv, enabled: boolean) {
  const book = useQuery({ queryKey: salesKeys.playbook(env.city), queryFn: () => getPlaybook(env.city), enabled: enabled && env.sales, staleTime: 600_000 });
  const legacy = useQuery({ queryKey: deskKeys.texts(), queryFn: getDeskTexts, enabled: enabled && !env.sales, staleTime: 600_000 });
  return env.sales ? { q: book, book: book.data, legacy: undefined } : { q: legacy, book: undefined, legacy: legacy.data };
}

const Wait = () => (
  <View style={s.list}>
    <Skeleton height={64} radius="lg" />
    <Skeleton height={64} radius="lg" />
    <Skeleton height={64} radius="lg" />
  </View>
);

export function TalkSheet({ item, env, visible, onClose }: { item: DeskItem | null; env: DeskEnv; visible: boolean; onClose: () => void }) {
  const { q, book, legacy } = useTexts(env, visible);
  const [objection, setObjection] = useState<string | null>(null);
  const { vars, hint, offer } = useTalkVars(item, env, visible);
  const queryClient = useQueryClient();
  const [holding, setHolding] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const campaign = env.campaigns.find((c) => c.id === item?.campaignId);
  const held = offer && item ? heldFor(offer, item) : false;
  const hold = async () => {
    if (!offer || !item || holding) return;
    setHolding(true);
    setFailure(null);
    try {
      await holdSlot({ venue_id: offer.venueId, date: offer.date, hour: offer.hour, minute: offer.minute, kind: item.kind, id: item.id, minutes: 30, city_id: env.city });
    } catch (error) {
      setFailure(errorText(error));
    } finally {
      setHolding(false);
      void queryClient.invalidateQueries({ queryKey: salesKeys.inventory(env.city) });
    }
  };
  const steps = book
    ? [
        { title: "Açılış", text: book.opening },
        { title: "Sor", text: (book.needs ?? []).join("\n") },
        { title: "Teklif", text: campaign?.offer_text?.trim() || book.pitch },
        { title: "Kapanış", text: book.closing },
      ].filter((x) => x.text)
    : (legacy?.scripts ?? []);
  const answer = book?.objections?.find((o) => o.key === objection);
  return (
    <BottomSheet visible={visible} onClose={onClose} title={item ? `Konuşma: ${item.name}` : "Konuşma"} snap="full">
      {q.isLoading ? (
        <Wait />
      ) : q.error && !steps.length ? (
        <ErrorState variant="inline" error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <View style={s.list}>
          {book?.objections?.length ? (
            <View style={s.card}>
              <Text style={s.title} {...textScale.dense}>
                Ne dedi?
              </Text>
              <View style={s.wrap}>
                {book.objections.map((o) => (
                  <Chip key={o.key} label={o.label} selected={objection === o.key} onPress={() => setObjection(objection === o.key ? null : o.key)} />
                ))}
              </View>
              {answer ? (
                <Text style={s.answer} {...textScale.long}>
                  {fillTalk(answer.answer, vars)}
                </Text>
              ) : null}
            </View>
          ) : null}
          {hint ? (
            <View style={s.slot}>
              <Text style={s.hint} {...textScale.long}>
                {held ? `${hint}. Bu görüşme için tutuluyor.` : hint}
              </Text>
              {offer && env.sales && env.canManage && !held ? <Button label="30 dk tut" size="md" variant="secondary" loading={holding} onPress={() => void hold()} /> : null}
            </View>
          ) : null}
          {failure ? <NoteStrip icon="alert-circle-outline" tone="danger" text={failure} /> : null}
          {steps.map((step, index) => (
            <View key={`${step.title}-${index}`} style={s.card}>
              <Text style={s.title} {...textScale.dense}>
                {book ? `${index + 1}. ${step.title}` : step.title}
              </Text>
              <Text style={s.text} {...textScale.long}>
                {fillTalk(step.text, vars)}
              </Text>
            </View>
          ))}
          {!steps.length ? <EmptyState variant="inline" compact icon="chatbox-ellipses-outline" title="Konuşma metni yok" body="Metinler web yönetimindeki çağrı merkezinden yazılır." /> : null}
        </View>
      )}
    </BottomSheet>
  );
}

export function WhatsAppSheet({ item, env, visible, onClose, onSend }: { item: DeskItem | null; env: DeskEnv; visible: boolean; onClose: () => void; onSend: (text: string) => void }) {
  const { q, book, legacy } = useTexts(env, visible);
  const { vars } = useTalkVars(item, env, visible);
  const list = book ? (book.whatsapp_templates ?? []).map((t) => ({ id: t.key, title: t.title, text: t.text })) : (legacy?.messages ?? []);
  return (
    <BottomSheet visible={visible} onClose={onClose} title={item ? `WhatsApp: ${item.name}` : "WhatsApp"} snap="half" footer={<Button label="Boş mesajla aç" variant="secondary" size="lg" onPress={() => onSend("")} />}>
      {q.isLoading ? (
        <Wait />
      ) : (
        <View style={s.list}>
          {list.map((t) => {
            const text = fillTalk(t.text, vars);
            return (
              <Touchable key={t.id} feedback="card" onPress={() => onSend(text)} style={s.card} accessibilityRole="button" accessibilityLabel={`${t.title} metniyle WhatsApp'ı aç`}>
                <Text style={s.title} {...textScale.dense}>
                  {t.title}
                </Text>
                <Text style={s.text} {...textScale.long}>
                  {text}
                </Text>
              </Touchable>
            );
          })}
          {!list.length ? (
            <Text style={s.text} {...textScale.long}>
              {q.error ? "Hazır metinler yüklenemedi. Boş mesajla açabilirsiniz." : "Hazır metin yok. Boş mesajla açabilirsiniz."}
            </Text>
          ) : list.some((t) => fillTalk(t.text, vars).includes("[")) ? (
            <Text style={s.hint} {...textScale.long}>
              Köşeli parantezli yerleri WhatsApp’ta göndermeden önce doldurun.
            </Text>
          ) : null}
        </View>
      )}
    </BottomSheet>
  );
}

const s = StyleSheet.create({
  list: { gap: space.sm },
  card: { gap: space.xs, padding: space.md, borderRadius: radius.lg, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  title: { ...type.h4, color: colors.textPrimary },
  text: { ...type.body, color: colors.textSecondary },
  answer: { ...type.body, color: colors.textPrimary },
  slot: { flexDirection: "row", alignItems: "center", gap: space.sm },
  hint: { ...type.bodySm, color: colors.textSecondary, flex: 1, minWidth: 0 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
