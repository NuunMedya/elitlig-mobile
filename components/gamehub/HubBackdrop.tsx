/**
 * OYUN MERKEZİ ZEMİNİ — "IŞIK" (2026-12 v5, özgün SVG).
 *
 * Çizgi ya da kontur yok; derinlik tamamen ışıkla verilir:
 *   · doygun maviden camgöbeğine gradyan,
 *   · köşelerde büyük, yumuşak renkli ışık lekeleri (pembe, altın, mor, nane),
 *   · tepeden yelpaze gibi açılıp solan ışık hüzmeleri,
 *   · havada yumuşak ışık taneleri (bokeh).
 * Girişte bir kez parlayarak açılır; sürekli hareket etmez, "hareketi azalt"
 * açıksa hiç oynamaz.
 */

import React, { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, StyleSheet, useWindowDimensions } from "react-native";
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Polygon, RadialGradient, Rect, Stop } from "react-native-svg";

import { useReduceMotion } from "@/components/ui";
import { HUB } from "@/lib/game/hubPalette";

const P = HUB.park;

export const HubBackdrop = React.memo(function HubBackdrop() {
  const { width: w, height: h } = useWindowDimensions();
  const reduce = useReduceMotion();
  const open = useRef(new Animated.Value(reduce ? 1 : 0)).current;

  useEffect(() => {
    if (reduce) return;
    Animated.timing(open, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [open, reduce]);

  const scene = useMemo(() => {
    const blobs = [
      { x: -0.1, y: 0.08, r: 0.75, c: P.blobs[0], o: 0.55 },
      { x: 1.05, y: 0.02, r: 0.7, c: P.blobs[1], o: 0.5 },
      { x: 0.15, y: 0.55, r: 0.8, c: P.blobs[2], o: 0.45 },
      { x: 1.0, y: 0.7, r: 0.85, c: P.blobs[3], o: 0.35 },
      { x: 0.4, y: 1.05, r: 0.8, c: P.blobs[4], o: 0.3 },
    ].map((b) => ({ cx: b.x * w, cy: b.y * h, r: b.r * Math.max(w, h * 0.6), c: b.c, o: b.o }));
    const cx = w * 0.5;
    const top = -h * 0.05;
    const beams: string[] = [];
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (0.1 + (0.8 * i) / (n - 1));
      const spread = 0.07;
      const L = h * 1.1;
      beams.push(`${cx},${top} ${cx + Math.cos(a - spread) * L},${top + Math.sin(a - spread) * L} ${cx + Math.cos(a + spread) * L},${top + Math.sin(a + spread) * L}`);
    }
    let seed = 19;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const bokeh = Array.from({ length: 22 }, () => ({ x: rnd() * w, y: rnd() * h, r: 3 + rnd() * 16, o: 0.12 + rnd() * 0.3 }));
    return { blobs, beams, bokeh };
  }, [w, h]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          opacity: open.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }),
          transform: [{ scale: open.interpolate({ inputRange: [0, 1], outputRange: [1.08, 1] }) }],
        },
      ]}
    >
      <Svg width={w} height={h}>
        <Defs>
          <SvgGradient id="hubSky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={P.sky[0]} />
            <Stop offset="0.55" stopColor={P.sky[1]} />
            <Stop offset="1" stopColor={P.sky[2]} />
          </SvgGradient>
          {scene.blobs.map((b, i) => (
            <RadialGradient key={i} id={`hubBlob${i}`} cx="0.5" cy="0.5" r="0.5">
              <Stop offset="0" stopColor={b.c} stopOpacity={b.o} />
              <Stop offset="0.55" stopColor={b.c} stopOpacity={b.o * 0.35} />
              <Stop offset="1" stopColor={b.c} stopOpacity={0} />
            </RadialGradient>
          ))}
          <SvgGradient id="hubBeam" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={P.beam} stopOpacity={0.28} />
            <Stop offset="0.6" stopColor={P.beam} stopOpacity={0.05} />
            <Stop offset="1" stopColor={P.beam} stopOpacity={0} />
          </SvgGradient>
          <RadialGradient id="hubBokeh" cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0" stopColor={P.sparkle} stopOpacity={1} />
            <Stop offset="0.5" stopColor={P.sparkle} stopOpacity={0.45} />
            <Stop offset="1" stopColor={P.sparkle} stopOpacity={0} />
          </RadialGradient>
        </Defs>

        <Rect x={0} y={0} width={w} height={h} fill="url(#hubSky)" />
        {scene.blobs.map((b, i) => (
          <Circle key={i} cx={b.cx} cy={b.cy} r={b.r} fill={`url(#hubBlob${i})`} />
        ))}
        {scene.beams.map((p, i) => (
          <Polygon key={i} points={p} fill="url(#hubBeam)" />
        ))}
        {scene.bokeh.map((b, i) => (
          <Circle key={`b${i}`} cx={b.x} cy={b.y} r={b.r} fill="url(#hubBokeh)" opacity={b.o} />
        ))}
      </Svg>
    </Animated.View>
  );
});
