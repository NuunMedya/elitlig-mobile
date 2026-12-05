/**
 * ELITELEAGUE — "Arkadaşınla" alt sayfası: davet kodu oluştur / koda katıl /
 * bekleme lobisi.
 *
 * Davet altyapısı penaltı düellosununkidir (lib/api/duels.ts, game:
 * "eliteleague"): kod 6 karakter, 30 dakika geçerli; elitlig://duello/KOD
 * bağlantısı uygulamayı açar ve bu sayfaya getirir. Kurucu kişi sayısını ve
 * süreyi seçer (menüdeki ayar); konuk kendi takımıyla, kendi kadrosuyla
 * çıkar. İki taraf lobideyken kendiliğinden "hazır" olunur; sunucu maçı
 * başlatınca `onStart(duel)` çağrılır ve maçı ekran kurar (app/eliteleague.tsx).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Share, StyleSheet, Text, TextInput, View } from "react-native";

import { ChatInviteSheet } from "@/components/duel/ChatInviteSheet";
import { GameButton } from "@/components/puzzle/LevelSheets";
import { Touchable, errorMessage } from "@/components/ui";
import { createDuel, eliteShareText, isDuelCode, joinDuelByCode, leaveDuel, normalizeDuelCode, readyDuel, type Duel } from "@/lib/api/duels";
import { putDuel, useDuel } from "@/lib/duel/useDuel";
import { CARTOON } from "@/lib/game/cartoon";
import { ELITE_UI } from "@/lib/game/elitePalette";
import { fonts, radius, space, textScale, type } from "@/theme";

const OPEN = new Set<Duel["status"]>(["pending", "accepted", "active"]);

export function EliteFriendSheet(props: {
  top: number;
  bottom: number;
  /** Deep link (elitlig://duello/KOD) ya da açık bir maç: doğrudan lobi. */
  initialDuelId: number | null;
  myTeamName: string | null;
  hostName: string | null;
  size: number;
  minutes: number;
  /** "7'ye 7 · 5 dk" */
  setupText: (size: number, minutes: number) => string;
  signedIn: boolean;
  onSignIn: () => void;
  onStart: (duel: Duel) => void;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const [duelId, setDuelId] = useState<number | null>(props.initialDuelId);
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const { duel } = useDuel(duelId);

  const open = (d: Duel) => {
    putDuel(client, d);
    setErr(null);
    setDuelId(d.id);
  };
  const create = useMutation({
    mutationFn: () => createDuel({ via: "code", game: "eliteleague", setup: { size: props.size, minutes: props.minutes } }),
    onSuccess: ({ duel: d }) => open(d),
    onError: (e) => setErr(errorMessage(e)),
  });
  const join = useMutation({
    mutationFn: () => joinDuelByCode(code),
    onSuccess: ({ duel: d }) => {
      if (d.game !== "eliteleague") {
        setErr("Bu kod bir penaltı düellosunun. Oyunlar ▸ Penaltı ▸ Arkadaşınla Oyna'dan katıl.");
        void leaveDuel(d.id).catch(() => undefined);
        return;
      }
      setCode("");
      open(d);
    },
    onError: (e) => setErr(errorMessage(e)),
  });
  const leave = useMutation({
    mutationFn: (id: number) => leaveDuel(id),
    onSettled: () => setDuelId(null),
  });

  /* Lobide iki taraf da kendiliğinden hazır olur; maç başlayınca ekran devralır. */
  const readied = useRef<number | null>(null);
  const started = useRef<number | null>(null);
  useEffect(() => {
    if (!duel || !duel.me) return;
    if (duel.status === "accepted" && readied.current !== duel.id) {
      readied.current = duel.id;
      void readyDuel(duel.id)
        .then(({ duel: d }) => putDuel(client, d))
        .catch(() => {
          readied.current = null;
        });
    }
    if (duel.status === "active" && started.current !== duel.id) {
      started.current = duel.id;
      props.onStart(duel);
    }
  }, [duel, client, props]);

  const share = () => {
    if (!duel?.code) return;
    const setup = duel.setup ? props.setupText(duel.setup.size, duel.setup.minutes) : undefined;
    void Share.share({ message: eliteShareText(duel.code, props.hostName, setup) });
  };
  const copy = async () => {
    if (!duel?.code) return;
    await Clipboard.setStringAsync(duel.code).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const lobby = Boolean(duelId && duel);
  const closed = duel && !OPEN.has(duel.status);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.dim}>
      <Touchable style={StyleSheet.absoluteFill} onPress={props.onClose} accessibilityLabel="Kapat" feedback="none" />
      <View style={[styles.sheet, { marginTop: props.top + 40, paddingBottom: props.bottom + space.lg }]}>
        <LinearGradient colors={ELITE_UI.friendGrad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.head}>
          <View style={styles.headIcon}>
            <Ionicons name="people" size={22} color={CARTOON.white} />
          </View>
          <View style={{ flex: 1, marginLeft: space.sm }}>
            <Text style={styles.headTitle} {...textScale.badge}>
              ARKADAŞINLA OYNA
            </Text>
            <Text style={styles.headSub} {...textScale.dense}>
              Davet kodu · iki telefon · gerçek zamanlı maç
            </Text>
          </View>
          <Touchable onPress={props.onClose} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel="Kapat">
            <Ionicons name="close" size={20} color={CARTOON.white} />
          </Touchable>
        </LinearGradient>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" bounces={false}>
          {!props.signedIn ? (
            <View style={styles.center}>
              <Ionicons name="person-circle-outline" size={44} color={ELITE_UI.gold} />
              <Text style={styles.text} {...textScale.dense}>
                Arkadaşınla oynamak için giriş yapman gerekiyor.
              </Text>
              <View style={{ height: space.md }} />
              <GameButton label="GİRİŞ YAP" icon="log-in-outline" onPress={props.onSignIn} />
            </View>
          ) : lobby && duel ? (
            <Lobby
              duel={duel}
              closed={Boolean(closed)}
              copied={copied}
              setupText={duel.setup ? props.setupText(duel.setup.size, duel.setup.minutes) : null}
              onShare={share}
              onChat={() => setChatOpen(true)}
              onCopy={copy}
              onCancel={() => leave.mutate(duel.id)}
              onNew={() => setDuelId(null)}
              cancelling={leave.isPending}
            />
          ) : duelId ? (
            <View style={styles.center}>
              <ActivityIndicator color={ELITE_UI.gold} />
            </View>
          ) : (
            <>
              {/* Kod oluştur */}
              <View style={styles.card}>
                <View style={styles.cardHead}>
                  <View style={[styles.step, { backgroundColor: ELITE_UI.gold }]}>
                    <Ionicons name="add" size={18} color={CARTOON.goldInk} />
                  </View>
                  <Text style={styles.cardTitle} {...textScale.badge}>
                    DAVET KODU OLUŞTUR
                  </Text>
                </View>
                <Text style={styles.text} {...textScale.dense}>
                  {props.myTeamName ? `${props.myTeamName} ile ` : ""}
                  {props.setupText(props.size, props.minutes)} maç kurulur. Kodu arkadaşına gönder; o kendi takımıyla katılır.
                </Text>
                <View style={{ height: space.md }} />
                <GameButton label={create.isPending ? "KOD HAZIRLANIYOR…" : "KOD OLUŞTUR"} icon="qr-code-outline" onPress={() => create.mutate()} disabled={create.isPending} />
              </View>

              <View style={styles.or}>
                <View style={styles.orLine} />
                <Text style={styles.orText} {...textScale.badge}>
                  YA DA
                </Text>
                <View style={styles.orLine} />
              </View>

              {/* Koda katıl */}
              <View style={styles.card}>
                <View style={styles.cardHead}>
                  <View style={[styles.step, { backgroundColor: CARTOON.white }]}>
                    <Ionicons name="enter-outline" size={16} color={CARTOON.goldInk} />
                  </View>
                  <Text style={styles.cardTitle} {...textScale.badge}>
                    KODLA KATIL
                  </Text>
                </View>
                <TextInput
                  value={code}
                  onChangeText={(t) => {
                    setErr(null);
                    setCode(normalizeDuelCode(t));
                  }}
                  placeholder="ABC234"
                  placeholderTextColor={ELITE_UI.muted}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={8}
                  style={styles.codeInput}
                  accessibilityLabel="Davet kodu"
                  returnKeyType="go"
                  onSubmitEditing={() => isDuelCode(code) && join.mutate()}
                />
                <GameButton label={join.isPending ? "KATILINIYOR…" : "MAÇA KATIL"} icon="football" onPress={() => join.mutate()} disabled={!isDuelCode(code) || join.isPending} />
              </View>
            </>
          )}
          {err ? (
            <Text style={styles.err} {...textScale.dense}>
              {err}
            </Text>
          ) : null}
        </ScrollView>
      </View>
      <ChatInviteSheet
        visible={chatOpen && Boolean(duel?.code)}
        onClose={() => setChatOpen(false)}
        game="eliteleague"
        elite={{ code: duel?.code ?? null, hostName: props.hostName, setupText: duel?.setup ? props.setupText(duel.setup.size, duel.setup.minutes) : undefined }}
      />
    </KeyboardAvoidingView>
  );
}

function Lobby(props: {
  duel: Duel;
  closed: boolean;
  copied: boolean;
  setupText: string | null;
  onShare: () => void;
  onChat: () => void;
  onCopy: () => void;
  onCancel: () => void;
  onNew: () => void;
  cancelling: boolean;
}) {
  const { duel } = props;
  const opponent = duel.me === "host" ? duel.guest : duel.host;
  if (props.closed) {
    const text =
      duel.status === "expired"
        ? "Davetin süresi doldu."
        : duel.status === "cancelled"
          ? duel.end_reason === "guest_left"
            ? "Rakibin lobiden ayrıldı."
            : "Davet iptal edildi."
          : "Bu maç bitti.";
    return (
      <View style={styles.center}>
        <Ionicons name="hourglass-outline" size={40} color={ELITE_UI.gold} />
        <Text style={styles.text} {...textScale.dense}>
          {text}
        </Text>
        <View style={{ height: space.md }} />
        <GameButton label="YENİ DAVET" icon="refresh" onPress={props.onNew} />
      </View>
    );
  }
  return (
    <View>
      {props.setupText ? (
        <View style={styles.setupPill}>
          <Ionicons name="football-outline" size={14} color={ELITE_UI.gold} />
          <Text style={styles.setupText} {...textScale.badge}>
            {props.setupText}
          </Text>
        </View>
      ) : null}
      {duel.status === "pending" && duel.code ? (
        <>
          <Text style={styles.label} {...textScale.badge}>
            DAVET KODUN
          </Text>
          <Touchable onPress={props.onCopy} feedback="card" style={styles.codeBox} accessibilityRole="button" accessibilityLabel={`Davet kodu ${duel.code.split("").join(" ")}, kopyala`}>
            {duel.code.split("").map((ch, i) => (
              <View key={i} style={styles.codeCell}>
                <Text style={styles.codeChar} {...textScale.badge}>
                  {ch}
                </Text>
              </View>
            ))}
          </Touchable>
          <View style={styles.actions}>
            <View style={{ flex: 1, marginRight: space.sm }}>
              <GameButton label="PAYLAŞ" icon="share-social" onPress={props.onShare} small />
            </View>
            <View style={{ flex: 1 }}>
              <GameButton label={props.copied ? "KOPYALANDI" : "KOPYALA"} icon={props.copied ? "checkmark" : "copy-outline"} onPress={props.onCopy} small tone="game" />
            </View>
          </View>
          <View style={styles.chatRow}>
            <GameButton label="MESAJLA DAVET ET" icon="chatbubbles" onPress={props.onChat} small />
          </View>
          <View style={styles.waitRow}>
            <ActivityIndicator color={ELITE_UI.gold} size="small" />
            <Text style={styles.waitText} {...textScale.dense}>
              Arkadaşın bekleniyor… Kod 30 dakika geçerli.
            </Text>
          </View>
        </>
      ) : (
        <View style={styles.versus}>
          <Player name={duel.host.name} tag="KURUCU" ready={duel.ready.host || duel.status === "active"} />
          <Text style={styles.vs} {...textScale.badge}>
            VS
          </Text>
          <Player name={duel.guest?.name ?? "…"} tag="KONUK" ready={duel.ready.guest || duel.status === "active"} />
        </View>
      )}
      {duel.status !== "pending" ? (
        <View style={styles.waitRow}>
          <ActivityIndicator color={ELITE_UI.gold} size="small" />
          <Text style={styles.waitText} {...textScale.dense}>
            {opponent ? `${opponent.name} hazır olunca maç başlar…` : "Maç hazırlanıyor…"}
          </Text>
        </View>
      ) : null}
      <View style={{ height: space.md }} />
      <GameButton label={props.cancelling ? "İPTAL EDİLİYOR…" : "İPTAL ET"} icon="close" tone="danger" small onPress={props.onCancel} disabled={props.cancelling} />
    </View>
  );
}

function Player({ name, tag, ready }: { name: string; tag: string; ready: boolean }) {
  return (
    <View style={styles.player}>
      <View style={[styles.avatar, ready && styles.avatarReady]}>
        <Ionicons name="person" size={26} color={CARTOON.white} />
      </View>
      <Text style={styles.playerTag} {...textScale.badge}>
        {tag}
      </Text>
      <Text style={styles.playerName} numberOfLines={1} {...textScale.dense}>
        {name}
      </Text>
      <Text style={[styles.playerState, ready && { color: CARTOON.green[1] }]} {...textScale.badge}>
        {ready ? "HAZIR" : "BEKLENİYOR"}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  dim: { ...StyleSheet.absoluteFillObject, backgroundColor: CARTOON.dim, justifyContent: "flex-end" },
  sheet: { width: "100%", maxWidth: 620, alignSelf: "center", backgroundColor: ELITE_UI.panel, borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl, maxHeight: "90%", overflow: "hidden", borderWidth: 1, borderBottomWidth: 0, borderColor: ELITE_UI.edge },
  head: { flexDirection: "row", alignItems: "center", paddingHorizontal: space.lg, paddingVertical: space.md },
  headIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: CARTOON.glassDark, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: CARTOON.glassEdge },
  headTitle: { ...type.h2, fontFamily: fonts.bold, fontStyle: "italic", letterSpacing: 0.5, color: CARTOON.white },
  headSub: { ...type.caption, fontFamily: fonts.semibold, color: CARTOON.white, opacity: 0.9 },
  closeBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: CARTOON.glassDark, alignItems: "center", justifyContent: "center" },
  body: { padding: space.lg },
  center: { alignItems: "center", paddingVertical: space.lg },
  card: { backgroundColor: ELITE_UI.soft, borderRadius: radius.xl, padding: space.md, borderWidth: 1, borderColor: ELITE_UI.line },
  cardHead: { flexDirection: "row", alignItems: "center", marginBottom: space.sm },
  step: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", marginRight: space.sm },
  cardTitle: { ...type.label, fontFamily: fonts.bold, letterSpacing: 0.8, color: ELITE_UI.ink },
  text: { ...type.label, fontFamily: fonts.medium, lineHeight: 20, color: ELITE_UI.muted, textAlign: "left" },
  or: { flexDirection: "row", alignItems: "center", marginVertical: space.md },
  orLine: { flex: 1, height: 1, backgroundColor: ELITE_UI.line },
  orText: { ...type.micro, fontFamily: fonts.bold, color: ELITE_UI.muted, marginHorizontal: space.sm, letterSpacing: 1 },
  codeInput: { ...type.scoreSm, fontFamily: fonts.bold, letterSpacing: 8, textAlign: "center", color: ELITE_UI.ink, backgroundColor: CARTOON.glassDark, borderRadius: radius.lg, borderWidth: 1.5, borderColor: ELITE_UI.edge, paddingVertical: space.sm, marginBottom: space.md },
  err: { ...type.label, fontFamily: fonts.semibold, color: CARTOON.red[0], textAlign: "center", marginTop: space.md },
  setupPill: { flexDirection: "row", alignItems: "center", alignSelf: "center", paddingHorizontal: space.md, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: ELITE_UI.soft, marginBottom: space.md },
  setupText: { ...type.labelSm, fontFamily: fonts.bold, color: ELITE_UI.ink, marginLeft: 6 },
  label: { ...type.micro, fontFamily: fonts.bold, letterSpacing: 1.2, color: ELITE_UI.gold, textAlign: "center" },
  codeBox: { flexDirection: "row", justifyContent: "center", marginTop: space.sm, marginBottom: space.md },
  codeCell: { width: 44, height: 56, marginHorizontal: 3, borderRadius: radius.md, backgroundColor: CARTOON.glassDark, borderWidth: 1.5, borderColor: ELITE_UI.edge, alignItems: "center", justifyContent: "center" },
  codeChar: { ...type.scoreLg, fontFamily: fonts.bold, color: ELITE_UI.gold },
  actions: { flexDirection: "row" },
  chatRow: { marginTop: space.sm },
  waitRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", marginTop: space.md },
  waitText: { ...type.labelSm, fontFamily: fonts.medium, color: ELITE_UI.muted, marginLeft: space.sm, flexShrink: 1 },
  versus: { flexDirection: "row", alignItems: "center", justifyContent: "center", marginVertical: space.sm },
  vs: { ...type.scoreLg, fontFamily: fonts.bold, fontStyle: "italic", color: ELITE_UI.gold, marginHorizontal: space.md },
  player: { alignItems: "center", width: 120 },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: ELITE_UI.soft, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: ELITE_UI.line },
  avatarReady: { borderColor: CARTOON.green[1] },
  playerTag: { ...type.micro, fontFamily: fonts.bold, letterSpacing: 1, color: ELITE_UI.gold, marginTop: space.s },
  playerName: { ...type.label, fontFamily: fonts.heading, color: ELITE_UI.ink, marginTop: 2 },
  playerState: { ...type.micro, fontFamily: fonts.bold, color: ELITE_UI.muted, marginTop: 2 },
});
