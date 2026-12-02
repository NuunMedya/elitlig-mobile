/**
 * YILIN ÖZETİ — HAREKET KATMANI.
 *
 * Kareler canlıdır: arka plan ışıkları kare süresince kayar, logo filigranı
 * döner, başlıklar kelime kelime düşer, sayılar sayarak gelir. Hepsi SONLU
 * (kare süresi kadar) ve "hareketi azalt" açıkken durur.
 *
 * YAKALAMA MODU (`StillContext`): paylaşım görseli ve "tüm seri video"
 * kareleri çekilirken animasyon beklenmez — her öğe son hâliyle çizilir.
 */

import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { Image, Text, View, type ImageProps, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import Animated, { Easing, FadeInDown, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming, ZoomIn } from "react-native-reanimated";
import Svg, { Circle, Defs, LinearGradient as SvgLinear, Path, RadialGradient, Stop } from "react-native-svg";

import { useReduceMotion } from "@/components/ui";
import type { Unit } from "@/lib/share/canvas";

/** Karenin süresi (oynatıcıyla aynı): arka plan hareketi bu sürede bir kez akar. */
export const SLIDE_MS = 6500;

/** Beyaz, saydam zeminli ElitLig logosu (yıldız + oyuncu + yazı). */
export const LOGO = require("../../assets/images/elitlig-beyaz.png");

/**
 * ZAMANA GÖRE ÇİZİM (yakalama): değer verilirse kare, animasyonun o
 * milisaniyesindeki hâliyle DONUK çizilir — paylaşım görseli ve "tüm seri"
 * videosunun ara görüntüleri uygulamadaki animasyonun gerçek ara kareleridir.
 * null → canlı animasyon. FINAL_MS → son hâl.
 */
export const FINAL_MS = 10_000_000;
export const StillContext = createContext<number | null>(null);

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeOutCubic = (x: number) => 1 - (1 - x) ** 3;
const easeInOutQuad = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);
/** withSpring({damping:12, stiffness:150, mass:0.8}) yaklaşığı. */
const springAt = (x: number) => (x >= 1 ? 1 : 1 - Math.exp(-5.2 * x) * Math.cos(8.5 * x));
/** `ms` anında, `delay` sonra `duration` süren ilerleme (0–1). */
export const progressAt = (ms: number, delay: number, duration: number) => clamp01((ms - delay) / duration);

/**
 * GÖRSEL YÜKLEME TAKİBİ (yakalama): paylaşım karesi ekranda görünmeyen bir
 * kapta yeniden çizilir; fotoğraf/arma/logo yüklenmeden çekilirse görselde
 * boş daire kalır. Kaptaki her görsel ilk çiziminde kendini kaydeder,
 * yüklenince (ya da hata verince) düşer; ekran `idle()` ile hepsini bekler.
 */
export class ImageTracker {
  private pending = 0;
  private waiters: (() => void)[] = [];

  add(): () => void {
    this.pending += 1;
    let done = false;
    return () => {
      if (done) return;
      done = true;
      this.pending -= 1;
      if (this.pending <= 0) this.waiters.splice(0).forEach((w) => w());
    };
  }

  idle(timeoutMs: number): Promise<void> {
    if (this.pending <= 0) return Promise.resolve();
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, timeoutMs);
      this.waiters.push(() => {
        clearTimeout(timer);
        resolve();
      });
    });
  }
}

export const ImageTrackerContext = createContext<ImageTracker | null>(null);

/** Karelerdeki tüm görseller: yakalama kabında yüklenme durumunu bildirir. */
export function SlideImage(props: ImageProps) {
  const tracker = useContext(ImageTrackerContext);
  const [settle] = useState(() => tracker?.add() ?? null);
  const settled = useRef(false);
  const done = () => {
    if (settled.current) return;
    settled.current = true;
    settle?.();
  };
  useEffect(() => done, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Image
      {...props}
      // Android görseli varsayılan 300 ms solarak gösterir; yakalama bu geçişe
      // denk gelirse fotoğraf boş/silik çıkıyordu (açılış karesi). Solma yok.
      fadeDuration={0}
      onLoadEnd={() => {
        done();
        props.onLoadEnd?.();
      }}
      onError={(e) => {
        done();
        props.onError?.(e);
      }}
    />
  );
}

/** null → canlı; sayı → o milisaniyede donuk çizim ("hareketi azalt" → son hâl). */
export function usePhase(): number | null {
  const phase = useContext(StillContext);
  const reduce = useReduceMotion();
  return phase ?? (reduce ? FINAL_MS : null);
}

/** Binlik ayraçlı sayı (Hermes'te toLocaleString'e güvenmeden). */
export function n(value: number | null | undefined): string {
  const v = Math.round(Number(value) || 0);
  return String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ".").replace(/^/, v < 0 ? "-" : "");
}

/** Kademeli giriş: kare açılınca öğeler sırayla belirir. */
export function In({ i = 0, children, style, zoom }: { i?: number; children: React.ReactNode; style?: StyleProp<ViewStyle>; zoom?: boolean }) {
  const ms = usePhase();
  if (ms != null) {
    const p = easeOutCubic(progressAt(ms, 120 + i * 130, zoom ? 560 : 520));
    const frozen: ViewStyle = zoom ? { opacity: p, transform: [{ scale: p }] } : { opacity: p, transform: [{ translateY: -25 * (1 - p) }] };
    return <View style={[style, frozen]}>{children}</View>;
  }
  const entering = zoom ? ZoomIn.delay(120 + i * 130).duration(560) : FadeInDown.delay(120 + i * 130).duration(520);
  return (
    <Animated.View entering={entering} style={style}>
      {children}
    </Animated.View>
  );
}

/** Düşen yazı: kelimeler yukarıdan yaylanarak tek tek iner; "\n" satır kırar. */
export function Drop({ u, text, style, start = 0, center }: { u: Unit; text: string; style: StyleProp<TextStyle>; start?: number; center?: boolean }) {
  let k = 0;
  return (
    <View>
      {text.split("\n").map((line, li) => {
        const words = line.split(" ");
        return (
          <View key={li} style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: center ? "center" : "flex-start" }}>
            {words.map((word, wi) => (
              <DropWord key={wi} u={u} delay={140 + start * 130 + k++ * 70} style={style}>
                {`${word}${wi < words.length - 1 ? " " : ""}`}
              </DropWord>
            ))}
          </View>
        );
      })}
    </View>
  );
}

function DropWord({ u, delay, style, children }: { u: Unit; delay: number; style: StyleProp<TextStyle>; children: string }) {
  const ms = usePhase();
  const still = ms != null;
  const t = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) {
      t.value = 1;
      return;
    }
    t.value = withDelay(delay, withSpring(1, { damping: 12, stiffness: 150, mass: 0.8 }));
  }, [still, t, delay]);
  // u() bir JS kapanışıdır; animasyon iş parçacığında (worklet) çağrılamaz →
  // ölçüler önceden sayıya çevrilir.
  const lift = u(30);
  const anim = useAnimatedStyle(() => ({
    opacity: Math.min(1, t.value * 1.6),
    transform: [{ translateY: -lift * (1 - t.value) }, { rotate: `${-6 * (1 - t.value)}deg` }],
  }));
  if (ms != null) {
    const v = springAt(progressAt(ms, delay, 700));
    return (
      <View style={{ opacity: Math.min(1, v * 1.6), transform: [{ translateY: -lift * (1 - v) }, { rotate: `${-6 * (1 - v)}deg` }] }}>
        <Text style={style}>{children}</Text>
      </View>
    );
  }
  return (
    <Animated.View style={anim}>
      <Text style={style}>{children}</Text>
    </Animated.View>
  );
}

/** Sayaç: rakam 0'dan hedefe ~1 sn'de sayar; biçimi korur ("%63", "8.1", "2.480"). */
export function useCountUp(target: string, delay = 260): string {
  const ms = usePhase();
  const still = ms != null;
  const match = /^(\D*)([\d.]+)(\D*)$/.exec(target);
  const [shown, setShown] = useState(() => (match && !still ? target.replace(/\d/g, "0") : target));
  useEffect(() => {
    if (!match || still) {
      setShown(target);
      return;
    }
    const [, pre, body, post] = match;
    const decimals = /^\d+\.\d$/.test(body) ? 1 : 0; // "8.1" reyting; "2.480" binlik
    const end = decimals ? Number(body) : Number(body.replace(/\./g, ""));
    let raf = 0;
    const began = Date.now() + delay;
    const step = () => {
      const p = Math.min(1, Math.max(0, (Date.now() - began) / 1000));
      const v = end * (1 - (1 - p) ** 3);
      setShown(`${pre}${decimals ? v.toFixed(1) : n(v)}${post}`);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, still]);
  if (ms != null && match && ms < FINAL_MS) {
    const [, pre, body, post] = match;
    const decimals = /^\d+\.\d$/.test(body) ? 1 : 0;
    const end = decimals ? Number(body) : Number(body.replace(/\./g, ""));
    const v = end * easeOutCubic(progressAt(ms, delay, 1000));
    return `${pre}${decimals ? v.toFixed(1) : n(v)}${post}`;
  }
  return shown;
}

/** 0 → 1 ilerleme (grafik çizimi için): kare açılınca `duration`'da dolar. */
export function useGrow(delay = 300, duration = 1100) {
  const still = usePhase() != null;
  const t = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) {
      t.value = 1;
      return;
    }
    t.value = withDelay(delay, withTiming(1, { duration, easing: Easing.out(Easing.cubic) }));
  }, [still, t, delay, duration]);
  return t;
}

/** Süzülen ışık lekesi: kare süresince bir kez kayar ve büyür. */
export function Blob({ u, color, opacity, x, y, size, dx, dy, delay = 0 }: { u: Unit; color: string; opacity: number; x: number; y: number; size: number; dx: number; dy: number; delay?: number }) {
  const ms = usePhase();
  const still = ms != null;
  const t = useSharedValue(still ? 0.5 : 0);
  useEffect(() => {
    if (still) return;
    t.value = withTiming(1, { duration: SLIDE_MS + 2000 + delay, easing: Easing.inOut(Easing.quad) });
  }, [still, t, delay]);
  const DX = u(dx);
  const DY = u(dy);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: DX * t.value }, { translateY: DY * t.value }, { scale: 1 + 0.18 * t.value }],
  }));
  const id = `b${Math.round(x)}x${Math.round(y)}`;
  const tf = ms != null ? easeInOutQuad(progressAt(Math.min(ms, SLIDE_MS * 0.6), 0, SLIDE_MS + 2000 + delay)) : 0;
  const frozen: ViewStyle | null = ms != null ? { transform: [{ translateX: DX * tf }, { translateY: DY * tf }, { scale: 1 + 0.18 * tf }] } : null;
  return (
    <Animated.View pointerEvents="none" style={[{ position: "absolute", left: u(x - size / 2), top: u(y - size / 2), width: u(size), height: u(size) }, frozen ?? style]}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={opacity} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx="50%" cy="50%" r="50%" fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

/**
 * Logonun karedeki rolü — her karede logo VAR, yalnız yeri değişir:
 *   corner  künyede küçük imza (tüm karelerde zaten var)
 *   giant   arka planda dev, eğik, çok soluk filigran; yavaşça döner
 *   edge    sağ kenardan taşan, tonla boyanmış yarım logo; kayarak girer
 *   low     alt köşede yarım görünen dev logo (kapanış, takım kareleri)
 */
export type MarkKind = "corner" | "giant" | "edge" | "low";

export function Watermark({ u, kind, tint }: { u: Unit; kind: MarkKind; tint: string }) {
  const ms = usePhase();
  const still = ms != null;
  const t = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) return;
    t.value = withTiming(1, { duration: SLIDE_MS + 1500, easing: Easing.out(Easing.cubic) });
  }, [still, t]);
  const giant = useAnimatedStyle(() => ({ transform: [{ rotate: `${-14 + 8 * t.value}deg` }, { scale: 1.04 - 0.06 * t.value }] }));
  const slide = u(60);
  const rise = u(40);
  const edge = useAnimatedStyle(() => ({ transform: [{ translateX: slide * (1 - t.value) }, { rotate: `${10 - 6 * t.value}deg` }], opacity: 0.04 + 0.1 * Math.min(1, t.value * 3) }));
  const low = useAnimatedStyle(() => ({ transform: [{ translateY: rise * (1 - t.value) }, { rotate: `${-8 + 4 * t.value}deg` }] }));
  if (kind === "corner") return null;
  const box =
    kind === "giant"
      ? { left: -u(110), top: u(120), width: u(560), height: u(560), opacity: 0.07 }
      : kind === "edge"
        ? { right: -u(150), bottom: u(60), width: u(330), height: u(330) }
        : { left: -u(70), bottom: -u(150), width: u(420), height: u(420), opacity: 0.08 };
  return (
    <Animated.View pointerEvents="none" style={[{ position: "absolute" }, box, ms != null ? frozenMark(kind, easeOutCubic(progressAt(Math.min(ms, SLIDE_MS * 0.6), 0, SLIDE_MS + 1500)), slide, rise) : kind === "giant" ? giant : kind === "edge" ? edge : low]}>
      <SlideImage source={LOGO} style={{ width: "100%", height: "100%", tintColor: kind === "edge" ? tint : undefined }} resizeMode="contain" />
    </Animated.View>
  );
}

function frozenMark(kind: MarkKind, tv: number, slide: number, rise: number): ViewStyle {
  if (kind === "giant") return { transform: [{ rotate: `${-14 + 8 * tv}deg` }, { scale: 1.04 - 0.06 * tv }] };
  if (kind === "edge") return { transform: [{ translateX: slide * (1 - tv) }, { rotate: `${10 - 6 * tv}deg` }], opacity: 0.04 + 0.1 * Math.min(1, tv * 3) };
  return { transform: [{ translateY: rise * (1 - tv) }, { rotate: `${-8 + 4 * tv}deg` }] };
}

/**
 * HOLOGRAFİK KURDELE — karenin tepesinden geçen, renk geçişli dalgalı ışık.
 * Kare süresince bir kez akar (kayar, kıvrılır, büyür); döngü yok.
 * Renkler donmuş koyu paletin ton çiftlerinden gelir.
 */
export function Ribbon({ u, colors, flip }: { u: Unit; colors: readonly string[]; flip?: boolean }) {
  const ms = usePhase();
  const still = ms != null;
  const t = useSharedValue(still ? 0.5 : 0);
  useEffect(() => {
    if (still) return;
    t.value = withTiming(1, { duration: SLIDE_MS + 1500, easing: Easing.inOut(Easing.quad) });
  }, [still, t]);
  const X0 = u(-60) * (flip ? -1 : 1);
  const XD = u(90) * (flip ? -1 : 1);
  const Y0 = u(-6);
  const YD = u(10);
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: X0 + XD * t.value },
      { translateY: Y0 + YD * t.value },
      { rotate: `${(flip ? 1 : -1) * (14 - 6 * t.value)}deg` },
      { scaleY: 0.92 + 0.12 * t.value },
    ],
  }));
  const id = flip ? "rbf" : "rb";
  const W = 560;
  const band = (y: number, amp: number, h: number) =>
    `M -40 ${y} C 90 ${y - amp}, 190 ${y + amp}, 300 ${y} S 480 ${y - amp}, ${W} ${y} L ${W} ${y + h} C 480 ${y + h - amp}, 400 ${y + h + amp}, 300 ${y + h} S 90 ${y + h + amp}, -40 ${y + h} Z`;
  return (
    <Animated.View pointerEvents="none" style={[{ position: "absolute", left: flip ? -u(140) : -u(80), top: -u(118), width: u(W), height: u(220), opacity: 0.85 }, ms != null ? frozenRibbon(easeInOutQuad(progressAt(Math.min(ms, SLIDE_MS * 0.6), 0, SLIDE_MS + 1500)), X0, XD, Y0, YD, Boolean(flip)) : style]}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${W} 260`} preserveAspectRatio="none">
        <Defs>
          <SvgLinear id={id} x1="0" y1="0" x2="1" y2="0.3">
            {colors.map((c, i) => (
              <Stop key={i} offset={String(i / Math.max(1, colors.length - 1))} stopColor={c} />
            ))}
          </SvgLinear>
        </Defs>
        <Path d={band(70, 46, 70)} fill={`url(#${id})`} opacity={0.32} />
        <Path d={band(96, 38, 34)} fill={`url(#${id})`} opacity={0.6} />
        <Path d={band(110, 30, 10)} fill={`url(#${id})`} opacity={0.95} />
        <Path d={band(150, 52, 22)} fill={`url(#${id})`} opacity={0.35} />
      </Svg>
    </Animated.View>
  );
}

function frozenRibbon(tv: number, X0: number, XD: number, Y0: number, YD: number, flip: boolean): ViewStyle {
  return { transform: [{ translateX: X0 + XD * tv }, { translateY: Y0 + YD * tv }, { rotate: `${(flip ? 1 : -1) * (14 - 6 * tv)}deg` }, { scaleY: 0.92 + 0.12 * tv }] };
}
