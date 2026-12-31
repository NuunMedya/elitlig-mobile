/**
 * Paylaşım menüsü kapandıktan sonraki karar. Menü, kullanıcının gerçekten
 * paylaşıp paylaşmadığını söylemez; bu yüzden "Paylaşıldı" işaretini kullanıcı
 * koyar ve sıradaki görselin menüsü ancak dokununca açılır.
 */

import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/ui";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

export interface ShareTurnProps {
  /** Az önce menüye verilen görsel. */
  label: string;
  index: number;
  total: number;
  /** Verilirse "Paylaştım" seçeneği çıkar (yönetimdeki işaret). */
  onMark?: () => void;
  onNext: () => void;
  onFinish: () => void;
}

export function ShareTurn({ label, index, total, onMark, onNext, onFinish }: ShareTurnProps) {
  const more = index + 1 < total;
  const go = more ? onNext : onFinish;
  return (
    <View style={styles.root} accessibilityLiveRegion="polite">
      <Text style={styles.title} numberOfLines={2} {...textScale.dense}>
        {[total > 1 ? `${index + 1} / ${total}` : null, label].filter(Boolean).join(" · ")}
      </Text>
      {onMark ? (
        <Button
          label={more ? "Paylaştım, sıradaki" : "Paylaştım"}
          icon="checkmark-circle-outline"
          size="lg"
          fullWidth
          onPress={() => {
            onMark();
            go();
          }}
        />
      ) : null}
      <View style={styles.row}>
        {more ? <Button label={onMark ? "Atla" : "Sıradaki"} variant={onMark ? "secondary" : "primary"} style={styles.cell} onPress={onNext} /> : null}
        <Button label={!more && onMark ? "Paylaşmadım" : "Bitir"} variant="secondary" style={styles.cell} onPress={onFinish} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.sm, padding: space.md, borderRadius: radius.lg, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface2 },
  title: { ...type.label, color: colors.textPrimary, textAlign: "center" },
  row: { flexDirection: "row", gap: space.sm },
  cell: { flex: 1 },
});
