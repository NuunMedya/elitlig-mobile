/**
 * Rehber → ÜYELER (web Contacts.js "Kişiler" görünümünün üye kısmı).
 *
 * Kaynak: GET /api/tools/contacts/directory — "Üyeleri görüntüleme"
 * (users.view) yetkisi ve il kapsamı sunucuda uygulanır; sayfa sayfa gelir.
 * Süzgeç sayfası: kategori (sayılı), üyelik durumu, il, telefonu olanlar, son
 * 7 gün, "takıma göre" gruplama, sıralama. Ada göre sıralıyken harf atlama
 * şeridi çıkar (yüklü sayfalar içinde). Satırı kaydır: ara / WhatsApp; basılı
 * tut: çoklu seçim (toplu mesaj, CSV, kitle).
 *
 * Dışa aktarım süzgece uyan TÜM üyeleri sunucudan tek seferde (export=1) alır.
 */

import { useInfiniteQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React, { forwardRef, useImperativeHandle, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { OptionSheet } from "@/components/admin";
import { CountStrip } from "@/components/admin/team/ManageKit";
import { ToggleField } from "@/components/admin";
import { BottomSheet, Button, Chip, EmptyState, ErrorState, IconTile, Reveal, SkeletonListRow, TeamLogo, useToast } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import {
  CATEGORY_LABELS,
  listDirectory,
  MEMBER_SORTS,
  memberTeam,
  STATUS_LABELS,
  type DirectoryMember,
  type MemberCategory,
  type MemberSort,
  type MemberStatus,
  type PersonalContact,
} from "@/lib/api/admin/contacts";
import { colors, hairline, space, textScale, type, upperTR } from "@/theme";

import { lastContactMap, useCallLog } from "./callLog";
import { exportRows, personToExport, type ExportKind } from "./exports";
import { memberToPerson, type Person } from "./person";
import { LetterList } from "./shell/LetterList";
import { ListControls } from "./shell/ListControls";
import { PersonRow } from "./shell/PersonRow";
import type { Selection } from "./shell/useSelection";
import type { ContactActions } from "./useContactActions";


const PAGE_SIZE = 60;
type Category = "all" | MemberCategory;
const CATEGORIES: Category[] = ["all", "uye", "oyuncu", "takim_baskani", "yonetim"];

type Row = { kind: "header"; key: string; label: string; count: number } | { kind: "member"; key: string; person: Person };

export interface MembersTabHandle {
  exportAs: (kind: ExportKind) => Promise<void>;
  rows: () => Person[];
}

export const MembersTab = forwardRef<
  MembersTabHandle,
  { actions: ContactActions; cards: Map<number, PersonalContact>; selection: Selection; bottomInset: number; initialCategory?: Category }
>(function MembersTab({ actions, cards, selection, bottomInset, initialCategory = "all" }, ref) {
  const router = useRouter();
  const toast = useToast();
  const log = useCallLog();
  const lastMap = useMemo(() => lastContactMap(log), [log]);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState<Category>(initialCategory);
  const [sort, setSort] = useState<MemberSort>("name");
  const [status, setStatus] = useState<string | null>(null);
  const [city, setCity] = useState<string | null>(null);
  const [hasPhone, setHasPhone] = useState(false);
  const [newOnly, setNewOnly] = useState(false);
  const [byTeam, setByTeam] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [picker, setPicker] = useState<"status" | "city" | null>(null);

  const params = useMemo(
    () => ({ q, category: category === "all" ? null : category, sort, status, city, has_phone: hasPhone, new: newOnly }),
    [q, category, sort, status, city, hasPhone, newOnly]
  );

  const query = useInfiniteQuery({
    queryKey: ["admin", "contacts", "directory", params],
    queryFn: ({ pageParam }) => listDirectory({ ...params, page: pageParam, page_size: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
  });

  const members = useMemo(() => query.data?.pages.flatMap((p) => p.items) ?? [], [query.data]);
  const people = useMemo(() => members.map((m) => memberToPerson(m, cards.get(Number(m.id)))), [members, cards]);
  const first = query.data?.pages[0];
  const counts = first?.counts;

  const rows = useMemo<Row[]>(() => {
    if (!byTeam) return people.map((person) => ({ kind: "member", key: person.id, person }));
    // Takıma göre: takım adları alfabetik, takımsızlar en sonda; başkanlar önce.
    const map = new Map<string, Person[]>();
    people.forEach((p) => {
      const label = p.team?.name || "Takımsız";
      map.set(label, [...(map.get(label) ?? []), p]);
    });
    return [...map.entries()]
      .sort(([a], [b]) => Number(a === "Takımsız") - Number(b === "Takımsız") || a.localeCompare(b, "tr"))
      .flatMap(([label, list]) => [
        { kind: "header" as const, key: `h-${label}`, label, count: list.length },
        ...[...list].sort((x, y) => Number(Boolean(y.team?.captain)) - Number(Boolean(x.team?.captain))).map((person) => ({ kind: "member" as const, key: person.id, person })),
      ]);
  }, [people, byTeam]);

  useImperativeHandle(ref, () => ({
    rows: () => people,
    exportAs: async (kind) => {
      try {
        const all = await listDirectory({ ...params, export: true });
        const list = all.items.map((m) => personToExport(memberToPerson(m, cards.get(Number(m.id)))));
        await exportRows(kind, list, `rehber-${category === "all" ? "tumu" : CATEGORY_LABELS[category]}`, actions);
      } catch (error) {
        toast.show({ message: errorText(error, "Dışa aktarılamadı."), tone: "danger" });
      }
    },
  }));

  const filterCount = (category !== "all" ? 1 : 0) + (status ? 1 : 0) + (city ? 1 : 0) + (hasPhone ? 1 : 0) + (newOnly ? 1 : 0) + (byTeam ? 1 : 0) + (sort !== "name" ? 1 : 0);
  const reset = () => {
    setCategory("all");
    setStatus(null);
    setCity(null);
    setHasPhone(false);
    setNewOnly(false);
    setByTeam(false);
    setSort("name");
  };
  const anyFilter = Boolean(q) || filterCount > 0;
  const countOf = (key: Category) => (counts ? (key === "all" ? counts.all : counts[key]) : undefined);

  const chips = filterCount ? (
    <View style={styles.chips}>
      {category !== "all" ? <Chip label={CATEGORY_LABELS[category]} size="sm" selected onDismiss={() => setCategory("all")} /> : null}
      {status ? <Chip label={STATUS_LABELS[status as MemberStatus] ?? status} size="sm" selected onDismiss={() => setStatus(null)} /> : null}
      {city ? <Chip label={city} icon="location-outline" size="sm" selected onDismiss={() => setCity(null)} /> : null}
      {hasPhone ? <Chip label="Telefonu olanlar" icon="call-outline" size="sm" selected onDismiss={() => setHasPhone(false)} /> : null}
      {newOnly ? <Chip label="Son 7 gün" icon="sparkles-outline" size="sm" selected onDismiss={() => setNewOnly(false)} /> : null}
      {byTeam ? <Chip label="Takıma göre" icon="layers-outline" size="sm" selected onDismiss={() => setByTeam(false)} /> : null}
      {sort !== "name" ? <Chip label={MEMBER_SORTS.find((s) => s.key === sort)?.label ?? ""} icon="swap-vertical-outline" size="sm" selected onDismiss={() => setSort("name")} /> : null}
    </View>
  ) : null;

  const header = (
    <View style={styles.header}>
      {counts ? (
        <CountStrip
          items={[
            { key: "all", label: "Üye", value: counts.all, icon: "people-outline", selected: category === "all" && !newOnly, onPress: () => { setCategory("all"); setNewOnly(false); } },
            { key: "oyuncu", label: "Oyuncu", value: counts.oyuncu, tone: "info", icon: "football-outline", selected: category === "oyuncu", onPress: () => setCategory(category === "oyuncu" ? "all" : "oyuncu") },
            { key: "baskan", label: "Başkan", value: counts.takim_baskani, tone: "brand", icon: "shield-half-outline", selected: category === "takim_baskani", onPress: () => setCategory(category === "takim_baskani" ? "all" : "takim_baskani") },
            { key: "new", label: "Bu hafta", value: counts.new_week, tone: "win", icon: "sparkles-outline", selected: newOnly, onPress: () => setNewOnly((v) => !v) },
          ]}
        />
      ) : null}
      <ListControls
        search={q}
        onSearch={setQ}
        placeholder="Ad, kullanıcı adı, telefon, takım"
        filterCount={filterCount}
        onFilters={() => setSheet(true)}
        chips={chips}
        summary={first ? `${members.length} / ${first.total} üye gösteriliyor` : null}
        delay={350}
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
        icon="people-outline"
        title={anyFilter ? "Aramaya uyan üye yok" : "Rehber boş"}
        body={anyFilter ? "Arama ya da süzgeci değiştir." : "Kapsamındaki üyeler burada görünür."}
        action={anyFilter ? { label: "Süzgeçleri temizle", onPress: () => { setQ(""); reset(); } } : undefined}
      />
    </View>
  );

  return (
    <>
      <LetterList<Row>
        data={rows}
        nameOf={(r) => (r.kind === "member" ? r.person.name : "")}
        keyOf={(r) => r.key}
        rail={sort === "name" && !byTeam && rows.length > 12}
        bottomInset={bottomInset}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        refreshing={query.isRefetching && !query.isFetchingNextPage}
        onRefresh={() => void query.refetch()}
        onEndReached={() => query.hasNextPage && void query.fetchNextPage()}
        onEndReachedThreshold={0.6}
        ListFooterComponent={query.isFetchingNextPage ? <SkeletonListRow count={2} /> : null}
        initialNumToRender={14}
        renderItem={(r, i) =>
          r.kind === "header" ? (
            <View style={styles.groupHead}>
              {r.label === "Takımsız" ? <IconTile icon="people-outline" tone="neutral" size={26} glow={false} /> : <TeamLogo name={r.label} size={26} />}
              <Text style={styles.groupTitle} numberOfLines={1} {...textScale.dense}>
                {upperTR(r.label)}
              </Text>
              <View style={styles.groupLine} />
              <Text style={styles.groupCount} {...textScale.badge}>
                {r.count}
              </Text>
            </View>
          ) : (
            <Reveal index={Math.min(i, 8)}>
              <PersonRow
                person={r.person}
                actions={actions}
                selecting={selection.active}
                selected={selection.has(r.person.id)}
                lastAt={lastMap.get(r.person.logKey)}
                hideTeam={byTeam}
                onPress={() => router.push(r.person.route as never)}
                onSelect={() => (selection.active ? selection.toggle(r.person) : selection.start(r.person))}
              />
            </Reveal>
          )
        }
      />

      <BottomSheet
        visible={sheet}
        onClose={() => setSheet(false)}
        title="Süzgeç ve sıralama"
        snap="content"
        footer={
          <View style={styles.footer}>
            <Button label="Temizle" variant="ghost" onPress={reset} disabled={!filterCount} />
            <View style={styles.flexOne} />
            <Button label={first ? `${first.total} üyeyi göster` : "Göster"} onPress={() => setSheet(false)} />
          </View>
        }
      >
        <Text style={styles.overline} {...textScale.badge}>{upperTR("Tür")}</Text>
        <View style={styles.wrap}>
          {CATEGORIES.map((key) => (
            <Chip key={key} label={key === "all" ? "Tümü" : CATEGORY_LABELS[key]} count={countOf(key)} selected={category === key} onPress={() => setCategory(key)} />
          ))}
        </View>
        <Text style={styles.overline} {...textScale.badge}>{upperTR("Durum ve il")}</Text>
        <View style={styles.wrap}>
          <Chip label={status ? STATUS_LABELS[status as MemberStatus] ?? status : "Tüm durumlar"} selected={Boolean(status)} onPress={() => setPicker("status")} onDismiss={status ? () => setStatus(null) : undefined} />
          {first?.cities?.length || city ? (
            <Chip label={city ?? "Tüm iller"} icon="location-outline" selected={Boolean(city)} onPress={() => setPicker("city")} onDismiss={city ? () => setCity(null) : undefined} />
          ) : null}
        </View>
        <Text style={styles.overline} {...textScale.badge}>{upperTR("Sıralama")}</Text>
        <View style={styles.wrap}>
          {MEMBER_SORTS.map((s) => (
            <Chip key={s.key} label={s.label} selected={sort === s.key} onPress={() => setSort(s.key)} />
          ))}
        </View>
        <View style={styles.toggles}>
          <ToggleField label="Yalnız telefonu olanlar" value={hasPhone} onChange={setHasPhone} />
          <ToggleField label="Son 7 gün katılanlar" value={newOnly} onChange={setNewOnly} />
          <ToggleField label="Takıma göre grupla" value={byTeam} onChange={setByTeam} />
        </View>
      </BottomSheet>

      <OptionSheet<string>
        visible={picker === "status"}
        onClose={() => setPicker(null)}
        title="Üyelik durumu"
        options={Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label }))}
        value={status}
        clearable
        onSelect={(v) => setStatus((v as string | null) ?? null)}
      />
      <OptionSheet<string>
        visible={picker === "city"}
        onClose={() => setPicker(null)}
        title="İl"
        options={(first?.cities ?? []).map((c) => ({ value: c, label: c }))}
        value={city}
        clearable
        searchable
        onSelect={(v) => setCity((v as string | null) ?? null)}
      />
    </>
  );
});

const styles = StyleSheet.create({
  flexOne: { flex: 1 },
  header: { gap: space.sm, paddingBottom: space.xs, paddingRight: space.lg },
  pad: { paddingRight: space.lg, paddingTop: space.md },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  overline: { ...type.overline, color: colors.textTertiary, marginTop: space.lg, marginBottom: space.sm },
  toggles: { marginTop: space.md, gap: space.xs },
  footer: { flexDirection: "row", alignItems: "center", gap: space.sm },
  groupHead: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingTop: space.md, paddingBottom: space.xxs, paddingRight: space.lg },
  groupTitle: { ...type.overline, color: colors.textSecondary, flexShrink: 1 },
  groupLine: { flex: 1, height: hairline, backgroundColor: colors.separator },
  groupCount: { ...type.numSmStrong, color: colors.textTertiary },
});
