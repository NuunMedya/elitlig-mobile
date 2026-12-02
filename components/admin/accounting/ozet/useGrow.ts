import { useEffect, useRef, useState } from "react";
import { Animated, Easing } from "react-native";

import { useReduceMotion } from "@/components/ui";

/** 0 → 1 büyüme ilerlemesi (SVG öznitelikleri için sayı olarak); `replayKey` değişince yeniden oynar. */
export function useGrow(replayKey: string | number, ms = 800): number {
  const reduce = useReduceMotion();
  const value = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  const [p, setP] = useState(reduce ? 1 : 0);
  useEffect(() => {
    const id = value.addListener(({ value: v }) => setP(v));
    return () => value.removeListener(id);
  }, [value]);
  useEffect(() => {
    if (reduce) {
      value.setValue(1);
      return undefined;
    }
    value.setValue(0);
    const run = Animated.timing(value, { toValue: 1, duration: ms, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    run.start();
    return () => run.stop();
  }, [replayKey, reduce, value, ms]);
  return p;
}
