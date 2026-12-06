/**
 * OYUN DÜNYASI PARÇALARI — 2026-12 v9: GÜNDÜZ "ATÖLYE" · GECE "GECE MAÇI".
 *
 * v8 "Sade" (tek renk blok + tek beyaz simge) "çok basit" bulundu. v9'da
 * sadelik korunur ama her kartta bir fikir var: oyunun renginin tonlarıyla
 * çizilmiş, mekaniğini anlatan sahne (Illustration), oyuncunun durumunu
 * gösteren ilerleme halkası/çubuğu, "kaldığın yer" geniş kartı.
 *   · GÜNDÜZ: açık zemin, kart tümüyle oyunun renginde, çizim kenardan taşar;
 *     sekmeler beyaz dilimli bölmeli düğme; ana düğme koyu mürekkep.
 *   · GECE: koyu zemin + silik saha çizgileri; kartın üstü renkli çizim, altı
 *     koyu panel + ilerleme çubuğu; vurgu neon sarı-yeşil.
 * Mod açılıştaki temadan gelir (`WP.night`). Renkler `worldPalette`.
 *
 * Parçalar: GameText · Lip · PillButton · CoinDot · HudBar · DailyDock ·
 * Stage · CategoryTabs · GameCard · HubNav · Rise.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, ScrollView, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { Touchable, useReduceMotion } from "@/components/ui";
import { TOOL_COLOR, WP, gameColor } from "@/lib/game/worldPalette";
import { HUE, type Tone } from "@/lib/game/posterPalette";
import { fonts, radius, space, textScale, touchSlop, type } from "@/theme";

import { Illustration } from "./Illustration";
import type { ObjectName } from "./Objects";

export const fmtShort = (n: number) => (n < 10_000 ? n.toLocaleString("tr-TR") : `${(Math.floor(n / 100) / 10).toLocaleString("tr-TR")}B`);

/* ═══════════════════════ YAZI ═══════════════════════ */

/** Oyun dünyasının başlık yazısı: dik, kalın. Varsayılan beyaz (renkli blok üstü); açık zeminde `ink`. */
export function GameText({ size = 16, style, children, lines = 1, ink, black = false }: { size?: number; style?: StyleProp<TextStyle>; children: React.ReactNode; lines?: number; ink?: string; black?: boolean }) {
  return (
    <Text
      numberOfLines={lines}
      {...textScale.badge}
      style={[styles.gameText, { fontSize: size, lineHeight: Math.round(size * 1.2), letterSpacing: black ? -size * 0.025 : -size * 0.01 }, ink ? { color: ink } : null, style]}
    >
      {children}
    </Text>
  );
}

/* ═══════════════════════ YÜZEY ═══════════════════════ */

/** Düz yüzey; `depth` > 0 ise altında ince koyu şerit (yalnız düğmelerde). */
export function Lip({ color, lip, rounded, depth = 0, style, children }: { color: string; lip?: string; rounded: number; depth?: number; style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  return (
    <View style={[{ borderRadius: rounded, backgroundColor: lip ?? color, paddingBottom: depth }, style]}>
      <View style={[styles.lipFace, { borderRadius: rounded, backgroundColor: color }]}>{children}</View>
    </View>
  );
}

/** Hap düğme (Oyna …). */
export function PillButton({ label, icon = null, height = 40, tone = HUE.paper, ink = WP.ink, face }: { label: string; icon?: keyof typeof Ionicons.glyphMap | null; height?: number; tone?: Tone; ink?: string; face?: string }) {
  return (
    <View pointerEvents="none" style={[styles.pill, { height, borderRadius: height / 2, backgroundColor: face ?? tone.base }]}>
      <Text style={[styles.pillText, { color: ink, fontSize: Math.round(height * 0.38) }]} {...textScale.badge}>
        {label}
      </Text>
      {icon ? <Ionicons name={icon} size={Math.round(height * 0.38)} color={ink} /> : null}
    </View>
  );
}

/* ═══════════════════════ JETON / YILDIZ ═══════════════════════ */

export function CoinDot({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20">
      <Circle cx={10} cy={10} r={9} fill={WP.coin} />
      <Circle cx={10} cy={10} r={5.4} fill={WP.coinInner} />
    </Svg>
  );
}

/* ═══════════════════════ ÜST ŞERİT ═══════════════════════ */

export interface HudLives {
  lives: number;
  max: number;
  /** Sıradaki can süresi ("12:31") ya da "Dolu". */
  label: string | null;
}

/**
 * Üst şerit: geri · (başlık) · can · jeton · yıldız · (ayarlar).
 * Beyaz haplar, koyu rakam. Oyun Merkezi başlık verir, ayarları alt menüde tutar.
 */
export function HudBar({
  onBack,
  title,
  lives,
  onLives,
  coins,
  onCoins,
  stars,
  onStars,
  onSettings,
}: {
  onBack: () => void;
  title?: string;
  lives?: HudLives | null;
  onLives?: () => void;
  coins: number | null;
  onCoins?: () => void;
  stars: number | null;
  onStars?: () => void;
  onSettings?: () => void;
}) {
  const { width } = useWindowDimensions();
  const narrow = width < 360;
  const btn = narrow ? 36 : 38;
  const full = lives ? lives.lives >= lives.max : true;
  const timer = lives && !full && lives.label && lives.label !== "Dolu" ? lives.label : null;
  return (
    <View style={styles.hud}>
      <RoundButton size={btn} icon="chevron-back" label="Geri" onPress={onBack} />
      {title ? (
        <Text style={[styles.hudTitle, narrow && styles.hudTitleNarrow]} numberOfLines={1} {...textScale.badge} accessibilityRole="header">
          {title}
        </Text>
      ) : (
        <View style={styles.flex} />
      )}
      {lives ? (
        <Chip onPress={onLives} label={`Can ${lives.lives}/${lives.max}${timer ? `, sıradaki ${timer}` : ""}`} height={btn}>
          <Ionicons name="heart" size={17} color={WP.heart} />
          <Text style={styles.chipNum} {...textScale.badge}>
            {timer ?? lives.lives}
          </Text>
        </Chip>
      ) : null}
      <Chip onPress={onCoins ?? onStars} label={`Jeton ${coins ?? 0}, yıldız ${stars ?? 0}`} height={btn}>
        <CoinDot size={17} />
        <Text style={styles.chipNum} {...textScale.badge}>
          {coins != null ? fmtShort(coins) : "–"}
        </Text>
        <View style={styles.chipSep} />
        <Ionicons name="star" size={16} color={WP.star} />
        <Text style={styles.chipNum} {...textScale.badge}>
          {stars != null ? fmtShort(stars) : "–"}
        </Text>
      </Chip>
      {onSettings ? <RoundButton size={btn} icon="settings-outline" label="Ayarlar" onPress={onSettings} /> : null}
    </View>
  );
}

function RoundButton({ size, icon, label, onPress }: { size: number; icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return (
    <Touchable onPress={onPress} hitSlop={touchSlop(size)} haptic="light" feedback="icon" accessibilityRole="button" accessibilityLabel={label} style={[styles.round, { width: size, height: size }]}>
      <Ionicons name={icon} size={Math.round(size * 0.5)} color={WP.ink} />
    </Touchable>
  );
}

function Chip({ onPress, label, height, children }: { onPress?: () => void; label: string; height: number; children: React.ReactNode }) {
  return (
    <Touchable onPress={onPress} disabled={!onPress} haptic="selection" feedback="chip" style={[styles.chip, { height, borderRadius: height / 2 }]} accessibilityRole="button" accessibilityLabel={label}>
      {children}
    </Touchable>
  );
}

/* ═══════════════════════ GÜNLÜK ÖDÜLLER ═══════════════════════ */

export interface DockItem {
  key: string;
  obj: ObjectName;
  label: string;
  ready?: boolean;
  onPress: () => void;
}

const DOCK_LOOK: Partial<Record<ObjectName, { icon: keyof typeof Ionicons.glyphMap; color: string }>> = {
  gift: { icon: "gift", color: TOOL_COLOR.gift },
  wheel: { icon: "aperture", color: TOOL_COLOR.wheel },
  chest: { icon: "cube", color: TOOL_COLOR.chest },
  goal: { icon: "football", color: TOOL_COLOR.penalty },
  trophy: { icon: "trophy", color: TOOL_COLOR.board },
  bolt: { icon: "flash", color: TOOL_COLOR.shop },
  gems: { icon: "apps", color: TOOL_COLOR.more },
};

/** Ödül ve araç şeridi: renkli karelerde sade ikonlar. Rozet yalnız alınabilir ödülde. */
export function DailyDock({ items, size = 42, style }: { items: DockItem[]; size?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.dock, style]}>
      {items.map((it) => {
        const look = DOCK_LOOK[it.obj] ?? { icon: "ellipse" as const, color: TOOL_COLOR.more };
        return (
          <Touchable key={it.key} onPress={it.onPress} haptic="selection" feedback="icon" style={styles.dockItem} accessibilityRole="button" accessibilityLabel={it.ready ? `${it.label}, alınacak ödül var` : it.label}>
            <View style={[styles.dockIcon, { width: size, height: size, borderRadius: size * 0.32, backgroundColor: look.color }]}>
              <Ionicons name={look.icon} size={Math.round(size * 0.5)} color={WP.white} />
              {it.ready ? <View style={styles.badge} /> : null}
            </View>
            <Text style={styles.dockLabel} numberOfLines={1} {...textScale.badge}>
              {it.label}
            </Text>
          </Touchable>
        );
      })}
    </View>
  );
}

/* ═══════════════════════ İLERLEME HALKASI ═══════════════════════ */

export function Ring({ value, size = 20, stroke = 3, color = WP.white, track = WP.onColorChip }: { value: number; size?: number; stroke?: number; color?: string; track?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <Svg width={size} height={size}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
      {v > 0 ? (
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeDasharray={`${c * v} ${c}`} strokeLinecap="round" transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      ) : null}
    </Svg>
  );
}

/* ═══════════════════════ VİTRİN ═══════════════════════ */

export interface Feature {
  key: string;
  /** Küçük üst satır ("CANLI · 18 SAAT KALDI", "ONLINE" …). */
  tag: string;
  /** Üst satırın başında canlı noktası. */
  live?: boolean;
  title: string;
  sub: string;
  /** Çizimi kullanılacak oyun ve kartın rengi. */
  game: string;
  color?: string;
  cta: string;
  onPress: () => void;
}

const STAGE_H = 196;

/** Kaydırmalı büyük kart: solda yazı + düğme, sağda kenardan taşan büyük çizim. */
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
        {items.map((f) => (
          <StageCard key={f.key} f={f} width={width} />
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

function StageCard({ f, width }: { f: Feature; width: number }) {
  const color = f.color ?? gameColor(f.game);
  const art = Math.round(Math.min(220, width * 0.58));
  return (
    <Touchable onPress={f.onPress} haptic="medium" feedback="card" accessibilityRole="button" accessibilityLabel={`${f.title}. ${f.sub}`} style={[styles.stage, { width, height: STAGE_H, backgroundColor: color }]}>
      <Illustration game={f.game} color={color} size={art} style={{ position: "absolute", right: -art * 0.08, top: (STAGE_H - art) / 2 + 4 }} />
      <View style={[styles.stageText, { width: width - art * 0.78 - space.lg }]}>
        <View style={styles.stageTagRow}>
          {f.live ? <View style={styles.liveDot} /> : null}
          <Text style={styles.stageTag} numberOfLines={1} {...textScale.badge}>
            {f.tag.toLocaleUpperCase("tr-TR")}
          </Text>
        </View>
        <GameText size={width < 340 ? 24 : 27} lines={2} black>
          {f.title}
        </GameText>
        <Text style={styles.stageSub} numberOfLines={2} {...textScale.badge}>
          {f.sub}
        </Text>
      </View>
      <View style={styles.stageCta}>
        <View style={[styles.stageBtn, { backgroundColor: WP.night ? WP.accent : WP.white }]}>
          <Ionicons name="play" size={14} color={WP.night ? WP.accentInk : color} />
          <Text style={[styles.stageBtnText, { color: WP.night ? WP.accentInk : color }]} {...textScale.badge}>
            {f.cta}
          </Text>
        </View>
      </View>
    </Touchable>
  );
}

/* ═══════════════════════ SEKMELER ═══════════════════════ */

export interface TabDef<K extends string> {
  key: K;
  label: string;
  obj?: ObjectName;
  count: number;
}

/** Gündüz: beyaz dilimli bölmeli düğme. Gece: çerçeveli haplar, seçili neon. */
export function CategoryTabs<K extends string>({ tabs, value, onChange }: { tabs: TabDef<K>[]; value: K; onChange: (k: K) => void }) {
  const items = tabs.map((t) => {
    const on = t.key === value;
    return (
      <Touchable
        key={t.key}
        onPress={() => onChange(t.key)}
        haptic="selection"
        feedback="chip"
        style={[WP.night ? styles.pillTab : styles.segTab, on && (WP.night ? styles.pillTabOn : styles.segTabOn)]}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        accessibilityLabel={`${t.label}, ${t.count} oyun`}
      >
        <Text style={[styles.tabText, on && styles.tabTextOn]} numberOfLines={1} {...textScale.badge}>
          {t.label}
        </Text>
      </Touchable>
    );
  });
  if (!WP.night) {
    return (
      <View style={styles.seg} accessibilityRole="tablist">
        {items}
      </View>
    );
  }
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills} accessibilityRole="tablist">
      {items}
    </ScrollView>
  );
}

/* ═══════════════════════ OYUN KARTI ═══════════════════════ */

export interface TileMeta {
  /** Kartın altındaki kısa satır (bölüm, rekor …). */
  line: string;
  stars: number | null;
  lives?: number | null;
  /** Sağ üstte küçük etiket (Düello, Bugün, Online …). */
  flag?: string | null;
  /** Alınacak bir şey var. */
  hot?: boolean;
  /** 0–1 ilerleme (lig basamağı içinde bölüm, günlük yıldız …); yoksa halka/çubuk yok. */
  progress?: number | null;
}

/**
 * Oyun kartı. `wide`: tam genişlik "kaldığın yer" kartı (üstte küçük etiket).
 * Gündüz kart tümüyle oyunun renginde; gece üstü renkli çizim, altı koyu panel.
 */
export const GameCard = React.memo(function GameCard({
  title,
  game,
  color,
  meta,
  width,
  wide = false,
  tag,
  onPress,
  onFlag,
  accessibilityLabel,
}: {
  title: string;
  game: string;
  color?: string;
  meta: TileMeta;
  width: number;
  wide?: boolean;
  tag?: string | null;
  onPress: () => void;
  onFlag?: () => void;
  accessibilityLabel: string;
}) {
  const bg = color ?? gameColor(game);
  const flag = meta.flag ? (
    <View style={styles.flag}>
      <Text style={[styles.flagText, { color: bg }]} {...textScale.badge}>
        {meta.flag}
      </Text>
    </View>
  ) : null;
  const chips = (
    <View style={styles.cardChips} pointerEvents="box-none">
      {meta.lives != null ? (
        <View style={styles.lifeChip}>
          <Ionicons name="heart" size={12} color={WP.white} />
          <Text style={styles.lifeText} {...textScale.badge}>
            {meta.lives}
          </Text>
        </View>
      ) : null}
      {flag ? (
        onFlag ? (
          <Touchable onPress={onFlag} haptic="selection" feedback="chip" hitSlop={8} accessibilityRole="button" accessibilityLabel={`${title}: ${meta.flag}`}>
            {flag}
          </Touchable>
        ) : (
          flag
        )
      ) : null}
    </View>
  );
  const tagEl = tag ? (
    <Text style={styles.cardTag} numberOfLines={1} {...textScale.badge}>
      {tag.toLocaleUpperCase("tr-TR")}
    </Text>
  ) : null;
  const starsText = meta.stars != null ? (meta.stars > 999 ? `${Math.floor(meta.stars / 1000)}B` : String(meta.stars)) : null;

  if (WP.night) {
    const H = wide ? 176 : Math.round(Math.max(176, Math.min(206, width * 1.16)));
    const top = H - 64;
    const art = wide ? Math.round(top * 1.5) : Math.round(H * 0.98);
    return (
      <Touchable onPress={onPress} haptic="selection" feedback="card" accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={[styles.nCard, { width, height: H }]}>
        <View style={[styles.nTop, { height: top, backgroundColor: bg }]}>
          <Illustration game={game} color={bg} size={art} style={{ position: "absolute", right: wide ? -art * 0.05 : -art * 0.08, bottom: wide ? -art * 0.3 : -art * 0.16 }} />
          <View style={styles.nTopRow}>
            {starsText != null ? (
              <View style={styles.nStar}>
                <Ionicons name="star" size={12} color={WP.star} />
                <Text style={styles.lifeText} {...textScale.badge}>
                  {starsText}
                </Text>
              </View>
            ) : (
              <View />
            )}
          </View>
          {wide ? <View style={styles.nWideTag}>{tagEl}</View> : null}
          {chips}
        </View>
        <View style={styles.nFoot}>
          <GameText size={title.length > 13 ? 15 : 16} ink={WP.ink}>
            {title}
          </GameText>
          <View style={styles.nLine}>
            {meta.progress != null ? (
              <View style={styles.nTrack}>
                <View style={[styles.nBar, { width: `${Math.max(4, meta.progress * 100)}%`, backgroundColor: bg }]} />
              </View>
            ) : null}
            <Text style={[styles.nLineText, meta.progress == null && styles.flex]} numberOfLines={1} {...textScale.badge}>
              {meta.line}
            </Text>
          </View>
        </View>
      </Touchable>
    );
  }

  const H = wide ? 150 : Math.round(Math.max(160, Math.min(186, width * 1.04)));
  const art = wide ? 172 : Math.round(H * 1.0);
  return (
    <Touchable onPress={onPress} haptic="selection" feedback="card" accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={[styles.card, { width, height: H, backgroundColor: bg }]}>
      <Illustration game={game} color={bg} size={art} style={{ position: "absolute", right: wide ? -6 : -art * 0.14, bottom: wide ? -art * 0.2 : -art * 0.16 }} />
      <View style={[styles.cardHead, { maxWidth: wide ? width - art + 10 : width - space.lg * 2 }]}>
        {tagEl}
        <GameText size={wide ? 22 : title.length > 13 ? 16 : 18} lines={2} black>
          {title}
        </GameText>
      </View>
      <View style={styles.cardChip}>
        {meta.progress != null ? <Ring value={meta.progress} /> : null}
        <Text style={styles.cardChipText} numberOfLines={1} {...textScale.badge}>
          {meta.line}
        </Text>
        {starsText != null ? (
          <>
            <Ionicons name="star" size={11} color={WP.white} />
            <Text style={styles.cardChipText} {...textScale.badge}>
              {starsText}
            </Text>
          </>
        ) : null}
      </View>
      {chips}
    </Touchable>
  );
});

/* ═══════════════════════ ALT MENÜ ═══════════════════════ */

export interface NavItem {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  badge?: boolean;
  active?: boolean;
}

/** Sade alt menü: ince ikon + etiket; etkin olan gündüz koyu, gece neon. */
export function HubNav({ items, bottomInset }: { items: NavItem[]; bottomInset: number }) {
  return (
    <View style={[styles.nav, { paddingBottom: Math.max(bottomInset, space.sm) }]}>
      {items.map((it) => (
        <Touchable
          key={it.key}
          onPress={it.onPress}
          haptic="selection"
          feedback="icon"
          style={styles.navBtn}
          accessibilityRole="button"
          accessibilityState={{ selected: Boolean(it.active) }}
          accessibilityLabel={it.badge ? `${it.label}, yeni` : it.label}
        >
          <View>
            <Ionicons name={it.icon} size={23} color={it.active ? WP.navOn : WP.navOff} />
            {it.badge ? <View style={styles.navDot} /> : null}
          </View>
          <Text style={[styles.navLabel, it.active && styles.navLabelOn]} numberOfLines={1} {...textScale.badge}>
            {it.label}
          </Text>
        </Touchable>
      ))}
    </View>
  );
}

/* ═══════════════════════ GİRİŞ HAREKETİ ═══════════════════════ */

/** İçeriğin sırayla hafifçe yükselip gelmesi (bir kez; hareketi azalt → yok). */
export function Rise({ index, children, style }: { index: number; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) return;
    Animated.timing(v, { toValue: 1, duration: 320, delay: 60 + index * 50, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [index, reduce, v]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }]}>{children}</Animated.View>
  );
}

/* ═══════════════════════ STİLLER ═══════════════════════ */

const styles = StyleSheet.create({
  gameText: { fontFamily: fonts.heading, color: WP.white, includeFontPadding: false },
  flex: { flex: 1 },
  lipFace: { flex: 1, overflow: "hidden" },

  pill: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.xs, paddingHorizontal: space.xl, alignSelf: "flex-start" },
  pillText: { fontFamily: fonts.heading, includeFontPadding: false },

  hud: { flexDirection: "row", alignItems: "center", gap: space.xs },
  hudTitle: { ...type.h1, fontFamily: fonts.heading, color: WP.ink, flex: 1, marginLeft: space.xs },
  hudTitleNarrow: { ...type.h2 },
  round: { borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: WP.chip },
  chip: { flexDirection: "row", alignItems: "center", gap: 5, paddingLeft: 10, paddingRight: 13, backgroundColor: WP.chip },
  chipNum: { ...type.label, fontFamily: fonts.heading, color: WP.chipInk },
  chipSep: { width: 1, height: 16, marginHorizontal: 5, backgroundColor: WP.line },

  dock: { flexDirection: "row", justifyContent: "space-around", paddingVertical: space.sm, paddingHorizontal: space.xxs, borderRadius: radius.xl, backgroundColor: WP.surface, borderWidth: WP.night ? 1 : 0, borderColor: WP.line },
  dockItem: { flex: 1, alignItems: "center", gap: 4 },
  dockIcon: { alignItems: "center", justifyContent: "center" },
  dockLabel: { ...type.labelXs, fontFamily: fonts.semibold, color: WP.soft },
  badge: { position: "absolute", top: -3, right: -3, width: 12, height: 12, borderRadius: radius.pill, backgroundColor: WP.badge, borderWidth: 2, borderColor: WP.surface },

  deck: { gap: space.sm },
  dots: { flexDirection: "row", justifyContent: "center", gap: 5 },
  dot: { width: 6, height: 6, borderRadius: radius.pill, backgroundColor: WP.line },
  dotOn: { width: 18, backgroundColor: WP.night ? WP.accent : WP.ink },

  stage: { borderRadius: 30, overflow: "hidden", padding: space.xl },
  stageText: { gap: 3 },
  stageTagRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  liveDot: { width: 7, height: 7, borderRadius: radius.pill, backgroundColor: WP.white },
  stageTag: { ...type.labelXs, fontFamily: fonts.semibold, color: WP.onColorSoft, letterSpacing: 0.5 },
  stageSub: { ...type.labelSm, fontFamily: fonts.medium, color: WP.onColorSoft },
  stageCta: { position: "absolute", left: space.xl, bottom: space.xl },
  stageBtn: { flexDirection: "row", alignItems: "center", gap: 8, height: 42, paddingLeft: 16, paddingRight: 20, borderRadius: radius.pill },
  stageBtnText: { ...type.label, fontFamily: fonts.heading },

  seg: { flexDirection: "row", gap: 4, padding: 4, borderRadius: 16, backgroundColor: WP.well },
  segTab: { flex: 1, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  segTabOn: { backgroundColor: WP.tabOn },
  pills: { gap: 8 },
  pillTab: { paddingHorizontal: 15, height: 38, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: WP.line },
  pillTabOn: { backgroundColor: WP.tabOn, borderColor: WP.tabOn },
  tabText: { ...type.label, fontFamily: fonts.semibold, color: WP.tabOff },
  tabTextOn: { color: WP.tabOnInk },

  card: { borderRadius: 26, padding: space.lg, overflow: "hidden" },
  cardHead: { gap: 2 },
  cardTag: { ...type.labelXs, fontFamily: fonts.semibold, color: WP.onColorSoft, letterSpacing: 0.5 },
  cardChip: { position: "absolute", left: space.md, bottom: space.md, flexDirection: "row", alignItems: "center", gap: 5, height: 30, paddingLeft: 6, paddingRight: 11, borderRadius: radius.pill, backgroundColor: WP.onColorChip },
  cardChipText: { ...type.labelSm, fontFamily: fonts.heading, color: WP.white },
  cardChips: { position: "absolute", top: space.md, right: space.md, flexDirection: "row", alignItems: "center", gap: space.xs },
  lifeChip: { flexDirection: "row", alignItems: "center", gap: 3, height: 24, paddingHorizontal: 8, borderRadius: radius.pill, backgroundColor: WP.onColorChip },
  lifeText: { ...type.numSmStrong, color: WP.white },
  flag: { height: 24, paddingHorizontal: 9, borderRadius: radius.pill, justifyContent: "center", backgroundColor: WP.white },
  flagText: { ...type.labelXs, fontFamily: fonts.heading },

  nCard: { borderRadius: 24, overflow: "hidden", backgroundColor: WP.surface, borderWidth: 1, borderColor: WP.line },
  nTop: { overflow: "hidden", borderTopLeftRadius: 23, borderTopRightRadius: 23 },
  nTopRow: { position: "absolute", top: space.sm, left: space.sm },
  nStar: { flexDirection: "row", alignItems: "center", gap: 4, height: 24, paddingHorizontal: 9, borderRadius: radius.pill, backgroundColor: WP.onColorChip },
  nWideTag: { position: "absolute", left: space.md, bottom: space.sm },
  nFoot: { flex: 1, justifyContent: "center", paddingHorizontal: space.md, gap: 5 },
  nLine: { flexDirection: "row", alignItems: "center", gap: space.sm },
  nTrack: { flex: 1, height: 5, borderRadius: radius.pill, backgroundColor: WP.line, overflow: "hidden" },
  nBar: { height: 5, borderRadius: radius.pill },
  nLineText: { ...type.labelXs, fontFamily: fonts.semibold, color: WP.soft, flexShrink: 1 },

  nav: { position: "absolute", left: 0, right: 0, bottom: 0, flexDirection: "row", justifyContent: "space-around", paddingTop: space.sm, backgroundColor: WP.nav, borderTopWidth: 1, borderTopColor: WP.line },
  navBtn: { flex: 1, alignItems: "center", gap: 3 },
  navLabel: { ...type.labelXs, fontFamily: fonts.semibold, color: WP.navOff },
  navLabelOn: { color: WP.navOn },
  navDot: { position: "absolute", top: -1, right: -5, width: 10, height: 10, borderRadius: radius.pill, backgroundColor: WP.badge, borderWidth: 2, borderColor: WP.bg },
});
