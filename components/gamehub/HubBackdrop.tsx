/**
 * OYUN DÜNYASI ZEMİNİ — 2026-12 v7 "AFİŞ" (özgün, düz SVG).
 *
 * Her kategori (Bulmaca · Arcade · Bilgi · Lig · Online) kendi DOYGUN, DÜZ
 * rengindedir (`WORLD`). v6'nın ışık lekeleri, perdeleri ve bulanık taneleri
 * kaldırıldı: kullanıcı "net anlaşılır, renkleri canlı" istedi. Zemin bir spor
 * afişinin arka planı gibi, keskin kenarlı ve çok açık beyaz desenle kurulur:
 *   · üstten alta iki çok yakın ton (fark gözü yormaz, derinlik verir),
 *   · sağ üstte büyük iç içe halkalar,
 *   · ekranı çaprazlayan geniş bir bant,
 *   · sol altta köşeden açılan nokta ızgarası (halftone),
 *   · birkaç küçük konfeti biçimi.
 * Dünya değişince yeni zemin eskisinin üstüne yumuşakça akar; "hareketi
 * azalt" açıksa anında değişir.
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, useWindowDimensions } from "react-native";
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Polygon, Rect, Stop } from "react-native-svg";

import { useGid } from "@/components/gamehome/GameArt";
import { useReduceMotion } from "@/components/ui";
import { INK, WORLD, type PosterWorld } from "@/lib/game/posterPalette";

export type WorldKey = PosterWorld;

function WorldLayer({ world, w, h }: { world: WorldKey; w: number; h: number }) {
  const g = useGid("wld");
  const W = WORLD[world];
  const dots = useMemo(() => {
    const out: { x: number; y: number; r: number }[] = [];
    const step = 18;
    const reach = Math.min(w * 0.7, 300);
    for (let y = h; y > h - reach; y -= step) {
      for (let x = 0; x < reach; x += step) {
        const d = Math.hypot(x, h - y);
        const r = 4.2 * (1 - d / reach);
        if (r > 0.6) out.push({ x: x + step / 2, y: y - step / 2, r });
      }
    }
    return out;
  }, [w, h]);
  const R = Math.max(w * 0.42, 150);
  const bandY = h * 0.5;
  const band = h * 0.085;
  return (
    <Svg width={w} height={h}>
      <Defs>
        <SvgGradient id={`${g}sky`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={W.top} />
          <Stop offset="1" stopColor={W.bottom} />
        </SvgGradient>
      </Defs>
      <Rect x={0} y={0} width={w} height={h} fill={`url(#${g}sky)`} />
      <Circle cx={w * 0.96} cy={h * 0.1} r={R} fill="none" stroke={INK.pattern} strokeWidth={30} />
      <Circle cx={w * 0.96} cy={h * 0.1} r={R * 0.52} fill="none" stroke={INK.pattern} strokeWidth={24} />
      <Polygon points={`${-w * 0.1},${bandY + w * 0.12} ${w * 1.1},${bandY - w * 0.18} ${w * 1.1},${bandY - w * 0.18 + band} ${-w * 0.1},${bandY + w * 0.12 + band}`} fill={INK.pattern} />
      {dots.map((d, i) => (
        <Circle key={i} cx={d.x} cy={d.y} r={d.r} fill={INK.patternStrong} />
      ))}
      <Rect x={w * 0.08} y={h * 0.2} width={14} height={14} rx={3} fill={INK.patternStrong} transform={`rotate(20 ${w * 0.08 + 7} ${h * 0.2 + 7})`} />
      <Circle cx={w * 0.86} cy={h * 0.62} r={7} fill={INK.patternStrong} />
      <Polygon points={`${w * 0.18},${h * 0.78} ${w * 0.18 + 16},${h * 0.78 + 4} ${w * 0.18 + 6},${h * 0.78 + 16}`} fill={INK.patternStrong} />
      <Rect x={w * 0.62} y={h * 0.9} width={22} height={7} rx={3.5} fill={INK.patternStrong} transform={`rotate(-25 ${w * 0.62 + 11} ${h * 0.9 + 3.5})`} />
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
    Animated.timing(fade, { toValue: 1, duration: 360, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(({ finished }) => {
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
