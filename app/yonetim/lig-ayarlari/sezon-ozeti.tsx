/**
 * SEZON ÖZETİ — gruplarda kim kimle oynadı, kimle maçı kaldı
 * (web /editor/sezon-ozeti, editor_pages/groups/SeasonMeetings.js).
 *
 * NOT: app/sezon-ozeti.tsx oyuncunun kariyer hikâyesidir; bu ekran lig
 * yönetiminin fikstür planlama ipucudur.
 *
 * Renkler (renk tek başına anlam taşımasın diye her çipte metin/sayaç var):
 *   yeşil     grupta, maç yaptı          (yayınlanmış maç)
 *   mavi      grupta, maçı ayarlandı     (henüz oynanmadı)
 *   gri       grupta, maçı kaldı         (hiç oynamadılar)
 *   kırmızı   grup dışı, maç yaptı
 *
 * Lig → sezon alttan açılan seçicilerle seçilir; arama ve "yalnız maçı
 * kalanlar" süzgeci istemcidedir. Takım satırına dokununca rakip çipleri açılır.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { AdminScreen, SelectField, ToggleField } from "@/components/admin";
import { EmptyState, ErrorState, Input, SkeletonCard, TeamLogo, Touchable, toneColors, useRefresh, withAlpha, type Tone } from "@/components/ui";
import { leagueOptionsLoader, seasonOptionsLoader } from "@/lib/api/admin/lookups";
import { getSeasonMeetings, type MeetingGroup, type MeetingOpponent, type MeetingOutside, type MeetingState, type MeetingTeam } from "@/lib/api/seasonGroups";
import { mediaUrl } from "@/lib/format";
import { useAuth } from "@/providers/AuthProvider";
import { frame, colors, hairline, layout, radius, space, textScale, type } from "@/theme";

const PERMS = ["groups.view"];

const STATE_TONE: Record<MeetingState | "outside", Tone> = { played: "win", scheduled: "info", none: "neutral", outside: "danger" };
const STATE_LABEL: Record<MeetingState, string> = { played: "Maç yaptı", scheduled: "Maçı ayarlandı", none: "Maçı kaldı" };

const norm = (value: unknown) => String(value || "").toLocaleLowerCase("tr-TR");
const dateText = (iso?: string | null) => {
  if (!iso) return "";
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  return y && m && d ? `${d}.${m}.${y}` : "";
};
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default function SeasonMeetingsScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const params = useLocalSearchParams<{ lig?: string; sezon?: string }>();
  const leagueId = Number(first(params.lig)) || null;
  const seasonId = Number(first(params.sezon)) || null;
  const [query, setQuery] = useState("");
  const [onlyMissing, setOnlyMissing] = useState(false);

  const meetings = useQuery({
    queryKey: ["admin", "season-meetings", seasonId],
    queryFn: () => getSeasonMeetings(seasonId as number),
    enabled: seasonId != null,
    staleTime: 30_000,
    retry: false,
  });
  const refresh = useRefresh(meetings.refetch, { refreshing: meetings.isRefetching });

  const groups = useMemo(
    () => (meetings.data?.groups ?? []).filter((g) => g.teams.length || !onlyMissing),
    [meetings.data, onlyMissing],
  );

  return (
    <AdminScreen title="Sezon özeti" subtitle="Grup içi karşılaşmalar" permission={PERMS} scroll={false}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" refreshControl={seasonId ? refresh.control : undefined}>
        <Text style={styles.intro} {...textScale.long}>
          Gruplarda hangi takım kimle oynadı, kimle maçı kaldı, grubu dışından kimle oynadı: fikstür planlarken ipucu.
        </Text>
        <SelectField<number>
          label="Lig"
          value={leagueId}
          onChange={(v) => router.setParams({ lig: v ? String(v) : "", sezon: "" })}
          loadOptions={leagueOptionsLoader(user)}
          queryKey={["admin", "meetings", "leagues"]}
          placeholder="Lig seçin"
          icon="trophy-outline"
        />
        <SelectField<number>
          label="Sezon"
          value={seasonId}
          onChange={(v) => router.setParams({ sezon: v ? String(v) : "" })}
          loadOptions={seasonOptionsLoader(user, { leagueId })}
          queryKey={["admin", "meetings", "seasons", leagueId ?? 0]}
          placeholder="Sezon seçin"
          icon="calendar-outline"
        />
        <Input variant="search" value={query} onChangeText={setQuery} placeholder="Takım ara" leadingIcon="search" returnKeyType="search" />
        <ToggleField label="Yalnız maçı kalanlar" value={onlyMissing} onChange={setOnlyMissing} hint="Grup içinde henüz karşılaşmadığı takım olan takımlar." />
        <Legend />

        {!seasonId ? (
          <EmptyState variant="inline" icon="layers-outline" title="Lig ve sezon seçin" body="Özetini görmek istediğiniz sezonu seçince gruplar burada görünür." />
        ) : meetings.isLoading ? (
          <>
            <SkeletonCard lines={4} />
            <SkeletonCard lines={4} />
          </>
        ) : meetings.isError ? (
          <ErrorState error={meetings.error} onRetry={meetings.refetch} variant="inline" />
        ) : !meetings.data?.groups.length ? (
          <EmptyState variant="inline" icon="grid-outline" title="Bu sezonda grup tanımlanmamış" body="Gruplar Lig statüsü ekranından kurulur." />
        ) : (
          groups.map((group) => <GroupCard key={group.group_id} group={group} query={query} onlyMissing={onlyMissing} />)
        )}
      </ScrollView>
    </AdminScreen>
  );
}

function Legend() {
  const items: { key: MeetingState | "outside"; label: string }[] = [
    { key: "played", label: "Grupta, maç yaptı" },
    { key: "scheduled", label: "Grupta, maçı ayarlandı" },
    { key: "none", label: "Grupta, maçı kaldı" },
    { key: "outside", label: "Grup dışı" },
  ];
  return (
    <View style={styles.legend} accessibilityLabel="Renk açıklaması">
      {items.map((i) => (
        <ChipTag key={i.key} tone={STATE_TONE[i.key]} label={i.label} />
      ))}
    </View>
  );
}

function ChipTag({ tone, label, dashed, extra }: { tone: Tone; label: string; dashed?: boolean; extra?: string }) {
  const t = toneColors(tone);
  return (
    <View style={[styles.tag, { backgroundColor: t.dim, borderColor: withAlpha(t.fg, 0.5) }, dashed ? styles.tagDashed : null]}>
      <Text style={[styles.tagText, { color: t.fg }]} {...textScale.badge}>
        {label}
        {extra ? ` ${extra}` : ""}
      </Text>
    </View>
  );
}

function OpponentChip({ item }: { item: MeetingOpponent }) {
  return <ChipTag tone={STATE_TONE[item.state]} dashed={item.state === "scheduled"} label={item.team_name} extra={item.played > 1 ? `×${item.played}` : ""} />;
}

function OpponentList({ item }: { item: MeetingOpponent }) {
  const detail =
    item.state === "played"
      ? `${item.played} maç${item.last_score ? ` · son: ${item.last_score}` : ""}${item.last_date ? ` · ${dateText(item.last_date)}` : ""}`
      : item.state === "scheduled"
        ? `Ayarlandı${item.last_date ? ` · ${dateText(item.last_date)}` : ""}`
        : "Maçı kaldı";
  return (
    <View style={styles.oppRow}>
      <OpponentChip item={item} />
      <Text style={styles.muted} {...textScale.dense}>
        {STATE_LABEL[item.state]} · {detail}
      </Text>
    </View>
  );
}

function OutsideRow({ item }: { item: MeetingOutside }) {
  const where = item.groups?.length ? `${item.groups.join(", ")} grubunda` : "bu sezonda grubu yok";
  const games = item.played ? `${item.played} maç${item.last_score ? ` · son: ${item.last_score}` : ""}` : `${item.scheduled} maç ayarlı`;
  return (
    <View style={styles.oppRow}>
      <ChipTag tone="danger" dashed={!item.played} label={item.team_name} extra={item.played > 1 ? `×${item.played}` : ""} />
      <Text style={styles.muted} {...textScale.dense}>
        Grup dışı ({where}) · {games}
      </Text>
    </View>
  );
}

function GroupCard({ group, query, onlyMissing }: { group: MeetingGroup; query: string; onlyMissing: boolean }) {
  const q = norm(query).trim();
  const rows = group.teams.filter(
    (team) =>
      (!onlyMissing || team.counts.missing > 0) &&
      (!q || norm(team.team_name).includes(q) || team.in_group.some((i) => norm(i.team_name).includes(q)) || team.outside.some((i) => norm(i.team_name).includes(q))),
  );
  const { totals } = group;
  const pct = (v: number) => (totals.pairs ? Math.round((v / totals.pairs) * 100) : 0);
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle} {...textScale.dense}>
        {group.group_name}
      </Text>
      <Text style={styles.muted} {...textScale.dense}>
        {totals.teams} takım · {totals.pairs} grup içi eşleşme
      </Text>
      <View style={styles.totals}>
        <ChipTag tone="win" label={`${totals.played} oynandı`} />
        <ChipTag tone="info" label={`${totals.scheduled} ayarlandı`} dashed />
        <ChipTag tone="neutral" label={`${totals.missing} kaldı`} />
      </View>
      <View style={styles.bar} accessibilityRole="image" accessibilityLabel={`${totals.played} oynandı, ${totals.scheduled} ayarlandı, ${totals.missing} kaldı`}>
        <View style={{ width: `${pct(totals.played)}%`, backgroundColor: toneColors("win").fg }} />
        <View style={{ width: `${pct(totals.scheduled)}%`, backgroundColor: toneColors("info").fg }} />
      </View>
      {rows.length === 0 ? (
        <Text style={styles.muted} {...textScale.dense}>
          {group.teams.length ? "Süzgece uyan takım yok." : "Bu gruba henüz takım atanmamış."}
        </Text>
      ) : (
        rows.map((team) => <TeamRow key={team.team_id} team={team} forceOpen={Boolean(q)} />)
      )}
    </View>
  );
}

function TeamRow({ team, forceOpen }: { team: MeetingTeam; forceOpen: boolean }) {
  const [open, setOpen] = useState(false);
  const expanded = open || forceOpen;
  const c = team.counts;
  return (
    <View style={styles.teamBox}>
      <Touchable feedback="row" onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded }} accessibilityLabel={`${team.team_name}, ${c.played}/${c.group_size} oynadı, ${c.missing} kaldı`} style={styles.teamHead}>
        <TeamLogo name={team.team_name} logo={mediaUrl(team.logo || "")} size={34} />
        <View style={styles.flex}>
          <Text style={styles.teamName} numberOfLines={1} {...textScale.dense}>
            {team.team_name}
          </Text>
          <Text style={styles.muted} numberOfLines={2} {...textScale.dense}>
            {c.played}/{c.group_size} oynadı
            {c.scheduled ? ` · ${c.scheduled} ayarlı` : ""}
            {c.missing ? ` · ${c.missing} kaldı` : ""}
            {c.outside ? ` · ${c.outside} grup dışı` : ""}
          </Text>
        </View>
        <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={18} color={colors.textTertiary} />
      </Touchable>
      {/* Kapalıyken çipler özet verir; açılınca her rakibin ayrıntısı. */}
      {expanded ? (
        <View style={styles.detail}>
          {team.in_group.length ? team.in_group.map((i) => <OpponentList key={i.team_id} item={i} />) : <Text style={styles.muted} {...textScale.dense}>Grupta başka takım yok.</Text>}
          {team.outside.length ? (
            <>
              <Text style={styles.sub} {...textScale.dense}>
                GRUP DIŞI
              </Text>
              {team.outside.map((i) => (
                <OutsideRow key={i.team_id} item={i} />
              ))}
            </>
          ) : null}
        </View>
      ) : (
        <View style={styles.chips}>
          {team.in_group.map((i) => (
            <OpponentChip key={i.team_id} item={i} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  scroll: { ...frame.page, padding: layout.screenPadding, gap: space.md, paddingBottom: space.giant * 2 },
  intro: { ...type.caption, color: colors.textSecondary },
  muted: { ...type.caption, color: colors.textTertiary },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  tag: { paddingHorizontal: space.m, paddingVertical: space.xs, borderRadius: radius.pill, borderWidth: hairline },
  tagDashed: { borderStyle: "dashed" },
  tagText: { ...type.labelSm },
  card: { gap: space.sm, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  cardTitle: { ...type.h3, color: colors.textPrimary },
  totals: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  bar: { flexDirection: "row", height: 6, borderRadius: radius.pill, overflow: "hidden", backgroundColor: colors.surface3 },
  teamBox: { gap: space.xs, paddingTop: space.sm, borderTopWidth: hairline, borderTopColor: colors.border },
  teamHead: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 48 },
  teamName: { ...type.label, color: colors.textPrimary },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  detail: { gap: space.sm },
  oppRow: { gap: space.xxs, alignItems: "flex-start" },
  sub: { ...type.labelSm, color: colors.textTertiary, marginTop: space.xs },
});
