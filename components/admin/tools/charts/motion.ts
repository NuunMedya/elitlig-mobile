/**
 * MUHASEBE HAREKET KANCALARI — "Yılın Özeti" grafik dilinin (components/wrapped)
 * ekran içi karşılığı.
 *
 * Çizim ilerlemesi JS rAF ile yürür (SVG özelliklerinin yerel canlandırması web'de
 * tutarsız; bir karede birkaç grafik olduğu için maliyet önemsiz). `replayKey`
 * değişince hareket baştan oynar. "Hareketi azalt" açıksa değer doğrudan 1 / hedef.
 */

import { useEffect, useRef, useState } from "react";

import { useReduceMotion } from "@/components/ui";

const easeOut = (x: number) => 1 - (1 - x) ** 3;

/** 0 → 1, `delay` sonra `duration` içinde (ease-out); `replayKey` değişince yeniden. */
export function useDraw(replayKey: string | number = "", delay = 120, duration = 1000): number {
  const reduce = useReduceMotion();
  const [p, setP] = useState(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) {
      setP(1);
      return undefined;
    }
    setP(0);
    let raf = 0;
    const began = Date.now() + delay;
    const step = () => {
      const x = Math.min(1, Math.max(0, (Date.now() - began) / duration));
      setP(easeOut(x));
      if (x < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [replayKey, reduce, delay, duration]);
  return p;
}

/**
 * Sayaç: değer 0'dan (ya da bir önceki değerden) hedefe ~900 ms'de sayar.
 * Dönen sayı biçimlenmemiş ham değerdir; çağıran `money()` ile yazar.
 */
export function useCountTo(target: number, { delay = 80, duration = 900, fromZero = true }: { delay?: number; duration?: number; fromZero?: boolean } = {}): number {
  const reduce = useReduceMotion();
  const [shown, setShown] = useState(reduce ? target : 0);
  const last = useRef(reduce ? target : 0);
  useEffect(() => {
    if (reduce) {
      last.current = target;
      setShown(target);
      return undefined;
    }
    const from = fromZero && last.current === 0 ? 0 : last.current;
    let raf = 0;
    const began = Date.now() + delay;
    const step = () => {
      const x = Math.min(1, Math.max(0, (Date.now() - began) / duration));
      // Ara karelerde tam sayı (küsurlu "243.350,5 ₺" görünmesin); son kare hedefin kendisi.
      const v = x < 1 ? Math.round(from + (target - from) * easeOut(x)) : target;
      last.current = v;
      setShown(v);
      if (x < 1) raf = requestAnimationFrame(step);
      else last.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, reduce, delay, duration, fromZero]);
  return shown;
}
