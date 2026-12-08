/**
 * SONSUZ / BİLGİ OYUNU ANA SAYFASI SAHNESİ — 2026-12 v9 (gündüz "Atölye",
 * gece "Gece Maçı"): ortada oyunun renginde büyük kare, içinde oyunun
 * mekaniğini anlatan tonlu çizim (Illustration); gece zeminde saha çizgileri.
 *
 * Önceki sürüm (v8 "SADE"):
 *
 * v7'nin desenli renkli zemini ve ayrıntılı amblemi kaldırıldı: kullanıcı
 * "temiz ama canlı" istedi ve açık zemin + renk blokları yönünü seçti.
 * Şimdi her oyunun evi:
 *   · açık nötr zemin (WorldBackdrop),
 *   · ortada oyunun renginde büyük, düz bir BLOK, üstünde tek beyaz simge
 *     (Glyphs); gölge, dudak, desen yok,
 *   · altında koyu, iri oyun adı ve gri tek satırlık tanıtım,
 *   · rekor ve yıldız iki beyaz kapsülde.
 * Sahne üst ve alt şeritlerin arasındaki boş alana ortalanır; kısa ekranda
 * blok küçülür.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";

import { Illustration } from "@/components/gamehub/Illustration";
import { WorldBackdrop, type WorldKey } from "@/components/gamehub/HubBackdrop";
import { GameText } from "@/components/gamehub/HubKit";
import { WP, gameColor } from "@/lib/game/worldPalette";
import { fonts, radius, space, textScale, type } from "@/theme";

export interface ArenaStat {
  /** Kapsüldeki ikon: rekor kupası, yıldız ya da takvim. */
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
  side = 0,
}: {
  gameKey: string;
  title: string;
  tagline?: string;
  stats?: ArenaStat[];
  /** Üst ve alt şeridin yüksekliği. */
  top?: number;
  bottom?: number;
  /** Yan sütunların genişliği: kare aralarına sığar. */
  side?: number;
}) {
  const { width: w, height: h } = useWindowDimensions();
  const avail = Math.max(240, h - top - bottom - space.lg * 2);
  const textH = 54 + (tagline ? 22 : 0) + (stats.length ? 66 : 0);
  const tile = Math.round(Math.max(120, Math.min(w * 0.56, 230, w - side * 2 - space.xl * 2, (avail - textH) * 0.78)));
  const color = gameColor(gameKey);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <WorldBackdrop world={worldOfGame(gameKey)} />
      <View style={[styles.show, { top: top + space.sm, bottom: bottom + space.sm }]}>
        <View style={[styles.tile, { width: tile, height: tile, borderRadius: tile * 0.24, backgroundColor: color }]}>
          <Illustration game={gameKey} color={color} size={tile * 1.04} style={{ position: "absolute", left: -tile * 0.02, top: -tile * 0.02 }} />
        </View>
        <GameText size={w < 360 ? 30 : 34} ink={WP.ink} style={styles.title}>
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

const STAT_ICON = { best: "trophy", stars: "star", daily: "calendar" } as const;

/** Rekor · bugünkü yıldız: iki beyaz kapsül. */
export function HeroStats({ stats }: { stats: ArenaStat[] }) {
  if (!stats.length) return null;
  return (
    <View style={styles.stats}>
      {stats.map((s) => (
        <View key={s.label} style={styles.stat}>
          <Ionicons name={STAT_ICON[s.kind]} size={20} color={s.kind === "daily" ? WP.soft : WP.star} />
          <View style={styles.statTexts}>
            <Text style={styles.statLabel} numberOfLines={1} {...textScale.badge}>
              {s.label}
            </Text>
            <GameText size={17} ink={WP.ink}>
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
  tile: { overflow: "hidden" },
  title: { textAlign: "center", marginTop: space.lg },
  tagline: { ...type.labelSm, fontFamily: fonts.medium, color: WP.soft, textAlign: "center", paddingHorizontal: space.xl },
  stats: { flexDirection: "row", gap: space.sm, marginTop: space.md, paddingHorizontal: space.lg },
  stat: { flexDirection: "row", alignItems: "center", gap: space.sm, height: 52, paddingLeft: space.md, paddingRight: space.lg, borderRadius: radius.pill, backgroundColor: WP.surface, borderWidth: 1, borderColor: WP.line },
  statTexts: { gap: 0 },
  statLabel: { ...type.micro, fontFamily: fonts.semibold, color: WP.soft },
});
