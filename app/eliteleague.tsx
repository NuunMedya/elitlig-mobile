/**
 * ELITELEAGUE — ElitLig takımlarıyla 7'ye 7 halı saha maçı.
 *
 * Oyunun kendisi `games/eliteleague.js` (WebView, Canvas 2D; kurallar ve
 * köprü orada). Bu ekran kabuktur:
 *   · MENÜ: arkada seçili takımınla haftanın rakibi arasında canlı vitrin
 *     maçı oynar. Takımın (üyenin kendi takımı varsayılan), HIZLI MAÇ (rakibi
 *     seç), SEZON (8 takımlı tek devreli lig, puan tablosu cihazda), süre ve
 *     zorluk.
 *   · MAÇ: tam ekran; sağ üstte durdur düğmesi (mola: devam · maçtan çık).
 *     Android geri tuşu molayı açar.
 *   · SONUÇ: skor, goller, istatistik; sezonda hafta kapanır ve tablo güncellenir.
 *
 * Takımlar `/api/arena/eliteleague/teams` ucundan (seçili il; yetmezse Türkiye
 * geneli). Gelmezse oyun iki varsayılan takımla oynanır. Kariyer sayaçları,
 * seçimler ve sezon cihazda saklanır (AsyncStorage).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, BackHandler, Image, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { HudPauseButton, OVERLAY_PAUSE, PAUSE_HUD_INSET } from "@/components/game/HudPauseButton";
import { WebGame, type GameOverPayload, type WebGameHandle } from "@/components/game/WebGame";
import { GameButton } from "@/components/puzzle/LevelSheets";
import { Touchable, useReduceMotion } from "@/components/ui";
import { getEliteLeagueTeams, type EliteLeagueTeam } from "@/lib/api/arena";
import { CARTOON } from "@/lib/game/cartoon";
import { ELITE_SCRIM } from "@/lib/game/elitePalette";
import { myFixture, newSeason, playRound, seasonValid, skipRound, standings, type Season } from "@/lib/game/eliteLeagueSeason";
import { useAuth } from "@/providers/AuthProvider";
import { useScope } from "@/providers/ScopeProvider";
import { fonts, radius, space, textScale, type, upperTR } from "@/theme";

/* ───────────────────────────── kayıtlar ───────────────────────────── */

const KEY = {
  team: "elitlig.eliteleague.team.v1",
  settings: "elitlig.eliteleague.settings.v1",
  season: "elitlig.eliteleague.season.v1",
  career: "elitlig.eliteleague.career.v1",
  sound: "elitlig.arena.sound.v1",
};

interface Settings {
  minutes: number;
  difficulty: 0 | 1 | 2;
}
interface Career {
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  titles: number;
}
const EMPTY_CAREER: Career = { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, titles: 0 };
const MINUTES = [3, 5, 8];
const LEVELS: { key: 0 | 1 | 2; label: string }[] = [
  { key: 0, label: "Kolay" },
  { key: 1, label: "Orta" },
  { key: 2, label: "Zor" },
];

async function readJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
const writeJson = (key: string, value: unknown) => AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => undefined);

type Phase = "menu" | "playing" | "result";
type Sheet = null | "myTeam" | "opponent" | "season";
type Mode = "quick" | "season";

interface Result {
  payload: GameOverPayload;
  scorers: { side: number; name: string; minute: number; own: number }[];
  home: EliteLeagueTeam | null;
  away: EliteLeagueTeam | null;
  mode: Mode;
  seasonWon?: boolean;
}

/* ════════════════════════════════ EKRAN ════════════════════════════════ */

export default function EliteLeagueScreen() {
  const router = useRouter();
  const scope = useScope();
  const auth = useAuth();
  const reduceMotion = useReduceMotion();
  const insets = useSafeAreaInsets();
  const game = useRef<WebGameHandle>(null);

  const query = useQuery({
    queryKey: ["arena", "eliteleague", "teams", scope.cityId ?? 0, auth.user?.player_id ?? 0],
    queryFn: () => getEliteLeagueTeams(scope.cityId ?? null),
    staleTime: 30 * 60_000,
    retry: 1,
  });
  const teams = useMemo(() => query.data?.teams ?? [], [query.data]);
  const byId = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);

  const [phase, setPhase] = useState<Phase>("menu");
  const phaseRef = useRef<Phase>("menu");
  const [sheet, setSheet] = useState<Sheet>(null);
  const [menu, setMenu] = useState(false);
  const [ready, setReady] = useState(false);
  const [sound, setSound] = useState(true);
  const [myId, setMyId] = useState<number | null>(null);
  const [oppId, setOppId] = useState<number | null>(null);
  const [settings, setSettings] = useState<Settings>({ minutes: 5, difficulty: 1 });
  const [season, setSeason] = useState<Season | null>(null);
  const [career, setCareer] = useState<Career>(EMPTY_CAREER);
  const [result, setResult] = useState<Result | null>(null);
  const [mode, setMode] = useState<Mode>("quick");
  const scorersRef = useRef<Result["scorers"]>([]);
  const matchRef = useRef<{ home: EliteLeagueTeam | null; away: EliteLeagueTeam | null; mode: Mode }>({ home: null, away: null, mode: "quick" });

  const setPhaseBoth = (next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  };

  /* ── kayıtları yükle ── */
  useEffect(() => {
    void (async () => {
      const [team, st, ss, cr, snd] = await Promise.all([
        readJson<number>(KEY.team),
        readJson<Settings>(KEY.settings),
        readJson<Season>(KEY.season),
        readJson<Career>(KEY.career),
        AsyncStorage.getItem(KEY.sound).catch(() => null),
      ]);
      if (typeof team === "number") setMyId(team);
      if (st && MINUTES.includes(st.minutes)) setSettings({ minutes: st.minutes, difficulty: ([0, 1, 2] as const).includes(st.difficulty) ? st.difficulty : 1 });
      if (ss) setSeason(ss);
      if (cr) setCareer({ ...EMPTY_CAREER, ...cr });
      if (snd === "0") setSound(false);
    })();
  }, []);

  /* ── varsayılan takım: kaydedilen, yoksa üyenin kendi takımı, yoksa ilki ── */
  const myTeam: EliteLeagueTeam | null = (myId != null ? byId.get(myId) : null) ?? (query.data?.myTeamId != null ? byId.get(query.data.myTeamId) : null) ?? teams[0] ?? null;
  const validSeason = season && myTeam && seasonValid(season, teams) && season.myTeamId === myTeam.id ? season : null;
  const seasonFx = validSeason && !validSeason.done ? myFixture(validSeason) : null;
  const seasonOpp = seasonFx && myTeam ? byId.get(seasonFx.home === myTeam.id ? seasonFx.away : seasonFx.home) ?? null : null;
  const quickOpp: EliteLeagueTeam | null = (oppId != null && oppId !== myTeam?.id ? byId.get(oppId) : null) ?? teams.find((t) => t.id !== myTeam?.id) ?? null;

  /* ── vitrin maçı: takımın ve sıradaki rakip ── */
  const demoKey = `${myTeam?.id ?? 0}-${(seasonOpp ?? quickOpp)?.id ?? 0}`;
  useEffect(() => {
    if (!ready || phaseRef.current === "playing") return;
    game.current?.send({ type: "demo", home: myTeam ?? undefined, away: seasonOpp ?? quickOpp ?? undefined });
    // demoKey yeterli: takımlar değişince vitrin yenilenir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, demoKey]);

  /* ── config: ses, hareket, güvenli alan, durdur düğmesi payı ── */
  const safeTop = Math.round(insets.top);
  const safeBottom = Math.round(insets.bottom);
  const safeLeft = Math.round(insets.left);
  const safeRight = Math.round(insets.right);
  const win = useWindowDimensions();
  const landscape = win.width > win.height;
  useEffect(() => {
    if (!ready) return;
    game.current?.send({
      type: "config",
      sound,
      reduceMotion,
      hudInset: phase === "playing" ? { top: PAUSE_HUD_INSET.top, right: PAUSE_HUD_INSET.right + safeRight } : { top: 0, right: 0 },
      safeArea: { top: safeTop, bottom: safeBottom },
    });
    // Yatay ekranda çentik / yuvarlak köşe: kontroller ve skor tablosu içeri alınır.
    game.current?.send({ type: "insets", left: safeLeft, right: safeRight });
  }, [ready, sound, reduceMotion, safeTop, safeBottom, safeLeft, safeRight, phase]);

  /* ── ekran açık kalsın (maç sırasında) ── */
  useEffect(() => {
    if (phase !== "playing") return;
    void activateKeepAwakeAsync("eliteleague").catch(() => undefined);
    return () => {
      void deactivateKeepAwake("eliteleague").catch(() => undefined);
    };
  }, [phase]);

  /* ── odak / arka plan: maç durur ── */
  const focused = useRef(true);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      if (phaseRef.current === "playing" && !menu) game.current?.send({ type: "resume" });
      return () => {
        focused.current = false;
        game.current?.send({ type: "pause" });
      };
    }, [menu]),
  );
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        game.current?.send({ type: "pause" });
        if (phaseRef.current === "playing") setMenu(true);
      }
    });
    return () => sub.remove();
  }, []);

  /* ── geri tuşu ── */
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        if (phaseRef.current === "playing") {
          openMenu();
          return true;
        }
        if (sheet) {
          setSheet(null);
          return true;
        }
        return false;
      });
      return () => sub.remove();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sheet]),
  );

  const openMenu = () => {
    game.current?.send({ type: "pause" });
    setMenu(true);
  };
  const closeMenu = () => {
    setMenu(false);
    game.current?.send({ type: "resume" });
  };

  /* ── maçı başlat ── */
  const kickoff = (m: Mode) => {
    const home = myTeam;
    const away = m === "season" ? seasonOpp : quickOpp;
    matchRef.current = { home, away, mode: m };
    scorersRef.current = [];
    setMode(m);
    setResult(null);
    setSheet(null);
    setMenu(false);
    setPhaseBoth("playing");
    game.current?.send({ type: "match", home: home ?? undefined, away: away ?? undefined, minutes: settings.minutes, difficulty: settings.difficulty });
    game.current?.send({ type: "resume" });
    game.current?.send({ type: "start" });
  };

  const quitMatch = () => {
    setMenu(false);
    setPhaseBoth("menu");
    game.current?.send({ type: "resume" });
    game.current?.send({ type: "demo", home: myTeam ?? undefined, away: seasonOpp ?? quickOpp ?? undefined });
  };

  const onEvent = (msg: Record<string, unknown>) => {
    if (msg.type === "scorers" && Array.isArray(msg.list)) scorersRef.current = msg.list as Result["scorers"];
  };

  const onOver = (payload: GameOverPayload) => {
    const { home, away, mode: m } = matchRef.current;
    const gf = payload.stats.gf ?? 0;
    const ga = payload.stats.ga ?? 0;
    // kariyer
    const nextCareer: Career = {
      ...career,
      played: career.played + 1,
      won: career.won + (gf > ga ? 1 : 0),
      drawn: career.drawn + (gf === ga ? 1 : 0),
      lost: career.lost + (gf < ga ? 1 : 0),
      gf: career.gf + gf,
      ga: career.ga + ga,
    };
    let seasonWon = false;
    if (m === "season" && validSeason && home) {
      const overallOf = (id: number) => byId.get(id)?.overall ?? 70;
      const next = playRound(validSeason, gf, ga, overallOf);
      // Kullanıcının bay haftaları kendiliğinden geçer.
      let s = next;
      while (!s.done && !myFixture(s)) s = skipRound(s, overallOf);
      if (s.done && standings(s)[0]?.id === home.id) {
        seasonWon = true;
        nextCareer.titles += 1;
      }
      setSeason(s);
      void writeJson(KEY.season, s);
    }
    setCareer(nextCareer);
    void writeJson(KEY.career, nextCareer);
    setResult({ payload, scorers: scorersRef.current, home, away, mode: m, seasonWon });
    setPhaseBoth("result");
  };

  /* ── seçimler ── */
  const chooseMyTeam = (id: number) => {
    setMyId(id);
    void writeJson(KEY.team, id);
    setSheet(null);
  };
  const chooseOpp = (id: number) => {
    setOppId(id);
    setSheet(null);
  };
  const changeSettings = (next: Partial<Settings>) => {
    const s = { ...settings, ...next };
    setSettings(s);
    void writeJson(KEY.settings, s);
  };
  const startSeason = () => {
    if (!myTeam) return;
    let s = newSeason(myTeam.id, teams);
    const overallOf = (id: number) => byId.get(id)?.overall ?? 70;
    while (!s.done && !myFixture(s)) s = skipRound(s, overallOf);
    setSeason(s);
    void writeJson(KEY.season, s);
  };
  const toggleSound = () => {
    const next = !sound;
    setSound(next);
    void AsyncStorage.setItem(KEY.sound, next ? "1" : "0").catch(() => undefined);
  };

  /* ════════════════════════════ çizim ════════════════════════════ */

  return (
    <View style={styles.root}>
      <WebGame ref={game} game="eliteleague" onReady={() => setReady(true)} onOver={onOver} onEvent={onEvent} accessibilityLabel="ELITELEAGUE maç alanı" />

      {phase === "playing" ? (
        <HudPauseButton onPress={openMenu} style={[styles.pause, { top: safeTop + OVERLAY_PAUSE.top, right: OVERLAY_PAUSE.right + safeRight }]} />
      ) : null}

      {phase === "menu" ? (
        <MenuOverlay
          top={safeTop}
          bottom={safeBottom}
          right={safeRight}
          landscape={landscape}
          loading={query.isLoading}
          failed={query.isError || (!query.isLoading && teams.length === 0)}
          scope={query.data?.scope}
          myTeam={myTeam}
          quickOpp={quickOpp}
          season={validSeason}
          seasonOpp={seasonOpp}
          byId={byId}
          settings={settings}
          career={career}
          sound={sound}
          onBack={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/oyunlar"))}
          onSound={toggleSound}
          onPickTeam={() => setSheet("myTeam")}
          onPickOpp={() => setSheet("opponent")}
          onSeason={() => setSheet("season")}
          onQuick={() => kickoff("quick")}
          onSettings={changeSettings}
          ready={ready}
        />
      ) : null}

      {phase === "menu" && (sheet === "myTeam" || sheet === "opponent") ? (
        <TeamSheet
          top={safeTop}
          bottom={safeBottom}
          title={sheet === "myTeam" ? "Takımını seç" : "Rakibini seç"}
          teams={sheet === "opponent" ? teams.filter((t) => t.id !== myTeam?.id) : teams}
          selectedId={sheet === "myTeam" ? myTeam?.id ?? null : quickOpp?.id ?? null}
          onSelect={sheet === "myTeam" ? chooseMyTeam : chooseOpp}
          onClose={() => setSheet(null)}
        />
      ) : null}

      {phase === "menu" && sheet === "season" ? (
        <SeasonSheet
          top={safeTop}
          bottom={safeBottom}
          season={validSeason}
          myTeam={myTeam}
          opp={seasonOpp}
          byId={byId}
          canStart={Boolean(myTeam && teams.length >= 2)}
          onNew={startSeason}
          onPlay={() => kickoff("season")}
          onClose={() => setSheet(null)}
        />
      ) : null}

      {phase === "result" && result ? (
        <ResultOverlay
          top={safeTop}
          bottom={safeBottom}
          result={result}
          season={validSeason ?? season}
          byId={byId}
          onAgain={() => kickoff(result.mode === "season" && seasonOpp ? "season" : "quick")}
          againLabel={result.mode === "season" ? (seasonOpp ? "SONRAKİ MAÇ" : "SEZON BİTTİ") : "RÖVANŞ"}
          againDisabled={result.mode === "season" && !seasonOpp}
          onMenu={quitMatch}
          onTable={() => {
            quitMatch();
            setSheet("season");
          }}
        />
      ) : null}

      {menu && phase === "playing" ? (
        <View style={styles.dim}>
          <View style={styles.pauseCard}>
            <Text style={styles.pauseTitle} {...textScale.dense}>
              MOLA
            </Text>
            <Text style={styles.pauseSub} {...textScale.dense}>
              {mode === "season" ? "Sezon maçı" : "Hızlı maç"} · {matchRef.current.home?.name ?? "Ev sahibi"} – {matchRef.current.away?.name ?? "Deplasman"}
            </Text>
            <GameButton label="Devam et" icon="play" onPress={closeMenu} />
            <View style={{ height: space.sm }} />
            <GameButton label="Maçtan çık" icon="exit-outline" tone="danger" onPress={quitMatch} small />
            <Touchable onPress={toggleSound} style={styles.soundRow} accessibilityRole="switch" accessibilityState={{ checked: sound }} accessibilityLabel="Ses">
              <Ionicons name={sound ? "volume-high" : "volume-mute"} size={18} color={CARTOON.cardInk} />
              <Text style={styles.soundText}>{sound ? "Ses açık" : "Ses kapalı"}</Text>
            </Touchable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

/* ═══════════════════════════ parçalar ═══════════════════════════ */

function Crest({ team, size = 40 }: { team: EliteLeagueTeam | null; size?: number }) {
  const [failed, setFailed] = useState(false);
  if (team?.logo && !failed) {
    return <Image source={{ uri: team.logo }} onError={() => setFailed(true)} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: CARTOON.card }} accessibilityIgnoresInvertColors />;
  }
  const primary = team?.kit.primary ?? CARTOON.purple[1];
  const secondary = team?.kit.secondary ?? CARTOON.white;
  return (
    <View style={[styles.crest, { width: size, height: size, borderRadius: size / 2, backgroundColor: primary }]}>
      <View style={[styles.crestStripe, { backgroundColor: secondary, width: size * 0.22 }]} />
      <Text style={[styles.crestText, { fontSize: size * 0.3, color: CARTOON.white }]} {...textScale.badge}>
        {team?.short ?? "?"}
      </Text>
    </View>
  );
}

function Stars({ overall }: { overall: number }) {
  // 58–92 arası → 1–5 yıldız (yarımlı)
  const v = Math.max(1, Math.min(5, 1 + ((overall - 60) / 28) * 4));
  return (
    <View style={styles.stars} accessibilityLabel={`Güç ${overall}`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <Ionicons key={i} name={v >= i + 1 ? "star" : v >= i + 0.5 ? "star-half" : "star-outline"} size={12} color={CARTOON.star} />
      ))}
    </View>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Touchable onPress={onPress} haptic="light" style={[styles.chip, active && styles.chipOn]} accessibilityRole="button" accessibilityState={{ selected: active }}>
      <Text style={[styles.chipText, active && styles.chipTextOn]} {...textScale.badge}>
        {label}
      </Text>
    </Touchable>
  );
}

function MenuOverlay(props: {
  top: number;
  bottom: number;
  right: number;
  landscape: boolean;
  loading: boolean;
  failed: boolean;
  scope?: "city" | "all";
  myTeam: EliteLeagueTeam | null;
  quickOpp: EliteLeagueTeam | null;
  season: Season | null;
  seasonOpp: EliteLeagueTeam | null;
  byId: Map<number, EliteLeagueTeam>;
  settings: Settings;
  career: Career;
  sound: boolean;
  ready: boolean;
  onBack: () => void;
  onSound: () => void;
  onPickTeam: () => void;
  onPickOpp: () => void;
  onSeason: () => void;
  onQuick: () => void;
  onSettings: (s: Partial<Settings>) => void;
}) {
  const { myTeam, quickOpp, season, seasonOpp, settings, career } = props;
  const myRank = season ? standings(season).findIndex((r) => r.id === myTeam?.id) + 1 : 0;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <LinearGradient colors={ELITE_SCRIM.colors} locations={ELITE_SCRIM.locations} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <View style={[styles.topBar, { paddingTop: props.top + space.sm }]}>
        <Touchable onPress={props.onBack} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Geri">
          <Ionicons name="chevron-back" size={22} color={CARTOON.white} />
        </Touchable>
        <View style={styles.brand}>
          <Text style={styles.brandTitle} {...textScale.badge}>
            ELITE<Text style={styles.brandAccent}>LEAGUE</Text>
          </Text>
          <Text style={styles.brandSub} {...textScale.dense}>
            ElitLig takımlarıyla 7'ye 7 halı saha
          </Text>
        </View>
        <Touchable onPress={props.onSound} style={styles.iconBtn} accessibilityRole="switch" accessibilityState={{ checked: props.sound }} accessibilityLabel="Ses">
          <Ionicons name={props.sound ? "volume-high" : "volume-mute"} size={20} color={CARTOON.white} />
        </Touchable>
      </View>

      <View style={{ flex: 1 }} pointerEvents="none" />

      <ScrollView
        style={props.landscape ? [styles.menuSide, { top: props.top + 64, right: props.right + space.sm }] : styles.menuScroll}
        contentContainerStyle={[styles.menuBody, { paddingBottom: props.bottom + space.lg }]} showsVerticalScrollIndicator={false} bounces={false}>
        {/* Takımım */}
        <Touchable onPress={props.onPickTeam} feedback="card" style={styles.teamCard} accessibilityRole="button" accessibilityLabel={`Takımın ${myTeam?.name ?? "yükleniyor"}, değiştir`}>
          <Crest team={myTeam} size={52} />
          <View style={{ flex: 1, marginLeft: space.md }}>
            <Text style={styles.cardKicker} {...textScale.badge}>
              {myTeam?.mine ? "KENDİ TAKIMIN" : "TAKIMIN"}
            </Text>
            <Text style={styles.teamName} numberOfLines={1} {...textScale.dense}>
              {props.loading ? "Takımlar yükleniyor…" : myTeam?.name ?? "Elit Kartallar"}
            </Text>
            {myTeam ? (
              <View style={styles.row}>
                <Stars overall={myTeam.overall} />
                <Text style={styles.cardMeta} {...textScale.dense}>
                  {"  "}Güç {myTeam.overall} · {myTeam.players.length} oyuncu
                </Text>
              </View>
            ) : null}
          </View>
          <View style={styles.changePill}>
            <Ionicons name="swap-horizontal" size={14} color={CARTOON.navy} />
            <Text style={styles.changeText} {...textScale.badge}>
              Değiştir
            </Text>
          </View>
        </Touchable>
        {props.failed ? (
          <Text style={styles.note} {...textScale.dense}>
            Lig takımları şu an yüklenemedi; iki Elitlig takımıyla oynayabilirsin.
          </Text>
        ) : props.scope === "all" ? (
          <Text style={styles.note} {...textScale.dense}>
            İlinde yeterli takım yok: Türkiye genelinin takımları.
          </Text>
        ) : null}

        {/* Modlar */}
        <View style={styles.modes}>
          <Touchable onPress={props.onPickOpp} feedback="card" style={[styles.modeCard, { marginRight: space.sm }]} accessibilityRole="button" accessibilityLabel="Hızlı maç rakibini seç">
            <Text style={styles.cardKicker} {...textScale.badge}>
              HIZLI MAÇ
            </Text>
            <View style={[styles.row, { marginTop: space.s }]}>
              <Crest team={quickOpp} size={30} />
              <Text style={styles.modeTeam} numberOfLines={2} {...textScale.dense}>
                {quickOpp?.name ?? "Elit Yıldızlar"}
              </Text>
            </View>
            <Text style={styles.modeHint} {...textScale.dense}>
              Rakibi değiştirmek için dokun
            </Text>
          </Touchable>
          <Touchable onPress={props.onSeason} feedback="card" style={styles.modeCard} accessibilityRole="button" accessibilityLabel="Sezon modu">
            <Text style={styles.cardKicker} {...textScale.badge}>
              SEZON
            </Text>
            {season ? (
              <>
                <Text style={styles.modeBig} {...textScale.badge}>
                  {season.done ? "Bitti" : `${myRank}.`}
                </Text>
                <Text style={styles.modeHint} numberOfLines={1} {...textScale.dense}>
                  {season.done ? "Tabloya bak · yeni sezon" : `${season.round + 1}. hafta · ${seasonOpp?.short ?? ""}`}
                </Text>
              </>
            ) : (
              <>
                <Ionicons name="trophy" size={26} color={CARTOON.star} style={{ marginTop: space.s }} />
                <Text style={styles.modeHint} {...textScale.dense}>
                  8 takımlı lig, şampiyonluk
                </Text>
              </>
            )}
          </Touchable>
        </View>

        {/* Ayarlar */}
        <View style={styles.settings}>
          <View style={styles.settingRow}>
            <Text style={styles.settingLabel} {...textScale.dense}>
              Süre
            </Text>
            <View style={styles.row}>
              {MINUTES.map((m) => (
                <Chip key={m} label={`${m} dk`} active={settings.minutes === m} onPress={() => props.onSettings({ minutes: m })} />
              ))}
            </View>
          </View>
          <View style={styles.settingRow}>
            <Text style={styles.settingLabel} {...textScale.dense}>
              Zorluk
            </Text>
            <View style={styles.row}>
              {LEVELS.map((l) => (
                <Chip key={l.key} label={l.label} active={settings.difficulty === l.key} onPress={() => props.onSettings({ difficulty: l.key })} />
              ))}
            </View>
          </View>
        </View>

        <GameButton label={props.ready ? "MAÇA BAŞLA" : "Saha hazırlanıyor…"} icon="football" onPress={props.onQuick} disabled={!props.ready} accessibilityLabel="Hızlı maça başla" />

        <View style={styles.careerRow}>
          <CareerStat label="Maç" value={career.played} />
          <CareerStat label="G" value={career.won} />
          <CareerStat label="B" value={career.drawn} />
          <CareerStat label="M" value={career.lost} />
          <CareerStat label="Gol" value={career.gf} />
          <CareerStat label="Kupa" value={career.titles} icon="trophy" />
        </View>
        <Text style={styles.help} {...textScale.dense}>
          Sol: analog çubuk · ŞUT basılı tut = güç (topsuzken müdahale) · PAS dokun = yerden, basılı tut = havadan (topsuzken oyuncu değiştir) · ARA PAS = koşu yoluna pas (topsuzken arkadaşın baskı yapar) · HIZ = depar · Telefonu yan çevir: geniş saha
        </Text>
      </ScrollView>
    </View>
  );
}

function CareerStat({ label, value, icon }: { label: string; value: number; icon?: keyof typeof Ionicons.glyphMap }) {
  return (
    <View style={styles.careerStat}>
      <View style={styles.row}>
        {icon ? <Ionicons name={icon} size={12} color={CARTOON.star} style={{ marginRight: 2 }} /> : null}
        <Text style={styles.careerValue} {...textScale.badge}>
          {value}
        </Text>
      </View>
      <Text style={styles.careerLabel} {...textScale.badge}>
        {label}
      </Text>
    </View>
  );
}

function SheetFrame({ top, bottom, title, onClose, children }: { top: number; bottom: number; title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <View style={[styles.dim, { justifyContent: "flex-end" }]}>
      <Touchable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Kapat" feedback="none" />
      <View style={[styles.sheet, styles.sheetWide, { marginTop: top + 40, paddingBottom: bottom + space.lg }]}>
        <View style={styles.sheetHead}>
          <Text style={styles.sheetTitle} {...textScale.dense}>
            {title}
          </Text>
          <Touchable onPress={onClose} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel="Kapat">
            <Ionicons name="close" size={20} color={CARTOON.cardInk} />
          </Touchable>
        </View>
        {children}
      </View>
    </View>
  );
}

function TeamSheet(props: { top: number; bottom: number; title: string; teams: EliteLeagueTeam[]; selectedId: number | null; onSelect: (id: number) => void; onClose: () => void }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <SheetFrame top={props.top} bottom={props.bottom} title={props.title} onClose={props.onClose}>
      <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: space.lg }}>
        {props.teams.length === 0 ? (
          <Text style={styles.sheetEmpty} {...textScale.dense}>
            Takım listesi şu an boş.
          </Text>
        ) : null}
        {props.teams.map((t) => {
          const on = t.id === props.selectedId;
          return (
            <View key={t.id}>
              <Touchable onPress={() => props.onSelect(t.id)} style={[styles.teamRow, on && styles.teamRowOn]} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${t.name}, güç ${t.overall}`}>
                <Crest team={t} size={38} />
                <View style={{ flex: 1, marginLeft: space.md }}>
                  <Text style={styles.rowName} numberOfLines={1} {...textScale.dense}>
                    {t.name}
                    {t.mine ? "  · senin takımın" : ""}
                  </Text>
                  <View style={styles.row}>
                    <Stars overall={t.overall} />
                    <Text style={styles.rowMeta} {...textScale.dense}>
                      {"  "}Güç {t.overall}
                    </Text>
                  </View>
                </View>
                <Touchable onPress={() => setOpen(open === t.id ? null : t.id)} style={styles.squadBtn} accessibilityRole="button" accessibilityLabel={`${t.name} kadrosu`}>
                  <Ionicons name={open === t.id ? "chevron-up" : "people"} size={16} color={CARTOON.navy} />
                </Touchable>
              </Touchable>
              {open === t.id ? (
                <View style={styles.squad}>
                  {t.players.map((p) => (
                    <View key={p.id} style={styles.squadRow}>
                      <Text style={styles.squadNo} {...textScale.badge}>
                        {p.shirt ?? "–"}
                      </Text>
                      <Text style={styles.squadName} numberOfLines={1} {...textScale.dense}>
                        {p.name}
                        {p.role === "GK" ? " (K)" : ""}
                      </Text>
                      <Text style={styles.squadAttr} {...textScale.badge}>
                        {p.role === "GK" ? `REF ${p.attrs.reflex}` : `HIZ ${p.attrs.pace} · ŞUT ${p.attrs.shot} · PAS ${p.attrs.pass} · SAV ${p.attrs.defense}`}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          );
        })}
      </ScrollView>
    </SheetFrame>
  );
}

function SeasonSheet(props: {
  top: number;
  bottom: number;
  season: Season | null;
  myTeam: EliteLeagueTeam | null;
  opp: EliteLeagueTeam | null;
  byId: Map<number, EliteLeagueTeam>;
  canStart: boolean;
  onNew: () => void;
  onPlay: () => void;
  onClose: () => void;
}) {
  const { season, myTeam, opp, byId } = props;
  const rows = season ? standings(season) : [];
  const champion = season?.done ? byId.get(rows[0]?.id ?? -1) : null;
  return (
    <SheetFrame top={props.top} bottom={props.bottom} title={season ? `Sezon · ${Math.min(season.round + 1, season.rounds.length)}/${season.rounds.length}. hafta` : "Sezon"} onClose={props.onClose}>
      <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: space.lg }}>
        {!season ? (
          <View style={{ paddingVertical: space.lg }}>
            <Text style={styles.sheetText} {...textScale.dense}>
              {myTeam?.name ?? "Takımın"} ile ligin 7 takımına karşı tek devreli bir sezon oyna. Her hafta kendi maçını sen oynarsın, diğer maçlar takımların gücüne göre sonuçlanır. Zirveyi bitir, kupayı kaldır.
            </Text>
            <View style={{ height: space.lg }} />
            <GameButton label="SEZONU BAŞLAT" icon="trophy" onPress={props.onNew} disabled={!props.canStart} />
          </View>
        ) : (
          <>
            {champion ? (
              <View style={styles.champ}>
                <Ionicons name="trophy" size={22} color={CARTOON.star} />
                <Text style={styles.champText} {...textScale.dense}>
                  Şampiyon: {champion.name}
                </Text>
              </View>
            ) : null}
            <View style={styles.tableHead}>
              <Text style={[styles.th, { width: 22 }]}>#</Text>
              <Text style={[styles.th, { flex: 1 }]}>Takım</Text>
              {["O", "G", "B", "M", "AV", "P"].map((h) => (
                <Text key={h} style={[styles.th, styles.thNum]}>
                  {h}
                </Text>
              ))}
            </View>
            {rows.map((r, i) => {
              const t = byId.get(r.id);
              const me = r.id === season.myTeamId;
              return (
                <View key={r.id} style={[styles.tr, me && styles.trMe]}>
                  <Text style={[styles.td, { width: 22 }]}>{i + 1}</Text>
                  <View style={[styles.row, { flex: 1 }]}>
                    <View style={[styles.kitDot, { backgroundColor: t?.kit.primary ?? CARTOON.purple[1] }]} />
                    <Text style={[styles.td, styles.tdName, me && styles.tdMe]} numberOfLines={1}>
                      {t?.name ?? "Takım"}
                    </Text>
                  </View>
                  {[r.p, r.w, r.d, r.l, r.avg > 0 ? `+${r.avg}` : r.avg, r.pts].map((v, k) => (
                    <Text key={k} style={[styles.td, styles.thNum, k === 5 && styles.tdPts]}>
                      {v}
                    </Text>
                  ))}
                </View>
              );
            })}
            <View style={{ height: space.lg }} />
            {!season.done && opp ? (
              <GameButton label={`${season.round + 1}. HAFTA · ${upperTR(opp.short)} MAÇINI OYNA`} icon="football" onPress={props.onPlay} />
            ) : null}
            <View style={{ height: space.sm }} />
            <GameButton label={season.done ? "YENİ SEZON" : "Sezonu baştan başlat"} icon="refresh" tone={season.done ? "play" : "danger"} small onPress={props.onNew} />
          </>
        )}
      </ScrollView>
    </SheetFrame>
  );
}

function ResultOverlay(props: {
  top: number;
  bottom: number;
  result: Result;
  season: Season | null;
  byId: Map<number, EliteLeagueTeam>;
  againLabel: string;
  againDisabled: boolean;
  onAgain: () => void;
  onMenu: () => void;
  onTable: () => void;
}) {
  const { result } = props;
  const st = result.payload.stats;
  const gf = st.gf ?? 0;
  const ga = st.ga ?? 0;
  const title = result.seasonWon ? "ŞAMPİYON!" : gf > ga ? "GALİBİYET" : gf < ga ? "MAĞLUBİYET" : "BERABERLİK";
  const tone = result.seasonWon || gf > ga ? CARTOON.green : gf < ga ? CARTOON.red : CARTOON.gold;
  const stats: [string, string, string][] = [
    ["Topla oynama", `%${st.possession ?? 50}`, `%${100 - (st.possession ?? 50)}`],
    ["Şut", String(st.shots ?? 0), String(st.oppShots ?? 0)],
    ["İsabetli şut", String(st.shotsOn ?? 0), "–"],
    ["Pas", String(st.passes ?? 0), "–"],
    ["Top kapma", String(st.tackles ?? 0), "–"],
  ];
  const rank = props.season && result.mode === "season" ? standings(props.season).findIndex((r) => r.id === result.home?.id) + 1 : 0;
  return (
    <View style={styles.dim}>
      <ScrollView contentContainerStyle={{ paddingTop: props.top + space.xxl, paddingBottom: props.bottom + space.xxl, paddingHorizontal: space.lg }}>
        <View style={styles.resultCard}>
          <LinearGradient colors={tone} style={styles.resultBand}>
            <Text style={styles.resultTitle} {...textScale.badge}>
              {title}
            </Text>
            <Text style={styles.resultSub} {...textScale.dense}>
              {result.mode === "season" ? (rank ? `Sezon · ${rank}. sıradasın` : "Sezon maçı") : "Hızlı maç"}
            </Text>
          </LinearGradient>
          <View style={styles.scoreRow}>
            <View style={styles.scoreTeam}>
              <Crest team={result.home} size={46} />
              <Text style={styles.scoreName} numberOfLines={2} {...textScale.dense}>
                {result.home?.name ?? "Elit Kartallar"}
              </Text>
            </View>
            <Text style={styles.scoreBig} {...textScale.badge}>
              {gf} - {ga}
            </Text>
            <View style={styles.scoreTeam}>
              <Crest team={result.away} size={46} />
              <Text style={styles.scoreName} numberOfLines={2} {...textScale.dense}>
                {result.away?.name ?? "Elit Yıldızlar"}
              </Text>
            </View>
          </View>
          {result.scorers.length ? (
            <View style={styles.scorers}>
              {result.scorers.map((g, i) => (
                <View key={i} style={[styles.scorerRow, g.side === 1 && { justifyContent: "flex-end" }]}>
                  <Ionicons name="football" size={12} color={CARTOON.cardMuted} />
                  <Text style={styles.scorerText} numberOfLines={1} {...textScale.dense}>
                    {" "}
                    {g.name}
                    {g.own ? " (k.k.)" : ""} {g.minute}'
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
          <View style={styles.statBox}>
            {stats.map(([label, a, b]) => (
              <View key={label} style={styles.statRow}>
                <Text style={styles.statVal} {...textScale.badge}>
                  {a}
                </Text>
                <Text style={styles.statLabel} {...textScale.dense}>
                  {label}
                </Text>
                <Text style={[styles.statVal, { textAlign: "right" }]} {...textScale.badge}>
                  {b}
                </Text>
              </View>
            ))}
          </View>
          <View style={{ padding: space.lg, paddingTop: 0 }}>
            <GameButton label={props.againLabel} icon={result.mode === "season" ? "play-forward" : "refresh"} onPress={props.onAgain} disabled={props.againDisabled} />
            <View style={{ height: space.sm }} />
            {result.mode === "season" ? (
              <>
                <GameButton label="Puan tablosu" icon="list" tone="game" small onPress={props.onTable} />
                <View style={{ height: space.sm }} />
              </>
            ) : null}
            <GameButton label="Ana menü" icon="home" tone="danger" small onPress={props.onMenu} />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

/* ═══════════════════════════ stiller ═══════════════════════════ */

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: CARTOON.night[2] },
  pause: { position: "absolute" },
  row: { flexDirection: "row", alignItems: "center" },
  topBar: { position: "absolute", left: 0, right: 0, top: 0, flexDirection: "row", alignItems: "center", paddingHorizontal: space.lg, zIndex: 2 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: CARTOON.glassDark, borderWidth: 1, borderColor: CARTOON.glassEdge, alignItems: "center", justifyContent: "center" },
  brand: { flex: 1, alignItems: "center" },
  brandTitle: { ...type.largeTitle, fontFamily: fonts.bold, letterSpacing: 1.5, color: CARTOON.white, textShadowColor: CARTOON.textShadow, textShadowRadius: 8 },
  brandAccent: { color: CARTOON.star },
  brandSub: { ...type.labelSm, fontFamily: fonts.semibold, color: CARTOON.white, opacity: 0.85, marginTop: 2 },
  menuScroll: { flexGrow: 0, maxHeight: "72%" },
  /** Yatay: menü sağ sütunda, solda vitrin maçı görünür. */
  menuSide: { position: "absolute", bottom: 0, width: 380, maxWidth: "52%" },
  menuBody: { paddingHorizontal: space.lg, paddingTop: space.md },
  teamCard: { flexDirection: "row", alignItems: "center", backgroundColor: CARTOON.card, borderRadius: radius.xl, padding: space.md, shadowColor: CARTOON.softShadow, shadowOpacity: 1, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  cardKicker: { ...type.caption, fontFamily: fonts.bold, letterSpacing: 1, color: CARTOON.purple[1] },
  teamName: { ...type.h1, fontFamily: fonts.heading, color: CARTOON.cardInk, marginVertical: 1 },
  cardMeta: { ...type.labelSm, fontFamily: fonts.medium, color: CARTOON.cardMuted },
  changePill: { flexDirection: "row", alignItems: "center", backgroundColor: CARTOON.cardSoft, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: space.xs },
  changeText: { ...type.labelSm, fontFamily: fonts.semibold, color: CARTOON.navy, marginLeft: 4 },
  note: { ...type.labelSm, fontFamily: fonts.medium, color: CARTOON.white, opacity: 0.85, marginTop: space.s, textAlign: "center" },
  modes: { flexDirection: "row", marginTop: space.md },
  modeCard: { flex: 1, backgroundColor: CARTOON.card, borderRadius: radius.xl, padding: space.md, minHeight: 112 },
  modeTeam: { ...type.body, flex: 1, fontFamily: fonts.heading, color: CARTOON.cardInk, marginLeft: space.sm },
  modeBig: { ...type.scoreLg, fontFamily: fonts.bold, color: CARTOON.cardInk, marginTop: 2 },
  modeHint: { ...type.caption, fontFamily: fonts.medium, color: CARTOON.cardMuted, marginTop: space.s },
  settings: { marginTop: space.md, marginBottom: space.md, backgroundColor: CARTOON.glassDark, borderRadius: radius.xl, padding: space.md, borderWidth: 1, borderColor: CARTOON.glassEdge },
  settingRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: space.xs },
  settingLabel: { ...type.label, fontFamily: fonts.semibold, color: CARTOON.white },
  chip: { paddingHorizontal: space.md, paddingVertical: space.s, borderRadius: radius.pill, backgroundColor: CARTOON.glass, marginLeft: space.s },
  chipOn: { backgroundColor: CARTOON.star },
  chipText: { ...type.labelSm, fontFamily: fonts.semibold, color: CARTOON.white },
  chipTextOn: { color: CARTOON.goldInk },
  careerRow: { flexDirection: "row", justifyContent: "space-between", marginTop: space.md, backgroundColor: CARTOON.glassDark, borderRadius: radius.lg, paddingVertical: space.sm, paddingHorizontal: space.md },
  careerStat: { alignItems: "center", minWidth: 36 },
  careerValue: { ...type.scoreSm, fontFamily: fonts.bold, color: CARTOON.white },
  careerLabel: { ...type.micro, fontFamily: fonts.medium, color: CARTOON.white, opacity: 0.75 },
  help: { ...type.caption, fontFamily: fonts.medium, lineHeight: 16, color: CARTOON.white, opacity: 0.7, textAlign: "center", marginTop: space.md },
  crest: { alignItems: "center", justifyContent: "center", overflow: "hidden", borderWidth: 2, borderColor: CARTOON.white },
  crestStripe: { position: "absolute", top: 0, bottom: 0, opacity: 0.9 },
  crestText: { fontFamily: fonts.bold, textShadowColor: CARTOON.textShadow, textShadowRadius: 3 },
  stars: { flexDirection: "row" },
  dim: { ...StyleSheet.absoluteFillObject, backgroundColor: CARTOON.dim, justifyContent: "center" },
  pauseCard: { marginHorizontal: space.xxl, backgroundColor: CARTOON.card, borderRadius: radius.xxl, padding: space.xl },
  pauseTitle: { ...type.metric, fontFamily: fonts.bold, color: CARTOON.cardInk, textAlign: "center" },
  pauseSub: { ...type.label, fontFamily: fonts.medium, color: CARTOON.cardMuted, textAlign: "center", marginTop: space.xs, marginBottom: space.lg },
  soundRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", marginTop: space.md, paddingVertical: space.sm },
  soundText: { ...type.label, fontFamily: fonts.semibold, color: CARTOON.cardInk, marginLeft: space.s },
  sheetWide: { width: "100%", maxWidth: 620, alignSelf: "center" },
  sheet: { backgroundColor: CARTOON.card, borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl, maxHeight: "86%" },
  sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: space.lg },
  sheetTitle: { ...type.h1, fontFamily: fonts.heading, color: CARTOON.cardInk },
  sheetText: { ...type.body, fontFamily: fonts.regular, lineHeight: 20, color: CARTOON.cardInk },
  sheetEmpty: { ...type.label, fontFamily: fonts.medium, color: CARTOON.cardMuted, paddingVertical: space.lg },
  closeBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: CARTOON.cardSoft, alignItems: "center", justifyContent: "center" },
  teamRow: { flexDirection: "row", alignItems: "center", paddingVertical: space.sm, paddingHorizontal: space.sm, borderRadius: radius.lg, marginBottom: space.xs },
  teamRowOn: { backgroundColor: CARTOON.greenSoft },
  rowName: { ...type.h3, fontFamily: fonts.semibold, color: CARTOON.cardInk },
  rowMeta: { ...type.labelSm, fontFamily: fonts.medium, color: CARTOON.cardMuted },
  squadBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: CARTOON.cardSoft, alignItems: "center", justifyContent: "center" },
  squad: { backgroundColor: CARTOON.cardSoft, borderRadius: radius.md, padding: space.sm, marginBottom: space.sm },
  squadRow: { flexDirection: "row", alignItems: "center", paddingVertical: 3 },
  squadNo: { ...type.labelSm, width: 24, fontFamily: fonts.bold, color: CARTOON.purple[1] },
  squadName: { ...type.labelSm, flex: 1, fontFamily: fonts.semibold, color: CARTOON.cardInk },
  squadAttr: { ...type.micro, fontFamily: fonts.display, color: CARTOON.cardMuted },
  champ: { flexDirection: "row", alignItems: "center", backgroundColor: CARTOON.cardSoft, borderRadius: radius.lg, padding: space.md, marginBottom: space.md },
  champText: { ...type.h3, fontFamily: fonts.heading, color: CARTOON.cardInk, marginLeft: space.sm },
  tableHead: { flexDirection: "row", alignItems: "center", paddingVertical: space.xs, borderBottomWidth: 1, borderBottomColor: CARTOON.hairline },
  th: { ...type.caption, fontFamily: fonts.semibold, color: CARTOON.cardMuted },
  thNum: { width: 28, textAlign: "center" },
  tr: { flexDirection: "row", alignItems: "center", paddingVertical: space.s, borderBottomWidth: 1, borderBottomColor: CARTOON.hairline },
  trMe: { backgroundColor: CARTOON.greenSoft },
  td: { ...type.label, fontFamily: fonts.display, color: CARTOON.cardInk },
  tdName: { fontFamily: fonts.semibold, flex: 1, marginLeft: space.s },
  tdMe: { fontFamily: fonts.heading },
  tdPts: { fontFamily: fonts.bold },
  kitDot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1, borderColor: CARTOON.hairline },
  resultCard: { backgroundColor: CARTOON.card, borderRadius: radius.xxl, overflow: "hidden" },
  resultBand: { paddingVertical: space.lg, alignItems: "center" },
  resultTitle: { ...type.scoreLg, fontFamily: fonts.bold, letterSpacing: 1, color: CARTOON.white, textShadowColor: CARTOON.textShadow, textShadowRadius: 6 },
  resultSub: { ...type.label, fontFamily: fonts.semibold, color: CARTOON.white, marginTop: 2 },
  scoreRow: { flexDirection: "row", alignItems: "center", padding: space.lg },
  scoreTeam: { flex: 1, alignItems: "center" },
  scoreName: { ...type.label, fontFamily: fonts.semibold, color: CARTOON.cardInk, textAlign: "center", marginTop: space.s },
  scoreBig: { ...type.scoreHero, fontFamily: fonts.bold, color: CARTOON.cardInk, marginHorizontal: space.md },
  scorers: { paddingHorizontal: space.lg, paddingBottom: space.md },
  scorerRow: { flexDirection: "row", alignItems: "center", paddingVertical: 2 },
  scorerText: { ...type.labelSm, fontFamily: fonts.medium, color: CARTOON.cardMuted },
  statBox: { marginHorizontal: space.lg, marginBottom: space.lg, backgroundColor: CARTOON.cardSoft, borderRadius: radius.lg, padding: space.md },
  statRow: { flexDirection: "row", alignItems: "center", paddingVertical: 3 },
  statVal: { ...type.h3, width: 56, fontFamily: fonts.bold, color: CARTOON.cardInk },
  statLabel: { ...type.labelSm, flex: 1, textAlign: "center", fontFamily: fonts.medium, color: CARTOON.cardMuted },
});
