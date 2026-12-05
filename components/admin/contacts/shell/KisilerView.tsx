/**
 * KİŞİLERİM — kişisel kişi / cari kartları ve üyelere eklenen notlar.
 *
 * Harf atlamalı hızlı liste; arama (ad, telefon, e-posta, kurum, etiket,
 * şehir); süzgeç sayfası: kapsam (tümü / manuel / üye notları / favoriler),
 * etiket, kitle, telefonu olanlar, sıralama (A→Z, Z→A, yeni, eski, son
 * iletişim). Liste tek seferde gelir (en çok 3000); süzgeç cihazda çalışır.
 * Satırı kaydır: ara / WhatsApp. Basılı tut: çoklu seçim.
 */

import React, { forwardRef, useImperativeHandle, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import type { UseQueryResult } from "@tanstack/react-query";

import { ToggleField } from "@/components/admin";
import { Reveal, BottomSheet, Button, Chip, EmptyState, ErrorState, SkeletonListRow } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { digitsOf, MEMBER_SORTS, type Audience, type MemberSort, type PersonalContact } from "@/lib/api/admin/contacts";
import { colors, space, textScale, type, upperTR } from "@/theme";

import { lastContactMap, useCallLog } from "../callLog";
import { lowerTr } from "../contactCore";
import { contactToPerson, type Person } from "../person";
import type { ContactActions } from "../useContactActions";
import { LetterList } from "./LetterList";
import { ListControls } from "./ListControls";
import { PersonRow } from "./PersonRow";
import type { Selection } from "./useSelection";

const APP = TOOL_APPS.rehber;

export type Scope = "all" | "manual" | "members" | "favorites";
export type KisiSort = MemberSort | "recent";
const SCOPES: { key: Scope; label: string }[] = [
  { key: "all", label: "Tümü" },
  { key: "favorites", label: "Favoriler" },
  { key: "manual", label: "Manuel kayıt" },
  { key: "members", label: "Üye notları" },
];
const SORTS: { key: KisiSort; label: string }[] = [...MEMBER_SORTS.map((s) => ({ key: s.key as KisiSort, label: s.label })), { key: "recent", label: "Son iletişim" }];

export interface KisilerHandle {
  rows: () => Person[];
}

const matchesQuery = (c: PersonalContact, q: string) => {
  if (!q) return true;
  const needle = lowerTr(q);
  const digits = digitsOf(q);
  const hay = [c.name, c.company, c.title, c.email, c.city, c.note, ...(c.tags || []), ...(c.emails || []).map((e) => e.value)].map(lowerTr).join(" ");
  if (hay.includes(needle)) return true;
  if (digits.length >= 3) return [c.phone, ...(c.phones || []).map((p) => p.value)].some((p) => digitsOf(p).includes(digits));
  return false;
};

export const KisilerView = forwardRef<
  KisilerHandle,
  {
    actions: ContactActions;
    query: UseQueryResult<{ items: PersonalContact[]; member_audiences?: Record<string, (number | string)[]> }>;
    audiences: Audience[];
    selection: Selection;
    scope: Scope;
    onScope: (s: Scope) => void;
    audience: string | null;
    onAudience: (id: string | null) => void;
    onCreate: () => void;
    bottomInset: number;
  }
>(function KisilerView({ actions, query, audiences, selection, scope, onScope, audience, onAudience, onCreate, bottomInset }, ref) {
  const router = useRouter();
  const log = useCallLog();
  const lastMap = useMemo(() => lastContactMap(log), [log]);
  const [q, setQ] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [sort, setSort] = useState<KisiSort>("name");
  const [hasPhone, setHasPhone] = useState(false);
  const [sheet, setSheet] = useState(false);

  const all = useMemo(() => query.data?.items ?? [], [query.data]);
  const memberAud = query.data?.member_audiences;
  const allTags = useMemo(() => [...new Set(all.flatMap((c) => c.tags || []))].sort((a, b) => a.localeCompare(b, "tr")), [all]);
  const manualAudiences = useMemo(() => audiences.filter((a) => !a.system), [audiences]);

  const people = useMemo(() => {
    const list = all.filter((c) => {
      if (scope === "manual" && c.member_user_id) return false;
      if (scope === "members" && !c.member_user_id) return false;
      if (scope === "favorites" && !c.favorite) return false;
      if (tag && !(c.tags || []).includes(tag)) return false;
      if (hasPhone && !(c.phone || c.phones?.length)) return false;
      if (audience) {
        const own = (c.audience_ids || []).map(String);
        const viaMember = c.member_user_id ? (memberAud?.[String(c.member_user_id)] || []).map(String) : [];
        if (!own.includes(audience) && !viaMember.includes(audience)) return false;
      }
      return matchesQuery(c, q);
    });
    const dir = (a: PersonalContact, b: PersonalContact) => {
      if (sort === "name") return a.name.localeCompare(b.name, "tr");
      if (sort === "name_desc") return b.name.localeCompare(a.name, "tr");
      if (sort === "recent") {
        const ka = a.member_user_id ? `u${a.member_user_id}` : `c${a.id}`;
        const kb = b.member_user_id ? `u${b.member_user_id}` : `c${b.id}`;
        return (lastMap.get(kb) ?? 0) - (lastMap.get(ka) ?? 0) || a.name.localeCompare(b.name, "tr");
      }
      const ta = a.createdAt ? Date.parse(a.createdAt) : 0;
      const tb = b.createdAt ? Date.parse(b.createdAt) : 0;
      return sort === "oldest" ? ta - tb : tb - ta;
    };
    return [...list].sort(dir).map(contactToPerson);
  }, [all, scope, tag, hasPhone, audience, memberAud, q, sort, lastMap]);

  useImperativeHandle(ref, () => ({ rows: () => people }), [people]);

  const audienceName = audience ? audiences.find((a) => String(a.id) === audience)?.name ?? "Kitle" : null;
  const filterCount = (scope !== "all" ? 1 : 0) + (tag ? 1 : 0) + (audience ? 1 : 0) + (hasPhone ? 1 : 0) + (sort !== "name" ? 1 : 0);
  const reset = () => {
    onScope("all");
    setTag(null);
    onAudience(null);
    setHasPhone(false);
    setSort("name");
  };

  const chips = filterCount ? (
    <View style={styles.chips}>
      {scope !== "all" ? <Chip label={SCOPES.find((s) => s.key === scope)?.label ?? ""} size="sm" selected onDismiss={() => onScope("all")} /> : null}
      {tag ? <Chip label={tag} icon="pricetag-outline" size="sm" selected onDismiss={() => setTag(null)} /> : null}
      {audienceName ? <Chip label={audienceName} icon="radio-outline" size="sm" selected onDismiss={() => onAudience(null)} /> : null}
      {hasPhone ? <Chip label="Telefonu olanlar" icon="call-outline" size="sm" selected onDismiss={() => setHasPhone(false)} /> : null}
      {sort !== "name" ? <Chip label={SORTS.find((s) => s.key === sort)?.label ?? ""} icon="swap-vertical-outline" size="sm" selected onDismiss={() => setSort("name")} /> : null}
    </View>
  ) : null;

  const header = (
    <View style={styles.header}>
      <ListControls
        search={q}
        onSearch={setQ}
        placeholder="Ad, telefon, kurum, etiket"
        filterCount={filterCount}
        onFilters={() => setSheet(true)}
        chips={chips}
        summary={query.data ? `${people.length} / ${all.length} kişi${sort === "name" && people.length > 20 ? " · harfe atlamak için sağ kenara dokun" : ""}` : null}
      />
    </View>
  );

  const empty = query.isLoading ? (
    <View style={styles.pad}>
      <SkeletonListRow count={6} />
    </View>
  ) : query.error ? (
    <View style={styles.pad}>
      <ErrorState error={query.error} onRetry={() => void query.refetch()} variant="inline" />
    </View>
  ) : (
    <View style={styles.pad}>
      <EmptyState
        variant="inline"
        icon={scope === "favorites" ? "star-outline" : "person-add-outline"}
        title={q || tag || audience || hasPhone ? "Aramaya uyan kişi yok" : scope === "favorites" ? "Henüz favori yok" : "Kişi kaydı yok"}
        body={
          q || tag || audience || hasPhone
            ? "Arama ya da süzgeci değiştir."
            : scope === "favorites"
              ? "Kişi kartındaki yıldızla favorilere ekleyebilirsin."
              : "Hakem, sponsor, saha yetkilisi gibi kişileri ekle; ara, yaz, not düş."
        }
        action={q || tag || audience || hasPhone ? { label: "Süzgeçleri temizle", onPress: () => { setQ(""); reset(); } } : { label: "Yeni kişi", onPress: onCreate }}
      />
    </View>
  );

  return (
    <>
      <LetterList<Person>
        data={people}
        nameOf={(p) => p.name}
        keyOf={(p) => p.id}
        rail={sort === "name" && people.length > 12}
        bottomInset={bottomInset}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        refreshing={query.isRefetching}
        onRefresh={() => void query.refetch()}
        initialNumToRender={14}
        renderItem={(p, i) => (
          <Reveal index={Math.min(i, 8)}>
            <PersonRow
              person={p}
              actions={actions}
              selecting={selection.active}
              selected={selection.has(p.id)}
              lastAt={lastMap.get(p.logKey)}
              onPress={() => router.push(p.route as never)}
              onSelect={() => (selection.active ? selection.toggle(p) : selection.start(p))}
            />
          </Reveal>
        )}
      />

      <BottomSheet
        visible={sheet}
        onClose={() => setSheet(false)}
        title="Süzgeç ve sıralama"
        snap="content"
        footer={
          <View style={styles.footer}>
            <Button label="Temizle" variant="ghost" onPress={reset} disabled={!filterCount} />
            <View style={styles.flex} />
            <Button label={`${people.length} kişiyi göster`} onPress={() => setSheet(false)} />
          </View>
        }
      >
        <Text style={styles.overline} {...textScale.badge}>{upperTR("Kapsam")}</Text>
        <View style={styles.wrap}>
          {SCOPES.map((s) => (
            <Chip key={s.key} label={s.label} selected={scope === s.key} onPress={() => onScope(s.key)} />
          ))}
        </View>
        {manualAudiences.length ? (
          <>
            <Text style={styles.overline} {...textScale.badge}>{upperTR("Kitle")}</Text>
            <View style={styles.wrap}>
              {manualAudiences.map((a) => (
                <Chip key={String(a.id)} label={a.name} count={a.count} icon="radio-outline" selected={audience === String(a.id)} onPress={() => onAudience(audience === String(a.id) ? null : String(a.id))} />
              ))}
            </View>
          </>
        ) : null}
        {allTags.length ? (
          <>
            <Text style={styles.overline} {...textScale.badge}>{upperTR("Etiket")}</Text>
            <View style={styles.wrap}>
              {allTags.map((t) => (
                <Chip key={t} label={t} icon="pricetag-outline" selected={tag === t} onPress={() => setTag(tag === t ? null : t)} />
              ))}
            </View>
          </>
        ) : null}
        <Text style={styles.overline} {...textScale.badge}>{upperTR("Sıralama")}</Text>
        <View style={styles.wrap}>
          {SORTS.map((s) => (
            <Chip key={s.key} label={s.label} selected={sort === s.key} onPress={() => setSort(s.key)} />
          ))}
        </View>
        <View style={styles.toggle}>
          <ToggleField label="Yalnız telefonu olanlar" value={hasPhone} onChange={setHasPhone} />
        </View>
      </BottomSheet>
    </>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { paddingBottom: space.xs, paddingRight: space.lg },
  pad: { paddingRight: space.lg, paddingTop: space.md },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  overline: { ...type.overline, color: colors.textTertiary, marginTop: space.lg, marginBottom: space.sm },
  toggle: { marginTop: space.md },
  footer: { flexDirection: "row", alignItems: "center", gap: space.sm },
});
