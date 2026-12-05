/**
 * REHBER → KİŞİ KARTI (web ContactDetail.js)
 *
 * Kişisel kişi / cari kartının tam sayfası (eskiden alt sayfaydı). Koyu profil
 * başlığı + Ara · WhatsApp · Mesaj · Not; çoklu telefon / e-posta (her biri
 * ara / WhatsApp / kopyala), adres (haritada aç), web, sosyal hesaplar, doğum
 * günü, kitleler, etiketler, ilgili notlar ve projeler, son görüşmeler, not.
 * Telefonu bir üyeyle eşleşirse ipucu çıkar. Düzenle, favori, vCard, sil.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { AdminScreen, InfoLine, Panel, useAdminMutation } from "@/components/admin";
import { ContactFormSheet } from "@/components/admin/contacts/ContactFormSheet";
import { birthdayParts, contactEmails, contactPhones, formatBirthday, socialUrl, SOCIAL_NETWORKS, upcomingBirthdays, EMAIL_LABELS, PHONE_LABELS } from "@/components/admin/contacts/contactCore";
import { contactToPerson, whoOf } from "@/components/admin/contacts/person";
import { useAudiences } from "@/components/admin/contacts/shell/AudiencesView";
import { ActionTiles, CopyLine, LinkLine, PhoneLine, ProfileHero, TimelinePanel } from "@/components/admin/contacts/shell/ProfileParts";
import { useRehberActions } from "@/components/admin/contacts/shell/useRehberActions";
import { shareVcard } from "@/components/admin/sheets/shareFile";
import { Badge, Button, EmptyState, ErrorState, SkeletonCard, SkeletonListRow, Touchable } from "@/components/ui";
import { formatDate, timeAgo } from "@/lib/admin/format";
import { colors, radius, space, textScale, type } from "@/theme";
import {
  contactsVcard,
  digitsOf,
  exportFileName,
  getContactRelated,
  listContacts,
  listDirectory,
  updateContact,
} from "@/lib/api/admin/contacts";
import { hasAnyPermission } from "@/lib/admin/access";
import { useAuth } from "@/providers/AuthProvider";

export default function ContactCardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const contactId = Number(id);
  const router = useRouter();
  const auth = useAuth();
  const { actions, noteSheet, openNote } = useRehberActions();
  const [editing, setEditing] = useState(false);
  const memberAccess = hasAnyPermission(auth.user, ["users.view"]);

  const contacts = useQuery({ queryKey: ["admin", "contacts", "mine"], queryFn: listContacts });
  const audiences = useAudiences();
  const c = useMemo(() => (contacts.data?.items ?? []).find((x) => x.id === contactId) ?? null, [contacts.data, contactId]);
  const allTags = useMemo(() => [...new Set((contacts.data?.items ?? []).flatMap((x) => x.tags || []))], [contacts.data]);
  const person = c ? contactToPerson(c) : null;

  const related = useQuery({ queryKey: ["admin", "contacts", "related", contactId], queryFn: () => getContactRelated(contactId), enabled: Boolean(c), retry: false });
  const digits = digitsOf(c?.phone);
  const dupe = useQuery({
    queryKey: ["admin", "contacts", "dupe", digits],
    queryFn: () => listDirectory({ q: digits, page_size: 1 }),
    enabled: Boolean(c && memberAccess && digits.length >= 7),
    staleTime: 60_000,
    retry: false,
  });
  const match = dupe.data?.items?.[0];

  const fav = useAdminMutation(() => updateContact(c!.id, { favorite: !c!.favorite }), {
    success: () => (c?.favorite ? "Favorilerden çıkarıldı." : "Favorilere eklendi."),
    invalidate: [["admin", "contacts"]],
  });

  const phones = c ? (c.phones?.length ? c.phones : contactPhones(c).map((value) => ({ label: "cep", value }))) : [];
  const emails = c ? (c.emails?.length ? c.emails : contactEmails(c).map((value) => ({ label: "kişisel", value }))) : [];
  const own = (c?.audience_ids ?? []).map(String);
  const audienceNames = (audiences.data?.items ?? []).filter((a) => own.includes(String(a.id))).map((a) => a.name);
  const soon = c?.birthday ? upcomingBirthdays([c], 366)[0] : null;
  const mapUrl = c && (c.address || c.city) ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([c.address, c.city].filter(Boolean).join(", "))}` : null;

  return (
    <AdminScreen
      app="rehber"
      title={c?.name ?? "Kişi kartı"}
      subtitle="Kişi kartı"
      onRefresh={() => {
        void contacts.refetch();
        void related.refetch();
      }}
      refreshing={contacts.isRefetching}
    >
      {contacts.isLoading ? (
        <>
          <SkeletonCard />
          <SkeletonListRow count={4} />
        </>
      ) : contacts.error ? (
        <ErrorState error={contacts.error} onRetry={() => void contacts.refetch()} variant="inline" />
      ) : !c || !person ? (
        <EmptyState variant="inline" icon="person-outline" title="Kişi bulunamadı" body="Bu kart silinmiş olabilir." action={{ label: "Rehbere dön", onPress: () => router.back() }} />
      ) : (
        <>
          <ProfileHero
            name={c.name}
            ring={c.favorite}
            subtitle={[c.title, c.company].filter(Boolean).join(" · ") || null}
            badges={
              <>
                {c.favorite ? <Badge label="Favori" tone="accent" icon="star" size="sm" /> : null}
                {c.city ? <Badge label={c.city} icon="location-outline" size="sm" /> : null}
                {audienceNames.map((n) => (
                  <Badge key={n} label={n} icon="radio-outline" size="sm" />
                ))}
                {soon && soon.inDays <= 7 ? <Badge label={soon.inDays === 0 ? "Bugün doğum günü" : `${soon.inDays} gün sonra doğum günü`} tone="brand" icon="gift-outline" size="sm" /> : null}
              </>
            }
          >
            <ActionTiles
              name={c.name}
              phone={person.phone}
              email={person.email}
              who={whoOf(person)}
              actions={actions}
              extra={[
                {
                  key: "vcf",
                  icon: "id-card-outline",
                  label: "vCard",
                  onPress: () =>
                    void shareVcard(
                      exportFileName(c.name),
                      contactsVcard([{ name: c.name, username: null, categories: ["manual"], phone: person.phone, email: person.email, city: c.city, org: c.company, status: null, createdAt: c.createdAt, note: c.note }])
                    ),
                },
              ]}
            />
          </ProfileHero>

          <TimelinePanel logKey={person.logKey} who={whoOf(person)} openNote={openNote} />

          <Panel title="BİLGİLER">
            {phones.map((p, i) => (
              <PhoneLine key={`p${i}`} label={PHONE_LABELS[p.label ?? ""] || "Telefon"} value={p.value} who={whoOf(person)} actions={actions} />
            ))}
            {emails.map((e, i) => (
              <CopyLine key={`e${i}`} label={EMAIL_LABELS[e.label ?? ""] || "E-posta"} value={e.value} onCopy={() => void actions.copy(e.value, "E-posta kopyalandı.")} />
            ))}
            {c.address || c.city ? <LinkLine label="Adres" value={[c.address, c.city].filter(Boolean).join(", ")} url={mapUrl!} icon="map-outline" /> : null}
            {c.website ? <LinkLine label="Web" value={c.website.replace(/^https?:\/\//, "")} url={c.website} icon="globe-outline" /> : null}
            {(c.socials ?? []).map((s, i) => (
              <LinkLine key={`s${i}`} label={SOCIAL_NETWORKS.find((n) => n.key === s.network)?.label ?? "Sosyal"} value={s.value.replace(/^https?:\/\/(www\.)?/, "")} url={socialUrl(s.network, s.value)} icon="link-outline" />
            ))}
            {c.birthday && birthdayParts(c.birthday) ? (
              <InfoLine label="Doğum günü" value={`${formatBirthday(c.birthday)}${soon ? ` · ${soon.inDays === 0 ? "bugün" : `${soon.inDays} gün sonra`}${soon.age ? `, ${soon.age} yaşına giriyor` : ""}` : ""}`} />
            ) : null}
            {c.company ? <InfoLine label="Kurum" value={c.company} /> : null}
            {c.title ? <InfoLine label="Görevi" value={c.title} /> : null}
            {c.createdAt ? <InfoLine label="Eklenme" value={`${formatDate(c.createdAt)} · ${timeAgo(c.createdAt)}`} /> : null}
            {c.tags?.length ? (
              <InfoLine
                label="Etiketler"
                value={
                  <View style={styles.tags}>
                    {c.tags.map((t) => (
                      <Badge key={t} label={t} size="xs" />
                    ))}
                  </View>
                }
              />
            ) : null}
          </Panel>

          {c.note ? (
            <Panel title="NOT">
              <Text style={styles.note} selectable {...textScale.long}>
                {c.note}
              </Text>
            </Panel>
          ) : null}

          {related.data && (related.data.projects.length || related.data.notes.length) ? (
            <Panel title="İLGİLİ KAYITLAR">
              {related.data.projects.map((p) => (
                <Touchable key={`${p.project_id}-${p.lead_id}`} feedback="row" onPress={() => router.push({ pathname: "/yonetim/araclar/projeler/[id]", params: { id: String(p.project_id), sekme: "kisiler", kisi: String(p.lead_id) } } as never)} style={styles.rel} accessibilityRole="button" accessibilityLabel={`Proje: ${p.project_name}`}>
                  <Ionicons name="git-branch-outline" size={18} color={colors.textSecondary} />
                  <Text style={styles.relText} numberOfLines={1} {...textScale.dense}>
                    {p.project_name}
                    {p.stage ? ` · ${p.stage}` : ""}
                  </Text>
                  <Ionicons name="chevron-forward" size={14} color={colors.textTertiary} />
                </Touchable>
              ))}
              {related.data.notes.map((n) => (
                <Touchable key={n.id} feedback="row" onPress={() => router.push({ pathname: "/yonetim/araclar/not-defteri", params: { not: String(n.id) } } as never)} style={styles.rel} accessibilityRole="button" accessibilityLabel={`Not: ${n.title || "Başlıksız not"}`}>
                  <Ionicons name="document-text-outline" size={18} color={colors.textSecondary} />
                  <Text style={styles.relText} numberOfLines={1} {...textScale.dense}>
                    {n.emoji ? `${n.emoji} ` : ""}
                    {n.title || "Başlıksız not"}
                  </Text>
                  <Ionicons name="chevron-forward" size={14} color={colors.textTertiary} />
                </Touchable>
              ))}
            </Panel>
          ) : null}

          {match ? (
            <Touchable style={styles.dupe} onPress={() => router.push(`/yonetim/araclar/rehber/uye/${match.id}` as never)} accessibilityRole="button" accessibilityLabel={`${match.name} üye kartını aç`}>
              <Ionicons name="link-outline" size={16} color={colors.info} />
              <Text style={styles.dupeText} {...textScale.dense}>
                Bu numara siteye üye {match.name} (@{match.username}) ile eşleşiyor.
              </Text>
              <Ionicons name="chevron-forward" size={14} color={colors.textTertiary} />
            </Touchable>
          ) : null}

          <View style={styles.footer}>
            <Button label={c.favorite ? "Favorilerden çıkar" : "Favorilere ekle"} icon={c.favorite ? "star" : "star-outline"} variant="secondary" onPress={() => fav.mutate(undefined)} loading={fav.isPending} style={styles.flex} />
            <Button label="Düzenle" icon="create-outline" onPress={() => setEditing(true)} style={styles.flex} />
          </View>

          <ContactFormSheet
            visible={editing}
            onClose={() => setEditing(false)}
            contact={c}
            knownTags={allTags}
            audiences={audiences.data?.items}
            onSaved={() => setEditing(false)}
            onDeleted={() => router.back()}
          />
        </>
      )}
      {noteSheet}
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  tags: { flexDirection: "row", flexWrap: "wrap", gap: space.xs, flex: 1 },
  note: { ...type.body, color: colors.textPrimary },
  rel: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 48 },
  relText: { ...type.label, color: colors.textPrimary, flex: 1 },
  dupe: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 48, padding: space.md, backgroundColor: colors.infoDim, borderRadius: radius.md },
  dupeText: { ...type.bodySm, color: colors.textPrimary, flex: 1 },
  footer: { flexDirection: "row", gap: space.sm },
  flex: { flex: 1 },
});
