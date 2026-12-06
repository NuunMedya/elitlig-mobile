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
 * 2026-12 v9 GÜNDÜZ "ATÖLYE" · GECE "GECE MAÇI" (lib/game/worldPalette):
 *   · GameHeader  bölümlü oyunların başlık kartı: gündüz oyunun renginde,
 *                 tonlu çizim kenardan taşar, içinde yıldız sandığı çubuğu;
 *                 gece küçük çizimli karo + başlık + altın çubuk.
 *   · PlayButton  gündüz koyu mürekkep hap + oyun renginde daire; gece neon
 *                 hap + koyu daire. Yazı solda, ikinci satırda hedef/basamak.
 *   · HomeModal   gündüz beyaz, gece koyu kart; renkli bant yok.
 *
 * 2026-11 v3: v2'nin düz koyu hapları birbirine ve haritaya karışıyordu.
 * Şimdi katmanlı yüzeyler (koyu kontur · gradyan · iç ışık · alt dudak) ve
 * öğe türü başına ayrı renk ailesi. KIRPILMA KURALI sürer: rozetler
 * ebeveynin İÇİNDE (negatif konum yok); sayılar `adjustsFontSizeToFit`e
 * güvenmez (web onu yok sayar), kısaltılır ve kapsül içeriğe göre genişler.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useRef } from "react";
import { Animated, Modal, ScrollView, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from "react-native";

import { Touchable, useReduceMotion } from "@/components/ui";
import { GH } from "@/lib/game/gameHomePalette";
import { fonts, radius, space, textScale, touchSlop, type } from "@/theme";

import { GameText, HudBar } from "@/components/gamehub/HubKit";
import { Illustration } from "@/components/gamehub/Illustration";
import { ChestObj, GameObject, TrophyObj, type ObjectName } from "@/components/gamehub/Objects";
import { TOOL_COLOR, WP, gameColor, gameDeep } from "@/lib/game/worldPalette";

import { Bob } from "./GameMotion";
import { ToonPanel, ToonText } from "@/components/game3d/Toon";
import { TOON } from "@/lib/game/toon";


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

/** Üst şerit: Oyun Merkezi ile ortak `HudBar` (nesne ikonlu cam kapsüller). */
export const HomeTopBar = React.memo(function HomeTopBar(props: {
  onBack: () => void;
  title?: string;
  coins: number | null;
  onCoins?: () => void;
  lives: TopBarLives | null;
  onLives?: () => void;
  stars: number | null;
  onStars?: () => void;
  onSettings: () => void;
}) {
  return <HudBar {...props} />;
});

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
      <View style={styles.stripCard}>
        <View style={styles.stripBody}>
          <Bob active={Boolean(ready)} amount={2}>
            <View style={styles.stripIcon}>
              <Ionicons name="cube" size={22} color={WP.white} />
            </View>
          </Bob>
          <View style={styles.stripTexts}>
            <View style={styles.stripHead}>
              <GameText size={15} ink={WP.ink} style={styles.stripTitle}>{title}</GameText>
              {sub ? (
                <Text style={styles.stripSub} numberOfLines={1} {...textScale.badge}>{sub}</Text>
              ) : null}
            </View>
            <View style={styles.stripTrack}>
              <View style={[styles.stripBar, { width: `${Math.max(prog * 100, prog > 0 ? 8 : 0)}%` }]} />
              <Text style={styles.stripValue} numberOfLines={1} {...textScale.badge}>
                {fmtShort(Math.min(value, max))}/{fmtShort(max)}
              </Text>
            </View>
          </View>
        </View>
      </View>
    </Touchable>
  );
});

/** Eski ad (v2): ince ilerleme satırı → EventStrip. */
export const ChestBar = EventStrip;

/* ═══════════════════════ YAN RAF DÜĞMESİ ═══════════════════════ */

export type RailKind = "gift" | "wheel" | "chest" | "penalty" | "board" | "shop" | "more";

const RAIL_OBJ: Record<RailKind, ObjectName> = {
  gift: "gift",
  wheel: "wheel",
  chest: "chest",
  penalty: "goal",
  board: "trophy",
  shop: "bolt",
  more: "gems",
};

export interface RailItem {
  key: string;
  kind: RailKind;
  label: string;
  onPress: () => void;
  /** Rozet: sayı ya da nokta — YALNIZ alınabilir bir şey varken. */
  badge?: number | boolean;
}

/** Raf düğmesi: elde çizilmiş nesne + etiket; rozet yalnız alınabilirde. */
export const RailButton = React.memo(function RailButton({ item, size = 54, delay = 0 }: { item: RailItem; size?: number; delay?: number }) {
  const ready = Boolean(item.badge);
  return (
    <Touchable
      onPress={item.onPress}
      haptic="selection"
      feedback="icon"
      style={[styles.rail, { width: size + 12 }]}
      accessibilityRole="button"
      accessibilityLabel={ready ? `${item.label}, alınacak ödül var` : item.label}
    >
      <Bob active={ready} delay={delay}>
        <View style={{ width: size, height: size }}>
          <GameObject name={RAIL_OBJ[item.kind]} size={size} />
          {ready ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText} {...textScale.badge}>{typeof item.badge === "number" ? item.badge : "!"}</Text>
            </View>
          ) : null}
        </View>
      </Bob>
      <GameText size={size < 46 ? 12 : 13} ink={WP.ink}>{item.label}</GameText>
    </Touchable>
  );
});

/** Raf düğmesinin toplam yüksekliği (yerleşim hesabı için). */
export const railHeight = (size: number) => size + 16;

/* ═══════════════════════ BAŞLIK KARTI ═══════════════════════ */

/**
 * Bölümlü oyunun başlık kartı (harita üstünde): oyun adı, lig basamağı ve
 * yıldız sandığı ilerlemesi. Gündüz büyük renkli kart (çizim sağda taşar),
 * gece küçük çizimli karo + yazı.
 */
export const GameHeader = React.memo(function GameHeader({ game, title, overline, chest: chestIn, tier, onChest }: { game: string; title: string; overline?: string | null; chest?: { value: number; max: number } | null; tier?: { value: number; max: number } | null; onChest?: () => void }) {
  // Yıldız sandığı yoksa lig basamağındaki ilerleme.
  const chest = chestIn ?? tier ?? null;
  const barLabel = chestIn ? "Yıldız sandığı" : "Basamak";
  const { width } = useWindowDimensions();
  const color = gameColor(game);
  const prog = chest ? Math.max(0, Math.min(1, chest.value / Math.max(1, chest.max))) : 0;
  const chestText = chest ? `${fmtShort(Math.min(chest.value, chest.max))}/${fmtShort(chest.max)}` : null;
  const label = `${title}${overline ? `, ${overline}` : ""}${chest ? `. ${barLabel} ${chest.value}/${chest.max}` : ""}`;
  if (WP.night) {
    return (
      <Touchable onPress={onChest} disabled={!onChest} haptic="selection" feedback="card" style={styles.nHead} accessibilityRole={onChest ? "button" : "text"} accessibilityLabel={label}>
        <View style={[styles.nHeadArt, { backgroundColor: color }]}>
          <Illustration game={game} color={color} size={104} style={styles.nHeadArtIn} />
        </View>
        <View style={styles.nHeadTexts}>
          {overline ? <Text style={styles.headOver} numberOfLines={1} {...textScale.badge}>{overline.toLocaleUpperCase("tr-TR")}</Text> : null}
          <GameText size={24} ink={WP.ink}>{title}</GameText>
          {chest ? (
            <View style={styles.nHeadBar}>
              <View style={styles.nTrack}>
                <View style={[styles.nFill, { width: `${Math.max(prog * 100, prog > 0 ? 6 : 0)}%` }]} />
              </View>
              <Text style={styles.nHeadVal} {...textScale.badge}>{chestText}</Text>
            </View>
          ) : null}
        </View>
      </Touchable>
    );
  }
  const art = Math.min(190, Math.round(width * 0.48));
  return (
    <Touchable onPress={onChest} disabled={!onChest} haptic="selection" feedback="card" style={[styles.dHead, { backgroundColor: color }]} accessibilityRole={onChest ? "button" : "text"} accessibilityLabel={label}>
      <Illustration game={game} color={color} size={art} style={{ position: "absolute", right: -art * 0.12, top: -art * 0.12 }} />
      <View style={styles.dHeadTop}>
        {overline ? <Text style={styles.dHeadOver} numberOfLines={1} {...textScale.badge}>{overline.toLocaleUpperCase("tr-TR")}</Text> : null}
        <GameText size={26} black>{title}</GameText>
      </View>
      {chest ? (
        <View style={styles.dHeadChest}>
          <Text style={styles.dHeadChestText} numberOfLines={1} {...textScale.badge}>{barLabel} · {chestText}</Text>
          <View style={[styles.dTrack, { backgroundColor: gameDeep(game) }]}>
            <View style={[styles.dFill, { width: `${Math.max(prog * 100, prog > 0 ? 6 : 0)}%` }]} />
          </View>
        </View>
      ) : null}
    </Touchable>
  );
});

/* ═══════════════════════ OYNA DÜĞMESİ ═══════════════════════ */

export type Difficulty = "hard" | "super" | null;

/** Bölüm zorluğu: her 10. bölüm "Süper Zor", her 5. "Zor" (sözleşme §6). */
export const difficultyOf = (level: number): Difficulty => (level % 10 === 0 ? "super" : level % 5 === 0 ? "hard" : null);


export const PlayButton = React.memo(function PlayButton({
  title,
  sub,
  difficulty,
  onPress,
  disabled,
  busy,
  accessibilityLabel,
  game,
}: {
  /** Oyun anahtarı: düğme oyunun renginde. */
  game?: string | null;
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
  const tag = difficulty === "super" ? "Süper zor" : difficulty === "hard" ? "Zor" : null;
  const H = narrow ? 62 : 70;
  const color = gameColor(game);
  const face = WP.accent;
  const ink = WP.accentInk;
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
      >
        <View style={[styles.playFace, { height: H, borderRadius: H / 2, backgroundColor: face }]}>
          <View style={styles.playTexts}>
            <GameText size={narrow ? 19 : 21} ink={ink}>{busy ? "Hazırlanıyor…" : title}</GameText>
            {sub && !busy ? (
              <Text style={[styles.playSub, { color: WP.night ? WP.bg : WP.faint }]} numberOfLines={1} {...textScale.badge}>{sub}</Text>
            ) : null}
          </View>
          <View style={[styles.playIcon, { width: H - 16, height: H - 16, backgroundColor: WP.night ? WP.bg : color }]}>
            <Ionicons name="play" size={narrow ? 20 : 22} color={WP.night ? WP.accent : WP.white} />
          </View>
        </View>
      </Touchable>
      {tag && !busy ? (
        <View style={styles.tag} pointerEvents="none">
          <Ionicons name={difficulty === "super" ? "skull" : "flame"} size={12} color={GH.white} />
          <Text style={styles.tagText} {...textScale.badge}>{tag}</Text>
        </View>
      ) : null}
    </View>
  );
});

/* ═══════════════════════ SANDIK (eski imza) ═══════════════════════ */

export const ChestIcon = React.memo(function ChestIcon({ size = 40, open = false }: { size?: number; open?: boolean; tint?: string }) {
  return <ChestObj size={size} open={open} />;
});

/* ═══════════════════════ SERİ KUPALARI ═══════════════════════ */

export const StreakCrowns = React.memo(function StreakCrowns({ tier, size = 26 }: { tier: number; size?: number }) {
  return (
    <View style={styles.crowns} accessibilityLabel={`Seri basamağı ${tier}/3`}>
      {[1, 2, 3].map((n) => (
        <View key={n} style={[styles.crown, { width: size + 14, height: size + 14 }, n <= tier ? styles.crownOn : null]}>
          <View style={{ opacity: n > tier ? 0.35 : 1 }}>
            <TrophyObj size={size} />
          </View>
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
          {/* v11: oyun penceresi — mor başlık panosu + konturlu başlık, altın çerçeveli krem gövde */}
          <View style={[styles.frame, { maxHeight: height - 64 }]}>
            <ToonPanel tone={TOON.purple} rounded={radius.xl} depth={5} inner={styles.cardBand}>
              {top ? (
                <ToonText size={12} stroke={TOON.purple.ink} color={TOON.purple.hi}>
                  {top.toLocaleUpperCase("tr-TR")}
                </ToonText>
              ) : null}
              <View accessibilityRole="header">
                <ToonText size={title.length > 18 ? 24 : 28} lines={2} stroke={TOON.purple.ink}>
                  {title}
                </ToonText>
              </View>
            </ToonPanel>
            <View style={styles.card}>
              <ScrollView contentContainerStyle={styles.cardBody} bounces={false} showsVerticalScrollIndicator={false}>
                {art ? <View style={styles.cardArt}>{art}</View> : null}
                {children}
              </ScrollView>
              {footer ? <View style={styles.cardFoot}>{footer}</View> : null}
            </View>
          </View>
          <Touchable onPress={onClose} hitSlop={touchSlop(34)} accessibilityRole="button" accessibilityLabel="Kapat" style={styles.close} haptic="light">
            <ToonPanel tone={TOON.red} rounded={radius.pill} depth={3} inner={styles.closeFace}>
              <Ionicons name="close" size={22} color={TOON.white} />
            </ToonPanel>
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

const styles = StyleSheet.create({
  strip: { height: 62 },
  stripCard: { height: 62, borderRadius: radius.xl, backgroundColor: WP.surface, borderWidth: 1, borderColor: WP.line },
  stripIcon: { width: 42, height: 42, borderRadius: radius.lg, alignItems: "center", justifyContent: "center", backgroundColor: TOOL_COLOR.chest },
  stripBody: { flex: 1, flexDirection: "row", alignItems: "center", gap: space.sm, paddingLeft: space.sm, paddingRight: space.md },
  stripTexts: { flex: 1, minWidth: 0, gap: 4 },
  stripHead: { flexDirection: "row", alignItems: "baseline", gap: space.s },
  stripTitle: { flexShrink: 0 },
  stripSub: { ...type.meta, color: WP.soft, flexShrink: 1 },
  stripTrack: { height: 16, borderRadius: radius.pill, backgroundColor: WP.well, overflow: "hidden", justifyContent: "center" },
  stripBar: { position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: radius.pill, backgroundColor: WP.coin },
  stripValue: { ...type.nano, textAlign: "center", color: WP.ink },

  rail: { alignItems: "center", gap: 0 },
  badge: { position: "absolute", top: -4, right: -6, minWidth: 22, height: 22, borderRadius: radius.pill, borderWidth: 2, borderColor: WP.white, alignItems: "center", justifyContent: "center", paddingHorizontal: 4, overflow: "hidden", backgroundColor: WP.badge },
  badgeText: { ...type.nano, color: GH.white },

  dHead: { height: 150, borderRadius: 28, overflow: "hidden", padding: space.lg, justifyContent: "space-between" },
  dHeadTop: { gap: 1 },
  dHeadOver: { ...type.labelXs, fontFamily: fonts.semibold, color: WP.onColorSoft, letterSpacing: 0.5 },
  dHeadChest: { width: "52%", gap: 6 },
  dHeadChestText: { ...type.labelSm, fontFamily: fonts.semibold, color: WP.white },
  dTrack: { height: 8, borderRadius: radius.pill, overflow: "hidden" },
  dFill: { height: 8, borderRadius: radius.pill, backgroundColor: WP.white },
  nHead: { flexDirection: "row", alignItems: "center", gap: space.md },
  nHeadArt: { width: 84, height: 84, borderRadius: 24, overflow: "hidden" },
  nHeadArtIn: { position: "absolute", left: -10, top: -8 },
  nHeadTexts: { flex: 1, minWidth: 0, gap: 1 },
  headOver: { ...type.labelXs, fontFamily: fonts.semibold, color: WP.soft, letterSpacing: 0.5 },
  nHeadBar: { flexDirection: "row", alignItems: "center", gap: space.sm, marginTop: 6 },
  nTrack: { flex: 1, height: 6, borderRadius: radius.pill, backgroundColor: WP.line, overflow: "hidden" },
  nFill: { height: 6, borderRadius: radius.pill, backgroundColor: WP.coin },
  nHeadVal: { ...type.labelSm, fontFamily: fonts.heading, color: WP.coin },

  playWrap: { alignSelf: "stretch", paddingTop: 10 },
  playFace: { flexDirection: "row", alignItems: "center", paddingLeft: space.xl, paddingRight: space.sm },
  playTexts: { flex: 1, minWidth: 0 },
  playSub: { ...type.labelXs, fontFamily: fonts.semibold },
  playIcon: { alignItems: "center", justifyContent: "center", borderRadius: radius.pill, paddingLeft: 3 },
  tag: { position: "absolute", top: 0, left: space.xl, flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: space.sm, height: 22, borderRadius: radius.pill, borderWidth: 2, borderColor: WP.white, overflow: "hidden", backgroundColor: WP.badge },
  tagText: { ...type.labelXs, fontFamily: fonts.heading, color: WP.white },

  crowns: { flexDirection: "row", gap: space.xs, justifyContent: "center" },
  crown: { borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: GH.panel },
  crownOn: { borderWidth: 2, borderColor: GH.coin, backgroundColor: GH.cardInk },

  dim: { flex: 1, backgroundColor: TOON.scrim, alignItems: "center", justifyContent: "center", paddingVertical: space.xl },
  frame: { borderRadius: radius.xxl, padding: 5, backgroundColor: TOON.yellow.grad[1], borderWidth: 2, borderColor: TOON.yellow.lip },
  card: { flexShrink: 1, marginTop: space.sm, borderRadius: radius.xl, overflow: "hidden", backgroundColor: TOON.cream.grad[0] },
  cardBand: { paddingTop: space.md, paddingBottom: space.md, paddingHorizontal: space.huge, alignItems: "center", gap: 0 },
  closeFace: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  cardTop: { ...type.overline, fontFamily: fonts.bold },
  cardTitle: { ...type.h1, fontFamily: fonts.heading, color: WP.ink, textAlign: "center" },
  cardArt: { alignItems: "center", marginTop: -space.xs },
  cardBody: { paddingTop: space.lg, paddingHorizontal: space.lg, paddingBottom: space.md, gap: space.md },
  cardFoot: { paddingHorizontal: space.lg, paddingBottom: space.lg, paddingTop: space.xs, gap: space.sm },
  close: { position: "absolute", top: -10, right: -8 },

  mrow: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.sm, borderRadius: radius.lg, backgroundColor: TOON.white, borderBottomWidth: 3, borderBottomColor: TOON.cream.lip },
  mrowIcon: { width: 42, height: 42, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: TOON.cream.grad[1] },
  mrowTexts: { flex: 1, gap: 2 },
  mrowTitle: { ...type.label, fontFamily: fonts.bold, color: WP.ink },
  mrowSub: { ...type.caption, color: WP.soft },
});
