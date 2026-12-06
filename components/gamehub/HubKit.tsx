/**
 * OYUN MERKEZİ PARÇALARI — "Gündüz Parkı" (2026-12 v4).
 *
 * Bütün parçalar aynı oyun diliyle çizilir: kalın koyu dış kontur, beyaz iç
 * kenar, üstten alta parlak gradyan, üst yarıda ışık şeridi, altta koyu
 * "dudak" (basınca çöker) ve tombul oyun yazısı (fonts.game, koyu gölgeli).
 *
 *   · GameText      oyun yazısı (beyaz, koyu gölge)
 *   · Sunburst      karonun arkasında ışın demeti
 *   · Sticker       büyük çıkartma ikon (koyu kontur + gölge + beyaz glif)
 *   · CityStrip     Kulüp Şehri şeridi: statü, ilerleme, topla/geliştir
 *   · FeatureDeck   kaydırmalı vitrin (Günün Testi · Düello · ELITELEAGUE)
 *   · CategoryTabs  dört kalın sekme (Bulmaca · Arcade · Bilgi · Lig)
 *   · GameTile      oyun karosu (3 sütun ızgara)
 *   · HubNav        oyun dünyasının alt menüsü (uygulama sekmeleri gizli)
 *   · Rise          girişte sırayla yükselerek gelme (bir kez)
 *
 * Renkler `lib/game/hubPalette.ts` → HUB.park; çıplak hex yok.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, ScrollView, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import Svg, { Polygon } from "react-native-svg";

import { Bob, Shimmer } from "@/components/gamehome/GameMotion";
import { Touchable, useReduceMotion } from "@/components/ui";
import { HUB } from "@/lib/game/hubPalette";
import { fonts, radius, space, textScale, type } from "@/theme";

const P = HUB.park;
const TOP = { x: 0.5, y: 0 } as const;
const BOTTOM = { x: 0.5, y: 1 } as const;
const LEFT = { x: 0, y: 0.5 } as const;
const RIGHT = { x: 1, y: 0.5 } as const;

type Glyph = keyof typeof Ionicons.glyphMap;

/* ═══════════════════════ YAZI ═══════════════════════ */

export function GameText({ size = 16, style, children, lines = 1, ink }: { size?: number; style?: StyleProp<TextStyle>; children: React.ReactNode; lines?: number; ink?: string }) {
  return (
    <Text
      numberOfLines={lines}
      {...textScale.badge}
      style={[
        styles.gameText,
        { fontSize: size, lineHeight: Math.round(size * 1.18), textShadowOffset: { width: 0, height: Math.max(1.5, size / 10) } },
        ink ? { color: ink, textShadowColor: P.glossClear } : null,
        style,
      ]}
    >
      {children}
    </Text>
  );
}

/* ═══════════════════════ IŞIN DEMETİ ═══════════════════════ */

export const Sunburst = React.memo(function Sunburst({ size, rays = 12, color = P.rays }: { size: number; rays?: number; color?: string }) {
  const c = size / 2;
  const r = size * 0.75;
  const polys: string[] = [];
  for (let i = 0; i < rays; i++) {
    const a0 = (i / rays) * Math.PI * 2;
    const a1 = a0 + Math.PI / rays;
    polys.push(`${c},${c} ${c + Math.cos(a0) * r},${c + Math.sin(a0) * r} ${c + Math.cos(a1) * r},${c + Math.sin(a1) * r}`);
  }
  return (
    <Svg width={size} height={size} pointerEvents="none">
      {polys.map((p, i) => (
        <Polygon key={i} points={p} fill={color} />
      ))}
    </Svg>
  );
});

/* ═══════════════════════ ÇIKARTMA İKON ═══════════════════════ */

const OUTLINE: [number, number][] = [
  [-2, 0],
  [2, 0],
  [0, -2],
  [0, 2],
  [-1.5, -1.5],
  [1.5, -1.5],
  [-1.5, 1.5],
  [1.5, 1.5],
];

/** Kalın koyu konturlu, alt gölgeli beyaz glif: düz ikonu oyun çıkartmasına çevirir. */
export const Sticker = React.memo(function Sticker({ icon, size, tint = HUB.white }: { icon: Glyph; size: number; tint?: string }) {
  const box = size + 8;
  return (
    <View style={{ width: box, height: box + 3 }} pointerEvents="none">
      <Ionicons name={icon} size={size} color={P.shade} style={[styles.stickerLayer, { left: 4, top: 4 + Math.round(size / 12) + 1 }]} />
      {OUTLINE.map(([dx, dy], i) => (
        <Ionicons key={i} name={icon} size={size} color={P.edge} style={[styles.stickerLayer, { left: 4 + dx, top: 4 + dy }]} />
      ))}
      <Ionicons name={icon} size={size} color={tint} style={[styles.stickerLayer, { left: 4, top: 4 }]} />
    </View>
  );
});

/* ═══════════════════════ PARLAK DÜĞME ═══════════════════════ */

export function ChunkyButton({
  label,
  icon,
  onPress,
  tone = "play",
  height = 44,
  accessibilityLabel,
  style,
  glow,
}: {
  label: string;
  icon?: Glyph;
  onPress: () => void;
  tone?: "play" | "gold";
  height?: number;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  glow?: boolean;
}) {
  const fill = tone === "gold" ? P.gold : P.play;
  const edge = tone === "gold" ? P.goldEdge : P.playEdge;
  const ink = tone === "gold" ? P.goldInk : undefined;
  return (
    <Touchable onPress={onPress} haptic="medium" feedback="button" accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} style={[{ height: height + 4 }, style]}>
      <View style={[styles.btnLip, { height: height + 4, backgroundColor: edge }]} />
      <View style={[styles.btnBody, { height, borderColor: edge }]}>
        <LinearGradient colors={fill} start={TOP} end={BOTTOM} style={StyleSheet.absoluteFill} />
        <View style={styles.btnGloss} />
        {icon ? <Ionicons name={icon} size={Math.round(height * 0.42)} color={ink ?? HUB.white} /> : null}
        <GameText size={Math.round(height * 0.4)} ink={ink}>
          {label}
        </GameText>
        <Shimmer active={Boolean(glow)} width={160} rounded={radius.pill} />
      </View>
    </Touchable>
  );
}

/* ═══════════════════════ KULÜP ŞEHRİ ŞERİDİ ═══════════════════════ */

export function CityStrip({
  title,
  progress,
  progressText,
  claim,
  signedIn,
  onOpen,
}: {
  title: string;
  progress: number;
  progressText: string;
  claim: number;
  signedIn: boolean;
  onOpen: () => void;
}) {
  const pct = Math.max(0, Math.min(1, progress));
  return (
    <Touchable onPress={onOpen} haptic="selection" feedback="card" style={styles.city} accessibilityRole="button" accessibilityLabel={`Kulüp Şehri: ${title}. ${progressText}`}>
      <LinearGradient colors={P.panel} start={TOP} end={BOTTOM} style={[StyleSheet.absoluteFill, styles.cityFill]} />
      <View style={[StyleSheet.absoluteFill, styles.cityRim]} pointerEvents="none" />
      <View style={styles.cityEmblem}>
        <LinearGradient colors={P.gold} start={TOP} end={BOTTOM} style={[StyleSheet.absoluteFill, styles.cityEmblemFill]} />
        <Sticker icon="business" size={26} />
      </View>
      <View style={styles.cityBody}>
        <View style={styles.cityHead}>
          <Text style={styles.cityOver} {...textScale.badge}>
            KULÜP ŞEHRİN
          </Text>
          <GameText size={16} style={styles.cityTitle}>
            {title}
          </GameText>
        </View>
        <View style={styles.cityTrack}>
          <View style={[styles.cityBar, { width: `${Math.max(pct * 100, pct > 0 ? 6 : 0)}%` }]}>
            <LinearGradient colors={P.gold} start={TOP} end={BOTTOM} style={StyleSheet.absoluteFill} />
            <View style={styles.cityBarGloss} />
          </View>
          <Text style={styles.cityTrackText} numberOfLines={1} {...textScale.badge}>
            {progressText}
          </Text>
        </View>
      </View>
      {signedIn ? (
        claim > 0 ? (
          <Bob amount={2}>
            <View style={styles.cityClaim}>
              <LinearGradient colors={P.claim} start={TOP} end={BOTTOM} style={[StyleSheet.absoluteFill, styles.cityClaimFill]} />
              <Ionicons name="star" size={14} color={P.goldInk} />
              <GameText size={14} ink={P.goldInk}>
                +{claim}
              </GameText>
            </View>
          </Bob>
        ) : (
          <View style={styles.cityGo}>
            <Ionicons name="hammer" size={18} color={HUB.white} />
          </View>
        )
      ) : (
        <View style={styles.cityGo}>
          <Ionicons name="log-in" size={18} color={HUB.white} />
        </View>
      )}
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
  colors: readonly [string, string];
  cta: string;
  onPress: () => void;
}

export function FeatureDeck({ items, width }: { items: Feature[]; width: number }) {
  const [page, setPage] = useState(0);
  const gap = space.md;
  const cardW = width;
  return (
    <View style={styles.deck}>
      <ScrollView
        horizontal
        pagingEnabled={false}
        snapToInterval={cardW + gap}
        decelerationRate="fast"
        disableIntervalMomentum
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap }}
        onScroll={(e) => {
          const p = Math.round(e.nativeEvent.contentOffset.x / (cardW + gap));
          if (p !== page) setPage(p);
        }}
        scrollEventThrottle={32}
      >
        {items.map((f, i) => (
          <FeatureCard key={f.key} f={f} width={cardW} first={i === 0} />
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
  const H = 136;
  return (
    <Touchable onPress={f.onPress} haptic="medium" feedback="card" style={[styles.feature, { width, height: H + 5 }]} accessibilityRole="button" accessibilityLabel={`${f.title}. ${f.sub}`}>
      <View style={[styles.featureLip, { height: H + 5 }]} />
      <View style={[styles.featureBody, { height: H }]}>
        <LinearGradient colors={f.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={[styles.featureBurst, { left: width - 190 }]}>
          <Sunburst size={260} rays={14} />
        </View>
        <LinearGradient colors={[P.gloss, P.glossClear]} start={TOP} end={BOTTOM} style={styles.featureGloss} />
        <View style={styles.featureText}>
          <View style={styles.featureTag}>
            <Text style={styles.featureTagText} {...textScale.badge}>
              {f.tag}
            </Text>
          </View>
          <GameText size={24} style={styles.featureTitle}>
            {f.title}
          </GameText>
          <Text style={styles.featureSub} numberOfLines={2} {...textScale.badge}>
            {f.sub}
          </Text>
          <View style={styles.featureCta} pointerEvents="none">
            <LinearGradient colors={P.play} start={TOP} end={BOTTOM} style={[StyleSheet.absoluteFill, styles.featureCtaFill]} />
            <Ionicons name="play" size={14} color={HUB.white} />
            <GameText size={14}>{f.cta}</GameText>
          </View>
        </View>
        <Bob active={first} amount={3} style={styles.featureArt}>
          <Sticker icon={f.icon} size={70} />
        </Bob>
        <View style={[StyleSheet.absoluteFill, styles.featureRim]} pointerEvents="none" />
      </View>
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
            style={[styles.tab, on ? styles.tabOn : null]}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${t.label}, ${t.count} oyun`}
          >
            {on ? <LinearGradient colors={P.gold} start={TOP} end={BOTTOM} style={[StyleSheet.absoluteFill, styles.tabFill]} /> : null}
            {on ? <View style={styles.tabGloss} pointerEvents="none" /> : null}
            <Ionicons name={t.icon} size={17} color={on ? P.goldInk : HUB.white} />
            <GameText size={14} ink={on ? P.goldInk : undefined}>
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
  /** Sol üstte vurgulu rozet (DÜELLO, BUGÜN …). */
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
  const H = Math.round(width * 1.12);
  const art = Math.round(width * 0.4);
  return (
    <Touchable onPress={onPress} haptic="selection" feedback="card" style={{ width, height: H + 5 }} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
      <View style={[styles.tileLip, { height: H + 5 }]} />
      <View style={[styles.tileBody, { height: H }]}>
        <LinearGradient colors={colors} start={TOP} end={BOTTOM} style={StyleSheet.absoluteFill} />
        <View style={[styles.tileBurst, { left: width / 2 - width * 0.8, top: H * 0.36 - width * 0.8 }]}>
          <Sunburst size={width * 1.6} rays={10} />
        </View>
        <LinearGradient colors={[P.gloss, P.glossClear]} start={TOP} end={BOTTOM} style={styles.tileGloss} />
        <View style={[styles.tileArt, { top: H * 0.36 - art / 2 - 6 }]}>
          <Sticker icon={icon} size={art} />
        </View>
        <View style={styles.tileBand}>
          <GameText size={title.length > 12 ? (width < 108 ? 12 : 13) : width < 108 ? 13 : 14} style={styles.tileTitle}>
            {title}
          </GameText>
          <Text style={styles.tileLine} numberOfLines={1} {...textScale.badge}>
            {meta.line}
          </Text>
        </View>
        <View style={[StyleSheet.absoluteFill, styles.tileRim]} pointerEvents="none" />
        <Shimmer active={Boolean(meta.hot)} width={width} rounded={radius.xl} />
      </View>
      {/* Üst köşe çipleri: KARONUN İÇİNDE (kırpılma kuralı) */}
      <View style={styles.tileChips} pointerEvents="box-none">
        {meta.flag ? (
          onFlag ? (
            <Touchable onPress={onFlag} haptic="selection" feedback="chip" hitSlop={8} accessibilityRole="button" accessibilityLabel={`${title}: ${meta.flag}`} style={styles.flag}>
              <LinearGradient colors={P.badge} start={TOP} end={BOTTOM} style={[StyleSheet.absoluteFill, styles.flagFill]} />
              <Text style={styles.flagText} {...textScale.badge}>
                {meta.flag}
              </Text>
            </Touchable>
          ) : (
            <View style={styles.flag}>
              <LinearGradient colors={P.badge} start={TOP} end={BOTTOM} style={[StyleSheet.absoluteFill, styles.flagFill]} />
              <Text style={styles.flagText} {...textScale.badge}>
                {meta.flag}
              </Text>
            </View>
          )
        ) : meta.lives != null ? (
          <View style={styles.chip}>
            <Ionicons name="heart" size={11} color={HUB.heart} />
            <Text style={styles.chipText} {...textScale.badge}>
              {meta.lives}
            </Text>
          </View>
        ) : (
          <View />
        )}
        {meta.stars != null ? (
          <View style={styles.chip}>
            <Ionicons name="star" size={11} color={HUB.star} />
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
      <LinearGradient colors={P.panel} start={TOP} end={BOTTOM} style={StyleSheet.absoluteFill} />
      <View style={styles.navTopLine} />
      <View style={styles.navRow}>
        {left.map((it) => (
          <NavButton key={it.key} item={it} />
        ))}
        <Touchable onPress={center.onPress} haptic="light" feedback="icon" style={styles.navCenter} accessibilityRole="button" accessibilityLabel={center.label} accessibilityState={{ selected: true }}>
          <View style={styles.navCenterDisc}>
            <LinearGradient colors={P.gold} start={TOP} end={BOTTOM} style={[StyleSheet.absoluteFill, styles.navCenterFill]} />
            <View style={styles.navCenterGloss} />
            <Sticker icon={center.icon} size={30} />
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
        <Sticker icon={item.icon} size={26} />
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
    Animated.timing(v, { toValue: 1, duration: 420, delay: 120 + index * 70, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }).start();
  }, [index, reduce, v]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) }] }]}>{children}</Animated.View>
  );
}

/* ═══════════════════════ STİLLER ═══════════════════════ */

const styles = StyleSheet.create({
  gameText: { fontFamily: fonts.game, color: HUB.white, textShadowColor: P.textShadow, textShadowRadius: 1, includeFontPadding: false },

  stickerLayer: { position: "absolute" },

  btnLip: { position: "absolute", left: 0, right: 0, top: 0, borderRadius: radius.pill },
  btnBody: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.xs, paddingHorizontal: space.lg, borderRadius: radius.pill, borderWidth: 2.5, overflow: "hidden" },
  btnGloss: { position: "absolute", left: 6, right: 6, top: 2, height: "42%", borderRadius: radius.pill, backgroundColor: P.gloss },

  city: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 68, paddingVertical: space.sm, paddingLeft: space.sm, paddingRight: space.md, borderRadius: radius.xl, borderWidth: 3, borderColor: P.edge, overflow: "hidden" },
  cityFill: { borderRadius: radius.xl - 3 },
  cityRim: { borderRadius: radius.xl - 3, borderWidth: 2.5, borderColor: P.gold[1] },
  cityEmblem: { width: 50, height: 50, borderRadius: radius.lg, alignItems: "center", justifyContent: "center", borderWidth: 2.5, borderColor: P.goldEdge, overflow: "hidden" },
  cityEmblemFill: { borderRadius: radius.lg - 3 },
  cityBody: { flex: 1, minWidth: 0, gap: space.xs },
  cityHead: { gap: 0 },
  cityOver: { ...type.nano, letterSpacing: 1.2, color: P.gold[0] },
  cityTitle: { flexShrink: 1 },
  cityTrack: { height: 18, borderRadius: radius.pill, backgroundColor: P.band, borderWidth: 2, borderColor: P.edge, overflow: "hidden", justifyContent: "center" },
  cityBar: { position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: radius.pill, overflow: "hidden" },
  cityBarGloss: { position: "absolute", left: 3, right: 3, top: 2, height: 4, borderRadius: radius.pill, backgroundColor: P.gloss },
  cityTrackText: { ...type.micro, fontFamily: fonts.bold, textAlign: "center", color: HUB.white, textShadowColor: P.textShadow, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 1 },
  cityClaim: { flexDirection: "row", alignItems: "center", gap: 3, height: 34, paddingHorizontal: space.sm, borderRadius: radius.pill, borderWidth: 2.5, borderColor: P.goldEdge, overflow: "hidden" },
  cityClaimFill: { borderRadius: radius.pill },
  cityGo: { width: 38, height: 38, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: P.play[1], borderWidth: 2.5, borderColor: P.playEdge },

  deck: { gap: space.sm },
  dots: { flexDirection: "row", justifyContent: "center", gap: space.xs },
  dot: { width: 8, height: 8, borderRadius: radius.pill, backgroundColor: P.dotOff },
  dotOn: { width: 22, backgroundColor: P.dotOn },

  feature: {},
  featureLip: { position: "absolute", left: 0, right: 0, top: 0, borderRadius: radius.xxl, backgroundColor: P.edge },
  featureBody: { borderRadius: radius.xxl, borderWidth: 3, borderColor: P.edge, overflow: "hidden", flexDirection: "row", alignItems: "center" },
  featureBurst: { position: "absolute", top: -62 },
  featureGloss: { position: "absolute", left: 0, right: 0, top: 0, height: "45%" },
  featureRim: { borderRadius: radius.xxl - 3, borderWidth: 2, borderColor: P.rim },
  featureText: { flex: 1, minWidth: 0, paddingLeft: space.lg, paddingRight: space.xs, gap: 2, alignItems: "flex-start" },
  featureTag: { paddingHorizontal: space.sm, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: P.band },
  featureTagText: { ...type.micro, fontFamily: fonts.bold, letterSpacing: 1, color: HUB.white },
  featureTitle: { marginTop: 2 },
  featureSub: { ...type.labelSm, color: HUB.white, textShadowColor: P.shade, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 1 },
  featureCta: { marginTop: space.sm, flexDirection: "row", alignItems: "center", gap: space.xs, height: 32, paddingHorizontal: space.md, borderRadius: radius.pill, borderWidth: 2.5, borderColor: P.playEdge, overflow: "hidden" },
  featureCtaFill: { borderRadius: radius.pill },
  featureArt: { width: 120, alignItems: "center", justifyContent: "center", paddingRight: space.sm },

  tabs: { flexDirection: "row", gap: space.xs, padding: space.xs, borderRadius: radius.pill, backgroundColor: P.tabOff, borderWidth: 2.5, borderColor: P.edge },
  tab: { flex: 1, height: 40, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 3, borderRadius: radius.pill, overflow: "hidden" },
  tabOn: { borderWidth: 2.5, borderColor: P.goldEdge },
  tabFill: { borderRadius: radius.pill },
  tabGloss: { position: "absolute", left: 5, right: 5, top: 2, height: "40%", borderRadius: radius.pill, backgroundColor: P.gloss },

  tileLip: { position: "absolute", left: 0, right: 0, top: 0, borderRadius: radius.xl + 2, backgroundColor: P.edge },
  tileBody: { borderRadius: radius.xl + 2, borderWidth: 3, borderColor: P.edge, overflow: "hidden" },
  tileBurst: { position: "absolute" },
  tileGloss: { position: "absolute", left: 0, right: 0, top: 0, height: "42%" },
  tileArt: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  tileRim: { borderRadius: radius.xl - 1, borderWidth: 2, borderColor: P.rim },
  tileBand: { position: "absolute", left: 0, right: 0, bottom: 0, paddingTop: 4, paddingBottom: 5, paddingHorizontal: 2, alignItems: "center", backgroundColor: P.band },
  tileTitle: { textAlign: "center" },
  tileLine: { ...type.micro, fontFamily: fonts.bold, color: HUB.white, opacity: 0.92 },
  tileChips: { position: "absolute", top: 6, left: 6, right: 6, flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  chip: { flexDirection: "row", alignItems: "center", gap: 2, height: 20, paddingHorizontal: 6, borderRadius: radius.pill, backgroundColor: P.chip },
  chipText: { ...type.numSmStrong, color: HUB.white },
  flag: { height: 20, paddingHorizontal: 6, borderRadius: radius.pill, borderWidth: 1.5, borderColor: HUB.white, justifyContent: "center", overflow: "hidden" },
  flagFill: { borderRadius: radius.pill },
  flagText: { ...type.nano, letterSpacing: 0.6, color: HUB.white },

  nav: { position: "absolute", left: 0, right: 0, bottom: 0, paddingTop: space.xs, borderTopWidth: 3, borderColor: P.edge },
  navTopLine: { position: "absolute", left: 0, right: 0, top: 0, height: 3, backgroundColor: P.gold[1] },
  navRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-around", paddingHorizontal: space.xs },
  navBtn: { flex: 1, alignItems: "center", gap: 0, paddingVertical: space.xxs },
  navDot: { position: "absolute", top: 2, right: 0, width: 12, height: 12, borderRadius: radius.pill, backgroundColor: HUB.heart, borderWidth: 2, borderColor: HUB.white },
  navCenter: { flex: 1.2, alignItems: "center", marginTop: -28 },
  navCenterDisc: { width: 62, height: 62, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", borderWidth: 3, borderColor: P.edge, overflow: "hidden" },
  navCenterFill: { borderRadius: radius.pill },
  navCenterGloss: { position: "absolute", left: 8, right: 8, top: 4, height: "38%", borderRadius: radius.pill, backgroundColor: P.gloss },
});
