/**
 * OYUN DÜNYASI PARÇALARI — 2026-12 v7 "AFİŞ".
 *
 * Kullanıcı v6'yı da beğenmedi: "çok daha düzgün, çok daha net anlaşılır;
 * gerekirse 2D ama renkleri canlı, dikkat çeken" dedi. v7 düz bir spor afişi
 * dilidir:
 *   · zemin kategorinin doygun rengi (WorldBackdrop), üstünde BEYAZ yüzeyler,
 *   · beyaz yüzeylerde koyu mürekkep yazı; renkli yüzeylerde beyaz yazı,
 *   · derinlik bulanık gölge/ışımayla değil, yüzeyin altındaki KESKİN
 *     "dudak"la (alt kenarda koyu ton şerit) verilir,
 *   · her oyunun kartında kendi özel AMBLEMİ (components/gamehub/Emblems.tsx),
 *   · başlıklar uygulamanın başlık yazısı (Plus Jakarta Sans Bold): dik, net.
 *
 * Parçalar: GameText · Lip · PillButton · HudBar · DailyDock · Stage ·
 * CategoryTabs · GameCard · HubNav · Rise. Renkler `posterPalette`.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, ScrollView, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import Svg, { ClipPath, Defs, G, Rect } from "react-native-svg";

import { useGid } from "@/components/gamehome/GameArt";
import { Bob } from "@/components/gamehome/GameMotion";
import { Touchable, useReduceMotion } from "@/components/ui";
import { ACTION, GAME_HUE, HUE, INK, type HueName, type Tone } from "@/lib/game/posterPalette";
import { fonts, radius, space, textScale, touchSlop, type } from "@/theme";

import { EmblemArt, EmblemTile, Pattern } from "./Emblems";
import { CoinObj, GameObject, HeartObj, PadObj, StarObj, type ObjectName } from "./Objects";

export const fmtShort = (n: number) => (n < 10_000 ? n.toLocaleString("tr-TR") : `${(Math.floor(n / 100) / 10).toLocaleString("tr-TR")}B`);

/* ═══════════════════════ YAZI ═══════════════════════ */

/** Oyun dünyasının yazısı: dik, kalın başlık yazısı. Renkli zeminde beyaz, beyaz zeminde `ink`. */
export function GameText({ size = 16, style, children, lines = 1, ink, black = false }: { size?: number; style?: StyleProp<TextStyle>; children: React.ReactNode; lines?: number; ink?: string; black?: boolean }) {
  return (
    <Text
      numberOfLines={lines}
      {...textScale.badge}
      style={[styles.gameText, { fontSize: size, lineHeight: Math.round(size * 1.18), letterSpacing: black ? -size * 0.025 : -size * 0.01 }, ink ? { color: ink } : null, style]}
    >
      {children}
    </Text>
  );
}

/* ═══════════════════════ YÜZEY ═══════════════════════ */

/**
 * Düz yüzey + altında keskin "dudak" (koyu ton şerit). Bulanık gölge yok:
 * yüzey zeminden bu şeritle ayrılır. Çocuklar yüzeyin içinde.
 */
export function Lip({ color, lip, rounded, depth = 4, style, children }: { color: string; lip: string; rounded: number; depth?: number; style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  return (
    <View style={[{ borderRadius: rounded, backgroundColor: lip, paddingBottom: depth }, style]}>
      <View style={[styles.lipFace, { borderRadius: rounded, backgroundColor: color }]}>{children}</View>
    </View>
  );
}

/** Düz hap düğme (Oyna, Düello …): renkli, dudaklı, ikonlu. */
export function PillButton({ label, icon = "play", height = 40, tone = ACTION.play, ink = ACTION.playInk, face }: { label: string; icon?: keyof typeof Ionicons.glyphMap | null; height?: number; tone?: Tone; ink?: string; face?: string }) {
  return (
    <View pointerEvents="none" style={styles.pillWrap}>
      <Lip color={face ?? tone.base} lip={tone.shade} rounded={height / 2} depth={Math.max(3, Math.round(height / 11))}>
        <View style={[styles.pill, { height: height - Math.max(3, Math.round(height / 11)) }]}>
          <GameText size={Math.round(height * 0.42)} ink={ink} black>
            {label}
          </GameText>
          {icon ? <Ionicons name={icon} size={Math.round(height * 0.38)} color={ink} /> : null}
        </View>
      </Lip>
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

/** Oyun Merkezi ve oyun ana sayfalarının ortak üst şeridi: beyaz kapsüller. */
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
  const obj = narrow ? 28 : 30;
  const full = lives ? lives.lives >= lives.max : true;
  const timer = lives && !full && lives.label && lives.label !== "Dolu" ? lives.label : null;
  return (
    <View style={[styles.hud, narrow && styles.hudNarrow]}>
      <RoundButton size={btn} icon="chevron-back" label="Geri" onPress={onBack} />
      <View style={[styles.caps, narrow && styles.capsNarrow]}>
        {lives ? (
          <Capsule onPress={onLives} compact={!timer} label={`Can ${lives.lives}/${lives.max}${timer ? `, sıradaki ${timer}` : ""}`} height={btn}>
            <View style={{ width: obj, height: obj }}>
              <HeartObj size={obj} />
              <View style={styles.onObj} pointerEvents="none">
                <GameText size={Math.round(obj * 0.42)}>{lives.lives}</GameText>
              </View>
            </View>
            {timer ? (
              <GameText size={narrow ? 13 : 14} ink={INK.ink} style={styles.capText}>
                {timer}
              </GameText>
            ) : null}
          </Capsule>
        ) : null}
        <Capsule onPress={onCoins} label={`Jeton ${coins ?? 0}`} plus={!narrow && Boolean(onCoins)} height={btn}>
          <CoinObj size={obj} />
          <GameText size={narrow ? 15 : 16} ink={INK.ink} style={styles.capText}>
            {coins != null ? fmtShort(coins) : "–"}
          </GameText>
        </Capsule>
        <Capsule onPress={onStars} label={`Yıldız ${stars ?? 0}`} height={btn}>
          <StarObj size={obj} />
          <GameText size={narrow ? 15 : 16} ink={INK.ink} style={styles.capText}>
            {stars != null ? fmtShort(stars) : "–"}
          </GameText>
        </Capsule>
      </View>
      <RoundButton size={btn} icon="settings-sharp" label="Ayarlar" onPress={onSettings} />
    </View>
  );
}

function RoundButton({ size, icon, label, onPress }: { size: number; icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return (
    <Touchable onPress={onPress} hitSlop={touchSlop(size)} haptic="light" feedback="icon" accessibilityRole="button" accessibilityLabel={label}>
      <Lip color={INK.white} lip={HUE.paper.shade} rounded={size / 2} depth={3} style={{ width: size, height: size }}>
        <View style={styles.center}>
          <Ionicons name={icon} size={Math.round(size * 0.5)} color={INK.ink} />
        </View>
      </Lip>
    </Touchable>
  );
}

function Capsule({ onPress, label, plus, compact, height, children }: { onPress?: () => void; label: string; plus?: boolean; compact?: boolean; height: number; children: React.ReactNode }) {
  return (
    <Touchable onPress={onPress} disabled={!onPress} haptic="selection" feedback="chip" style={[styles.capOuter, compact && styles.capCompact]} accessibilityRole="button" accessibilityLabel={label}>
      <Lip color={INK.white} lip={HUE.paper.shade} rounded={height / 2} depth={3} style={{ height }}>
        <View style={styles.cap}>
          {children}
          {plus ? (
            <View style={styles.capPlus}>
              <Ionicons name="add" size={16} color={INK.white} />
            </View>
          ) : null}
        </View>
      </Lip>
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

/** Beyaz raf üstünde nesneler: günlük ödüller ve araçlar. Rozet yalnız alınabilirde. */
export function DailyDock({ items, size = 46, style }: { items: DockItem[]; size?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <Lip color={INK.white} lip={HUE.paper.shade} rounded={radius.xxl} depth={4} style={style}>
      <View style={styles.dock}>
        {items.map((it, i) => (
          <Touchable key={it.key} onPress={it.onPress} haptic="selection" feedback="icon" style={styles.dockItem} accessibilityRole="button" accessibilityLabel={it.ready ? `${it.label}, alınacak ödül var` : it.label}>
            <Bob active={Boolean(it.ready)} delay={i * 220} amount={3}>
              <View style={{ width: size, height: size }}>
                <GameObject name={it.obj} size={size} />
                {it.ready ? <Badge /> : null}
              </View>
            </Bob>
            <Text style={styles.dockLabel} numberOfLines={1} {...textScale.badge}>
              {it.label}
            </Text>
          </Touchable>
        ))}
      </View>
    </Lip>
  );
}

function Badge() {
  return (
    <View style={styles.badge} pointerEvents="none">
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
  /** Amblemi çizilecek oyun (Emblems). */
  game: string;
  hue: HueName;
  cta: string;
  onPress: () => void;
}

const STAGE_H = 176;

/** Kaydırmalı büyük afiş kartı: solda yazı, sağda oyunun amblem çizimi. */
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
        contentContainerStyle={{ gap }}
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

/** Kartın içini dolduran desen (beyaz, çok açık). */
function PatternFill({ width, height, rounded, kind }: { width: number; height: number; rounded: number; kind: "rays" | "stripes" | "dots" | "rings" }) {
  const g = useGid("pf");
  const s = Math.max(width, height);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width={width} height={height}>
        <Defs>
          <ClipPath id={`${g}c`}>
            <Rect x={0} y={0} width={width} height={height} rx={rounded} />
          </ClipPath>
        </Defs>
        <G clipPath={`url(#${g}c)`}>
          <G transform={`translate(${width - s * 0.75} ${(height - s) / 2}) scale(${s / 100})`}>
            <Pattern kind={kind} />
          </G>
        </G>
      </Svg>
    </View>
  );
}

function StageCard({ f, width, active }: { f: Feature; width: number; active: boolean }) {
  const tone = HUE[f.hue];
  const art = Math.min(160, Math.round(width * 0.44));
  const body = STAGE_H - 5;
  return (
    <Touchable onPress={f.onPress} haptic="medium" feedback="card" accessibilityRole="button" accessibilityLabel={`${f.title}. ${f.sub}`} style={{ width, height: STAGE_H }}>
      <Lip color={tone.base} lip={tone.deep} rounded={28} depth={5} style={{ height: STAGE_H }}>
        <PatternFill width={width} height={body} rounded={28} kind="rays" />
        <Bob active={active} amount={3} style={[styles.stageArt, { width: art, height: art, top: (body - art) / 2 }]}>
          <EmblemArt game={f.game} size={art} />
        </Bob>
        <View style={[styles.stageText, { width: width - art - space.sm }]}>
          <View style={styles.stageTag}>
            <Text style={[styles.stageTagText, { color: tone.deep }]} numberOfLines={1} {...textScale.badge}>
              {f.tag}
            </Text>
          </View>
          <GameText size={width < 340 ? 23 : 26} black lines={2}>
            {f.title}
          </GameText>
          <Text style={styles.stageSub} numberOfLines={2} {...textScale.badge}>
            {f.sub}
          </Text>
          <View style={styles.stageCta}>
            <PillButton label={f.cta} height={38} tone={HUE.paper} face={INK.white} ink={tone.deep} />
          </View>
        </View>
      </Lip>
    </Touchable>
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
  const obj = width < 360 ? 26 : 30;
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
            style={styles.tabTouch}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${t.label}, ${t.count} oyun`}
          >
            <Lip color={on ? INK.white : INK.rail} lip={on ? HUE.paper.shade : INK.rail} rounded={radius.lg} depth={on ? 3 : 0} style={styles.tab}>
              <View style={styles.tabInner}>
                <GameObject name={t.obj} size={obj} />
                <Text style={[styles.tabLabel, { color: on ? INK.ink : INK.white }]} numberOfLines={1} {...textScale.badge}>
                  {t.label}
                </Text>
              </View>
            </Lip>
          </Touchable>
        );
      })}
    </View>
  );
}

/* ═══════════════════════ OYUN KARTI ═══════════════════════ */

export interface TileMeta {
  /** Kart altındaki kısa satır (bölüm, rekor …). */
  line: string;
  stars: number | null;
  lives?: number | null;
  /** Amblemin sol üstünde vurgulu etiket (Düello, Bugün, Online …). */
  flag?: string | null;
  /** Alınacak bir şey var. */
  hot?: boolean;
}

/** Oyun kartı: beyaz kart, üstte oyunun amblem karosu, altta başlık ve durum. */
export const GameCard = React.memo(function GameCard({
  title,
  game,
  hue,
  meta,
  width,
  onPress,
  onFlag,
  accessibilityLabel,
}: {
  title: string;
  game: string;
  hue?: HueName;
  meta: TileMeta;
  width: number;
  onPress: () => void;
  onFlag?: () => void;
  accessibilityLabel: string;
}) {
  const pad = 6;
  const S = width - pad * 2;
  const flag = meta.flag ? (
    <View style={[styles.flag, meta.hot ? styles.flagHot : null]}>
      <Text style={styles.flagText} {...textScale.badge}>
        {meta.flag}
      </Text>
    </View>
  ) : null;
  return (
    <Touchable onPress={onPress} haptic="selection" feedback="card" accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={{ width }}>
      <Lip color={INK.white} lip={HUE.paper.shade} rounded={24} depth={5}>
        <View style={{ padding: pad }}>
          <EmblemTile game={game} hue={hue ?? GAME_HUE[game]} size={S} rounded={19} inset={0.09} />
          <View style={styles.cardFoot}>
            <GameText size={title.length > 13 ? 15 : 17} ink={INK.ink} black>
              {title}
            </GameText>
            <View style={styles.cardLine}>
              <Text style={styles.cardLineText} numberOfLines={1} {...textScale.badge}>
                {meta.line}
              </Text>
              {meta.stars != null ? (
                <View style={styles.cardStars}>
                  <StarObj size={16} />
                  <Text style={styles.cardStarText} {...textScale.badge}>
                    {meta.stars > 999 ? `${Math.floor(meta.stars / 1000)}B` : meta.stars}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>
      </Lip>
      <View style={[styles.cardChips, { top: pad + 7, left: pad + 7, right: pad + 7 }]} pointerEvents="box-none">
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
            <HeartObj size={15} />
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

/** Beyaz alt menü; ortada yükseltilmiş altın "Oyunlar" düğmesi. */
export function HubNav({ left, right, center, bottomInset }: { left: NavItem[]; right: NavItem[]; center: Omit<NavItem, "obj">; bottomInset: number }) {
  return (
    <View style={[styles.nav, { paddingBottom: Math.max(bottomInset, space.sm) }]}>
      <View style={styles.navRow}>
        {left.map((it) => (
          <NavButton key={it.key} item={it} />
        ))}
        <Touchable onPress={center.onPress} haptic="light" feedback="icon" style={styles.navCenter} accessibilityRole="button" accessibilityLabel={center.label} accessibilityState={{ selected: true }}>
          <View style={styles.navOrbRing}>
            <Lip color={HUE.gold.base} lip={HUE.gold.shade} rounded={30} depth={4} style={styles.navOrb}>
              <View style={styles.center}>
                <PadObj size={42} />
              </View>
            </Lip>
          </View>
          <Text style={[styles.navLabel, styles.navLabelOn]} numberOfLines={1} {...textScale.badge}>
            {center.label}
          </Text>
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
        <GameObject name={item.obj} size={32} />
        {item.badge ? <View style={styles.navDot} /> : null}
      </View>
      <Text style={styles.navLabel} numberOfLines={1} {...textScale.badge}>
        {item.label}
      </Text>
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
    Animated.timing(v, { toValue: 1, duration: 380, delay: 80 + index * 60, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [index, reduce, v]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }]}>{children}</Animated.View>
  );
}

/* ═══════════════════════ STİLLER ═══════════════════════ */

const styles = StyleSheet.create({
  gameText: { fontFamily: fonts.heading, color: INK.white, includeFontPadding: false },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  lipFace: { flex: 1, overflow: "hidden" },

  pillWrap: { alignSelf: "flex-start" },
  pill: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.xs, paddingHorizontal: space.lg },

  hud: { flexDirection: "row", alignItems: "center", gap: space.sm },
  hudNarrow: { gap: space.xs },
  caps: { flex: 1, minWidth: 0, flexDirection: "row", gap: space.s },
  capsNarrow: { gap: space.xs },
  capOuter: { flexGrow: 1, flexShrink: 1, flexBasis: "auto", minWidth: 0 },
  capCompact: { flexGrow: 0, flexShrink: 0 },
  cap: { flex: 1, flexDirection: "row", alignItems: "center", gap: space.xs, paddingLeft: 4, paddingRight: 5 },
  capText: { flexShrink: 0, paddingRight: space.xs },
  capPlus: { marginLeft: "auto", width: 22, height: 22, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: ACTION.play.shade },
  onObj: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", paddingBottom: 2 },

  dock: { flexDirection: "row", justifyContent: "space-around", alignItems: "flex-end", paddingTop: space.sm, paddingBottom: space.xs, paddingHorizontal: space.xxs },
  dockItem: { flex: 1, alignItems: "center", gap: 2 },
  dockLabel: { ...type.labelXs, fontFamily: fonts.heading, color: INK.ink },
  badge: { position: "absolute", top: -4, right: -6, width: 20, height: 20, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: ACTION.alert.base, borderWidth: 2, borderColor: INK.white },
  badgeText: { ...type.numSmStrong, color: INK.white },

  deck: { gap: space.sm },
  dots: { flexDirection: "row", justifyContent: "center", gap: space.xs },
  dot: { width: 8, height: 8, borderRadius: radius.pill, backgroundColor: INK.railStrong },
  dotOn: { width: 22, backgroundColor: INK.white },

  stageArt: { position: "absolute", right: space.xs },
  stageText: { flex: 1, paddingLeft: space.lg, paddingTop: space.md, gap: 3, alignItems: "flex-start" },
  stageTag: { paddingHorizontal: space.sm, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: INK.white },
  stageTagText: { ...type.labelXs, fontFamily: fonts.heading },
  stageSub: { ...type.labelSm, fontFamily: fonts.medium, color: INK.white },
  stageCta: { marginTop: space.sm },

  tabs: { flexDirection: "row", gap: 5 },
  tabTouch: { flex: 1 },
  tab: { height: 66 },
  tabInner: { flex: 1, alignItems: "center", justifyContent: "center", gap: 2 },
  tabLabel: { ...type.labelXs, fontFamily: fonts.heading },

  cardFoot: { paddingHorizontal: space.xs, paddingTop: space.sm, paddingBottom: space.xxs, gap: 1 },
  cardLine: { flexDirection: "row", alignItems: "center", gap: space.xs },
  cardLineText: { ...type.labelXs, fontFamily: fonts.semibold, color: INK.inkSoft, flex: 1, minWidth: 0 },
  cardStars: { flexDirection: "row", alignItems: "center", gap: 2 },
  cardStarText: { ...type.numSmStrong, color: INK.ink },
  cardChips: { position: "absolute", flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  chip: { flexDirection: "row", alignItems: "center", gap: 2, height: 24, paddingLeft: 4, paddingRight: 8, borderRadius: radius.pill, backgroundColor: INK.white },
  chipText: { ...type.numSmStrong, color: INK.ink },
  flag: { height: 24, paddingHorizontal: 9, borderRadius: radius.pill, justifyContent: "center", backgroundColor: INK.ink },
  flagHot: { backgroundColor: ACTION.alert.base },
  flagText: { ...type.labelXs, fontFamily: fonts.heading, color: INK.white },

  nav: { position: "absolute", left: 0, right: 0, bottom: 0, paddingTop: space.xs, backgroundColor: INK.white, borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl },
  navRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-around", paddingHorizontal: space.xs },
  navBtn: { flex: 1, alignItems: "center", gap: 2, paddingVertical: space.xxs },
  navLabel: { ...type.labelXs, fontFamily: fonts.semibold, color: INK.inkSoft },
  navLabelOn: { fontFamily: fonts.heading, color: INK.ink },
  navDot: { position: "absolute", top: 0, right: -4, width: 12, height: 12, borderRadius: radius.pill, backgroundColor: ACTION.alert.base, borderWidth: 2, borderColor: INK.white },
  navCenter: { flex: 1.2, alignItems: "center", gap: 2, marginTop: -30 },
  navOrbRing: { padding: 4, borderRadius: radius.pill, backgroundColor: INK.white },
  navOrb: { width: 62, height: 62 },
});
