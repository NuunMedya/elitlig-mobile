/**
 * GELEN KUTUSU BOŞ DURUMU — üst üste üç yumuşak daire (sohbet baloncukları gibi),
 * ortada ikon; altında tek cümle ve en fazla tek eylem. Açılışta daireler sırayla
 * yaylanarak belirir ("hareketi azalt"ta anında).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { memo, useEffect, useRef } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/chat/kit";
import { useReduceMotion } from "@/components/ui";
import { colors } from "@/lib/chatPalette";
import { hairline, layout, radius, space, spring, textScale, type } from "@/theme";

export interface InboxEmptyProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  body?: string;
  action?: { label: string; onPress: () => void; icon?: keyof typeof Ionicons.glyphMap };
}

export const InboxEmpty = memo(function InboxEmpty({ icon, title, body, action }: InboxEmptyProps) {
  const reduceMotion = useReduceMotion();
  const pops = useRef([new Animated.Value(0), new Animated.Value(0), new Animated.Value(0)]).current;
  useEffect(() => {
    if (reduceMotion) {
      pops.forEach((value) => value.setValue(1));
      return;
    }
    Animated.stagger(90, pops.map((value) => Animated.spring(value, { toValue: 1, ...spring.pop }))).start();
  }, [pops, reduceMotion]);
  const pop = (value: Animated.Value) => ({ opacity: value, transform: [{ scale: value.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] });

  return (
    <View style={styles.wrap}>
      <View style={styles.art} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Animated.View style={[styles.bubble, styles.bubbleBack, pop(pops[0])]} />
        <Animated.View style={[styles.bubble, styles.bubbleSide, pop(pops[1])]} />
        <Animated.View style={[styles.bubble, styles.bubbleMain, pop(pops[2])]}>
          <Ionicons name={icon} size={30} color={colors.brandAccent} />
        </Animated.View>
      </View>
      <Text style={styles.title} {...textScale.dense}>{title}</Text>
      {body ? <Text style={styles.body} {...textScale.dense}>{body}</Text> : null}
      {action ? <Button label={action.label} icon={action.icon} onPress={action.onPress} size="md" style={styles.action} /> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { alignItems: "center", paddingTop: space.xxl, paddingHorizontal: layout.screenPadding + space.md },
  art: { width: 168, height: 112, marginBottom: space.lg },
  bubble: { position: "absolute", borderRadius: radius.pill },
  bubbleBack: { width: 64, height: 64, left: 8, top: 36, backgroundColor: colors.surface2 },
  bubbleSide: { width: 44, height: 44, right: 10, top: 8, backgroundColor: colors.brandDim },
  bubbleMain: { width: 84, height: 84, left: 42, top: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.brandDim, borderWidth: hairline, borderColor: colors.brandBorder },
  title: { ...type.h1, color: colors.textPrimary, textAlign: "center" },
  body: { ...type.body, color: colors.textSecondary, textAlign: "center", marginTop: space.sm },
  action: { marginTop: space.xl, alignSelf: "center" },
});
