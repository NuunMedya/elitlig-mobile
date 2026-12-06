/**
 * PENALTI DÜELLOSU — lobi + canlı oyun + sonuç.
 *
 * Yol: /duello/123 (düello numarası) ya da /duello/K7M2QX (davet kodu:
 * elitlig://duello/KOD bağlantısı; kodla katılıp numaralı yola geçer).
 *
 * LOBİ   pending  → ev sahibi kodu paylaşır / davetli kabul eder ya da reddeder
 *        accepted → iki taraf ekrana girince "hazır" sayılır (readyDuel), sunucu
 *                   kurayla ilk atıcıyı seçip başlatır.
 * OYUN   active   → games/penalti.js düello modu (WebView). Köprü:
 *          RN → oyun : config {duelMode, duelMe, duelOp, …} · start ·
 *                      duelState {duel} (her değişiklikte) · duelMoveFailed
 *          oyun → RN : duelMove {kick, shot | keep} → POST /api/duels/:id/move
 *                      duelEnd {result, winner, reason} → sonuç kartı
 *        Oyun bir kez açılınca düello bitse de ekranda kalır (son atış ve
 *        sonuç kartı oynasın); sonuçta Rövanş / Çık.
 * Bitmiş düello sonradan açılırsa atış atış özet gösterilir.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as Clipboard from "expo-clipboard";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, BackHandler, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { HudPauseButton, OVERLAY_PAUSE, PAUSE_HUD_INSET } from "@/components/game/HudPauseButton";
import { WebGame, type GameCommand, type WebGameHandle } from "@/components/game/WebGame";
import { Avatar, Button, EmptyState, ErrorState, ScreenHeader, SkeletonListRow, errorMessage, useReduceMotion, useToast } from "@/components/ui";
import { ApiError } from "@/lib/http";
import {
  acceptDuel,
  createDuel,
  declineDuel,
  duelResultText,
  duelShareText,
  isDuelCode,
  joinDuelByCode,
  leaveDuel,
  opponentOf,
  readyDuel,
  sendDuelMove,
  type Duel,
  type DuelKick,
  type DuelPerson,
} from "@/lib/api/duels";
import { putDuel, useDuel } from "@/lib/duel/useDuel";
import { mediaUrl } from "@/lib/format";
import { queryKeys } from "@/lib/queryKeys";
import { useAuth } from "@/providers/AuthProvider";
import { colors, hairline, layout, radius, space, textScale, type, displayName } from "@/theme";

/** Arena oyunlarıyla ortak ses tercihi. */
const SOUND_KEY = "elitlig.arena.sound.v1";

export default function DuelScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const raw = String(params.id ?? "");
  const numeric = /^\d+$/.test(raw) ? Number(raw) : null;
  if (numeric) return <DuelById id={numeric} />;
  return <JoinByCode code={raw} />;
}

/* ───────────── kodla gelen bağlantı ───────────── */

function JoinByCode({ code }: { code: string }) {
  const router = useRouter();
  const auth = useAuth();
  const client = useQueryClient();
  const valid = isDuelCode(code);
  const join = useMutation({
    mutationFn: () => joinDuelByCode(code),
    onSuccess: ({ duel }) => {
      client.setQueryData(queryKeys.duel(duel.id), { duel });
      // ELITELEAGUE kodu: maç ELITELEAGUE ekranında (lobi) açılır.
      router.replace(duel.game === "eliteleague" ? `/eliteleague?duel=${duel.id}` : `/duello/${duel.id}`);
    },
  });
  const tried = useRef(false);
  useEffect(() => {
    if (!auth.user || !valid || tried.current) return;
    tried.current = true;
    join.mutate();
  }, [auth.user, valid, join]);

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScreenHeader title="Penaltı Düellosu" back />
      {!auth.user ? (
        <EmptyState icon="person-outline" title="Önce giriş yap" body="Düelloya katılmak için giriş yapman gerekiyor." action={{ label: "Giriş yap", onPress: () => router.push("/giris") }} />
      ) : !valid ? (
        <EmptyState icon="key-outline" title="Geçersiz davet kodu" body="Davet kodu 6 karakterdir. Kodu kontrol edip Penaltı Düellosu ekranından yeniden dene." action={{ label: "Düelloya git", onPress: () => router.replace("/duello") }} />
      ) : join.isError ? (
        <EmptyState icon="alert-circle-outline" title="Katılamadın" body={errorMessage(join.error)} action={{ label: "Düelloya git", onPress: () => router.replace("/duello") }} />
      ) : (
        <View style={styles.pad}>
          <SkeletonListRow count={2} />
        </View>
      )}
    </SafeAreaView>
  );
}

/* ───────────── numaralı düello ───────────── */

function DuelById({ id }: { id: number }) {
  const auth = useAuth();
  const myId = auth.user?.id ?? null;
  const { duel, isLoading, isError, error, refetch } = useDuel(auth.user ? id : null);
  const router = useRouter();

  // ELITELEAGUE maçı bu ekranda oynanmaz: ELITELEAGUE ekranına yönlendir.
  const elite = duel?.game === "eliteleague";
  useEffect(() => {
    if (elite) router.replace(`/eliteleague?duel=${id}`);
  }, [elite, id, router]);

  /* Oyun bir kez açıldıysa düello bitse de açık kalır. */
  const [gameOn, setGameOn] = useState(false);
  useEffect(() => {
    if (duel?.me && duel.status === "active") setGameOn(true);
  }, [duel?.me, duel?.status]);

  if (!auth.user) {
    return (
      <SafeAreaView style={styles.screen} edges={["top"]}>
        <ScreenHeader title="Penaltı Düellosu" back />
        <EmptyState icon="person-outline" title="Önce giriş yap" body="Düelloyu görmek için giriş yapman gerekiyor." action={{ label: "Giriş yap", onPress: () => router.push("/giris") }} />
      </SafeAreaView>
    );
  }
  if (isLoading || (!duel && !isError)) {
    return (
      <SafeAreaView style={styles.screen} edges={["top"]}>
        <ScreenHeader title="Penaltı Düellosu" back />
        <View style={styles.pad}>
          <SkeletonListRow count={3} />
        </View>
      </SafeAreaView>
    );
  }
  if (!duel) {
    return (
      <SafeAreaView style={styles.screen} edges={["top"]}>
        <ScreenHeader title="Penaltı Düellosu" back />
        <ErrorState error={error} onRetry={refetch} />
      </SafeAreaView>
    );
  }
  if (gameOn && duel.me) return <DuelGame duel={duel} myId={myId as number} />;
  return <DuelLobby duel={duel} myId={myId} />;
}

/* ───────────── lobi ───────────── */

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

function DuelLobby({ duel, myId }: { duel: Duel; myId: number | null }) {
  const router = useRouter();
  const toast = useToast();
  const client = useQueryClient();
  const now = useNow();
  const done = (result: { duel: Duel }) => {
    putDuel(client, result.duel);
    void client.invalidateQueries({ queryKey: queryKeys.duels() });
  };
  const fail = (e: unknown) => toast.show({ message: errorMessage(e), tone: "danger" });

  const accept = useMutation({ mutationFn: () => acceptDuel(duel.id), onSuccess: done, onError: fail });
  const decline = useMutation({ mutationFn: () => declineDuel(duel.id), onSuccess: done, onError: fail });
  const leave = useMutation({ mutationFn: () => leaveDuel(duel.id), onSuccess: done, onError: fail });
  const again = useMutation({
    mutationFn: () => {
      const op = opponentOf(duel);
      return op && duel.me ? createDuel({ via: "push", user_id: op.user_id }) : createDuel({ via: "code" });
    },
    onSuccess: ({ duel: next }) => {
      putDuel(client, next);
      router.replace(`/duello/${next.id}`);
    },
    onError: fail,
  });

  /* Kabul edilmiş düelloda ekrana girmek = hazırım. */
  const readied = useRef(false);
  useEffect(() => {
    if (duel.status !== "accepted" || !duel.me || duel.ready[duel.me] || readied.current) return;
    readied.current = true;
    readyDuel(duel.id)
      .then(done)
      .catch((e) => {
        readied.current = false;
        fail(e);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duel.status, duel.me, duel.id, duel.ready]);

  const op = opponentOf(duel);
  const left = duel.expires_at ? Math.max(0, Date.parse(duel.expires_at) - now) : 0;
  const mm = Math.floor(left / 60000);
  const ss = Math.floor((left % 60000) / 1000);

  const share = () => {
    if (!duel.code) return;
    void Share.share({ message: duelShareText(duel.code, duel.host.name) });
  };
  const copy = async () => {
    if (!duel.code) return;
    await Clipboard.setStringAsync(duel.code).catch(() => undefined);
    toast.show({ message: "Kod kopyalandı.", tone: "success" });
  };
  const confirmLeave = () =>
    Alert.alert("Davet iptal edilsin mi?", undefined, [
      { text: "Vazgeç", style: "cancel" },
      { text: "İptal et", style: "destructive", onPress: () => leave.mutate() },
    ]);

  const closed = duel.status === "finished" || duel.status === "cancelled" || duel.status === "declined" || duel.status === "expired";

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScreenHeader title="Penaltı Düellosu" subtitle={duelResultText(duel, myId)} back />
      <ScrollView contentContainerStyle={styles.content}>
        <VersusCard duel={duel} />

        {duel.status === "pending" && duel.me === "host" ? (
          <View style={styles.block}>
            {duel.code ? (
              <>
                <Text style={styles.caption} {...textScale.dense}>DAVET KODU</Text>
                <Text style={styles.code} accessibilityLabel={`Davet kodu ${duel.code.split("").join(" ")}`} {...textScale.badge}>
                  {duel.code}
                </Text>
                <View style={styles.btnRow}>
                  <Button label="Paylaş" icon="share-social-outline" onPress={share} style={styles.flex} />
                  <Button label="Kopyala" icon="copy-outline" variant="secondary" onPress={() => void copy()} style={styles.flex} />
                </View>
              </>
            ) : null}
            <Text style={styles.note} {...textScale.long}>
              {duel.invited ? `${duel.invited.name} bekleniyor.` : "Arkadaşın kodu girince maç başlar."} Davet {mm}:{String(ss).padStart(2, "0")} sonra kapanır.
            </Text>
            <Button label="Daveti iptal et" variant="ghost" icon="close" onPress={confirmLeave} loading={leave.isPending} />
          </View>
        ) : null}

        {duel.status === "pending" && duel.me !== "host" ? (
          <View style={styles.block}>
            <Text style={styles.note} {...textScale.long}>
              {duel.can_accept ? `${duel.host.name} seni seri penaltıya çağırıyor. Beşer atış: bir atış, bir kurtarış.` : "Bu davet sana değil ya da artık açık değil."}
            </Text>
            {duel.can_accept ? (
              <View style={styles.btnRow}>
                {duel.invited?.user_id === myId ? (
                  <Button label="Reddet" variant="secondary" onPress={() => decline.mutate()} loading={decline.isPending} style={styles.flex} />
                ) : null}
                <Button label="Kabul et" icon="football" onPress={() => accept.mutate()} loading={accept.isPending} style={styles.flex} />
              </View>
            ) : null}
          </View>
        ) : null}

        {duel.status === "accepted" ? (
          <View style={styles.block}>
            <ReadyLine person={duel.host} ready={duel.ready.host} />
            {duel.guest ? <ReadyLine person={duel.guest} ready={duel.ready.guest} /> : null}
            <Text style={styles.note} {...textScale.long}>
              İki taraf da bu ekrana gelince kura çekilir ve maç başlar. Rakibin 3 dakika içinde gelmezse düello kapanır.
            </Text>
            {duel.me ? <Button label="Vazgeç" variant="ghost" icon="close" onPress={confirmLeave} loading={leave.isPending} /> : null}
          </View>
        ) : null}

        {duel.status === "active" && !duel.me ? (
          <Text style={styles.note} {...textScale.long}>Bu düello oynanıyor.</Text>
        ) : null}

        {duel.kicks.length ? <KickList duel={duel} /> : null}

        {closed ? (
          <View style={styles.block}>
            {duel.me ? (
              <Button
                label={op && duel.status === "finished" ? "Rövanş iste" : "Yeni düello"}
                icon="refresh"
                onPress={() => again.mutate()}
                loading={again.isPending}
                fullWidth
              />
            ) : null}
            <Button label="Düello merkezi" variant="secondary" onPress={() => router.replace("/duello")} fullWidth />
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function VersusCard({ duel }: { duel: Duel }) {
  const guest = duel.guest ?? duel.invited;
  const showScore = duel.status === "active" || duel.status === "finished";
  return (
    <View style={styles.versus}>
      <PersonBadge person={duel.host} won={duel.winner_user_id === duel.host.user_id} />
      <Text style={styles.vs} {...textScale.badge}>{showScore ? `${duel.score.host} – ${duel.score.guest}` : "VS"}</Text>
      {guest ? <PersonBadge person={guest} won={duel.winner_user_id === guest.user_id} /> : <PersonBadge person={null} won={false} />}
    </View>
  );
}

function PersonBadge({ person, won }: { person: DuelPerson | null; won: boolean }) {
  return (
    <View style={styles.person}>
      <Avatar name={person?.name ?? "?"} image={mediaUrl(person?.avatar ?? null)} size={56} />
      <Text style={styles.personName} numberOfLines={1} {...textScale.dense}>{person?.name ?? "Rakip bekleniyor"}</Text>
      {person?.team_name ? <Text style={styles.personTeam} numberOfLines={1} {...textScale.dense}>{displayName(person.team_name)}</Text> : null}
      {won ? <Ionicons name="trophy" size={16} color={colors.win} /> : null}
    </View>
  );
}

function ReadyLine({ person, ready }: { person: DuelPerson; ready: boolean }) {
  return (
    <View style={styles.readyLine}>
      <Ionicons name={ready ? "checkmark-circle" : "time-outline"} size={18} color={ready ? colors.win : colors.textSecondary} />
      <Text style={styles.readyText} numberOfLines={1} {...textScale.dense}>
        {person.name} · {ready ? "hazır" : "bekleniyor"}
      </Text>
    </View>
  );
}

const OUTCOME: Record<DuelKick["outcome"], string> = { goal: "Gol", save: "Kurtarış", post: "Direk", miss: "Aut", timeout: "Süre doldu" };

function KickList({ duel }: { duel: Duel }) {
  const name = (uid: number) => (uid === duel.host.user_id ? duel.host.name : duel.guest?.name ?? "Rakip");
  return (
    <View style={styles.block}>
      <Text style={styles.caption} {...textScale.dense}>ATIŞLAR</Text>
      {duel.kicks.map((k) => (
        <View key={k.i} style={styles.kick}>
          <Ionicons name={k.outcome === "goal" ? "football" : "close-circle-outline"} size={16} color={k.outcome === "goal" ? colors.win : colors.textSecondary} />
          <Text style={styles.kickText} numberOfLines={1} {...textScale.dense}>
            {k.i + 1}. {name(k.shooter_id)} — {OUTCOME[k.outcome]}
            {k.tags.length && k.outcome === "goal" ? ` · ${k.tags.join(", ")}` : ""}
          </Text>
        </View>
      ))}
    </View>
  );
}

/* ───────────── oyun ───────────── */

function DuelGame({ duel, myId }: { duel: Duel; myId: number }) {
  const router = useRouter();
  const toast = useToast();
  const client = useQueryClient();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const web = useRef<WebGameHandle>(null);
  const send = useCallback((cmd: GameCommand) => web.current?.send(cmd), []);
  const [ready, setReady] = useState(false);
  const [ended, setEnded] = useState(false);

  const [sound, setSound] = useState(true);
  useEffect(() => {
    AsyncStorage.getItem(SOUND_KEY)
      .then((value) => {
        if (value === "0") setSound(false);
      })
      .catch(() => undefined);
  }, []);

  const me = duel.me === "host" ? duel.host : duel.guest;
  const op = duel.me === "host" ? duel.guest : duel.host;
  const config = useMemo<GameCommand>(
    () => ({
      type: "config",
      duelMode: true,
      duelMe: { id: myId, name: me?.name ?? "Sen" },
      duelOp: { id: op?.user_id ?? 0, name: op?.name ?? "Rakip" },
      sound,
      reduceMotion,
      hudInset: PAUSE_HUD_INSET,
      safeArea: { top: Math.round(insets.top), bottom: Math.round(insets.bottom) },
    }),
    [myId, me?.name, op?.user_id, op?.name, sound, reduceMotion, insets.top, insets.bottom],
  );
  const configRef = useRef(config);
  configRef.current = config;
  const duelRef = useRef(duel);
  duelRef.current = duel;

  const onReady = useCallback(() => {
    send(configRef.current);
    send({ type: "start" });
    send({ type: "duelState", duel: duelRef.current });
    setReady(true);
  }, [send]);

  /* Her yeni sunucu durumu oyuna gider (sürüm değişince). */
  const sentVersion = useRef(-1);
  useEffect(() => {
    if (!ready || duel.version === sentVersion.current) return;
    sentVersion.current = duel.version;
    send({ type: "duelState", duel });
  }, [ready, duel, send]);

  const onEvent = useCallback(
    (message: Record<string, unknown>) => {
      if (message.type === "duelMove") {
        const kick = Number(message.kick);
        const body = message.shot
          ? { kick, shot: message.shot as { type: "plase" | "sert" | "kasik"; x: number; y: number; power: number } }
          : { kick, keep: message.keep as { x: number; y: number } };
        sendDuelMove(duelRef.current.id, body)
          .then((result) => putDuel(client, result.duel))
          .catch((e: unknown) => {
            send({ type: "duelMoveFailed", code: e instanceof ApiError ? e.code : "NETWORK", message: errorMessage(e) });
            void client.invalidateQueries({ queryKey: queryKeys.duel(duelRef.current.id) });
          });
        return;
      }
      if (message.type === "duelEnd") {
        setEnded(true);
        void client.invalidateQueries({ queryKey: queryKeys.duels() });
      }
    },
    [client, send],
  );

  const resign = useMutation({
    mutationFn: () => leaveDuel(duel.id),
    onSuccess: (result) => putDuel(client, result.duel),
    onError: (e) => toast.show({ message: errorMessage(e), tone: "danger" }),
  });
  const confirmResign = () =>
    Alert.alert("Pes ediyor musun?", "Rakibin maçı kazanır.", [
      { text: "Oyuna dön", style: "cancel" },
      { text: "Pes et", style: "destructive", onPress: () => resign.mutate() },
    ]);

  const rematch = useMutation({
    mutationFn: () => createDuel({ via: "push", user_id: op?.user_id as number }),
    onSuccess: ({ duel: next }) => {
      putDuel(client, next);
      toast.show({ message: `${op?.name ?? "Rakibine"} rövanş daveti gitti.`, tone: "success" });
      router.replace(`/duello/${next.id}`);
    },
    onError: (e) => toast.show({ message: errorMessage(e), tone: "danger" }),
  });

  /* Android geri tuşu maçı kazara bırakmasın: maç sürüyorsa sorulur. */
  const finishedRef = useRef(duel.status === "finished");
  finishedRef.current = duel.status === "finished";
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (finishedRef.current) return false;
      Alert.alert("Maçtan çıkılsın mı?", "Maç sürüyor. Dönmezsen sıran geldiğinde süren dolar; üç atış üst üste seçmezsen hükmen kaybedersin.", [
        { text: "Oyuna dön", style: "cancel" },
        { text: "Çık", style: "destructive", onPress: () => router.back() },
      ]);
      return true;
    });
    return () => sub.remove();
  }, [router]);

  /* Sunucu bitti dediyse ve oyun sonucu oynatamadıysa (ör. WebView geç açıldı) yine de kart çıksın. */
  const finished = duel.status === "finished";
  useEffect(() => {
    if (!finished || ended) return undefined;
    const t = setTimeout(() => setEnded(true), duel.rules.result_ms + 6000);
    return () => clearTimeout(t);
  }, [finished, ended, duel.rules.result_ms]);

  return (
    <View style={styles.game}>
      <WebGame ref={web} game="penalti" onReady={onReady} onEvent={onEvent} accessibilityLabel="Penaltı düellosu" />

      {!finished ? (
        <HudPauseButton
          onPress={confirmResign}
          icon="flag"
          label="Pes et"
          size={OVERLAY_PAUSE.size}
          style={[styles.overlayBtn, { top: insets.top + OVERLAY_PAUSE.top, right: OVERLAY_PAUSE.right + insets.right }]}
        />
      ) : null}

      {ended && finished ? (
        <View style={[styles.endBar, { paddingBottom: Math.max(insets.bottom, space.md) }]}>
          <Text style={styles.endText} {...textScale.dense}>{duelResultText(duel, myId)}</Text>
          <View style={styles.btnRow}>
            {op ? <Button label="Rövanş" icon="refresh" onPress={() => rematch.mutate()} loading={rematch.isPending} style={styles.flex} /> : null}
            <Button label="Çık" variant="secondary" onPress={() => router.replace("/duello")} style={styles.flex} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  pad: { padding: layout.screenPadding },
  content: { paddingHorizontal: layout.screenPadding, paddingTop: space.md, paddingBottom: space.giant, gap: space.lg },
  flex: { flex: 1 },
  versus: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: space.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.surface1,
    borderWidth: hairline,
    borderColor: colors.border,
  },
  vs: { ...type.h3, color: colors.textPrimary, minWidth: 64, textAlign: "center" },
  person: { flex: 1, alignItems: "center", gap: space.xs },
  personName: { ...type.label, color: colors.textPrimary, textAlign: "center" },
  personTeam: { ...type.caption, color: colors.textSecondary, textAlign: "center" },
  block: { gap: space.md },
  caption: { ...type.caption, color: colors.textSecondary, letterSpacing: 1 },
  code: { ...type.scoreHero, letterSpacing: 8, color: colors.textPrimary, textAlign: "center" },
  btnRow: { flexDirection: "row", gap: space.sm },
  note: { ...type.bodySm, color: colors.textSecondary },
  readyLine: { flexDirection: "row", alignItems: "center", gap: space.sm },
  readyText: { ...type.label, color: colors.textPrimary },
  kick: { flexDirection: "row", alignItems: "center", gap: space.sm },
  kickText: { ...type.bodySm, color: colors.textPrimary, flex: 1 },
  game: { flex: 1, backgroundColor: colors.bg },
  overlayBtn: { position: "absolute" },
  endBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: space.md,
    paddingHorizontal: layout.screenPadding,
    gap: space.sm,
    backgroundColor: colors.bg,
    borderTopWidth: hairline,
    borderTopColor: colors.border,
  },
  endText: { ...type.h3, color: colors.textPrimary, textAlign: "center" },
});
