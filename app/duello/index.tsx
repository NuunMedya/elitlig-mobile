/**
 * PENALTI DÜELLOSU — merkez (Oyunlar ▸ Penaltı ▸ Arkadaşınla Oyna).
 *
 * Arkadaşla karşılıklı seri penaltı: bir atış, bir kurtarış. Üç davet yolu:
 *   1. Kod      — 6 haneli kod oluşturulur, paylaşılır (WhatsApp vb.);
 *                 arkadaş "Kodla katıl"a yazar ya da elitlig://duello/KOD açar.
 *   2. Bildirim — kullanıcı adı ya da isimle herhangi bir üye aranır (aramasız
 *                 liste: takım arkadaşları + eski rakipler); ona push +
 *                 uygulama içi davet gider.
 *   3. Mesajla  — alt sayfada sohbet/kişi seçilir (çoklu), kart sohbete düşer
 *                 (components/duel/ChatInviteSheet.tsx); Mesajlar'a gidilmez.
 * Altta gelen davetler, süren ve son düellolar.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Avatar, BottomSheet, Button, EmptyState, IconTile, Input, ListRow, ScreenHeader, SectionHeader, SkeletonListRow, errorMessage, useToast } from "@/components/ui";
import {
  acceptDuel,
  createDuel,
  declineDuel,
  duelResultText,
  getDuelCandidates,
  isDuelCode,
  joinDuelByCode,
  listDuels,
  normalizeDuelCode,
  opponentOf,
  type Duel,
} from "@/lib/api/duels";
import { ChatInviteSheet } from "@/components/duel/ChatInviteSheet";
import { mediaUrl } from "@/lib/format";
import { queryKeys } from "@/lib/queryKeys";
import { useAuth } from "@/providers/AuthProvider";
import { frame, colors, hairline, layout, radius, space, textScale, type } from "@/theme";

export default function DuelHubScreen() {
  const auth = useAuth();
  const router = useRouter();
  const toast = useToast();
  const client = useQueryClient();
  const signedIn = Boolean(auth.user);
  const myId = auth.user?.id ?? null;
  const [code, setCode] = useState("");
  /* Oyun Merkezi'ndeki "Kodla katıl" → /duello?join=1: kod kutusu odaklı açılır. */
  const { join: joinParam } = useLocalSearchParams<{ join?: string }>();
  const [pickOpen, setPickOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [search, setSearch] = useState("");
  /* Arama her tuşta değil, yazma durunca gider. */
  const [term, setTerm] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setTerm(search.trim().replace(/^@/, "")), 300);
    return () => clearTimeout(t);
  }, [search]);

  const list = useQuery({ queryKey: queryKeys.duels(), queryFn: listDuels, enabled: signedIn, refetchInterval: 30_000 });
  const candidates = useQuery({
    queryKey: queryKeys.duelCandidates(term),
    queryFn: () => getDuelCandidates(term || undefined),
    enabled: signedIn && pickOpen,
    staleTime: 60_000,
  });

  const open = useCallback(
    (duel: Duel) => {
      client.setQueryData(queryKeys.duel(duel.id), { duel });
      void client.invalidateQueries({ queryKey: queryKeys.duels() });
      router.push(`/duello/${duel.id}`);
    },
    [client, router],
  );
  const fail = useCallback((error: unknown) => toast.show({ message: errorMessage(error), tone: "danger" }), [toast]);

  const byCode = useMutation({ mutationFn: () => createDuel({ via: "code" }), onSuccess: ({ duel }) => open(duel), onError: fail });
  const invite = useMutation({
    mutationFn: (userId: number) => createDuel({ via: "push", user_id: userId }),
    onSuccess: ({ duel }) => {
      setPickOpen(false);
      toast.show({ message: `${duel.invited?.name ?? "Arkadaşın"} davet edildi.`, tone: "success" });
      open(duel);
    },
    onError: fail,
  });
  const join = useMutation({
    mutationFn: () => joinDuelByCode(code),
    onSuccess: ({ duel }) => {
      setCode("");
      open(duel);
    },
    onError: fail,
  });
  const accept = useMutation({ mutationFn: (id: number) => acceptDuel(id), onSuccess: ({ duel }) => open(duel), onError: fail });
  const decline = useMutation({
    mutationFn: (id: number) => declineDuel(id),
    onSuccess: () => void client.invalidateQueries({ queryKey: queryKeys.duels() }),
    onError: fail,
  });

  const header = <ScreenHeader title="Penaltı Düellosu" subtitle="Arkadaşınla karşılıklı: bir atış, bir kurtarış" back />;

  if (!signedIn) {
    return (
      <SafeAreaView style={styles.screen} edges={["top"]}>
        {header}
        <EmptyState
          icon="football-outline"
          title="Önce giriş yap"
          body="Arkadaşlarınla penaltı düellosu oynamak için giriş yapman gerekiyor."
          action={{ label: "Giriş yap", onPress: () => router.push("/giris") }}
        />
      </SafeAreaView>
    );
  }

  const data = list.data;
  const codeOk = isDuelCode(code);

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      {header}
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={list.isRefetching} onRefresh={() => void list.refetch()} tintColor={colors.textSecondary} />}
      >
        <View style={styles.hero}>
          <IconTile icon="football" tone="mint" size={48} />
          <View style={styles.heroBody}>
            <Text style={styles.heroTitle} {...textScale.dense}>Seri penaltı, canlı</Text>
            <Text style={styles.heroText} {...textScale.long}>
              Beşer atış; sen atarken o kalede, o atarken sen kaledesin. İkiniz aynı anda seçersiniz, sonucu sunucu hesaplar. Eşitlikte ani ölüm.
            </Text>
          </View>
        </View>

        <SectionHeader title="Davet et" inset="flush" />
        <View style={styles.card}>
          <ListRow
            leading={{ icon: "keypad", tone: "brand" }}
            title="Davet kodu oluştur"
            subtitle="Kodu WhatsApp'tan ya da istediğin yerden paylaş"
            chevron
            onPress={() => byCode.mutate()}
            disabled={byCode.isPending}
            position="first"
          />
          <ListRow
            leading={{ icon: "notifications", tone: "accent" }}
            title="Arkadaşına bildirim gönder"
            subtitle="Kullanıcı adıyla istediğin üyeyi çağır"
            chevron
            onPress={() => setPickOpen(true)}
            position="middle"
          />
          <ListRow
            leading={{ icon: "chatbubbles", tone: "info" }}
            title="Mesajla davet et"
            subtitle="Sohbetlerinden ve kişilerden seç, kart hemen gitsin"
            chevron
            onPress={() => setChatOpen(true)}
            position="last"
          />
        </View>

        <SectionHeader title="Kodla katıl" inset="flush" />
        <View style={styles.joinRow}>
          <Input
            value={code}
            onChangeText={(text) => setCode(normalizeDuelCode(text))}
            placeholder="ÖRN. K7M2QX"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={8}
            leadingIcon="key-outline"
            containerStyle={styles.joinInput}
            returnKeyType="go"
            autoFocus={joinParam === "1"}
            onSubmitEditing={() => codeOk && join.mutate()}
            accessibilityLabel="Davet kodu"
          />
          <Button label="Katıl" icon="enter-outline" onPress={() => join.mutate()} disabled={!codeOk} loading={join.isPending} />
        </View>

        {list.isLoading ? (
          <SkeletonListRow count={3} />
        ) : data ? (
          <>
            {data.incoming.length ? (
              <>
                <SectionHeader title="Gelen davetler" meta={String(data.incoming.length)} inset="flush" />
                {data.incoming.map((duel) => (
                  <View key={duel.id} style={styles.invite}>
                    <Avatar name={duel.host.name} image={mediaUrl(duel.host.avatar)} size={40} />
                    <View style={styles.inviteBody}>
                      <Text style={styles.rowTitle} numberOfLines={1} {...textScale.dense}>{duel.host.name}</Text>
                      <Text style={styles.rowMeta} numberOfLines={1} {...textScale.dense}>Seni düelloya çağırıyor</Text>
                    </View>
                    <Button label="Reddet" size="sm" variant="ghost" onPress={() => decline.mutate(duel.id)} loading={decline.isPending && decline.variables === duel.id} />
                    <Button label="Kabul" size="sm" icon="checkmark" onPress={() => accept.mutate(duel.id)} loading={accept.isPending && accept.variables === duel.id} />
                  </View>
                ))}
              </>
            ) : null}

            {data.active.length ? (
              <>
                <SectionHeader title="Süren düellolar" inset="flush" />
                <View style={styles.card}>
                  {data.active.map((duel, i) => (
                    <DuelRow key={duel.id} duel={duel} myId={myId} position={rowPosition(i, data.active.length)} onPress={() => router.push(`/duello/${duel.id}`)} />
                  ))}
                </View>
              </>
            ) : null}

            {data.recent.length ? (
              <>
                <SectionHeader title="Son düellolar" inset="flush" />
                <View style={styles.card}>
                  {data.recent.map((duel, i) => (
                    <DuelRow key={duel.id} duel={duel} myId={myId} position={rowPosition(i, data.recent.length)} onPress={() => router.push(`/duello/${duel.id}`)} />
                  ))}
                </View>
              </>
            ) : null}
          </>
        ) : null}
      </ScrollView>

      <ChatInviteSheet visible={chatOpen} onClose={() => setChatOpen(false)} game="penalti" />

      <BottomSheet visible={pickOpen} onClose={() => setPickOpen(false)} title="Kimi çağıralım?" snap="half">
        <Input value={search} onChangeText={setSearch} placeholder="Kullanıcı adı ya da isim" autoCapitalize="none" autoCorrect={false} variant="search" leadingIcon="search" containerStyle={styles.search} />
        {candidates.isLoading ? (
          <SkeletonListRow count={4} />
        ) : candidates.data?.items.length ? (
          candidates.data.items.map((person) => (
            <View key={person.user_id} style={styles.invite}>
              <Avatar name={person.name} image={mediaUrl(person.avatar)} size={40} />
              <View style={styles.inviteBody}>
                <Text style={styles.rowTitle} numberOfLines={1} {...textScale.dense}>{person.name}</Text>
                <Text style={styles.rowMeta} numberOfLines={1} {...textScale.dense}>
                  {[person.username ? `@${person.username}` : null, person.teammate ? "Takım arkadaşın" : person.recent ? "Eski rakibin" : null, person.team_name].filter(Boolean).join(" · ")}
                </Text>
              </View>
              <Button
                label="Çağır"
                size="sm"
                icon="paper-plane-outline"
                onPress={() => invite.mutate(person.user_id)}
                loading={invite.isPending && invite.variables === person.user_id}
                disabled={invite.isPending}
              />
            </View>
          ))
        ) : (
          <Text style={styles.empty} {...textScale.long}>
            {term.length >= 2
              ? "Bu kullanıcı adıyla ya da isimle üye bulunamadı."
              : "Çağırmak istediğin üyenin kullanıcı adını ya da adını yaz. Takım arkadaşların ve eski rakiplerin burada hazır görünür."}
          </Text>
        )}
      </BottomSheet>
    </SafeAreaView>
  );
}

const rowPosition = (i: number, n: number) => (n === 1 ? "single" : i === 0 ? "first" : i === n - 1 ? "last" : "middle");

function DuelRow({ duel, myId, position, onPress }: { duel: Duel; myId: number | null; position: "single" | "first" | "middle" | "last"; onPress: () => void }) {
  const op = opponentOf(duel);
  const won = duel.status === "finished" && duel.winner_user_id === myId;
  const lost = duel.status === "finished" && duel.winner_user_id != null && duel.winner_user_id !== myId;
  return (
    <ListRow
      leading={<Avatar name={op?.name ?? "?"} image={mediaUrl(op?.avatar ?? null)} size={36} />}
      title={op?.name ?? (duel.status === "pending" ? `Kod: ${duel.code ?? "—"}` : "Rakip bekleniyor")}
      subtitle={duelResultText(duel, myId)}
      value={won ? "G" : lost ? "M" : undefined}
      chevron
      onPress={onPress}
      position={position}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { ...frame.page, paddingHorizontal: layout.screenPadding, paddingTop: space.md, paddingBottom: space.giant },
  hero: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.surface1,
    borderWidth: hairline,
    borderColor: colors.border,
  },
  heroBody: { flex: 1, gap: space.xs },
  heroTitle: { ...type.h3, color: colors.textPrimary },
  heroText: { ...type.bodySm, color: colors.textSecondary },
  card: { borderRadius: radius.lg, overflow: "hidden" },
  joinRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  joinInput: { flex: 1 },
  invite: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.sm,
    borderBottomWidth: hairline,
    borderBottomColor: colors.border,
  },
  inviteBody: { flex: 1, minWidth: 0 },
  rowTitle: { ...type.label, color: colors.textPrimary },
  rowMeta: { ...type.caption, color: colors.textSecondary },
  search: { marginBottom: space.sm },
  empty: { ...type.bodySm, color: colors.textSecondary, paddingVertical: space.lg, textAlign: "center" },
});
