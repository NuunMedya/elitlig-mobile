/**
 * TOPLU İŞLEM ÇUBUĞU + eylemleri — satıra basılı tutunca açılır, alt çubuğun
 * yerini alır (Projeler BulkBar ile aynı dil). Seçim kişi / üye / takım
 * karışık olabilir; eylemler her kaynaktan çalışır:
 *   Mesaj   : uygulama içi grup sohbeti (hesabı olanlar), toplu SMS, toplu e-posta
 *   Favori  : seçilenleri favorilere ekler (üyeler için kişisel kart açılır)
 *   Kitle   : seçilenleri bir hedef kitleye ekler
 *   CSV / vCard / Telefonları kopyala
 *   Sil     : yalnız kişisel kartlar (onaylı)
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQueryClient } from "@tanstack/react-query";
import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ActionSheet, OptionSheet, confirmAction } from "@/components/admin";
import { Touchable, useToast } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { createContact, deleteContact, setAudienceMembers, updateContact, type Audience } from "@/lib/api/admin/contacts";
import { colors, haptics, hairline, radius, space, textScale, type } from "@/theme";

import { exportRows, personToExport, type ExportKind } from "../exports";
import type { ContactActions } from "../useContactActions";
import type { Selection } from "./useSelection";

const APP = TOOL_APPS.rehber;
type IconName = keyof typeof Ionicons.glyphMap;

interface BulkAction {
  key: string;
  icon: IconName;
  label: string;
  onPress: () => void;
  primary?: boolean;
  danger?: boolean;
}

export function BulkBar({ count, busy, onClose, onAll, allLabel, actions }: { count: number; busy?: boolean; onClose: () => void; onAll: () => void; allLabel: string; actions: BulkAction[] }) {
  const insets = useSafeAreaInsets();
  const off = Boolean(busy) || count === 0;
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space.sm) }]} accessibilityLiveRegion="polite">
      <View style={styles.head}>
        <Touchable feedback="icon" haptic="light" onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Seçimi bitir">
          <Ionicons name="close" size={20} color={colors.textPrimary} />
        </Touchable>
        <Text style={styles.count} {...textScale.dense}>
          {count ? `${count} seçili` : "Kayıt seç"}
        </Text>
        <View style={styles.flex} />
        <Touchable feedback="chip" onPress={onAll} accessibilityRole="button" style={styles.allBtn}>
          <Text style={styles.link} {...textScale.dense}>
            {allLabel}
          </Text>
        </Touchable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.actions}>
        {actions.map((a) => (
          <Touchable
            key={a.key}
            feedback="chip"
            haptic={a.primary ? "success" : a.danger ? "warning" : "selection"}
            onPress={a.onPress}
            disabled={off}
            style={[styles.act, a.primary ? { backgroundColor: APP.accent, borderColor: APP.accent } : null, off ? styles.off : null]}
            accessibilityRole="button"
            accessibilityLabel={a.label}
          >
            <Ionicons name={a.icon} size={18} color={a.primary ? APP.onAccent : a.danger ? colors.danger : APP.accent} />
            <Text style={[styles.actText, a.primary ? { color: APP.onAccent } : a.danger ? { color: colors.danger } : null]} {...textScale.badge}>
              {a.label}
            </Text>
          </Touchable>
        ))}
      </ScrollView>
    </View>
  );
}

/** Seçim çubuğu ve ona bağlı sayfalar; ekran `bar` ve `sheets`i render eder. */
export function useBulkActions({
  selection,
  actions,
  audiences,
  onAll,
  allLabel = "Tümünü seç",
}: {
  selection: Selection;
  actions: ContactActions;
  audiences: Audience[];
  onAll: () => void;
  allLabel?: string;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [msgOpen, setMsgOpen] = useState(false);
  const [audOpen, setAudOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const people = selection.people;

  const phones = [...new Set(people.map((p) => p.phone).filter(Boolean))] as string[];
  const emails = [...new Set(people.map((p) => p.email).filter(Boolean))] as string[];
  const accounts = [...new Set(people.map((p) => p.userId).filter((x): x is number => x != null))];
  const cards = people.filter((p) => p.contact);

  const run = async (job: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await job();
      haptics.success();
      toast.show({ message: ok, tone: "success" });
      void queryClient.invalidateQueries({ queryKey: ["admin", "contacts"] });
      selection.clear();
    } catch (error) {
      toast.show({ message: errorText(error, "İşlem tamamlanamadı."), tone: "danger" });
    } finally {
      setBusy(false);
    }
  };

  const favorite = () =>
    void run(async () => {
      for (const p of people) {
        if (p.favorite) continue;
        if (p.contact) await updateContact(p.contact.id, { favorite: true });
        else if (p.member) await createContact({ name: p.member.name, member_user_id: p.member.id, favorite: true });
        else if (p.userId) await createContact({ name: p.name, member_user_id: p.userId, favorite: true });
      }
    }, `${people.length} kişi favorilere eklendi.`);

  const remove = async () => {
    if (!cards.length) {
      toast.show({ message: "Seçimde silinebilecek kişisel kart yok.", tone: "warn" });
      return;
    }
    const ok = await confirmAction({ title: "Kartlar silinsin mi?", message: `${cards.length} kişisel kart silinecek. Üyeler ve takımlar rehberde kalır.`, confirmLabel: "Sil", destructive: true });
    if (ok) void run(async () => { for (const p of cards) await deleteContact(p.contact!.id); }, `${cards.length} kart silindi.`);
  };

  const addToAudience = (id: string | number | null) => {
    if (id == null) return;
    const contactIds = cards.filter((p) => !p.contact?.member_user_id).map((p) => p.contact!.id);
    const linked = cards.filter((p) => p.contact?.member_user_id).map((p) => p.contact!.id);
    const memberIds = people.filter((p) => p.member && !p.contact).map((p) => p.member!.id);
    void run(() => setAudienceMembers(id, { add: { contact_ids: [...contactIds, ...linked], member_user_ids: memberIds } }), "Kitleye eklendi.");
  };

  const bar = selection.active ? (
    <BulkBar
      count={selection.size}
      busy={busy}
      onClose={selection.clear}
      onAll={onAll}
      allLabel={allLabel}
      actions={[
        { key: "msg", icon: "paper-plane-outline", label: "Toplu mesaj", primary: true, onPress: () => setMsgOpen(true) },
        { key: "fav", icon: "star-outline", label: "Favori", onPress: favorite },
        { key: "aud", icon: "radio-outline", label: "Kitleye ekle", onPress: () => setAudOpen(true) },
        { key: "csv", icon: "document-text-outline", label: "CSV / vCard", onPress: () => setExportOpen(true) },
        { key: "del", icon: "trash-outline", label: "Sil", danger: true, onPress: () => void remove() },
      ]}
    />
  ) : null;

  const doExport = (kind: ExportKind) => void exportRows(kind, people.map(personToExport), "rehber-secim", actions);

  const sheets = (
    <>
      <ActionSheet
        visible={msgOpen}
        onClose={() => setMsgOpen(false)}
        title={`${selection.size} kişiye mesaj`}
        actions={[
          { label: "Uygulama içi grup sohbeti", icon: "people-outline", hint: `${accounts.length} hesap`, disabled: accounts.length < 1, onPress: () => void actions.group(`Rehber · ${selection.size} kişi`, accounts) },
          { label: "Toplu SMS", icon: "chatbox-ellipses-outline", hint: `${phones.length} telefon`, disabled: !phones.length, onPress: () => void actions.smsMany(phones) },
          { label: "Toplu e-posta", icon: "mail-outline", hint: `${emails.length} adres, gizli kopya`, disabled: !emails.length, onPress: () => void actions.emailMany(emails) },
          { label: "Telefonları kopyala", icon: "call-outline", hint: "WhatsApp listesi için", disabled: !phones.length, onPress: () => doExport("phones") },
        ]}
      />
      <ActionSheet
        visible={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Seçimi dışa aktar"
        actions={[
          { label: "CSV olarak paylaş", icon: "document-text-outline", hint: "Excel ile açılır", onPress: () => doExport("csv") },
          { label: "Telefon rehberi (vCard)", icon: "id-card-outline", onPress: () => doExport("vcf") },
          { label: "E-postaları kopyala", icon: "mail-outline", disabled: !emails.length, onPress: () => doExport("emails") },
        ]}
      />
      <OptionSheet<string | number>
        visible={audOpen}
        onClose={() => setAudOpen(false)}
        title="Hangi kitleye eklensin?"
        options={audiences.filter((a) => !a.system).map((a) => ({ value: a.id, label: a.name, hint: `${a.count} kişi` }))}
        value={null}
        onSelect={(v) => {
          setAudOpen(false);
          addToAudience(v as string | number | null);
        }}
      />
    </>
  );

  return { bar, sheets };
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: { backgroundColor: colors.surface1, borderTopWidth: hairline, borderTopColor: colors.border, paddingTop: space.sm, gap: space.sm },
  head: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.md },
  close: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  count: { ...type.h3, color: colors.textPrimary },
  allBtn: { minHeight: 44, justifyContent: "center", paddingHorizontal: space.sm },
  link: { ...type.label, color: APP.accent },
  actions: { flexDirection: "row", gap: space.sm, paddingHorizontal: space.md },
  act: { flexDirection: "row", alignItems: "center", gap: space.xs, minHeight: 44, paddingHorizontal: space.md, borderRadius: radius.pill, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface2 },
  actText: { ...type.labelSm, color: colors.textPrimary },
  off: { opacity: 0.4 },
});
