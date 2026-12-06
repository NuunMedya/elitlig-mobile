/**
 * OYUN MERKEZİ GİRİŞ KARTI — menünün en göze çarpan kapısı (eski küçük
 * "Oyunlar" karosunun yerine). Gün batımı gradyanı, altın kenar, oyun ikonu
 * şeridi, harcanabilir yıldız ve büyük "OYNA" hapı. Günün Testi, Fantezi ve
 * Tahmin Ligi artık oyun merkezinin içindedir; kart onları da anar ve bugünkü
 * Günün Testi durumunu gösterir. Bütün kart tek dokunma hedefidir (erişilebilir).
 *
 * 2026-12 v7 "AFİŞ": kart Oyun Merkezi'nin dili ile aynı: düz mor zemin, açık
 * beyaz desen, oyunların ÖZEL amblem karoları (Emblems), keskin dudaklı
 * yeşil "Oyna". Başlık
 * `adjustsFontSizeToFit`e güvenmez (web yok sayıyor, 320px'te kesiliyordu).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Svg from "react-native-svg";

import { EmblemTile, Pattern } from "@/components/gamehub/Emblems";
import { PadObj, StarObj } from "@/components/gamehub/Objects";
import { Touchable } from "@/components/ui";
import { HUE, INK, WORLD } from "@/lib/game/posterPalette";
import { fonts, layout, radius, space, textScale, type } from "@/theme";

/** Kartın oyun şeridi: oyunların elde çizilmiş nesneleri (Oyun Merkezi ile aynı). */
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
      <View style={styles.pattern} pointerEvents="none">
        <Svg width={260} height={260} viewBox="0 0 100 100">
          <Pattern kind="rings" />
        </Svg>
      </View>
      <View style={styles.head}>
        <PadObj size={52} />
        <View style={styles.texts}>
          <Text style={styles.over} {...textScale.badge}>OYNA · KAZAN · ŞEHRİNİ KUR</Text>
          <Text style={styles.title} numberOfLines={1} {...textScale.badge}>Oyun Merkezi</Text>
        </View>
        {stars != null ? (
          <View style={styles.stars}>
            <StarObj size={20} />
            <Text style={styles.starsText} {...textScale.badge}>{stars.toLocaleString("tr-TR")}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.strip}>
        {STRIP.map((k) => (
          <EmblemTile key={k} game={k} size={mini} rounded={mini * 0.26} inset={0.06} />
        ))}
      </View>

      <Text style={styles.sub} numberOfLines={2} {...textScale.dense}>
        Bulmacalar, bölümlü arcade, bilgi yarışmaları, Günün Testi, Fantezi ve Tahmin Ligi: hepsi tek yerde, hepsi yıldız kazandırır.
      </Text>

      <View style={styles.foot}>
        <View style={styles.chip}>
          <Ionicons name={dailyCorrect != null ? "checkmark-done" : "bulb"} size={14} color={INK.white} />
          <Text style={styles.chipText} numberOfLines={1} {...textScale.badge}>
            {dailyCorrect != null ? `Günün Testi ${dailyCorrect}/10` : "Günün Testi hazır"}
          </Text>
        </View>
        <View style={styles.play}>
          <Ionicons name="play" size={16} color={INK.white} />
          <Text style={styles.playText} {...textScale.badge}>Oyna</Text>
        </View>
      </View>
    </Touchable>
  );
});

const styles = StyleSheet.create({
  card: { borderRadius: radius.xxl, overflow: "hidden", padding: space.lg, gap: space.md, minHeight: 200, backgroundColor: WORLD.puzzle.top, borderBottomWidth: 5, borderBottomColor: HUE.violet.deep },
  pattern: { position: "absolute", right: -90, top: -90 },
  head: { flexDirection: "row", alignItems: "center", gap: space.md },
  texts: { flex: 1, minWidth: 0 },
  over: { ...type.overline, fontFamily: fonts.bold, color: INK.white, opacity: 0.9 },
  title: { ...type.display, fontFamily: fonts.heading, color: INK.white },
  stars: { flexDirection: "row", alignItems: "center", gap: space.xxs, paddingHorizontal: space.sm, paddingVertical: space.xs, borderRadius: radius.pill, backgroundColor: INK.white },
  starsText: { ...type.label, fontFamily: fonts.bold, color: INK.ink },
  strip: { flexDirection: "row", gap: space.sm },
  sub: { ...type.bodySm, color: INK.white, opacity: 0.95 },
  foot: { flexDirection: "row", alignItems: "center", gap: space.sm },
  chip: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: space.xs, paddingHorizontal: space.sm, paddingVertical: space.xs, borderRadius: radius.pill, backgroundColor: INK.rail },
  chipText: { ...type.micro, fontFamily: fonts.bold, color: INK.white, flexShrink: 1 },
  play: { height: 44, paddingHorizontal: space.xl, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.xs, borderRadius: radius.pill, backgroundColor: HUE.green.base, borderBottomWidth: 4, borderBottomColor: HUE.green.deep },
  playText: { ...type.h3, fontFamily: fonts.heading, color: INK.white },
});
