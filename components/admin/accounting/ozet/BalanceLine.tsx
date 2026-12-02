/**
 * BAKİYE ÇİZGİSİ — hesap ekstresindeki yürüyen bakiyeden (react-native-svg).
 *
 * Çizgi soldan sağa çizilir; altında hesap renginde yumuşak dolgu. Eksensiz,
 * yalnız ilk/son değer ve tarih yazılır (Sparkline'ın hesap sayfası sürümü).
 */

import React, { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Defs, LinearGradient as SvgGradient, Path, Stop, Circle } from "react-native-svg";

import { compactMoney } from "@/lib/api/admin/accounting";
import { colors, space, textScale, type } from "@/theme";

import { useGrow } from "./useGrow";

const HEIGHT = 96;
const PAD = 8;

export function BalanceLine({ values, tint, replayKey }: { values: number[]; tint: string; replayKey: string }) {
  const [width, setWidth] = useState(0);
  const p = useGrow(replayKey, 900);
  const geo = useMemo(() => {
    if (width <= 0 || values.length < 2) return null;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    const pts = values.map((v, i) => ({ x: PAD + ((width - PAD * 2) * i) / (values.length - 1), y: PAD + (HEIGHT - PAD * 2) * (1 - (v - min) / span) }));
    // Yumuşatılmış çizgi: orta noktalardan geçen ikinci dereceden eğriler.
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length; i++) {
      const mx = (pts[i - 1].x + pts[i].x) / 2;
      const my = (pts[i - 1].y + pts[i].y) / 2;
      d += ` Q ${pts[i - 1].x} ${pts[i - 1].y} ${mx} ${my}`;
    }
    d += ` L ${pts[pts.length - 1].x} ${pts[pts.length - 1].y}`;
    return { d, area: `${d} L ${pts[pts.length - 1].x} ${HEIGHT} L ${pts[0].x} ${HEIGHT} Z`, last: pts[pts.length - 1] };
  }, [width, values]);
  const LEN = 2000;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={styles.box}>
      {geo ? (
        <Svg width={width} height={HEIGHT}>
          <Defs>
            <SvgGradient id="fill" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={tint} stopOpacity={0.28} />
              <Stop offset="1" stopColor={tint} stopOpacity={0} />
            </SvgGradient>
          </Defs>
          <Path d={geo.area} fill="url(#fill)" opacity={p} />
          <Path d={geo.d} stroke={tint} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeDasharray={`${LEN * p} ${LEN}`} />
          <Circle cx={geo.last.x} cy={geo.last.y} r={4.5} fill={tint} opacity={p > 0.98 ? 1 : 0} />
        </Svg>
      ) : (
        <View style={{ height: HEIGHT }} />
      )}
      {values.length >= 2 ? (
        <View style={styles.labels}>
          <Text style={styles.label} {...textScale.badge}>
            {compactMoney(values[0])}
          </Text>
          <Text style={styles.label} {...textScale.badge}>
            {compactMoney(values[values.length - 1])}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: "100%", gap: space.xs },
  labels: { flexDirection: "row", justifyContent: "space-between" },
  label: { ...type.micro, color: colors.textTertiary },
});
