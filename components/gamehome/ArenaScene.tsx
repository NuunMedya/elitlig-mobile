/**
 * SONSUZ / BİLGİ OYUNU ANA SAYFASI SAHNESİ — 2026-12 v6 "VİTRİN".
 *
 * v3–v5'in resimli sahneleri (sokak, meydan, TV stüdyosu, takvim; konturlu
 * futbolcu) kaldırıldı: kullanıcı çizimleri ve sayfa yapısını beğenmedi.
 * Şimdi her oyunun evi bir VİTRİN:
 *   · zemin oyunun kategorisinin renk dünyası (WorldBackdrop),
 *   · ortada ışık sütunu ve parlak kaide; kaidenin üstünde oyunun elde
 *     çizilmiş büyük nesnesi (Objects: koniler, alevli top, gizemli kart …)
 *     hafifçe süzülür,
 *   · altında iri, eğik oyun adı ve tek satırlık tanıtım,
 *   · rekor ve yıldız iki cam kapsülde.
 * Sahne üst ve alt şeritlerin arasındaki boş alana ortalanır; kısa ekranda
 * nesne küçülür.
 */

import React from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Svg, { Defs, Ellipse, LinearGradient as SvgGradient, RadialGradient, Rect, Stop } from "react-native-svg";

import { WorldBackdrop, type WorldKey } from "@/components/gamehub/HubBackdrop";
import { GameText } from "@/components/gamehub/HubKit";
import { GAME_OBJECT, GameObject, StarObj, TrophyObj, CalendarObj } from "@/components/gamehub/Objects";
import { HUB } from "@/lib/game/hubPalette";
import { fonts, radius, space, textScale, type } from "@/theme";

import { useGid } from "./GameArt";
import { Bob } from "./GameMotion";

const P = HUB.park;

export interface ArenaStat {
  /** Kapsüldeki nesne: rekor kupası, yıldız ya da takvim. */
  kind: "best" | "stars" | "daily";
  label: string;
  value: string;
}

/** Skorlu oyunların dünyası: sonsuz oyunlar Arcade, bilgi oyunları Bilgi. */
export const worldOfGame = (gameKey: string): WorldKey => (gameKey === "slalom" || gameKey === "sektir" ? "arcade" : "quiz");

export const ArenaScene = React.memo(function ArenaScene({
  gameKey,
  title,
  tagline,
  stats = [],
  top = 0,
  bottom = 0,
}: {
  gameKey: string;
  title: string;
  tagline?: string;
  stats?: ArenaStat[];
  /** Üst ve alt şeridin yüksekliği. */
  top?: number;
  bottom?: number;
}) {
  const { width: w, height: h } = useWindowDimensions();
  const avail = Math.max(240, h - top - bottom - space.lg * 2);
  const textH = 54 + (tagline ? 22 : 0) + (stats.length ? 62 : 0);
  const obj = Math.round(Math.max(120, Math.min(w * 0.6, 250, (avail - textH) * 0.78)));
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <WorldBackdrop world={worldOfGame(gameKey)} />
      <View style={[styles.show, { top: top + space.sm, bottom: bottom + space.sm }]}>
        <View style={{ width: w, height: obj + obj * 0.22, alignItems: "center" }}>
          <LightColumn width={obj * 1.2} height={obj * 1.3} />
          <Pedestal width={obj * 1.08} style={{ position: "absolute", bottom: 0 }} />
          <Bob amount={5} style={{ position: "absolute", top: 0 }}>
            <GameObject name={GAME_OBJECT[gameKey] ?? "ball"} size={obj} />
          </Bob>
        </View>
        <GameText size={w < 360 ? 40 : 46} black style={styles.title}>
          {title}
        </GameText>
        {tagline ? (
          <Text style={styles.tagline} numberOfLines={1} {...textScale.badge}>
            {tagline}
          </Text>
        ) : null}
        {stats.length ? <HeroStats stats={stats} /> : null}
      </View>
    </View>
  );
});

/** Nesnenin arkasından yükselen yumuşak ışık sütunu. */
function LightColumn({ width, height }: { width: number; height: number }) {
  const g = useGid("col");
  return (
    <View style={{ position: "absolute", bottom: 0, width, height }} pointerEvents="none">
      <Svg width={width} height={height}>
        <Defs>
          <RadialGradient id={`${g}c`} cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0" stopColor={P.white} stopOpacity={0.32} />
            <Stop offset="0.6" stopColor={P.white} stopOpacity={0.1} />
            <Stop offset="1" stopColor={P.white} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={`${g}r`} cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0" stopColor={P.white} stopOpacity={0.4} />
            <Stop offset="1" stopColor={P.white} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={width / 2} cy={height * 0.62} rx={width / 2} ry={height * 0.4} fill={`url(#${g}r)`} />
        <Ellipse cx={width / 2} cy={height * 0.78} rx={width * 0.3} ry={height * 0.78} fill={`url(#${g}c)`} />
      </Svg>
    </View>
  );
}

/** Parlak kaide: koyu cam gövde, aydınlık üst yüz, ışık halkası. */
function Pedestal({ width, style }: { width: number; style?: object }) {
  const g = useGid("ped");
  const h = width * 0.3;
  const top = h * 0.36;
  return (
    <View style={[{ width, height: h }, style]} pointerEvents="none">
      <Svg width={width} height={h}>
        <Defs>
          <SvgGradient id={`${g}body`} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={P.shadowInk} stopOpacity={0.5} />
            <Stop offset="0.35" stopColor={P.white} stopOpacity={0.22} />
            <Stop offset="1" stopColor={P.shadowInk} stopOpacity={0.6} />
          </SvgGradient>
          <RadialGradient id={`${g}face`} cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0" stopColor={P.white} stopOpacity={0.55} />
            <Stop offset="0.7" stopColor={P.white} stopOpacity={0.22} />
            <Stop offset="1" stopColor={P.white} stopOpacity={0.35} />
          </RadialGradient>
          <RadialGradient id={`${g}sh`} cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0" stopColor={P.shadowInk} stopOpacity={0.45} />
            <Stop offset="1" stopColor={P.shadowInk} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={width / 2} cy={h - h * 0.14} rx={width / 2} ry={h * 0.14} fill={`url(#${g}sh)`} />
        <Rect x={width * 0.06} y={top} width={width * 0.88} height={h * 0.38} fill={`url(#${g}body)`} />
        <Ellipse cx={width / 2} cy={top + h * 0.38} rx={width * 0.44} ry={h * 0.2} fill={`url(#${g}body)`} />
        <Ellipse cx={width / 2} cy={top} rx={width * 0.44} ry={h * 0.2} fill={`url(#${g}face)`} />
        <Ellipse cx={width / 2} cy={top} rx={width * 0.44} ry={h * 0.2} fill="none" stroke={P.white} strokeOpacity={0.7} strokeWidth={1.5} />
      </Svg>
    </View>
  );
}

/* ═══════════════════════ BİLGİ KAPSÜLLERİ ═══════════════════════ */

/** Rekor · bugünkü yıldız: nesne ikonlu iki cam kapsül. */
export function HeroStats({ stats }: { stats: ArenaStat[] }) {
  if (!stats.length) return null;
  return (
    <View style={styles.stats}>
      {stats.map((s) => (
        <View key={s.label} style={styles.stat}>
          {s.kind === "stars" ? <StarObj size={38} /> : s.kind === "daily" ? <CalendarObj size={38} label="" /> : <TrophyObj size={38} />}
          <View style={styles.statTexts}>
            <Text style={styles.statLabel} numberOfLines={1} {...textScale.badge}>
              {s.label}
            </Text>
            <GameText size={22} black>
              {s.value}
            </GameText>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  show: { position: "absolute", left: 0, right: 0, alignItems: "center", justifyContent: "center", gap: 2 },
  title: { textAlign: "center", marginTop: space.xs },
  tagline: { ...type.labelSm, fontFamily: fonts.semibold, color: P.white, opacity: 0.92, textAlign: "center", paddingHorizontal: space.xl, textShadowColor: P.textShadow, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  stats: { flexDirection: "row", gap: space.sm, marginTop: space.md, paddingHorizontal: space.lg },
  stat: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingLeft: space.xs,
    paddingRight: space.lg,
    height: 52,
    borderRadius: radius.pill,
    backgroundColor: P.glassDeep,
    borderWidth: 1.5,
    borderColor: P.glassRim,
  },
  statTexts: { gap: 0 },
  statLabel: { ...type.micro, fontFamily: fonts.semibold, color: P.white, opacity: 0.85 },
});
