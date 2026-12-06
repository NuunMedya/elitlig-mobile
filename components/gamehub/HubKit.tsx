/**
 * OYUN DÜNYASI PARÇALARI — 2026-12 v6 "VİTRİN".
 *
 * Kullanıcı v5'in yalnız renklerini değil yapısını, çizimlerini ve
 * ikonlarını da beğenmedi. v6'da:
 *   · her ikon elde çizilmiş bir NESNE (components/gamehub/Objects.tsx),
 *   · oyunlar 2 sütunlu KOLEKSİYON KARTI: inci çerçeve, renkli sahne
 *     penceresinde spot altında duran oyunun nesnesi, altta koyu başlık,
 *   · üstte büyük SAHNE kartı (nesne kartın dışına taşar),
 *   · başlık yazısı forma sırtı gibi dar, eğik spor yazısı (Barlow Condensed).
 * Hiçbir yerde koyu kontur yok; hacim ışık, cila ve renkli gölgeyle gelir.
 *
 * Parçalar: GameText · Glow · Gloss · ShinyPill · HudBar · DailyDock ·
 * Stage · CategoryTabs · GameCard · HubNav · Rise. Renkler `HUB`.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, ScrollView, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import Svg, { Defs, Ellipse, RadialGradient, Stop } from "react-native-svg";

import { useGid } from "@/components/gamehome/GameArt";
import { Bob, Shimmer } from "@/components/gamehome/GameMotion";
import { Touchable, useReduceMotion } from "@/components/ui";
import { HUB } from "@/lib/game/hubPalette";
import { fonts, radius, space, textScale, touchSlop, type } from "@/theme";

import { CoinObj, GameObject, HeartObj, PadObj, StarObj, type ObjectName } from "./Objects";

const P = HUB.park;
const C = HUB.album;
const TOP = { x: 0.5, y: 0 } as const;
const BOTTOM = { x: 0.5, y: 1 } as const;
const DIAG_A = { x: 0.1, y: 0 } as const;
const DIAG_B = { x: 0.9, y: 1 } as const;

type Fill = readonly [string, string] | readonly [string, string, string];

export const fmtShort = (n: number) => (n < 10_000 ? n.toLocaleString("tr-TR") : `${(Math.floor(n / 100) / 10).toLocaleString("tr-TR")}B`);

/* ═══════════════════════ YAZI ═══════════════════════ */

/** Oyun dünyasının yazısı: dar, eğik spor yazısı; açık zeminde `ink` ile. */
export function GameText({ size = 16, style, children, lines = 1, ink, black = false }: { size?: number; style?: StyleProp<TextStyle>; children: React.ReactNode; lines?: number; ink?: string; black?: boolean }) {
  return (
    <Text
      numberOfLines={lines}
      {...textScale.badge}
      style={[
        styles.gameText,
        black ? styles.gameBlack : null,
        { fontSize: size, lineHeight: Math.round(size * 1.12), textShadowRadius: Math.max(3, size / 5), textShadowOffset: { width: 0, height: Math.max(1, size / 14) } },
        ink ? { color: ink, textShadowColor: P.glossClear } : null,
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

/* ═══════════════════════ PARLAK DÜĞME ═══════════════════════ */

export function ShinyPill({ label, icon, height = 34, tone = "play" }: { label: string; icon?: keyof typeof Ionicons.glyphMap; height?: number; tone?: "play" | "gold" }) {
  const fill = tone === "gold" ? P.gold : P.play;
  const glow = tone === "gold" ? P.goldGlow : P.playGlow;
  const ink = tone === "gold" ? P.goldInk : undefined;
  return (
    <View pointerEvents="none" style={styles.pillWrap}>
      <Glow color={glow} width={height * 3} height={height} spread={8} dy={4} strength={0.5} />
      <Gloss colors={fill} rounded={height / 2} style={[styles.pill, { height }]}>
        <GameText size={Math.round(height * 0.52)} ink={ink} black>
          {label}
        </GameText>
        {icon ? <Ionicons name={icon} size={Math.round(height * 0.42)} color={ink ?? P.white} style={styles.pillIcon} /> : null}
      </Gloss>
    </View>
  );
}

/* ═══════════════════════ ÜST ŞERİT (HUD) ═══════════════════════ */

export interface HudLives {
  lives: number;
  max: number;
  /** Sıradaki can süresi ("12:31") ya da "Dolu". */
  label: string | null;
}

/** Oyun Merkezi ve oyun ana sayfalarının ortak üst şeridi. */
export function HudBar({
  onBack,
  lives,
  onLives,
  coins,
  onCoins,
  stars,
  onStars,
  onSettings,
}: {
  onBack: () => void;
  lives?: HudLives | null;
  onLives?: () => void;
  coins: number | null;
  onCoins?: () => void;
  stars: number | null;
  onStars?: () => void;
  onSettings: () => void;
}) {
  const { width } = useWindowDimensions();
  const narrow = width < 360;
  const btn = narrow ? 38 : 42;
  const obj = narrow ? 30 : 34;
  const full = lives ? lives.lives >= lives.max : true;
  const timer = lives && !full && lives.label && lives.label !== "Dolu" ? lives.label : null;
  return (
    <View style={[styles.hud, narrow && styles.hudNarrow]}>
      <Touchable onPress={onBack} hitSlop={touchSlop(btn)} haptic="light" feedback="icon" accessibilityRole="button" accessibilityLabel="Geri" style={[styles.round, { width: btn, height: btn }]}>
        <Ionicons name="chevron-back" size={Math.round(btn * 0.56)} color={P.white} />
      </Touchable>
      <View style={[styles.caps, narrow && styles.capsNarrow]}>
        {lives ? (
          <Capsule onPress={onLives} compact={!timer} label={`Can ${lives.lives}/${lives.max}${timer ? `, sıradaki ${timer}` : ""}`}>
            <View style={{ width: obj, height: obj }}>
              <HeartObj size={obj} />
              <View style={styles.onObj} pointerEvents="none">
                <GameText size={Math.round(obj * 0.46)} black>
                  {lives.lives}
                </GameText>
              </View>
            </View>
            {timer ? (
              <GameText size={narrow ? 15 : 16} style={styles.capText}>
                {timer}
              </GameText>
            ) : null}
          </Capsule>
        ) : null}
        <Capsule onPress={onCoins} label={`Jeton ${coins ?? 0}`} plus={!narrow && Boolean(onCoins)}>
          <CoinObj size={obj} />
          <GameText size={narrow ? 17 : 19} black style={styles.capText}>
            {coins != null ? fmtShort(coins) : "–"}
          </GameText>
        </Capsule>
        <Capsule onPress={onStars} label={`Yıldız ${stars ?? 0}`}>
          <StarObj size={obj} />
          <GameText size={narrow ? 17 : 19} black style={styles.capText}>
            {stars != null ? fmtShort(stars) : "–"}
          </GameText>
        </Capsule>
      </View>
      <Touchable onPress={onSettings} hitSlop={touchSlop(btn)} haptic="light" feedback="icon" accessibilityRole="button" accessibilityLabel="Ayarlar" style={[styles.round, { width: btn, height: btn }]}>
        <Ionicons name="settings-sharp" size={Math.round(btn * 0.5)} color={P.white} />
      </Touchable>
    </View>
  );
}

function Capsule({ onPress, label, plus, compact, children }: { onPress?: () => void; label: string; plus?: boolean; compact?: boolean; children: React.ReactNode }) {
  return (
    <Touchable onPress={onPress} disabled={!onPress} haptic="selection" feedback="chip" style={[styles.cap, compact && styles.capCompact]} accessibilityRole="button" accessibilityLabel={label}>
      {children}
      {plus ? (
        <Gloss colors={P.play} rounded={11} style={styles.capPlus}>
          <Ionicons name="add" size={17} color={P.white} />
        </Gloss>
      ) : null}
    </Touchable>
  );
}

/* ═══════════════════════ GÜNLÜK ÖDÜL RAFI ═══════════════════════ */

export interface DockItem {
  key: string;
  obj: ObjectName;
  label: string;
  ready?: boolean;
  onPress: () => void;
}

/** Cam raf üstünde nesneler: günlük ödüller ve araçlar. Rozet yalnız alınabilirde. */
export function DailyDock({ items, size = 50, style }: { items: DockItem[]; size?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.dock, style]}>
      <LinearGradient colors={[P.glass, P.glassDeep]} start={TOP} end={BOTTOM} style={[StyleSheet.absoluteFill, styles.dockFill]} />
      {items.map((it, i) => (
        <Touchable key={it.key} onPress={it.onPress} haptic="selection" feedback="icon" style={styles.dockItem} accessibilityRole="button" accessibilityLabel={it.ready ? `${it.label}, alınacak ödül var` : it.label}>
          <Bob active={Boolean(it.ready)} delay={i * 220} amount={3}>
            <View style={{ width: size, height: size }}>
              <GameObject name={it.obj} size={size} />
              {it.ready ? <Badge /> : null}
            </View>
          </Bob>
          <GameText size={size < 46 ? 13 : 14}>{it.label}</GameText>
        </Touchable>
      ))}
    </View>
  );
}

function Badge() {
  return (
    <View style={styles.badge} pointerEvents="none">
      <LinearGradient colors={P.badge} start={TOP} end={BOTTOM} style={[StyleSheet.absoluteFill, styles.badgeFill]} />
      <Text style={styles.badgeText} {...textScale.badge}>
        !
      </Text>
    </View>
  );
}

/* ═══════════════════════ SAHNE (VİTRİN KARTI) ═══════════════════════ */

export interface Feature {
  key: string;
  /** Küçük kısa etiket ("Bugün", "Online" …). */
  tag: string;
  title: string;
  sub: string;
  obj: ObjectName;
  colors: readonly [string, string, string];
  cta: string;
  onPress: () => void;
}

const STAGE_H = 172;
const POP = 30;

/** Kaydırmalı büyük kart; oyunun nesnesi kartın üstünden taşar. */
export function Stage({ items, width }: { items: Feature[]; width: number }) {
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
        contentContainerStyle={[styles.deckRow, { gap }]}
        onScroll={(e) => {
          const p = Math.round(e.nativeEvent.contentOffset.x / (width + gap));
          if (p !== page) setPage(p);
        }}
        scrollEventThrottle={32}
      >
        {items.map((f, i) => (
          <StageCard key={f.key} f={f} width={width} active={i === page} />
        ))}
      </ScrollView>
      {items.length > 1 ? (
        <View style={styles.dots}>
          {items.map((f, i) => (
            <View key={f.key} style={[styles.dot, i === page ? styles.dotOn : null]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function StageCard({ f, width, active }: { f: Feature; width: number; active: boolean }) {
  const obj = Math.min(168, Math.round(width * 0.45));
  return (
    <Touchable onPress={f.onPress} haptic="medium" feedback="card" accessibilityRole="button" accessibilityLabel={`${f.title}. ${f.sub}`} style={{ width, height: STAGE_H + POP }}>
      <View style={{ position: "absolute", left: 0, right: 0, top: POP, height: STAGE_H }}>
        <Glow color={f.colors[2]} width={width} height={STAGE_H} spread={14} dy={10} strength={0.5} />
        <Gloss colors={f.colors} rounded={30} style={{ height: STAGE_H }} sheen={0.3}>
          <View style={[styles.stageSpot, { left: width - obj - 30, width: obj + 40, height: obj + 40 }]} pointerEvents="none">
            <Glow color={P.white} width={obj + 40} height={obj + 40} spread={0} dy={0} strength={0.16} />
          </View>
          <FloorShadow width={obj * 0.9} style={{ position: "absolute", right: 14 + obj * 0.05, bottom: 16 }} />
          <View style={[styles.stageText, { width: width - obj - 8 }]}>
            <View style={styles.stageTag}>
              <Text style={styles.stageTagText} numberOfLines={1} {...textScale.badge}>
                {f.tag}
              </Text>
            </View>
            <GameText size={width < 340 ? 30 : 34} black lines={2}>
              {f.title}
            </GameText>
            <Text style={styles.stageSub} numberOfLines={2} {...textScale.badge}>
              {f.sub}
            </Text>
            <View style={styles.stageCta}>
              <ShinyPill label={f.cta} icon="play" height={38} />
            </View>
          </View>
          <Shimmer active={active} width={width} rounded={30} />
        </Gloss>
      </View>
      <Bob active={active} amount={4} style={[styles.stageObj, { width: obj, height: obj, right: 10, top: 0 }]}>
        <GameObject name={f.obj} size={obj} />
      </Bob>
    </Touchable>
  );
}

/** Nesnenin altında zemine düşen yumuşak gölge. */
function FloorShadow({ width, style }: { width: number; style?: StyleProp<ViewStyle> }) {
  const id = useGid("floor");
  const h = Math.max(8, width * 0.16);
  return (
    <View pointerEvents="none" style={[{ width, height: h }, style]}>
      <Svg width={width} height={h}>
        <Defs>
          <RadialGradient id={id} cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0" stopColor={C.floor} />
            <Stop offset="1" stopColor={C.floorClear} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={width / 2} cy={h / 2} rx={width / 2} ry={h / 2} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/* ═══════════════════════ SEKMELER ═══════════════════════ */

export interface TabDef<K extends string> {
  key: K;
  label: string;
  obj: ObjectName;
  count: number;
}

export function CategoryTabs<K extends string>({ tabs, value, onChange }: { tabs: TabDef<K>[]; value: K; onChange: (k: K) => void }) {
  const { width } = useWindowDimensions();
  const obj = width < 360 ? 28 : 32;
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
              <Gloss colors={C.frame} rounded={radius.lg} style={StyleSheet.absoluteFill} sheen={0.5}>
                <View />
              </Gloss>
            ) : null}
            <View style={{ opacity: on ? 1 : 0.9, transform: [{ scale: on ? 1.08 : 1 }] }}>
              <GameObject name={t.obj} size={obj} />
            </View>
            <GameText size={width < 360 ? 13 : 14} ink={on ? C.ink : undefined}>
              {t.label}
            </GameText>
          </Touchable>
        );
      })}
    </View>
  );
}

/* ═══════════════════════ KOLEKSİYON KARTI ═══════════════════════ */

export interface TileMeta {
  /** Kart altındaki kısa satır (bölüm, rekor …). */
  line: string;
  stars: number | null;
  lives?: number | null;
  /** Sahne penceresinin sol üstünde vurgulu etiket (Düello, Bugün, Online …). */
  flag?: string | null;
  /** Alınacak bir şey var: ışıltı. */
  hot?: boolean;
}

/** Oyun kartı: inci çerçeve + oyunun renkli sahnesi + nesne + başlık. */
export const GameCard = React.memo(function GameCard({
  title,
  obj,
  colors,
  meta,
  width,
  onPress,
  onFlag,
  accessibilityLabel,
}: {
  title: string;
  obj: ObjectName;
  colors: readonly [string, string];
  meta: TileMeta;
  width: number;
  onPress: () => void;
  onFlag?: () => void;
  accessibilityLabel: string;
}) {
  const pad = 6;
  const S = Math.round((width - pad * 2) * 0.86);
  const H = Math.round(S + pad * 2 + 54);
  const size = Math.round(S * 0.8);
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
      <Glow color={colors[1]} width={width} height={H} spread={10} dy={10} strength={0.38} />
      <View style={[styles.card, { height: H, padding: pad }]}>
        <LinearGradient colors={C.frame} start={TOP} end={BOTTOM} style={StyleSheet.absoluteFill} />
        <View style={[styles.window, { height: S }]}>
          <LinearGradient colors={colors} start={DIAG_A} end={DIAG_B} style={StyleSheet.absoluteFill} />
          <View style={[styles.windowSpot, { left: S * 0.08, top: -S * 0.12, width: S * 0.84 + (width - pad * 2 - S), height: S * 0.84 }]} pointerEvents="none">
            <Glow color={P.white} width={S * 0.84 + (width - pad * 2 - S)} height={S * 0.84} spread={0} dy={0} strength={0.32} />
          </View>
          <FloorShadow width={size * 0.84} style={{ position: "absolute", bottom: S * 0.05, alignSelf: "center" }} />
          <View style={[styles.windowObj, { top: S * 0.06 }]}>
            <GameObject name={obj} size={size} />
          </View>
          <LinearGradient colors={[P.gloss, P.glossClear]} start={TOP} end={BOTTOM} style={styles.windowSheen} pointerEvents="none" />
          <Shimmer active={Boolean(meta.hot)} width={width} rounded={20} />
        </View>
        <View style={styles.cardFoot}>
          <GameText size={title.length > 12 ? 18 : 21} ink={C.ink} black>
            {title}
          </GameText>
          <View style={styles.cardLine}>
            <Text style={styles.cardLineText} numberOfLines={1} {...textScale.badge}>
              {meta.line}
            </Text>
            {meta.stars != null ? (
              <View style={styles.cardStars}>
                <StarObj size={16} />
                <GameText size={14} ink={C.ink} black>
                  {meta.stars > 999 ? `${Math.floor(meta.stars / 1000)}B` : meta.stars}
                </GameText>
              </View>
            ) : null}
          </View>
        </View>
      </View>
      <View style={[styles.cardChips, { top: pad + 6, left: pad + 6, right: pad + 6 }]} pointerEvents="box-none">
        {flag ? (
          onFlag ? (
            <Touchable onPress={onFlag} haptic="selection" feedback="chip" hitSlop={8} accessibilityRole="button" accessibilityLabel={`${title}: ${meta.flag}`}>
              {flag}
            </Touchable>
          ) : (
            flag
          )
        ) : (
          <View />
        )}
        {meta.lives != null ? (
          <View style={styles.chip}>
            <HeartObj size={14} />
            <Text style={styles.chipText} {...textScale.badge}>
              {meta.lives}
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
  obj: ObjectName;
  onPress: () => void;
  badge?: boolean;
}

export function HubNav({ left, right, center, bottomInset }: { left: NavItem[]; right: NavItem[]; center: Omit<NavItem, "obj">; bottomInset: number }) {
  return (
    <View style={[styles.nav, { paddingBottom: Math.max(bottomInset, space.sm) }]}>
      <LinearGradient colors={HUB.album.nav} start={TOP} end={BOTTOM} style={[StyleSheet.absoluteFill, styles.navFill]} />
      <View style={styles.navRim} />
      <View style={styles.navRow}>
        {left.map((it) => (
          <NavButton key={it.key} item={it} />
        ))}
        <Touchable onPress={center.onPress} haptic="light" feedback="icon" style={styles.navCenter} accessibilityRole="button" accessibilityLabel={center.label} accessibilityState={{ selected: true }}>
          <View style={styles.navOrb}>
            <Glow color={P.goldGlow} width={66} height={66} spread={14} dy={4} strength={0.65} />
            <Gloss colors={P.gold} rounded={33} style={styles.navOrbFill}>
              <PadObj size={48} />
            </Gloss>
          </View>
          <GameText size={14}>{center.label}</GameText>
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
        <GameObject name={item.obj} size={34} />
        {item.badge ? <View style={styles.navDot} /> : null}
      </View>
      <GameText size={13}>{item.label}</GameText>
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

const softShadow = { textShadowColor: P.textShadow, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 } as const;

const styles = StyleSheet.create({
  gameText: { fontFamily: fonts.game, color: P.white, textShadowColor: P.textShadow, includeFontPadding: false, paddingRight: 2 },
  gameBlack: { fontFamily: fonts.gameBlack },
  sheen: { position: "absolute", left: 0, right: 0, top: 0 },

  pillWrap: { alignSelf: "flex-start" },
  pill: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.xs, paddingHorizontal: space.lg },
  pillIcon: { textShadowColor: P.shade, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },

  hud: { flexDirection: "row", alignItems: "center", gap: space.sm },
  hudNarrow: { gap: space.xs },
  round: { borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: P.glass, borderWidth: 1.5, borderColor: P.glassRim },
  caps: { flex: 1, minWidth: 0, flexDirection: "row", gap: space.s },
  capsNarrow: { gap: space.xs },
  cap: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: "auto",
    minWidth: 0,
    height: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingLeft: 3,
    paddingRight: 4,
    borderRadius: radius.pill,
    backgroundColor: P.glassDeep,
    borderWidth: 1.5,
    borderColor: P.glassRim,
  },
  capCompact: { flexGrow: 0, flexShrink: 0, paddingRight: 3 },
  capText: { flexShrink: 0, paddingRight: space.xs },
  capPlus: { marginLeft: "auto", width: 22, height: 22, alignItems: "center", justifyContent: "center" },
  onObj: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", paddingBottom: 3 },

  dock: { flexDirection: "row", justifyContent: "space-around", alignItems: "flex-end", paddingTop: space.sm, paddingBottom: space.xs, paddingHorizontal: space.xxs, borderRadius: radius.xxl, borderWidth: 1.5, borderColor: P.glassRim, overflow: "hidden" },
  dockFill: { borderRadius: radius.xxl },
  dockItem: { flex: 1, alignItems: "center", gap: 0 },
  badge: { position: "absolute", top: -4, right: -6, width: 22, height: 22, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", overflow: "hidden", borderWidth: 1.5, borderColor: P.white },
  badgeFill: { borderRadius: radius.pill },
  badgeText: { ...type.numSmStrong, color: P.white },

  deck: { gap: space.xs },
  deckRow: { paddingBottom: 8 },
  dots: { flexDirection: "row", justifyContent: "center", gap: space.xs },
  dot: { width: 8, height: 8, borderRadius: radius.pill, backgroundColor: P.dotOff },
  dotOn: { width: 22, backgroundColor: P.dotOn },

  stageSpot: { position: "absolute", top: -10 },
  stageText: { flex: 1, paddingLeft: space.lg, paddingTop: space.md, gap: 2, alignItems: "flex-start" },
  stageTag: { paddingHorizontal: space.sm, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: P.glassDeep },
  stageTagText: { ...type.labelXs, fontFamily: fonts.heading, color: P.white },
  stageSub: { ...type.labelSm, color: P.white, ...softShadow },
  stageCta: { marginTop: space.sm },
  stageObj: { position: "absolute" },

  tabs: { flexDirection: "row", gap: 3, padding: 4, borderRadius: radius.xl, backgroundColor: P.glassDeep, borderWidth: 1.5, borderColor: P.glassRim },
  tab: { flex: 1, height: 64, alignItems: "center", justifyContent: "center", gap: 1, borderRadius: radius.lg, overflow: "hidden" },

  card: { borderRadius: 26, overflow: "hidden" },
  window: { borderRadius: 20, overflow: "hidden", alignItems: "center" },
  windowSpot: { position: "absolute" },
  windowObj: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  windowSheen: { position: "absolute", left: 0, right: 0, top: 0, height: "34%" },
  cardFoot: { flex: 1, justifyContent: "center", paddingHorizontal: space.sm, gap: 1 },
  cardLine: { flexDirection: "row", alignItems: "center", gap: space.xs },
  cardLineText: { ...type.labelXs, fontFamily: fonts.semibold, color: C.soft, flex: 1, minWidth: 0 },
  cardStars: { flexDirection: "row", alignItems: "center", gap: 2 },
  cardChips: { position: "absolute", flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  chip: { flexDirection: "row", alignItems: "center", gap: 2, height: 22, paddingLeft: 3, paddingRight: 7, borderRadius: radius.pill, backgroundColor: P.chip },
  chipText: { ...type.numSmStrong, color: P.white },
  flag: { height: 22, paddingHorizontal: 8, borderRadius: radius.pill, justifyContent: "center", overflow: "hidden" },
  flagFill: { borderRadius: radius.pill },
  flagText: { ...type.micro, fontFamily: fonts.heading, color: P.white },

  nav: { position: "absolute", left: 0, right: 0, bottom: 0, paddingTop: space.xs },
  navFill: { borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl },
  navRim: { position: "absolute", left: space.xl, right: space.xl, top: 0, height: 1.5, borderRadius: 1, backgroundColor: P.rim },
  navRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-around", paddingHorizontal: space.xs },
  navBtn: { flex: 1, alignItems: "center", paddingVertical: space.xxs },
  navDot: { position: "absolute", top: 0, right: -4, width: 12, height: 12, borderRadius: radius.pill, backgroundColor: P.badgeGlow, borderWidth: 2, borderColor: P.white },
  navCenter: { flex: 1.2, alignItems: "center", marginTop: -30 },
  navOrb: { width: 66, height: 66 },
  navOrbFill: { width: 66, height: 66, alignItems: "center", justifyContent: "center" },
});
