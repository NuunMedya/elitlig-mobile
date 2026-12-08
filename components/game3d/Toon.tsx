/**
 * OYUN ARAYÜZÜ PARÇALARI — v11 (lib/game/toon.ts).
 *
 *   ToonText    konturlu kalın oyun yazısı (Baloo 2 800)
 *   ToonPanel   dikey parlak gradyan + üst ışık çizgisi + alt dudak
 *   ToonButton  büyük basılabilir düğme (Oyna, Al, Aç …)
 *   Art         3B görsel (assets/game3d)
 *   Plate       ödül kaidesi (radyal altın/mavi daire)
 *   Bang        kırmızı ünlem rozeti
 *   ProgressBar altın dolgulu oluk + ortada değer
 */

import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { Image, Platform, StyleSheet, Text, View, type ImageSourcePropType, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import Svg, { Circle, Defs, RadialGradient, Stop } from "react-native-svg";

import { Touchable } from "@/components/ui";
import { ART3D, TOON, type Art3DKey, type ToonTone } from "@/lib/game/toon";
import { fonts, textScale } from "@/theme";

const TOP = { x: 0.5, y: 0 } as const;
const BOTTOM = { x: 0.5, y: 1 } as const;

/* ═══════════════════════ YAZI ═══════════════════════ */

/** Baloo 2: (yükselen + alçalan) / em = (1078 + 524) / 1000. */
const TOON_FONT_NATURAL = 1.602;

const RING: [number, number][] = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
];

/** Konturlu oyun yazısı: konturun 8 kopyası + altta ek gölge + üstte yazı. */
export function ToonText({
  size = 16,
  color = TOON.white,
  stroke = TOON.outline,
  width,
  children,
  style,
  lines = 1,
  align = "center",
}: {
  size?: number;
  color?: string;
  stroke?: string | null;
  /** Kontur kalınlığı (varsayılan boyuta göre). */
  width?: number;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  lines?: number;
  align?: "left" | "center" | "right";
}) {
  const w = width ?? Math.max(1.2, size * 0.085);
  const lh = Math.round(size * 1.18);
  // iOS, satır yüksekliği fontun doğal yüksekliğinden küçükken yazıyı satırın
  // altına dayar (taban = satır − alt pay) ve yazı yukarı kayar; Android ve web
  // yarım boşlukla ortalar. Farkı iOS'ta aşağı kaydırarak kapatıyoruz.
  const dy = Platform.OS === "ios" ? Math.max(0, (size * TOON_FONT_NATURAL - lh) / 2) : 0;
  const base: TextStyle = { fontFamily: fonts.toon, fontSize: size, lineHeight: lh, textAlign: align, includeFontPadding: false };
  return (
    <View style={style}>
      {stroke
        ? [...RING, [0, 1.6] as [number, number]].map(([ox, oy], i) => (
            <Text
              key={i}
              numberOfLines={lines}
              {...textScale.badge}
              accessible={false}
              importantForAccessibility="no"
              style={[base, StyleSheet.absoluteFill, { color: stroke, transform: [{ translateX: ox * w }, { translateY: oy * w + dy }] }]}
            >
              {children}
            </Text>
          ))
        : null}
      <Text numberOfLines={lines} {...textScale.badge} style={[base, { color }, dy ? { transform: [{ translateY: dy }] } : null]}>
        {children}
      </Text>
    </View>
  );
}

/* ═══════════════════════ PANEL ═══════════════════════ */

/** Parlak panel: alt dudak (koyu) + dikey gradyan yüz + üstte ince ışık çizgisi. */
export function ToonPanel({
  tone,
  rounded = 18,
  depth = 4,
  style,
  inner,
  children,
}: {
  tone: ToonTone;
  rounded?: number;
  depth?: number;
  style?: StyleProp<ViewStyle>;
  /** Yüzün içi (padding, hizalama). */
  inner?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}) {
  return (
    <View style={[{ borderRadius: rounded, backgroundColor: tone.lip, paddingBottom: depth }, styles.shadow, style]}>
      <LinearGradient colors={tone.grad} start={TOP} end={BOTTOM} style={[{ borderRadius: rounded, overflow: "hidden" }, inner]}>
        <View pointerEvents="none" style={[styles.hi, { borderTopLeftRadius: rounded, borderTopRightRadius: rounded, backgroundColor: tone.hi }]} />
        {children}
      </LinearGradient>
    </View>
  );
}

/* ═══════════════════════ DÜĞME ═══════════════════════ */

export function ToonButton({
  label,
  sub,
  tone = TOON.yellow,
  onPress,
  height = 76,
  size,
  disabled,
  busy,
  style,
  accessibilityLabel,
  children,
}: {
  label: string;
  sub?: string | null;
  tone?: ToonTone;
  onPress?: () => void;
  height?: number;
  /** Yazı boyutu (yoksa yüksekliğe göre). */
  size?: number;
  disabled?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  children?: React.ReactNode;
}) {
  const fs = size ?? Math.round(height * (sub ? 0.4 : 0.5));
  return (
    <Touchable
      onPress={onPress}
      disabled={disabled || busy}
      haptic="medium"
      feedback="card"
      style={[{ opacity: disabled ? 0.6 : 1 }, style]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
    >
      <View style={[styles.btnRing, { borderRadius: height * 0.36 + 4 }]}>
        <ToonPanel tone={tone} rounded={height * 0.36} depth={Math.round(height * 0.08)} inner={[styles.btnFace, { height }]}>
          <ToonText size={fs} stroke={tone.ink}>
            {busy ? "…" : label}
          </ToonText>
          {sub ? (
            <ToonText size={Math.round(fs * 0.42)} stroke={tone.ink} style={styles.btnSub}>
              {sub}
            </ToonText>
          ) : null}
          {children}
        </ToonPanel>
      </View>
    </Touchable>
  );
}

/* ═══════════════════════ GÖRSEL ═══════════════════════ */

export function Art({ name, source, size, style }: { name?: Art3DKey; source?: ImageSourcePropType; size: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View pointerEvents="none" style={[{ width: size, height: size }, style]}>
      <Image source={source ?? ART3D[name ?? "trophy"]} style={{ width: size, height: size }} resizeMode="contain" />
    </View>
  );
}

/** Ödül kaidesi: radyal altın ya da mavi daire, altında koyu dudak. */
export function Plate({ size, kind = "gold" }: { size: number; kind?: "gold" | "blue" }) {
  const c = kind === "gold" ? TOON.plateGold : TOON.plateBlue;
  const id = `pl-${kind}`;
  return (
    <Svg width={size} height={size + 4} style={StyleSheet.absoluteFill}>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="35%" r="60%">
          <Stop offset="0" stopColor={c[0]} />
          <Stop offset="0.55" stopColor={c[1]} />
          <Stop offset="1" stopColor={c[2]} />
        </RadialGradient>
      </Defs>
      <Circle cx={size / 2} cy={size / 2 + 4} r={size / 2} fill={c[3]} />
      <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
    </Svg>
  );
}

/** Kırmızı ünlem (ya da sayı) rozeti. */
export function Bang({ text = "!", size = 24, style }: { text?: string; size?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.bang, { minWidth: size, height: size, borderRadius: size / 2 }, style]}>
      <ToonText size={Math.round(size * 0.62)} stroke={TOON.red.ink} width={1}>
        {text}
      </ToonText>
    </View>
  );
}

/** Altın dolgulu ilerleme oluğu; değer ortada. */
export function ProgressBar({ value, max, height = 20, label }: { value: number; max: number; height?: number; label?: string }) {
  const p = Math.max(0, Math.min(1, value / Math.max(1, max)));
  return (
    <View style={[styles.track, { height, borderRadius: height / 2 }]}>
      {p > 0 ? (
        <LinearGradient colors={TOON.fill} start={TOP} end={BOTTOM} style={[styles.fill, { width: `${Math.max(p * 100, 8)}%`, borderRadius: height / 2 }]} />
      ) : null}
      <View style={StyleSheet.absoluteFill}>
        <ToonText size={Math.round(height * 0.7)} style={styles.trackText}>
          {label ?? `${value}/${max}`}
        </ToonText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: { shadowColor: TOON.shadow, shadowOpacity: 1, shadowRadius: 6, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  hi: { position: "absolute", left: 6, right: 6, top: 2, height: 3, opacity: 0.75 },
  btnRing: { padding: 4, backgroundColor: TOON.white },
  btnFace: { alignItems: "center", justifyContent: "center", paddingHorizontal: 24 },
  btnSub: { marginTop: -4 },
  bang: {
    paddingHorizontal: 4,
    backgroundColor: TOON.red.grad[1],
    borderWidth: 2,
    borderColor: TOON.white,
    alignItems: "center",
    justifyContent: "center",
  },
  track: { backgroundColor: TOON.track, overflow: "hidden", justifyContent: "center" },
  fill: { position: "absolute", left: 0, top: 0, bottom: 0 },
  trackText: { flex: 1, justifyContent: "center" },
});
