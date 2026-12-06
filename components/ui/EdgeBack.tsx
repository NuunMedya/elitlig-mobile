/**
 * EDGE BACK — sağ kenar boyunca yukarıdan aşağıya uzanan ince bir çizgi;
 * çizgi dikey ortada sola doğru yumuşak bir BOMBE yapar, bombenin üstünde
 * dikey "GERİ" yazar.
 *
 *   Dokun (bombe)       → `onBack`.
 *   Bombeyi sola çek    → bombe parmağı izleyerek büyür (çizgi esner),
 *                         eşik geçilince yazı "ÇIK" olur + titreşim; bırakınca
 *                         `onBack`. Eşiğe varmadan bırakılırsa çizgi yaylanıp
 *                         yerine oturur.
 *
 * Açılışta çizgi belirir, bombe yaylanarak çıkar ve iki kez hafifçe "nefes"
 * alır (kaydırılabilir ipucu). "Hareketi azalt" açıkken animasyon yoktur.
 *
 * Ebeveynin üstünde mutlak konumludur (ebeveyn `flex: 1`). Çizginin kendisi
 * dokunuş almaz; yalnız bombe alır. (Önceki sürümdeki tam boy kenar şeridi
 * listenin kaydırmasını, satır kaydırmalarını ve uzun basışı bozuyordu.)
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { PanResponder, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";

import { useReduceMotion } from "@/components/ui/useReduceMotion";
import { colors, haptics, palette, type } from "@/theme";

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** SVG tuvalinin genişliği: bombe en çok bu kadar sola uzar. */
const CANVAS_W = 140;
/** Dinlenmedeki bombe derinliği ve yarı yüksekliği. */
const DEPTH = 26;
const HALF = 66;
/** Bombe dokunma alanının en dar hâli (dinlenmede ≈ bombe derinliği). */
const HIT_MIN_W = 28;
const EXIT_AT = 78;
const MAX_PULL = 140;
const LINE_X = CANVAS_W - 1.5;

const SPRING = { damping: 14, stiffness: 180, mass: 0.8 };

export interface EdgeBackProps {
  onBack: () => void;
  /** Bombe üstündeki yazı. */
  text?: string;
  /** Ekran okuyucu etiketi. */
  label?: string;
  /** Arama, klavye gibi durumlarda gizler. */
  hidden?: boolean;
  /** Bombenin dikey konumu (0 üst, 1 alt). */
  at?: number;
  testID?: string;
}

export const EdgeBack = memo(function EdgeBack({ onBack, text = "GERİ", label = "Geri", hidden = false, at = 0.5, testID = "edge-back" }: EdgeBackProps) {
  const reduce = useReduceMotion();
  const [height, setHeight] = useState(0);
  const [armed, setArmed] = useState(false);
  const armedRef = useRef(false);
  const backRef = useRef(onBack);
  backRef.current = onBack;

  const h = useSharedValue(0); // tuval yüksekliği
  const depth = useSharedValue(reduce ? DEPTH : 0);
  const half = useSharedValue(HALF);
  const show = useSharedValue(reduce ? 1 : 0);
  const glow = useSharedValue(0);

  /* Giriş: çizgi belirir, bombe yaylanır, iki kez nefes alır. */
  useEffect(() => {
    if (reduce) {
      depth.value = DEPTH;
      show.value = 1;
      return;
    }
    show.value = withTiming(1, { duration: 380, easing: Easing.out(Easing.cubic) });
    depth.value = withDelay(
      220,
      withSequence(
        withSpring(DEPTH, SPRING),
        withDelay(500, withRepeat(withSequence(withTiming(DEPTH + 9, { duration: 360 }), withTiming(DEPTH, { duration: 420 })), 2, false)),
      ),
    );
  }, [depth, reduce, show]);

  const onLayout = (e: LayoutChangeEvent) => {
    const next = e.nativeEvent.layout.height;
    h.value = next;
    setHeight(next);
  };

  const setArmedState = (value: boolean) => {
    if (armedRef.current === value) return;
    armedRef.current = value;
    setArmed(value);
    glow.value = reduce ? (value ? 1 : 0) : withTiming(value ? 1 : 0, { duration: 160 });
    if (value) haptics.select();
  };

  const settle = () => {
    if (reduce) {
      depth.value = DEPTH;
      half.value = HALF;
    } else {
      depth.value = withSpring(DEPTH, SPRING);
      half.value = withSpring(HALF, SPRING);
    }
  };

  const release = (dx: number) => {
    const distance = Math.max(0, -dx);
    setArmedState(false);
    if (distance >= EXIT_AT) {
      haptics.light();
      backRef.current();
      setTimeout(settle, 350);
      return;
    }
    settle();
  };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_e, g) => g.dx < -6 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
        onMoveShouldSetPanResponderCapture: (_e, g) => g.dx < -6 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_e, g) => {
          const distance = Math.min(MAX_PULL, Math.max(0, -g.dx));
          depth.value = DEPTH + distance * 0.62;
          half.value = HALF + distance * 0.35;
          setArmedState(distance >= EXIT_AT);
        },
        onPanResponderRelease: (_e, g) => release(g.dx),
        onPanResponderTerminate: () => release(0),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reduce],
  );

  /* Çizgi + bombe yolu (yumuşak çan eğrisi). */
  const linePath = (H: number, d: number, s: number) => {
    "worklet";
    const y0 = H * at;
    const x = LINE_X;
    return `M ${x} 0 L ${x} ${y0 - s} C ${x} ${y0 - s * 0.5} ${x - d} ${y0 - s * 0.52} ${x - d} ${y0} C ${x - d} ${y0 + s * 0.52} ${x} ${y0 + s * 0.5} ${x} ${y0 + s} L ${x} ${H}`;
  };
  const fillPath = (H: number, d: number, s: number) => {
    "worklet";
    const y0 = H * at;
    const x = LINE_X;
    return `M ${CANVAS_W} ${y0 - s} L ${x} ${y0 - s} C ${x} ${y0 - s * 0.5} ${x - d} ${y0 - s * 0.52} ${x - d} ${y0} C ${x - d} ${y0 + s * 0.52} ${x} ${y0 + s * 0.5} ${x} ${y0 + s} L ${CANVAS_W} ${y0 + s} Z`;
  };

  const lineProps = useAnimatedProps(() => ({ d: linePath(h.value, depth.value, half.value), strokeOpacity: show.value }));
  const fillProps = useAnimatedProps(() => ({ d: fillPath(h.value, depth.value, half.value), fillOpacity: show.value }));
  const haloProps = useAnimatedProps(() => ({ d: fillPath(h.value, depth.value + 10, half.value + 18), fillOpacity: show.value * (0.16 + glow.value * 0.3) }));

  /* Yazı: bombenin ortasında, dikey; bombe büyüdükçe sola kayar ve büyür. */
  const labelStyle = useAnimatedStyle(() => ({
    opacity: show.value,
    transform: [
      { translateX: -depth.value * 0.46 },
      { translateY: h.value * at },
      { scale: 1 + Math.min(0.25, Math.max(0, depth.value - DEPTH) / 260) },
    ],
  }));
  /* Dokunma alanı YALNIZ görünen bombe: listenin kaydırması, satır
     kaydırmaları ve uzun basış bombe dışında hiç etkilenmez. */
  const hitStyle = useAnimatedStyle(() => ({
    top: h.value * at - half.value * 0.55,
    height: half.value * 1.1,
    width: Math.max(HIT_MIN_W, depth.value + 2),
  }));

  if (hidden) return null;

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill} onLayout={onLayout}>
      {height > 0 ? (
        <Svg pointerEvents="none" width={CANVAS_W} height={height} style={styles.canvas}>
          <Defs>
            <LinearGradient id="edgeBackFill" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={colors.gradientBrand[0]} />
              <Stop offset="1" stopColor={colors.gradientBrand[1]} />
            </LinearGradient>
            <LinearGradient id="edgeBackLine" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.gradientBrand[0]} stopOpacity={0.08} />
              <Stop offset={String(Math.max(0.05, at - 0.3))} stopColor={colors.gradientBrand[0]} stopOpacity={0.6} />
              <Stop offset={String(at)} stopColor={colors.gradientBrand[0]} stopOpacity={1} />
              <Stop offset={String(Math.min(0.95, at + 0.3))} stopColor={colors.gradientBrand[1]} stopOpacity={0.6} />
              <Stop offset="1" stopColor={colors.gradientBrand[1]} stopOpacity={0.08} />
            </LinearGradient>
          </Defs>
          <AnimatedPath animatedProps={haloProps} fill={colors.gradientBrand[0]} />
          <AnimatedPath animatedProps={fillProps} fill="url(#edgeBackFill)" />
          <AnimatedPath animatedProps={lineProps} stroke="url(#edgeBackLine)" strokeWidth={2} fill="none" strokeLinecap="round" />
        </Svg>
      ) : null}

      {/* Yazı (dokunulmaz; dokunuşu altındaki alan alır). */}
      <Animated.View pointerEvents="none" style={[styles.labelWrap, labelStyle]}>
        <View style={styles.labelInner}>
          <Ionicons name={armed ? "exit-outline" : "chevron-up"} size={11} color={palette.textOnBrand} style={styles.labelIcon} />
          <Text style={styles.label} numberOfLines={1} allowFontScaling={false}>
            {armed ? "ÇIK" : text}
          </Text>
        </View>
      </Animated.View>

      {/* Bombe: dokun ya da çek. */}
      <Animated.View {...responder.panHandlers} style={[styles.hit, hitStyle]}>
        <Pressable
          onPress={() => {
            haptics.light();
            onBack();
          }}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint="Dokun ya da sola kaydırarak çık"
          testID={testID}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
});

const LABEL_LEN = 64;

const styles = StyleSheet.create({
  canvas: { position: "absolute", top: 0, right: 0 },
  hit: { position: "absolute", right: 0 },
  /* Sıfır boyutlu çapa sağ kenarda; döndürülmüş yazının merkezi çapaya oturur. */
  labelWrap: { position: "absolute", top: 0, right: 0, width: 0, height: 0, overflow: "visible" },
  labelInner: {
    position: "absolute",
    width: LABEL_LEN,
    height: 16,
    left: -LABEL_LEN / 2,
    top: -8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    transform: [{ rotate: "-90deg" }],
  },
  labelIcon: { marginRight: 2 },
  label: { ...type.micro, letterSpacing: 2.2, color: palette.textOnBrand },
});
