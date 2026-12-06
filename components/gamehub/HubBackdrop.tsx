/**
 * OYUN MERKEZİ ZEMİNİ — "Gündüz Parkı" (özgün SVG çizim).
 *
 * Parlak gökyüzü · güneş ışıltısı · bulutlar · iki kat yeşil tepe · tepenin
 * üstünde bayraklı, kırmızı tribünlü küçük stadyum · çizgili çim. Ekranın
 * altında sabit durur, içerik üstünde kayar. Girişte bir kez yakınlaşır
 * (dünyaya giriş hissi); sürekli hareket etmez, "hareketi azalt" açıksa hiç
 * oynamaz.
 */

import React, { useEffect, useMemo, useRef } from "react";
import { Animated, Easing, StyleSheet, useWindowDimensions } from "react-native";
import Svg, { Circle, Defs, Ellipse, G, LinearGradient as SvgGradient, Path, Polygon, RadialGradient, Rect, Stop } from "react-native-svg";

import { useReduceMotion } from "@/components/ui";
import { HUB } from "@/lib/game/hubPalette";

const P = HUB.park;

function Cloud({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <G>
      <Ellipse cx={x + 4 * s} cy={y + 6 * s} rx={46 * s} ry={14 * s} fill={P.cloudShade} />
      <Circle cx={x - 22 * s} cy={y} r={16 * s} fill={P.cloud} />
      <Circle cx={x} cy={y - 10 * s} r={22 * s} fill={P.cloud} />
      <Circle cx={x + 24 * s} cy={y - 2 * s} r={17 * s} fill={P.cloud} />
      <Ellipse cx={x} cy={y + 6 * s} rx={44 * s} ry={12 * s} fill={P.cloud} />
    </G>
  );
}

export const HubBackdrop = React.memo(function HubBackdrop() {
  const { width: w, height: h } = useWindowDimensions();
  const reduce = useReduceMotion();
  const zoom = useRef(new Animated.Value(reduce ? 1 : 0)).current;

  useEffect(() => {
    if (reduce) return;
    Animated.timing(zoom, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [reduce, zoom]);

  const scene = useMemo(() => {
    const horizon = h * 0.6;
    const cx = w * 0.5;
    const farHill = `M0 ${horizon + 10} C ${w * 0.2} ${horizon - 50}, ${w * 0.4} ${horizon - 20}, ${w * 0.55} ${horizon - 30} S ${w * 0.85} ${horizon - 70}, ${w} ${horizon - 20} L ${w} ${h} L 0 ${h} Z`;
    const midHill = `M0 ${horizon + 40} C ${w * 0.25} ${horizon + 5}, ${w * 0.45} ${horizon + 30}, ${w * 0.62} ${horizon + 18} S ${w * 0.9} ${horizon + 5}, ${w} ${horizon + 30} L ${w} ${h} L 0 ${h} Z`;
    const grassTop = horizon + 70;
    const stripes: number[] = [];
    for (let y = grassTop; y < h; y += 46) stripes.push(y);
    // Stadyum: tepenin ortasında, kase biçimli tribün + çatı + bayraklar.
    const sw = Math.min(260, w * 0.62);
    const sy = horizon - 8;
    return { horizon, cx, farHill, midHill, grassTop, stripes, sw, sy };
  }, [w, h]);

  const { cx, sw, sy } = scene;
  const flags = [-0.46, -0.16, 0.16, 0.46];

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          opacity: zoom.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0.4, 1, 1] }),
          transform: [{ scale: zoom.interpolate({ inputRange: [0, 1], outputRange: [1.12, 1] }) }],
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
          <RadialGradient id="hubSun" cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0" stopColor={P.sun} stopOpacity={1} />
            <Stop offset="0.35" stopColor={P.sun} stopOpacity={0.55} />
            <Stop offset="1" stopColor={P.sun} stopOpacity={0} />
          </RadialGradient>
          <SvgGradient id="hubGrass" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={P.grass[0]} />
            <Stop offset="1" stopColor={P.grass[1]} />
          </SvgGradient>
        </Defs>

        <Rect x={0} y={0} width={w} height={h} fill="url(#hubSky)" />
        {/* Güneş ve ışıltısı */}
        <Circle cx={w * 0.84} cy={h * 0.13} r={130} fill="url(#hubSun)" />
        <Circle cx={w * 0.84} cy={h * 0.13} r={34} fill={P.sun} />

        {/* Bulutlar */}
        <Cloud x={w * 0.16} y={h * 0.2} s={0.9} />
        <Cloud x={w * 0.7} y={h * 0.3} s={1.1} />
        <Cloud x={w * 0.32} y={h * 0.43} s={0.7} />
        <Cloud x={w * 0.92} y={h * 0.5} s={0.6} />

        {/* Uzak tepe */}
        <Path d={scene.farHill} fill={P.hillFar} />

        {/* Stadyum: bayraklar · çatı · tribün · saha ağzı */}
        {flags.map((f, i) => (
          <G key={i}>
            <Rect x={cx + f * sw - 1.5} y={sy - 86} width={3} height={52} fill={P.pole} />
            <Polygon points={`${cx + f * sw + 1.5},${sy - 86} ${cx + f * sw + 22},${sy - 79} ${cx + f * sw + 1.5},${sy - 72}`} fill={P.flag[i % P.flag.length]} />
          </G>
        ))}
        <Path d={`M ${cx - sw / 2} ${sy - 20} Q ${cx} ${sy - 74} ${cx + sw / 2} ${sy - 20} L ${cx + sw / 2} ${sy - 8} Q ${cx} ${sy - 60} ${cx - sw / 2} ${sy - 8} Z`} fill={P.standRoof} />
        <Path d={`M ${cx - sw / 2} ${sy - 10} Q ${cx} ${sy - 58} ${cx + sw / 2} ${sy - 10} L ${cx + sw / 2 - 6} ${sy + 26} L ${cx - sw / 2 + 6} ${sy + 26} Z`} fill={P.stand} />
        <Path d={`M ${cx - sw / 2 + 6} ${sy + 10} Q ${cx} ${sy - 30} ${cx + sw / 2 - 6} ${sy + 10} L ${cx + sw / 2 - 6} ${sy + 26} L ${cx - sw / 2 + 6} ${sy + 26} Z`} fill={P.standShade} />
        {[0.2, 0.35, 0.5, 0.65, 0.8].map((t) => (
          <Rect key={t} x={cx - sw / 2 + sw * t - 7} y={sy - 2} width={14} height={8} rx={2} fill={P.standRoof} opacity={0.5} />
        ))}

        {/* Yakın tepe ve çim */}
        <Path d={scene.midHill} fill={P.hillMid} />
        <Rect x={0} y={scene.grassTop} width={w} height={h - scene.grassTop} fill="url(#hubGrass)" />
        {scene.stripes.map((y, i) => (i % 2 === 0 ? <Rect key={y} x={0} y={y} width={w} height={23} fill={P.grassStripe} /> : null))}
      </Svg>
    </Animated.View>
  );
});
