/**
 * PROFİL PARÇALARI — üye kartı, kişi kartı ve takım kartının ortak başlığı ve
 * panelleri: koyu profil sahnesi (avatar, ad, haplar), tek dokunuşla Ara ·
 * WhatsApp · Mesaj · Not döşemeleri, ikincil işlemler (SMS, e-posta, kopyala,
 * vCard) ve "Son görüşmeler" zaman çizelgesi (cihazdaki görüşme günlüğü).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { Linking, StyleSheet, Text, View } from "react-native";

import { Panel } from "@/components/admin";
import { Aurora, Avatar, Touchable } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { prettyPhone } from "@/lib/api/admin/contacts";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { entriesFor, useCallLog, type LogEntry, type LogWho } from "../callLog";
import type { ContactActions, NoteTarget } from "../useContactActions";
import { Timeline } from "./Timeline";

const APP = TOOL_APPS.rehber;
type IconName = keyof typeof Ionicons.glyphMap;

export function ProfileHero({ name, subtitle, image, ring, badges, children }: { name: string; subtitle?: string | null; image?: React.ReactNode; ring?: boolean; badges?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <View style={styles.stage}>
      <LinearGradient colors={colors.gradientAdminStage} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <Aurora variant="stage" />
      {image ?? <Avatar name={name} size={84} ring={ring ? "brand" : "none"} />}
      <Text style={styles.name} accessibilityRole="header" {...textScale.dense}>
        {name}
      </Text>
      {subtitle ? (
        <Text style={styles.subtitle} numberOfLines={2} {...textScale.dense}>
          {subtitle}
        </Text>
      ) : null}
      {badges ? <View style={styles.badges}>{badges}</View> : null}
      {children}
    </View>
  );
}

interface Tile {
  key: string;
  icon: IconName;
  label: string;
  onPress: () => void;
  tone: "call" | "wa" | "brand" | "note" | "plain";
  busy?: boolean;
}

/** Ara · WhatsApp · Mesaj · Not büyük döşemeleri; altında SMS / e-posta / kopyala / ek eylemler. */
export function ActionTiles({
  name,
  phone,
  email,
  userId,
  staff,
  who,
  actions,
  extra,
}: {
  name: string;
  phone?: string | null;
  email?: string | null;
  userId?: number | null;
  staff?: boolean;
  who: LogWho;
  actions: ContactActions;
  /** Ek ikincil eylemler (vCard gibi). */
  extra?: { key: string; icon: IconName; label: string; onPress: () => void }[];
}) {
  const main: Tile[] = [
    { key: "tel", icon: "call", label: "Ara", tone: "call", onPress: () => phone && void actions.call(phone, who) },
    { key: "wa", icon: "logo-whatsapp", label: "WhatsApp", tone: "wa", onPress: () => phone && void actions.whatsapp(phone, who) },
    { key: "chat", icon: "paper-plane-outline", label: "Mesaj", tone: "brand", busy: actions.busy === `msg-${userId}`, onPress: () => userId && void actions.message(userId, staff, who) },
    { key: "note", icon: "create-outline", label: "Not", tone: "note", onPress: () => actions.note(who) },
  ];
  const enabled: Record<string, boolean> = { tel: Boolean(phone), wa: Boolean(phone), chat: Boolean(userId), note: true };
  const second: { key: string; icon: IconName; label: string; onPress: () => void }[] = [
    ...(phone ? [{ key: "sms", icon: "chatbox-ellipses-outline" as IconName, label: "SMS", onPress: () => void actions.sms(phone, who) }] : []),
    ...(email ? [{ key: "mail", icon: "mail-outline" as IconName, label: "E-posta", onPress: () => void actions.email(email, who) }] : []),
    ...(phone || email ? [{ key: "copy", icon: "copy-outline" as IconName, label: "Kopyala", onPress: () => void actions.copy([phone ? prettyPhone(phone) : null, email].filter(Boolean).join("\n"), "İletişim bilgisi kopyalandı.") }] : []),
    ...(extra ?? []),
  ];
  return (
    <View style={styles.tilesWrap}>
      <View style={styles.tiles}>
        {main.map((t) => {
          const on = enabled[t.key];
          const fg = t.tone === "call" ? colors.textOnBrand : t.tone === "wa" ? colors.win : t.tone === "brand" ? colors.brandAccent : colors.warn;
          const bg = t.tone === "call" ? colors.brand : t.tone === "wa" ? colors.winDim : t.tone === "brand" ? colors.brandDim : colors.warnDim;
          return (
            <Touchable
              key={t.key}
              feedback="card"
              haptic={on ? "light" : "none"}
              disabled={!on || t.busy}
              onPress={t.onPress}
              style={[styles.tile, { backgroundColor: bg }, !on ? styles.tileOff : null]}
              accessibilityRole="button"
              accessibilityState={{ disabled: !on }}
              accessibilityLabel={`${name}: ${t.label}${on ? "" : " (yok)"}`}
            >
              <Ionicons name={t.icon} size={24} color={fg} />
              <Text style={[styles.tileLabel, { color: fg }]} numberOfLines={1} {...textScale.badge}>
                {t.label}
              </Text>
            </Touchable>
          );
        })}
      </View>
      {second.length ? (
        <View style={styles.second}>
          {second.map((s) => (
            <Touchable key={s.key} feedback="chip" onPress={s.onPress} style={styles.chip} accessibilityRole="button" accessibilityLabel={`${name}: ${s.label}`}>
              <Ionicons name={s.icon} size={16} color={colors.onDark} />
              <Text style={styles.chipText} {...textScale.badge}>
                {s.label}
              </Text>
            </Touchable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Son görüşmeler zaman çizelgesi paneli. */
export function TimelinePanel({ logKey, who, openNote, title = "Son görüşmeler" }: { logKey: string; who: LogWho; openNote: (t: NoteTarget) => void; title?: string }) {
  const log = useCallLog();
  const list = entriesFor(log, logKey);
  return (
    <Panel title={title} action={{ label: "Not ekle", onPress: () => openNote({ who }) }}>
      {list.length ? (
        <Timeline entries={list.slice(0, 20)} onPress={(e: LogEntry) => openNote({ who, entry: e })} />
      ) : (
        <Text style={styles.empty} {...textScale.long}>
          Henüz görüşme yok. Ara ya da WhatsApp düğmesine bastığında kayıt buraya düşer; görüşme notu ve geri arama günü ekleyebilirsin.
        </Text>
      )}
    </Panel>
  );
}

/** Etiket solda, değer sağda; dokunulabilir satırlarda 44 px yükseklik ve ortalı hizalama. */
function FactRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel} {...textScale.dense}>
        {label}
      </Text>
      {children}
    </View>
  );
}

/** Kopyalanabilir bilgi satırı (dokun: kopyala). */
export function CopyLine({ label, value, onCopy }: { label: string; value: string; onCopy: () => void }) {
  return (
    <FactRow label={label}>
      <Touchable onPress={onCopy} style={styles.copyLine} accessibilityLabel={`${label} kopyala`} feedback="none">
        <Text style={styles.copyValue} selectable {...textScale.dense}>
          {value}
        </Text>
        <Ionicons name="copy-outline" size={14} color={colors.textTertiary} />
      </Touchable>
    </FactRow>
  );
}

/** Telefon satırı: numaraya dokun = ara; yanında WhatsApp ve kopyala. */
export function PhoneLine({ label, value, who, actions }: { label: string; value: string; who: LogWho; actions: ContactActions }) {
  return (
    <FactRow label={label}>
      <View style={styles.phoneRow}>
        <Touchable onPress={() => void actions.call(value, who)} style={styles.phoneMain} accessibilityRole="button" accessibilityLabel={`${label} ${prettyPhone(value)} ara`} feedback="none">
          <Text style={styles.phoneValue} {...textScale.dense}>
            {prettyPhone(value)}
          </Text>
        </Touchable>
        <Touchable onPress={() => void actions.whatsapp(value, who)} style={styles.miniBtn} accessibilityRole="button" accessibilityLabel={`${prettyPhone(value)} WhatsApp`}>
          <Ionicons name="logo-whatsapp" size={18} color={colors.win} />
        </Touchable>
        <Touchable onPress={() => void actions.copy(value, "Telefon kopyalandı.")} style={styles.miniBtn} accessibilityRole="button" accessibilityLabel={`${prettyPhone(value)} kopyala`}>
          <Ionicons name="copy-outline" size={16} color={colors.textTertiary} />
        </Touchable>
      </View>
    </FactRow>
  );
}

/** Dış bağlantı satırı (web, harita, sosyal hesap). */
export function LinkLine({ label, value, url, icon }: { label: string; value: string; url: string; icon?: IconName }) {
  return (
    <FactRow label={label}>
      <Touchable onPress={() => void Linking.openURL(url).catch(() => undefined)} style={styles.copyLine} accessibilityRole="link" accessibilityLabel={`${label}: ${value}`} feedback="none">
        {icon ? <Ionicons name={icon} size={14} color={APP.accent} /> : null}
        <Text style={[styles.copyValue, { color: APP.accent }]} numberOfLines={2} {...textScale.dense}>
          {value}
        </Text>
      </Touchable>
    </FactRow>
  );
}

const styles = StyleSheet.create({
  stage: { alignItems: "center", gap: space.sm, padding: space.lg, borderRadius: radius.xxl, overflow: "hidden", backgroundColor: colors.adminBar, borderWidth: hairline, borderColor: colors.inkTileBorder },
  name: { ...type.display, color: colors.onDark, textAlign: "center" },
  subtitle: { ...type.bodySm, color: colors.onDarkMuted, textAlign: "center" },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: space.xs, justifyContent: "center" },
  tilesWrap: { alignSelf: "stretch", gap: space.sm, marginTop: space.sm },
  tiles: { flexDirection: "row", gap: space.sm },
  tile: { flex: 1, minHeight: 68, alignItems: "center", justifyContent: "center", gap: space.xs, borderRadius: radius.lg },
  tileOff: { opacity: 0.35 },
  tileLabel: { ...type.labelXs },
  second: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: space.sm },
  chip: { flexDirection: "row", alignItems: "center", gap: space.xs, minHeight: 44, paddingHorizontal: space.md, borderRadius: radius.pill, backgroundColor: colors.inkTile, borderWidth: hairline, borderColor: colors.inkTileBorder },
  chipText: { ...type.labelSm, color: colors.onDark },
  fact: { flexDirection: "row", alignItems: "center", gap: space.md },
  factLabel: { ...type.bodySm, color: colors.textTertiary, width: "38%" },
  empty: { ...type.bodySm, color: colors.textTertiary },
  copyLine: { flex: 1, flexDirection: "row", alignItems: "center", gap: space.xs, minHeight: 44 },
  copyValue: { ...type.bodySm, fontFamily: type.label.fontFamily, color: colors.textPrimary, flexShrink: 1 },
  phoneRow: { flex: 1, flexDirection: "row", alignItems: "center", gap: space.xs },
  phoneMain: { flex: 1, minHeight: 44, justifyContent: "center" },
  phoneValue: { ...type.bodySm, fontFamily: type.label.fontFamily, color: colors.textPrimary },
  miniBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
