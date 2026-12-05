/**
 * ODAK SAYACI — pomodoro, geri sayım, tur kayıtlı kronometre ve maç süresi
 * (web: /yonetim/araclar/odak-sayaci).
 *
 * ALT ÇUBUK: Pomodoro · Geri sayım · Kronometre · Maç · Menü; ortadaki büyük
 * düğme sayacı başlatır / duraklatır. Menü: modlar, İstatistik (son 14 gün
 * çubukları, seri, oturum geçmişi), Ayarlar ve hızlı işlemler.
 *
 * SÜRE DOĞRULUĞU: sayaç "kalan saniye" saymaz; bitiş (ya da başlangıç)
 * ZAMAN DAMGASI saklanır ve ekran her tikte `Date.now()` ile yeniden
 * hesaplar. Uygulama arka plana gidip döndüğünde (AppState) ya da kapatılıp
 * açıldığında (durum AsyncStorage'da) süre kaldığı yerden DOĞRU devam eder;
 * setInterval yalnız ekranı tazeler.
 *
 * BİTİŞ: haptik (başarı titreşimi) + isteğe bağlı yerel bildirim. Bildirim
 * sayaç başlarken bitiş anına planlanır; böylece telefon cebinizdeyken de
 * süre dolduğunda haber verir. Duraklatma/sıfırlama planı iptal eder.
 *
 * MAÇ SÜRESİ: 1. devre → devre arası → 2. devre geri sayımı (süreler Ayarlar'da);
 * "+1" uzatma dakikası ekler. Odak istatistiğine yazılmaz.
 *
 * DERİN BAĞLANTI: ?bolum=pomodoro|geri-sayim|kronometre|mac|istatistik (web ile aynı adlar).
 * Günlük istatistik (tur ve dakika), 60 günlük geçmiş ve oturum listesi cihazda
 * tutulur; Araçlar Merkezi'ndeki kart da buradan okur (FOCUS_STATS_KEY).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocalSearchParams } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, StyleSheet, Text, TextInput, View } from "react-native";
import Svg, { Line } from "react-native-svg";

import { AdminScreen, confirmAction } from "@/components/admin";
import { PillTabBar, type PillTab } from "@/components/admin/tools/PillTabBar";
import { isoDate } from "@/components/admin/tools/agendaUtils";
import { CountNumber } from "@/components/admin/tools/charts/CountText";
import { Ring } from "@/components/admin/tools/charts/Ring";
import { FocusMenu, FocusSettingsSheet, MODE_CARDS, type FocusMode, type FocusSettings } from "@/components/admin/tools/focus/FocusMenu";
import { FocusStats } from "@/components/admin/tools/focus/FocusStats";
import {
  FOCUS_HISTORY_KEY,
  FOCUS_SESSIONS_KEY,
  FOCUS_STATS_KEY,
  KEEP_SESSIONS,
  addFocusHistory,
  formatClock as clockOf,
  type FocusHistory,
  type FocusSession,
  type FocusStats as TodayStats,
} from "@/components/admin/tools/focusUtils";
import { Aurora, Button, Chip, ChipGroup, Reveal, Skeleton, Touchable, useToast } from "@/components/ui";
import { haptics } from "@/lib/haptics";
import { FOCUS_COLORS } from "@/lib/admin/toolPalette";
import { colors, glowStyle, hairline, radius, space, textScale, type, upperTR } from "@/theme";

const STATE_KEY = "tools:focus:state";
const SETTINGS_KEY = "tools:focus:settings";
const NOTIFY_ID = "odak-sayaci";

type Mode = FocusMode;
type Phase = "focus" | "short" | "long" | "half1" | "break" | "half2";

const PHASE_LABELS: Record<Phase, string> = {
  focus: "Odaklan",
  short: "Kısa mola",
  long: "Uzun mola",
  half1: "1. devre",
  break: "Devre arası",
  half2: "2. devre",
};
const POMODORO_PHASES: Phase[] = ["focus", "short", "long"];
const MATCH_PHASES: Phase[] = ["half1", "break", "half2"];
const PRESETS = [
  { label: "1 dk", min: 1 },
  { label: "5 dk", min: 5 },
  { label: "10 dk", min: 10 },
  { label: "Devre 20", min: 20 },
  { label: "Devre 25", min: 25 },
  { label: "Devre 30", min: 30 },
  { label: "Devre 45", min: 45 },
];
const HALVES = [20, 25, 30, 45];
/** Web bölüm adresleri (?bolum=) → sayaç türü. */
const SLUGS: Record<string, Mode | "stats"> = {
  pomodoro: "pomodoro",
  "geri-sayim": "countdown",
  kronometre: "stopwatch",
  mac: "match",
  istatistik: "stats",
};

const DEFAULT_SETTINGS: FocusSettings = { focus: 25, short: 5, long: 15, every: 4, countdown: 25, half: 25, pause: 10, haptic: true, notify: true };

interface TimerState {
  mode: Mode;
  phase: Phase;
  round: number;
  running: boolean;
  /** Geri sayımda bitiş anı (ms). */
  endsAt: number | null;
  remaining: number;
  duration: number;
  /** Kronometrede son başlatma anı (ms). */
  startedAt: number | null;
  elapsed: number;
  laps: number[];
  /** "Neye odaklanıyorsunuz?" */
  task?: string;
  /** Maç: ikinci devre bitti. */
  over?: boolean;
}

const initialState = (s: FocusSettings, task?: string): TimerState => ({
  mode: "pomodoro",
  phase: "focus",
  round: 1,
  running: false,
  endsAt: null,
  remaining: s.focus * 60000,
  duration: s.focus * 60000,
  startedAt: null,
  elapsed: 0,
  laps: [],
  task,
});

const todayKey = () => isoDate(new Date());

/** Bitiş bildirimi: sayaç başlarken planlanır, durunca iptal edilir. */
async function scheduleEnd(at: number, title: string, body: string) {
  try {
    const Notifications = await import("expo-notifications");
    await Notifications.cancelScheduledNotificationAsync(NOTIFY_ID).catch(() => undefined);
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return;
    await Notifications.scheduleNotificationAsync({
      identifier: NOTIFY_ID,
      content: { title, body, data: { kind: "focus" } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at) },
    });
  } catch {
    /* bildirim modülü yok — sessiz */
  }
}
async function cancelEnd() {
  try {
    const Notifications = await import("expo-notifications");
    await Notifications.cancelScheduledNotificationAsync(NOTIFY_ID);
  } catch {
    /* sessiz */
  }
}

export default function FocusTimerScreen() {
  const toast = useToast();
  const params = useLocalSearchParams<{ bolum?: string }>();
  const [settings, setSettings] = useState<FocusSettings>(DEFAULT_SETTINGS);
  const [state, setState] = useState<TimerState>(() => initialState(DEFAULT_SETTINGS));
  const [stats, setStats] = useState<TodayStats>({ day: todayKey(), sessions: 0, minutes: 0 });
  const [history, setHistory] = useState<FocusHistory>({});
  const [sessions, setSessions] = useState<FocusSession[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [view, setView] = useState<"timer" | "stats">("timer");
  const [menu, setMenu] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [customMin, setCustomMin] = useState("");
  const loaded = useRef(false);
  const finishedRef = useRef(false);

  // Cihazdaki durum, ayar, istatistik, geçmiş ve oturumlar.
  useEffect(() => {
    void (async () => {
      let nextState: TimerState | null = null;
      let cfg = DEFAULT_SETTINGS;
      try {
        const [rawState, rawSettings, rawStats, rawHistory, rawSessions] = await Promise.all([
          AsyncStorage.getItem(STATE_KEY),
          AsyncStorage.getItem(SETTINGS_KEY),
          AsyncStorage.getItem(FOCUS_STATS_KEY),
          AsyncStorage.getItem(FOCUS_HISTORY_KEY),
          AsyncStorage.getItem(FOCUS_SESSIONS_KEY),
        ]);
        const s = { ...DEFAULT_SETTINGS, ...(rawSettings ? JSON.parse(rawSettings) : {}) };
        cfg = s;
        setSettings(s);
        nextState = rawState ? { ...initialState(s), ...JSON.parse(rawState) } : initialState(s);
        const st = rawStats ? (JSON.parse(rawStats) as TodayStats) : null;
        if (st?.day === todayKey()) setStats(st);
        if (rawHistory) setHistory(JSON.parse(rawHistory));
        if (rawSessions) setSessions(JSON.parse(rawSessions));
      } catch {
        /* bozuk kayıt — varsayılanlar */
      }
      // Adresle gelen bölüm: çalışan sayaç varsa onun bölümü kalır, yoksa istenene geçilir.
      const slug = typeof params.bolum === "string" ? SLUGS[params.bolum] : undefined;
      if (nextState && slug && slug !== "stats" && slug !== nextState.mode && !nextState.running) nextState = modeState(slug, nextState, cfg);
      if (nextState) setState(nextState);
      if (slug === "stats") setView("stats");
      loaded.current = true;
      setReady(true);
      setNow(Date.now());
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Açıkken adres değişirse (?bolum=).
  useEffect(() => {
    if (!loaded.current || typeof params.bolum !== "string") return;
    const slug = SLUGS[params.bolum];
    if (!slug) return;
    if (slug === "stats") setView("stats");
    else {
      setView("timer");
      if (slug !== stateRef.current.mode && !stateRef.current.running) switchMode(slug);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.bolum]);

  useEffect(() => {
    if (loaded.current) void AsyncStorage.setItem(STATE_KEY, JSON.stringify(state)).catch(() => undefined);
  }, [state]);
  useEffect(() => {
    if (loaded.current) void AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)).catch(() => undefined);
  }, [settings]);
  useEffect(() => {
    if (loaded.current) void AsyncStorage.setItem(FOCUS_STATS_KEY, JSON.stringify(stats)).catch(() => undefined);
  }, [stats]);
  useEffect(() => {
    if (loaded.current) void AsyncStorage.setItem(FOCUS_HISTORY_KEY, JSON.stringify(history)).catch(() => undefined);
  }, [history]);
  useEffect(() => {
    if (loaded.current) void AsyncStorage.setItem(FOCUS_SESSIONS_KEY, JSON.stringify(sessions)).catch(() => undefined);
  }, [sessions]);

  // Gece yarısını geçen açık ekran: bugünün sayacı sıfırdan başlar.
  const shownStats: TodayStats = stats.day === todayKey() ? stats : { day: todayKey(), sessions: 0, minutes: 0 };

  // Ekran tazeleme: çalışırken tik; arka plandan dönünce hemen yeniden hesap.
  useEffect(() => {
    if (!state.running) return undefined;
    const timer = setInterval(() => setNow(Date.now()), state.mode === "stopwatch" ? 100 : 250);
    return () => clearInterval(timer);
  }, [state.running, state.mode]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") setNow(Date.now());
    });
    return () => sub.remove();
  }, []);

  const remaining = state.mode === "stopwatch" ? 0 : state.running && state.endsAt ? Math.max(0, state.endsAt - now) : state.remaining;
  const elapsed = state.mode === "stopwatch" ? (state.running && state.startedAt ? state.elapsed + (now - state.startedAt) : state.elapsed) : 0;
  const progress = state.mode === "stopwatch" ? (elapsed % 60000) / 60000 : state.duration ? 1 - remaining / state.duration : 0;

  const durationFor = useCallback(
    (phase: Phase) => (phase === "half1" || phase === "half2" ? settings.half : phase === "break" ? settings.pause : settings[phase]) * 60000,
    [settings]
  );
  const stateRef = useRef(state);
  stateRef.current = state;

  const finish = useCallback(() => {
    const s = stateRef.current;
    if (settings.haptic) haptics.success();
    void cancelEnd();
    if (s.mode === "countdown") {
      setState({ ...s, running: false, endsAt: null, remaining: 0 });
      return;
    }
    if (s.mode === "match") {
      if (s.phase === "half1") setState({ ...s, phase: "break", running: false, endsAt: null, remaining: durationFor("break"), duration: durationFor("break") });
      else if (s.phase === "break") setState({ ...s, phase: "half2", running: false, endsAt: null, remaining: durationFor("half2"), duration: durationFor("half2") });
      else setState({ ...s, running: false, endsAt: null, remaining: 0, over: true });
      return;
    }
    if (s.phase === "focus") {
      const day = todayKey();
      const minutes = Math.round(s.duration / 60000);
      setStats((st) => ({
        day,
        sessions: (st.day === day ? st.sessions : 0) + 1,
        minutes: (st.day === day ? st.minutes : 0) + minutes,
      }));
      setHistory((h) => addFocusHistory(h, day, minutes));
      setSessions((list) => [{ id: `${Date.now()}`, at: Date.now(), minutes, task: (s.task ?? "").trim() }, ...list].slice(0, KEEP_SESSIONS));
      const next: Phase = s.round % settings.every === 0 ? "long" : "short";
      setState({ ...s, phase: next, running: false, endsAt: null, remaining: durationFor(next), duration: durationFor(next) });
      return;
    }
    setState({ ...s, phase: "focus", round: s.round + 1, running: false, endsAt: null, remaining: durationFor("focus"), duration: durationFor("focus") });
  }, [settings, durationFor]);

  useEffect(() => {
    if (state.mode !== "stopwatch" && state.running && remaining <= 0 && !finishedRef.current) {
      finishedRef.current = true;
      finish();
    }
    if (remaining > 0) finishedRef.current = false;
  }, [remaining, state.running, state.mode, finish]);

  const endText = (s: TimerState) =>
    s.mode === "countdown"
      ? { title: "Süre doldu", body: "Geri sayım tamamlandı." }
      : s.mode === "match"
        ? s.phase === "half1"
          ? { title: "1. devre bitti", body: "Devre arası zamanı." }
          : s.phase === "break"
            ? { title: "Devre arası bitti", body: "2. devre başlıyor." }
            : { title: "Maç bitti", body: "İkinci devre tamamlandı." }
        : s.phase === "focus"
          ? { title: "Odak süresi bitti", body: `${PHASE_LABELS[s.round % settings.every === 0 ? "long" : "short"]} zamanı.` }
          : { title: "Mola bitti", body: "Yeni odak turuna hazır mısınız?" };

  const toggle = useCallback(() => {
    const t = Date.now();
    setNow(t);
    const s = stateRef.current;
    let next: TimerState;
    if (s.mode === "stopwatch") {
      next = s.running ? { ...s, running: false, elapsed: s.elapsed + (t - (s.startedAt ?? t)), startedAt: null } : { ...s, running: true, startedAt: t };
    } else if (s.running) {
      next = { ...s, running: false, remaining: Math.max(0, (s.endsAt ?? t) - t), endsAt: null };
      void cancelEnd();
    } else {
      const rest = s.remaining > 0 ? s.remaining : s.duration;
      next = { ...s, running: true, endsAt: t + rest, remaining: rest, over: false };
      if (settings.notify) {
        const text = endText(s);
        void scheduleEnd(t + rest, text.title, text.body);
      }
    }
    haptics.medium();
    setState(next);
  }, [settings]); // eslint-disable-line react-hooks/exhaustive-deps

  const resetNow = () => {
    void cancelEnd();
    haptics.light();
    setState((s) => {
      if (s.mode === "stopwatch") return { ...s, running: false, elapsed: 0, startedAt: null, laps: [] };
      if (s.mode === "match") return { ...s, phase: "half1", over: false, running: false, endsAt: null, remaining: settings.half * 60000, duration: settings.half * 60000 };
      const duration = s.mode === "countdown" ? settings.countdown * 60000 : durationFor(s.phase);
      return { ...s, running: false, endsAt: null, remaining: duration, duration };
    });
  };

  // Süren (ya da yarıda duraklatılmış) sayaç sessizce sıfırlanmaz: önce sorulur.
  const inProgress =
    state.running || (state.mode === "stopwatch" ? state.elapsed > 0 : state.remaining > 0 && state.remaining < state.duration) || Boolean(state.over);
  const guard = (run: () => void, title = "Sayaç sıfırlansın mı?", confirmLabel = "Sıfırla") => {
    if (!inProgress) return run();
    void confirmAction({
      title,
      message: "Süren sayaç durdurulup baştan başlatılacak.",
      confirmLabel,
      destructive: true,
    }).then((ok) => {
      if (ok) run();
    });
  };

  function modeState(mode: Mode, s: TimerState, cfg: FocusSettings): TimerState {
    if (mode === "stopwatch") return { ...initialState(cfg, s.task), mode, remaining: 0, duration: 0 };
    if (mode === "countdown") return { ...initialState(cfg, s.task), mode, remaining: cfg.countdown * 60000, duration: cfg.countdown * 60000 };
    if (mode === "match") return { ...initialState(cfg, s.task), mode, phase: "half1", remaining: cfg.half * 60000, duration: cfg.half * 60000 };
    return initialState(cfg, s.task);
  }
  function switchMode(mode: Mode) {
    if (mode === stateRef.current.mode) return;
    void cancelEnd();
    haptics.select();
    setState(modeState(mode, stateRef.current, settings));
  }
  const pickMode = (mode: Mode) => {
    setView("timer");
    if (mode === state.mode) return;
    guard(() => switchMode(mode), "Sayaç değiştirilsin mi?", "Değiştir");
  };

  const setPhase = (phase: Phase) => {
    void cancelEnd();
    setState((s) => ({ ...s, phase, over: false, running: false, endsAt: null, remaining: durationFor(phase), duration: durationFor(phase) }));
  };
  const setCountdown = (min: number) => {
    void cancelEnd();
    setSettings((st) => ({ ...st, countdown: min }));
    setState((s) => ({ ...s, running: false, endsAt: null, remaining: min * 60000, duration: min * 60000 }));
  };
  const setHalf = (min: number) => {
    void cancelEnd();
    setSettings((st) => ({ ...st, half: min }));
    setState((s) => {
      const phase: Phase = s.phase === "break" ? "break" : s.phase;
      const dur = phase === "break" ? settings.pause * 60000 : min * 60000;
      return { ...s, over: false, running: false, endsAt: null, remaining: dur, duration: dur };
    });
  };
  const addMinute = () => {
    haptics.light();
    setState((s) => {
      if (s.running && s.endsAt) {
        const next = { ...s, endsAt: s.endsAt + 60000, duration: s.duration + 60000 };
        if (settings.notify) {
          const text = endText(s);
          void scheduleEnd(next.endsAt, text.title, text.body);
        }
        return next;
      }
      return { ...s, over: false, remaining: s.remaining + 60000, duration: s.duration + 60000 };
    });
  };
  const lap = () => {
    haptics.light();
    setState((s) => ({ ...s, laps: [elapsed, ...s.laps].slice(0, 30) }));
  };

  const changeStep = (key: "focus" | "short" | "long" | "every" | "half" | "pause", value: number) => {
    setSettings((st) => ({ ...st, [key]: value }));
    // Duran sayaçta süre hemen yeni ayarı alır.
    setState((s) => {
      if (s.running) return s;
      const hit =
        (s.mode === "pomodoro" && s.phase === key) ||
        (s.mode === "match" && ((key === "half" && (s.phase === "half1" || s.phase === "half2")) || (key === "pause" && s.phase === "break")));
      return hit ? { ...s, remaining: value * 60000, duration: value * 60000 } : s;
    });
  };

  const toggleSetting = async (key: "haptic" | "notify", value: boolean) => {
    setSettings((st) => ({ ...st, [key]: value }));
    if (key !== "notify") return;
    if (!value) {
      void cancelEnd();
      return;
    }
    try {
      const Notifications = await import("expo-notifications");
      const perm = await Notifications.getPermissionsAsync();
      if (!perm.granted) await Notifications.requestPermissionsAsync();
    } catch {
      /* sessiz */
    }
  };

  const resetToday = () => {
    const before = stats;
    setStats({ day: todayKey(), sessions: 0, minutes: 0 });
    setMenu(false);
    toast.show({ message: "Bugünün sayacı sıfırlandı.", action: { label: "Geri al", onPress: () => setStats(before) } });
  };
  const clearSessions = () => {
    const before = sessions;
    setSessions([]);
    setMenu(false);
    toast.show({ message: "Oturum geçmişi temizlendi.", action: { label: "Geri al", onPress: () => setSessions(before) } });
  };

  const tone =
    state.mode === "pomodoro" ? FOCUS_COLORS[state.phase === "focus" || state.phase === "short" || state.phase === "long" ? state.phase : "focus"] : state.mode === "stopwatch" ? FOCUS_COLORS.stopwatch : FOCUS_COLORS.countdown;
  const display = state.mode === "stopwatch" ? clockOf(elapsed, true) : clockOf(remaining);
  const dialLabel =
    state.mode === "pomodoro" ? `${PHASE_LABELS[state.phase]} · Tur ${state.round}` : state.mode === "match" ? (state.over ? "Maç bitti" : PHASE_LABELS[state.phase]) : state.mode === "countdown" ? "Geri sayım" : "Kronometre";
  const laps = state.laps.map((total, i) => ({ total, split: total - (state.laps[i + 1] || 0), n: state.laps.length - i }));
  const dots = Math.max(settings.every, shownStats.sessions);
  const untilLong = settings.every - (shownStats.sessions % settings.every);
  const modeCard = MODE_CARDS.find((m) => m.key === state.mode)!;

  const tab = (m: (typeof MODE_CARDS)[number]): PillTab<Mode | "menu"> => ({ key: m.key, label: m.short, icon: m.icon, iconOn: m.iconOn });
  const left = MODE_CARDS.slice(0, 3).map(tab);
  const right: PillTab<Mode | "menu">[] = [tab(MODE_CARDS[3]), { key: "menu", label: "Menü", icon: "grid-outline", iconOn: "grid" }];

  const subtitle = view === "stats" ? "İstatistik" : state.running ? `${modeCard.label} çalışıyor` : modeCard.label;

  return (
    <View style={styles.root}>
      <AdminScreen app="odak-sayaci" title="Odak sayacı" subtitle={subtitle}>
        {!ready ? (
          <View style={styles.gap}>
            <Skeleton height={48} radius="pill" />
            <Skeleton height={420} radius="xl" />
            <Skeleton height={120} radius="xl" />
          </View>
        ) : view === "stats" ? (
          <FocusStats history={history} sessions={sessions} todayKey={todayKey()} goal={settings.every} onStart={() => setView("timer")} />
        ) : (
          <>
            {state.mode === "pomodoro" ? (
              <ChipGroup contentPadding={0}>
                {POMODORO_PHASES.map((key) => (
                  <Chip key={key} label={PHASE_LABELS[key]} selected={state.phase === key} onPress={() => key !== state.phase && guard(() => setPhase(key))} />
                ))}
              </ChipGroup>
            ) : null}
            {state.mode === "match" ? (
              <>
                <ChipGroup contentPadding={0}>
                  {MATCH_PHASES.map((key) => (
                    <Chip key={key} label={PHASE_LABELS[key]} selected={state.phase === key && !state.over} onPress={() => (key !== state.phase || state.over) && guard(() => setPhase(key))} />
                  ))}
                </ChipGroup>
                <ChipGroup contentPadding={0}>
                  {HALVES.map((min) => (
                    <Chip key={min} label={`Devre ${min}`} size="sm" selected={settings.half === min} onPress={() => settings.half !== min && guard(() => setHalf(min))} />
                  ))}
                </ChipGroup>
              </>
            ) : null}
            {state.mode === "countdown" ? (
              <>
                <ChipGroup contentPadding={0}>
                  {PRESETS.map((p) => (
                    <Chip key={p.label} label={p.label} selected={settings.countdown === p.min} onPress={() => settings.countdown !== p.min && guard(() => setCountdown(p.min))} />
                  ))}
                </ChipGroup>
                <View style={styles.custom}>
                  <TextInput
                    value={customMin}
                    onChangeText={(t) => setCustomMin(t.replace(/[^\d]/g, ""))}
                    placeholder="Özel süre (dk)"
                    placeholderTextColor={colors.textTertiary}
                    keyboardType="number-pad"
                    inputMode="numeric"
                    maxLength={3}
                    style={styles.customInput}
                    accessibilityLabel="Özel süre (dakika)"
                  />
                  <Button
                    label="Kur"
                    size="sm"
                    variant="secondary"
                    disabled={!(Number(customMin) > 0)}
                    onPress={() => {
                      const m = Math.min(600, Number(customMin));
                      if (m > 0) guard(() => setCountdown(m));
                      setCustomMin("");
                    }}
                  />
                </View>
              </>
            ) : null}

            <Reveal index={0}>
              <View style={styles.stage}>
                <LinearGradient colors={colors.gradientAdminStage} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
                <Aurora variant="stage" />
                <View style={styles.taskBox}>
                  <Ionicons name="create-outline" size={18} color={colors.onDarkMuted} />
                  <TextInput
                    value={state.task ?? ""}
                    onChangeText={(t) => setState((s) => ({ ...s, task: t.slice(0, 80) }))}
                    placeholder={state.mode === "pomodoro" ? "Neye odaklanıyorsun?" : state.mode === "countdown" ? "Ne için sayıyorsun? (ör. 1. devre)" : state.mode === "match" ? "Maç (ör. Altyapı U17)" : "Ne ölçüyorsun?"}
                    placeholderTextColor={colors.onDarkMuted}
                    style={styles.taskInput}
                    maxLength={80}
                    returnKeyType="done"
                    accessibilityLabel="Odak konusu"
                  />
                </View>
                <Dial progress={progress} tone={tone} label={dialLabel} task={state.task} display={display} done={state.mode !== "stopwatch" && remaining === 0} mode={state.mode} minute={Math.floor(elapsed / 60000)} resetKey={`${state.mode}-${state.phase}-${state.round}`} />

                <View style={styles.controls}>
                  <Touchable feedback="icon" onPress={() => guard(resetNow)} style={styles.ghostBtn} accessibilityLabel="Sıfırla">
                    <Ionicons name="refresh" size={24} color={colors.onDark} />
                  </Touchable>
                  <Touchable
                    feedback="fab"
                    onPress={toggle}
                    style={[styles.mainBtn, { backgroundColor: tone }, glowStyle(tone, 3)]}
                    accessibilityRole="button"
                    accessibilityLabel={state.running ? "Duraklat" : "Başlat"}
                  >
                    <Ionicons name={state.running ? "pause" : "play"} size={36} color={colors.onDark} />
                  </Touchable>
                  {state.mode === "stopwatch" ? (
                    <Touchable feedback="icon" onPress={lap} disabled={!state.running} style={[styles.ghostBtn, !state.running ? styles.disabled : null]} accessibilityLabel="Tur">
                      <Ionicons name="flag-outline" size={24} color={colors.onDark} />
                    </Touchable>
                  ) : (
                    <Touchable feedback="icon" onPress={addMinute} style={styles.ghostBtn} accessibilityLabel={state.mode === "match" ? "Uzatma: 1 dakika ekle" : "1 dakika ekle"}>
                      <Text style={styles.plus} {...textScale.badge}>
                        +1
                      </Text>
                    </Touchable>
                  )}
                </View>
              </View>
            </Reveal>

            <Reveal index={1}>
              <Touchable feedback="card" onPress={() => setView("stats")} style={styles.card} accessibilityRole="button" accessibilityLabel={`Bugün ${shownStats.sessions} tur, ${shownStats.minutes} dakika. İstatistiği aç`}>
                <View style={styles.cardHead}>
                  <Text style={styles.cardTitle} {...textScale.dense}>
                    Bugün
                  </Text>
                  <View style={styles.more}>
                    <Text style={styles.cardSub} {...textScale.dense}>
                      İstatistik
                    </Text>
                    <Ionicons name="chevron-forward" size={14} color={colors.textTertiary} />
                  </View>
                </View>
                <View style={styles.statsRow}>
                  <View style={styles.stat}>
                    <CountNumber value={shownStats.sessions} style={[styles.statValue, { color: FOCUS_COLORS.focus }]} />
                    <Text style={styles.statLabel} {...textScale.badge}>
                      ODAK TURU
                    </Text>
                  </View>
                  <View style={[styles.stat, styles.statDivided]}>
                    <CountNumber value={shownStats.minutes} style={[styles.statValue, { color: FOCUS_COLORS.long }]} />
                    <Text style={styles.statLabel} {...textScale.badge}>
                      DAKİKA
                    </Text>
                  </View>
                  <View style={[styles.stat, styles.statDivided]}>
                    <CountNumber value={untilLong} style={[styles.statValue, { color: FOCUS_COLORS.short }]} />
                    <Text style={styles.statLabel} {...textScale.badge}>
                      UZUN MOLAYA TUR
                    </Text>
                  </View>
                </View>
                <View style={styles.dots} accessibilityLabel={`${shownStats.sessions} tur`}>
                  {Array.from({ length: dots }, (_, i) => (
                    <View key={i} style={[styles.dot, i < shownStats.sessions ? { backgroundColor: FOCUS_COLORS.focus } : null]} />
                  ))}
                </View>
              </Touchable>
            </Reveal>

            {state.mode === "stopwatch" && laps.length ? (
              <Reveal index={2}>
                <View style={styles.card}>
                  <Text style={styles.cardTitle} {...textScale.dense}>
                    Turlar
                  </Text>
                  {laps.map((l) => (
                    <View key={l.n} style={styles.lapRow}>
                      <Text style={styles.lapN} {...textScale.dense}>
                        Tur {l.n}
                      </Text>
                      <Text style={styles.lapSplit} {...textScale.badge}>
                        {clockOf(l.split, true)}
                      </Text>
                      <Text style={styles.lapTotal} {...textScale.badge}>
                        {clockOf(l.total, true)}
                      </Text>
                    </View>
                  ))}
                </View>
              </Reveal>
            ) : null}
          </>
        )}
      </AdminScreen>

      <PillTabBar<Mode | "menu">
        app="odak-sayaci"
        left={left}
        right={right}
        value={menu ? "menu" : view === "stats" ? null : state.mode}
        onSelect={(key) => {
          if (key === "menu") setMenu(true);
          else pickMode(key);
        }}
        onAdd={() => {
          if (view === "stats") setView("timer");
          else toggle();
        }}
        addIcon={view === "timer" && state.running ? "pause" : "play"}
        addLabel={view === "stats" ? "Sayaca dön" : state.running ? "Duraklat" : "Başlat"}
      />

      <FocusMenu
        visible={menu}
        onClose={() => setMenu(false)}
        mode={state.mode}
        view={view}
        running={state.running}
        sessionsToday={shownStats.sessions}
        hasSessions={sessions.length > 0}
        onMode={(m) => {
          setMenu(false);
          pickMode(m);
        }}
        onStats={() => {
          setMenu(false);
          setView("stats");
        }}
        onSettings={() => {
          setMenu(false);
          setSettingsOpen(true);
        }}
        onResetToday={resetToday}
        onClearSessions={clearSessions}
      />
      <FocusSettingsSheet visible={settingsOpen} onClose={() => setSettingsOpen(false)} settings={settings} onStep={changeStep} onToggle={(k, v) => void toggleSetting(k, v)} />
    </View>
  );
}

/* ═══════════════════════════ KADRAN ═══════════════════════════ */

const DIAL = 300;
const RING = 250;
const TICK_R = 140;

function Dial({
  progress,
  tone,
  label,
  task,
  display,
  done,
  mode,
  minute,
  resetKey,
}: {
  progress: number;
  tone: string;
  label: string;
  task?: string;
  display: string;
  done: boolean;
  mode: Mode;
  minute: number;
  resetKey: string;
}) {
  const p = Math.min(1, Math.max(0, progress));
  return (
    <View style={styles.dial} accessible accessibilityLabel={`${label} ${display}`} accessibilityLiveRegion="none">
      <Svg width={DIAL} height={DIAL} style={StyleSheet.absoluteFill}>
        {/* Kadran çizgileri: 60 ince çentik, her 5'te bir uzun. */}
        {Array.from({ length: 60 }, (_, i) => {
          const a = (i / 60) * Math.PI * 2;
          const r2 = TICK_R + (i % 5 === 0 ? 9 : 5);
          return (
            <Line
              key={i}
              x1={DIAL / 2 + TICK_R * Math.sin(a)}
              y1={DIAL / 2 - TICK_R * Math.cos(a)}
              x2={DIAL / 2 + r2 * Math.sin(a)}
              y2={DIAL / 2 - r2 * Math.cos(a)}
              stroke={i / 60 <= p ? tone : colors.inkTileBorder}
              strokeWidth={i % 5 === 0 ? 2 : 1}
              strokeLinecap="round"
            />
          );
        })}
      </Svg>
      <Ring value={p} size={RING} stroke={16} color={tone} track={colors.inkTile} replayKey={mode === "stopwatch" ? `${resetKey}-${minute}` : resetKey} accessibilityLabel={`${label} ilerleme`}>
        <View style={styles.dialCenter}>
          <Text style={styles.dialLabel} numberOfLines={1} {...textScale.badge}>
            {upperTR(label)}
          </Text>
          <Text style={styles.dialTime} numberOfLines={1} adjustsFontSizeToFit {...textScale.badge}>
            {display}
          </Text>
          {task ? (
            <Text style={styles.dialTask} numberOfLines={1} {...textScale.dense}>
              {task}
            </Text>
          ) : null}
          {done ? (
            <Text style={[styles.dialDone, { color: tone }]} {...textScale.badge}>
              Süre doldu
            </Text>
          ) : null}
        </View>
      </Ring>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  gap: { gap: space.md },
  stage: { borderRadius: radius.xxl, overflow: "hidden", backgroundColor: colors.adminBar, padding: space.lg, gap: space.md, borderWidth: hairline, borderColor: colors.inkTileBorder },
  taskBox: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.md, borderRadius: radius.pill, backgroundColor: colors.inkTile, borderWidth: hairline, borderColor: colors.inkTileBorder },
  taskInput: { flex: 1, minWidth: 0, minHeight: 44, padding: 0, ...type.body, color: colors.onDark },
  dial: { alignSelf: "center", width: DIAL, height: DIAL, alignItems: "center", justifyContent: "center" },
  dialCenter: { alignItems: "center", gap: space.xs, paddingHorizontal: space.lg, maxWidth: RING - 16 },
  dialLabel: { ...type.overline, color: colors.onDarkMuted },
  dialTime: { ...type.scoreJumbo, color: colors.onDark },
  dialTask: { ...type.caption, color: colors.onDarkMuted },
  dialDone: { ...type.label },
  controls: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.xxl },
  ghostBtn: { width: 56, height: 56, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.inkTile, borderWidth: hairline, borderColor: colors.inkTileBorder },
  mainBtn: { width: 80, height: 80, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  disabled: { opacity: 0.4 },
  plus: { ...type.scoreXs, color: colors.onDark },
  custom: { flexDirection: "row", alignItems: "center", gap: space.sm },
  customInput: { flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: space.md, ...type.body, color: colors.textPrimary, borderRadius: radius.pill, borderWidth: hairline, borderColor: colors.borderStrong, backgroundColor: colors.surface1 },
  card: { gap: space.md, padding: space.lg, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  more: { flexDirection: "row", alignItems: "center", gap: space.xxs },
  cardTitle: { ...type.h3, color: colors.textPrimary },
  cardSub: { ...type.caption, color: colors.textTertiary },
  statsRow: { flexDirection: "row" },
  stat: { flex: 1, alignItems: "center", gap: space.xs },
  statDivided: { borderLeftWidth: hairline, borderLeftColor: colors.separator },
  statValue: { ...type.metric },
  statLabel: { ...type.nano, color: colors.textTertiary, textAlign: "center" },
  dots: { flexDirection: "row", flexWrap: "wrap", gap: space.s, justifyContent: "center" },
  dot: { width: 22, height: 8, borderRadius: radius.pill, backgroundColor: colors.surface3 },
  lapRow: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.xs, borderTopWidth: hairline, borderTopColor: colors.separator },
  lapN: { flex: 1, ...type.bodySm, color: colors.textSecondary },
  lapSplit: { ...type.tableNumStrong, color: colors.textPrimary },
  lapTotal: { ...type.numSm, color: colors.textTertiary, minWidth: 72, textAlign: "right" },
});
