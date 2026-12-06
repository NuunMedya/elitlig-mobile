/**
 * Maç sayfasının topluluk kartları (Faz 4):
 *   DuelCard     yaklaşan maçta iki takımın Penaltı düellosu (routes/arena.js)
 *   FanVoteCard  biten maçta taraftar oylaması (routes/community.js)
 *   useMatchReactions  zaman tünelindeki olay tepkileri
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { memo, useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Avatar, Button, GradientBar, IconTile, Odometer, SectionHeader, Touchable, useToast } from "@/components/ui";
import {
  castFanVote,
  getDuel,
  getFanVote,
  getReactions,
  sendReaction,
  type FanVoteState,
  type Reaction,
  type ReactionState,
} from "@/lib/api/community";
import { formatDateShort, mediaUrl } from "@/lib/format";
import { ApiError } from "@/lib/http";
import { useAuth } from "@/providers/AuthProvider";
import { colors, fonts, hairline, radius, space, textScale, type, displayName } from "@/theme";
import { PaperCard } from "./parts";

/* ═══════════════════════════ DERBİ DÜELLOSU ═══════════════════════════ */

export const DuelCard = memo(function DuelCard({ matchId }: { matchId: number }) {
  const router = useRouter();
  const query = useQuery({ queryKey: ["arena", "duel", matchId], queryFn: () => getDuel(matchId), staleTime: 60_000, retry: false });
  const duel = query.data;
  if (!duel || duel.status === "upcoming") return null;
  const total = Math.max(1, duel.home.score + duel.away.score);
  const homeShare = duel.home.score / total;
  return (
    <>
      <SectionHeader title="Arena düellosu" meta={duel.status === "open" ? "Maça kadar açık" : "Sonuçlandı"} />
      <PaperCard padded>
        <Text style={styles.lede} {...textScale.long}>
          {`İki takımın oyuncuları maça kadar Penaltı'da yarışır. Takım puanı en iyi ${duel.rules.top} oyuncunun ortalaması.`}
        </Text>
        <View style={styles.scoreRow}>
          <SideScore name={duel.home.name} score={duel.home.score} lead={duel.leader === "home"} />
          <Text style={styles.vs} {...textScale.badge}>
            VS
          </Text>
          <SideScore name={duel.away.name} score={duel.away.score} lead={duel.leader === "away"} alignEnd />
        </View>
        <GradientBar value={duel.home.score + duel.away.score > 0 ? homeShare : 0.5} height={8} track={colors.slateSoft} style={styles.duelBar} />
        <Text style={styles.meta} {...textScale.dense}>
          {`${duel.home.participants} – ${duel.away.participants} oyuncu katıldı`}
        </Text>
        {duel.status === "open" ? (
          <Button label="Oyun merkezi" icon="game-controller" onPress={() => router.push("/(tabs)/oyunlar")} size="sm" />
        ) : null}
      </PaperCard>
    </>
  );
});

function SideScore({ name, score, lead, alignEnd }: { name: string; score: number; lead: boolean; alignEnd?: boolean }) {
  return (
    <View style={[styles.side, alignEnd && styles.sideEnd]}>
      <Text style={styles.sideName} numberOfLines={1} {...textScale.dense}>
        {displayName(name)}
      </Text>
      <Odometer value={score.toLocaleString("tr-TR")} style={[styles.sideScore, lead && styles.lead]} />
    </View>
  );
}

/* ═══════════════════════════ TARAFTAR OYLAMASI ═══════════════════════════ */

export const FanVoteCard = memo(function FanVoteCard({ matchId }: { matchId: number }) {
  const auth = useAuth();
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const key = ["community", "fan-vote", matchId];
  const query = useQuery({ queryKey: key, queryFn: () => getFanVote(matchId), staleTime: 30_000, retry: false });
  const vote = useMutation({
    mutationFn: (playerId: number) => castFanVote(matchId, playerId),
    onSuccess: (data) => {
      queryClient.setQueryData(key, data);
      void queryClient.invalidateQueries({ queryKey: ["career", "me"] });
      toast.show({ message: "Oyun kaydedildi.", tone: "success" });
    },
    onError: (error) => toast.show({ message: error instanceof ApiError ? error.userMessage : "Oy verilemedi.", tone: "danger" }),
  });
  const [expanded, setExpanded] = useState(false);
  const data: FanVoteState | undefined = query.data;
  if (!data || !data.candidates.length || (!data.open && !data.total)) return null;
  const all = data.open ? data.candidates : data.candidates.slice(0, 5);
  /* Uzun aday listesi (16 oyuncu) Özet'i ikiye bölüyordu: ilk altı aday
     görünür, kalanı tek dokunuşla açılır. Oy veren üyenin seçimi her zaman
     görünür kalır. */
  const top = expanded
    ? all
    : all.filter((item, index) => index < FAN_PREVIEW || item.playerId === data.myVote);
  const hidden = all.length - top.length;

  return (
    <>
      <SectionHeader
        title="Taraftarın oyuncusu"
        meta={data.open ? `${data.total} oy · ${data.closesAt ? `${formatDateShort(data.closesAt)} kapanır` : ""}` : `${data.total} oy`}
      />
      <PaperCard padded>
        {data.winner ? (
          <View style={styles.winner}>
            <IconTile icon="trophy" tone="gold" size={36} />
            <View style={styles.flex}>
              <Text style={styles.winnerOverline} {...textScale.badge}>
                TARAFTARIN SEÇİMİ
              </Text>
              <Text style={styles.winnerText} numberOfLines={1} {...textScale.dense}>
                {`${displayName(data.winner.name)} · ${data.winner.votes} oy`}
              </Text>
            </View>
          </View>
        ) : null}
        {top.map((item, index) => {
          const mine = data.myVote === item.playerId;
          const leading = index === 0 && item.votes > 0;
          return (
            <Touchable
              key={item.playerId}
              feedback="row"
              haptic="selection"
              disabled={!data.open || vote.isPending}
              onPress={() => (auth.user ? vote.mutate(item.playerId) : router.push("/giris"))}
              style={[styles.candidate, mine && styles.candidateMine]}
              accessibilityRole="button"
              accessibilityState={{ selected: mine }}
              accessibilityLabel={`${item.name}, ${item.votes} oy`}
            >
              <Avatar name={item.name} image={mediaUrl(item.image)} size={32} />
              <View style={styles.flex}>
                <Text style={styles.candidateName} numberOfLines={1} {...textScale.dense}>
                  {displayName(item.name)}
                </Text>
                <GradientBar
                  value={item.share / 100}
                  height={5}
                  gradient={leading ? colors.medalGold : undefined}
                  style={styles.shareBar}
                />
              </View>
              <Text style={[styles.share, leading && styles.shareLead]} {...textScale.dense}>
                {`%${item.share}`}
              </Text>
              {mine ? <Ionicons name="checkmark-circle" size={18} color={colors.accent} /> : null}
            </Touchable>
          );
        })}
        {hidden > 0 || expanded ? (
          <Touchable
            feedback="button"
            haptic="selection"
            onPress={() => setExpanded((value) => !value)}
            accessibilityRole="button"
            accessibilityLabel={expanded ? "Aday listesini daralt" : `Tüm adayları göster, ${all.length}`}
            style={styles.more}
          >
            <Text style={styles.moreText} {...textScale.dense}>
              {expanded ? "Daha az göster" : `${hidden} aday daha`}
            </Text>
            <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={14} color={colors.brandAccent} />
          </Touchable>
        ) : null}
        {data.open ? (
          <Text style={styles.meta} {...textScale.long}>
            Oyunu maçta oynayanlardan birine ver; değiştirebilirsin. Editörün seçtiği maçın enleri ayrıdır.
          </Text>
        ) : null}
      </PaperCard>
    </>
  );
});

/** Taraftar oylamasında ilk açılışta görünen aday sayısı. */
const FAN_PREVIEW = 6;

/* ═══════════════════════════ OLAY TEPKİLERİ ═══════════════════════════ */

export function useMatchReactions(matchId: number, enabled: boolean) {
  const auth = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const key = ["community", "reactions", matchId];
  const query = useQuery({ queryKey: key, queryFn: () => getReactions(matchId), enabled, staleTime: 30_000, retry: false });
  const mutation = useMutation({
    mutationFn: (input: { eventId: number; reaction: Reaction }) => sendReaction(matchId, input.eventId, input.reaction),
    onSuccess: (data: ReactionState) => queryClient.setQueryData(key, data),
  });
  const { mutate } = mutation;
  const onReact = useCallback(
    (eventId: number, reaction: Reaction) => {
      if (!auth.user) {
        router.push("/giris");
        return;
      }
      mutate({ eventId, reaction });
    },
    [auth.user, mutate, router],
  );
  return { data: query.data, onReact };
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  lede: { ...type.caption, color: colors.textSecondary },
  meta: { ...type.caption, color: colors.textTertiary },
  scoreRow: { flexDirection: "row", alignItems: "center", gap: space.s, marginTop: space.s },
  side: { flex: 1, gap: space.xxs },
  sideEnd: { alignItems: "flex-end" },
  sideName: { ...type.label, color: colors.textSecondary },
  sideScore: { ...type.scoreLg, color: colors.textPrimary },
  lead: { color: colors.accentText },
  vs: { ...type.overline, color: colors.textTertiary },
  duelBar: { marginVertical: space.s },
  winner: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.m,
    marginBottom: space.sm,
    paddingBottom: space.sm,
    borderBottomWidth: hairline,
    borderBottomColor: colors.separator,
  },
  winnerOverline: { ...type.overline, color: colors.textTertiary },
  winnerText: { ...type.h3, color: colors.textPrimary },
  candidate: { flexDirection: "row", alignItems: "center", gap: space.s, paddingVertical: space.s, borderRadius: radius.md, paddingHorizontal: space.xs },
  candidateMine: { backgroundColor: colors.brandDim },
  candidateName: { ...type.label, color: colors.textPrimary },
  shareBar: { marginTop: space.xs },
  share: { ...type.tableNumStrong, color: colors.textSecondary, minWidth: 40, textAlign: "right" },
  shareLead: { color: colors.textPrimary, fontFamily: fonts.bold },
  more: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
    height: 36,
    marginTop: space.sm,
    marginBottom: space.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.brandDim,
  },
  moreText: { ...type.label, color: colors.brandAccent },
});

