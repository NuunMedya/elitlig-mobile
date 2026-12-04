/**
 * İLERLEME HALKASI — bugünün tamamlanma oranı.
 *
 * Halka -90°'den (saat 12) başlar, uçları yuvarlaktır. İlk açılışta (ve
 * `replayKey` değişince) 0'dan hedef orana akar; bir iş tamamlanınca yalnız
 * değişen kısım yumuşakça uzar (baştan çizilmez). Ortada çağıranın verdiği
 * içerik durur. "Hareketi azalt" açıksa doğrudan çizilir.
 */

import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { useReduceMotion } from "@/components/ui";

export function Ring({
  value,
  size = 112,
  stroke = 12,
  color,
  track,
  replayKey = "",
  children,
  accessibilityLabel,
}: {
  /** 0–1 */
  value: number;
  size?: number;
  stroke?: number;
  color: string;
  track: string;
  replayKey?: string | number;
  children?: React.ReactNode;
  accessibilityLabel?: string;
}) {
  const reduce = useReduceMotion();
  const share = Math.max(0, Math.min(1, value));
  const [shown, setShown] = useState(reduce ? share : 0);
  const last = useRef(reduce ? share : 0);
  const key = useRef(replayKey);
  useEffect(() => {
    if (reduce) {
      last.current = share;
      setShown(share);
      return undefined;
    }
    const fresh = key.current !== replayKey || last.current === 0;
    key.current = replayKey;
    const from = fresh ? 0 : last.current;
    const delay = fresh ? 150 : 0;
    const span = fresh ? 1100 : 550;
    const began = Date.now() + delay;
    let raf = 0;
    const step = () => {
      const x = Math.min(1, Math.max(0, (Date.now() - began) / span));
      const v = from + (share - from) * (1 - (1 - x) ** 3);
      last.current = v;
      setShown(v);
      if (x < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [share, replayKey, reduce]);
  const r = (size - stroke) / 2;
  const C = 2 * Math.PI * r;
  const len = C * shown;
  return (
    <View style={{ width: size, height: size }} accessible accessibilityRole="progressbar" accessibilityLabel={accessibilityLabel} accessibilityValue={{ min: 0, max: 100, now: Math.round(share * 100) }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        {len > 0.5 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${len} ${C}`}
            fill="none"
            rotation={-90}
            origin={`${size / 2}, ${size / 2}`}
          />
        ) : null}
      </Svg>
      <View style={styles.center} pointerEvents="none">
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
});
