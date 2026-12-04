/**
 * ARAÇLAR → REHBER (web /yonetim/araclar/rehber — Contacts.js + RehberTeams.js)
 *
 * Aracın alt menüsü (Kişilerim · Favoriler · Takımlar · Üyeler), tek ekran:
 *   TAKIMLAR  : takım bazlı rehber; takım adı öne çıkar, başkana tek dokunuşla
 *               ulaşılır. Takım kartı ayrı ekranda (takim/[id]).
 *   ÜYELER    : siteye kayıtlı üyeler (users.view + il kapsamı), sunucu
 *               süzgeçli ve sayfalı. Üye kartı ayrı ekranda (uye/[id]).
 *   KİŞİLERİM : kişisel kişi / cari kartları (CRUD) ve üyelere eklenen notlar.
 *
 * NEDEN ÜYELER AYRI SEKME: web üyeleri ve manuel kayıtları tek listede
 * birleştiriyor; telefonda iki kaynağın sayfalanması ve sayaçları karışık
 * görünüyordu. Ayrı sekme her listeyi kendi süzgeciyle sade tutar.
 *
 * Takımlar ve Üyeler "Üyeleri görüntüleme" yetkisi ister; yetkisi olmayan
 * yalnız Kişilerim ve Favoriler'i görür (diğer bölümler menüde gizlenir).
 * Bölüm tercihi cihazda saklanır. Doğum günleri ve kitleler için mobil uç
 * yoktur; eklenmedi.
 */

import { useQuery } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";

import { ActionSheet, AdminScreen } from "@/components/admin";
import { ToolFab } from "@/components/admin/tools/ToolApp";
import { ToolSectionBar, useToolSection, type ToolSectionDef } from "@/components/admin/tools/ToolSectionBar";
import { MembersTab, type MembersTabHandle } from "@/components/admin/contacts/MembersTab";
import { MyContactsTab, type MyContactsTabHandle } from "@/components/admin/contacts/MyContactsTab";
import { TeamsTab } from "@/components/admin/contacts/TeamsTab";
import { useContactActions } from "@/components/admin/contacts/useContactActions";
import { hasAnyPermission } from "@/lib/admin/access";
import { listContacts, type PersonalContact } from "@/lib/api/admin/contacts";
import { useAuth } from "@/providers/AuthProvider";

type View4 = "kisiler" | "favoriler" | "takimlar" | "uyeler";

export default function ContactsScreen() {
  const auth = useAuth();
  const actions = useContactActions();
  const memberAccess = hasAnyPermission(auth.user, ["users.view"]);
  const [exportOpen, setExportOpen] = useState(false);
  const membersRef = useRef<MembersTabHandle>(null);
  const mineRef = useRef<MyContactsTabHandle>(null);

  // Kişisel kartlar her sekmede gerekir (üye satırındaki favori, Kişilerim).
  const contacts = useQuery({ queryKey: ["admin", "contacts", "mine"], queryFn: listContacts });
  const cards = useMemo(() => {
    const map = new Map<number, PersonalContact>();
    (contacts.data?.items ?? []).forEach((c) => {
      if (c.member_user_id) map.set(Number(c.member_user_id), c);
    });
    return map;
  }, [contacts.data]);

  const runExport = (kind: "csv" | "vcf" | "phones" | "emails") => {
    if (view === "uyeler") void membersRef.current?.exportAs(kind);
    else void mineRef.current?.exportAs(kind);
  };

  const favoriteCount = (contacts.data?.items ?? []).filter((c) => c.favorite).length;
  const sections: ToolSectionDef<View4>[] = [
    { key: "kisiler", label: "Kişilerim", icon: "person-outline", badge: contacts.data?.items.length },
    { key: "favoriler", label: "Favoriler", icon: "star-outline", badge: favoriteCount },
    { key: "takimlar", label: "Takımlar", icon: "shield-half-outline", hidden: !memberAccess },
    { key: "uyeler", label: "Üyeler", icon: "people-outline", hidden: !memberAccess },
  ];
  const [view, changeView] = useToolSection(sections, { storageKey: "rehber.view", fallback: memberAccess ? "takimlar" : "kisiler" });
  const mineView = view === "kisiler" || view === "favoriler";

  return (
    <AdminScreen
      app="rehber"
      title="Rehber"
      subtitle="Takımlar, üyeler ve kişilerin"
      scroll={false}
      actions={view !== "takimlar" ? [{ icon: "share-outline", onPress: () => setExportOpen(true), accessibilityLabel: "Dışa aktar" }] : undefined}
      appTabs={<ToolSectionBar app="rehber" sections={sections} value={view} onChange={changeView} />}
      overlay={
        mineView ? (
          <ToolFab app="rehber" icon="person-add" label="Yeni kişi" onPress={() => mineRef.current?.create()} accessibilityLabel="Yeni kişi" />
        ) : null
      }
    >
      {view === "takimlar" ? (
        <TeamsTab actions={actions} />
      ) : view === "uyeler" ? (
        <MembersTab ref={membersRef} actions={actions} cards={cards} />
      ) : (
        <MyContactsTab ref={mineRef} actions={actions} query={contacts} memberAccess={memberAccess} favoritesOnly={view === "favoriler"} />
      )}

      <ActionSheet
        visible={exportOpen}
        onClose={() => setExportOpen(false)}
        title={view === "uyeler" ? "Süzgece uyan üyeler" : "Kişilerim"}
        actions={[
          { label: "CSV olarak paylaş", icon: "document-text-outline", hint: "Excel ile açılır", onPress: () => runExport("csv") },
          { label: "Telefon rehberi (vCard)", icon: "id-card-outline", onPress: () => runExport("vcf") },
          { label: "Telefonları kopyala", icon: "call-outline", onPress: () => runExport("phones") },
          { label: "E-postaları kopyala", icon: "mail-outline", onPress: () => runExport("emails") },
        ]}
      />
    </AdminScreen>
  );
}
