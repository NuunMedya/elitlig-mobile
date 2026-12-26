/**
 * KATILIM ADIMLARI — bir biletin çekilişe dahil olması için: ana hesabı takip,
 * ilin hesabını takip, bileti hikâyede paylaşma.
 *
 * Instagram takip ve hikâye bilgisini uygulamalara vermez. Bu yüzden her adım
 * iki dokunuştur: önce Instagram / paylaşım sayfası açılır, dönünce üye
 * yaptığını onaylar.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { Touchable, withAlpha } from "@/components/ui";
import type { InstagramAccount, NewYearTicket } from "@/lib/api/newYear";
import { openInstagram } from "@/lib/links";
import { dark as P, fonts, hairline, layout, radius, space, textScale, type } from "@/theme";

export type StepKey = "main" | "city" | "share";

export function TicketSteps({
  ticket,
  locked,
  busy,
  onConfirmFollow,
  onShare,
  onConfirmShare,
}: {
  ticket: NewYearTicket;
  /** Kampanya kapandı: adımlar yalnız okunur. */
  locked: boolean;
  busy: StepKey | null;
  onConfirmFollow: (account: InstagramAccount, step: StepKey) => void;
  /** Paylaşım sayfası açıldıysa true. */
  onShare: () => Promise<boolean>;
  onConfirmShare: () => void;
}) {
  /** Bu oturumda açılan adımlar: düğme "yaptım" onayına döner. */
  const [opened, setOpened] = useState<Partial<Record<StepKey, boolean>>>({});
  const mark = (key: StepKey) => setOpened((current) => ({ ...current, [key]: true }));

  const follow = (account: InstagramAccount, key: StepKey) => {
    if (opened[key]) return onConfirmFollow(account, key);
    void openInstagram(account.url);
    mark(key);
  };
  const share = async () => {
    if (await onShare()) mark("share");
  };

  const followsDone = ticket.followedMain && (!ticket.cityAccount || ticket.followedCity);
  const tags = [ticket.mainAccount, ticket.cityAccount].flatMap((account) => (account ? [`@${account.handle}`] : []));
  const accounts: { key: StepKey; account: InstagramAccount; done: boolean }[] = [{ key: "main", account: ticket.mainAccount, done: ticket.followedMain }];
  if (ticket.cityAccount) accounts.push({ key: "city", account: ticket.cityAccount, done: ticket.followedCity });

  return (
    <View style={styles.list}>
      {accounts.map(({ key, account, done }, index) => (
        <Step
          key={key}
          index={index + 1}
          title={`@${account.handle}`}
          hint={key === "main" ? "Elitlig ana hesabını takip et" : `${ticket.cityName ?? "İlinin"} hesabını takip et`}
          done={done}
          action={locked ? null : opened[key] ? "Takip ettim" : "Takip et"}
          strong={Boolean(opened[key])}
          loading={busy === key}
          onPress={() => follow(account, key)}
        />
      ))}
      <Step
        index={accounts.length + 1}
        title="Biletini hikâyende paylaş"
        hint={`${tags.join(" ve ")} ${tags.length > 1 ? "hesaplarını" : "hesabını"} etiketle`}
        done={ticket.shared}
        action={locked ? null : opened.share ? "Paylaştım" : "Paylaş"}
        strong={followsDone}
        disabled={!followsDone}
        loading={busy === "share"}
        onPress={() => (opened.share ? onConfirmShare() : void share())}
      />
      {opened.share || ticket.shared ? (
        <Touchable feedback="button" onPress={() => void share()} style={styles.again} accessibilityRole="button">
          <Ionicons name="share-social" size={15} color={P.adminAccent} />
          <Text style={styles.againText} {...textScale.dense}>
            Bilet görselini tekrar aç
          </Text>
        </Touchable>
      ) : null}
    </View>
  );
}

function Step({
  index,
  title,
  hint,
  done,
  action,
  strong,
  disabled = false,
  loading,
  onPress,
}: {
  index: number;
  title: string;
  hint: string;
  done: boolean;
  action: string | null;
  strong: boolean;
  disabled?: boolean;
  loading: boolean;
  onPress: () => void;
}) {
  return (
    <View style={styles.step}>
      <View style={[styles.mark, done ? styles.markDone : null]}>
        {done ? <Ionicons name="checkmark" size={16} color={P.bg} /> : <Text style={styles.markText}>{index}</Text>}
      </View>
      <View style={styles.stepBody}>
        <Text style={styles.stepTitle} numberOfLines={1} {...textScale.dense}>
          {title}
        </Text>
        <Text style={styles.stepHint} numberOfLines={2} {...textScale.dense}>
          {hint}
        </Text>
      </View>
      {!done && action ? (
        <Touchable
          feedback="button"
          haptic="light"
          onPress={onPress}
          disabled={disabled || loading}
          style={[styles.action, strong ? styles.actionStrong : null, disabled ? styles.actionDisabled : null]}
          accessibilityRole="button"
          accessibilityLabel={`${action}: ${title}`}
          accessibilityState={{ disabled: disabled || loading }}
        >
          {loading ? (
            <ActivityIndicator size="small" color={strong ? P.adminAccentInk : P.onDark} />
          ) : (
            <Text style={[styles.actionText, strong ? styles.actionTextStrong : null]} numberOfLines={1} {...textScale.dense}>
              {action}
            </Text>
          )}
        </Touchable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.xs },
  step: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 56 },
  mark: { width: 28, height: 28, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", borderWidth: hairline, borderColor: withAlpha(P.adminAccent, 0.6) },
  markDone: { backgroundColor: P.win, borderColor: P.win },
  markText: { ...type.numSmStrong, color: P.adminAccent },
  stepBody: { flex: 1, minWidth: 0 },
  stepTitle: { ...type.h3, color: P.onDark },
  stepHint: { ...type.bodySm, color: P.textSecondary },
  action: { minWidth: 96, minHeight: layout.minTouch, paddingHorizontal: space.md, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: P.inkPill, borderWidth: hairline, borderColor: P.inkPillBorder },
  actionStrong: { backgroundColor: P.adminAccent, borderColor: P.adminAccent },
  actionDisabled: { opacity: 0.45 },
  actionText: { ...type.label, fontFamily: fonts.heading, color: P.onDark },
  actionTextStrong: { color: P.adminAccentInk },
  again: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.s, minHeight: layout.minTouch },
  againText: { ...type.label, color: P.adminAccent },
});
