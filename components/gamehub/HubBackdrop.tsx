/**
 * OYUN DÜNYASI ZEMİNİ — 2026-12 v6 "VİTRİN" (özgün SVG).
 *
 * Her kategori (Bulmaca · Arcade · Bilgi · Lig · Online) kendi renkli
 * DÜNYASINDA durur (`HUB.world`). Zemin bir vitrin ışığı gibi kurulur:
 *   · dünyanın 3 duraklı gökyüzü gradyanı,
 *   · tepeden düşen geniş beyaz spot (sahnenin ortası aydınlık),
 *   · iki köşede dünyanın renkli ışık lekeleri,
 *   · çapraz, çok yumuşak ışık perdeleri ve havada ışık taneleri.
 * Çizgi, kontur, resimli dekor yok. Dünya değişince yeni zemin eskisinin
 * üstüne yumuşakça akar (tek, kullanıcı eylemine bağlı hareket); "hareketi
 * azalt" açıksa anında değişir.
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, useWindowDimensions } from "react-native";
import Svg, { Circle, Defs, LinearGradient as SvgGradient, RadialGradient, Rect, Stop } from "react-native-svg";

import { useGid } from "@/components/gamehome/GameArt";
import { useReduceMotion } from "@/components/ui";
import { HUB } from "@/lib/game/hubPalette";

export type WorldKey = keyof typeof HUB.world;
const P = HUB.park;

function WorldLayer({ world, w, h }: { world: WorldKey; w: number; h: number }) {
  const g = useGid("wld");
  const W = HUB.world[world];
  const bokeh = useMemo(() => {
    let seed = 23;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    return Array.from({ length: 18 }, () => ({ x: rnd() * w, y: rnd() * h, r: 3 + rnd() * 14, o: 0.1 + rnd() * 0.28 }));
  }, [w, h]);
  const R = Math.max(w, h * 0.6);
  return (
    <Svg width={w} height={h}>
      <Defs>
        <SvgGradient id={`${g}sky`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={W.sky[0]} />
          <Stop offset="0.5" stopColor={W.sky[1]} />
          <Stop offset="1" stopColor={W.sky[2]} />
        </SvgGradient>
        <RadialGradient id={`${g}spot`} cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor={P.white} stopOpacity={0.34} />
          <Stop offset="0.5" stopColor={P.white} stopOpacity={0.1} />
          <Stop offset="1" stopColor={P.white} stopOpacity={0} />
        </RadialGradient>
        {W.glow.map((c, i) => (
          <RadialGradient key={i} id={`${g}g${i}`} cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0" stopColor={c} stopOpacity={0.62} />
            <Stop offset="0.55" stopColor={c} stopOpacity={0.2} />
            <Stop offset="1" stopColor={c} stopOpacity={0} />
          </RadialGradient>
        ))}
        <SvgGradient id={`${g}veil`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={P.white} stopOpacity={0} />
          <Stop offset="0.5" stopColor={P.white} stopOpacity={0.1} />
          <Stop offset="1" stopColor={P.white} stopOpacity={0} />
        </SvgGradient>
        <RadialGradient id={`${g}dot`} cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor={P.sparkle} stopOpacity={1} />
          <Stop offset="0.5" stopColor={P.sparkle} stopOpacity={0.4} />
          <Stop offset="1" stopColor={P.sparkle} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={w} height={h} fill={`url(#${g}sky)`} />
      <Circle cx={-w * 0.1} cy={h * 0.36} r={R * 0.85} fill={`url(#${g}g0)`} />
      <Circle cx={w * 1.1} cy={h * 0.8} r={R * 0.9} fill={`url(#${g}g1)`} />
      <Circle cx={w * 0.5} cy={-h * 0.02} r={R * 0.75} fill={`url(#${g}spot)`} />
      {[0.12, 0.46, 0.8].map((x, i) => (
        <Rect key={i} x={w * x - w * 0.12} y={-h * 0.2} width={w * 0.24} height={h * 1.4} fill={`url(#${g}veil)`} transform={`rotate(-24 ${w * x} ${h * 0.5})`} />
      ))}
      {bokeh.map((b, i) => (
        <Circle key={i} cx={b.x} cy={b.y} r={b.r} fill={`url(#${g}dot)`} opacity={b.o} />
      ))}
    </Svg>
  );
}

/** Tam ekran dünya zemini; `world` değişince renk yumuşakça akar. */
export const WorldBackdrop = React.memo(function WorldBackdrop({ world }: { world: WorldKey }) {
  const { width: w, height: h } = useWindowDimensions();
  const reduce = useReduceMotion();
  const [layers, setLayers] = useState<{ under: WorldKey | null; top: WorldKey }>({ under: null, top: world });
  const fade = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (world === layers.top) return;
    if (reduce) {
      setLayers({ under: null, top: world });
      return;
    }
    setLayers({ under: layers.top, top: world });
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(({ finished }) => {
      if (finished) setLayers((cur) => ({ under: null, top: cur.top }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world, reduce]);

  return (
    <Animated.View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {layers.under ? (
        <Animated.View style={StyleSheet.absoluteFill}>
          <WorldLayer world={layers.under} w={w} h={h} />
        </Animated.View>
      ) : null}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
        <WorldLayer world={layers.top} w={w} h={h} />
      </Animated.View>
    </Animated.View>
  );
});
