/**
 * Oyunlar sayfasında başlığın yanındaki TİPİM düğmesi: oyuncunun kendi
 * karakteri (yoksa önerilen tip + "YENİ" rozeti) → /tipim.
 */
import React from "react";
import { StyleSheet, View } from "react-native";

import { Bang, ToonPanel, ToonText } from "@/components/game3d/Toon";
import { Touchable } from "@/components/ui";
import { TOON } from "@/lib/game/toon";
import { useMyLook } from "@/lib/look/api";

import { LookAvatar } from "./LookAvatar";

export function TipimBadge({ onPress, size = 84 }: { onPress: () => void; size?: number }) {
  const mine = useMyLook();
  return (
    <Touchable onPress={onPress} haptic="selection" feedback="card" accessibilityRole="button" accessibilityLabel={mine.saved ? "Tipim: karakterini düzenle" : "Tipini oluştur"}>
      <ToonPanel tone={TOON.purple} rounded={22} depth={4} inner={[styles.face, { width: size, height: size }]}>
        <LookAvatar look={mine.look} width={size * 0.98} frame="head" style={styles.art} />
      </ToonPanel>
      <View style={styles.ribbon}>
        <ToonText size={13}>{mine.saved ? "TİPİM" : "TİPİNİ YAP"}</ToonText>
      </View>
      {!mine.saved && !mine.isLoading ? <Bang text="YENİ" size={22} style={styles.bang} /> : null}
    </Touchable>
  );
}

const styles = StyleSheet.create({
  face: { alignItems: "center", justifyContent: "flex-end", overflow: "hidden" },
  art: { marginBottom: -6 },
  ribbon: { position: "absolute", left: -6, right: -6, bottom: -8, alignItems: "center", backgroundColor: TOON.yellow.lip, borderRadius: 10, paddingVertical: 1 },
  bang: { position: "absolute", top: -8, right: -10, paddingHorizontal: 6 },
});
