/**
 * OYUN ANA SAYFASI — her oyunun evi (sözleşme §6). 2026-12 v11 "3B".
 *
 *   ┌ [‹] (♥ 5)(● 3.650)(★ 240)      [⚙] ┐   3B nesneli kapsüller
 *   │ [ Yıldız Sandığı ████░░ 16/40 ]▣ │   etkinlik şeridi (bölümlü)
 *   │ (🎁)AL!                    (⚽)ŞUT! │   kaideli ödüller: solda günlük
 *   │ (🎡)BEDAVA   [ Bölüm 24 ]  (🏆)     │   ödüller, sağda penaltı + araçlar
 *   │ (▣)5sa 24dk   (taş/vitrin) (🪙)     │
 *   └         [      Oyna      ]          ┘   sarı büyük düğme
 *
 * Zemin üretilmiş 3B stadyum sahnesi (assets/game3d); nesneler 3B
 * görseller; arayüz parlak paneller (components/game3d). Gece/gündüz
 * ayrımı yok. v10'un kodla çizilmiş simgeleri kullanıcıya "örneklerin
 * kalitesinden çok uzak" geldi; v11 taslağını onayladı.
 *
 * `center`: ortadaki içerik (bölüm taşı ya da oyunun vitrini). Can kapısı
 * burada: canı biten oyuncu Oyna'ya basınca can penceresi açılır.
 */

import type Ionicons from "@expo/vector-icons/Ionicons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Image, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DailyRewardSheet } from "@/components/city/DailyReward";
import { OfflinePill, requestOfflineFlush } from "@/components/offline/OfflineSync";
import { ART3D, TOON } from "@/lib/game/toon";
import { EventBar, PedestalColumn, ToonHud, pedestalHeight, type PedestalItem } from "@/components/game3d/HomeParts";
import { ToonButton } from "@/components/game3d/Toon";
import type { LifeGameKey, PuzzleStreak } from "@/lib/puzzle/api";
import { useGameLives } from "@/lib/puzzle/useGameLives";
import { usePuzzleMe } from "@/lib/puzzle/usePuzzle";
import { useAuth } from "@/providers/AuthProvider";
import { layout, space } from "@/theme";

import { type Difficulty } from "./GameHomeKit";
import { AdOffersSheet, LivesSheet, MoreSheet, RulesSheet, SettingsSheet, StreakSheet } from "./HomeSheets";
import { useResetCountdown } from "./SideRail";
import { ChestPickSheet, PenaltySheet, StarChestSheet, WheelSheet, useRewards, useStarChestOpened } from "./Rewards";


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
  /** Ortadaki içerik (bölüm taşı / vitrin); stadyum sahnesinin üstünde, şeritlerin arasında. */
  center?: React.ReactNode;
  /** Eski: tam ekran arka plan (verilirse stadyumun üstüne serilir). */
  background?: React.ReactNode;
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

export function GameHome({ title, livesGame, background, center, eventBar, starChest, abovePlay, play, rules, starLine, onBoard, onShop, streak, adBoosters, extraRight, onInsets, game: colorKey, hudTitle = false, headline, tierProgress }: GameHomeProps) {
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

  // Yan sütunlar: solda günlük ödüller (altın kaide), sağda penaltı + araçlar (mavi kaide).
  const timer = useResetCountdown(signedIn);
  const wait = signedIn ? timer : null;
  const left: PedestalItem[] = [
    { key: "gift", art: "gift", label: "Hediye", onPress: () => setSheet("gift"), ready: dailyReady, status: dailyReady ? "AL!" : wait ?? "Hediye" },
    { key: "wheel", art: "wheel", label: "Çark", onPress: () => setSheet("wheel"), ready: Boolean(rewards?.wheel.free), status: rewards?.wheel.free ? "BEDAVA" : wait ?? "Çark" },
    { key: "chest", art: "chest", label: "Sandık", onPress: () => setSheet("chest"), ready: Boolean(rewards?.chest.available), status: rewards?.chest.available ? "AÇ!" : wait ?? "Sandık" },
  ];
  const right: PedestalItem[] = [
    { key: "penalty", art: "goal", plate: "blue", label: "Penaltı", onPress: () => setSheet("penalty"), ready: Boolean(rewards?.penalty.available), status: rewards?.penalty.available ? "ŞUT!" : wait ?? "Penaltı" },
    { key: "board", art: "trophy", plate: "blue", label: "Sıralama", onPress: onBoard },
    ...(onShop ? [{ key: "shop", art: "coins" as const, plate: "blue" as const, label: "Mağaza", onPress: onShop }] : []),
    { key: "more", art: "rocket", plate: "blue", label: "Diğer", onPress: () => setSheet("more") },
  ];
  // Sütunlar üst ve alt şerit arasına sığacak kadar küçülür.
  const rows = Math.max(left.length, right.length);
  const room = height - bars.top - bars.bottom - space.md * 2;
  let side = width < 360 ? 62 : 72;
  while (side > 48 && pedestalHeight(side) * rows + 10 * (rows - 1) > room) side -= 2;
  const sideW = side + 14 + space.sm;
  const report = useCallback(() => {
    const s = sizes.current;
    onInsets?.(s.top, s.bottom, sideW);
    setBars((cur) => (Math.abs(cur.top - s.top) < 2 && Math.abs(cur.bottom - s.bottom) < 2 ? cur : { top: s.top, bottom: s.bottom }));
  }, [onInsets, sideW]);
  useEffect(() => {
    report();
  }, [report]);

  const centerTop = bars.top;
  const centerBottom = bars.bottom;
  return (
    <View style={styles.screen}>
      <Image source={ART3D.stadium} style={[StyleSheet.absoluteFill, styles.backdrop]} resizeMode="cover" />
      {background ? <View style={StyleSheet.absoluteFill}>{background}</View> : null}

      {/* Orta: bölüm taşı / oyunun vitrini */}
      {center ? (
        <View style={[styles.center, { top: centerTop, bottom: centerBottom, left: sideW, right: sideW }]} pointerEvents="box-none">
          {center}
        </View>
      ) : null}

      {/* Üst şerit */}
      <View
        style={styles.top}
        pointerEvents="box-none"
        onLayout={(e) => {
          sizes.current.top = e.nativeEvent.layout.height;
          report();
        }}
      >
        <View style={[styles.topInner, { paddingTop: insets.top + space.sm, paddingLeft: insets.left + space.md, paddingRight: insets.right + space.md }]} pointerEvents="box-none">
          <ToonHud
            onBack={back}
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
            (starChest ? (
              <EventBar title="Yıldız Sandığı" value={starChest.progress} max={starChest.every} onPress={() => setSheet("star")} chip={headline ?? null} />
            ) : null)}
        </View>
      </View>

      {/* Yan sütunlar */}
      <View style={[styles.sides, { top: bars.top + space.sm, paddingLeft: insets.left + space.xs, paddingRight: insets.right + space.xs }]} pointerEvents="box-none">
        <PedestalColumn items={left} size={side} align="left" />
        <PedestalColumn items={right} size={side} align="right" offset={left.length} />
      </View>

      {/* Alt: (bilgi) + Oyna */}
      <View
        style={styles.bottom}
        pointerEvents="box-none"
        onLayout={(e) => {
          sizes.current.bottom = e.nativeEvent.layout.height;
          report();
        }}
      >
        <View style={[styles.bottomInner, { paddingBottom: insets.bottom + space.lg, paddingLeft: insets.left + layout.screenPadding, paddingRight: insets.right + layout.screenPadding }]} pointerEvents="box-none">
          {abovePlay}
          <ToonButton
            label={gated ? "Can Yok" : play.title}
            sub={gated ? (lives.label ? `Sıradaki can ${lives.label}` : "Canını doldur") : play.sub}
            tone={gated ? TOON.red : TOON.yellow}
            onPress={onPlay}
            busy={play.busy}
            disabled={play.disabled}
            height={width < 360 ? 66 : 76}
            style={styles.play}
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
  /* Görselin kendi pikseli `absoluteFill`i ezer; tablette zemin yarıda kesilmesin. */
  backdrop: { width: "100%", height: "100%" },
  screen: { flex: 1, backgroundColor: TOON.blue.grad[1] },
  center: { position: "absolute", alignItems: "center", justifyContent: "center" },
  top: { position: "absolute", top: 0, left: 0, right: 0 },
  topInner: { paddingBottom: space.md, gap: space.md },
  sides: { position: "absolute", left: 0, right: 0, flexDirection: "row", justifyContent: "space-between" },
  bottom: { position: "absolute", left: 0, right: 0, bottom: 0 },
  bottomInner: { paddingTop: space.md, gap: space.sm, alignItems: "center", alignSelf: "center", width: "100%", maxWidth: 480 },
  play: { width: "78%", maxWidth: 320 },
});
