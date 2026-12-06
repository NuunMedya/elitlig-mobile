/**
 * HelpTip — etiketin yanındaki küçük "?" düğmesi.
 *
 * Dokununca terimi açıklayan küçük bir balon açılır: terim (kısaltmaysa
 * açılımı), ne işe yaradığı ve kısa bir örnek. Balon ekranın ortasında
 * durur (klavye ve kenar sorunu yok), dışarı dokunmak, "Anladım" düğmesi,
 * Android geri tuşu ve web'de Esc ile kapanır.
 *
 * Erişilebilirlik: düğme "<terim> nedir?" etiketi taşır; balon açılınca
 * ekran okuyucu başlığı okur. Dokunma alanı 44px'e hitSlop ile tamamlanır,
 * görünen daire etiketi bozmayacak kadar küçüktür (22px).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { colors, elevate, hairline, radius, space, textScale, type } from "@/theme";

import { withAlpha } from "./Badge";
import { Touchable } from "./Pressable";

export interface HelpTipProps {
  /** Terim: erişilebilirlik etiketi "<term> nedir?" olur, balon başlığıdır. */
  term: string;
  /** Kısaltmanın açılımı (ör. KPI için "Key Performance Indicator …"). */
  abbr?: string;
  /** Ne işe yaradığı. */
  body: string;
  /** Kısa örnek. */
  example?: string;
  /** Vurgu rengi (aracın ana rengi); verilmezse marka moru. */
  accent?: string;
  /** Vurgu rengi dolgu olduğunda üstündeki metin rengi. */
  onAccent?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export const HelpTip = React.memo(function HelpTip({ term, abbr, body, example, accent, onAccent, style, testID }: HelpTipProps) {
  const [open, setOpen] = useState(false);
  const tint = accent ?? colors.brandAccent;

  // Web: Esc kapatır (Modal'ın onRequestClose'u yalnız Android geri tuşunu dinler).
  useEffect(() => {
    if (!open || Platform.OS !== "web" || typeof document === "undefined") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <Touchable
        feedback="icon"
        haptic="selection"
        onPress={() => setOpen(true)}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel={`${term} nedir?`}
        accessibilityState={{ expanded: open }}
        style={[styles.btn, { backgroundColor: withAlpha(tint, 0.14) }, style]}
        testID={testID}
      >
        <Ionicons name="help" size={14} color={tint} />
      </Touchable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)} statusBarTranslucent>
        <View style={styles.root}>
          <Pressable style={styles.scrim} onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel="Açıklamayı kapat" />
          <View style={[styles.card, elevate(3)]} accessibilityViewIsModal>
            <View style={[styles.rail, { backgroundColor: tint }]} />
            <View style={styles.head}>
              <View style={[styles.badge, { backgroundColor: withAlpha(tint, 0.14) }]}>
                <Ionicons name="help" size={16} color={tint} />
              </View>
              <View style={styles.headText}>
                <Text style={styles.term} accessibilityRole="header" {...textScale.dense}>
                  {term}
                </Text>
                {abbr ? (
                  <Text style={[styles.abbr, { color: tint }]} {...textScale.dense}>
                    {abbr}
                  </Text>
                ) : null}
              </View>
            </View>
            <Text style={styles.body} {...textScale.long}>
              {body}
            </Text>
            {example ? (
              <View style={[styles.example, { borderLeftColor: tint }]}>
                <Text style={styles.exampleLabel} {...textScale.badge}>
                  ÖRNEK
                </Text>
                <Text style={styles.exampleText} {...textScale.long}>
                  {example}
                </Text>
              </View>
            ) : null}
            <Touchable onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel="Anladım" style={[styles.ok, { backgroundColor: tint }]}>
              <Text style={[styles.okText, onAccent ? { color: onAccent } : null]} {...textScale.dense}>
                Anladım
              </Text>
            </Touchable>
          </View>
        </View>
      </Modal>
    </>
  );
});

const styles = StyleSheet.create({
  btn: { width: 22, height: 22, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  root: { flex: 1, alignItems: "center", justifyContent: "center", padding: space.xl },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.overlay },
  card: {
    width: "100%",
    maxWidth: 380,
    gap: space.md,
    padding: space.lg,
    paddingTop: space.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.surface1,
    borderWidth: hairline,
    borderColor: colors.border,
    overflow: "hidden",
  },
  rail: { position: "absolute", top: 0, left: 0, right: 0, height: 4 },
  head: { flexDirection: "row", alignItems: "center", gap: space.md, paddingTop: space.xs },
  badge: { width: 32, height: 32, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  headText: { flex: 1, gap: space.xxs },
  term: { ...type.h3, color: colors.textPrimary },
  abbr: { ...type.caption },
  body: { ...type.body, color: colors.textPrimary },
  example: { gap: space.xxs, padding: space.md, borderRadius: radius.md, backgroundColor: colors.surface2, borderLeftWidth: 3 },
  exampleLabel: { ...type.overline, color: colors.textTertiary },
  exampleText: { ...type.bodySm, color: colors.textSecondary },
  ok: { minHeight: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  okText: { ...type.label, color: colors.onDark },
});
