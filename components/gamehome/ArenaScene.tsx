/**
 * SONSUZ / BİLGİ OYUNU ANA SAYFASI SAHNESİ — 2026-12 v7 "AFİŞ".
 *
 * v6'nın kaidesi, ışık sütunu ve parlak nesnesi kaldırıldı: kullanıcı
 * "çok daha düzgün, net anlaşılır; gerekirse 2D ama canlı renkli" istedi.
 * Şimdi her oyunun evi bir AFİŞ:
 *   · zemin oyunun kategorisinin düz, doygun rengi (WorldBackdrop),
 *   · ortada oyunun ÖZEL amblem karosu (Emblems: koniler, alevli düello,
 *     soru işaretli silüet …), altında keskin dudak; hafifçe süzülür,
 *   · altında iri, dik oyun adı ve tek satırlık tanıtım,
 *   · rekor ve yıldız iki beyaz kapsülde.
 * Sahne üst ve alt şeritlerin arasındaki boş alana ortalanır; kısa ekranda
 * karo küçülür.
 */

import React from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";

import { EmblemTile } from "@/components/gamehub/Emblems";
import { WorldBackdrop, type WorldKey } from "@/components/gamehub/HubBackdrop";
import { GameText, Lip } from "@/components/gamehub/HubKit";
import { CalendarObj, StarObj, TrophyObj } from "@/components/gamehub/Objects";
import { GAME_HUE, HUE, INK } from "@/lib/game/posterPalette";
import { fonts, radius, space, textScale, type } from "@/theme";

import { Bob } from "./GameMotion";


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
  const textH = 54 + (tagline ? 22 : 0) + (stats.length ? 66 : 0);
  const tile = Math.round(Math.max(120, Math.min(w * 0.62, 260, (avail - textH) * 0.8)));
  const tone = HUE[GAME_HUE[gameKey] ?? "blue"];
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <WorldBackdrop world={worldOfGame(gameKey)} />
      <View style={[styles.show, { top: top + space.sm, bottom: bottom + space.sm }]}>
        <Bob amount={4}>
          <Lip color={tone.base} lip={tone.deep} rounded={tile * 0.2} depth={7} style={{ width: tile, height: tile + 7, transform: [{ rotate: "-3deg" }] }}>
            <EmblemTile game={gameKey} size={tile} rounded={tile * 0.2} inset={0.08} />
          </Lip>
        </Bob>
        <GameText size={w < 360 ? 34 : 40} black style={styles.title}>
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

/* ═══════════════════════ BİLGİ KAPSÜLLERİ ═══════════════════════ */

/** Rekor · bugünkü yıldız: nesne ikonlu iki cam kapsül. */
export function HeroStats({ stats }: { stats: ArenaStat[] }) {
  if (!stats.length) return null;
  return (
    <View style={styles.stats}>
      {stats.map((s) => (
        <Lip key={s.label} color={INK.white} lip={HUE.paper.shade} rounded={radius.pill} depth={4} style={styles.statLip}>
          <View style={styles.stat}>
            {s.kind === "stars" ? <StarObj size={34} /> : s.kind === "daily" ? <CalendarObj size={34} label="" /> : <TrophyObj size={34} />}
            <View style={styles.statTexts}>
              <Text style={styles.statLabel} numberOfLines={1} {...textScale.badge}>
                {s.label}
              </Text>
              <GameText size={19} ink={INK.ink} black>
                {s.value}
              </GameText>
            </View>
          </View>
        </Lip>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  show: { position: "absolute", left: 0, right: 0, alignItems: "center", justifyContent: "center", gap: 2 },
  title: { textAlign: "center", marginTop: space.lg },
  tagline: { ...type.labelSm, fontFamily: fonts.medium, color: INK.white, textAlign: "center", paddingHorizontal: space.xl },
  stats: { flexDirection: "row", gap: space.sm, marginTop: space.md, paddingHorizontal: space.lg },
  statLip: { height: 54 },
  stat: { flex: 1, flexDirection: "row", alignItems: "center", gap: space.xs, paddingLeft: space.xs, paddingRight: space.lg },
  statTexts: { gap: 0 },
  statLabel: { ...type.micro, fontFamily: fonts.semibold, color: INK.inkSoft },
});
