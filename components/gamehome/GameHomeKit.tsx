/**
 * OYUN ANA SAYFASI PARÇALARI — ev ekranının yapı taşları (sözleşme §6).
 * Renkler `lib/game/gameHomePalette.ts`, ikon sanatı `./GameArt`.
 *
 *   · HomeTopBar   geri · CAN (kırmızı, sayaç) · JETON (altın, +) · YILDIZ
 *                  (sarı-turuncu) · ayarlar — her kapsül kendi renk ailesinde
 *   · EventStrip   yıldız sandığı ilerlemesi (sandık çizimi + çizgili dolgu)
 *   · RailButton   yan raf düğmesi (ödüller mor/pembe, araçlar mavi/camgöbeği)
 *   · PlayButton   TEK ODAK: parlak yeşil "Bölüm N" + zorluk etiketi
 *   · ChestIcon    sandık (eski imza; ChestArt'a gider)
 *   · StreakCrowns seri basamakları (3 kupa)
 *   · HomeModal    oyun penceresi: renkli başlık bandı + beyaz gövde
 *
 * 2026-11 v3: v2'nin düz koyu hapları birbirine ve haritaya karışıyordu.
 * Şimdi katmanlı yüzeyler (koyu kontur · gradyan · iç ışık · alt dudak) ve
 * öğe türü başına ayrı renk ailesi. KIRPILMA KURALI sürer: rozetler
 * ebeveynin İÇİNDE (negatif konum yok); sayılar `adjustsFontSizeToFit`e
 * güvenmez (web onu yok sayar), kısaltılır ve kapsül içeriğe göre genişler.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useRef } from "react";
import { Animated, Modal, ScrollView, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from "react-native";

import { Touchable, useReduceMotion } from "@/components/ui";
import { GH } from "@/lib/game/gameHomePalette";
import { fonts, radius, space, textScale, touchSlop, type } from "@/theme";

import { GameText, Gloss, Glow, Pearl } from "@/components/gamehub/HubKit";
import { HUB } from "@/lib/game/hubPalette";

import { ChestArt, TrophyArt } from "./GameArt";
import { Bob, Shimmer } from "./GameMotion";

const P = HUB.park;
const TOP = { x: 0.5, y: 0 } as const;
const BOTTOM = { x: 0.5, y: 1 } as const;

/** Sayı kısaltma: 10.000 ve üstü "12,5B" (dar telefonda kapsül kesilmesin). */
export const fmtShort = (n: number) => {
  if (n < 10_000) return n.toLocaleString("tr-TR");
  if (n < 100_000) return `${(Math.floor(n / 100) / 10).toLocaleString("tr-TR")}B`;
  if (n < 1_000_000) return `${Math.floor(n / 1000)}B`;
  return `${(Math.floor(n / 100_000) / 10).toLocaleString("tr-TR")}M`;
};

/* ═══════════════════════ ÜST ŞERİT ═══════════════════════ */

export interface TopBarLives {
  lives: number;
  max: number;
  label: string | null;
}

/** Cam yuvarlak araç düğmesi (geri, ayarlar). */
function RoundButton({ onPress, label, icon, size }: { onPress: () => void; label: string; icon: keyof typeof Ionicons.glyphMap; size: number }) {
  return (
    <Touchable onPress={onPress} hitSlop={touchSlop(size)} accessibilityRole="button" accessibilityLabel={label} haptic="light" feedback="icon" style={[styles.round, { width: size, height: size }]}>
      <Ionicons name={icon} size={Math.round(size * 0.55)} color={GH.white} />
    </Touchable>
  );
}

export const HomeTopBar = React.memo(function HomeTopBar({
  onBack,
  coins,
  onCoins,
  lives,
  onLives,
  stars,
  onStars,
  onSettings,
}: {
  onBack: () => void;
  coins: number | null;
  onCoins?: () => void;
  lives: TopBarLives | null;
  onLives?: () => void;
  stars: number | null;
  onStars?: () => void;
  onSettings: () => void;
}) {
  const { width } = useWindowDimensions();
  const narrow = width < 360;
  const btn = narrow ? 36 : 40;
  const orb = narrow ? 26 : 30;
  const full = lives ? lives.lives >= lives.max : true;
  const timer = lives && !full && lives.label && lives.label !== "Dolu" ? lives.label : null;
  return (
    <View style={[styles.topRow, narrow && styles.topRowNarrow]}>
      <RoundButton onPress={onBack} label="Geri" icon="chevron-back" size={btn} />
      <View style={[styles.caps, narrow && styles.capsNarrow]}>
        {lives ? (
          <Capsule onPress={onLives} label={`Can ${lives.lives}/${lives.max}${timer ? `, sıradaki ${timer}` : ""}`} compact={!timer}>
            <View>
              <Pearl icon="heart" size={orb} ink={P.heart} />
              <View style={styles.orbNum} pointerEvents="none">
                <Text style={styles.orbNumText} {...textScale.badge}>{lives.lives}</Text>
              </View>
            </View>
            {timer ? (
              <GameText size={narrow ? 13 : 14} style={styles.capText}>
                {timer}
              </GameText>
            ) : null}
          </Capsule>
        ) : null}
        <Capsule onPress={onCoins} label={`Jeton ${coins ?? 0}`} plus={!narrow && Boolean(onCoins)}>
          <Pearl icon="ellipse" size={orb} ink={P.gold[2]} tint={P.gold[0]} />
          <GameText size={narrow ? 14 : 16} style={styles.capText}>
            {coins != null ? fmtShort(coins) : "–"}
          </GameText>
        </Capsule>
        <Capsule onPress={onStars} label={`Yıldız ${stars ?? 0}`}>
          <Pearl icon="star" size={orb} ink={P.gold[2]} tint={P.gold[0]} />
          <GameText size={narrow ? 14 : 16} style={styles.capText}>
            {stars != null ? fmtShort(stars) : "–"}
          </GameText>
        </Capsule>
      </View>
      <RoundButton onPress={onSettings} label="Ayarlar" icon="settings-sharp" size={btn} />
    </View>
  );
});

function Capsule({ onPress, label, plus, compact, children }: { onPress?: () => void; label: string; plus?: boolean; compact?: boolean; children: React.ReactNode }) {
  return (
    <Touchable onPress={onPress} disabled={!onPress} haptic="selection" feedback="chip" style={[styles.cap, compact && styles.capCompact]} accessibilityRole="button" accessibilityLabel={label}>
      {children}
      {plus ? (
        <Gloss colors={P.play} rounded={11} style={styles.capPlus}>
          <Ionicons name="add" size={17} color={GH.white} />
        </Gloss>
      ) : null}
    </Touchable>
  );
}

/* ═══════════════════════ ETKİNLİK ŞERİDİ ═══════════════════════ */

/** Yıldız sandığı ilerlemesi: parlak sandık küresi · başlık · altın dolgu · "16/40". */
export const EventStrip = React.memo(function EventStrip({
  title,
  value,
  max,
  onPress,
  sub,
  ready,
}: {
  title: string;
  value: number;
  max: number;
  onPress?: () => void;
  /** Başlığın yanında küçük açıklama (ör. "150 jeton + 2 güçlendirici"). */
  sub?: string | null;
  /** Açılmayı bekleyen sandık: ışıltı. */
  ready?: boolean;
}) {
  const prog = Math.max(0, Math.min(1, value / Math.max(1, max)));
  return (
    <Touchable onPress={onPress} disabled={!onPress} haptic="selection" feedback="card" style={styles.strip} accessibilityRole={onPress ? "button" : "text"} accessibilityLabel={`${title}: ${value}/${max}`}>
      <Gloss colors={P.panel} rounded={radius.xl} style={styles.stripBody}>
        <Bob active={Boolean(ready)} amount={2}>
          <Pearl icon="cube" size={40} ink={P.reward.chest} />
        </Bob>
        <View style={styles.stripTexts}>
          <View style={styles.stripHead}>
            <GameText size={14} style={styles.stripTitle}>{title}</GameText>
            {sub ? (
              <Text style={styles.stripSub} numberOfLines={1} {...textScale.badge}>{sub}</Text>
            ) : null}
          </View>
          <View style={styles.stripTrack}>
            <View style={[styles.stripBar, { width: `${Math.max(prog * 100, prog > 0 ? 8 : 0)}%` }]}>
              <LinearGradient colors={P.gold} start={TOP} end={BOTTOM} style={StyleSheet.absoluteFill} />
              <LinearGradient colors={[P.gloss, P.glossClear]} start={TOP} end={BOTTOM} style={styles.stripGloss} />
            </View>
            <Text style={styles.stripValue} numberOfLines={1} {...textScale.badge}>
              {fmtShort(Math.min(value, max))}/{fmtShort(max)}
            </Text>
          </View>
        </View>
        <Shimmer active={Boolean(ready)} width={320} rounded={radius.xl} />
      </Gloss>
    </Touchable>
  );
});

/** Eski ad (v2): ince ilerleme satırı → EventStrip. */
export const ChestBar = EventStrip;

/* ═══════════════════════ YAN RAF DÜĞMESİ ═══════════════════════ */

export type RailKind = "gift" | "wheel" | "chest" | "penalty" | "board" | "shop" | "more";

const RAIL_ICON: Record<RailKind, { icon: keyof typeof Ionicons.glyphMap; ink: string }> = {
  gift: { icon: "gift", ink: P.reward.gift },
  wheel: { icon: "aperture", ink: P.reward.wheel },
  chest: { icon: "cube", ink: P.reward.chest },
  penalty: { icon: "football", ink: P.reward.penalty },
  board: { icon: "podium", ink: P.reward.board },
  shop: { icon: "flash", ink: P.reward.shop },
  more: { icon: "grid", ink: P.reward.more },
};

export interface RailItem {
  key: string;
  kind: RailKind;
  label: string;
  onPress: () => void;
  /** Rozet: sayı ya da nokta — YALNIZ alınabilir bir şey varken. */
  badge?: number | boolean;
}

/** Yan raf düğmesi: parlak inci küre + etiket (kontur yok). */
export const RailButton = React.memo(function RailButton({ item, size = 54, delay = 0 }: { item: RailItem; size?: number; delay?: number }) {
  const ready = Boolean(item.badge);
  const art = RAIL_ICON[item.kind];
  const box = size + 8;
  return (
    <Touchable
      onPress={item.onPress}
      haptic="selection"
      feedback="icon"
      style={[styles.rail, { width: box + 12 }]}
      accessibilityRole="button"
      accessibilityLabel={ready ? `${item.label}, alınacak ödül var` : item.label}
    >
      <Bob active={ready} delay={delay}>
        <View style={{ width: box, height: box, paddingTop: 6, paddingRight: 6, paddingLeft: 2 }}>
          <Pearl icon={art.icon} size={size} ink={art.ink} />
          {ready ? (
            <View style={styles.badge}>
              <LinearGradient colors={P.badge} start={TOP} end={BOTTOM} style={[StyleSheet.absoluteFill, styles.badgeFill]} />
              <Text style={styles.badgeText} {...textScale.badge}>{typeof item.badge === "number" ? item.badge : "!"}</Text>
            </View>
          ) : null}
        </View>
      </Bob>
      <GameText size={11}>{item.label}</GameText>
    </Touchable>
  );
});

/** Raf düğmesinin toplam yüksekliği (yerleşim hesabı için). */
export const railHeight = (size: number) => size + 8 + 18;

/* ═══════════════════════ OYNA DÜĞMESİ ═══════════════════════ */

export type Difficulty = "hard" | "super" | null;

/** Bölüm zorluğu: her 10. bölüm "Süper Zor", her 5. "Zor" (sözleşme §6). */
export const difficultyOf = (level: number): Difficulty => (level % 10 === 0 ? "super" : level % 5 === 0 ? "hard" : null);

/** OYNA görünümü: normal yeşil, zor kırmızı-turuncu, süper zor mor. */
const PLAY_LOOK = {
  normal: { fill: P.play, glow: P.playGlow, tag: P.hard },
  hard: { fill: [P.hard[0], P.hard[1], P.hard[1]] as const, glow: P.hard[1], tag: P.hard },
  super: { fill: [P.superHard[0], P.superHard[1], P.superHard[1]] as const, glow: P.superHard[1], tag: P.superHard },
};

export const PlayButton = React.memo(function PlayButton({
  title,
  sub,
  difficulty,
  onPress,
  disabled,
  busy,
  accessibilityLabel,
}: {
  title: string;
  sub?: string | null;
  difficulty?: Difficulty;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  accessibilityLabel?: string;
}) {
  const { width } = useWindowDimensions();
  const narrow = width < 360;
  const tag = difficulty === "super" ? "SÜPER ZOR" : difficulty === "hard" ? "ZOR" : null;
  const H = narrow ? 62 : 70;
  const look = PLAY_LOOK[difficulty ?? "normal"];
  const fill = look.fill;
  const glow = look.glow;
  const [w, setW] = React.useState(0);
  return (
    <View style={styles.playWrap}>
      <Touchable
        onPress={onPress}
        disabled={disabled || busy}
        haptic="medium"
        feedback="button"
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title}
        accessibilityState={{ disabled: Boolean(disabled), busy: Boolean(busy) }}
        style={{ height: H, opacity: disabled ? 0.6 : 1 }}
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
      >
        {w ? <Glow color={glow} width={w} height={H} spread={14} dy={8} strength={0.6} /> : null}
        <Gloss colors={fill} rounded={H / 2} style={[styles.playBody, { height: H }]} sheen={0.5}>
          <View style={styles.playTexts}>
            <GameText size={narrow ? 24 : 28}>{busy ? "Hazırlanıyor…" : title}</GameText>
            {sub && !busy ? (
              <Text style={styles.playSub} numberOfLines={1} {...textScale.badge}>{sub}</Text>
            ) : null}
          </View>
          <View style={styles.playIcon}>
            <Pearl icon="play" size={narrow ? 42 : 48} ink={glow} />
          </View>
          <Shimmer active={!disabled && !busy} width={width} rounded={H / 2} />
        </Gloss>
      </Touchable>
      {tag && !busy ? (
        <View style={styles.tag} pointerEvents="none">
          <LinearGradient colors={look.tag} start={TOP} end={BOTTOM} style={[StyleSheet.absoluteFill, styles.tagFill]} />
          <Ionicons name={difficulty === "super" ? "skull" : "flame"} size={12} color={GH.white} />
          <Text style={styles.tagText} {...textScale.badge}>{tag}</Text>
        </View>
      ) : null}
    </View>
  );
});

/* ═══════════════════════ SANDIK (eski imza) ═══════════════════════ */

export const ChestIcon = React.memo(function ChestIcon({ size = 40, open = false }: { size?: number; open?: boolean; tint?: string }) {
  return <ChestArt size={size} open={open} glow={open} />;
});

/* ═══════════════════════ SERİ KUPALARI ═══════════════════════ */

export const StreakCrowns = React.memo(function StreakCrowns({ tier, size = 26 }: { tier: number; size?: number }) {
  return (
    <View style={styles.crowns} accessibilityLabel={`Seri basamağı ${tier}/3`}>
      {[1, 2, 3].map((n) => (
        <View key={n} style={[styles.crown, { width: size + 14, height: size + 14 }, n <= tier ? styles.crownOn : null]}>
          <TrophyArt size={size} dim={n > tier} />
        </View>
      ))}
    </View>
  );
});

/* ═══════════════════════ PENCERE ═══════════════════════ */

export function HomeModal({
  visible,
  onClose,
  title,
  top,
  children,
  footer,
  style,
  tone = GH.modalHead,
  art,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  top?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Başlık bandının rengi (ödül pencereleri kendi renginde). */
  tone?: readonly [string, string];
  /** Bandın altında, ortada büyük çizim (sandık, çark …). */
  art?: React.ReactNode;
}) {
  const reduce = useReduceMotion();
  const { width, height } = useWindowDimensions();
  const pop = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (!visible) return;
    if (reduce) {
      pop.setValue(1);
      return;
    }
    pop.setValue(0);
    Animated.spring(pop, { toValue: 1, friction: 6, tension: 90, useNativeDriver: true }).start();
  }, [pop, reduce, visible]);
  if (!visible) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.dim}>
        <Animated.View
          accessibilityViewIsModal
          style={[{ width: Math.min(380, width - space.lg * 2), opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] }, style]}
        >
          <View style={[styles.card, { maxHeight: height - 64 }]}>
            <LinearGradient colors={GH.modalBody} start={TOP} end={BOTTOM} style={StyleSheet.absoluteFill} />
            <View style={styles.cardBand} accessibilityRole="header">
              <LinearGradient colors={tone} start={TOP} end={BOTTOM} style={StyleSheet.absoluteFill} />
              <View style={styles.cardBandGloss} />
              {top ? <Text style={styles.cardTop} numberOfLines={1} {...textScale.badge}>{top}</Text> : null}
              <Text style={styles.cardTitle} numberOfLines={2} {...textScale.badge}>{title}</Text>
            </View>
            <ScrollView contentContainerStyle={styles.cardBody} bounces={false} showsVerticalScrollIndicator={false}>
              {art ? <View style={styles.cardArt}>{art}</View> : null}
              {children}
            </ScrollView>
            {footer ? <View style={styles.cardFoot}>{footer}</View> : null}
          </View>
          <Touchable onPress={onClose} hitSlop={touchSlop(34)} accessibilityRole="button" accessibilityLabel="Kapat" style={styles.close} haptic="light">
            <Ionicons name="close" size={20} color={GH.white} />
          </Touchable>
        </Animated.View>
      </View>
    </Modal>
  );
}

/** Pencere içi satır: ikon kabarcığı + başlık/alt yazı + sağda öğe. */
export function ModalRow({ icon, tint, title, sub, right, art }: { icon: keyof typeof Ionicons.glyphMap; tint: string; title: string; sub?: string | null; right?: React.ReactNode; art?: React.ReactNode }) {
  return (
    <View style={styles.mrow}>
      <View style={styles.mrowIcon}>{art ?? <Ionicons name={icon} size={22} color={tint} />}</View>
      <View style={styles.mrowTexts}>
        <Text style={styles.mrowTitle} {...textScale.dense}>{title}</Text>
        {sub ? <Text style={styles.mrowSub} {...textScale.dense}>{sub}</Text> : null}
      </View>
      {right}
    </View>
  );
}

/* ═══════════════════════ STİLLER ═══════════════════════ */

const shadowText = { textShadowColor: GH.textShadow, textShadowOffset: { width: 0, height: 1.5 }, textShadowRadius: 2 } as const;

const styles = StyleSheet.create({
  topRow: { flexDirection: "row", alignItems: "center", gap: space.s },
  topRowNarrow: { gap: space.xs },
  round: { borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: P.glass, borderWidth: 1.5, borderColor: P.glassRim },
  caps: { flex: 1, minWidth: 0, flexDirection: "row", gap: space.s },
  capsNarrow: { gap: space.xs },
  cap: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: "auto",
    minWidth: 0,
    height: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingLeft: 4,
    paddingRight: 4,
    borderRadius: radius.pill,
    backgroundColor: P.glassDeep,
    borderWidth: 1.5,
    borderColor: P.glassRim,
  },
  capCompact: { flexGrow: 0, flexShrink: 0 },
  capText: { flexShrink: 0, paddingRight: space.xs },
  capPlus: { marginLeft: "auto", width: 22, height: 22, alignItems: "center", justifyContent: "center" },
  orbNum: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  orbNumText: { ...type.numSmStrong, color: GH.white, textShadowColor: P.textShadow, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },

  strip: { height: 56 },
  stripBody: { height: 56, flexDirection: "row", alignItems: "center", gap: space.sm, paddingLeft: space.sm, paddingRight: space.md },
  stripTexts: { flex: 1, minWidth: 0, gap: 3 },
  stripHead: { flexDirection: "row", alignItems: "baseline", gap: space.s },
  stripTitle: { flexShrink: 0 },
  stripSub: { ...type.meta, color: GH.hudSoft, flexShrink: 1 },
  stripTrack: { height: 16, borderRadius: radius.pill, backgroundColor: P.glassDeep, overflow: "hidden", justifyContent: "center" },
  stripBar: { position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: radius.pill, overflow: "hidden" },
  stripGloss: { position: "absolute", left: 0, right: 0, top: 0, height: "55%" },
  stripValue: { ...type.nano, textAlign: "center", color: GH.white, ...shadowText },

  rail: { alignItems: "center", gap: 1 },
  badge: { position: "absolute", top: 0, right: 0, minWidth: 22, height: 22, borderRadius: radius.pill, borderWidth: 1.5, borderColor: GH.white, alignItems: "center", justifyContent: "center", paddingHorizontal: 4, overflow: "hidden" },
  badgeFill: { borderRadius: radius.pill },
  badgeText: { ...type.nano, color: GH.white },

  playWrap: { alignSelf: "stretch", paddingTop: 10 },
  playBody: { flexDirection: "row", alignItems: "center", paddingLeft: space.xl, paddingRight: space.sm },
  playTexts: { flex: 1, minWidth: 0, alignItems: "center", paddingLeft: space.xxxl },
  playSub: { ...type.labelXs, fontFamily: fonts.bold, color: GH.white, textShadowColor: P.textShadow, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  playIcon: { alignItems: "center", justifyContent: "center" },
  tag: { position: "absolute", top: 0, left: space.xl, flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: space.sm, height: 22, borderRadius: radius.pill, borderWidth: 1.5, borderColor: GH.white, overflow: "hidden" },
  tagFill: { borderRadius: radius.pill },
  tagText: { ...type.nano, fontFamily: fonts.bold, color: GH.white, letterSpacing: 0.6 },

  crowns: { flexDirection: "row", gap: space.xs, justifyContent: "center" },
  crown: { borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: GH.panel },
  crownOn: { borderWidth: 2, borderColor: GH.coin, backgroundColor: GH.cardInk },

  dim: { flex: 1, backgroundColor: GH.dim, alignItems: "center", justifyContent: "center", paddingVertical: space.xl },
  card: { borderRadius: radius.xxl, overflow: "hidden", borderWidth: 1.5, borderColor: P.rim, elevation: 8, shadowColor: GH.inkShadow, shadowOpacity: 0.25, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
  cardBand: { paddingTop: space.lg, paddingBottom: space.md, paddingHorizontal: space.huge + space.sm, alignItems: "center", gap: 2, overflow: "hidden" },
  cardBandGloss: { position: "absolute", left: 0, right: 0, top: 0, height: "45%", backgroundColor: GH.shineTop },
  cardTop: { ...type.overline, fontFamily: fonts.bold, color: GH.modalHeadInk, opacity: 0.85 },
  cardTitle: { ...type.h1, fontFamily: fonts.game, color: GH.modalHeadInk, textAlign: "center", ...shadowText },
  cardArt: { alignItems: "center", marginTop: -space.xs },
  cardBody: { paddingTop: space.lg, paddingHorizontal: space.lg, paddingBottom: space.md, gap: space.md },
  cardFoot: { paddingHorizontal: space.lg, paddingBottom: space.lg, paddingTop: space.xs, gap: space.sm },
  close: { position: "absolute", top: space.m, right: space.m, width: 34, height: 34, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: GH.closeBg, borderWidth: 2, borderColor: GH.closeEdge },

  mrow: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.sm, borderRadius: radius.lg, backgroundColor: GH.panel },
  mrowIcon: { width: 42, height: 42, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: GH.white },
  mrowTexts: { flex: 1, gap: 2 },
  mrowTitle: { ...type.label, fontFamily: fonts.bold, color: GH.cardInk },
  mrowSub: { ...type.caption, color: GH.cardSoft },
});
