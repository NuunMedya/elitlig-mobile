/**
 * H2H · OYUNCU KIYASI — takım kıyasının altında iki oyuncuyu yan yana koyar.
 *
 * Her takımın kadrosu, seçili kapsamın oyuncu sıralamasından (`/api/oyuncu-listesi`,
 * Lig sekmesiyle aynı önbellek anahtarı) `teamId`/takım adıyla süzülür. İlk
 * açılışta her takımın en çok gol atanı varsayılan seçilir. Yuvaya dokununca
 * alt sayfa açılır: boşken o takımın kadrosu, yazınca kapsamdaki herkes.
 *
 * Satırlar yalnız API'nin gerçekten verdiği alanlardır: maç, gol, maç başı gol,
 * maç başı puan, kart, piyasa değeri. Asist kasten GÖSTERİLMEZ.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { memo, useCallback, useMemo, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import {
  Avatar,
  BottomSheet,
  EmptyState,
  ErrorState,
  IconTile,
  Input,
  SkeletonCard,
  Touchable,
} from "@/components/ui";
import { DUEL_A, DUEL_B, DuelBar } from "@/components/teampage/ProfileKit";
import { getPlayerRankings } from "@/lib/api/players";
import {
  getMarketValue,
  marketValueKey,
  num,
  round1,
  tally,
  type Metric,
} from "@/lib/playerCompare";
import { queryKeys } from "@/lib/queryKeys";
import { useScope } from "@/providers/ScopeProvider";
import type { PlayerRankRow } from "@/lib/types";
import { colors, hairline, layout, radius, space, textScale, type, upperTR } from "@/theme";

type Side = "a" | "b";

export interface DuelTeam {
  id: number | null;
  name: string;
}

const norm = (v?: string | null) => String(v ?? "").trim().toLocaleLowerCase("tr-TR");

function fold(value: string): string {
  return value
    .replace(/[İIı]/g, "i")
    .toLocaleLowerCase("tr-TR")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

function inTeam(row: PlayerRankRow, team: DuelTeam): boolean {
  if (team.id && Number(row.teamId)) return Number(row.teamId) === team.id;
  return norm(row.teamName) === norm(team.name);
}

/** Piyasa değeri satırı için kısa birim. */
function marketRow(a: number | null, b: number | null, currency: string): Metric | null {
  if (a == null && b == null) return null;
  const max = Math.max(a ?? 0, b ?? 0);
  const div = max >= 1_000_000 ? 1_000_000 : max >= 1_000 ? 1_000 : 1;
  return {
    key: "mv",
    label: `Piyasa değeri (${currency === "TRY" ? "₺" : currency})`,
    a: round1((a ?? 0) / div),
    b: round1((b ?? 0) / div),
    unit: div === 1_000_000 ? " Mn" : div === 1_000 ? " bin" : "",
    neutral: a == null || b == null,
  };
}

function useMarket(id: number | null) {
  return useQuery({
    queryKey: marketValueKey(id ?? 0),
    queryFn: () => getMarketValue(id as number),
    enabled: Boolean(id),
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function PlayerDuelSection({ teamA, teamB }: { teamA: DuelTeam; teamB: DuelTeam }) {
  const scope = useScope();
  const scopeKey = useMemo(
    () => ({
      cityId: scope.cityId ?? undefined,
      leagueId: scope.leagueId ?? undefined,
      seasonId: scope.seasonId ?? undefined,
    }),
    [scope.cityId, scope.leagueId, scope.seasonId],
  );
  const rankingsQuery = useQuery({
    queryKey: queryKeys.playerRankings(scopeKey, "topScorers"),
    queryFn: () => getPlayerRankings(scopeKey, "topScorers"),
    enabled: scope.ready,
    staleTime: 60_000,
  });
  const all = rankingsQuery.data?.players;

  const rosterA = useMemo(() => (all ?? []).filter((r) => inTeam(r, teamA)), [all, teamA]);
  const rosterB = useMemo(() => (all ?? []).filter((r) => inTeam(r, teamB)), [all, teamB]);

  /* Kullanıcı seçimi; yoksa takımın gol kralı (liste gol sırasıdır). */
  const [chosen, setChosen] = useState<Record<Side, number | null>>({ a: null, b: null });
  const [picking, setPicking] = useState<Side | null>(null);

  const byId = useCallback((id: number | null) => (id ? (all ?? []).find((r) => Number(r.id) === id) ?? null : null), [all]);
  const rowA = byId(chosen.a) ?? rosterA[0] ?? null;
  const rowB = byId(chosen.b) ?? rosterB[0] ?? null;

  const marketA = useMarket(rowA ? Number(rowA.id) : null);
  const marketB = useMarket(rowB ? Number(rowB.id) : null);

  const metrics = useMemo<Metric[]>(() => {
    if (!rowA || !rowB) return [];
    const list: Metric[] = [
      { key: "m", label: "Maç", a: num(rowA.matches), b: num(rowB.matches) },
      { key: "g", label: "Gol", a: num(rowA.goals), b: num(rowB.goals) },
      { key: "gpm", label: "Maç başı gol", a: round1(num(rowA.goalsPerMatch)), b: round1(num(rowB.goalsPerMatch)) },
      { key: "ppm", label: "Maç başı puan", a: round1(num(rowA.pointsPerMatch)), b: round1(num(rowB.pointsPerMatch)) },
      { key: "y", label: "Sarı kart", a: num(rowA.yellow), b: num(rowB.yellow), lowerIsBetter: true },
      { key: "r", label: "Kırmızı kart", a: num(rowA.red), b: num(rowB.red), lowerIsBetter: true },
    ];
    const mvA = marketA.data && Number.isFinite(Number(marketA.data.currentValue)) ? Number(marketA.data.currentValue) : null;
    const mvB = marketB.data && Number.isFinite(Number(marketB.data.currentValue)) ? Number(marketB.data.currentValue) : null;
    const mv = marketRow(mvA, mvB, marketA.data?.currency ?? marketB.data?.currency ?? "TRY");
    if (mv) list.push(mv);
    return list;
  }, [marketA.data, marketB.data, rowA, rowB]);

  const score = useMemo(() => tally(metrics), [metrics]);

  const pick = useCallback(
    (id: number) => {
      if (!picking) return;
      setChosen((prev) => ({ ...prev, [picking]: id }));
      setPicking(null);
    },
    [picking],
  );
  const swap = useCallback(() => {
    /* Takımlar sabit; "değiştir" iki yuvayı birbirine çevirmez, varsayılana döner. */
    setChosen({ a: null, b: null });
  }, []);
  const closePicker = useCallback(() => setPicking(null), []);

  const body = !scope.ready ? (
    <EmptyState variant="inline" compact icon="location-outline" title="Kapsam seçilmedi" body="Oyuncu kıyası için önce bir lig seç." />
  ) : rankingsQuery.isLoading ? (
    <SkeletonCard lines={5} />
  ) : rankingsQuery.isError && !rankingsQuery.data ? (
    <ErrorState variant="inline" error={rankingsQuery.error} onRetry={rankingsQuery.refetch} />
  ) : (
    <>
      <View style={styles.slots}>
        <Slot side="a" row={rowA} onPress={() => setPicking("a")} />
        <Text style={styles.vs} {...textScale.badge}>
          VS
        </Text>
        <Slot side="b" row={rowB} onPress={() => setPicking("b")} />
      </View>
      {rowA && rowB ? (
        <View style={styles.bars}>
          {metrics.map((m) => (
            <DuelBar key={m.key} label={m.label} a={m.a} b={m.b} unit={m.unit} lowerIsBetter={m.lowerIsBetter} neutral={m.neutral} />
          ))}
          <Text style={styles.foot} {...textScale.dense}>
            Rakamlar seçili şehir · lig · sezondan; piyasa değeri oyuncu profilinden.
          </Text>
        </View>
      ) : (
        <EmptyState
          variant="inline"
          compact
          icon="people-outline"
          title="Oyuncu bulunamadı"
          body="Bu kapsamda takımlardan birinin oyuncu verisi yok. Yuvaya dokunup herhangi bir oyuncu seçebilirsin."
        />
      )}
    </>
  );

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <IconTile icon="person" tone="cyan" size={32} glow={false} />
        <Text style={styles.title} numberOfLines={1} {...textScale.dense}>
          Oyuncu kıyası
        </Text>
        {rowA && rowB ? (
          <View style={styles.score}>
            <Text style={[styles.scoreNum, score.a > score.b ? styles.scoreA : null]} {...textScale.badge}>
              {score.a}
            </Text>
            <Text style={styles.scoreDash} {...textScale.badge}>
              –
            </Text>
            <Text style={[styles.scoreNum, score.b > score.a ? styles.scoreB : null]} {...textScale.badge}>
              {score.b}
            </Text>
          </View>
        ) : null}
        {chosen.a || chosen.b ? (
          <Touchable
            feedback="icon"
            haptic="selection"
            onPress={swap}
            style={styles.reset}
            accessibilityRole="button"
            accessibilityLabel="Gol krallarına dön"
          >
            <Ionicons name="refresh" size={16} color={colors.textSecondary} />
          </Touchable>
        ) : null}
      </View>
      {body}

      <PlayerPicker
        visible={picking != null}
        side={picking ?? "a"}
        team={picking === "b" ? teamB : teamA}
        roster={picking === "b" ? rosterB : rosterA}
        all={all ?? []}
        excludeId={picking === "a" && rowB ? Number(rowB.id) : picking === "b" && rowA ? Number(rowA.id) : null}
        onPick={pick}
        onClose={closePicker}
      />
    </View>
  );
}

/** Yuva: avatar, ad, takım. Dokununca seçici açılır. */
const Slot = memo(function Slot({ side, row, onPress }: { side: Side; row: PlayerRankRow | null; onPress: () => void }) {
  const color = side === "a" ? DUEL_A : DUEL_B;
  return (
    <Touchable
      feedback="card"
      haptic="selection"
      onPress={onPress}
      style={[styles.slot, { borderColor: color }]}
      accessibilityRole="button"
      accessibilityLabel={row ? `${row.name}, oyuncuyu değiştir` : "Oyuncu seç"}
    >
      {row ? (
        <>
          <Avatar name={row.name} image={row.image ?? null} size={48} />
          <Text style={styles.slotName} numberOfLines={2} {...textScale.dense}>
            {upperTR(row.name)}
          </Text>
          {row.teamName ? (
            <Text style={styles.slotMeta} numberOfLines={1} {...textScale.dense}>
              {upperTR(row.teamName)}
            </Text>
          ) : null}
        </>
      ) : (
        <>
          <Ionicons name="add-circle-outline" size={32} color={colors.textTertiary} />
          <Text style={styles.slotMeta} {...textScale.dense}>
            Oyuncu seç
          </Text>
        </>
      )}
      <View style={styles.slotChange}>
        <Ionicons name="repeat" size={10} color={colors.textTertiary} />
        <Text style={styles.slotChangeText} {...textScale.badge}>
          {upperTR("Değiştir")}
        </Text>
      </View>
    </Touchable>
  );
});

/* ── Seçici ── */

function PlayerPicker({
  visible,
  side,
  team,
  roster,
  all,
  excludeId,
  onPick,
  onClose,
}: {
  visible: boolean;
  side: Side;
  team: DuelTeam;
  roster: PlayerRankRow[];
  all: PlayerRankRow[];
  excludeId: number | null;
  onPick: (id: number) => void;
  onClose: () => void;
}) {
  const [term, setTerm] = useState("");
  const needle = fold(term.trim());
  const searching = needle.length >= 2;

  const list = useMemo(() => {
    const pool = (searching ? all : roster).filter((r) => Number(r.id) !== excludeId);
    if (!searching) return pool;
    return pool
      .filter((r) => fold(r.name ?? "").includes(needle) || fold(r.teamName ?? "").includes(needle))
      .slice(0, 50);
  }, [all, excludeId, needle, roster, searching]);

  const close = useCallback(() => {
    setTerm("");
    onClose();
  }, [onClose]);
  const choose = useCallback(
    (id: number) => {
      setTerm("");
      onPick(id);
    },
    [onPick],
  );

  return (
    <BottomSheet
      visible={visible}
      onClose={close}
      title={side === "a" ? "Birinci oyuncu" : "İkinci oyuncu"}
      snap="full"
      scrollable={false}
    >
      <View style={styles.pickerBody}>
        <Input
          variant="search"
          size="sm"
          value={term}
          onChangeText={setTerm}
          placeholder="Tüm oyuncularda ara"
          autoCorrect={false}
          returnKeyType="search"
        />
        <Text style={styles.pickerLabel} {...textScale.badge}>
          {upperTR(searching ? "Arama sonuçları" : `${team.name} kadrosu`)}
        </Text>
        <FlatList
          data={list}
          keyExtractor={(r) => String(r.id)}
          keyboardShouldPersistTaps="handled"
          style={styles.pickerList}
          ItemSeparatorComponent={PickerSeparator}
          renderItem={({ item }) => <PickerRow row={item} onPick={choose} />}
          ListEmptyComponent={
            <EmptyState
              variant="inline"
              compact
              icon="search-outline"
              title="Oyuncu bulunamadı"
              body={searching ? "Bu ada uyan oyuncu yok." : "Bu takımın kapsamda oyuncu verisi yok; yazarak tüm oyuncularda ara."}
            />
          }
        />
      </View>
    </BottomSheet>
  );
}

const PickerSeparator = () => <View style={styles.pickerSeparator} />;

const PickerRow = memo(function PickerRow({ row, onPick }: { row: PlayerRankRow; onPick: (id: number) => void }) {
  const press = useCallback(() => onPick(Number(row.id)), [onPick, row.id]);
  const meta = [row.teamName ? upperTR(row.teamName) : null, `${num(row.matches)} maç · ${num(row.goals)} gol`]
    .filter(Boolean)
    .join(" · ");
  return (
    <Touchable
      feedback="row"
      haptic="selection"
      onPress={press}
      style={styles.pickerRow}
      accessibilityRole="button"
      accessibilityLabel={`${row.name}, ${meta}`}
    >
      <Avatar name={row.name} image={row.image ?? null} size={layout.crestLg} />
      <View style={styles.pickerRowBody}>
        <Text style={styles.pickerName} numberOfLines={1} {...textScale.dense}>
          {upperTR(row.name)}
        </Text>
        <Text style={styles.pickerMeta} numberOfLines={1} {...textScale.dense}>
          {meta}
        </Text>
      </View>
    </Touchable>
  );
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface1,
    borderWidth: hairline,
    borderColor: colors.border,
    borderRadius: radius.xl,
    padding: space.lg,
    gap: space.md,
  },
  head: { flexDirection: "row", alignItems: "center", gap: space.sm },
  title: { ...type.h2, color: colors.textPrimary, flex: 1 },
  score: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: space.xxs,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
  },
  scoreNum: { ...type.scoreXs, color: colors.textSecondary },
  scoreA: { color: colors.accentText },
  scoreB: { color: colors.brandAccent },
  scoreDash: { ...type.scoreXs, color: colors.textTertiary },
  reset: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface2,
  },
  slots: { flexDirection: "row", alignItems: "center", gap: space.sm },
  vs: { ...type.overline, color: colors.textTertiary },
  slot: {
    flex: 1,
    alignItems: "center",
    gap: space.xs,
    paddingVertical: space.md,
    paddingHorizontal: space.sm,
    borderRadius: radius.xl,
    borderWidth: 1.5,
    backgroundColor: colors.surface2,
    minHeight: 132,
    justifyContent: "center",
  },
  slotName: { ...type.label, color: colors.textPrimary, textAlign: "center" },
  slotMeta: { ...type.caption, color: colors.textTertiary, textAlign: "center" },
  slotChange: { flexDirection: "row", alignItems: "center", gap: space.xxs },
  slotChangeText: { ...type.overline, color: colors.textTertiary },
  bars: { gap: space.xs },
  foot: { ...type.caption, color: colors.textTertiary, paddingTop: space.xs },

  pickerBody: { flex: 1, gap: space.sm },
  pickerLabel: { ...type.overline, color: colors.textTertiary, paddingHorizontal: space.xxs },
  pickerList: { flex: 1 },
  pickerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.m,
    minHeight: 52,
    paddingVertical: space.s,
  },
  pickerRowBody: { flex: 1, minWidth: 0 },
  pickerName: { ...type.label, color: colors.textPrimary },
  pickerMeta: { ...type.caption, color: colors.textTertiary },
  pickerSeparator: {
    height: hairline,
    backgroundColor: colors.separator,
    marginLeft: layout.crestLg + space.m,
  },
});
