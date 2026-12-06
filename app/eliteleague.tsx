/**
 * ELITELEAGUE — ElitLig takımlarıyla 5'e 5'ten 11'e 11'e futbol maçı.
 *
 * Oyunun kendisi `games/eliteleague.js` (WebView, Canvas 2D; kurallar ve
 * köprü orada). Bu ekran kabuktur:
 *   · MENÜ: arkada seçili takımınla haftanın rakibi arasında canlı vitrin
 *     maçı oynar. Takımın (üyenin kendi takımı varsayılan), HIZLI MAÇ (rakibi
 *     seç), SEZON (8 takımlı tek devreli lig, puan tablosu cihazda), süre ve
 *     zorluk.
 *   · MAÇ ÖNCESİ: önce "Maç kaça kaç?" (5'e 5 … 11'e 11), sonra kadro:
 *     diziliş seç, ilk 11'i küçük sahada kur (mevkiye dokun → yedeğe dokun
 *     = değişiklik; iki mevkiye dokun = yer değiştir). Kadro takım + format
 *     başına saklanır; rakip en iyi ilk 11'iyle çıkar.
 *   · MAÇ: tam ekran; sağ üstte durdur düğmesi (mola: devam · maçtan çık).
 *     Android geri tuşu molayı açar.
 *   · SONUÇ: skor, goller, istatistik; sezonda hafta kapanır ve tablo güncellenir.
 *   · ARKADAŞINLA: davet koduyla iki telefonda gerçek zamanlı maç
 *     (components/game/EliteFriendSheet.tsx: kod oluştur / katıl / lobi).
 *     Kurucunun telefonu maçı oynatır, konuğun kumandası soketle gelir;
 *     ayrıntı aşağıda `Online` ve games/eliteleague.js "arkadaş maçı".
 *
 * Takımlar `/api/arena/eliteleague/teams` ucundan (seçili il; yetmezse Türkiye
 * geneli). Takım ve rakip seçiminde Türkiye genelindeki tüm ElitLig takımları
 * adla aranabilir (?q=); aramayla seçilen takımlar saklanır ve her açılışta
 * listeye eklenir (?ids=). Gelmezse oyun iki varsayılan takımla oynanır. Kariyer sayaçları,
 * seçimler ve sezon cihazda saklanır (AsyncStorage).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, AppState, BackHandler, Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EliteFriendSheet } from "@/components/game/EliteFriendSheet";
import { HudPauseButton, OVERLAY_PAUSE, PAUSE_HUD_INSET } from "@/components/game/HudPauseButton";
import { WebGame, type GameOverPayload, type WebGameHandle } from "@/components/game/WebGame";
import { GameButton } from "@/components/puzzle/LevelSheets";
import { Touchable, useReduceMotion } from "@/components/ui";
import { getEliteLeagueTeams, searchEliteLeagueTeams, type EliteLeagueTeam } from "@/lib/api/arena";
import { leaveDuel, reportDuelResult, type Duel } from "@/lib/api/duels";
import { emitGameRelay, onChatEvent, releaseChatSocket, retainChatSocket } from "@/lib/chatSocket";
import { useDuel } from "@/lib/duel/useDuel";
import { createGameLink, type GameLink, type LinkMode } from "@/lib/game/eliteLink";
import { CARTOON } from "@/lib/game/cartoon";
import { ELITE_PITCH, ELITE_SCRIM, ELITE_UI } from "@/lib/game/elitePalette";
import {
  autoLineup,
  DEFAULT_SIZE,
  FORMATIONS,
  formationSlots,
  isSize,
  lineupKey,
  lineupValid,
  SIZES,
  slotRating,
  squadFor,
  teamForMatch,
  validFormation,
  type MatchSize,
  type SavedLineup,
} from "@/lib/game/eliteLeagueLineup";
import { myFixture, newSeason, playRound, seasonValid, skipRound, standings, type Season } from "@/lib/game/eliteLeagueSeason";
import { useAuth } from "@/providers/AuthProvider";
import { useScope } from "@/providers/ScopeProvider";
import { fonts, radius, space, textScale, type, upperTR, displayName } from "@/theme";

/* ───────────────────────────── kayıtlar ───────────────────────────── */

const KEY = {
  team: "elitlig.eliteleague.team.v1",
  opp: "elitlig.eliteleague.opp.v1",
  settings: "elitlig.eliteleague.settings.v1",
  season: "elitlig.eliteleague.season.v1",
  career: "elitlig.eliteleague.career.v1",
  lineup: "elitlig.eliteleague.lineup.v1",
  sound: "elitlig.arena.sound.v1",
};

type Level = 0 | 1 | 2 | 3;
interface Settings {
  minutes: number;
  difficulty: Level;
  size: MatchSize;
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
const LEVELS: { key: Level; label: string }[] = [
  { key: 0, label: "Kolay" },
  { key: 1, label: "Orta" },
  { key: 2, label: "Zor" },
  { key: 3, label: "Efsane" },
];

/** "7'ye 7", "6'ya 6", "10'a 10" … (Türkçe ünlü uyumu). */
function sizeLabel(n: number): string {
  const suffix: Record<number, string> = { 5: "e", 6: "ya", 7: "ye", 8: "e", 9: "a", 10: "a", 11: "e" };
  return `${n}'${suffix[n] ?? "e"} ${n}`;
}
const SIZE_HINT: Record<MatchSize, string> = {
  5: "Dar saha, bol gol",
  6: "Halı saha",
  7: "Klasik halı saha",
  8: "Geniş halı saha",
  9: "Yarım saha",
  10: "Büyük saha",
  11: "Tam saha",
};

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
type Sheet = null | "myTeam" | "opponent" | "season" | "prematch" | "friend";
type Mode = "quick" | "season" | "friend";

/**
 * Arkadaş maçı (davet kodu, iki telefon). Kurucu maçı oynatır; mesajlar
 * sohbet soketinde game:relay ile gider. El sıkışma (RN katmanında):
 *   konuk → {k:"team", team}   (start gelene dek her 700 ms)
 *   kurucu → {k:"start", home, away, size, minutes}   (go gelene dek)
 *   konuk → {k:"go"}   → kurucu maçı başlatır
 * Diğer mesajlar (kare, kumanda, sonuç) oyuna aynen aktarılır.
 */
interface Online {
  id: number;
  role: "host" | "guest";
  size: MatchSize;
  minutes: number;
  mine: EliteLeagueTeam | null;
  start: Record<string, unknown> | null;
  gotTeam: boolean;
  started: boolean;
  go: boolean;
  over: boolean;
}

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

  const [loaded, setLoaded] = useState(false);
  const [myId, setMyId] = useState<number | null>(null);
  const [oppId, setOppId] = useState<number | null>(null);
  /** Aramayla seçilen, ilin listesinde olmayan takımlar (sunucu ids ile de döndürür). */
  const [extra, setExtra] = useState<EliteLeagueTeam[]>([]);
  // Yalnız açılıştaki kayıt: sonraki seçimler `extra` ile eklenir, liste yeniden çekilmez.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const savedIds = useMemo(() => [myId, oppId].filter((id): id is number => id != null).sort((a, b) => a - b), [loaded]);
  const query = useQuery({
    queryKey: ["arena", "eliteleague", "teams", scope.cityId ?? 0, auth.user?.player_id ?? 0, savedIds.join(",")],
    queryFn: () => getEliteLeagueTeams(scope.cityId ?? null, savedIds),
    staleTime: 30 * 60_000,
    retry: 1,
    enabled: loaded,
  });
  const teams = useMemo(() => {
    const base = query.data?.teams ?? [];
    const ids = new Set(base.map((t) => t.id));
    return [...base, ...extra.filter((t) => !ids.has(t.id))];
  }, [query.data, extra]);
  const byId = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);

  const [phase, setPhase] = useState<Phase>("menu");
  const phaseRef = useRef<Phase>("menu");
  const [sheet, setSheet] = useState<Sheet>(null);
  const [menu, setMenu] = useState(false);
  const [ready, setReady] = useState(false);
  const [sound, setSound] = useState(true);
  const [settings, setSettings] = useState<Settings>({ minutes: 5, difficulty: 1, size: DEFAULT_SIZE });
  const [lineups, setLineups] = useState<Record<string, SavedLineup>>({});
  const [preMode, setPreMode] = useState<Mode>("quick");
  const [season, setSeason] = useState<Season | null>(null);
  const [career, setCareer] = useState<Career>(EMPTY_CAREER);
  const [result, setResult] = useState<Result | null>(null);
  const [mode, setMode] = useState<Mode>("quick");
  const scorersRef = useRef<Result["scorers"]>([]);
  const params = useLocalSearchParams<{ duel?: string }>();
  const linkDuel = Number(params.duel) > 0 ? Number(params.duel) : null;
  const [friendDuel, setFriendDuel] = useState<number | null>(linkDuel);
  const onlineRef = useRef<Online | null>(null);
  const [online, setOnline] = useState<Online | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** Arkadaş maçı: iki telefon el sıkışıyor (maç henüz başlamadı). */
  const [linking, setLinking] = useState(false);
  const live = useDuel(online?.id ?? null);
  const matchRef = useRef<{ home: EliteLeagueTeam | null; away: EliteLeagueTeam | null; mode: Mode }>({ home: null, away: null, mode: "quick" });

  const setPhaseBoth = (next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  };

  /* ── kayıtları yükle ── */
  useEffect(() => {
    void (async () => {
      const [team, st, ss, cr, snd, lu, opp] = await Promise.all([
        readJson<number>(KEY.team),
        readJson<Settings>(KEY.settings),
        readJson<Season>(KEY.season),
        readJson<Career>(KEY.career),
        AsyncStorage.getItem(KEY.sound).catch(() => null),
        readJson<Record<string, SavedLineup>>(KEY.lineup),
        readJson<number>(KEY.opp),
      ]);
      if (typeof team === "number") setMyId(team);
      if (typeof opp === "number") setOppId(opp);
      if (st && MINUTES.includes(st.minutes)) {
        setSettings({
          minutes: st.minutes,
          difficulty: ([0, 1, 2, 3] as const).includes(st.difficulty) ? st.difficulty : 1,
          size: isSize(st.size) ? st.size : DEFAULT_SIZE,
        });
      }
      if (lu && typeof lu === "object") setLineups(lu);
      if (ss) setSeason(ss);
      if (cr) setCareer({ ...EMPTY_CAREER, ...cr });
      if (snd === "0") setSound(false);
      setLoaded(true);
    })();
  }, []);

  /* ── davet bağlantısı (elitlig://duello/KOD → ?duel=id): lobi açılır ── */
  useEffect(() => {
    if (!linkDuel) return;
    setFriendDuel(linkDuel);
    setSheet("friend");
  }, [linkDuel]);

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
    sendDemo();
    // demoKey yeterli: takımlar ya da format değişince vitrin yenilenir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, demoKey, settings.size]);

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
        if (!onlineRef.current) game.current?.send({ type: "pause" });
      };
    }, [menu]),
  );
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      // Arkadaş maçı durmaz (iki telefon aynı saatte); yalnız tek kişilik maç molaya girer.
      if (state !== "active" && !onlineRef.current) {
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
    if (!onlineRef.current) game.current?.send({ type: "pause" });
    setMenu(true);
  };
  const closeMenu = () => {
    setMenu(false);
    game.current?.send({ type: "resume" });
  };

  /* ── kadro: kayıtlı ilk 11 (takım + format), yoksa otomatik ── */
  const savedLineup = (team: EliteLeagueTeam, size: MatchSize): SavedLineup => {
    const saved = lineups[lineupKey(team.id, size)];
    const formation = validFormation(size, saved?.formation);
    const ids = saved && lineupValid(saved.ids, team, size) && saved.formation === formation ? saved.ids : autoLineup(team, size, formation);
    return { formation, ids };
  };
  const saveLineup = (team: EliteLeagueTeam, size: MatchSize, lu: SavedLineup) => {
    const next = { ...lineups, [lineupKey(team.id, size)]: lu };
    setLineups(next);
    void writeJson(KEY.lineup, next);
  };
  /** Maça gönderilecek iki takım: benimki kurduğum kadroyla, rakip en iyi ilk 11'iyle. */
  const matchTeams = (home: EliteLeagueTeam | null, away: EliteLeagueTeam | null, size: MatchSize) => {
    const mine = home ? savedLineup(home, size) : null;
    return {
      home: home && mine ? teamForMatch(home, size, mine.formation, mine.ids) : undefined,
      away: away ? teamForMatch(away, size, FORMATIONS[size][0]) : undefined,
    };
  };
  const sendDemo = () => {
    const t = matchTeams(myTeam, seasonOpp ?? quickOpp, settings.size);
    game.current?.send({ type: "demo", home: t.home, away: t.away, size: settings.size });
  };

  /* ── maç öncesi: önce "kaça kaç?", sonra kadro ── */
  const openPrematch = (m: Mode) => {
    setPreMode(m);
    setSheet("prematch");
  };

  /* ── maçı başlat ── */
  const kickoff = (m: Mode, size: MatchSize = settings.size) => {
    const home = myTeam;
    const away = m === "season" ? seasonOpp : quickOpp;
    matchRef.current = { home, away, mode: m };
    scorersRef.current = [];
    setMode(m);
    setResult(null);
    setSheet(null);
    setMenu(false);
    setPhaseBoth("playing");
    const t = matchTeams(home, away, size);
    game.current?.send({ type: "match", home: t.home, away: t.away, minutes: settings.minutes, difficulty: settings.difficulty, size });
    game.current?.send({ type: "resume" });
    game.current?.send({ type: "start" });
  };

  const quitMatch = () => {
    const o = onlineRef.current;
    if (o && !o.over) void leaveDuel(o.id).catch(() => undefined);
    endOnline();
    setMenu(false);
    setNotice(null);
    setLinking(false);
    setPhaseBoth("menu");
    game.current?.send({ type: "resume" });
    sendDemo();
  };

  const onEvent = (msg: Record<string, unknown>) => {
    if (msg.type === "scorers" && Array.isArray(msg.list)) scorersRef.current = msg.list as Result["scorers"];
    else if (msg.type === "net" && onlineRef.current && msg.d && typeof msg.d === "object") {
      if (linkRef.current) linkRef.current.send(msg.d as Record<string, unknown>);
      else emitGameRelay(onlineRef.current.id, msg.d);
    }
  };

  /* ── arkadaş maçı ── */
  const relayOff = useRef<(() => void) | null>(null);
  const relayTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const linkRef = useRef<GameLink | null>(null);
  const [linkMode, setLinkMode] = useState<LinkMode>("server");
  const endOnline = () => {
    linkRef.current?.close();
    linkRef.current = null;
    setLinkMode("server");
    relayOff.current?.();
    relayOff.current = null;
    if (relayTimer.current) clearInterval(relayTimer.current);
    relayTimer.current = null;
    if (onlineRef.current) releaseChatSocket();
    onlineRef.current = null;
    setOnline(null);
  };
  useEffect(() => () => endOnline(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const startOnline = (duel: Duel) => {
    if (onlineRef.current?.id === duel.id || (duel.me !== "host" && duel.me !== "guest")) return;
    endOnline();
    const size: MatchSize = isSize(duel.setup?.size) ? duel.setup.size : DEFAULT_SIZE;
    const minutes = Math.max(2, Math.min(12, Number(duel.setup?.minutes) || 5));
    const lu = myTeam ? savedLineup(myTeam, size) : null;
    const mine = myTeam && lu ? teamForMatch(myTeam, size, lu.formation, lu.ids) : null;
    const o: Online = { id: duel.id, role: duel.me, size, minutes, mine, start: null, gotTeam: false, started: false, go: false, over: false };
    onlineRef.current = o;
    setOnline(o);
    retainChatSocket();
    // Telefondan telefona doğrudan yol (kurulamazsa sunucu üzerinden sürer).
    linkRef.current = createGameLink({
      duelId: o.id,
      role: o.role,
      iceServers: duel.ice_servers,
      onMessage: (d) => {
        if (onlineRef.current?.id === o.id) game.current?.send({ type: "net", d });
      },
      onMode: setLinkMode,
    });
    scorersRef.current = [];
    setMode("friend");
    setResult(null);
    setSheet(null);
    setMenu(false);
    setNotice(null);
    setLinking(true);
    setPhaseBoth("playing");
    game.current?.send({ type: "resume" });
    if (o.role === "host") {
      // Konuğun takımı gelene dek bekleme ekranı: kendi takımınla boş maç kurulmaz.
      matchRef.current = { home: myTeam, away: null, mode: "friend" };
    }
    relayOff.current = onChatEvent<{ duel_id?: number; d?: Record<string, unknown> }>("game:relay", (payload) => {
      const cur = onlineRef.current;
      const d = payload?.d;
      if (!cur || payload?.duel_id !== cur.id || !d || typeof d !== "object") return;
      if (d.k === "rtc") {
        linkRef.current?.signal(d);
        return;
      }
      if (cur.role === "host" && d.k === "team") {
        if (!cur.gotTeam) {
          cur.gotTeam = true;
          // Konuk dinliyor: doğrudan bağlantıyı başlat.
          linkRef.current?.offer();
          const away = (d.team as EliteLeagueTeam | null) ?? null;
          matchRef.current = { home: cur.mine ?? myTeam, away, mode: "friend" };
          cur.start = { k: "start", home: cur.mine, away, size: cur.size, minutes: cur.minutes };
          game.current?.send({ type: "match", home: cur.mine ?? undefined, away: away ?? undefined, minutes: cur.minutes, size: cur.size, net: { role: "host" } });
        }
        emitGameRelay(cur.id, cur.start);
        return;
      }
      if (cur.role === "host" && d.k === "go") {
        if (!cur.go) {
          cur.go = true;
          setLinking(false);
          game.current?.send({ type: "start" });
        }
        return;
      }
      if (cur.role === "guest" && d.k === "start") {
        if (!cur.started) {
          cur.started = true;
          setLinking(false);
          const home = (d.home as EliteLeagueTeam | null) ?? null;
          // Konuğun gözünden: kendi takımı solda (sonuç ekranı), rakip kurucunun takımı.
          matchRef.current = { home: cur.mine ?? myTeam, away: home, mode: "friend" };
          game.current?.send({ type: "match", home: home ?? undefined, away: (d.away as EliteLeagueTeam | null) ?? undefined, minutes: cur.minutes, size: cur.size, net: { role: "guest" } });
        }
        emitGameRelay(cur.id, { k: "go" });
        return;
      }
      game.current?.send({ type: "net", d });
    });
    relayTimer.current = setInterval(() => {
      const cur = onlineRef.current;
      if (!cur) return;
      if (cur.role === "guest" && !cur.started) emitGameRelay(cur.id, { k: "team", team: cur.mine });
      if (cur.role === "host" && cur.start && !cur.go) emitGameRelay(cur.id, cur.start);
    }, 700);
  };

  /* ── arkadaş maçı: el sıkışma 30 sn'de bitmezse ── */
  useEffect(() => {
    if (!linking) return;
    const t = setTimeout(() => {
      if (onlineRef.current && phaseRef.current === "playing") setNotice("Rakibinin telefonuna ulaşılamadı. İkiniz de internete bağlı olun ve yeniden deneyin.");
    }, 30_000);
    return () => clearTimeout(t);
  }, [linking]);

  /* ── arkadaş maçı: rakip çıktı / maç kapandı ── */
  useEffect(() => {
    const d = live.duel;
    const o = onlineRef.current;
    if (!d || !o || d.id !== o.id || o.over) return;
    if (d.status === "finished" && d.end_reason !== "full_time" && phaseRef.current === "playing") {
      o.over = true;
      const iWon = d.winner_user_id != null && d.winner_user_id === auth.user?.id;
      setNotice(d.end_reason === "resign" ? (iWon ? "Rakibin maçtan ayrıldı. Galibiyet senin!" : "Maçtan ayrıldın.") : "Bağlantı uzun süre kurulamadı; maç kapandı.");
      game.current?.send({ type: "pause" });
    }
  }, [live.duel, auth.user?.id]);

  const onOver = (payload: GameOverPayload) => {
    const { home, away, mode: m } = matchRef.current;
    const gf = payload.stats.gf ?? 0;
    const ga = payload.stats.ga ?? 0;
    const o = onlineRef.current;
    if (m === "friend" && o) {
      if (o.over) return;
      o.over = true;
      // Kurucu skoru bildirir (kendi gözünden gf = kurucunun golü).
      if (o.role === "host") void reportDuelResult(o.id, { host: gf, guest: ga }).catch(() => undefined);
      // Konuk: goller kurucunun tarafına göre (0 = kurucu); sonuç ekranında konuk solda.
      const scorers = o.role === "guest" ? scorersRef.current.map((g) => ({ ...g, side: 1 - g.side })) : scorersRef.current;
      setResult({ payload, scorers, home, away, mode: m });
      setPhaseBoth("result");
      return;
    }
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
  const remember = (team: EliteLeagueTeam) => {
    if (!byId.has(team.id)) setExtra((list) => [...list.filter((t) => t.id !== team.id), team]);
  };
  const chooseMyTeam = (team: EliteLeagueTeam) => {
    remember(team);
    setMyId(team.id);
    void writeJson(KEY.team, team.id);
    setSheet(null);
  };
  const chooseOpp = (team: EliteLeagueTeam) => {
    remember(team);
    setOppId(team.id);
    void writeJson(KEY.opp, team.id);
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

      {phase === "playing" && online && !linking ? (
        <View style={[styles.linkBadge, { top: safeTop + OVERLAY_PAUSE.top + 46, right: OVERLAY_PAUSE.right + safeRight }]} pointerEvents="none">
          <Ionicons name={linkMode === "direct" ? "flash" : "cloud-outline"} size={11} color={linkMode === "direct" ? CARTOON.green[0] : ELITE_UI.muted} />
          <Text style={styles.linkText} {...textScale.badge}>
            {linkMode === "direct" ? "DOĞRUDAN" : "SUNUCU"}
          </Text>
        </View>
      ) : null}

      {phase === "playing" ? (
        <HudPauseButton onPress={openMenu} style={[styles.pause, { top: safeTop + OVERLAY_PAUSE.top, right: OVERLAY_PAUSE.right + safeRight }]} />
      ) : null}

      {phase === "menu" ? (
        <MenuOverlay
          top={safeTop}
          bottom={safeBottom}
          right={safeRight}
          landscape={landscape}
          loading={!loaded || query.isLoading}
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
          onQuick={() => openPrematch("quick")}
          onFriend={() => setSheet("friend")}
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
          excludeId={sheet === "opponent" ? myTeam?.id ?? null : null}
          selectedId={sheet === "myTeam" ? myTeam?.id ?? null : quickOpp?.id ?? null}
          onSelect={sheet === "myTeam" ? chooseMyTeam : chooseOpp}
          onClose={() => setSheet(null)}
        />
      ) : null}

      {phase === "menu" && sheet === "friend" ? (
        <EliteFriendSheet
          top={safeTop}
          bottom={safeBottom}
          initialDuelId={friendDuel}
          myTeamName={myTeam?.name ?? null}
          hostName={auth.user?.username ?? null}
          size={settings.size}
          minutes={settings.minutes}
          setupText={(size, minutes) => `${sizeLabel(size)} · ${minutes} dk`}
          signedIn={Boolean(auth.user)}
          onSignIn={() => router.push("/giris")}
          onStart={startOnline}
          onClose={() => {
            setFriendDuel(null);
            setSheet(null);
          }}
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
          onPlay={() => openPrematch("season")}
          onClose={() => setSheet(null)}
        />
      ) : null}

      {phase === "menu" && sheet === "prematch" && myTeam ? (
        <PrematchSheet
          top={safeTop}
          bottom={safeBottom}
          landscape={landscape}
          screenH={win.height}
          team={myTeam}
          opp={preMode === "season" ? seasonOpp : quickOpp}
          size={settings.size}
          initial={savedLineup}
          onSize={(size) => changeSettings({ size })}
          onSave={(size, lu) => saveLineup(myTeam, size, lu)}
          onStart={(size) => kickoff(preMode, size)}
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
          onAgain={() => {
            if (result.mode === "friend") {
              quitMatch();
              setFriendDuel(null);
              setSheet("friend");
              return;
            }
            kickoff(result.mode === "season" && seasonOpp ? "season" : "quick");
          }}
          againLabel={result.mode === "friend" ? "YENİ DAVET" : result.mode === "season" ? (seasonOpp ? "SONRAKİ MAÇ" : "SEZON BİTTİ") : "RÖVANŞ"}
          againDisabled={result.mode === "season" && !seasonOpp}
          onMenu={quitMatch}
          onTable={() => {
            quitMatch();
            setSheet("season");
          }}
        />
      ) : null}

      {linking && phase === "playing" && !notice ? (
        <View style={styles.dim}>
          <View style={styles.pauseCard}>
            <ActivityIndicator color={ELITE_UI.gold} size="large" />
            <Text style={[styles.pauseTitle, { marginTop: space.md }]} {...textScale.dense}>
              MAÇ KURULUYOR
            </Text>
            <Text style={styles.pauseSub} {...textScale.dense}>
              Rakibinin telefonuyla bağlantı kuruluyor · {sizeLabel(online?.size ?? settings.size)} · {online?.minutes ?? settings.minutes} dk
            </Text>
            <GameButton label="Vazgeç" icon="close" tone="danger" small onPress={quitMatch} />
          </View>
        </View>
      ) : null}

      {notice && phase === "playing" ? (
        <View style={styles.dim}>
          <View style={styles.pauseCard}>
            <Ionicons name="flag" size={36} color={ELITE_UI.gold} style={{ alignSelf: "center" }} />
            <Text style={[styles.pauseSub, { marginTop: space.sm }]} {...textScale.dense}>
              {notice}
            </Text>
            <GameButton label="Ana menü" icon="home" onPress={quitMatch} />
          </View>
        </View>
      ) : null}

      {menu && phase === "playing" && !notice ? (
        <View style={styles.dim}>
          <View style={styles.pauseCard}>
            <Text style={styles.pauseTitle} {...textScale.dense}>
              MOLA
            </Text>
            <Text style={styles.pauseSub} {...textScale.dense}>
              {mode === "season" ? "Sezon maçı" : mode === "friend" ? "Arkadaş maçı" : "Hızlı maç"} · {sizeLabel(online?.size ?? settings.size)} · {matchRef.current.home?.name ?? "Ev sahibi"} – {matchRef.current.away?.name ?? "Deplasman"}
            </Text>
            {mode === "friend" ? (
              <Text style={styles.pauseNote} {...textScale.dense}>
                Arkadaş maçı durdurulamaz; maç arkada sürüyor. Çıkarsan maçı rakibine bırakırsın.
              </Text>
            ) : null}
            <GameButton label="Devam et" icon="play" onPress={closeMenu} />
            <View style={{ height: space.sm }} />
            <GameButton label={mode === "friend" ? "Maçı bırak" : "Maçtan çık"} icon="exit-outline" tone="danger" onPress={quitMatch} small />
            <Touchable onPress={toggleSound} style={styles.soundRow} accessibilityRole="switch" accessibilityState={{ checked: sound }} accessibilityLabel="Ses">
              <Ionicons name={sound ? "volume-high" : "volume-mute"} size={18} color={ELITE_UI.ink} />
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
    return <Image source={{ uri: team.logo }} onError={() => setFailed(true)} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: ELITE_UI.panel }} accessibilityIgnoresInvertColors />;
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
  scope?: "city" | "all" | "search";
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
  onFriend: () => void;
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
          <View style={styles.brandPlate}>
            <Ionicons name="football" size={18} color={ELITE_UI.gold} style={{ marginRight: 6 }} />
            <Text style={styles.brandTitle} {...textScale.badge}>
              ELITE<Text style={styles.brandAccent}>LEAGUE</Text>
            </Text>
          </View>
          <Text style={styles.brandSub} {...textScale.dense}>
            {upperTR("ElitLig takımlarıyla saha senin")}
          </Text>
        </View>
        <Touchable onPress={props.onSound} style={styles.iconBtn} accessibilityRole="switch" accessibilityState={{ checked: props.sound }} accessibilityLabel="Ses">
          <Ionicons name={props.sound ? "volume-high" : "volume-mute"} size={20} color={CARTOON.white} />
        </Touchable>
      </View>

      <View style={{ flex: 1 }} pointerEvents="none" />

      <ScrollView
        style={props.landscape ? [styles.menuSide, { top: props.top + 64, right: props.right + space.sm }] : styles.menuScroll}
        contentContainerStyle={[styles.menuBody, { paddingBottom: props.bottom + space.lg }]}
        showsVerticalScrollIndicator={false}
        bounces={false}>
        {/* Karşılaşma kartı: takımın – rakibin */}
        <LinearGradient colors={ELITE_UI.vsGrad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.vsCard}>
          <VsSide team={myTeam} kicker={myTeam?.mine ? "KENDİ TAKIMIN" : "TAKIMIN"} loading={props.loading} onPress={props.onPickTeam} label="Takımını değiştir" />
          <View style={styles.vsMid} pointerEvents="none">
            <Text style={styles.vsText} {...textScale.badge}>
              VS
            </Text>
            <View style={styles.vsSize}>
              <Text style={styles.vsSizeText} {...textScale.badge}>
                {sizeLabel(settings.size)}
              </Text>
            </View>
          </View>
          <VsSide team={quickOpp} kicker="RAKİP" loading={props.loading} onPress={props.onPickOpp} label="Rakibi değiştir" right />
        </LinearGradient>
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
          <ModeTile colors={ELITE_UI.quickGrad} icon="flash" title="HIZLI MAÇ" sub={quickOpp ? `vs ${quickOpp.short}` : "Rakibini seç"} onPress={props.onQuick} disabled={!props.ready} label="Hızlı maç" />
          <ModeTile
            colors={ELITE_UI.seasonGrad}
            icon="trophy"
            title="SEZON"
            sub={season ? (season.done ? "Sezon bitti" : `${myRank}. sıra · ${season.round + 1}. hafta`) : "8 takımlı lig"}
            onPress={props.onSeason}
            label="Sezon modu"
          />
          <ModeTile colors={ELITE_UI.friendGrad} icon="people" title="ARKADAŞINLA" sub="Davet koduyla" onPress={props.onFriend} label="Arkadaşınla oyna, davet kodu" badge="YENİ" />
        </View>

        {/* Ayarlar */}
        <View style={styles.settings}>
          <View style={styles.settingRow}>
            <View style={styles.row}>
              <Ionicons name="timer-outline" size={16} color={ELITE_UI.gold} />
              <Text style={styles.settingLabel} {...textScale.dense}>
                Süre
              </Text>
            </View>
            <View style={styles.seg}>
              {MINUTES.map((m) => (
                <Chip key={m} label={`${m} dk`} active={settings.minutes === m} onPress={() => props.onSettings({ minutes: m })} />
              ))}
            </View>
          </View>
          <View style={styles.settingRow}>
            <View style={styles.row}>
              <Ionicons name="speedometer-outline" size={16} color={ELITE_UI.gold} />
              <Text style={styles.settingLabel} {...textScale.dense}>
                Zorluk
              </Text>
            </View>
            <View style={styles.seg}>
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
          Sol: analog çubuk · ŞUT basılı tut = güç (topsuzken müdahale) · PAS dokun = yerden, basılı tut = havadan (topsuzken oyuncu değiştir) · ARA PAS = koşu yoluna pas (topsuzken arkadaşın baskı yapar) · HIZ basılı = depar (yorar), kısa dokun = çalım · Telefonu yan çevir: geniş saha
        </Text>
      </ScrollView>
    </View>
  );
}

/** Karşılaşma kartının bir yanı: arma, ad, güç; dokununca takım seçimi. */
function VsSide({ team, kicker, loading, onPress, label, right }: { team: EliteLeagueTeam | null; kicker: string; loading: boolean; onPress: () => void; label: string; right?: boolean }) {
  return (
    <Touchable onPress={onPress} feedback="card" style={styles.vsSide} accessibilityRole="button" accessibilityLabel={`${kicker}: ${team?.name ?? "yükleniyor"}. ${label}`}>
      <View style={[styles.vsKit, { backgroundColor: team?.kit.primary ?? ELITE_UI.soft }, right ? styles.vsKitRight : styles.vsKitLeft]} />
      <Text style={styles.vsKicker} {...textScale.badge}>
        {kicker}
      </Text>
      <View style={styles.vsCrest}>
        <Crest team={team} size={58} />
      </View>
      <Text style={styles.vsName} numberOfLines={2} {...textScale.dense}>
        {loading ? "Yükleniyor…" : team?.name ?? "Elit Kartallar"}
      </Text>
      {team ? (
        <View style={styles.vsPower}>
          <Text style={styles.vsPowerText} {...textScale.badge}>
            {team.overall}
          </Text>
          <Stars overall={team.overall} />
        </View>
      ) : null}
      <View style={styles.vsChange}>
        <Ionicons name="swap-horizontal" size={12} color={ELITE_UI.ink} />
        <Text style={styles.vsChangeText} {...textScale.badge}>
          Değiştir
        </Text>
      </View>
    </Touchable>
  );
}

/** Renkli mod kutusu (hızlı maç / sezon / arkadaşınla). */
function ModeTile({ colors, icon, title, sub, onPress, label, disabled, badge }: { colors: [string, string]; icon: keyof typeof Ionicons.glyphMap; title: string; sub: string; onPress: () => void; label: string; disabled?: boolean; badge?: string }) {
  return (
    <Touchable onPress={onPress} disabled={disabled} haptic="light" feedback="card" style={[styles.modeTile, disabled && { opacity: 0.55 }]} accessibilityRole="button" accessibilityLabel={label}>
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.modeFill}>
        <View style={styles.modeShine} pointerEvents="none" />
        <View style={styles.modeIcon}>
          <Ionicons name={icon} size={24} color={CARTOON.white} />
        </View>
        <Text style={styles.modeTitle} numberOfLines={1} adjustsFontSizeToFit {...textScale.badge}>
          {title}
        </Text>
        <Text style={styles.modeSub} numberOfLines={1} {...textScale.dense}>
          {sub}
        </Text>
        {badge ? (
          <View style={styles.modeBadge}>
            <Text style={styles.modeBadgeText} {...textScale.badge}>
              {badge}
            </Text>
          </View>
        ) : null}
      </LinearGradient>
    </Touchable>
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
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={[styles.dim, { justifyContent: "flex-end" }]}>
      <Touchable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Kapat" feedback="none" />
      <View style={[styles.sheet, styles.sheetWide, { marginTop: top + 40, paddingBottom: bottom + space.lg }]}>
        <LinearGradient colors={ELITE_UI.panelGrad} style={styles.sheetGlow} pointerEvents="none" />
        <View style={styles.sheetHead}>
          <Text style={styles.sheetTitle} {...textScale.dense}>
            {title}
          </Text>
          <Touchable onPress={onClose} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel="Kapat">
            <Ionicons name="close" size={20} color={ELITE_UI.ink} />
          </Touchable>
        </View>
        {children}
      </View>
    </KeyboardAvoidingView>
  );
}

/** Arama kutusundaki yazıyı 300 ms bekletir (her harfte istek gitmesin). */
function useDebounced(value: string, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Aramada Türkçe karakter ve büyük/küçük harf farkı gözetilmez (sunucudaki fold ile aynı). */
const foldTR = (text: string) =>
  text.toLocaleLowerCase("tr-TR").replace(/ı/g, "i").replace(/ş/g, "s").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ö/g, "o").replace(/ç/g, "c").replace(/i̇/g, "i").trim();

function TeamSheet(props: {
  top: number;
  bottom: number;
  title: string;
  teams: EliteLeagueTeam[];
  excludeId: number | null;
  selectedId: number | null;
  onSelect: (team: EliteLeagueTeam) => void;
  onClose: () => void;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const [text, setText] = useState("");
  const q = useDebounced(text);
  const needle = foldTR(q);
  const searching = needle.length >= 2;
  const search = useQuery({
    queryKey: ["arena", "eliteleague", "search", needle],
    queryFn: () => searchEliteLeagueTeams(q.trim()),
    enabled: searching,
    staleTime: 10 * 60_000,
    retry: 1,
  });
  // Yazarken listedeki takımlar hemen süzülür; sunucu Türkiye genelinden sonuçları ekler.
  const typed = foldTR(text);
  const local = typed ? props.teams.filter((t) => foldTR(t.name).includes(typed)) : props.teams;
  const remote = searching ? (search.data?.teams ?? []).filter((t) => t.id !== props.excludeId) : [];
  const seen = new Set(local.map((t) => t.id));
  const list = [...local, ...remote.filter((t) => !seen.has(t.id))];
  const emptyText = searching && search.isFetching ? "Aranıyor…" : searching && search.isError ? "Arama şu an yapılamadı." : text ? "Bu adla takım bulunamadı." : "Takım listesi şu an boş.";
  return (
    <SheetFrame top={props.top} bottom={props.bottom} title={props.title} onClose={props.onClose}>
      <View style={styles.searchBox}>
        <Ionicons name="search" size={18} color={ELITE_UI.muted} />
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="ElitLig takımlarında ara"
          placeholderTextColor={ELITE_UI.muted}
          style={styles.searchInput}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          accessibilityLabel="Takım ara"
        />
        {searching && search.isFetching ? <ActivityIndicator size="small" color={CARTOON.purple[1]} /> : null}
        {text ? (
          <Touchable onPress={() => setText("")} style={styles.searchClear} accessibilityRole="button" accessibilityLabel="Aramayı temizle">
            <Ionicons name="close-circle" size={18} color={ELITE_UI.muted} />
          </Touchable>
        ) : null}
      </View>
      <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: space.lg }} keyboardShouldPersistTaps="handled">
        <Text style={styles.searchNote} {...textScale.dense}>
          {!text ? "İlinin takımları. Başka bir takım için adını yaz: tüm ElitLig takımlarında aranır." : typed.length < 2 ? "Türkiye geneli için en az 2 harf yaz." : "Listedekiler ve Türkiye genelindeki eşleşmeler."}
        </Text>
        {list.length === 0 ? (
          <Text style={styles.sheetEmpty} {...textScale.dense}>
            {emptyText}
          </Text>
        ) : null}
        {list.map((t) => {
          const on = t.id === props.selectedId;
          return (
            <View key={t.id}>
              <Touchable onPress={() => props.onSelect(t)} style={[styles.teamRow, on && styles.teamRowOn]} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${t.name}, güç ${t.overall}`}>
                <Crest team={t} size={38} />
                <View style={{ flex: 1, marginLeft: space.md }}>
                  <Text style={styles.rowName} numberOfLines={1} {...textScale.dense}>
                    {displayName(t.name)}
                    {t.mine ? "  · senin takımın" : ""}
                  </Text>
                  <View style={styles.row}>
                    <Stars overall={t.overall} />
                    <Text style={styles.rowMeta} {...textScale.dense}>
                      {"  "}Güç {t.overall} · {t.players.length} oyuncu
                    </Text>
                  </View>
                </View>
                <Touchable onPress={() => setOpen(open === t.id ? null : t.id)} style={styles.squadBtn} accessibilityRole="button" accessibilityLabel={`${t.name} kadrosu`}>
                  <Ionicons name={open === t.id ? "chevron-up" : "people"} size={16} color={ELITE_UI.ink} />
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
                        {displayName(p.name)}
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

type Pick = { kind: "slot"; idx: number } | { kind: "bench"; id: number } | null;

const ROLE_LABEL: Record<string, string> = { K: "KALECİ", DF: "SAVUNMA", OS: "ORTA SAHA", FV: "FORVET" };

/**
 * MAÇ ÖNCESİ: 1) Maç kaça kaç? 2) Kadro — diziliş + küçük sahada ilk 11.
 * Mevkiye dokun, sonra yedeğe dokun: oyuncu girer. İki mevkiye art arda
 * dokun: yer değiştirirler. Her değişiklik takım + format için saklanır.
 */
function PrematchSheet(props: {
  top: number;
  bottom: number;
  landscape: boolean;
  screenH: number;
  team: EliteLeagueTeam;
  opp: EliteLeagueTeam | null;
  size: MatchSize;
  initial: (team: EliteLeagueTeam, size: MatchSize) => SavedLineup;
  onSize: (size: MatchSize) => void;
  onSave: (size: MatchSize, lu: SavedLineup) => void;
  onStart: (size: MatchSize) => void;
  onClose: () => void;
}) {
  const { team } = props;
  const [step, setStep] = useState<"size" | "lineup">("size");
  const [size, setSize] = useState<MatchSize>(props.size);
  const [lu, setLu] = useState<SavedLineup>(() => props.initial(team, props.size));
  const [pick, setPick] = useState<Pick>(null);

  const squad = useMemo(() => squadFor(team, size), [team, size]);
  const byId = useMemo(() => new Map(squad.map((p) => [p.id, p])), [squad]);
  const slots = useMemo(() => formationSlots(lu.formation), [lu.formation]);
  const bench = squad.filter((p) => !lu.ids.includes(p.id));
  const teamRating = Math.round(lu.ids.reduce((sum, id, i) => sum + (byId.get(id) ? slotRating(byId.get(id)!, slots[i]?.role ?? "OS") : 60), 0) / Math.max(1, lu.ids.length));

  const update = (next: SavedLineup) => {
    setLu(next);
    props.onSave(size, next);
  };
  const chooseSize = (n: MatchSize) => {
    setSize(n);
    setLu(props.initial(team, n));
    setPick(null);
  };
  const chooseFormation = (code: string) => {
    // Diziliş değişince oyuncular yerinde kalır; mevkiler yeni dizilişe göre okunur.
    update({ formation: code, ids: lu.ids });
    setPick(null);
  };
  const tapSlot = (idx: number) => {
    if (pick?.kind === "slot") {
      if (pick.idx !== idx) {
        const ids = [...lu.ids];
        [ids[idx], ids[pick.idx]] = [ids[pick.idx], ids[idx]];
        update({ ...lu, ids });
      }
      setPick(null);
      return;
    }
    if (pick?.kind === "bench") {
      const ids = [...lu.ids];
      ids[idx] = pick.id;
      update({ ...lu, ids });
      setPick(null);
      return;
    }
    setPick({ kind: "slot", idx });
  };
  const tapBench = (id: number) => {
    if (pick?.kind === "slot") {
      const ids = [...lu.ids];
      ids[pick.idx] = id;
      update({ ...lu, ids });
      setPick(null);
      return;
    }
    setPick(pick?.kind === "bench" && pick.id === id ? null : { kind: "bench", id });
  };

  if (step === "size") {
    return (
      <SheetFrame top={props.top} bottom={props.bottom} title="Maç kaça kaç?" onClose={props.onClose}>
        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: space.lg }}>
          <Text style={styles.sheetText} {...textScale.dense}>
            {displayName(team.name)}
            {props.opp ? ` – ${props.opp.name}` : ""}: her takımda kaç oyuncu olsun? Kadro kısa kalırsa misafir oyuncular tamamlar.
          </Text>
          <View style={styles.sizeGrid}>
            {SIZES.map((n) => {
              const on = n === size;
              return (
                <Touchable
                  key={n}
                  onPress={() => chooseSize(n)}
                  haptic="light"
                  style={[styles.sizeTile, on && styles.sizeTileOn]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${sizeLabel(n)}, ${SIZE_HINT[n]}`}>
                  <Text style={[styles.sizeBig, on && styles.sizeBigOn]} {...textScale.badge}>
                    {sizeLabel(n)}
                  </Text>
                  <Text style={styles.sizeHint} numberOfLines={1} {...textScale.dense}>
                    {SIZE_HINT[n]}
                  </Text>
                </Touchable>
              );
            })}
          </View>
          <GameButton
            label={`${sizeLabel(size).toLocaleUpperCase("tr-TR")} · KADROYU KUR`}
            icon="people"
            onPress={() => {
              props.onSize(size);
              setStep("lineup");
            }}
          />
        </ScrollView>
      </SheetFrame>
    );
  }

  // Küçük saha ölçüsü: dikeyde ekran genişliği, yatayda ekran yüksekliği sınırlar.
  const pitchH = props.landscape ? Math.max(200, props.screenH - props.top - 150) : 330;
  const pitchW = Math.round(pitchH * 0.78);
  const selectedName = pick?.kind === "slot" ? byId.get(lu.ids[pick.idx])?.short : pick?.kind === "bench" ? byId.get(pick.id)?.short : null;

  const pitch = (
    <View style={[styles.pitch, { width: pitchW, height: pitchH }]} accessibilityLabel={`Diziliş ${lu.formation}`}>
      <LinearGradient colors={ELITE_PITCH.grass} style={StyleSheet.absoluteFill} />
      <View style={[styles.pitchLine, { height: 1, left: 0, right: 0, top: pitchH / 2 }]} />
      <View style={[styles.pitchCircle, { left: pitchW / 2 - 28, top: pitchH / 2 - 28 }]} />
      <View style={[styles.pitchBox, { left: pitchW * 0.25, width: pitchW * 0.5, height: pitchH * 0.14, bottom: 0 }]} />
      <View style={[styles.pitchBox, { left: pitchW * 0.25, width: pitchW * 0.5, height: pitchH * 0.14, top: 0 }]} />
      {slots.map((slot, i) => {
        const pl = byId.get(lu.ids[i]);
        const on = pick?.kind === "slot" && pick.idx === i;
        const x = slot.fy * pitchW;
        const y = pitchH * (0.93 - ((slot.fx - 0.035) / 0.62) * 0.8);
        const kit = slot.role === "K" ? CARTOON.gold[1] : team.kit.primary;
        return (
          <Touchable
            key={i}
            onPress={() => tapSlot(i)}
            haptic="light"
            feedback="none"
            style={[styles.slot, { left: x - 28, top: y - 22 }]}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${ROLE_LABEL[slot.role]}: ${pl?.name ?? "boş"}, güç ${pl ? slotRating(pl, slot.role) : 0}`}>
            <View style={[styles.slotDot, { backgroundColor: kit }, on && styles.slotDotOn]}>
              <Text style={styles.slotNo} {...textScale.badge}>
                {pl ? slotRating(pl, slot.role) : "–"}
              </Text>
            </View>
            <Text style={styles.slotName} numberOfLines={1} {...textScale.badge}>
              {pl?.short ?? "?"}
            </Text>
          </Touchable>
        );
      })}
    </View>
  );

  const side = (
    <View style={props.landscape ? { flex: 1, marginLeft: space.md } : { marginTop: space.md }}>
      <Text style={styles.cardKicker} {...textScale.badge}>
        DİZİLİŞ · {sizeLabel(size).toLocaleUpperCase("tr-TR")} · GÜÇ {teamRating}
      </Text>
      <View style={[styles.row, styles.wrap, { marginTop: space.xs }]}>
        {FORMATIONS[size].map((code) => (
          <FormChip key={code} label={code} active={code === lu.formation} onPress={() => chooseFormation(code)} />
        ))}
        <FormChip label="Otomatik diz" icon="flash" active={false} onPress={() => update({ ...lu, ids: autoLineup(team, size, lu.formation) })} />
      </View>
      <Text style={styles.pickHint} {...textScale.dense}>
        {selectedName ? `${selectedName} seçili: değiştireceğin mevkiye ya da yedeğe dokun.` : "Mevkiye dokun, sonra yedeğe dokun: oyuncu girer. İki mevkiye dokun: yer değiştirir."}
      </Text>
      <Text style={[styles.cardKicker, { marginTop: space.sm }]} {...textScale.badge}>
        YEDEKLER ({bench.length})
      </Text>
      {bench.length === 0 ? (
        <Text style={styles.sheetEmpty} {...textScale.dense}>
          Yedek yok: tüm kadro sahada.
        </Text>
      ) : null}
      {bench.map((p) => {
        const on = pick?.kind === "bench" && pick.id === p.id;
        const best = (["K", "DF", "OS", "FV"] as const).reduce((a, r) => (slotRating(p, r) > slotRating(p, a) ? r : a), p.role === "GK" ? ("K" as const) : ("OS" as const));
        return (
          <Touchable key={p.id} onPress={() => tapBench(p.id)} haptic="light" style={[styles.benchRow, on && styles.benchRowOn]} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Yedek ${p.name}`}>
            <Text style={styles.squadNo} {...textScale.badge}>
              {p.shirt ?? "–"}
            </Text>
            <Text style={styles.squadName} numberOfLines={1} {...textScale.dense}>
              {displayName(p.name)}
            </Text>
            <Text style={styles.squadAttr} {...textScale.badge}>
              {ROLE_LABEL[best]} {slotRating(p, best)}
            </Text>
          </Touchable>
        );
      })}
      <View style={{ height: space.md }} />
      <GameButton label="MAÇA ÇIK" icon="football" onPress={() => props.onStart(size)} accessibilityLabel={`${sizeLabel(size)} maça çık`} />
      <View style={{ height: space.sm }} />
      <GameButton label="Format değiştir" icon="arrow-back" tone="game" small onPress={() => setStep("size")} />
    </View>
  );

  return (
    <SheetFrame top={props.top} bottom={props.bottom} title={`Kadronu kur · ${team.short}`} onClose={props.onClose}>
      <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: space.lg }}>
        {props.landscape ? (
          <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
            {pitch}
            {side}
          </View>
        ) : (
          <>
            <View style={{ alignItems: "center" }}>{pitch}</View>
            {side}
          </>
        )}
      </ScrollView>
    </SheetFrame>
  );
}

function FormChip({ label, active, onPress, icon }: { label: string; active: boolean; onPress: () => void; icon?: keyof typeof Ionicons.glyphMap }) {
  return (
    <Touchable onPress={onPress} haptic="light" style={[styles.formChip, active && styles.formChipOn]} accessibilityRole="button" accessibilityState={{ selected: active }}>
      {icon ? <Ionicons name={icon} size={13} color={active ? CARTOON.goldInk : ELITE_UI.ink} style={{ marginRight: 3 }} /> : null}
      <Text style={[styles.formChipText, active && styles.chipTextOn]} {...textScale.badge}>
        {label}
      </Text>
    </Touchable>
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
              {result.mode === "season" ? (rank ? `Sezon · ${rank}. sıradasın` : "Sezon maçı") : result.mode === "friend" ? "Arkadaş maçı" : "Hızlı maç"}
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
                  <Ionicons name="football" size={12} color={ELITE_UI.muted} />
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
  brandPlate: { flexDirection: "row", alignItems: "center", paddingHorizontal: space.md, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: CARTOON.glassDark, borderWidth: 1, borderColor: ELITE_UI.edge },
  brandTitle: { ...type.h1, fontFamily: fonts.bold, letterSpacing: 2, color: CARTOON.white, fontStyle: "italic", textShadowColor: ELITE_UI.glow, textShadowRadius: 10 },
  brandAccent: { color: ELITE_UI.gold },
  brandSub: { ...type.micro, fontFamily: fonts.bold, letterSpacing: 1.2, color: CARTOON.white, opacity: 0.8, marginTop: 4 },
  menuScroll: { flexGrow: 0, maxHeight: "72%" },
  /** Yatay: menü sağ sütunda, solda vitrin maçı görünür. */
  menuSide: { position: "absolute", bottom: 0, width: 380, maxWidth: "52%" },
  menuBody: { paddingHorizontal: space.lg, paddingTop: space.md },
  cardKicker: { ...type.caption, fontFamily: fonts.bold, letterSpacing: 1, color: ELITE_UI.gold },
  vsCard: { flexDirection: "row", alignItems: "stretch", borderRadius: radius.xxl, borderWidth: 1.5, borderColor: ELITE_UI.edge, overflow: "hidden", shadowColor: ELITE_UI.glow, shadowOpacity: 1, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
  vsSide: { flex: 1, alignItems: "center", paddingTop: space.md, paddingBottom: space.md, paddingHorizontal: space.sm },
  vsKit: { position: "absolute", top: 0, height: 5, width: "100%" },
  vsKitLeft: { left: 0 },
  vsKitRight: { right: 0 },
  vsKicker: { ...type.micro, fontFamily: fonts.bold, letterSpacing: 1.2, color: ELITE_UI.gold },
  vsCrest: { marginTop: space.s, padding: 3, borderRadius: 40, backgroundColor: ELITE_UI.soft },
  vsName: { ...type.label, fontFamily: fonts.heading, color: ELITE_UI.ink, textAlign: "center", marginTop: space.s, minHeight: 34 },
  vsPower: { flexDirection: "row", alignItems: "center", marginTop: 2 },
  vsPowerText: { ...type.labelSm, fontFamily: fonts.bold, color: ELITE_UI.gold, marginRight: 4 },
  vsChange: { flexDirection: "row", alignItems: "center", marginTop: space.s, paddingHorizontal: space.sm, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: ELITE_UI.soft },
  vsChangeText: { ...type.micro, fontFamily: fonts.semibold, color: ELITE_UI.ink, marginLeft: 3 },
  vsMid: { width: 54, alignItems: "center", justifyContent: "center" },
  vsText: { ...type.scoreLg, fontFamily: fonts.bold, fontStyle: "italic", color: ELITE_UI.gold, textShadowColor: ELITE_UI.glow, textShadowRadius: 12 },
  vsSize: { marginTop: space.xs, paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.sm, backgroundColor: ELITE_UI.soft },
  vsSizeText: { ...type.micro, fontFamily: fonts.bold, color: ELITE_UI.ink },
  note: { ...type.labelSm, fontFamily: fonts.medium, color: CARTOON.white, opacity: 0.85, marginTop: space.s, textAlign: "center" },
  modes: { flexDirection: "row", marginTop: space.md, marginHorizontal: -space.xs },
  modeTile: { flex: 1, marginHorizontal: space.xs, borderRadius: radius.xl, shadowColor: CARTOON.softShadow, shadowOpacity: 1, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 5 },
  modeFill: { borderRadius: radius.xl, paddingVertical: space.md, paddingHorizontal: space.sm, alignItems: "center", minHeight: 108, overflow: "hidden" },
  modeShine: { position: "absolute", top: -30, left: -20, right: -20, height: 56, borderRadius: 40, backgroundColor: CARTOON.glass, transform: [{ rotate: "-8deg" }] },
  modeIcon: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: CARTOON.glassDark, borderWidth: 1, borderColor: CARTOON.glassEdge },
  modeTitle: { ...type.label, fontFamily: fonts.bold, fontStyle: "italic", letterSpacing: 0.5, color: CARTOON.white, marginTop: space.s, textShadowColor: CARTOON.textShadow, textShadowRadius: 4 },
  modeSub: { ...type.micro, fontFamily: fonts.semibold, color: CARTOON.white, opacity: 0.9, marginTop: 2 },
  modeBadge: { position: "absolute", top: 6, right: 6, paddingHorizontal: 5, paddingVertical: 1, borderRadius: radius.sm, backgroundColor: ELITE_UI.gold },
  modeBadgeText: { ...type.micro, fontFamily: fonts.bold, color: CARTOON.goldInk },
  settings: { marginTop: space.md, marginBottom: space.md, backgroundColor: CARTOON.glassDark, borderRadius: radius.xl, paddingHorizontal: space.md, paddingVertical: space.sm, borderWidth: 1, borderColor: CARTOON.glassEdge },
  settingRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: space.xs },
  settingLabel: { ...type.label, fontFamily: fonts.semibold, color: CARTOON.white, marginLeft: 6 },
  seg: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", backgroundColor: ELITE_UI.soft, borderRadius: radius.pill, padding: 3, flexShrink: 1, marginLeft: space.sm },
  chip: { paddingHorizontal: space.md, paddingVertical: 6, borderRadius: radius.pill },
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
  pauseCard: { marginHorizontal: space.xxl, backgroundColor: ELITE_UI.panel, borderRadius: radius.xxl, padding: space.xl },
  pauseTitle: { ...type.metric, fontFamily: fonts.bold, color: ELITE_UI.ink, textAlign: "center" },
  linkBadge: { position: "absolute", flexDirection: "row", alignItems: "center", paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: CARTOON.glassDark },
  linkText: { ...type.micro, fontFamily: fonts.bold, color: CARTOON.white, marginLeft: 3, letterSpacing: 0.5 },
  pauseNote: { ...type.labelSm, fontFamily: fonts.medium, color: ELITE_UI.gold, textAlign: "center", marginBottom: space.md },
  pauseSub: { ...type.label, fontFamily: fonts.medium, color: ELITE_UI.muted, textAlign: "center", marginTop: space.xs, marginBottom: space.lg },
  soundRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", marginTop: space.md, paddingVertical: space.sm },
  soundText: { ...type.label, fontFamily: fonts.semibold, color: ELITE_UI.ink, marginLeft: space.s },
  sheetWide: { width: "100%", maxWidth: 620, alignSelf: "center" },
  sheet: { backgroundColor: ELITE_UI.panel, borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl, maxHeight: "86%", borderWidth: 1, borderBottomWidth: 0, borderColor: ELITE_UI.edge, overflow: "hidden" },
  sheetGlow: { position: "absolute", top: 0, left: 0, right: 0, height: 120 },
  sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: space.lg },
  sheetTitle: { ...type.h1, fontFamily: fonts.bold, fontStyle: "italic", letterSpacing: 0.5, color: ELITE_UI.ink },
  sheetText: { ...type.body, fontFamily: fonts.regular, lineHeight: 20, color: ELITE_UI.ink },
  sheetEmpty: { ...type.label, fontFamily: fonts.medium, color: ELITE_UI.muted, paddingVertical: space.lg },
  closeBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: ELITE_UI.soft, alignItems: "center", justifyContent: "center" },
  teamRow: { flexDirection: "row", alignItems: "center", paddingVertical: space.sm, paddingHorizontal: space.sm, borderRadius: radius.lg, marginBottom: space.xs },
  teamRowOn: { backgroundColor: ELITE_UI.pick },
  rowName: { ...type.h3, fontFamily: fonts.semibold, color: ELITE_UI.ink },
  rowMeta: { ...type.labelSm, fontFamily: fonts.medium, color: ELITE_UI.muted },
  squadBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: ELITE_UI.soft, alignItems: "center", justifyContent: "center" },
  squad: { backgroundColor: ELITE_UI.soft, borderRadius: radius.md, padding: space.sm, marginBottom: space.sm },
  squadRow: { flexDirection: "row", alignItems: "center", paddingVertical: 3 },
  squadNo: { ...type.labelSm, width: 24, fontFamily: fonts.bold, color: ELITE_UI.gold },
  squadName: { ...type.labelSm, flex: 1, fontFamily: fonts.semibold, color: ELITE_UI.ink },
  squadAttr: { ...type.micro, fontFamily: fonts.display, color: ELITE_UI.muted },
  champ: { flexDirection: "row", alignItems: "center", backgroundColor: ELITE_UI.soft, borderRadius: radius.lg, padding: space.md, marginBottom: space.md },
  champText: { ...type.h3, fontFamily: fonts.heading, color: ELITE_UI.ink, marginLeft: space.sm },
  tableHead: { flexDirection: "row", alignItems: "center", paddingVertical: space.xs, borderBottomWidth: 1, borderBottomColor: ELITE_UI.line },
  th: { ...type.caption, fontFamily: fonts.semibold, color: ELITE_UI.muted },
  thNum: { width: 28, textAlign: "center" },
  tr: { flexDirection: "row", alignItems: "center", paddingVertical: space.s, borderBottomWidth: 1, borderBottomColor: ELITE_UI.line },
  trMe: { backgroundColor: ELITE_UI.pick },
  td: { ...type.label, fontFamily: fonts.display, color: ELITE_UI.ink },
  tdName: { fontFamily: fonts.semibold, flex: 1, marginLeft: space.s },
  tdMe: { fontFamily: fonts.heading },
  tdPts: { fontFamily: fonts.bold },
  kitDot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1, borderColor: ELITE_UI.line },
  resultCard: { backgroundColor: ELITE_UI.panel, borderRadius: radius.xxl, overflow: "hidden" },
  resultBand: { paddingVertical: space.lg, alignItems: "center" },
  resultTitle: { ...type.scoreLg, fontFamily: fonts.bold, letterSpacing: 1, color: CARTOON.white, textShadowColor: CARTOON.textShadow, textShadowRadius: 6 },
  resultSub: { ...type.label, fontFamily: fonts.semibold, color: CARTOON.white, marginTop: 2 },
  scoreRow: { flexDirection: "row", alignItems: "center", padding: space.lg },
  scoreTeam: { flex: 1, alignItems: "center" },
  scoreName: { ...type.label, fontFamily: fonts.semibold, color: ELITE_UI.ink, textAlign: "center", marginTop: space.s },
  scoreBig: { ...type.scoreHero, fontFamily: fonts.bold, color: ELITE_UI.ink, marginHorizontal: space.md },
  scorers: { paddingHorizontal: space.lg, paddingBottom: space.md },
  scorerRow: { flexDirection: "row", alignItems: "center", paddingVertical: 2 },
  scorerText: { ...type.labelSm, fontFamily: fonts.medium, color: ELITE_UI.muted },
  statBox: { marginHorizontal: space.lg, marginBottom: space.lg, backgroundColor: ELITE_UI.soft, borderRadius: radius.lg, padding: space.md },
  statRow: { flexDirection: "row", alignItems: "center", paddingVertical: 3 },
  statVal: { ...type.h3, width: 56, fontFamily: fonts.bold, color: ELITE_UI.ink },
  statLabel: { ...type.labelSm, flex: 1, textAlign: "center", fontFamily: fonts.medium, color: ELITE_UI.muted },
  wrap: { flexWrap: "wrap", justifyContent: "flex-end" },
  searchBox: { flexDirection: "row", alignItems: "center", marginHorizontal: space.lg, marginBottom: space.sm, paddingHorizontal: space.md, borderRadius: radius.pill, backgroundColor: ELITE_UI.soft, minHeight: 44 },
  searchInput: { ...type.body, flex: 1, fontFamily: fonts.medium, color: ELITE_UI.ink, paddingVertical: space.s, marginLeft: space.sm },
  searchClear: { padding: space.xs, marginLeft: space.xs },
  searchNote: { ...type.caption, fontFamily: fonts.medium, color: ELITE_UI.muted, marginBottom: space.sm },
  sizeGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", marginVertical: space.md },
  sizeTile: { width: "31%", backgroundColor: ELITE_UI.soft, borderRadius: radius.lg, paddingVertical: space.md, paddingHorizontal: space.sm, marginBottom: space.sm, alignItems: "center", borderWidth: 2, borderColor: ELITE_UI.soft },
  sizeTileOn: { backgroundColor: ELITE_UI.pick, borderColor: CARTOON.green[1] },
  sizeBig: { ...type.h1, fontFamily: fonts.bold, color: ELITE_UI.ink },
  sizeBigOn: { color: CARTOON.greenLip },
  sizeHint: { ...type.caption, fontFamily: fonts.medium, color: ELITE_UI.muted, marginTop: 2 },
  pitch: { borderRadius: radius.lg, overflow: "hidden", borderWidth: 2, borderColor: ELITE_PITCH.line },
  pitchLine: { position: "absolute", backgroundColor: ELITE_PITCH.line },
  pitchCircle: { position: "absolute", width: 56, height: 56, borderRadius: 28, borderWidth: 1, borderColor: ELITE_PITCH.line },
  pitchBox: { position: "absolute", borderWidth: 1, borderColor: ELITE_PITCH.line },
  slot: { position: "absolute", width: 56, alignItems: "center" },
  slotDot: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: ELITE_PITCH.slotEdge, shadowColor: ELITE_PITCH.slotShadow, shadowOpacity: 1, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  slotDotOn: { borderColor: ELITE_PITCH.slotPick, borderWidth: 3, transform: [{ scale: 1.15 }] },
  slotNo: { ...type.labelSm, fontFamily: fonts.bold, color: CARTOON.white, textShadowColor: CARTOON.textShadow, textShadowRadius: 3 },
  slotName: { ...type.micro, fontFamily: fonts.semibold, color: CARTOON.white, backgroundColor: ELITE_PITCH.nameBg, borderRadius: radius.sm, paddingHorizontal: 4, marginTop: 2, overflow: "hidden", maxWidth: 56 },
  pickHint: { ...type.caption, fontFamily: fonts.medium, color: ELITE_UI.muted, marginTop: space.s },
  benchRow: { flexDirection: "row", alignItems: "center", paddingVertical: space.s, paddingHorizontal: space.sm, borderRadius: radius.md, marginTop: 2 },
  benchRowOn: { backgroundColor: ELITE_UI.pick },
  formChip: { flexDirection: "row", alignItems: "center", paddingHorizontal: space.md, paddingVertical: space.s, borderRadius: radius.pill, backgroundColor: ELITE_UI.soft, marginRight: space.s, marginBottom: space.s },
  formChipOn: { backgroundColor: CARTOON.star },
  formChipText: { ...type.labelSm, fontFamily: fonts.semibold, color: ELITE_UI.ink },
});
