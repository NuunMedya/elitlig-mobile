/**
 * ARAÇLAR → REHBER (web /yonetim/araclar/rehber — Contacts.js + RehberTeams.js)
 *
 * Alt çubuk: Takımlar · Üyeler · (+ yeni kişi / kitle) · Favoriler · Menü.
 *   Favoriler  giriş özeti: koyu sahne (bugünkü görüşmeler, favorilere ulaşım
 *              halkası), dikkat şeridi, Geri aranacaklar, Son aranan, Favoriler,
 *              Son görüşmeler (cihazdaki görüşme günlüğü).
 *   Takımlar   takım bazlı rehber; kartta başkana Ara · WhatsApp · Mesaj · Not.
 *   Üyeler     siteye kayıtlı üyeler (users.view + il kapsamı), sunucu süzgeçli.
 *   Menü       Kişilerim, Doğum günleri, Kitleler, yinelenenleri bul, dışa
 *              aktar, yönetim takım rehberi; bütün bölümler tek dokunuşta.
 * Listeler harf atlamalıdır; satırı kaydır = ara / WhatsApp; basılı tut =
 * çoklu seçim (toplu mesaj, CSV / vCard, kitleye ekle, favori, sil).
 *
 * Takımlar ve Üyeler "Üyeleri görüntüleme" yetkisi ister; yetkisi olmayan
 * Favoriler, Kişilerim, Doğum günleri ve Kitleler'i görür.
 *
 * DERİN BAĞLANTI: ?bolum=ozet|takimlar|uyeler|kisiler|favoriler|dogum|kitleler
 * (eski adlar kisiler / favoriler / takimlar / uyeler korunur).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React, { useMemo, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { ActionSheet, AdminScreen, confirmAction } from "@/components/admin";
import { ContactFormSheet } from "@/components/admin/contacts/ContactFormSheet";
import { AudiencesView, useAudiences } from "@/components/admin/contacts/shell/AudiencesView";
import { BirthdaysView } from "@/components/admin/contacts/shell/BirthdaysView";
import { DuplicatesSheet } from "@/components/admin/contacts/shell/DuplicatesSheet";
import { HomeView, type HomeGo } from "@/components/admin/contacts/shell/HomeView";
import { KisilerView, type KisilerHandle, type Scope } from "@/components/admin/contacts/shell/KisilerView";
import { useBulkActions } from "@/components/admin/contacts/shell/RehberBulkBar";
import { useSelection } from "@/components/admin/contacts/shell/useSelection";
import { useRehberActions } from "@/components/admin/contacts/shell/useRehberActions";
import { MembersTab, type MembersTabHandle } from "@/components/admin/contacts/MembersTab";
import { TeamsTab, type TeamsTabHandle } from "@/components/admin/contacts/TeamsTab";
import { clearLog, pendingCallbacks, todayIso, useCallLog } from "@/components/admin/contacts/callLog";
import { findDuplicates, upcomingBirthdays } from "@/components/admin/contacts/contactCore";
import { EXPORT_ACTIONS, exportRows, personToExport, type ExportKind } from "@/components/admin/contacts/exports";
import { contactToPerson } from "@/components/admin/contacts/person";
import { useToolSection, type ToolSectionDef } from "@/components/admin/tools/ToolSectionBar";
import { PillTabBar } from "@/components/admin/tools/PillTabBar";
import { BottomSheet, IconTile, Touchable, useToast } from "@/components/ui";
import { hasAnyPermission } from "@/lib/admin/access";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { listContacts, type PersonalContact } from "@/lib/api/admin/contacts";
import { useAuth } from "@/providers/AuthProvider";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

type View7 = "ozet" | "takimlar" | "uyeler" | "kisiler" | "favoriler" | "dogum" | "kitleler";
const APP = TOOL_APPS.rehber;

export default function ContactsScreen() {
  const auth = useAuth();
  const router = useRouter();
  const toast = useToast();
  const { actions, noteSheet, openNote } = useRehberActions();
  const memberAccess = hasAnyPermission(auth.user, ["users.view"]);
  const directoryAccess = hasAnyPermission(auth.user, ["teams.directory"]);
  const selection = useSelection();
  const log = useCallLog();
  const membersRef = useRef<MembersTabHandle>(null);
  const teamsRef = useRef<TeamsTabHandle>(null);
  const kisilerRef = useRef<KisilerHandle>(null);

  const [menu, setMenu] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [dupesOpen, setDupesOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [creatingAudience, setCreatingAudience] = useState(false);
  const [scope, setScope] = useState<Scope>("all");
  const [audience, setAudience] = useState<string | null>(null);
  const memberCategory = "all" as const;

  // Kişisel kartlar her bölümde gerekir (üye satırındaki favori, Kişilerim, özet).
  const contacts = useQuery({ queryKey: ["admin", "contacts", "mine"], queryFn: listContacts });
  const audiences = useAudiences();
  const list = useMemo(() => contacts.data?.items ?? [], [contacts.data]);
  const cards = useMemo(() => {
    const map = new Map<number, PersonalContact>();
    list.forEach((c) => {
      if (c.member_user_id) map.set(Number(c.member_user_id), c);
    });
    return map;
  }, [list]);
  const allTags = useMemo(() => [...new Set(list.flatMap((c) => c.tags || []))], [list]);
  const dupes = useMemo(() => findDuplicates(list), [list]);
  const birthdaysSoon = useMemo(() => upcomingBirthdays(list, 7).length, [list]);
  const lateCallbacks = useMemo(() => pendingCallbacks(log).filter((e) => String(e.callback) <= todayIso()).length, [log]);
  const favoriteCount = list.filter((c) => c.favorite).length;

  const sections: ToolSectionDef<View7>[] = [
    { key: "ozet", label: "Favoriler", icon: "star-outline" },
    { key: "takimlar", label: "Takımlar", icon: "shield-half-outline", hidden: !memberAccess },
    { key: "uyeler", label: "Üyeler", icon: "people-outline", hidden: !memberAccess },
    { key: "kisiler", label: "Kişilerim", icon: "person-outline" },
    { key: "favoriler", label: "Favoriler", icon: "star-outline" },
    { key: "dogum", label: "Doğum günleri", icon: "gift-outline" },
    { key: "kitleler", label: "Kitleler", icon: "radio-outline" },
  ];
  const [view, changeView] = useToolSection(sections, { storageKey: "rehber.view", fallback: "ozet" });
  const setView = (next: View7) => {
    selection.clear();
    if (next === "favoriler") setScope("favorites");
    changeView(next);
  };
  const effScope: Scope = view === "favoriler" ? "favorites" : scope;
  const onScope = (s: Scope) => {
    setScope(s);
    if (view === "favoriler" && s !== "favorites") changeView("kisiler");
  };
  const listView = view === "takimlar" || view === "uyeler" || view === "kisiler" || view === "favoriler";

  const goHome = (to: HomeGo) => {
    if (to === "kopya") setDupesOpen(true);
    else if (to === "favoriler") {
      setScope("favorites");
      setView("favoriler");
    } else setView(to);
  };

  const runExport = async (kind: ExportKind) => {
    if (view === "uyeler") return membersRef.current?.exportAs(kind);
    const rows = (view === "kisiler" || view === "favoriler" ? kisilerRef.current?.rows() : null) ?? list.map(contactToPerson);
    return exportRows(kind, rows.map(personToExport), "rehber-kisilerim", actions);
  };

  const bulk = useBulkActions({
    selection,
    actions,
    audiences: audiences.data?.items ?? [],
    onAll: () => {
      const rows = view === "uyeler" ? membersRef.current?.rows() : view === "takimlar" ? teamsRef.current?.rows() : kisilerRef.current?.rows();
      if (rows?.length) selection.addAll(rows);
    },
  });

  const addAction = () => (view === "kitleler" ? setCreatingAudience(true) : setCreating(true));
  const addLabel = view === "kitleler" ? "Yeni kitle" : "Yeni kişi";

  const confirmClear = async () => {
    const ok = await confirmAction({ title: "Görüşme günlüğü silinsin mi?", message: "Bu cihazdaki arama kayıtları, görüşme notları ve geri arama hatırlatmaları silinir. Kişiler rehberde kalır.", confirmLabel: "Sil", destructive: true });
    if (ok) {
      clearLog();
      toast.show({ message: "Görüşme günlüğü temizlendi.", tone: "success" });
    }
  };

  const countOf: Record<string, number> = {
    kisiler: list.length,
    favoriler: favoriteCount,
    dogum: upcomingBirthdays(list, 60).length,
    kitleler: (audiences.data?.items ?? []).filter((a) => !a.system).length,
  };
  const menuViews: { key: View7; title: string; hint: string; icon: keyof typeof Ionicons.glyphMap; tone: "pink" | "cyan" | "gold" | "violet" | "mint" | "red"; hidden?: boolean }[] = [
    { key: "ozet", title: "Giriş özeti", hint: "Geri aranacaklar, son aranan, favoriler", icon: "star-outline", tone: "gold" },
    { key: "takimlar", title: "Takımlar", hint: "Başkana tek dokunuşla ulaş", icon: "shield-half-outline", tone: "cyan", hidden: !memberAccess },
    { key: "uyeler", title: "Üyeler", hint: "Siteye kayıtlı üyeler", icon: "people-outline", tone: "violet", hidden: !memberAccess },
    { key: "kisiler", title: "Kişilerim", hint: "Hakem, sponsor, cari kartlar", icon: "person-outline", tone: "pink" },
    { key: "dogum", title: "Doğum günleri", hint: "Önümüzdeki 60 gün", icon: "gift-outline", tone: "red" },
    { key: "kitleler", title: "Kitleler", hint: "Gruplara toplu mesaj", icon: "radio-outline", tone: "mint" },
  ];
  const menuActions: { key: string; icon: keyof typeof Ionicons.glyphMap; label: string; hint: string; hidden?: boolean; danger?: boolean; onPress: () => void }[] = [
    { key: "new", icon: "person-add-outline", label: "Yeni kişi", hint: "Telefon, e-posta, doğum günü, kitle", onPress: () => setTimeout(() => setCreating(true), 250) },
    { key: "aud", icon: "radio-outline", label: "Yeni kitle", hint: "Sponsorlar, hakemler, basın…", onPress: () => { setView("kitleler"); setTimeout(() => setCreatingAudience(true), 250); } },
    { key: "fav", icon: "star-outline", label: "Favorilerim", hint: `${favoriteCount} kişi`, onPress: () => goHome("favoriler") },
    { key: "dupe", icon: "copy-outline", label: "Yinelenenleri bul", hint: dupes.length ? `${dupes.length} grup bulundu` : "Aynı telefon, e-posta ya da ad", onPress: () => setTimeout(() => setDupesOpen(true), 250) },
    { key: "export", icon: "share-outline", label: view === "uyeler" ? "Süzgece uyan üyeleri dışa aktar" : "Kişilerimi dışa aktar", hint: "CSV, vCard, telefon ve e-posta listesi", onPress: () => setTimeout(() => setExportOpen(true), 250) },
    { key: "dir", icon: "business-outline", label: "Yönetim takım rehberi", hint: "Takım iletişimleri ve notları", hidden: !directoryAccess, onPress: () => router.push("/yonetim/takim-rehberi" as never) },
    { key: "clear", icon: "trash-outline", label: "Görüşme günlüğünü temizle", hint: `${log.length} kayıt bu cihazda`, danger: true, hidden: !log.length, onPress: () => void confirmClear() },
  ];

  const subtitleOf: Record<View7, string> = {
    ozet: "Geri aranacaklar, son aranan, favoriler",
    takimlar: "Başkana tek dokunuşla ulaş",
    uyeler: "Siteye kayıtlı üyeler",
    kisiler: "Kişisel kişi ve cari kartların",
    favoriler: "Favori kişilerin",
    dogum: "Önümüzdeki 60 günün doğum günleri",
    kitleler: "Hedef kitleler ve toplu mesaj",
  };
  const tabValue = menu ? "menu" : view === "ozet" || view === "takimlar" || view === "uyeler" ? view : memberAccess ? "menu" : view === "kisiler" || view === "dogum" ? view : "menu";

  return (
    <View style={styles.root}>
      <AdminScreen
        app="rehber"
        title="Rehber"
        subtitle={subtitleOf[view]}
        scroll={!listView}
        onRefresh={!listView ? () => { void contacts.refetch(); void audiences.refetch(); } : undefined}
        refreshing={!listView ? contacts.isRefetching : undefined}
        actions={view === "uyeler" || view === "kisiler" || view === "favoriler" ? [{ icon: "share-outline", onPress: () => setExportOpen(true), accessibilityLabel: "Dışa aktar" }] : undefined}
      >
        {view === "ozet" ? (
          <HomeView
            contacts={list}
            loading={contacts.isLoading}
            error={contacts.error}
            onRetry={() => void contacts.refetch()}
            actions={actions}
            openNote={openNote}
            dupes={dupes.length}
            onGo={goHome}
            onCreate={() => setCreating(true)}
            memberAccess={memberAccess}
          />
        ) : view === "takimlar" ? (
          <TeamsTab ref={teamsRef} actions={actions} selection={selection} bottomInset={0} />
        ) : view === "uyeler" ? (
          <MembersTab ref={membersRef} actions={actions} cards={cards} selection={selection} bottomInset={0} initialCategory={memberCategory} />
        ) : view === "kisiler" || view === "favoriler" ? (
          <KisilerView
            ref={kisilerRef}
            actions={actions}
            query={contacts}
            audiences={audiences.data?.items ?? []}
            selection={selection}
            scope={effScope}
            onScope={onScope}
            audience={audience}
            onAudience={setAudience}
            onCreate={() => setCreating(true)}
            bottomInset={0}
          />
        ) : view === "dogum" ? (
          <BirthdaysView contacts={list} actions={actions} onCreate={() => setCreating(true)} bottomInset={space.xl} />
        ) : (
          <AudiencesView
            query={audiences}
            actions={actions}
            memberAccess={memberAccess}
            creating={creatingAudience}
            onCloseCreate={() => setCreatingAudience(false)}
            onCreate={() => setCreatingAudience(true)}
            onOpen={(id) => {
              if (id === "elitlig") setView("uyeler");
              else {
                setAudience(id);
                setScope("all");
                setView("kisiler");
              }
            }}
            bottomInset={space.xl}
          />
        )}
        {noteSheet}
      </AdminScreen>

      {selection.active ? (
        bulk.bar
      ) : (
        <PillTabBar<string>
          app="rehber"
          left={
            memberAccess
              ? [
                  { key: "takimlar", label: "Takımlar", icon: "shield-half-outline", iconOn: "shield-half" },
                  { key: "uyeler", label: "Üyeler", icon: "people-outline", iconOn: "people" },
                ]
              : [
                  { key: "ozet", label: "Favoriler", icon: "star-outline", iconOn: "star", badge: lateCallbacks || undefined },
                  { key: "kisiler", label: "Kişilerim", icon: "person-outline", iconOn: "person" },
                ]
          }
          right={
            memberAccess
              ? [
                  { key: "ozet", label: "Favoriler", icon: "star-outline", iconOn: "star", badge: lateCallbacks || undefined },
                  { key: "menu", label: "Menü", icon: "grid-outline", iconOn: "grid", badge: birthdaysSoon || undefined },
                ]
              : [
                  { key: "dogum", label: "Doğum", icon: "gift-outline", iconOn: "gift", badge: birthdaysSoon || undefined },
                  { key: "menu", label: "Menü", icon: "grid-outline", iconOn: "grid" },
                ]
          }
          value={tabValue}
          onSelect={(key) => {
            if (key === "menu") setMenu(true);
            else setView(key as View7);
          }}
          onAdd={addAction}
          addLabel={addLabel}
        />
      )}
      {bulk.sheets}

      <ContactFormSheet
        visible={creating}
        onClose={() => setCreating(false)}
        contact={null}
        knownTags={allTags}
        audiences={audiences.data?.items}
        onSaved={(item) => {
          setCreating(false);
          if (!item.member_user_id) router.push(contactToPerson(item).route as never);
        }}
      />
      <DuplicatesSheet visible={dupesOpen} onClose={() => setDupesOpen(false)} groups={dupes} />
      <ActionSheet
        visible={exportOpen}
        onClose={() => setExportOpen(false)}
        title={view === "uyeler" ? "Süzgece uyan üyeler" : "Kişilerim"}
        actions={EXPORT_ACTIONS.map((a) => ({ label: a.label, icon: a.icon, hint: a.hint, onPress: () => void runExport(a.kind) }))}
      />

      <BottomSheet visible={menu} onClose={() => setMenu(false)} title="Rehber menüsü" snap="full">
        <Text style={styles.overline} {...textScale.badge}>
          BÖLÜMLER
        </Text>
        <View style={styles.grid}>
          {menuViews
            .filter((c) => !c.hidden)
            .map((c) => {
              const count = countOf[c.key];
              const on = view === c.key;
              return (
                <Touchable
                  key={c.key}
                  feedback="card"
                  haptic="light"
                  onPress={() => {
                    setView(c.key);
                    setMenu(false);
                  }}
                  style={[styles.menuCard, on ? { borderColor: APP.accent, backgroundColor: APP.accentSoft } : null]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${c.title}${count ? `, ${count}` : ""}. ${c.hint}`}
                >
                  <View style={styles.menuTop}>
                    <IconTile icon={c.icon} tone={c.tone} size={44} />
                    {count ? (
                      <Text style={styles.count} {...textScale.badge}>
                        {count}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={styles.menuTitle} numberOfLines={1} {...textScale.dense}>
                    {c.title}
                  </Text>
                  <Text style={styles.muted} numberOfLines={2} {...textScale.dense}>
                    {c.hint}
                  </Text>
                </Touchable>
              );
            })}
        </View>
        <Text style={styles.overline} {...textScale.badge}>
          İŞLEMLER
        </Text>
        <View style={styles.actions}>
          {menuActions
            .filter((a) => !a.hidden)
            .map((a) => (
              <Touchable
                key={a.key}
                feedback="row"
                haptic="light"
                onPress={() => {
                  setMenu(false);
                  a.onPress();
                }}
                style={styles.action}
                accessibilityRole="button"
                accessibilityLabel={`${a.label}. ${a.hint}`}
              >
                <View style={[styles.actionIcon, a.danger ? { backgroundColor: colors.dangerDim } : null]}>
                  <Ionicons name={a.icon} size={20} color={a.danger ? colors.danger : APP.accent} />
                </View>
                <View style={styles.flex}>
                  <Text style={[styles.menuTitle, a.danger ? { color: colors.danger } : null]} {...textScale.dense}>
                    {a.label}
                  </Text>
                  <Text style={styles.muted} numberOfLines={2} {...textScale.dense}>
                    {a.hint}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
              </Touchable>
            ))}
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1, minWidth: 0 },
  muted: { ...type.bodySm, color: colors.textTertiary },
  overline: { ...type.overline, color: colors.textTertiary, marginTop: space.lg, marginBottom: space.sm },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  menuCard: { width: "48%", flexGrow: 1, minHeight: 124, gap: space.xs, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  menuTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  count: { ...type.metricSm, color: colors.textPrimary },
  menuTitle: { ...type.h3, color: colors.textPrimary },
  actions: { gap: space.sm, paddingBottom: space.lg },
  action: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  actionIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: APP.accentSoft },
});
