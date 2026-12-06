/**
 * OYUN MERKEZİ GİRİŞ KARTI — menünün en göze çarpan kapısı (eski küçük
 * "Oyunlar" karosunun yerine). Gün batımı gradyanı, altın kenar, oyun ikonu
 * şeridi, harcanabilir yıldız ve büyük "OYNA" hapı. Günün Testi, Fantezi ve
 * Tahmin Ligi artık oyun merkezinin içindedir; kart onları da anar ve bugünkü
 * Günün Testi durumunu gösterir. Bütün kart tek dokunma hedefidir (erişilebilir).
 *
 * 2026-12 v9: kart Oyun Merkezi'nin dili ile aynı (gündüz beyaz kart, gece
 * koyu kart): oyunların renk karelerinde tonlu çizimlerinden bir kesit
 * (components/gamehub/Illustration) ve vurgu renginde "Oyna" hapı. Başlık
 * `adjustsFontSizeToFit`e güvenmez (web yok sayıyor, 320px'te kesiliyordu).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";

import { Illustration } from "@/components/gamehub/Illustration";
import { Touchable } from "@/components/ui";
import { GAME_COLOR, WP } from "@/lib/game/worldPalette";
import { fonts, layout, radius, space, textScale, type } from "@/theme";

/** Kartın oyun şeridi: oyunların renk kareleri (Oyun Merkezi ile aynı). */
const STRIP = ["uclu", "penalti", "kantin", "slalom", "kimbu", "eliteleague"] as const;

export const GameCenterEntry = React.memo(function GameCenterEntry({
  onPress,
  stars,
  dailyCorrect,
}: {
  onPress: () => void;
  /** Harcanabilir Kulüp Şehri yıldızı (girişliyse). */
  stars?: number | null;
  /** Günün Testi bugünkü doğru sayısı (oynanmadıysa null). */
  dailyCorrect?: number | null;
}) {
  const { width } = useWindowDimensions();
  const gap = space.sm;
  const mini = Math.max(34, Math.min(52, Math.floor((Math.min(width, 520) - layout.screenPadding * 2 - space.lg * 2 - gap * (STRIP.length - 1)) / STRIP.length)));
  return (
    <Touchable
      feedback="card"
      haptic="medium"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Oyun merkezi. Bütün oyunlar, Günün Testi, Fantezi ve Tahmin Ligi.${stars != null ? ` ${stars} yıldızın var.` : ""}`}
      style={styles.card}
      testID="menu-game-center"
    >
      <View style={styles.head}>
        <View style={styles.pad}>
          <Ionicons name="game-controller" size={26} color={WP.night ? WP.accentInk : WP.white} />
        </View>
        <View style={styles.texts}>
          <Text style={styles.over} {...textScale.badge}>OYNA · KAZAN · ŞEHRİNİ KUR</Text>
          <Text style={styles.title} numberOfLines={1} {...textScale.badge}>Oyun Merkezi</Text>
        </View>
        {stars != null ? (
          <View style={styles.stars}>
            <Ionicons name="star" size={16} color={WP.star} />
            <Text style={styles.starsText} {...textScale.badge}>{stars.toLocaleString("tr-TR")}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.strip}>
        {STRIP.map((k) => (
          <View key={k} style={[styles.tile, { width: mini, height: mini, borderRadius: mini * 0.28, backgroundColor: GAME_COLOR[k] }]}>
            <Illustration game={k} color={GAME_COLOR[k]} size={mini * 1.12} style={{ position: "absolute", left: -mini * 0.06, top: -mini * 0.06 }} />
          </View>
        ))}
      </View>

      <Text style={styles.sub} numberOfLines={2} {...textScale.dense}>
        Bulmacalar, bölümlü arcade, bilgi yarışmaları, Günün Testi, Fantezi ve Tahmin Ligi: hepsi tek yerde, hepsi yıldız kazandırır.
      </Text>

      <View style={styles.foot}>
        <View style={styles.chip}>
          <Ionicons name={dailyCorrect != null ? "checkmark-done" : "bulb"} size={14} color={WP.soft} />
          <Text style={styles.chipText} numberOfLines={1} {...textScale.badge}>
            {dailyCorrect != null ? `Günün Testi ${dailyCorrect}/10` : "Günün Testi hazır"}
          </Text>
        </View>
        <View style={styles.play}>
          <Ionicons name="play" size={16} color={WP.accentInk} />
          <Text style={styles.playText} {...textScale.badge}>Oyna</Text>
        </View>
      </View>
    </Touchable>
  );
});

const styles = StyleSheet.create({
  card: { borderRadius: radius.xxl, padding: space.lg, gap: space.md, minHeight: 200, backgroundColor: WP.surface, borderWidth: 1, borderColor: WP.line },
  head: { flexDirection: "row", alignItems: "center", gap: space.md },
  pad: { width: 48, height: 48, borderRadius: radius.lg, alignItems: "center", justifyContent: "center", backgroundColor: WP.night ? WP.accent : WP.ink },
  texts: { flex: 1, minWidth: 0 },
  over: { ...type.overline, fontFamily: fonts.bold, color: WP.soft },
  title: { ...type.display, fontFamily: fonts.heading, color: WP.ink },
  stars: { flexDirection: "row", alignItems: "center", gap: space.xxs, paddingHorizontal: space.sm, paddingVertical: space.xs, borderRadius: radius.pill, backgroundColor: WP.well },
  starsText: { ...type.label, fontFamily: fonts.bold, color: WP.ink },
  strip: { flexDirection: "row", gap: space.sm },
  tile: { overflow: "hidden" },
  sub: { ...type.bodySm, color: WP.soft },
  foot: { flexDirection: "row", alignItems: "center", gap: space.sm },
  chip: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: space.xs, paddingHorizontal: space.sm, paddingVertical: space.xs, borderRadius: radius.pill, backgroundColor: WP.well },
  chipText: { ...type.micro, fontFamily: fonts.bold, color: WP.ink, flexShrink: 1 },
  play: { height: 44, paddingHorizontal: space.xl, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.xs, borderRadius: radius.pill, backgroundColor: WP.accent },
  playText: { ...type.h3, fontFamily: fonts.heading, color: WP.accentInk },
});
