/**
 * OYUN EVİ PARÇALARI — v11.
 *
 *   ToonHud       ‹ · can · jeton · yıldız · ⚙ (3B nesneli lacivert kapsüller)
 *   EventBar      Yıldız Sandığı şeridi (mavi panel, altın dolgu, sağda sandık)
 *   Pedestal      yan sütun ödülü: kaide + 3B nesne + şerit etiket + rozet
 *   LevelStone    ortada büyük mor bölüm taşı
 *   Showcase      skor oyunlarında ortada oyunun 3B amblemi + adı + istatistik
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { StyleSheet, View, useWindowDimensions, type ImageSourcePropType } from "react-native";

import { Touchable } from "@/components/ui";
import { radius } from "@/theme";
import { TOON, gameArt3d, type Art3DKey, type ToonTone } from "@/lib/game/toon";

import { Bob, Wiggle } from "@/components/gamehome/GameMotion";
import { Art, Bang, Plate, ProgressBar, ToonPanel, ToonText } from "./Toon";

const fmt = (n: number) => (n < 10_000 ? n.toLocaleString("tr-TR") : n < 1_000_000 ? `${Math.floor(n / 1000)}B` : `${(Math.floor(n / 100_000) / 10).toLocaleString("tr-TR")}M`);

/* ═══════════════════════ ÜST ŞERİT ═══════════════════════ */

function RoundBtn({ icon, art, onPress, label, size = 44 }: { icon?: keyof typeof Ionicons.glyphMap; art?: Art3DKey; onPress?: () => void; label: string; size?: number }) {
  return (
    <Touchable onPress={onPress} haptic="selection" feedback="icon" accessibilityRole="button" accessibilityLabel={label}>
      <ToonPanel tone={TOON.blue} rounded={size * 0.32} depth={3} inner={[styles.round, { width: size, height: size }]}>
        {art ? <Art name={art} size={size * 0.72} /> : <Ionicons name={icon ?? "ellipse"} size={size * 0.55} color={TOON.white} />}
      </ToonPanel>
    </Touchable>
  );
}

function Capsule({ art, value, onPress, plus, label }: { art: Art3DKey; value: string; onPress?: () => void; plus?: boolean; label: string }) {
  return (
    <Touchable onPress={onPress} disabled={!onPress} haptic="selection" feedback="icon" style={styles.capWrap} accessibilityRole={onPress ? "button" : "text"} accessibilityLabel={label}>
      <View style={styles.cap}>
        <ToonText size={16}>{value}</ToonText>
      </View>
      <Art name={art} size={36} style={styles.capArt} />
      {plus ? (
        <View style={styles.plus}>
          <Ionicons name="add" size={14} color={TOON.white} />
        </View>
      ) : null}
    </Touchable>
  );
}

export function ToonHud({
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
  lives: { lives: number; max: number; label: string | null } | null;
  onLives?: () => void;
  coins: number | null;
  onCoins?: () => void;
  stars: number | null;
  onStars?: () => void;
  onSettings: () => void;
}) {
  const full = lives ? lives.lives >= lives.max : true;
  const timer = lives && !full && lives.label && lives.label !== "Dolu" ? lives.label : null;
  return (
    <View style={styles.hud}>
      <RoundBtn icon="chevron-back" label="Geri" onPress={onBack} />
      <View style={styles.caps}>
        {lives ? <Capsule art="heart" value={timer ? `${lives.lives} · ${timer}` : String(lives.lives)} onPress={onLives} plus={!full} label={`Can ${lives.lives}/${lives.max}`} /> : null}
        {coins != null ? <Capsule art="coins" value={fmt(coins)} onPress={onCoins} plus={Boolean(onCoins)} label={`${coins} jeton`} /> : null}
        {stars != null ? <Capsule art="star" value={fmt(stars)} onPress={onStars} label={`${stars} yıldız`} /> : null}
      </View>
      <RoundBtn art="gear" label="Ayarlar" onPress={onSettings} />
    </View>
  );
}

/* ═══════════════════════ ETKİNLİK ŞERİDİ ═══════════════════════ */

export function EventBar({ title, value, max, onPress, art = "starchest", chip }: { title: string; value: number; max: number; onPress?: () => void; art?: Art3DKey; chip?: string | null }) {
  const ready = value >= max;
  return (
    <Touchable onPress={onPress} disabled={!onPress} haptic="selection" feedback="card" accessibilityRole="button" accessibilityLabel={`${title} ${value}/${max}`} style={styles.eventWrap}>
      <ToonPanel tone={TOON.blue} rounded={18} depth={4} inner={styles.event}>
        <ToonText size={16} align="left">{title}</ToonText>
        <View style={styles.eventBar}>
          <ProgressBar value={Math.min(value, max)} max={max} />
        </View>
      </ToonPanel>
      <Bob active={ready} amount={3} style={styles.eventArt}>
        <Art name={art} size={78} />
      </Bob>
      {chip ? (
        <View style={styles.eventChip}>
          <ToonText size={12}>{chip}</ToonText>
        </View>
      ) : null}
    </Touchable>
  );
}

/* ═══════════════════════ KAİDE ═══════════════════════ */

export interface PedestalItem {
  key: string;
  art: Art3DKey;
  label: string;
  /** Şeritte yazan (yoksa ad). */
  status?: string | null;
  ready?: boolean;
  plate?: "gold" | "blue";
  onPress: () => void;
}

export function Pedestal({ item, size = 72, index = 0 }: { item: PedestalItem; size?: number; index?: number }) {
  const ready = Boolean(item.ready);
  const tone: ToonTone = ready ? TOON.orange : item.plate === "blue" ? TOON.blue : TOON.green;
  return (
    <Touchable onPress={item.onPress} haptic="selection" feedback="icon" style={[styles.ped, { width: size + 14 }]} accessibilityRole="button" accessibilityLabel={`${item.label}${ready ? ", alınacak ödül var" : item.status ? `, ${item.status}` : ""}`}>
      <Bob active={ready} delay={index * 200} amount={3}>
        <View style={{ width: size, height: size + 4 }}>
          <Plate size={size} kind={item.plate ?? "gold"} />
          <Wiggle active={ready} delay={index * 650}>
            <Art name={item.art} size={size * 0.98} style={{ marginTop: -size * 0.14, marginLeft: size * 0.01 }} />
          </Wiggle>
        </View>
      </Bob>
      <ToonPanel tone={tone} rounded={8} depth={3} style={[styles.rib, { width: size + 12 }]} inner={styles.ribFace}>
        <ToonText size={(item.status ?? item.label).length > 8 ? 12 : 14} stroke={tone.ink}>
          {item.status ?? item.label}
        </ToonText>
      </ToonPanel>
      {ready ? <Bang style={styles.pedBang} /> : null}
    </Touchable>
  );
}

export const pedestalHeight = (size: number) => size + 4 - 14 + 30;

export function PedestalColumn({ items, size, align, offset = 0 }: { items: PedestalItem[]; size: number; align: "left" | "right"; offset?: number }) {
  return (
    <View style={[styles.col, { alignItems: align === "left" ? "flex-start" : "flex-end" }]} pointerEvents="box-none">
      {items.map((it, i) => (
        <Pedestal key={it.key} item={it} size={size} index={i + offset} />
      ))}
    </View>
  );
}

/* ═══════════════════════ BÖLÜM TAŞI ═══════════════════════ */

export function LevelStone({ level, difficulty, onPress, size = 150 }: { level: number; difficulty?: "hard" | "super" | null; onPress?: () => void; size?: number }) {
  const tone = difficulty === "super" ? TOON.red : TOON.purple;
  const tag = difficulty === "super" ? "Süper Zor" : difficulty === "hard" ? "Zor" : null;
  return (
    <Touchable onPress={onPress} disabled={!onPress} haptic="medium" feedback="card" accessibilityRole="button" accessibilityLabel={`${level}. bölüm${tag ? `, ${tag}` : ""}`}>
      <Bob amount={4}>
        <View style={[styles.stoneRing, { borderRadius: size * 0.27 + 6 }]}>
          <ToonPanel tone={tone} rounded={size * 0.27} depth={10} inner={[styles.stone, { width: size, height: size }]}>
            <ToonText size={size * 0.14} stroke={tone.ink}>Bölüm</ToonText>
            <ToonText size={size * (String(level).length > 3 ? 0.3 : 0.4)} stroke={tone.ink} style={styles.stoneNum}>
              {String(level)}
            </ToonText>
            {tag ? (
              <View style={styles.stoneTag}>
                <ToonText size={size * 0.1} stroke={tone.ink}>{tag}</ToonText>
              </View>
            ) : null}
          </ToonPanel>
        </View>
      </Bob>
    </Touchable>
  );
}

/* ═══════════════════════ VİTRİN (skor oyunları) ═══════════════════════ */

export interface ShowStat {
  art: Art3DKey;
  label: string;
  value: string;
}

export function Showcase({ game, title, tagline, stats, size }: { game: string; title: string; tagline?: string; stats: ShowStat[]; size: number }) {
  const { width } = useWindowDimensions();
  const src: ImageSourcePropType = gameArt3d(game);
  return (
    <View style={styles.show} pointerEvents="none">
      <View style={[styles.halo, { width: size * 1.08, height: size * 1.08, borderRadius: size }]} />
      <Bob amount={5}>
        <Art source={src} size={size} />
      </Bob>
      <ToonText size={width < 360 ? 30 : 36} style={styles.showTitle}>{title}</ToonText>
      {tagline ? (
        <View style={styles.tagline}>
          <ToonText size={13} lines={2}>{tagline}</ToonText>
        </View>
      ) : null}
      {stats.length ? (
        <View style={styles.stats}>
          {stats.map((s) => (
            <ToonPanel key={s.label} tone={TOON.navy} rounded={16} depth={3} inner={styles.stat}>
              <Art name={s.art} size={34} />
              <View>
                <ToonText size={11} align="left" stroke={null} color={TOON.blue.hi}>{s.label}</ToonText>
                <ToonText size={18} align="left">{s.value}</ToonText>
              </View>
            </ToonPanel>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hud: { flexDirection: "row", alignItems: "center", gap: 8 },
  round: { alignItems: "center", justifyContent: "center" },
  caps: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 14, paddingLeft: 12 },
  capWrap: { flexShrink: 1 },
  cap: {
    height: 32,
    minWidth: 58,
    borderRadius: radius.pill,
    paddingLeft: 26,
    paddingRight: 10,
    justifyContent: "center",
    backgroundColor: TOON.navy.grad[1],
    borderWidth: 1.5,
    borderColor: TOON.navy.hi,
  },
  capArt: { position: "absolute", left: -14, top: -2 },
  plus: {
    position: "absolute",
    left: -4,
    bottom: -6,
    width: 18,
    height: 18,
    borderRadius: radius.pill,
    backgroundColor: TOON.green.grad[1],
    borderWidth: 1.5,
    borderColor: TOON.white,
    alignItems: "center",
    justifyContent: "center",
  },
  eventWrap: { paddingRight: 30, marginTop: 4 },
  event: { paddingLeft: 14, paddingRight: 52, paddingTop: 8, paddingBottom: 10 },
  eventBar: { marginTop: 3 },
  eventArt: { position: "absolute", right: -4, top: -16 },
  eventChip: { position: "absolute", alignSelf: "center", bottom: -12, height: 22, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: TOON.track, justifyContent: "center" },
  col: { gap: 10 },
  ped: { alignItems: "center" },
  rib: { marginTop: -16 },
  ribFace: { height: 26, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  pedBang: { position: "absolute", top: -2, right: 2 },
  stoneRing: { padding: 6, backgroundColor: TOON.white, shadowColor: TOON.purple.hi, shadowOpacity: 0.9, shadowRadius: 22, shadowOffset: { width: 0, height: 0 }, elevation: 10 },
  stone: { alignItems: "center", justifyContent: "center" },
  stoneNum: { marginTop: -6, marginBottom: -2 },
  stoneTag: { marginTop: 2, paddingHorizontal: 12, borderRadius: radius.sm, backgroundColor: TOON.shadow },
  show: { alignItems: "center", justifyContent: "center" },
  halo: { position: "absolute", top: 0, backgroundColor: TOON.white, opacity: 0.35 },
  showTitle: { marginTop: 6 },
  tagline: { marginTop: 4, paddingHorizontal: 14, paddingVertical: 2, borderRadius: radius.md, backgroundColor: TOON.scrim, maxWidth: 300 },
  stats: { flexDirection: "row", gap: 10, marginTop: 12 },
  stat: { flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 8, paddingRight: 14, height: 52 },
});
