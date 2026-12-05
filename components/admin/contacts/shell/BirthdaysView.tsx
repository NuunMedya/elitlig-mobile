/**
 * DOĞUM GÜNLERİ — kişisel kartlardaki doğum günlerinden önümüzdeki 60 gün
 * (web "Doğum günleri" bölümü). Gruplar: Bugün · Bu hafta · Bu ay · Sonra.
 * Satırda tek dokunuşla WhatsApp / ara; kartı kaydır: WhatsApp ile kutla.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import React, { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";

import { SwipeRow } from "@/components/admin/tools/SwipeRow";
import { Avatar, Badge, EmptyState, Reveal, Touchable } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import type { PersonalContact } from "@/lib/api/admin/contacts";
import { colors, hairline, radius, space, textScale, type, upperTR } from "@/theme";

import { ContactButtons } from "../ContactButtons";
import { formatBirthday, upcomingBirthdays, type UpcomingBirthday } from "../contactCore";
import { contactToPerson, whoOf } from "../person";
import type { ContactActions } from "../useContactActions";

const APP = TOOL_APPS.rehber;

const GROUPS: { key: string; label: string; test: (d: number) => boolean }[] = [
  { key: "today", label: "Bugün", test: (d) => d === 0 },
  { key: "week", label: "Bu hafta", test: (d) => d > 0 && d <= 7 },
  { key: "month", label: "Bu ay", test: (d) => d > 7 && d <= 30 },
  { key: "later", label: "Sonra", test: (d) => d > 30 },
];

export function BirthdaysView({ contacts, actions, onCreate, bottomInset }: { contacts: PersonalContact[]; actions: ContactActions; onCreate: () => void; bottomInset: number }) {
  const router = useRouter();
  const list = useMemo(() => upcomingBirthdays(contacts, 60), [contacts]);
  const withDate = contacts.filter((c) => c.birthday).length;

  if (!list.length) {
    return (
      <EmptyState
        variant="inline"
        icon="gift-outline"
        title={withDate ? "60 gün içinde doğum günü yok" : "Doğum günü kayıtlı değil"}
        body={withDate ? "Yaklaşan doğum günleri burada listelenir." : "Kişi kartına doğum günü ekle; yaklaştığında Rehber özetinde hatırlatılır."}
        action={{ label: "Yeni kişi", onPress: onCreate }}
      />
    );
  }

  return (
    <>
      {GROUPS.map((g) => {
        const rows = list.filter((b) => g.test(b.inDays));
        if (!rows.length) return null;
        return (
          <View key={g.key} style={styles.group}>
            <Text style={styles.overline} {...textScale.badge}>
              {upperTR(g.label)} · {rows.length}
            </Text>
            {rows.map((b, i) => (
              <Reveal key={b.contact.id} index={i}>
                <BirthdayRow b={b} actions={actions} onPress={() => router.push(contactToPerson(b.contact).route as never)} />
              </Reveal>
            ))}
          </View>
        );
      })}
      <View style={{ height: bottomInset }} />
    </>
  );
}

function BirthdayRow({ b, actions, onPress }: { b: UpcomingBirthday; actions: ContactActions; onPress: () => void }) {
  const p = contactToPerson(b.contact);
  const who = whoOf(p);
  const body = (
    <Touchable feedback="card" onPress={onPress} style={styles.row} accessibilityRole="button" accessibilityLabel={`${p.name}, ${formatBirthday(b.contact.birthday)}, ${b.inDays === 0 ? "bugün" : `${b.inDays} gün sonra`}`}>
      <Avatar name={p.name} size={44} />
      <View style={styles.flex}>
        <Text style={styles.name} numberOfLines={1} {...textScale.dense}>
          {p.name}
        </Text>
        <Text style={styles.sub} numberOfLines={1} {...textScale.dense}>
          {formatBirthday(b.contact.birthday)}
          {b.age ? ` · ${b.age} yaşına giriyor` : ""}
        </Text>
        <View style={styles.tags}>
          <Badge label={b.inDays === 0 ? "Bugün" : b.inDays === 1 ? "Yarın" : `${b.inDays} gün`} tone={b.inDays <= 7 ? "brand" : "neutral"} icon="gift-outline" size="xs" />
        </View>
      </View>
      {p.phone ? <ContactButtons name={p.name} phone={p.phone} actions={actions} only={["wa", "tel"]} who={who} /> : <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />}
    </Touchable>
  );
  if (!p.phone) return body;
  const phone = p.phone;
  return (
    <SwipeRow rounded right={{ label: "Kutla", icon: "logo-whatsapp", color: colors.win, onTrigger: () => void actions.whatsapp(phone, who) }}>
      {body}
    </SwipeRow>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  group: { gap: space.sm },
  overline: { ...type.overline, color: APP.accent, marginTop: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, minHeight: 68, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  name: { ...type.h4, color: colors.textPrimary },
  sub: { ...type.bodySm, color: colors.textSecondary },
  tags: { flexDirection: "row", marginTop: space.xxs },
});
