/**
 * ARA — sıradaki tek kayıt. Bilgi üstte, Ara ve WhatsApp ekranın altında
 * başparmak hizasında. Sonuç kaydedilince sıradaki kart gelir.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { ActionSheet, OptionSheet, confirmAction } from "@/components/admin";
import { useContactActions } from "@/components/admin/contacts/useContactActions";
import { Badge, Button, Chip, ChipGroup, EmptyState, GradientBar, IconTile, Reveal, Skeleton, TeamLogo, Touchable } from "@/components/ui";
import { agoText, groupMeta, laterText, slotText, type DeskItem } from "@/lib/admin/callDesk";
import { waNumber } from "@/lib/api/admin/contacts";
import { claimContact, getSalesHistory, salesKeys, type SalesDesk } from "@/lib/api/admin/sales";
import { colors, elevate, hairline, layout, radius, space, textScale, type } from "@/theme";

import { NoteStrip, TabScroll, useOpenUrl, type DeskEnv } from "./deskParts";
import { TalkSheet, WhatsAppSheet } from "./TalkSheet";

export function CallTab({
  env,
  items,
  later,
  campaignId,
  onCampaign,
  onPick,
  loading,
  today,
  callWindow,
  waitingCall,
  onBegin,
  onOutcome,
  onSkip,
  talkOpen,
  setTalkOpen,
  notice,
  onRefresh,
}: {
  env: DeskEnv;
  /** Görünen sıra; ilki ekrandaki karttır. */
  items: DeskItem[];
  /** Bugün ileri saate söz verilenler; kendiliğinden karta gelmez. */
  later: DeskItem[];
  campaignId: number | null;
  onCampaign: (id: number | null) => void;
  onPick: (item: DeskItem) => void;
  loading: boolean;
  today: SalesDesk["today"] | null;
  callWindow: SalesDesk["call_window"];
  /** Aranmış ama sonucu yazılmamış kayıt. */
  waitingCall: DeskItem | null;
  onBegin: (item: DeskItem) => void;
  onOutcome: (item: DeskItem) => void;
  onSkip: (item: DeskItem) => void;
  talkOpen: boolean;
  setTalkOpen: (open: boolean) => void;
  /** Son kayıt / bekleyen kayıt şeritleri. */
  notice: React.ReactNode;
  onRefresh: () => unknown;
}) {
  const contact = useContactActions();
  const open = useOpenUrl();
  const [whatsapp, setWhatsapp] = useState(false);
  const [menu, setMenu] = useState(false);
  const [laterOpen, setLaterOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const item = waitingCall ?? items[0] ?? null;

  const history = useQuery({
    queryKey: item ? salesKeys.history(env.city, item.kind, item.id) : ["none"],
    queryFn: () => getSalesHistory(item!.kind, item!.id, env.city),
    enabled: env.sales && Boolean(item),
    staleTime: 60_000,
  });

  const call = async () => {
    if (!item || starting) return;
    setStarting(true);
    try {
      if (env.sales && env.canManage) {
        // Ağ yavaşsa aramayı bekletme: en çok 1,5 saniye.
        const claim = await Promise.race([
          claimContact(item.kind, item.id, env.city).catch(() => null),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
        ]);
        if (claim && !claim.ok) {
          const go = await confirmAction({ title: `${claim.claimed_by || "Başka bir görevli"} şu an arıyor`, message: `${item.name} yine de aransın mı?`, confirmLabel: "Yine de ara" });
          if (!go) return;
        }
      }
      if (env.canManage) onBegin(item);
      await contact.call(item.phone);
    } finally {
      setStarting(false);
    }
  };

  if (loading && !item) {
    return (
      <TabScroll onRefresh={onRefresh}>
        <Skeleton height={44} radius="lg" />
        <Skeleton height={280} radius="xl" />
      </TabScroll>
    );
  }

  const target = today?.target?.calls || 0;
  const meta = item ? groupMeta(item.group) : null;
  const past = history.data?.history ?? [];
  const notes = past.length ? past.slice(0, 3).map((h) => ({ key: String(h.id), head: [h.label, h.by, agoText(h.at)].filter(Boolean).join(" · "), note: h.note || "" })) : item?.last ? [{ key: "last", head: [item.last.label, agoText(item.last.at)].filter(Boolean).join(" · "), note: item.last.note }] : [];

  const dock = !item ? null : waitingCall ? (
    <View style={s.dock}>
      <Button label="Tekrar ara" variant="secondary" size="lg" icon="call-outline" disabled={!item.phone} onPress={() => void call()} />
      <Button label="Sonucu yaz" size="lg" onPress={() => onOutcome(item)} style={s.flex} />
    </View>
  ) : (
    <View style={s.dock}>
      <Button label="WhatsApp" variant="secondary" size="lg" icon="logo-whatsapp" disabled={!item.whatsapp} onPress={() => setWhatsapp(true)} />
      <Button label={item.phone ? "Ara" : "Telefon yok"} size="lg" icon="call" loading={starting} disabled={!item.phone} onPress={() => void call()} style={s.flex} />
    </View>
  );

  return (
    <TabScroll onRefresh={onRefresh} dock={dock}>
      {notice}
      {today ? (
        <View style={s.progress}>
          <Text style={s.progressText} {...textScale.dense}>
            {target ? `Bugün ${today.calls} / ${target} arama` : `Bugün ${today.calls} arama`}
            {`, ${today.matches} maç`}
          </Text>
          <Text style={s.progressText} {...textScale.dense}>
            {`Sırada ${items.length}`}
          </Text>
          {target ? <GradientBar value={Math.min(1, today.calls / target)} style={s.bar} /> : null}
        </View>
      ) : items.length ? (
        <Text style={s.progressText} {...textScale.dense}>
          {`Sırada ${items.length} takım`}
        </Text>
      ) : null}
      {env.campaigns.length ? (
        <View style={s.rail}>
          <ChipGroup>
            <Chip label="Bütün sıra" selected={campaignId == null} onPress={() => onCampaign(null)} />
            {env.campaigns.map((c) => (
              <Chip key={c.id} label={c.name} selected={campaignId === c.id} onPress={() => onCampaign(c.id)} />
            ))}
          </ChipGroup>
        </View>
      ) : null}

      {callWindow && !callWindow.open ? <NoteStrip icon="moon-outline" tone="warn" text={`Arama saatleri ${callWindow.from}:00 ile ${callWindow.to}:00 arası.`} /> : null}

      {!item ? (
        <EmptyState icon="checkmark-done-outline" title={campaignId != null ? "Bu kampanyada aranacak kimse kalmadı" : later.length ? "Şimdilik sıra bitti" : "Sıra bitti"} body={later.length ? `Sonraki söz: ${later[0].name}, ${laterText(later[0].nextAt).toLocaleLowerCase("tr-TR")}.` : campaignId != null ? "Bütün sıraya dönebilirsiniz." : env.sales ? "Yeni aday ekleyebilir ya da Vitrin’den saat paylaşabilirsiniz." : "Şu an aranacak takım yok."} />
      ) : (
        <Reveal key={item.key} index={0}>
          <View style={s.card}>
            <View style={s.head}>
              {item.logo ? <TeamLogo logo={item.logo} name={item.name} size={52} /> : <IconTile icon={item.kind === "team" ? "shield-outline" : "person-add-outline"} tone={item.kind === "team" ? "violet" : "cyan"} size={52} />}
              <View style={s.flex}>
                <Text style={s.name} numberOfLines={2} {...textScale.dense}>
                  {item.name}
                </Text>
                <Text style={s.sub} numberOfLines={1} {...textScale.dense}>
                  {[item.contactName || (item.kind === "prospect" ? "Yetkili adı yok" : "Yetkili kayıtlı değil"), item.district].filter(Boolean).join(" · ")}
                </Text>
              </View>
              <Touchable feedback="icon" onPress={() => setMenu(true)} style={s.more} accessibilityRole="button" accessibilityLabel="Diğer işlemler">
                <Ionicons name="ellipsis-horizontal" size={22} color={colors.textSecondary} />
              </Touchable>
            </View>

            <View style={s.badges}>
              <Badge label={waitingCall ? "Sonuç bekliyor" : meta!.label} tone={waitingCall ? "warn" : meta!.tone} />
              {item.kind === "prospect" && (waitingCall || item.group !== "prospect") ? <Badge label="Aday" tone="info" /> : null}
              {item.campaignName ? <Badge label={item.campaignName} tone="accent" /> : null}
              {item.attempts > 1 ? <Badge label={`${item.attempts} deneme`} tone="neutral" /> : null}
            </View>

            {item.reason && item.reason !== item.campaignName ? (
              <Text style={s.reason} {...textScale.long}>
                {item.reason}
              </Text>
            ) : null}
            {history.data?.do_not_call_elsewhere ? <NoteStrip icon="ban-outline" tone="danger" text="Bu numara için başka bir ilde aranmasın denmiş." /> : null}
            {item.claimedBy ? <NoteStrip icon="call-outline" tone="warn" text={`${item.claimedBy} şu an arıyor.`} /> : null}
            {item.slot ? (
              <Text style={s.text} {...textScale.long}>
                {`İstediği saat: ${slotText(item.slot)}`}
              </Text>
            ) : null}
            {item.note ? (
              <Text style={s.text} {...textScale.long}>
                {item.note}
              </Text>
            ) : null}

            {notes.length ? (
              <View style={s.history}>
                <Text style={s.historyHead} {...textScale.dense}>
                  Son görüşmeler
                </Text>
                {notes.map((n) => (
                  <View key={n.key}>
                    <Text style={s.historyMeta} {...textScale.dense}>
                      {n.head}
                    </Text>
                    {n.note ? (
                      <Text style={s.text} numberOfLines={3} {...textScale.long}>
                        {n.note}
                      </Text>
                    ) : null}
                  </View>
                ))}
              </View>
            ) : (
              <Text style={s.historyMeta} {...textScale.dense}>
                Daha önce görüşme kaydı yok.
              </Text>
            )}
            <Button fullWidth label="Konuşma kartı" variant="secondary" icon="chatbox-ellipses-outline" onPress={() => setTalkOpen(true)} />
          </View>
        </Reveal>
      )}

      {items.length > 1 && !waitingCall ? (
        <Text style={s.next} numberOfLines={1} {...textScale.dense}>
          {`Sonraki: ${items[1].name}`}
        </Text>
      ) : null}

      {later.length ? (
        <Touchable feedback="icon" onPress={() => setLaterOpen(true)} style={s.later} accessibilityRole="button" accessibilityLabel={`Bugün ileride aranacak ${later.length} kayıt`}>
          <Text style={s.laterText} {...textScale.dense}>
            {`Bugün ileride aranacak: ${later.length}`}
          </Text>
        </Touchable>
      ) : null}

      <OptionSheet<string>
        visible={laterOpen}
        onClose={() => setLaterOpen(false)}
        title="Bugün ileride aranacaklar"
        searchable={false}
        options={later.map((x) => ({ value: x.key, label: x.name, hint: laterText(x.nextAt) }))}
        onSelect={(value) => {
          const picked = later.find((x) => x.key === value);
          if (picked) onPick(picked);
        }}
      />
      <TalkSheet item={item} env={env} visible={talkOpen} onClose={() => setTalkOpen(false)} />
      <WhatsAppSheet
        item={item}
        env={env}
        visible={whatsapp}
        onClose={() => setWhatsapp(false)}
        onSend={(text) => {
          setWhatsapp(false);
          if (item) void open(`https://wa.me/${waNumber(item.whatsapp)}${text ? `?text=${encodeURIComponent(text)}` : ""}`, "WhatsApp açılamadı.");
        }}
      />
      <ActionSheet
        visible={menu}
        onClose={() => setMenu(false)}
        title={item?.name}
        actions={[
          { label: "Sonuç yaz", hint: "Başka telefondan aradıysanız ya da mesajlaştıysanız", icon: "create-outline", hidden: !env.canManage, onPress: () => item && onOutcome(item) },
          { label: "Sonraya bırak", hint: "Bu sırada en sona geçer", icon: "play-skip-forward-outline", hidden: items.length < 2 || Boolean(waitingCall), onPress: () => item && onSkip(item) },
          { label: "Numarayı kopyala", icon: "copy-outline", hidden: !item?.phone, onPress: () => item && void contact.copy(item.phone, "Numara kopyalandı.") },
        ]}
      />
    </TabScroll>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  progress: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: space.xs },
  progressText: { ...type.label, color: colors.textSecondary },
  bar: { width: "100%" },
  card: { gap: space.md, padding: space.lg, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1, ...elevate(1) },
  head: { flexDirection: "row", alignItems: "center", gap: space.md },
  name: { ...type.h2, color: colors.textPrimary },
  sub: { ...type.body, color: colors.textSecondary },
  more: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  reason: { ...type.h4, color: colors.textPrimary },
  text: { ...type.body, color: colors.textSecondary },
  history: { gap: space.sm, paddingTop: space.md, borderTopWidth: hairline, borderTopColor: colors.separator },
  historyHead: { ...type.label, color: colors.textPrimary },
  historyMeta: { ...type.caption, color: colors.textTertiary },
  next: { ...type.bodySm, color: colors.textTertiary, textAlign: "center" },
  rail: { marginHorizontal: -layout.screenPadding, marginVertical: -space.xs },
  later: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  laterText: { ...type.label, color: colors.brandAccent },
  dock: { flexDirection: "row", gap: space.sm },
});
