/**
 * OYUN MERKEZİ — uygulamadaki BÜTÜN oyunların ve oyun sıralamalarının tek
 * kapısı. 2026-12 v4 "GÜNDÜZ PARKI": içeri girince uygulamadan çıkılır, oyun
 * dünyasına girilir. Uygulamanın alt sekme çubuğu bu ekranda GİZLİDİR
 * (app/(tabs)/_layout.tsx); yerine oyun dünyasının kendi alt menüsü gelir.
 *
 *   ┌ ‹ [● jeton] [★ yıldız] ⚙ ┐   oyun ana sayfalarıyla AYNI üst şerit
 *   │ [▣ Kulüp Şehri ███░ +12] │   şehir şeridi (statü · ilerleme · topla)
 *   │ (Hediye)(Çark)(Sandık)(Penaltı)   günlük ödüller, rozet yalnız alınabilirde
 *   │ [ VİTRİN ◂ kaydır ▸ ]    │   Günün Testi · Penaltı Düellosu · ELITELEAGUE
 *   │ [Bulmaca|Arcade|Bilgi|Lig]│   kategori sekmeleri (son seçim hatırlanır)
 *   │ [▢][▢][▢]                 │   3 sütun oyun karoları: en çok 2 sıra
 *   │ [▢][▢][▢]                 │
 *   └ Sıralama Görevler (OYUNLAR) Şehir Kariyer ┘
 *
 * Neden böyle: v3 tek uzun listeydi (5 kategori + kaynak şeridi + sıralama +
 * görev bölümü); kullanıcı "çok aşağı inmek ve dikkatle takip etmek
 * gerekiyor" dedi. Şimdi bir kategori bir seferde görünür, sıralamalar ve
 * kariyer alt menüden açılan pencerelerdedir, yıldız kaynakları ⚙ → "Yıldız
 * nasıl kazanılır?" penceresindedir.
 *
 * MANTIK — her şey Kulüp Şehri için oynanır (değişmedi): oyunlar doğrudan
 * YILDIZ verir; XP yalnız saha ve görevlerden gelir, haftalık birikir ve
 * şehirde yıldıza döner (10 XP = 1 yıldız). Her oyun kendi ANA SAYFASINA
 * açılır (sözleşme §6): bölümlüler /lig-yolu/<oyun>, sonsuz ve bilgi
 * oyunları /oyun/<oyun>. Hiçbir oyun ötekinden büyük değildir; vitrin yalnız
 * günlük ve çevrimiçi MODLARI öne çıkarır.
 *
 * VERİ: rekorlar hesabın oyun kaydından (lib/puzzle/saves `bests`) ve
 * sunucudan (/api/arena/me); şehir /api/puzzle/city; bulmaca seviyesi ve
 * canları /api/puzzle/me. Misafir oynayabilir; şehir ve bulmacalar girişte.
 *
 * GÜN ANAHTARI: Günün Testi'nin sonucu `app/gunun.tsx` ile AYNI anahtarla okunur.
 */

import { istanbulToday } from "@/lib/leaderboard";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DailyRewardSheet } from "@/components/city/DailyReward";
import { XpTransferBanner } from "@/components/city/XpTransferBanner";
import { HomeModal, ModalRow } from "@/components/gamehome/GameHomeKit";
import { SettingsSheet } from "@/components/gamehome/HomeSheets";
import { ChestPickSheet, PenaltySheet, WheelSheet, useRewards } from "@/components/gamehome/Rewards";
import { HubBackdrop } from "@/components/gamehub/HubBackdrop";
import { CategoryTabs, CityStrip, FeatureDeck, GameText, GameTile, HubNav, HubTopBar, RewardBubble, Rise, type Feature, type TabDef, type TileMeta } from "@/components/gamehub/HubKit";
import { OfflinePill, requestOfflineFlush } from "@/components/offline/OfflineSync";
import { Touchable } from "@/components/ui";
import { getMyArenaSummary, type ArenaGame } from "@/lib/api/arena";
import { GH } from "@/lib/game/gameHomePalette";
import { HUB } from "@/lib/game/hubPalette";
import { cityKeys, getCity, type LifeGameKey } from "@/lib/puzzle/api";
import { puzzleGame } from "@/lib/puzzle/registry";
import { useGameSave } from "@/lib/puzzle/saves";
import type { PuzzleGameKey } from "@/lib/puzzle/types";
import { usePuzzleMe } from "@/lib/puzzle/usePuzzle";
import { useAuth } from "@/providers/AuthProvider";
import { fonts, layout, radius, space, textScale, type } from "@/theme";

const fmt = (n: number) => n.toLocaleString("tr-TR");
const short = (n: number) => (n < 10_000 ? fmt(n) : `${(Math.floor(n / 100) / 10).toLocaleString("tr-TR")}B`);
/** Bilgi + arcade oyunlarının günlük şehir yıldızı tavanı (sunucu ARENA_STARS_PER_DAY). */
const ARENA_DAILY_CAP = 30;
const TAB_KEY = "elitlig.hub.tab.v1";
const P = HUB.park;

/* ═══════════════════════ OYUN KATALOĞU (saf veri) ═══════════════════════ */

type Category = "puzzle" | "arcade" | "quiz" | "league" | "online";

interface GameRow {
  key: string;
  category: Category;
  title: string;
  blurb: string;
  icon: keyof typeof Ionicons.glyphMap;
  /** Skor oyunu (rekor + skora göre yıldız). */
  arena?: ArenaGame;
  /** Seviyeli bulmaca (seviye + yıldız + oyuna özel can). */
  puzzle?: PuzzleGameKey;
  route: string;
  /** Giriş gerektirir mi (sunucu ilerlemesi). */
  auth?: boolean;
  /** Her tur 1 can (sonsuz + bilgi oyunları, sözleşme §4). */
  lives?: boolean;
  /** Arkadaşla online düellosu var (karoda "DÜELLO" rozeti, /duello). */
  duel?: boolean;
  /** Karo rengi başka bir oyundan (Online sekmesindeki kopyalar). */
  colorKey?: string;
}

/** Bölümlü arcade (Penaltı · Kadro · Savunma): Lig Yolu modülü kayıtlıysa ana sayfası /lig-yolu/<oyun>. */
const levelRoute = (key: "penalti" | "kadro" | "savunma") => (puzzleGame(key) ? `/lig-yolu/${key}` : `/${key}`);

const GAMES: GameRow[] = [
  // BULMACALAR — bölüm başına 1–3 yıldız
  { key: "uclu", category: "puzzle", title: "Elit Üçlü", blurb: "Kaydır, üçle, patlat: sahayı temizle", icon: "football", puzzle: "uclu", route: "/lig-yolu/uclu", auth: true },
  { key: "ucle", category: "puzzle", title: "Üçle Kazan", blurb: "Karoları rafa topla, üçlüyü patlat", icon: "layers", puzzle: "ucle", route: "/lig-yolu/ucle", auth: true },
  { key: "soyunma", category: "puzzle", title: "Soyunma Odası", blurb: "Formaları takım takım dolaplara diz", icon: "shirt", puzzle: "soyunma", route: "/lig-yolu/soyunma", auth: true },
  { key: "kantin", category: "puzzle", title: "Kantin", blurb: "Taraftarın siparişini doğru sırayla hazırla", icon: "fast-food", puzzle: "kantin", route: "/lig-yolu/kantin", auth: true },
  { key: "kariyer", category: "puzzle", title: "Kariyer Yolu", blurb: "Mahalle sahasından yıldızlığa: şut, pas, çalım", icon: "trending-up", puzzle: "kariyer", route: "/lig-yolu/kariyer", auth: true },
  // ARCADE — bölümlü (1–3 yıldız) ve sonsuz (rekor yıldızı)
  { key: "penalti", category: "arcade", title: "Penaltı", blurb: "Bölüm bölüm seri penaltı: ligin kulüplerini geç", icon: "golf", puzzle: "penalti", route: levelRoute("penalti"), auth: true, duel: true },
  { key: "kadro", category: "arcade", title: "Kadro Koşusu", blurb: "Kapılardan geç, kadronu büyüt, golü at", icon: "people", puzzle: "kadro", route: levelRoute("kadro"), auth: true },
  { key: "savunma", category: "arcade", title: "Savunma Hattı", blurb: "Oyuncularını diz, hücumu durdur, kaleni koru", icon: "shield", puzzle: "savunma", route: levelRoute("savunma"), auth: true },
  { key: "slalom", category: "arcade", title: "Slalom", blurb: "Sokakta top sür: zıpla, kay, şerit değiştir", icon: "flag", arena: "slalom", route: "/oyun/slalom", lives: true },
  { key: "sektir", category: "arcade", title: "Top Sektir", blurb: "Dokun, topu sektir, barajın arasından geçir", icon: "football-outline", arena: "sektir", route: "/oyun/sektir", lives: true },
  { key: "eliteleague", category: "arcade", title: "ELITELEAGUE", blurb: "Kendi takımın, kendi kadron: maç, sezon ve davet koduyla arkadaşınla", icon: "trophy", route: "/eliteleague" },
  // BİLGİ YARIŞMALARI — rekor yıldızı (Günün Testi: doğru sayısına göre)
  { key: "gunun", category: "quiz", title: "Günün Testi", blurb: "Herkese aynı 10 soru, günde bir kez", icon: "calendar", arena: "gunun", route: "/oyun/gunun" },
  { key: "kimbu", category: "quiz", title: "Kim Bu?", blurb: "İpuçlarından gizemli oyuncuyu bul", icon: "search", arena: "kimbu", route: "/oyun/kimbu", lives: true },
  { key: "seri", category: "quiz", title: "Gol Düellosu", blurb: "İki oyuncudan hangisi daha çok gol attı?", icon: "flame", arena: "seri", route: "/oyun/seri", lives: true },
  { key: "tahmin", category: "quiz", title: "Kim Kazandı?", blurb: "Oynanmış maçların sonucunu bil: 1 · X · 2", icon: "stats-chart", arena: "tahmin", route: "/oyun/tahmin", lives: true },
  // LİG YARIŞMALARI — gerçek maçlarla, haftalık tavanlı yıldız
  { key: "fantezi", category: "league", title: "Fantezi", blurb: "Liginin oyuncularıyla haftalık 5 kişilik kadro", icon: "people-circle", route: "/fantezi" },
  { key: "tahminLigi", category: "league", title: "Tahmin Ligi", blurb: "Liginin gelecek maçlarına skor tahmini", icon: "podium", route: "/tahmin-ligi" },
  { key: "finalTahmin", category: "league", title: "Final Kuponu", blurb: "Ankara finali için 4–6 tahminlik kupon kur, görsel olarak paylaş", icon: "ticket", route: "/final-tahmin" },
  { key: "kulupArenasi", category: "league", title: "Kulüp Arenası", blurb: "Takımların haftalık arena yarışı ve derbi", icon: "shield-half", route: "/kulup-arenasi" },
  // ONLINE — arkadaşla gerçek zamanlı oynanan modlar (oyunlar kendi sekmelerinde de durur)
  { key: "penaltiOnline", category: "online", title: "Penaltı", blurb: "Arkadaşını çağır: sırayla sen at, o kurtarsın", icon: "football", route: "/duello", auth: true, colorKey: "penalti" },
  { key: "eliteleagueOnline", category: "online", title: "ELITELEAGUE", blurb: "Davet koduyla arkadaşınla 7'ye 7 maç", icon: "trophy", route: "/eliteleague", colorKey: "eliteleague" },
];

const CATEGORIES: { key: Category; label: string; icon: keyof typeof Ionicons.glyphMap; hint: string }[] = [
  { key: "puzzle", label: "Bulmaca", icon: "extension-puzzle", hint: "Her bölüm 1–3 yıldız · oyun başına 5 can" },
  { key: "arcade", label: "Arcade", icon: "game-controller", hint: "Bölüm bölüm ilerle ya da rekorunu kır" },
  { key: "quiz", label: "Bilgi", icon: "bulb", hint: "Rekorunu kır: yeni eşik = yeni yıldız" },
  { key: "league", label: "Lig", icon: "trophy", hint: "Gerçek maçlarla puan · haftalık yıldız" },
  { key: "online", label: "Online", icon: "globe", hint: "Arkadaşınla gerçek zamanlı oyna" },
];

/** Lig yarışmalarının karo satırı. */
const LEAGUE_LINE: Record<string, string> = {
  fantezi: "Haftalık kadro",
  tahminLigi: "Skor tahmini",
  kulupArenasi: "Haftalık yarış",
  finalTahmin: "Kupon kur, paylaş",
  eliteleague: "Sezon ve kupa",
  penaltiOnline: "Arkadaşınla düello",
  eliteleagueOnline: "Davet koduyla maç",
};

/** Rekoru gösterilen oyunlar (kişisel rekor: hesabın oyun kaydı `bests`, oyun adıyla). */
const ARENA_GAMES: ArenaGame[] = ["seri", "sektir", "kimbu", "slalom", "gunun", "penalti", "tahmin", "savunma", "kadro"];
const dailyResultKey = (day: string) => `elitlig.gunun.${day}.v1`;

function parseDaily(raw: string | null): { correct: number; total: number } | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { correct?: unknown; total?: unknown };
    const correct = Number(v.correct);
    const total = Number(v.total);
    return Number.isFinite(correct) && Number.isFinite(total) && total > 0 ? { correct, total } : null;
  } catch {
    return null;
  }
}

/* ═══════════════════════ EKRAN ═══════════════════════ */

type Sheet = null | "boards" | "career" | "stars" | "settings" | "gift" | "wheel" | "chest" | "penalty";

export default function OyunlarScreen() {
  const router = useRouter();
  const auth = useAuth();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const queryClient = useQueryClient();
  const signedIn = Boolean(auth.user);
  const scroll = useRef<ScrollView>(null);

  const cityQuery = useQuery({ queryKey: cityKeys.me(), queryFn: getCity, enabled: signedIn, staleTime: 60_000, retry: false });
  const city = cityQuery.data?.city;
  const puzzle = usePuzzleMe();
  const me = puzzle.data;
  const rewards = useRewards();
  const summary = useQuery({ queryKey: ["arena", "me", "summary"], queryFn: getMyArenaSummary, enabled: signedIn, staleTime: 60_000, retry: false });

  // Günün Testi ile aynı gün anahtarı (İstanbul takvimi; bkz. app/gunun.tsx).
  const today = useMemo(() => istanbulToday(), []);
  const bests = useGameSave("bests");
  const [daily, setDaily] = useState<{ correct: number; total: number } | null>(null);
  const loadLocal = useCallback(async () => {
    const raw = await AsyncStorage.getItem(dailyResultKey(today)).catch(() => null);
    setDaily(parseDaily(raw));
  }, [today]);
  useFocusEffect(
    useCallback(() => {
      void loadLocal();
      // Oyun merkezine girince bekleyen çevrimdışı sonuçlar gönderilir (sözleşme §7).
      requestOfflineFlush();
    }, [loadLocal]),
  );

  // Son seçilen kategori hatırlanır; ilk açılışta girişliye Bulmaca, misafire Bilgi.
  const [tab, setTab] = useState<Category>(signedIn ? "puzzle" : "quiz");
  useEffect(() => {
    void AsyncStorage.getItem(TAB_KEY)
      .then((v) => {
        if (v && CATEGORIES.some((c) => c.key === v)) setTab(v as Category);
      })
      .catch(() => undefined);
  }, []);
  const pickTab = useCallback((k: Category) => {
    setTab(k);
    void AsyncStorage.setItem(TAB_KEY, k).catch(() => undefined);
  }, []);

  const bestOf = (game: ArenaGame): number | null => {
    const device = ((bests.data ?? {}) as Partial<Record<ArenaGame, number>>)[game] ?? null;
    const server = summary.data?.games?.[game]?.best ?? null;
    if (device == null) return server;
    return server == null ? device : Math.max(device, server);
  };

  // Bu haftanın özeti (sunucu): en iyi sıra, oynanan oyun, haftalık puan toplamı.
  const week = useMemo(() => {
    const games = summary.data?.games ?? {};
    let bestRank: number | null = null;
    let total = 0;
    let played = 0;
    for (const g of ARENA_GAMES) {
      const s = games[g];
      if (!s?.weekBest) continue;
      played += 1;
      total += s.weekBest;
      if (s.weekRank != null && (bestRank == null || s.weekRank < bestRank)) bestRank = s.weekRank;
    }
    return { bestRank, total, played };
  }, [summary.data]);

  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["arena", "me"] }),
      queryClient.invalidateQueries({ queryKey: cityKeys.me() }),
      puzzle.refetch(),
      loadLocal(),
    ]).catch(() => undefined);
    setRefreshing(false);
  }, [loadLocal, puzzle, queryClient]);

  const go = useCallback((route: string, needsAuth?: boolean) => router.push((needsAuth && !signedIn ? "/giris" : route) as never), [router, signedIn]);
  const [sheet, setSheet] = useState<Sheet>(null);
  const close = useCallback(() => setSheet(null), []);
  const goFromSheet = useCallback(
    (route: string, needsAuth?: boolean) => {
      setSheet(null);
      go(route, needsAuth);
    },
    [go],
  );

  const metaOf = (g: GameRow): TileMeta => {
    if (g.category === "online") return { line: LEAGUE_LINE[g.key] ?? "Arkadaşınla oyna", stars: null, flag: "ONLINE" };
    if (g.puzzle) {
      const p = me?.games[g.puzzle];
      const lives = me?.profile.lives_by_game?.[g.puzzle]?.lives ?? null;
      if (!signedIn) return { line: "Giriş yap, başla", stars: null, flag: g.duel ? "DÜELLO" : null };
      return { line: `${(p?.level ?? 0) + 1}. bölüm`, stars: p?.total_stars ?? 0, lives: lives != null && lives < 5 ? lives : null, flag: g.duel ? "DÜELLO" : null };
    }
    if (g.arena) {
      const stars = signedIn ? city?.stars.arena_by_game?.[g.arena] ?? 0 : null;
      if (g.key === "gunun") {
        return daily ? { line: `Bugün ${daily.correct}/${daily.total}`, stars } : { line: "10 soru hazır", stars, flag: "BUGÜN", hot: true };
      }
      const best = bestOf(g.arena);
      const lives = g.lives && signedIn ? me?.profile.lives_by_game?.[g.arena as LifeGameKey]?.lives ?? null : null;
      return { line: best != null ? `Rekor ${short(best)}` : "İlk rekorunu kur", stars, lives: lives != null && lives < 5 ? lives : null };
    }
    const tribun = city?.stars.tribun_detail;
    if (tribun && g.key === "fantezi") return { line: `Hafta +${tribun.week.fantasy}/${tribun.week.cap_fantasy}`, stars: tribun.fantasy };
    if (tribun && g.key === "tahminLigi") return { line: `Hafta +${tribun.week.predictions}/${tribun.week.cap_predictions}`, stars: tribun.predictions };
    return { line: LEAGUE_LINE[g.key] ?? "Puanına göre yıldız", stars: null };
  };

  /* Ölçüler: içerik en çok 520 geniş; karolar 3 sütun. */
  const cw = Math.min(width, 520) - layout.screenPadding * 2;
  const gap = space.md;
  const tileW = Math.floor((cw - gap * 2) / 3);
  const navH = 74 + Math.max(insets.bottom, space.sm);

  /* Kulüp Şehri şeridi */
  const next = city?.next_tier ?? null;
  const prog = city ? (next ? (city.dev - city.tier.min) / Math.max(1, next.min - city.tier.min) : 1) : 0;
  const cityLine = !signedIn
    ? "Giriş yap, şehrini kur"
    : city
      ? next
        ? `${fmt(city.dev)} / ${fmt(next.min)} · ${next.title}`
        : "Zirvedesin: Avrupa devi!"
      : "Yükleniyor…";

  /* Vitrin: yalnız günlük ve çevrimiçi modlar */
  const features: Feature[] = [
    {
      key: "gunun",
      tag: daily ? "BUGÜN ÇÖZÜLDÜ" : "GÜNÜN TESTİ",
      title: "Günün Testi",
      sub: daily ? `Bugün ${daily.correct}/${daily.total} doğru · yarın yeni 10 soru` : "Herkese aynı 10 soru · en çok 5 yıldız",
      icon: "calendar",
      colors: P.feature.gunun,
      cta: daily ? "SONUCUM" : "OYNA",
      onPress: () => go("/oyun/gunun"),
    },
    {
      key: "duel",
      tag: "YENİ · ONLINE",
      title: "Penaltı Düellosu",
      sub: "Arkadaşını çağır: sırayla sen at, o kurtarsın",
      icon: "people",
      colors: P.feature.duel,
      cta: signedIn ? "DÜELLO" : "GİRİŞ YAP",
      onPress: () => go("/duello", true),
    },
    {
      key: "eliteleague",
      tag: "TAKIMINLA OYNA",
      title: "ELITELEAGUE",
      sub: "Ligin gerçek takımlarıyla 7'ye 7 maç, sezon ve kupa",
      icon: "trophy",
      colors: P.feature.eliteleague,
      cta: "OYNA",
      onPress: () => go("/eliteleague"),
    },
  ];

  /* Günlük ödüller (rozet YALNIZ alınabilir ödülde) */
  const dailyReady = Boolean(signedIn && me?.profile.daily?.available);
  const rewardItems: { key: Sheet & string; icon: keyof typeof Ionicons.glyphMap; ink: string; label: string; ready: boolean }[] = [
    { key: "gift", icon: "gift", ink: P.reward.gift, label: "Hediye", ready: dailyReady },
    { key: "wheel", icon: "aperture", ink: P.reward.wheel, label: "Çark", ready: Boolean(rewards?.wheel.free) },
    { key: "chest", icon: "cube", ink: P.reward.chest, label: "Sandık", ready: Boolean(rewards?.chest.available) },
    { key: "penalty", icon: "football", ink: P.reward.penalty, label: "Penaltı", ready: Boolean(rewards?.penalty.available) },
  ];
  const rewardSize = width < 360 ? 48 : 54;

  const tabs: TabDef<Category>[] = CATEGORIES.map((c) => ({ key: c.key, label: c.label, icon: c.icon, count: GAMES.filter((g) => g.category === c.key).length }));
  const cat = CATEGORIES.find((c) => c.key === tab) ?? CATEGORIES[0];
  const shown = GAMES.filter((g) => g.category === tab);

  return (
    <View style={styles.screen}>
      <HubBackdrop />

      <ScrollView
        ref={scroll}
        style={StyleSheet.absoluteFill}
        contentContainerStyle={[styles.content, { width: cw + layout.screenPadding * 2, paddingTop: insets.top + space.sm, paddingBottom: navH + space.xl }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={HUB.white} />}
      >
        <HubTopBar
          onBack={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/menu"))}
          coins={signedIn && me ? me.profile.coins : null}
          onCoins={signedIn ? () => router.push("/kulup-sehri") : undefined}
          stars={city ? city.stars.available : null}
          onStars={signedIn ? () => router.push("/kulup-sehri") : undefined}
          onSettings={() => setSheet("settings")}
        />
        <OfflinePill />

        <Rise index={0}>
          <CityStrip title={city ? city.tier.title : "Kendi şehrini kur"} progress={prog} progressText={cityLine} claim={city?.xp.claimable_stars ?? 0} signedIn={signedIn} onOpen={() => go("/kulup-sehri", true)} width={cw} />
        </Rise>
        {city ? <XpTransferBanner transfer={city.xp.transfer} perStar={city.xp.per_star} /> : null}

        {signedIn ? (
          <Rise index={1} style={styles.rewards}>
            {rewardItems.map((it, i) => (
              <RewardBubble key={it.key} icon={it.icon} ink={it.ink} label={it.label} ready={it.ready} size={rewardSize} delay={i * 220} onPress={() => setSheet(it.key)} />
            ))}
          </Rise>
        ) : null}

        <Rise index={2}>
          <FeatureDeck items={features} width={cw} />
        </Rise>

        <Rise index={3} style={styles.games}>
          <CategoryTabs tabs={tabs} value={tab} onChange={pickTab} />
          <View style={styles.hint}>
            <Text style={styles.hintText} numberOfLines={1} {...textScale.badge}>
              {cat.hint}
            </Text>
          </View>
          <View style={[styles.grid, { gap }]}>
            {shown.map((g) => {
              const meta = metaOf(g);
              return (
                <GameTile
                  key={g.key}
                  title={g.title}
                  icon={g.icon}
                  colors={HUB.game[g.colorKey ?? g.key] ?? HUB.game.uclu}
                  meta={meta}
                  width={tileW}
                  onPress={() => go(g.route, g.auth)}
                  onFlag={g.duel && g.category !== "online" ? () => go("/duello", true) : undefined}
                  accessibilityLabel={`${g.title}. ${g.blurb}. ${meta.line}`}
                />
              );
            })}
          </View>
        </Rise>
      </ScrollView>

      <HubNav
        bottomInset={insets.bottom}
        left={[
          { key: "boards", label: "Sıralama", icon: "trophy", onPress: () => setSheet("boards") },
          { key: "quests", label: "Görevler", icon: "flag", onPress: () => go("/gorevler", true) },
        ]}
        center={{ key: "games", label: "Oyunlar", icon: "game-controller", onPress: () => scroll.current?.scrollTo({ y: 0, animated: true }) }}
        right={[
          { key: "city", label: "Şehir", icon: "business", onPress: () => go("/kulup-sehri", true), badge: (city?.xp.claimable_stars ?? 0) > 0 },
          { key: "career", label: "Kariyer", icon: "ribbon", onPress: () => setSheet("career") },
        ]}
      />

      {/* ── Pencereler ── */}
      <HomeModal visible={sheet === "boards"} onClose={close} top="OYUN MERKEZİ" title="Sıralamalar">
        {signedIn ? (
          <View style={styles.weekRow}>
            <WeekStat value={week.bestRank != null ? `${week.bestRank}.` : "–"} label="en iyi sıran" />
            <WeekStat value={week.total ? short(week.total) : "–"} label="haftalık puan" />
            <WeekStat value={String(week.played)} label="oyunda skor" />
          </View>
        ) : null}
        <SheetLink icon="trophy" tint={GH.side.board[1]} title="Rekor tablosu" sub="Bütün oyunlar · haftalık ve tüm zamanlar" onPress={() => goFromSheet("/siralama")} />
        <SheetLink icon="business" tint={GH.side.city[1]} title="Şehir sıralaması" sub="Kulüp Şehri gelişim puanı" onPress={() => goFromSheet("/kulup-sehri-siralama", true)} />
        <SheetLink icon="extension-puzzle" tint={GH.side.shop[1]} title="Bulmaca sıralaması" sub="Toplam yıldız" onPress={() => goFromSheet("/lig-yolu/siralama", true)} />
        <SheetLink icon="flash" tint={GH.side.streak[1]} title="XP sıralaması" sub="Oyuncu ve takım" onPress={() => goFromSheet("/saha-siralamasi")} />
      </HomeModal>

      <HomeModal visible={sheet === "career"} onClose={close} top="SAHA + GÖREV XP'Sİ" title="Kariyer ve özetler">
        <SheetLink icon="ribbon" tint={GH.side.rules[1]} title="Elit Kariyer" sub="Seviye, Elit Kart ve rozetler" onPress={() => goFromSheet("/kariyer")} />
        <SheetLink icon="flag" tint={GH.side.streak[1]} title="Haftalık görevler" sub="Oyun, şehir ve saha görevleriyle XP" onPress={() => goFromSheet("/gorevler", true)} />
        <SheetLink icon="gift" tint={GH.side.gift[1]} title="2026 Özetim" sub="Yılının hikâyesi · paylaş" onPress={() => goFromSheet("/yilin-ozeti")} />
        <SheetLink icon="sparkles" tint={GH.side.spin[1]} title="Sezon Özeti" sub="Sezonunun paylaşılabilir hikâyesi" onPress={() => goFromSheet("/sezon-ozeti")} />
      </HomeModal>

      <HomeModal visible={sheet === "stars"} onClose={close} top="KULÜP ŞEHRİ" title="Yıldız nasıl kazanılır?">
        <ModalRow icon="extension-puzzle" tint={GH.side.shop[1]} title="Bölümler" sub="Bulmaca ve bölümlü arcade: bölüm başına 1–3 yıldız + bölüm primi" />
        <ModalRow icon="game-controller" tint={GH.side.streak[1]} title="Rekor yıldızı" sub={city ? `Rekorunu geçince yeni eşiklerin yıldızı · bugün +${city.stars.arena_today ?? 0}/${ARENA_DAILY_CAP}` : "Rekorunu geçince yeni eşiklerin yıldızı (günlük tavanlı)"} />
        <ModalRow
          icon="football"
          tint={GH.side.city[1]}
          title="Maç"
          sub={city?.stars.match_detail ? `Maç başı 25+ yıldız · bu hafta ${city.stars.match_detail.week.matches}/${city.stars.match_detail.week.cap_matches} maç` : "Maç başı 25+ yıldız (haftada 2 maç)"}
        />
        <ModalRow icon="podium" tint={GH.side.board[1]} title="Lig oyunları" sub="Tahmin Ligi ve Fantezi puanı (haftalık tavanlı)" />
        <ModalRow icon="flash" tint={GH.side.rules[1]} title="Saha · Görev" sub="Haftalık XP birikir, şehirde yıldıza döner: 10 XP = 1 yıldız" />
      </HomeModal>

      <SettingsSheet visible={sheet === "settings"} onClose={close} onRules={() => setSheet("stars")} onBoard={() => setSheet("boards")} />
      {signedIn ? <DailyRewardSheet visible={sheet === "gift"} onClose={close} /> : null}
      <WheelSheet visible={sheet === "wheel"} onClose={close} game={null} />
      <ChestPickSheet visible={sheet === "chest"} onClose={close} game={null} />
      <PenaltySheet visible={sheet === "penalty"} onClose={close} game={null} />
    </View>
  );
}

/* ═══════════════════════ PARÇALAR ═══════════════════════ */

function WeekStat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.weekStat}>
      <GameText size={20} ink={GH.cardInk}>
        {value}
      </GameText>
      <Text style={styles.weekLabel} numberOfLines={1} {...textScale.badge}>
        {label}
      </Text>
    </View>
  );
}

function SheetLink({ icon, tint, title, sub, onPress }: { icon: keyof typeof Ionicons.glyphMap; tint: string; title: string; sub: string; onPress: () => void }) {
  return (
    <Touchable onPress={onPress} haptic="selection" feedback="card" accessibilityRole="button" accessibilityLabel={`${title}. ${sub}`}>
      <ModalRow icon={icon} tint={tint} title={title} sub={sub} right={<Ionicons name="chevron-forward" size={20} color={GH.cardSoft} />} />
    </Touchable>
  );
}

/* ═══════════════════════ STİLLER ═══════════════════════ */

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: P.sky[1] },
  content: { alignSelf: "center", paddingHorizontal: layout.screenPadding, gap: space.md },
  rewards: { flexDirection: "row", justifyContent: "space-around", alignItems: "flex-start" },
  games: { gap: space.sm },
  hint: { alignSelf: "center", paddingHorizontal: space.md, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: P.glassDeep },
  hintText: { ...type.labelXs, fontFamily: fonts.bold, color: HUB.white },
  grid: { flexDirection: "row", flexWrap: "wrap" },

  weekRow: { flexDirection: "row", gap: space.sm },
  weekStat: { flex: 1, alignItems: "center", paddingVertical: space.sm, borderRadius: radius.lg, backgroundColor: GH.panel },
  weekLabel: { ...type.micro, color: GH.cardSoft },
});
