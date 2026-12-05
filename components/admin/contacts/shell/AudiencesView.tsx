/**
 * KİTLELER — hedef kitleler (Sponsorlar, Hakemler, Basın…): web "Hedef
 * kitleler" bölümünün karşılığı. En üstte Elitlig sistem kitlesi (üye rehberi;
 * Üyeler sekmesini açar), altında kullanıcının kitleleri: kartta kişi sayısı,
 * telefonlu / e-postalı oranı. Dokununca Kişilerim bu kitleye süzülür; basılı
 * tut ya da ⋯ ile: düzenle, telefonları / e-postaları kopyala, toplu SMS,
 * toplu e-posta, sil. Kitle kişileri silmez; yalnız bağlantıyı kaldırır.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { ActionSheet, FormSheet, confirmAction, useAdminMutation, type FieldDef, type SheetAction } from "@/components/admin";
import { GrowBar } from "@/components/admin/tools/charts/MiniTrend";
import { Button, EmptyState, ErrorState, Reveal, SkeletonCard, Touchable, useToast } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { audienceRecipients, createAudience, deleteAudience, listAudiences, prettyPhone, updateAudience, type Audience } from "@/lib/api/admin/contacts";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import type { ContactActions } from "../useContactActions";

const APP = TOOL_APPS.rehber;
export const SYSTEM_AUDIENCE = "elitlig";

export const audiencesKey = ["admin", "contacts", "audiences"] as const;

export function AudienceFormSheet({ visible, audience, onClose }: { visible: boolean; audience: Audience | null; onClose: () => void }) {
  const fields: FieldDef[] = [
    { key: "name", label: "Kitle adı", kind: "text", required: true, maxLength: 80, placeholder: "Ör. Sponsorlar, Hakemler, Basın" },
    { key: "description", label: "Açıklama", kind: "multiline", maxLength: 300 },
  ];
  const save = useAdminMutation(
    (v: Record<string, unknown>) => {
      const body = { name: String(v.name ?? "").trim(), description: String(v.description ?? "") };
      return audience ? updateAudience(audience.id, body) : createAudience(body);
    },
    { success: audience ? "Kitle güncellendi." : "Kitle oluşturuldu.", invalidate: [["admin", "contacts"]], onSuccess: onClose, silentError: true }
  );
  return (
    <FormSheet
      visible={visible}
      onClose={onClose}
      title={audience ? "Kitleyi düzenle" : "Yeni kitle"}
      intro="Kitle, kişileri amaca göre gruplar; toplu mesaj ve dışa aktarım için kullanılır."
      fields={fields}
      initial={audience ? { name: audience.name, description: audience.description ?? "" } : {}}
      onSubmit={(v) => save.mutateAsync(v)}
    />
  );
}

export function AudiencesView({
  query,
  actions,
  memberAccess,
  onOpen,
  creating,
  onCloseCreate,
  onCreate,
  bottomInset,
}: {
  query: UseQueryResult<{ items: Audience[] }>;
  actions: ContactActions;
  memberAccess: boolean;
  onOpen: (id: string) => void;
  creating: boolean;
  onCloseCreate: () => void;
  onCreate: () => void;
  bottomInset: number;
}) {
  const toast = useToast();
  const [menuFor, setMenuFor] = useState<Audience | null>(null);
  const [editing, setEditing] = useState<Audience | null>(null);
  const queryClient = useQueryClient();
  const items = query.data?.items ?? [];

  const remove = useAdminMutation((a: Audience) => deleteAudience(a.id), { success: "Kitle silindi; kişiler duruyor.", invalidate: [["admin", "contacts"]] });

  const copyRecipients = async (a: Audience, channel: "phone" | "email", then: "copy" | "sms" | "mail") => {
    try {
      const res = await audienceRecipients(a.id, channel);
      const list = channel === "phone" ? res.items.map((r) => r.phone).filter(Boolean) as string[] : res.items.map((r) => r.email).filter(Boolean) as string[];
      const unique = [...new Set(list)];
      if (!unique.length) {
        toast.show({ message: channel === "phone" ? "Bu kitlede telefonu olan kimse yok." : "Bu kitlede e-postası olan kimse yok.", tone: "warn" });
        return;
      }
      if (then === "sms") await actions.smsMany(unique);
      else if (then === "mail") await actions.emailMany(unique);
      else await actions.copy(channel === "phone" ? unique.map(prettyPhone).join("\n") : unique.join(", "), `${unique.length} ${channel === "phone" ? "telefon numarası" : "e-posta adresi"} kopyalandı.`);
    } catch (err) {
      toast.show({ message: errorText(err, "Kitle alıcıları alınamadı."), tone: "danger" });
    }
  };

  const menu = (a: Audience): SheetAction[] => [
    { label: "Kişileri göster", icon: "people-outline", onPress: () => onOpen(a.system ? SYSTEM_AUDIENCE : String(a.id)) },
    { label: "Toplu SMS", icon: "chatbox-ellipses-outline", hint: `${a.with_phone ?? 0} telefon`, disabled: !a.with_phone, onPress: () => void copyRecipients(a, "phone", "sms") },
    { label: "Toplu e-posta", icon: "mail-outline", hint: `${a.with_email ?? 0} e-posta`, disabled: !a.with_email, onPress: () => void copyRecipients(a, "email", "mail") },
    { label: "Telefonları kopyala", icon: "call-outline", disabled: !a.with_phone, onPress: () => void copyRecipients(a, "phone", "copy") },
    { label: "E-postaları kopyala", icon: "copy-outline", disabled: !a.with_email, onPress: () => void copyRecipients(a, "email", "copy") },
    { label: "Düzenle", icon: "create-outline", hidden: Boolean(a.system), onPress: () => setTimeout(() => setEditing(a), 250) },
    {
      label: "Kitleyi sil",
      icon: "trash-outline",
      danger: true,
      hidden: Boolean(a.system),
      onPress: async () => {
        const ok = await confirmAction({ title: "Kitle silinsin mi?", message: `"${a.name}" kitlesi kalkar. Kişiler rehberde kalır.`, confirmLabel: "Sil", destructive: true });
        if (ok) remove.mutate(a);
      },
    },
  ];

  return (
    <>
      {query.isLoading ? (
        [0, 1, 2].map((i) => <SkeletonCard key={i} />)
      ) : query.error ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} variant="inline" />
      ) : (
        <>
          {items.filter((a) => !a.system || memberAccess).map((a, i) => (
            <Reveal key={String(a.id)} index={i}>
              <AudienceCard audience={a} onPress={() => onOpen(a.system ? SYSTEM_AUDIENCE : String(a.id))} onMore={() => setMenuFor(a)} />
            </Reveal>
          ))}
          {items.filter((a) => !a.system).length === 0 ? (
            <EmptyState variant="inline" icon="radio-outline" title="Henüz kitlen yok" body="Sponsorlar, hakemler, basın gibi gruplar aç; kişileri ekleyip tek seferde mesaj gönder." action={{ label: "Yeni kitle", onPress: onCreate }} />
          ) : (
            <Button label="Yeni kitle" icon="add" variant="secondary" onPress={onCreate} />
          )}
        </>
      )}
      <View style={{ height: bottomInset }} />
      <ActionSheet visible={menuFor != null} onClose={() => setMenuFor(null)} title={menuFor?.name} actions={menuFor ? menu(menuFor) : []} />
      <AudienceFormSheet visible={creating || editing != null} audience={editing} onClose={() => { setEditing(null); onCloseCreate(); void queryClient.invalidateQueries({ queryKey: audiencesKey }); }} />
    </>
  );
}

function AudienceCard({ audience: a, onPress, onMore }: { audience: Audience; onPress: () => void; onMore: () => void }) {
  const phoneRatio = a.count ? (a.with_phone ?? 0) / a.count : 0;
  return (
    <Touchable
      feedback="card"
      onPress={onPress}
      onLongPress={onMore}
      style={styles.card}
      accessibilityRole="button"
      accessibilityLabel={`${a.name}, ${a.count} kişi`}
      accessibilityActions={[{ name: "more", label: "İşlemler" }]}
      onAccessibilityAction={onMore}
    >
      <View style={styles.top}>
        <View style={[styles.icon, a.system ? styles.iconSystem : null]}>
          <Ionicons name={a.system ? "shield-checkmark-outline" : "radio-outline"} size={22} color={a.system ? colors.brandAccent : APP.accent} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.name} numberOfLines={1} {...textScale.dense}>
            {a.name}
          </Text>
          <Text style={styles.sub} numberOfLines={1} {...textScale.dense}>
            {a.system ? "Elitlig üye rehberi" : a.description || `${a.count} kişi`}
          </Text>
        </View>
        <Text style={styles.count} {...textScale.badge}>
          {a.count}
        </Text>
        <Touchable feedback="icon" onPress={onMore} style={styles.more} accessibilityRole="button" accessibilityLabel={`${a.name} işlemleri`}>
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.textSecondary} />
        </Touchable>
      </View>
      <GrowBar ratio={phoneRatio} color={APP.accent} height={6} replayKey={`aud-${a.id}-${a.count}`} />
      <View style={styles.meta}>
        <Text style={styles.metaText} {...textScale.dense}>
          {a.with_phone ?? 0} telefon
        </Text>
        <Text style={styles.metaText} {...textScale.dense}>
          {a.with_email ?? 0} e-posta
        </Text>
        {a.hidden ? (
          <Text style={styles.metaText} {...textScale.dense}>
            {a.hidden} gizli
          </Text>
        ) : null}
      </View>
    </Touchable>
  );
}

export function useAudiences(enabled = true) {
  return useQuery({ queryKey: audiencesKey, queryFn: listAudiences, enabled, staleTime: 30_000, retry: false });
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: { gap: space.sm, padding: space.md, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  top: { flexDirection: "row", alignItems: "center", gap: space.md },
  icon: { width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: APP.accentSoft },
  iconSystem: { backgroundColor: colors.brandDim },
  name: { ...type.h3, color: colors.textPrimary },
  sub: { ...type.caption, color: colors.textSecondary },
  count: { ...type.metricSm, color: colors.textPrimary },
  more: { width: 44, height: 44, marginRight: -space.sm, alignItems: "center", justifyContent: "center" },
  meta: { flexDirection: "row", gap: space.md },
  metaText: { ...type.caption, color: colors.textTertiary },
});
