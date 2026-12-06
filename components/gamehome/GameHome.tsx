/**
 * OYUN ANA SAYFASI — her oyunun evi (sözleşme §6). 2026-12 v10 "OYUN EVİ".
 *
 *   ┌ ‹            [♥ 4] [● 3.650 ★ 240] ⚙ ┐   üst şerit
 *   │ [ Lig basamağı · Oyun adı · ilerleme ]│   başlık kartı (bölümlü)
 *   │ (🎁)AL!                    (★▣)16/40 │   yan sütunlar: solda günlük
 *   │ (🎡)BEDAVA                 (🏆)      │   ödüller (durum hapı, rozet,
 *   │ (▣)AÇ!     harita / sahne  (🪙)      │   kıpırdama, geri sayım), sağda
 *   │ (⚽)5sa 12dk               (▦)       │   yıldız sandığı ve araçlar
 *   └ [        Bölüm 24              ▶ ]   ┘   tek odak: OYNA
 *
 * v9'a kadar ödüller OYNA'nın üstünde yan yana bir şeritteydi; kullanıcı
 * "menü gibi, oyun gibi durmuyor" dedi. v10'da popüler mobil oyunlardaki
 * gibi iki yan sütunda (components/gamehome/SideRail). Harita düğümleri ve
 * sahne `side` kadar kenardan uzak durur. Can kapısı burada: canı biten
 * oyuncu OYNA'ya basınca can penceresi açılır.
 */

import type Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DailyRewardSheet } from "@/components/city/DailyReward";
import { OfflinePill, requestOfflineFlush } from "@/components/offline/OfflineSync";
import { WP } from "@/lib/game/worldPalette";
import type { LifeGameKey, PuzzleStreak } from "@/lib/puzzle/api";
import { useGameLives } from "@/lib/puzzle/useGameLives";
import { usePuzzleMe } from "@/lib/puzzle/usePuzzle";
import { useAuth } from "@/providers/AuthProvider";
import { layout, space } from "@/theme";

import { GameHeader, fmtShort, HomeTopBar, PlayButton, type Difficulty } from "./GameHomeKit";
import { AdOffersSheet, LivesSheet, MoreSheet, RulesSheet, SettingsSheet, StreakSheet } from "./HomeSheets";
import { SideColumn, sideButtonHeight, useResetCountdown, type SideItem } from "./SideRail";
import { ChestPickSheet, PenaltySheet, StarChestSheet, WheelSheet, useRewards, useStarChestOpened } from "./Rewards";

const TOP = { x: 0.5, y: 0 } as const;
const BOTTOM = { x: 0.5, y: 1 } as const;

/** "Diğer" penceresine oyunun eklediği satır. */
export interface HomeSide {
  key: string;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  sub?: string | null;
  onPress: () => void;
}

/** Ekran ölçüleri: üst/alt şerit ve yan rafların kapladığı genişlik. */
export interface HomeInsets {
  top: number;
  bottom: number;
  /** Bir yan rafın sol/sağ kenardan kapladığı genişlik (harita düğümleri bunun içine girmez). */
  side: number;
}

export interface GameHomeProps {
  title: string;
  /** Can kapısı ve can hapı için oyun (Günün Testi: null → can yok). */
  livesGame: LifeGameKey | null;
  background: React.ReactNode;
  /** Etkinlik şeridi yerine özel içerik (yoksa `starChest` şeridi). */
  eventBar?: React.ReactNode;
  /** Yıldız sandığı ilerlemesi (bölümlü oyunlar): şerit + açılış animasyonu. */
  starChest?: { progress: number; every: number; opened: number } | null;
  /** OYNA'nın hemen üstünde (sonsuz oyunlarda bilgi kartları). */
  abovePlay?: React.ReactNode;
  play: { title: string; sub?: string | null; difficulty?: Difficulty; onPress: () => void; busy?: boolean; disabled?: boolean; accessibilityLabel?: string };
  rules: string[];
  starLine: string;
  onBoard: () => void;
  /** Güçlendirici mağazası (bölümlü oyunlar); yoksa düğme yok. */
  onShop?: () => void;
  /** Oyun anahtarı (renk). Yoksa `livesGame`. */
  game?: string | null;
  /** Bölümlü oyunların başlık kartı üst satırı (lig basamağı); verilirse yıldız sandığı şeridi yerine başlık kartı çizilir. */
  headline?: string | null;
  /** Başlık kartında yıldız sandığı yoksa gösterilecek ilerleme (lig basamağında bölüm). */
  tierProgress?: { value: number; max: number } | null;
  /** Üst şeritte oyun adı (dar şeritte sığmadığı için varsayılan kapalı; harita oyunun adını OYNA altyazısında taşır). */
  hudTitle?: boolean;
  /** Bölümlü oyunlarda seri (taçlar + pencere). */
  streak?: PuzzleStreak | null;
  /** Ücretsiz güçlendirici reklamı gösterilsin mi (bölümlü). */
  adBoosters?: boolean;
  /** "Diğer" penceresine ek satırlar. */
  extraRight?: HomeSide[];
  /** Şerit ve raf ölçüleri (haritanın kaydırma boşluğu, sahnenin yerleşimi). */
  onInsets?: (top: number, bottom: number, side: number) => void;
}

export function GameHome({ title, livesGame, background, eventBar, starChest, abovePlay, play, rules, starLine, onBoard, onShop, streak, adBoosters, extraRight, onInsets, game: colorKey, hudTitle = false, headline, tierProgress }: GameHomeProps) {
  const router = useRouter();
  const auth = useAuth();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const me = usePuzzleMe().data;
  const lives = useGameLives(livesGame);
  const rewards = useRewards();
  const [sheet, setSheet] = useState<null | "lives" | "settings" | "rules" | "ads" | "wheel" | "chest" | "penalty" | "gift" | "streak" | "more" | "star">(null);
  const [bars, setBars] = useState({ top: 120, bottom: 110 });
  // Ölçüler ref'te de tutulur: iki onLayout aynı karede gelince eski değer okunmasın.
  const sizes = useRef({ top: 0, bottom: 0, side: 0 });

  // Oyun ana sayfasına girince bekleyen çevrimdışı sonuçlar gönderilir.
  useFocusEffect(
    useCallback(() => {
      requestOfflineFlush();
    }, []),
  );

  const chestOpened = useStarChestOpened(starChest?.opened);
  const gated = Boolean(livesGame && lives.tracked && lives.lives < 1);
  const onPlay = useCallback(() => {
    if (gated) setSheet("lives");
    else play.onPress();
  }, [gated, play]);

  const back = useCallback(() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/oyunlar")), [router]);
  const stars = me ? me.city?.stars.available ?? me.profile.stadium?.available ?? null : null;
  const signedIn = Boolean(auth.user);
  const dailyReady = Boolean(signedIn && me?.profile.daily?.available);
  const game = livesGame;

  // Yan sütunlar: solda günlük ödüller, sağda yıldız sandığı + araçlar.
  const timer = useResetCountdown(signedIn);
  const wait = signedIn ? timer : null;
  const left: SideItem[] = [
    { key: "gift", art: "gift", label: "Hediye", onPress: () => setSheet("gift"), ready: dailyReady, status: dailyReady ? "AL!" : wait ?? "Hediye" },
    { key: "wheel", art: "wheel", label: "Çark", onPress: () => setSheet("wheel"), ready: Boolean(rewards?.wheel.free), status: rewards?.wheel.free ? "BEDAVA" : wait ?? "Çark" },
    { key: "chest", art: "chest", label: "Sandık", onPress: () => setSheet("chest"), ready: Boolean(rewards?.chest.available), status: rewards?.chest.available ? "AÇ!" : wait ?? "Sandık" },
    { key: "penalty", art: "penalty", label: "Penaltı", onPress: () => setSheet("penalty"), ready: Boolean(rewards?.penalty.available), status: rewards?.penalty.available ? "ŞUT!" : wait ?? "Penaltı" },
  ];
  const chestFull = starChest ? starChest.progress >= starChest.every : false;
  const right: SideItem[] = [
    ...(starChest
      ? [{
          key: "star",
          art: "starChest" as const,
          label: "Yıldız sandığı",
          onPress: () => setSheet("star"),
          ready: chestFull,
          status: chestFull ? "AÇ!" : `${fmtShort(Math.min(starChest.progress, starChest.every))}/${fmtShort(starChest.every)}`,
          progress: starChest.progress / Math.max(1, starChest.every),
        }]
      : []),
    { key: "board", art: "board", label: "Sıralama", onPress: onBoard, status: "Sıralama" },
    ...(onShop ? [{ key: "shop", art: "shop" as const, label: "Mağaza", onPress: onShop, status: "Mağaza" }] : []),
    { key: "more", art: "more", label: "Diğer", onPress: () => setSheet("more"), status: "Diğer" },
  ];
  // Sütunlar üst ve alt şerit arasına sığacak kadar küçülür.
  const rows = Math.max(left.length, right.length);
  const room = height - bars.top - bars.bottom - space.md * 2;
  let side = width < 360 ? 46 : 56;
  while (side > 40 && sideButtonHeight(side) * rows + 10 * (rows - 1) > room) side -= 2;
  const sideW = side + 14 + space.sm;
  const report = useCallback(() => {
    const s = sizes.current;
    onInsets?.(s.top, s.bottom, sideW);
    setBars((cur) => (Math.abs(cur.top - s.top) < 2 && Math.abs(cur.bottom - s.bottom) < 2 ? cur : { top: s.top, bottom: s.bottom }));
  }, [onInsets, sideW]);
  useEffect(() => {
    report();
  }, [report]);

  return (
    <View style={styles.screen}>
      <View style={StyleSheet.absoluteFill}>{background}</View>

      {/* Üst şerit */}
      <View
        style={styles.top}
        pointerEvents="box-none"
        onLayout={(e) => {
          sizes.current.top = e.nativeEvent.layout.height;
          report();
        }}
      >
        <LinearGradient colors={WP.fadeTop} locations={[0.72, 1]} start={TOP} end={BOTTOM} style={StyleSheet.absoluteFill} pointerEvents="none" />
        <View style={[styles.topInner, { paddingTop: insets.top + space.sm, paddingLeft: insets.left + space.md, paddingRight: insets.right + space.md }]} pointerEvents="box-none">
          <HomeTopBar
            onBack={back}
            title={hudTitle ? title : undefined}
            coins={me ? me.profile.coins : null}
            onCoins={onShop ?? (signedIn ? () => router.push("/kulup-sehri") : undefined)}
            lives={livesGame ? { lives: lives.lives, max: lives.max, label: lives.label } : null}
            onLives={livesGame ? () => setSheet("lives") : undefined}
            stars={stars}
            onStars={signedIn ? () => router.push("/kulup-sehri") : undefined}
            onSettings={() => setSheet("settings")}
          />
          <OfflinePill />
          {eventBar ??
            (headline != null ? (
              <GameHeader
                game={colorKey ?? livesGame ?? "uclu"}
                title={title}
                overline={headline}
                chest={null}
                tier={tierProgress ?? null}
              />
            ) : null)}
        </View>
      </View>

      {/* Yan sütunlar: ödüller (sol) · sandık ve araçlar (sağ) */}
      <View style={[styles.sides, { top: bars.top + space.xs, paddingLeft: insets.left + space.sm, paddingRight: insets.right + space.sm }]} pointerEvents="box-none">
        <SideColumn items={left} size={side} align="left" />
        <SideColumn items={right} size={side} align="right" offset={left.length} />
      </View>

      {/* Alt: (bilgi kartları) + OYNA */}
      <View
        style={styles.bottom}
        pointerEvents="box-none"
        onLayout={(e) => {
          sizes.current.bottom = e.nativeEvent.layout.height;
          report();
        }}
      >
        <LinearGradient colors={WP.fadeBottom} locations={[0, 0.3]} start={TOP} end={BOTTOM} style={StyleSheet.absoluteFill} pointerEvents="none" />
        <View style={[styles.bottomInner, { paddingBottom: insets.bottom + space.md, paddingLeft: insets.left + layout.screenPadding, paddingRight: insets.right + layout.screenPadding }]} pointerEvents="box-none">
          {abovePlay}
          <PlayButton
            title={gated ? "CAN YOK" : play.title}
            sub={gated ? (lives.label ? `Sıradaki can ${lives.label}` : "Canını doldur") : play.sub}
            difficulty={gated ? null : play.difficulty}
            onPress={onPlay}
            game={colorKey ?? livesGame}
            busy={play.busy}
            disabled={play.disabled}
            accessibilityLabel={gated ? "Canın kalmadı, can penceresini aç" : play.accessibilityLabel}
          />
        </View>
      </View>

      {livesGame ? <LivesSheet visible={sheet === "lives"} onClose={() => setSheet(null)} game={livesGame} lives={lives} title={title} /> : null}
      {livesGame ? (
        <AdOffersSheet visible={sheet === "ads"} onClose={() => setSheet(null)} game={livesGame} lives={lives} boosters={Boolean(adBoosters)} onSpin={() => setSheet("wheel")} gift={signedIn ? { ready: dailyReady, onOpen: () => setSheet("gift") } : null} />
      ) : null}
      <WheelSheet visible={sheet === "wheel"} onClose={() => setSheet(null)} game={game} />
      <ChestPickSheet visible={sheet === "chest"} onClose={() => setSheet(null)} game={game} />
      <PenaltySheet visible={sheet === "penalty"} onClose={() => setSheet(null)} game={game} />
      <StarChestSheet
        visible={sheet === "star" || chestOpened.fresh}
        opening={chestOpened.fresh}
        onClose={() => {
          chestOpened.seen();
          setSheet(null);
        }}
      />
      <MoreSheet
        visible={sheet === "more"}
        onClose={() => setSheet(null)}
        title={title}
        onShop={
          onShop
            ? () => {
                setSheet(null);
                onShop();
              }
            : undefined
        }
        onAds={livesGame && signedIn ? () => setSheet("ads") : undefined}
        streak={streak === undefined ? undefined : streak}
        onStreak={() => setSheet("streak")}
        onRules={() => setSheet("rules")}
        extra={(extraRight ?? []).map((x) => ({
          ...x,
          onPress: () => {
            setSheet(null);
            x.onPress();
          },
        }))}
      />
      <SettingsSheet
        visible={sheet === "settings"}
        onClose={() => setSheet(null)}
        onRules={() => setSheet("rules")}
        onBoard={() => {
          setSheet(null);
          onBoard();
        }}
      />
      <RulesSheet visible={sheet === "rules"} onClose={() => setSheet(null)} title={title} rules={rules} starLine={starLine} />
      <StreakSheet visible={sheet === "streak"} onClose={() => setSheet(null)} streak={streak ?? undefined} />
      {signedIn ? <DailyRewardSheet visible={sheet === "gift"} onClose={() => setSheet(null)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: WP.bg },
  top: { position: "absolute", top: 0, left: 0, right: 0 },
  topInner: { paddingBottom: space.md, gap: space.sm },
  sides: { position: "absolute", left: 0, right: 0, flexDirection: "row", justifyContent: "space-between" },
  bottom: { position: "absolute", left: 0, right: 0, bottom: 0 },
  bottomInner: { paddingTop: space.md, gap: space.sm, alignItems: "stretch", alignSelf: "center", width: "100%", maxWidth: 480 },
});
