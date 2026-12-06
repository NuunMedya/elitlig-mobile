/**
 * OYUN MERKEZİ PARÇALARI — "IŞIK" (2026-12 v5).
 *
 * v4'ün çizgi film dili (kalın koyu kontur, çıkartma ikon, ışın üçgenleri)
 * kaldırıldı. Her parça hacmini IŞIKTAN alır, hiçbir yerde koyu çizgi yok:
 *   · Glow      parçanın altında kendi renginde yumuşak ışıma (renkli gölge)
 *   · Gloss     3 duraklı gradyan + üstte cila + ince açık kenar + alt gölge
 *   · Pearl     inci gibi parlak küre; glif oyunun koyu renginde
 *   · GameText  tombul oyun yazısı, yumuşak gölgeli
 *
 * Ekran parçaları: HubTopBar · RewardBubble · CityStrip · FeatureDeck ·
 * CategoryTabs · GameTile · HubNav · Rise. Renkler `HUB.park`; çıplak hex yok.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, ScrollView, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import Svg, { Circle, Defs, Ellipse, RadialGradient, Stop } from "react-native-svg";

import { useGid } from "@/components/gamehome/GameArt";
import { Bob, Shimmer } from "@/components/gamehome/GameMotion";
import { Touchable, useReduceMotion } from "@/components/ui";
import { HUB } from "@/lib/game/hubPalette";
import { fonts, radius, space, textScale, touchSlop, type } from "@/theme";

const P = HUB.park;
const TOP = { x: 0.5, y: 0 } as const;
const BOTTOM = { x: 0.5, y: 1 } as const;
const DIAG_A = { x: 0.15, y: 0 } as const;
const DIAG_B = { x: 0.85, y: 1 } as const;

type Glyph = keyof typeof Ionicons.glyphMap;
type Fill = readonly [string, string] | readonly [string, string, string];

/* ═══════════════════════ YAZI ═══════════════════════ */

export function GameText({ size = 16, style, children, lines = 1, ink }: { size?: number; style?: StyleProp<TextStyle>; children: React.ReactNode; lines?: number; ink?: string }) {
  return (
    <Text
      numberOfLines={lines}
      {...textScale.badge}
      style={[
        styles.gameText,
        { fontSize: size, lineHeight: Math.round(size * 1.2), textShadowRadius: Math.max(3, size / 4), textShadowOffset: { width: 0, height: Math.max(1, size / 12) } },
        ink ? { color: ink, textShadowColor: P.glossSoft } : null,
        style,
      ]}
    >
      {children}
    </Text>
  );
}

/* ═══════════════════════ IŞIMA ═══════════════════════ */

/** Parçanın arkasında kendi renginde yumuşak ışıma. Ebeveyn kırpmamalı. */
export const Glow = React.memo(function Glow({ color, width, height, spread = 18, dy = 8, strength = 0.6 }: { color: string; width: number; height: number; spread?: number; dy?: number; strength?: number }) {
  const id = useGid("glow");
  const W = width + spread * 2;
  const H = height + spread * 2;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: -spread, top: -spread + dy, width: W, height: H }}>
      <Svg width={W} height={H}>
        <Defs>
          <RadialGradient id={id} cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0" stopColor={color} stopOpacity={strength} />
            <Stop offset="0.72" stopColor={color} stopOpacity={strength * 0.75} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={W / 2} cy={H / 2} rx={W / 2} ry={H / 2} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
});

/* ═══════════════════════ PARLAK YÜZEY ═══════════════════════ */

/** Gradyan gövde + üst cila + açık kenar + alt gölge. Çocuklar üstte. */
export function Gloss({ colors, rounded, style, children, sheen = 0.48 }: { colors: Fill; rounded: number; style?: StyleProp<ViewStyle>; children?: React.ReactNode; sheen?: number }) {
  return (
    <View style={[{ borderRadius: rounded, overflow: "hidden" }, style]}>
      <LinearGradient colors={colors as unknown as [string, string, ...string[]]} start={DIAG_A} end={DIAG_B} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={[P.shadeClear, P.shade]} start={{ x: 0.5, y: 0.55 }} end={BOTTOM} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <LinearGradient colors={[P.gloss, P.glossClear]} start={TOP} end={BOTTOM} style={[styles.sheen, { height: `${sheen * 100}%`, borderTopLeftRadius: rounded, borderTopRightRadius: rounded }]} pointerEvents="none" />
      {children}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: rounded, borderWidth: 1.5, borderColor: P.rim }]} />
    </View>
  );
}

/* ═══════════════════════ İNCİ KÜRE ═══════════════════════ */

/** Parlak inci küre + koyu renkli glif: düz ikon yerine hacimli, ışıklı nesne. */
export const Pearl = React.memo(function Pearl({ icon, size, ink, tint }: { icon: Glyph; size: number; ink: string; tint?: string }) {
  const id = useGid("pearl");
  const edge = tint ?? P.pearl[2];
  const pad = Math.round(size * 0.2);
  return (
    <View style={{ width: size, height: size }} pointerEvents="none">
      {/* Düşen gölge: kürenin altında koyu, yumuşak elips (hacim hissi) */}
      <Svg width={size + pad * 2} height={size * 0.5} style={{ position: "absolute", left: -pad, top: size * 0.72 }}>
        <Defs>
          <RadialGradient id={`${id}s`} cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0" stopColor={P.shadowInk} stopOpacity={0.42} />
            <Stop offset="1" stopColor={P.shadowInk} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={(size + pad * 2) / 2} cy={size * 0.25} rx={(size + pad * 2) / 2} ry={size * 0.25} fill={`url(#${id}s)`} />
      </Svg>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={`${id}b`} cx="0.4" cy="0.32" r="0.72">
            <Stop offset="0" stopColor={P.pearl[0]} />
            <Stop offset="0.5" stopColor={P.pearl[1]} />
            <Stop offset="0.86" stopColor={edge} />
            <Stop offset="1" stopColor={ink} stopOpacity={0.55} />
          </RadialGradient>
          <RadialGradient id={`${id}h`} cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0" stopColor={P.white} stopOpacity={1} />
            <Stop offset="1" stopColor={P.white} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id}b)`} />
        <Ellipse cx={size * 0.38} cy={size * 0.24} rx={size * 0.22} ry={size * 0.12} fill={`url(#${id}h)`} />
      </Svg>
      <View style={styles.pearlGlyph}>
        <Ionicons name={icon} size={Math.round(size * 0.5)} color={ink} style={styles.glyphShadow} />
      </View>
    </View>
  );
});

/* ═══════════════════════ PARLAK DÜĞME ═══════════════════════ */

export function ShinyPill({ label, icon, height = 34, tone = "play" }: { label: string; icon?: Glyph; height?: number; tone?: "play" | "gold" }) {
  const fill = tone === "gold" ? P.gold : P.play;
  const glow = tone === "gold" ? P.goldGlow : P.playGlow;
  const ink = tone === "gold" ? P.goldInk : undefined;
  return (
    <View pointerEvents="none" style={styles.pillWrap}>
      <Glow color={glow} width={height * 3} height={height} spread={8} dy={4} strength={0.5} />
      <Gloss colors={fill} rounded={height / 2} style={[styles.pill, { height }]}>
        {icon ? <Ionicons name={icon} size={Math.round(height * 0.45)} color={ink ?? P.white} style={styles.pillIcon} /> : null}
        <GameText size={Math.round(height * 0.44)} ink={ink}>
          {label}
        </GameText>
      </Gloss>
    </View>
  );
}

/* ═══════════════════════ ÜST ŞERİT ═══════════════════════ */

const fmtShort = (n: number) => (n < 10_000 ? n.toLocaleString("tr-TR") : `${(Math.floor(n / 100) / 10).toLocaleString("tr-TR")}B`);

export function HubTopBar({ onBack, coins, stars, onCoins, onStars, onSettings }: { onBack: () => void; coins: number | null; stars: number | null; onCoins?: () => void; onStars?: () => void; onSettings: () => void }) {
  return (
    <View style={styles.top}>
      <Touchable onPress={onBack} hitSlop={touchSlop(40)} haptic="light" feedback="icon" accessibilityRole="button" accessibilityLabel="Geri" style={styles.round}>
        <Ionicons name="chevron-back" size={24} color={P.white} />
      </Touchable>
      <Touchable onPress={onCoins} disabled={!onCoins} haptic="selection" feedback="chip" accessibilityRole="button" accessibilityLabel={`Jeton ${coins ?? 0}`} style={styles.cap}>
        <Pearl icon="ellipse" size={30} ink={P.gold[2]} tint={P.gold[0]} />
        <GameText size={17} style={styles.capText}>
          {coins != null ? fmtShort(coins) : "–"}
        </GameText>
      </Touchable>
      <Touchable onPress={onStars} disabled={!onStars} haptic="selection" feedback="chip" accessibilityRole="button" accessibilityLabel={`Yıldız ${stars ?? 0}`} style={styles.cap}>
        <Pearl icon="star" size={30} ink={P.gold[2]} tint={P.gold[0]} />
        <GameText size={17} style={styles.capText}>
          {stars != null ? fmtShort(stars) : "–"}
        </GameText>
      </Touchable>
      <Touchable onPress={onSettings} hitSlop={touchSlop(40)} haptic="light" feedback="icon" accessibilityRole="button" accessibilityLabel="Ayarlar" style={styles.round}>
        <Ionicons name="settings-sharp" size={22} color={P.white} />
      </Touchable>
    </View>
  );
}

/* ═══════════════════════ ÖDÜL KÜRESİ ═══════════════════════ */

export function RewardBubble({ icon, ink, label, ready, onPress, delay = 0, size = 54 }: { icon: Glyph; ink: string; label: string; ready: boolean; onPress: () => void; delay?: number; size?: number }) {
  return (
    <Touchable onPress={onPress} haptic="selection" feedback="icon" accessibilityRole="button" accessibilityLabel={ready ? `${label}, alınacak ödül var` : label} style={styles.reward}>
      <Bob active={ready} delay={delay}>
        <View style={{ width: size + 6, height: size + 6, paddingTop: 6 }}>
          <Pearl icon={icon} size={size} ink={ink} />
          {ready ? (
            <View style={styles.badge}>
              <LinearGradient colors={P.badge} start={TOP} end={BOTTOM} style={[StyleSheet.absoluteFill, styles.badgeFill]} />
              <Text style={styles.badgeText} {...textScale.badge}>
                !
              </Text>
            </View>
          ) : null}
        </View>
      </Bob>
      <GameText size={12}>{label}</GameText>
    </Touchable>
  );
}

/* ═══════════════════════ KULÜP ŞEHRİ ŞERİDİ ═══════════════════════ */

export function CityStrip({ title, progress, progressText, claim, signedIn, onOpen, width }: { title: string; progress: number; progressText: string; claim: number; signedIn: boolean; onOpen: () => void; width: number }) {
  const pct = Math.max(0, Math.min(1, progress));
  const H = 72;
  return (
    <Touchable onPress={onOpen} haptic="selection" feedback="card" accessibilityRole="button" accessibilityLabel={`Kulüp Şehri: ${title}. ${progressText}`} style={{ height: H }}>
      <Glow color={P.panelGlow} width={width} height={H} spread={14} dy={8} strength={0.55} />
      <Gloss colors={P.panel} rounded={radius.xxl} style={[styles.city, { height: H }]}>
        <Pearl icon="business" size={48} ink={P.panel[2]} />
        <View style={styles.cityBody}>
          <Text style={styles.cityOver} {...textScale.badge}>
            KULÜP ŞEHRİN
          </Text>
          <GameText size={17}>{title}</GameText>
          <View style={styles.track}>
            <View style={[styles.bar, { width: `${Math.max(pct * 100, pct > 0 ? 6 : 0)}%` }]}>
              <LinearGradient colors={P.gold} start={TOP} end={BOTTOM} style={StyleSheet.absoluteFill} />
              <LinearGradient colors={[P.gloss, P.glossClear]} start={TOP} end={BOTTOM} style={styles.barGloss} />
            </View>
            <Text style={styles.trackText} numberOfLines={1} {...textScale.badge}>
              {progressText}
            </Text>
          </View>
        </View>
        {signedIn && claim > 0 ? (
          <Bob amount={2}>
            <ShinyPill label={`+${claim}`} icon="star" tone="gold" height={34} />
          </Bob>
        ) : (
          <Ionicons name="chevron-forward" size={22} color={P.white} />
        )}
      </Gloss>
    </Touchable>
  );
}

/* ═══════════════════════ VİTRİN ═══════════════════════ */

export interface Feature {
  key: string;
  tag: string;
  title: string;
  sub: string;
  icon: Glyph;
  colors: readonly [string, string, string];
  cta: string;
  onPress: () => void;
}

export function FeatureDeck({ items, width }: { items: Feature[]; width: number }) {
  const [page, setPage] = useState(0);
  const gap = space.md;
  return (
    <View style={styles.deck}>
      <ScrollView
        horizontal
        snapToInterval={width + gap}
        decelerationRate="fast"
        disableIntervalMomentum
        showsHorizontalScrollIndicator={false}
        style={styles.deckScroll}
        contentContainerStyle={[styles.deckRow, { gap }]}
        onScroll={(e) => {
          const p = Math.round(e.nativeEvent.contentOffset.x / (width + gap));
          if (p !== page) setPage(p);
        }}
        scrollEventThrottle={32}
      >
        {items.map((f, i) => (
          <FeatureCard key={f.key} f={f} width={width} first={i === 0} />
        ))}
      </ScrollView>
      <View style={styles.dots}>
        {items.map((f, i) => (
          <View key={f.key} style={[styles.dot, i === page ? styles.dotOn : null]} />
        ))}
      </View>
    </View>
  );
}

function FeatureCard({ f, width, first }: { f: Feature; width: number; first: boolean }) {
  const H = 138;
  return (
    <Touchable onPress={f.onPress} haptic="medium" feedback="card" accessibilityRole="button" accessibilityLabel={`${f.title}. ${f.sub}`} style={{ width, height: H }}>
      <Glow color={f.colors[2]} width={width} height={H} spread={14} dy={10} strength={0.55} />
      <Gloss colors={f.colors} rounded={radius.xxl + 2} style={[styles.feature, { height: H }]} sheen={0.42}>
        <View style={[styles.featureLight, { left: width - 190 }]} pointerEvents="none">
          <Glow color={P.white} width={160} height={160} spread={0} dy={0} strength={0.16} />
        </View>
        <View style={styles.featureText}>
          <View style={styles.featureTag}>
            <Text style={styles.featureTagText} {...textScale.badge}>
              {f.tag}
            </Text>
          </View>
          <GameText size={25}>{f.title}</GameText>
          <Text style={styles.featureSub} numberOfLines={2} {...textScale.badge}>
            {f.sub}
          </Text>
          <View style={styles.featureCta}>
            <ShinyPill label={f.cta} icon="play" height={32} />
          </View>
        </View>
        <Bob active={first} amount={3} style={styles.featureArt}>
          <Pearl icon={f.icon} size={86} ink={f.colors[2]} />
        </Bob>
        <Shimmer active={first} width={width} rounded={radius.xxl + 2} />
      </Gloss>
    </Touchable>
  );
}

/* ═══════════════════════ SEKMELER ═══════════════════════ */

export interface TabDef<K extends string> {
  key: K;
  label: string;
  icon: Glyph;
  count: number;
}

export function CategoryTabs<K extends string>({ tabs, value, onChange }: { tabs: TabDef<K>[]; value: K; onChange: (k: K) => void }) {
  return (
    <View style={styles.tabs} accessibilityRole="tablist">
      {tabs.map((t) => {
        const on = t.key === value;
        return (
          <Touchable
            key={t.key}
            onPress={() => onChange(t.key)}
            haptic="selection"
            feedback="chip"
            style={styles.tab}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${t.label}, ${t.count} oyun`}
          >
            {on ? (
              <Gloss colors={P.pearl} rounded={radius.lg} style={StyleSheet.absoluteFill} sheen={0.5}>
                <View />
              </Gloss>
            ) : null}
            <Ionicons name={t.icon} size={19} color={on ? P.tabOnInk : P.tabIcon} />
            <GameText size={12} ink={on ? P.tabOnInk : undefined}>
              {t.label}
            </GameText>
          </Touchable>
        );
      })}
    </View>
  );
}

/* ═══════════════════════ OYUN KAROSU ═══════════════════════ */

export interface TileMeta {
  /** Karo altındaki kısa satır (bölüm, rekor …). */
  line: string;
  stars: number | null;
  lives?: number | null;
  /** Sol üstte vurgulu rozet (DÜELLO, BUGÜN, ONLINE …). */
  flag?: string | null;
  /** Alınacak bir şey var: ışıltı. */
  hot?: boolean;
}

export const GameTile = React.memo(function GameTile({
  title,
  icon,
  colors,
  meta,
  width,
  onPress,
  onFlag,
  accessibilityLabel,
}: {
  title: string;
  icon: Glyph;
  colors: readonly [string, string];
  meta: TileMeta;
  width: number;
  onPress: () => void;
  onFlag?: () => void;
  accessibilityLabel: string;
}) {
  const H = Math.round(width * 1.16);
  const orb = Math.round(width * 0.54);
  const fill = [colors[0], colors[1], colors[1]] as const;
  // Gölge katmanı Gloss içinde: alt kısım koyulaşır, renk doygun kalır.
  const flag = meta.flag ? (
    <View style={styles.flag}>
      <LinearGradient colors={P.badge} start={TOP} end={BOTTOM} style={[StyleSheet.absoluteFill, styles.flagFill]} />
      <Text style={styles.flagText} {...textScale.badge}>
        {meta.flag}
      </Text>
    </View>
  ) : null;
  return (
    <Touchable onPress={onPress} haptic="selection" feedback="card" accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={{ width, height: H }}>
      <Glow color={colors[1]} width={width} height={H} spread={10} dy={8} strength={0.45} />
      <Gloss colors={fill} rounded={radius.xxl} style={{ height: H }} sheen={0.45}>
        <View style={[styles.tileLight, { top: H * 0.06, left: width * 0.05, width: width * 0.9, height: width * 0.9 }]} pointerEvents="none">
          <Glow color={P.white} width={width * 0.9} height={width * 0.9} spread={0} dy={0} strength={0.14} />
        </View>
        <View style={[styles.tileArt, { top: H * 0.13 }]}>
          <Pearl icon={icon} size={orb} ink={colors[1]} tint={colors[0]} />
        </View>
        <LinearGradient colors={[P.shadeClear, P.shade]} start={TOP} end={BOTTOM} style={styles.tileFoot} pointerEvents="none" />
        <View style={styles.tileText}>
          <GameText size={title.length > 12 ? (width < 108 ? 12 : 13) : width < 108 ? 14 : 15}>{title}</GameText>
          <Text style={styles.tileLine} numberOfLines={1} {...textScale.badge}>
            {meta.line}
          </Text>
        </View>
        <Shimmer active={Boolean(meta.hot)} width={width} rounded={radius.xxl} />
      </Gloss>
      <View style={styles.tileChips} pointerEvents="box-none">
        {flag ? (
          onFlag ? (
            <Touchable onPress={onFlag} haptic="selection" feedback="chip" hitSlop={8} accessibilityRole="button" accessibilityLabel={`${title}: ${meta.flag}`}>
              {flag}
            </Touchable>
          ) : (
            flag
          )
        ) : meta.lives != null ? (
          <View style={styles.chip}>
            <Ionicons name="heart" size={11} color={P.heart} />
            <Text style={styles.chipText} {...textScale.badge}>
              {meta.lives}
            </Text>
          </View>
        ) : (
          <View />
        )}
        {meta.stars != null ? (
          <View style={styles.chip}>
            <Ionicons name="star" size={11} color={P.star} />
            <Text style={styles.chipText} {...textScale.badge}>
              {meta.stars > 999 ? `${Math.floor(meta.stars / 1000)}B` : meta.stars}
            </Text>
          </View>
        ) : null}
      </View>
    </Touchable>
  );
});

/* ═══════════════════════ ALT MENÜ ═══════════════════════ */

export interface NavItem {
  key: string;
  label: string;
  icon: Glyph;
  onPress: () => void;
  badge?: boolean;
}

export function HubNav({ left, right, center, bottomInset }: { left: NavItem[]; right: NavItem[]; center: NavItem; bottomInset: number }) {
  return (
    <View style={[styles.nav, { paddingBottom: Math.max(bottomInset, space.sm) }]}>
      <LinearGradient colors={P.nav} start={TOP} end={BOTTOM} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={[P.glossSoft, P.glossClear]} start={TOP} end={BOTTOM} style={styles.navSheen} />
      <View style={styles.navRim} />
      <View style={styles.navRow}>
        {left.map((it) => (
          <NavButton key={it.key} item={it} />
        ))}
        <Touchable onPress={center.onPress} haptic="light" feedback="icon" style={styles.navCenter} accessibilityRole="button" accessibilityLabel={center.label} accessibilityState={{ selected: true }}>
          <View style={styles.navOrb}>
            <Glow color={P.goldGlow} width={64} height={64} spread={14} dy={4} strength={0.7} />
            <Gloss colors={P.gold} rounded={32} style={styles.navOrbFill}>
              <Ionicons name={center.icon} size={30} color={P.goldInk} style={styles.glyphShadow} />
            </Gloss>
          </View>
          <GameText size={13}>{center.label}</GameText>
        </Touchable>
        {right.map((it) => (
          <NavButton key={it.key} item={it} />
        ))}
      </View>
    </View>
  );
}

function NavButton({ item }: { item: NavItem }) {
  return (
    <Touchable onPress={item.onPress} haptic="selection" feedback="icon" style={styles.navBtn} accessibilityRole="button" accessibilityLabel={item.badge ? `${item.label}, yeni` : item.label}>
      <View>
        <Ionicons name={item.icon} size={26} color={P.white} style={styles.navGlyph} />
        {item.badge ? <View style={styles.navDot} /> : null}
      </View>
      <GameText size={12}>{item.label}</GameText>
    </Touchable>
  );
}

/* ═══════════════════════ GİRİŞ HAREKETİ ═══════════════════════ */

/** İçeriğin sırayla aşağıdan yükselip gelmesi (bir kez; hareketi azalt → yok). */
export function Rise({ index, children, style }: { index: number; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) return;
    Animated.timing(v, { toValue: 1, duration: 460, delay: 120 + index * 70, easing: Easing.out(Easing.back(1.3)), useNativeDriver: true }).start();
  }, [index, reduce, v]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) }] }]}>{children}</Animated.View>
  );
}

/* ═══════════════════════ STİLLER ═══════════════════════ */

const styles = StyleSheet.create({
  gameText: { fontFamily: fonts.game, color: P.white, textShadowColor: P.textShadow, includeFontPadding: false },
  glyphShadow: { textShadowColor: P.shade, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 4 },
  sheen: { position: "absolute", left: 0, right: 0, top: 0 },

  pearlGlyph: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },

  pillWrap: { alignSelf: "flex-start" },
  pill: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.xs, paddingHorizontal: space.md },
  pillIcon: { textShadowColor: P.shade, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },

  top: { flexDirection: "row", alignItems: "center", gap: space.sm },
  round: { width: 42, height: 42, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: P.glass, borderWidth: 1.5, borderColor: P.glassRim },
  cap: { flex: 1, height: 42, flexDirection: "row", alignItems: "center", gap: space.s, paddingLeft: 5, paddingRight: space.md, borderRadius: radius.pill, backgroundColor: P.glassDeep, borderWidth: 1.5, borderColor: P.glassRim },
  capText: { flexShrink: 1 },

  reward: { alignItems: "center", gap: 2, minWidth: 64 },
  badge: { position: "absolute", top: 0, right: 0, width: 22, height: 22, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", overflow: "hidden", borderWidth: 1.5, borderColor: P.white },
  badgeFill: { borderRadius: radius.pill },
  badgeText: { ...type.numSmStrong, color: P.white },

  city: { flexDirection: "row", alignItems: "center", gap: space.md, paddingLeft: space.md, paddingRight: space.lg },
  cityBody: { flex: 1, minWidth: 0, gap: 1 },
  cityOver: { ...type.nano, letterSpacing: 1.4, color: P.gold[0] },
  track: { marginTop: 3, height: 16, borderRadius: radius.pill, backgroundColor: P.glassDeep, overflow: "hidden", justifyContent: "center" },
  bar: { position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: radius.pill, overflow: "hidden" },
  barGloss: { position: "absolute", left: 0, right: 0, top: 0, height: "55%" },
  trackText: { ...type.micro, fontFamily: fonts.bold, textAlign: "center", color: P.white, textShadowColor: P.textShadow, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },

  deck: { gap: space.sm },
  deckScroll: { overflow: "visible" },
  deckRow: { paddingBottom: 6 },
  dots: { flexDirection: "row", justifyContent: "center", gap: space.xs },
  dot: { width: 8, height: 8, borderRadius: radius.pill, backgroundColor: P.dotOff },
  dotOn: { width: 22, backgroundColor: P.dotOn },

  feature: { flexDirection: "row", alignItems: "center" },
  featureLight: { position: "absolute", top: -12 },
  featureText: { flex: 1, minWidth: 0, paddingLeft: space.lg, gap: 1, alignItems: "flex-start" },
  featureTag: { paddingHorizontal: space.sm, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: P.glassDeep },
  featureTagText: { ...type.micro, fontFamily: fonts.bold, letterSpacing: 1, color: P.white },
  featureSub: { ...type.labelSm, color: P.white, textShadowColor: P.textShadow, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  featureCta: { marginTop: space.sm },
  featureArt: { width: 124, alignItems: "center", justifyContent: "center", paddingRight: space.md },

  tabs: { flexDirection: "row", gap: 3, padding: 4, borderRadius: radius.xl, backgroundColor: P.glassDeep, borderWidth: 1.5, borderColor: P.glassRim },
  tab: { flex: 1, height: 54, alignItems: "center", justifyContent: "center", gap: 1, borderRadius: radius.lg, overflow: "hidden" },

  tileLight: { position: "absolute" },
  tileArt: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  tileFoot: { position: "absolute", left: 0, right: 0, bottom: 0, height: "42%" },
  tileText: { position: "absolute", left: 2, right: 2, bottom: 8, alignItems: "center" },
  tileLine: { ...type.micro, fontFamily: fonts.bold, color: P.white, opacity: 0.95, textShadowColor: P.textShadow, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  tileChips: { position: "absolute", top: 7, left: 7, right: 7, flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  chip: { flexDirection: "row", alignItems: "center", gap: 2, height: 20, paddingHorizontal: 6, borderRadius: radius.pill, backgroundColor: P.chip },
  chipText: { ...type.numSmStrong, color: P.white },
  flag: { height: 20, paddingHorizontal: 7, borderRadius: radius.pill, justifyContent: "center", overflow: "hidden" },
  flagFill: { borderRadius: radius.pill },
  flagText: { ...type.nano, letterSpacing: 0.6, color: P.white },

  nav: { position: "absolute", left: 0, right: 0, bottom: 0, paddingTop: space.xs, borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl },
  navSheen: { position: "absolute", left: 0, right: 0, top: 0, height: 36, borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl },
  navRim: { position: "absolute", left: 0, right: 0, top: 0, height: 1.5, backgroundColor: P.rim },
  navRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-around", paddingHorizontal: space.xs },
  navBtn: { flex: 1, alignItems: "center", paddingVertical: space.xxs },
  navGlyph: { textShadowColor: P.shade, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 5 },
  navDot: { position: "absolute", top: 0, right: -4, width: 12, height: 12, borderRadius: radius.pill, backgroundColor: P.badgeGlow, borderWidth: 2, borderColor: P.white },
  navCenter: { flex: 1.2, alignItems: "center", marginTop: -30 },
  navOrb: { width: 64, height: 64 },
  navOrbFill: { width: 64, height: 64, alignItems: "center", justifyContent: "center" },
});
