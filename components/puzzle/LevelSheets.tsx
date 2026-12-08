/**
 * Seviye pencereleri — Başlangıç ve Sonuç, oyunun İÇİNDE gibi.
 *
 * Uygulama alt sayfası değil, oyun kartı ("canlı ama sade" dil): karartılmış
 * sahnenin ortasında yumuşakça açılan beyaz kart, yumuşak gölge, kontur yok.
 * Kurdele yerine kartın içinde temiz bir başlık (küçük üst satır + "Seviye
 * 12"), oyunun koyu zemin tonunda hedef paneli, nötr güçlendirici baloncukları
 * (seçilince yeşil ve tik), oyunun kendi canları ve TEK vurgu rengi yeşil olan
 * "OYNA" düğmesi (4 px alt dudak).
 *
 * SONUÇ: kazanınca yıldızların tek tek yerine oturması (sonlu yay animasyonu),
 * jeton / şehir yıldızı ödül hapları (oyunlar XP vermez: XP yalnız sahadan ve
 * görevlerden gelir); kaybedince kırık kalp ve "Tekrar dene".
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useRef } from "react";
import { Animated, Modal, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";

import { SparkleBurst, Sunburst } from "@/components/game/Celebration";
import { Touchable, useReduceMotion } from "@/components/ui";
import { ChestIcon, StreakCrowns } from "@/components/gamehome/GameHomeKit";
import type { FinishReward, PuzzleGift, PuzzleProfile, PuzzleStreak } from "@/lib/puzzle/api";
import { STAGE_COMMON as S, STAGE_THEMES } from "@/lib/puzzle/stagePalette";
import type { PuzzleBoosterDef, PuzzleGameKey, PuzzleGameModule } from "@/lib/puzzle/types";
import { useLifeCountdown } from "@/lib/puzzle/usePuzzle";
import { colors, fonts, radius, space, textScale, touchSlop, type } from "@/theme";

import { tierOf } from "./LevelMap";
import { ToonButton, ToonPanel, ToonText } from "@/components/game3d/Toon";
import { TOON } from "@/lib/game/toon";
import { RewardedAd, WatchAdForLife } from "./RewardedLife";

const TOP = { x: 0.5, y: 0 } as const;
const BOTTOM = { x: 0.5, y: 1 } as const;

/* ═══════════════════════ ortak: oyun kartı ═══════════════════════ */

function GameCard({
  visible,
  onClose,
  ribbonTop,
  ribbon,
  children,
  footer,
  closable = true,
}: {
  visible: boolean;
  onClose: () => void;
  game: PuzzleGameKey;
  ribbonTop?: string;
  ribbon: string;
  children: React.ReactNode;
  footer: React.ReactNode;
  closable?: boolean;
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
  const cardW = Math.min(380, width - space.lg * 2);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={closable ? onClose : () => undefined} statusBarTranslucent>
      <View style={styles.dim}>
        <Animated.View
          style={[styles.cardWrap, { width: cardW, opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] }]}
          accessibilityViewIsModal
        >
          {/* v11 oyun penceresi: altın çerçeve, mor başlık panosu, krem gövde. */}
          <View style={[styles.frame, { maxHeight: height - 96 }]}>
            <ToonPanel tone={TOON.purple} rounded={radius.xl} depth={5} inner={styles.toonHead}>
              {ribbonTop ? (
                <ToonText size={12} stroke={TOON.purple.ink} color={TOON.purple.hi}>
                  {ribbonTop}
                </ToonText>
              ) : null}
              <View accessibilityRole="header">
                <ToonText size={28} stroke={TOON.purple.ink}>
                  {ribbon.toLocaleUpperCase("tr-TR") === ribbon ? ribbon.charAt(0) + ribbon.slice(1).toLocaleLowerCase("tr-TR") : ribbon}
                </ToonText>
              </View>
            </ToonPanel>
            <View style={styles.card}>
              <ScrollView contentContainerStyle={styles.cardBody} showsVerticalScrollIndicator={false} bounces={false}>
                {children}
              </ScrollView>
              <View style={styles.cardFoot}>{footer}</View>
            </View>
          </View>
          {closable ? (
            <Touchable onPress={onClose} hitSlop={touchSlop(36)} accessibilityRole="button" accessibilityLabel="Kapat" style={styles.close} haptic="light">
              <ToonPanel tone={TOON.red} rounded={radius.pill} depth={3} inner={styles.closeFace}>
                <Ionicons name="close" size={22} color={TOON.white} />
              </ToonPanel>
            </Touchable>
          ) : null}
        </Animated.View>
      </View>
    </Modal>
  );
}

/**
 * Oyun düğmesi. `play` (ve eski `game`): tek vurgu yeşil dolgu + 4 px alt
 * dudak. `danger`: yıkıcı ikincil eylem — açık kırmızı zemin, kırmızı yazı.
 */
export function GameButton({
  label,
  icon,
  onPress,
  disabled,
  tone = "play",
  small,
  accessibilityLabel,
}: {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  disabled?: boolean;
  tone?: "play" | "danger" | "game";
  small?: boolean;
  accessibilityLabel?: string;
  game?: PuzzleGameKey;
}) {
  const danger = tone === "danger";
  const h = small ? 48 : 56;
  if (!danger) {
    // v11: parlak yeşil oyun düğmesi (konturlu yazı).
    const text = label.toLocaleUpperCase("tr-TR") === label ? label.charAt(0) + label.slice(1).toLocaleLowerCase("tr-TR") : label;
    return <ToonButton label={text} tone={TOON.green} height={h} size={small ? 20 : 24} onPress={onPress} disabled={disabled} accessibilityLabel={accessibilityLabel ?? label} />;
  }
  const lipH = danger ? 0 : 4;
  return (
    <Touchable
      onPress={onPress}
      disabled={disabled}
      haptic="medium"
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      style={[styles.gbtn, { height: h + lipH, opacity: disabled ? 0.5 : 1 }]}
    >
      {danger ? (
        <View style={[styles.gbtnFill, styles.gbtnDanger, { height: h }]}>
          {icon ? <Ionicons name={icon} size={small ? 18 : 22} color={S.dangerInk} /> : null}
          <Text style={[styles.gbtnText, styles.gbtnTextDanger, small && styles.gbtnTextSmall]} numberOfLines={1} {...textScale.badge}>
            {label}
          </Text>
        </View>
      ) : (
        <>
          <View style={[styles.gbtnLip, { height: h }]} />
          <LinearGradient colors={S.play} start={TOP} end={BOTTOM} style={[styles.gbtnFill, { height: h }]}>
            {icon ? <Ionicons name={icon} size={small ? 18 : 22} color={S.white} /> : null}
            <Text style={[styles.gbtnText, small && styles.gbtnTextSmall]} numberOfLines={1} {...textScale.badge}>
              {label}
            </Text>
          </LinearGradient>
        </>
      )}
    </Touchable>
  );
}

function Hearts({ profile }: { profile?: PuzzleProfile }) {
  const life = useLifeCountdown(profile);
  const max = profile?.max_lives ?? 5;
  return (
    <View style={styles.heartsRow} accessibilityLabel={`${life.lives} can${life.label && life.label !== "Dolu" ? `, sıradaki ${life.label}` : ""}`}>
      {Array.from({ length: max }, (_, i) => (
        <Ionicons key={i} name={i < life.lives ? "heart" : "heart-outline"} size={22} color={i < life.lives ? S.heart : S.starEmpty} />
      ))}
      {life.label && life.label !== "Dolu" ? (
        <Text style={styles.heartsTimer} {...textScale.badge}>
          +1 · {life.label}
        </Text>
      ) : null}
    </View>
  );
}

/* ═══════════════════════ BAŞLANGIÇ ═══════════════════════ */

export function LevelStartSheet({
  visible,
  onClose,
  module,
  level,
  stock,
  selected,
  onToggleBooster,
  onPlay,
  busy,
  lives,
  profile,
  streak,
}: {
  visible: boolean;
  onClose: () => void;
  module: PuzzleGameModule;
  level: number;
  stock: Record<string, number>;
  selected: string[];
  onToggleBooster: (booster: PuzzleBoosterDef) => void;
  onPlay: () => void;
  busy?: boolean;
  lives: number;
  /** Bu oyunun canları (livesFor) — kalpler ve reklamla can için. */
  profile?: PuzzleProfile;
  /** Üst üste kazanma serisi (yeni sunucu): taçlar + ücretsiz güçlendirici notu. */
  streak?: PuzzleStreak | null;
}) {
  const goal = module.goalSummary(level);
  const pre = module.boosters.filter((b) => b.kind === "pre");
  const th = STAGE_THEMES[module.key];
  const cup = level % 10 === 0;
  return (
    <GameCard
      visible={visible}
      onClose={onClose}
      game={module.key}
      ribbonTop={tierOf(level).toLocaleUpperCase("tr-TR")}
      ribbon={`SEVİYE ${level}`}
      footer={
        lives < 1 ? (
          <View style={styles.footCol}>
            {profile?.ads?.life ? (
              <RewardedAd kind="life" game={module.key} profile={profile} size="lg" variant="primary" />
            ) : profile?.ad_lives ? (
              <WatchAdForLife profile={profile} size="lg" />
            ) : null}
            <GameButton label="CANIN KALMADI" icon="heart-dislike" onPress={onPlay} disabled tone="danger" />
          </View>
        ) : (
          <GameButton label={busy ? "HAZIRLANIYOR…" : "OYNA"} icon="play" onPress={onPlay} disabled={busy} accessibilityLabel={`${level}. seviyeyi oyna`} />
        )
      }
    >
      {cup || goal.badge ? (
        <View style={styles.cupBadge}>
          <Ionicons name="trophy" size={16} color={S.goldDeep} />
          <Text style={styles.cupText} {...textScale.badge}>
            {(goal.badge || "KUPA MAÇI").toLocaleUpperCase("tr-TR")}
          </Text>
        </View>
      ) : null}

      {/* Hedef paneli */}
      <View style={styles.goalPanel}>
        <LinearGradient colors={[th.sky[0], th.sky[2]]} start={TOP} end={BOTTOM} style={StyleSheet.absoluteFill} />
        <Text style={styles.goalHead} {...textScale.badge}>HEDEF</Text>
        <View style={styles.goals}>
          {goal.goals.map((g, i) => (
            <View key={`${g.label}${i}`} style={styles.goal}>
              <View style={styles.goalBubble}>
                <Ionicons name={g.icon as keyof typeof Ionicons.glyphMap} size={28} color={S.white} />
                {g.count != null ? (
                  <View style={styles.goalCount}>
                    <Text style={styles.goalCountText} {...textScale.badge}>{g.count}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.goalLabel} numberOfLines={2} {...textScale.dense}>{g.label}</Text>
            </View>
          ))}
        </View>
        <View style={styles.limitPill}>
          <Ionicons name="hourglass-outline" size={15} color={S.white} />
          <Text style={styles.limitText} {...textScale.badge}>{goal.limit}</Text>
        </View>
      </View>

      {goal.tip ? (
        <View style={styles.tip}>
          <Ionicons name="bulb-outline" size={18} color={S.goldDeep} />
          <Text style={styles.tipText} {...textScale.long}>{goal.tip}</Text>
        </View>
      ) : null}

      {pre.length ? (
        <>
          <Text style={styles.section} {...textScale.badge}>GÜÇLENDİRİCİ SEÇ</Text>
          <View style={styles.boosters}>
            {pre.map((b) => (
              <BoosterBubble
                key={b.key}
                booster={b}
                count={stock[b.key] ?? 0}
                selected={selected.includes(b.key)}
                tint={th.tint}
                onPress={() => onToggleBooster(b)}
              />
            ))}
          </View>
        </>
      ) : null}

      {streak ? (
        <View style={styles.streakBox}>
          <StreakCrowns tier={streak.tier} size={28} />
          <Text style={styles.streakText} {...textScale.dense}>
            {streak.tier > 0
              ? `Galibiyet serisi ${streak.tier}. basamak: bu bölüme ${streak.tier} ücretsiz güçlendiriciyle başlarsın.`
              : streak.next_at != null
                ? `Üst üste ${streak.next_at} galibiyette ücretsiz güçlendirici kazan.`
                : "Üst üste kazan, ücretsiz güçlendirici kazan."}
          </Text>
        </View>
      ) : null}

      <View style={styles.livesBox}>
        <Hearts profile={profile} />
      </View>
    </GameCard>
  );
}

function BoosterBubble({
  booster,
  count,
  selected,
  tint,
  onPress,
}: {
  booster: PuzzleBoosterDef;
  count: number;
  selected: boolean;
  /** Oyunun imza rengi: seçili değilken ikon bu renkte. */
  tint: string;
  onPress: () => void;
}) {
  const reduce = useReduceMotion();
  const lift = useRef(new Animated.Value(selected ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) {
      lift.setValue(selected ? 1 : 0);
      return;
    }
    Animated.spring(lift, { toValue: selected ? 1 : 0, friction: 5, tension: 160, useNativeDriver: true }).start();
  }, [lift, reduce, selected]);
  return (
    <Touchable
      onPress={onPress}
      haptic="selection"
      style={styles.booster}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${booster.title}, ${count} adet${selected ? ", seçildi" : ""}. ${booster.description}`}
    >
      <Animated.View
        style={[
          styles.bubbleWrap,
          { transform: [{ translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }, { scale: lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) }] },
        ]}
      >
        {selected ? (
          <LinearGradient colors={S.play} start={TOP} end={BOTTOM} style={[styles.bubble, styles.bubbleOn]}>
            <Ionicons name={booster.icon as keyof typeof Ionicons.glyphMap} size={28} color={S.white} />
          </LinearGradient>
        ) : (
          <View style={styles.bubble}>
            <Ionicons name={booster.icon as keyof typeof Ionicons.glyphMap} size={28} color={count ? tint : S.cardSoft} />
          </View>
        )}
        <View style={[styles.stockBadge, selected ? styles.stockOn : count ? null : styles.stockZero]}>
          {selected ? (
            <Ionicons name="checkmark" size={14} color={S.white} />
          ) : (
            <Text style={styles.stockText} {...textScale.badge}>{count ? count : "+"}</Text>
          )}
        </View>
      </Animated.View>
      <Text style={styles.boosterName} numberOfLines={2} {...textScale.badge}>{booster.title}</Text>
    </Touchable>
  );
}

/* ═══════════════════════ SONUÇ ═══════════════════════ */

export function ResultSheet({
  visible,
  won,
  stars,
  level,
  coins,
  firstClear,
  starsGained,
  summary,
  onNext,
  onRetry,
  onMap,
  livesLeft,
  profile,
  game = "uclu",
  reward,
  offline,
}: {
  visible: boolean;
  won: boolean;
  stars: number;
  level: number;
  coins: number;
  firstClear: boolean;
  /** Şehre bu seviyeden eklenen yıldız (tekrar oyunda yalnız artış; eski sunucuda yok). */
  starsGained?: number | null;
  summary?: string;
  onNext: () => void;
  onRetry: () => void;
  onMap: () => void;
  livesLeft: number;
  /** Kaybedip canı biten oyuncuya "Reklam izle · +1 can" (bu oyunun canı). */
  profile?: PuzzleProfile;
  game?: PuzzleGameKey;
  /** Sunucu ödülü: hediyeler (sandık açılışı), seri ve reklamla 2× jeton (yeni sunucu). */
  reward?: FinishReward | null;
  /** Çevrimdışı bitti: sonuç internet gelince kaydedilecek. */
  offline?: boolean;
}) {
  const [doubled, setDoubled] = React.useState(0);
  const gifts = reward?.gifts ?? [];
  const adDouble = reward?.ad_double;
  return (
    <GameCard
      visible={visible}
      onClose={onMap}
      closable={false}
      game={game}
      ribbonTop={`SEVİYE ${level}`}
      ribbon={won ? (level % 10 === 0 ? "KUPA SENİN!" : "TEBRİKLER!") : "OLMADI!"}
      footer={
        <View style={styles.footCol}>
          {!won && livesLeft < 1 && profile?.ads?.life ? (
            <RewardedAd kind="life" game={game} profile={profile} />
          ) : !won && livesLeft < 1 && profile?.ad_lives ? (
            <WatchAdForLife profile={profile} />
          ) : null}
          {won && adDouble && !doubled && !offline ? (
            <RewardedAd
              kind="double_coins"
              game={game}
              profile={profile}
              rewardText={`2× jeton (+${adDouble.coins})`}
              requireQuota={false}
              onRewarded={(res) => setDoubled(res.reward?.coins ?? adDouble.coins)}
            />
          ) : null}
          {won ? (
            <GameButton label={`${level + 1}. SEVİYE`} icon="arrow-forward" onPress={onNext} />
          ) : (
            <GameButton label={livesLeft > 0 ? "TEKRAR DENE" : "CAN YOK"} icon="refresh" onPress={onRetry} disabled={livesLeft < 1} />
          )}
          <Touchable onPress={onMap} style={styles.mapLink} accessibilityRole="button" haptic="light">
            <Ionicons name="map-outline" size={16} color={S.cardSoft} />
            <Text style={styles.mapLinkText} {...textScale.dense}>Haritaya dön</Text>
          </Touchable>
        </View>
      }
    >
      {won ? (
        <>
          <View style={styles.starRow}>
            <View pointerEvents="none" style={styles.burstWrap}>
              <Sunburst size={260} color={S.gold} opacity={0.16} />
            </View>
            {[1, 2, 3].map((n) => (
              <BigStar key={n} index={n} lit={n <= stars} visible={visible} />
            ))}
          </View>
          <View style={styles.rewards}>
            <Reward icon="disc" tint={S.gold} value={`+${coins + doubled}`} label={doubled ? "jeton · 2×" : "jeton"} />
            {(starsGained ?? (firstClear ? stars : 0)) > 0 ? <Reward icon="star" tint={S.gold} value={`+${starsGained ?? stars}`} label="şehir yıldızı" /> : null}
          </View>
        </>
      ) : (
        <View style={styles.lost}>
          <View style={styles.lostHeart}>
            <Ionicons name="heart-dislike" size={56} color={S.heart} />
          </View>
          <Text style={styles.lostText} {...textScale.long}>
            1 can gitti. {livesLeft > 0 ? `Bu oyunda ${livesLeft} canın kaldı.` : "Can dolunca, reklam izleyerek ya da mağazadan doldurup devam et."}
          </Text>
          <Hearts profile={profile} />
        </View>
      )}
      {won && reward?.streak ? (
        <View style={styles.streakBox}>
          <StreakCrowns tier={reward.streak.tier} size={28} />
          <Text style={styles.streakText} {...textScale.dense}>
            {reward.streak.wins} galibiyet serisi{reward.streak.tier > 0 ? ` · sıradaki bölümde ${reward.streak.tier} ücretsiz güçlendirici` : ""}
          </Text>
        </View>
      ) : null}
      {won && gifts.length ? (
        <View style={styles.gifts}>
          {gifts.map((g, i) => (
            <GiftReveal key={`${g.kind}${i}`} gift={g} index={i} visible={visible} />
          ))}
        </View>
      ) : null}
      {offline ? (
        <View style={styles.offline}>
          <Ionicons name="cloud-offline" size={16} color={S.cardSoft} />
          <Text style={styles.offlineText} {...textScale.dense}>Çevrimdışı oynadın: sonucun internet gelince kaydedilecek.</Text>
        </View>
      ) : null}
      {summary ? <Text style={styles.summary} {...textScale.long}>{summary}</Text> : null}
    </GameCard>
  );
}

/** Hediye / sandık açılışı: sandık sallanır, kapak açılır, içindekiler belirir (sonlu animasyon). */
function GiftReveal({ gift, index, visible }: { gift: PuzzleGift; index: number; visible: boolean }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  const [open, setOpen] = React.useState(reduce);
  useEffect(() => {
    if (!visible) return undefined;
    if (reduce) {
      v.setValue(1);
      setOpen(true);
      return undefined;
    }
    v.setValue(0);
    setOpen(false);
    const anim = Animated.sequence([
      Animated.delay(1400 + index * 500),
      Animated.timing(v, { toValue: 0.5, duration: 420, useNativeDriver: true }),
      Animated.spring(v, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }),
    ]);
    const id = setTimeout(() => setOpen(true), 1400 + index * 500 + 420);
    anim.start();
    return () => {
      clearTimeout(id);
      anim.stop();
    };
  }, [index, reduce, v, visible]);
  const shake = v.interpolate({ inputRange: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 1], outputRange: ["0deg", "-8deg", "8deg", "-6deg", "6deg", "0deg", "0deg"] });
  const pop = v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.9, 1, 1.08] });
  const parts = [
    gift.coins ? `+${gift.coins} jeton` : "",
    gift.stars ? `+${gift.stars} yıldız` : "",
    gift.boosters ? `${Object.values(gift.boosters).reduce((a, b) => a + b, 0)} güçlendirici` : "",
  ].filter(Boolean);
  return (
    <View style={styles.gift} accessibilityLabel={`${gift.title}: ${parts.join(", ")}`}>
      <Animated.View style={{ transform: [{ rotate: shake }, { scale: pop }] }}>
        {gift.kind === "streak" ? (
          <View style={styles.giftCrown}>
            <Ionicons name="trophy" size={30} color={S.goldDeep} />
          </View>
        ) : (
          <ChestIcon size={54} open={open} />
        )}
      </Animated.View>
      {open ? <SparkleBurst trigger={open ? 1 : 0} radius={36} color={S.gold} /> : null}
      <Text style={styles.giftTitle} numberOfLines={2} {...textScale.badge}>{gift.title}</Text>
      <Text style={styles.giftBody} numberOfLines={2} {...textScale.badge}>{open ? parts.join(" · ") || "Hediye" : "Açılıyor…"}</Text>
    </View>
  );
}

function BigStar({ index, lit, visible }: { index: number; lit: boolean; visible: boolean }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (!visible) return;
    if (reduce) {
      v.setValue(1);
      return;
    }
    v.setValue(0);
    Animated.sequence([
      Animated.delay(300 + index * 300),
      Animated.spring(v, { toValue: 1, friction: 6, tension: 110, useNativeDriver: true }),
    ]).start();
  }, [index, reduce, v, visible]);
  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [1.6, 1] });
  const [spark, setSpark] = React.useState(0);
  useEffect(() => {
    if (!visible || !lit) return undefined;
    const id = setTimeout(() => setSpark((n) => n + 1), 300 + index * 300 + 160);
    return () => clearTimeout(id);
  }, [visible, lit, index]);
  const big = index === 2;
  return (
    <Animated.View
      style={[
        big ? styles.starBig : styles.starSide,
        { opacity: v, transform: [{ scale }, { rotate: v.interpolate({ inputRange: [0, 1], outputRange: [index === 1 ? "-24deg" : "24deg", index === 1 ? "-8deg" : index === 3 ? "8deg" : "0deg"] }) }] },
      ]}
    >
      <Ionicons name="star" size={big ? 76 : 56} color={lit ? S.gold : S.starEmpty} />
      {lit && big ? <SparkleBurst trigger={spark} radius={60} color={S.gold} /> : null}
    </Animated.View>
  );
}

function Reward({ icon, tint, value, label }: { icon: keyof typeof Ionicons.glyphMap; tint: string; value: string; label: string }) {
  return (
    <View style={styles.reward}>
      <Ionicons name={icon} size={22} color={tint} />
      <View>
        <Text style={styles.rewardValue} {...textScale.badge}>{value}</Text>
        <Text style={styles.rewardLabel} {...textScale.badge}>{label}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dim: { flex: 1, backgroundColor: TOON.scrim, alignItems: "center", justifyContent: "center", paddingVertical: space.xl },
  cardWrap: {},
  frame: { borderRadius: radius.xxl, padding: 5, backgroundColor: TOON.yellow.grad[1], borderWidth: 2, borderColor: TOON.yellow.lip },
  toonHead: { paddingVertical: space.md, paddingHorizontal: space.huge, alignItems: "center" },
  card: { flexShrink: 1, marginTop: space.sm, borderRadius: radius.xl, overflow: "hidden", backgroundColor: TOON.cream.grad[0] },
  cardBody: { paddingTop: space.lg, paddingHorizontal: space.lg, paddingBottom: space.md, gap: space.md },
  cardFoot: { paddingHorizontal: space.lg, paddingBottom: space.lg, paddingTop: space.xs },
  close: { position: "absolute", top: -10, right: -8 },
  closeFace: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  footCol: { gap: space.sm },

  cupBadge: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    backgroundColor: S.goldSoft,
  },
  cupText: { ...type.micro, fontFamily: fonts.bold, color: S.goldDeep, letterSpacing: 1 },
  goalPanel: { borderRadius: radius.xl, overflow: "hidden", paddingVertical: space.md, paddingHorizontal: space.sm, alignItems: "center", gap: space.sm },
  goalHead: { ...type.micro, fontFamily: fonts.bold, color: S.inkSoft, letterSpacing: 2 },
  goals: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: space.md },
  goal: { alignItems: "center", gap: space.xs, width: 86 },
  goalBubble: {
    width: 58,
    height: 58,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: S.glassStrong,
    borderWidth: 1,
    borderColor: S.glassEdge,
  },
  goalCount: {
    position: "absolute",
    bottom: -8,
    minWidth: 28,
    paddingHorizontal: space.xs,
    height: 22,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: S.white,
  },
  goalCountText: { ...type.label, fontFamily: fonts.bold, color: S.cardInk },
  goalLabel: { ...type.caption, fontFamily: fonts.semibold, color: S.ink, textAlign: "center", marginTop: space.xs },
  limitPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xxs,
    borderRadius: radius.pill,
    backgroundColor: S.glass,
  },
  limitText: { ...type.label, fontFamily: fonts.bold, color: S.white },
  tip: { flexDirection: "row", gap: space.sm, alignItems: "center", paddingVertical: space.sm, paddingHorizontal: space.md, borderRadius: radius.lg, backgroundColor: S.tip },
  tipText: { ...type.bodySm, color: S.tipInk, flex: 1 },
  section: { ...type.micro, fontFamily: fonts.bold, color: S.cardSoft, letterSpacing: 1.5, textAlign: "center", marginTop: space.xs },
  boosters: { flexDirection: "row", justifyContent: "center", flexWrap: "wrap", gap: space.md },
  booster: { alignItems: "center", gap: space.xs, width: 80 },
  bubbleWrap: { width: 64, height: 64 },
  bubble: { width: 64, height: 64, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: S.panel, borderWidth: 1, borderColor: S.panelEdge },
  bubbleOn: { borderColor: S.playLip },
  stockBadge: {
    position: "absolute",
    top: -2,
    right: -2,
    minWidth: 24,
    height: 24,
    paddingHorizontal: space.xs,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: S.cardInk,
    borderWidth: 2,
    borderColor: S.white,
  },
  stockOn: { backgroundColor: S.check },
  stockZero: { backgroundColor: S.cardSoft },
  stockText: { ...type.micro, fontFamily: fonts.bold, color: S.white },
  boosterName: { ...type.micro, fontFamily: fonts.semibold, color: S.cardInk, textAlign: "center" },
  livesBox: { alignItems: "center", paddingVertical: space.xxs },
  heartsRow: { flexDirection: "row", alignItems: "center", gap: space.xxs, paddingVertical: space.xs },
  heartsTimer: { ...type.label, fontFamily: fonts.bold, color: S.cardSoft, marginLeft: space.sm },

  gbtn: { alignSelf: "stretch" },
  gbtnLip: { position: "absolute", top: 4, left: 0, right: 0, borderRadius: radius.xl, backgroundColor: S.playLip },
  gbtnFill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
    borderRadius: radius.xl,
    overflow: "hidden",
  },
  gbtnDanger: { backgroundColor: S.dangerSoft },
  gbtnText: { ...type.h3, fontFamily: fonts.bold, color: S.white, letterSpacing: 1 },
  gbtnTextDanger: { color: S.dangerInk },
  gbtnTextSmall: { ...type.label, fontFamily: fonts.bold },
  mapLink: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.xs, paddingVertical: space.xs },
  mapLinkText: { ...type.label, color: S.cardSoft },

  starRow: { flexDirection: "row", justifyContent: "center", alignItems: "flex-end", gap: space.sm, height: 104 },
  burstWrap: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  starBig: { marginBottom: space.lg },
  starSide: {},
  rewards: { flexDirection: "row", justifyContent: "center", flexWrap: "wrap", gap: space.sm },
  reward: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.lg,
    backgroundColor: S.panel,
  },
  rewardValue: { ...type.h3, fontFamily: fonts.bold, color: S.cardInk },
  rewardLabel: { ...type.micro, color: S.cardSoft },
  lost: { alignItems: "center", gap: space.md, paddingVertical: space.xs },
  lostHeart: { width: 88, height: 88, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: S.dangerSoft },
  lostText: { ...type.body, color: S.cardInk, textAlign: "center" },
  summary: { ...type.bodySm, color: S.cardSoft, textAlign: "center" },
  streakBox: { alignItems: "center", gap: space.xs, padding: space.sm, borderRadius: radius.lg, backgroundColor: S.panel },
  streakText: { ...type.caption, fontFamily: fonts.semibold, color: S.cardInk, textAlign: "center" },
  gifts: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: space.sm },
  gift: { width: 100, alignItems: "center", gap: 2, paddingVertical: space.sm, borderRadius: radius.lg, backgroundColor: S.goldSoft },
  giftCrown: { width: 54, height: 54, alignItems: "center", justifyContent: "center" },
  giftTitle: { ...type.micro, fontFamily: fonts.bold, color: S.cardInk, textAlign: "center" },
  giftBody: { ...type.micro, color: S.goldDeep, textAlign: "center" },
  offline: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.xs, paddingVertical: space.xs, paddingHorizontal: space.sm, borderRadius: radius.lg, backgroundColor: S.panel },
  offlineText: { ...type.caption, color: S.cardSoft, flexShrink: 1 },
});
