/**
 * TİPİM ince ayar kaydırıcısı: −10…10 tamsayı, ortası (0) seçili şeklin
 * kendisi. Sürüklenir ya da izde bir yere dokunulur; değere çift dokunuş
 * sıfırlar. Kütüphane yok: PanResponder.
 */
import React, { memo, useMemo, useRef, useState } from "react";
import { PanResponder, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";

import { Touchable } from "@/components/ui";
import { TOON } from "@/lib/game/toon";
import { ADJ_MAX, ADJ_MIN } from "@/lib/look/look";
import { fonts, type } from "@/theme";

const THUMB = 26;

export const AdjSlider = memo(function AdjSlider({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  const [w, setW] = useState(0);
  const width = useRef(0);
  const last = useRef(value);
  last.current = value;
  const cb = useRef(onChange);
  cb.current = onChange;

  const toValue = (x: number) => {
    const usable = Math.max(1, width.current - THUMB);
    const t = Math.max(0, Math.min(1, (x - THUMB / 2) / usable));
    return Math.round(ADJ_MIN + t * (ADJ_MAX - ADJ_MIN));
  };
  const set = (x: number) => {
    const v = toValue(x);
    if (v !== last.current) {
      last.current = v;
      cb.current(v);
    }
  };

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponderCapture: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => set(e.nativeEvent.locationX),
        onPanResponderMove: (e) => set(e.nativeEvent.locationX),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const onLayout = (e: LayoutChangeEvent) => {
    width.current = e.nativeEvent.layout.width;
    setW(e.nativeEvent.layout.width);
  };

  const t = (value - ADJ_MIN) / (ADJ_MAX - ADJ_MIN);
  const left = t * Math.max(0, w - THUMB);
  const mid = (w - THUMB) / 2 + THUMB / 2;
  const fillL = Math.min(mid, left + THUMB / 2);
  const fillW = Math.abs(left + THUMB / 2 - mid);

  return (
    <View style={styles.row}>
      <View style={styles.top}>
        <Text style={styles.label}>{label}</Text>
        <Touchable onPress={() => onChange(0)} disabled={value === 0} accessibilityRole="button" accessibilityLabel={`${label} sıfırla`}>
          <Text style={[styles.value, value !== 0 && styles.valueOn]}>{value === 0 ? "0" : value > 0 ? `+${value}` : `${value}`}</Text>
        </Touchable>
      </View>
      <View
        style={styles.hit}
        onLayout={onLayout}
        {...pan.panHandlers}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min: ADJ_MIN, max: ADJ_MAX, now: value }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => onChange(Math.max(ADJ_MIN, Math.min(ADJ_MAX, value + (e.nativeEvent.actionName === "increment" ? 1 : -1))))}
      >
        <View style={styles.track} pointerEvents="none" />
        <View style={[styles.center, { left: mid - 1 }]} pointerEvents="none" />
        {w > 0 ? <View style={[styles.fill, { left: fillL, width: fillW }]} pointerEvents="none" /> : null}
        {w > 0 ? <View style={[styles.thumb, { left }]} pointerEvents="none" /> : null}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  row: { width: "100%", marginBottom: 6 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  label: { ...type.caption, color: TOON.outline, fontFamily: fonts.semibold },
  value: { ...type.caption, color: TOON.outline, opacity: 0.5, minWidth: 28, textAlign: "right" },
  valueOn: { opacity: 1, color: TOON.blue.lip },
  hit: { height: THUMB + 8, justifyContent: "center" },
  track: { height: 6, borderRadius: 3, backgroundColor: "rgba(27,42,85,0.14)", marginHorizontal: THUMB / 2 },
  center: { position: "absolute", width: 2, height: 12, borderRadius: 1, backgroundColor: "rgba(27,42,85,0.3)" },
  fill: { position: "absolute", height: 6, borderRadius: 3, backgroundColor: TOON.blue.grad[1] },
  thumb: {
    position: "absolute",
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    backgroundColor: TOON.white,
    borderWidth: 3,
    borderColor: TOON.blue.lip,
  },
});
