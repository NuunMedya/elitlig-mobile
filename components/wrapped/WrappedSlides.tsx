/**
 * YILIN ÖZETİ SLAYTLARI — "ElitLig 2026" hikâye serisinin kareleri.
 *
 * Her kare 9:16 bir TUVALDİR (360 × 640 tasarım birimi, bkz. lib/share/canvas):
 * ekranda hangi genişlikte çizilirse çizilsin oranlar aynı kalır ve
 * "Paylaş" tam o kareyi 1080 × 1920 PNG olarak dışa aktarır. Kontroller
 * (ilerleme çubuğu, kapat, paylaş) karenin DIŞINDA, ekran katmanındadır;
 * paylaşılan görselde arayüz kalıntısı olmaz.
 *
 * RENK: paylaşılan görsel telefonun açık/koyu temasına göre değişmemeli; bu
 * yüzden kareler DONMUŞ `dark` paletten boyanır (yeni renk icat edilmez).
 * Her karenin bir "tonu" vardır (mor, camgöbeği, pembe, altın, nane) —
 * ardışık kareler farklı ışıkla açılır, seri bir müzik listesi gibi akar.
 *
 * VERİ: yalnız sunucunun döndürdüğü gerçek sayılar; boş blok → kare yok.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { useVideoPlayer, VideoView } from "expo-video";
import React, { useEffect, useState } from "react";
import { Image, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import Animated, { Easing, FadeInDown, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming, ZoomIn } from "react-native-reanimated";
import Svg, { Circle, Defs, LinearGradient as SvgLinear, RadialGradient, Stop, Text as SvgText } from "react-native-svg";

import { useReduceMotion, withAlpha } from "@/components/ui";
import { mediaUrl } from "@/lib/format";
import { font, unitFor, type Unit } from "@/lib/share/canvas";
import type { WrappedClip, WrappedPersonaKey, YearWrapped } from "@/lib/api/wrapped";
import { dark as P, upperTR } from "@/theme";

/* ───────────────────────── Tonlar ───────────────────────── */

type ToneKey = "violet" | "cyan" | "pink" | "gold" | "mint";

const TONES: Record<ToneKey, { a: string; b: string; ink: string }> = {
  violet: { a: P.tileTones.violet[0], b: P.tileTones.violet[1], ink: P.tileTones.violet[0] },
  cyan: { a: P.tileTones.cyan[0], b: P.tileTones.cyan[1], ink: P.tileTones.cyan[0] },
  pink: { a: P.tileTones.pink[0], b: P.tileTones.pink[1], ink: P.tileTones.pink[0] },
  gold: { a: P.tileTones.gold[0], b: P.tileTones.gold[1], ink: P.tileTones.gold[0] },
  mint: { a: P.tileTones.mint[0], b: P.tileTones.mint[1], ink: P.tileTones.mint[0] },
};

const INK_DEEP = P.gradientInk[1];
const INK = P.gradientInk[0];

/* ───────────────────────── Yardımcılar ───────────────────────── */

const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const MONTH_INITIALS = ["O", "Ş", "M", "N", "M", "H", "T", "A", "E", "E", "K", "A"];

const ARENA_GAMES: Record<string, string> = {
  seri: "Seri",
  sektir: "Sektir",
  kimbu: "Kim Bu?",
  slalom: "Slalom",
  gunun: "Günün Testi",
  penalti: "Penaltı",
  tahmin: "Tahmin",
  savunma: "Savunma",
  kadro: "Kadro",
};

const PERSONA_ICONS: Record<WrappedPersonaKey, keyof typeof Ionicons.glyphMap> = {
  finisher: "football",
  playmaker: "git-network",
  wall: "shield",
  mvp: "star",
  winner: "trophy",
  marathon: "infinite",
  teamPlayer: "people",
  oracle: "eye",
  predictor: "analytics",
  gamer: "game-controller",
  loyal: "heart",
  newcomer: "sparkles",
};

/** Binlik ayraçlı sayı (Hermes'te toLocaleString'e güvenmeden). */
export function n(value: number | null | undefined): string {
  const v = Math.round(Number(value) || 0);
  return String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ".").replace(/^/, v < 0 ? "-" : "");
}

function dateTR(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[(m || 1) - 1]} ${y}`;
}

/* ───────────────────────── Kare iskeleti ───────────────────────── */

/** Beyaz, saydam zeminli ElitLig logosu (yıldız + oyuncu + yazı). */
const LOGO = require("../../assets/images/elitlig-beyaz.png");

/** Karenin süresi (oynatıcıyla aynı): arka plan hareketi bu sürede bir kez akar, döngü yok. */
export const SLIDE_MS = 7000;

/**
 * Logonun karedeki rolü — her karede logo VAR, yalnız yeri değişir:
 *   corner  künyede küçük imza (tüm karelerde zaten var)
 *   giant   arka planda dev, eğik, çok soluk filigran; yavaşça döner
 *   edge    sağ kenardan taşan yarım logo; kayarak girer
 *   halo    merkezde, ışık halkasıyla (açılış)
 */
type MarkKind = "corner" | "giant" | "edge" | "halo";

interface FrameProps {
  u: Unit;
  tone: ToneKey;
  year: number;
  /** Kare numarası "03 / 11" künyesi için. */
  index: number;
  total: number;
  children: React.ReactNode;
  /** Işık lekelerinin yerleşimi — kareler arası çeşitlilik. */
  glow?: "top" | "bottom" | "split";
  mark?: MarkKind;
  /** Kare tam ekran bir medya (video/foto) taşıyorsa zemini o çizer. */
  media?: React.ReactNode;
}

/** Süzülen ışık lekesi: kare süresince bir kez kayar ve büyür (sonlu animasyon). */
function Blob({ u, color, opacity, x, y, size, dx, dy, delay = 0 }: { u: Unit; color: string; opacity: number; x: number; y: number; size: number; dx: number; dy: number; delay?: number }) {
  const still = useReduceMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    t.value = withTiming(1, { duration: SLIDE_MS + 2000 + delay, easing: Easing.inOut(Easing.quad) });
  }, [still, t, delay]);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: u(dx) * t.value }, { translateY: u(dy) * t.value }, { scale: 1 + 0.18 * t.value }],
  }));
  const id = `b${Math.round(x)}${Math.round(y)}`;
  return (
    <Animated.View pointerEvents="none" style={[{ position: "absolute", left: u(x - size / 2), top: u(y - size / 2), width: u(size), height: u(size) }, style]}>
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

/** Arka plan logosu: dev filigran / kenardan taşan yarım logo / halkalı merkez. */
function Watermark({ u, kind, tone }: { u: Unit; kind: MarkKind; tone: ToneKey }) {
  const still = useReduceMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    t.value = withTiming(1, { duration: SLIDE_MS + 1500, easing: Easing.out(Easing.cubic) });
  }, [still, t]);
  const giant = useAnimatedStyle(() => ({ transform: [{ rotate: `${-14 + 8 * t.value}deg` }, { scale: 1.04 - 0.06 * t.value }] }));
  const edge = useAnimatedStyle(() => ({ transform: [{ translateX: u(60) * (1 - t.value) }, { rotate: `${10 - 6 * t.value}deg` }], opacity: 0.04 + 0.1 * Math.min(1, t.value * 3) }));
  if (kind === "corner") return null;
  if (kind === "giant") {
    return (
      <Animated.View pointerEvents="none" style={[{ position: "absolute", left: -u(110), top: u(120), width: u(560), height: u(560), opacity: 0.07 }, giant]}>
        <Image source={LOGO} style={{ width: "100%", height: "100%" }} resizeMode="contain" />
      </Animated.View>
    );
  }
  if (kind === "edge") {
    return (
      <Animated.View pointerEvents="none" style={[{ position: "absolute", right: -u(150), bottom: u(60), width: u(330), height: u(330) }, edge]}>
        <Image source={LOGO} style={{ width: "100%", height: "100%", tintColor: TONES[tone].a }} resizeMode="contain" />
      </Animated.View>
    );
  }
  return null;
}

function Frame({ u, tone, year, index, total, children, glow = "top", mark = "corner", media }: FrameProps) {
  const t = TONES[tone];
  // Lekeler tuval biriminde (360 × 640): konum, boy ve kayma yönü.
  const spots =
    glow === "top"
      ? [{ x: 300, y: 80, size: 520, c: t.a, o: 0.5, dx: -70, dy: 60 }, { x: 0, y: 470, size: 400, c: t.b, o: 0.38, dx: 60, dy: -50 }]
      : glow === "bottom"
        ? [{ x: 40, y: 580, size: 520, c: t.a, o: 0.48, dx: 70, dy: -70 }, { x: 360, y: 190, size: 380, c: t.b, o: 0.34, dx: -60, dy: 50 }]
        : [{ x: 0, y: 0, size: 460, c: t.a, o: 0.44, dx: 80, dy: 70 }, { x: 360, y: 640, size: 500, c: t.b, o: 0.5, dx: -70, dy: -80 }];
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: INK_DEEP, overflow: "hidden" }]}>
      <LinearGradient colors={[INK, INK_DEEP]} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
      {media}
      {!media ? spots.map((s, i) => <Blob key={i} u={u} color={s.c} opacity={s.o} x={s.x} y={s.y} size={s.size} dx={s.dx} dy={s.dy} delay={i * 600} />) : null}
      {!media ? <Watermark u={u} kind={mark} tone={tone} /> : null}
      {/* Künye: logo sol üst (her karede), yıl + kare sırası sağ üst; Instagram'ın üst payında. */}
      <View style={[styles.mast, { top: u(12), left: u(20), right: u(22), alignItems: "center" }]}>
        <View style={[styles.row, { alignItems: "center", gap: u(6) }]}>
          <Image source={LOGO} style={{ width: u(30), height: u(30) }} resizeMode="contain" accessibilityLabel="ElitLig" />
        </View>
        <Text style={[font(u, "label"), { color: P.onDarkMuted }]}>{`${year} · ${String(index + 1).padStart(2, "0")}/${String(total).padStart(2, "0")}`}</Text>
      </View>
      <View style={{ flex: 1, paddingTop: u(58), paddingBottom: u(44), paddingHorizontal: u(22) }}>{children}</View>
      <View style={[styles.foot, { bottom: u(14), flexDirection: "row", alignItems: "center", gap: u(5) }]}>
        <Image source={LOGO} style={{ width: u(14), height: u(14), opacity: 0.8 }} resizeMode="contain" />
        <Text style={[font(u, "label"), { color: P.onDarkMuted }]}>elitlig.com</Text>
      </View>
    </View>
  );
}

/**
 * Düşen yazı: kelimeler yukarıdan yaylanarak tek tek iner. Satır kırılması
 * korunur ("\n"), kelimeler satır içinde sarılır.
 */
function Drop({ u, text, style, start = 0, center }: { u: Unit; text: string; style: StyleProp<TextStyle>; start?: number; center?: boolean }) {
  let k = 0;
  return (
    <View>
      {text.split("\n").map((line, li) => {
        const words = line.split(" ");
        return (
          <View key={li} style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: center ? "center" : "flex-start" }}>
            {words.map((word, wi) => (
              <DropWord key={wi} u={u} delay={140 + start * 140 + (k++) * 75} style={style}>
                {`${word}${wi < words.length - 1 ? " " : ""}`}
              </DropWord>
            ))}
          </View>
        );
      })}
    </View>
  );
}

/** Tek kelime: yukarıdan yaylanarak iner (yerleşimi bozmayan dönüşüm animasyonu). */
function DropWord({ u, delay, style, children }: { u: Unit; delay: number; style: StyleProp<TextStyle>; children: string }) {
  const still = useReduceMotion();
  const t = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) return;
    t.value = withDelay(delay, withSpring(1, { damping: 12, stiffness: 150, mass: 0.8 }));
  }, [still, t, delay]);
  const anim = useAnimatedStyle(() => ({
    opacity: Math.min(1, t.value * 1.6),
    transform: [{ translateY: -u(30) * (1 - t.value) }, { rotate: `${-6 * (1 - t.value)}deg` }],
  }));
  return (
    <Animated.View style={anim}>
      <Text style={style}>{children}</Text>
    </Animated.View>
  );
}

/** Sayaç: rakam 0'dan hedefe ~1 sn'de sayar (biçimi korur: "%63", "8.1", "2.480"). */
function useCountUp(target: string, delay = 260): string {
  const still = useReduceMotion();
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
      const eased = 1 - (1 - p) ** 3;
      const v = end * eased;
      setShown(`${pre}${decimals ? v.toFixed(1) : n(v)}${post}`);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, still]);
  return shown;
}

/** Kademeli giriş: kare açılınca öğeler sırayla belirir. */
function In({ i = 0, children, style, zoom }: { i?: number; children: React.ReactNode; style?: StyleProp<ViewStyle>; zoom?: boolean }) {
  const entering = zoom ? ZoomIn.delay(120 + i * 140).duration(520) : FadeInDown.delay(120 + i * 140).duration(520);
  return (
    <Animated.View entering={entering} style={style}>
      {children}
    </Animated.View>
  );
}

function Kicker({ u, children, color }: { u: Unit; children: string; color: string }) {
  return (
    <View style={[styles.row, { gap: u(8), marginBottom: u(10) }]}>
      <View style={{ width: u(18), height: u(3), borderRadius: u(2), backgroundColor: color }} />
      <Text style={[font(u, "label", 1.15), { color }]}>{upperTR(children)}</Text>
    </View>
  );
}

function Mega({ u, children, color = P.onDark, scale = 1 }: { u: Unit; children: string; color?: string; scale?: number }) {
  const shown = useCountUp(children);
  return (
    <Text style={[font(u, "mega", scale), { color }]} numberOfLines={1} adjustsFontSizeToFit>
      {shown}
    </Text>
  );
}

function Title({ u, children, scale = 1, color = P.onDark, style, start }: { u: Unit; children: React.ReactNode; scale?: number; color?: string; style?: TextStyle; start?: number }) {
  const textStyle = [font(u, "title", scale), { color, fontFamily: font(u, "hero").fontFamily }, style];
  if (typeof children === "string") return <Drop u={u} text={children} style={textStyle} start={start} center={style?.textAlign === "center"} />;
  return <Text style={textStyle}>{children}</Text>;
}

function Body({ u, children, style }: { u: Unit; children: React.ReactNode; style?: TextStyle }) {
  return <Text style={[font(u, "body", 1.25), { color: P.onDarkMuted }, style]}>{children}</Text>;
}

function Glass({ u, children, style }: { u: Unit; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View
      style={[
        { backgroundColor: withAlpha(P.onDark, 0.07), borderColor: withAlpha(P.onDark, 0.14), borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: u(18), padding: u(14) },
        style,
      ]}
    >
      {children}
    </View>
  );
}

function Stat({ u, value, label, color = P.onDark }: { u: Unit; value: string; label: string; color?: string }) {
  const shown = useCountUp(value, 700);
  return (
    <View style={{ flex: 1 }}>
      <Text style={[font(u, "score", 0.42), { color }]} numberOfLines={1} adjustsFontSizeToFit>
        {shown}
      </Text>
      <Text style={[font(u, "label"), { color: P.onDarkMuted, marginTop: u(4) }]} numberOfLines={1}>
        {upperTR(label)}
      </Text>
    </View>
  );
}

function Pill({ u, children, color }: { u: Unit; children: string; color: string }) {
  return (
    <View style={{ paddingHorizontal: u(12), paddingVertical: u(7), borderRadius: u(40), backgroundColor: withAlpha(color, 0.16), borderColor: withAlpha(color, 0.45), borderWidth: 1 }}>
      <Text style={[font(u, "body", 1.1), { color: P.onDark }]} numberOfLines={1}>
        {children}
      </Text>
    </View>
  );
}

/* ───────────────────────── Kareler ───────────────────────── */

export interface SlideDef {
  key: string;
  tone: ToneKey;
  render: (u: Unit, ctx: Ctx) => React.ReactNode;
}

/** `capturing`: paylaşım görseli çekiliyor — video yerine kapak karesi çizilir. */
type Ctx = { index: number; total: number; capturing?: boolean };

export function buildSlides(data: YearWrapped): SlideDef[] {
  const slides: SlideDef[] = [];
  const p = data.player;
  const f = data.fan;
  const Y = data.year;
  const add = (
    key: string,
    tone: ToneKey,
    body: (u: Unit, ctx: Ctx) => React.ReactNode,
    glow?: FrameProps["glow"],
    mark?: MarkKind,
    media?: (u: Unit, ctx: Ctx) => React.ReactNode,
  ) =>
    slides.push({
      key,
      tone,
      render: (u: Unit, ctx: Ctx) => (
        <Frame u={u} tone={tone} year={Y} index={ctx.index} total={ctx.total} glow={glow} mark={mark} media={media?.(u, ctx)}>
          {body(u, ctx)}
        </Frame>
      ),
    });

  /* 1 · AÇILIŞ */
  add("intro", "violet", (u) => (
    <View style={{ flex: 1, justifyContent: "space-between" }}>
      <In i={0}>
        <Kicker u={u} color={TONES.violet.a}>Yılın özeti</Kicker>
      </In>
      <In i={1} zoom style={{ alignItems: "flex-start", marginLeft: -u(6) }}>
        <Svg width={u(330)} height={u(340)}>
          <Defs>
            <SvgLinear id="yr" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={P.tileTones.cyan[0]} />
              <Stop offset="0.55" stopColor={P.tileTones.violet[0]} />
              <Stop offset="1" stopColor={P.tileTones.pink[0]} />
            </SvgLinear>
          </Defs>
          <SvgText x={u(2)} y={u(158)} fontSize={u(196)} fontFamily={font(u, "mega").fontFamily} fill="url(#yr)" letterSpacing={-u(8)}>
            {String(Y).slice(0, 2)}
          </SvgText>
          <SvgText x={u(2)} y={u(330)} fontSize={u(196)} fontFamily={font(u, "mega").fontFamily} fill="none" stroke={P.onDark} strokeWidth={u(2)} letterSpacing={-u(8)}>
            {String(Y).slice(2)}
          </SvgText>
        </Svg>
      </In>
      <View>
        <In i={2} style={{ marginBottom: u(14) }}>
          <PlayerPhoto u={u} name={data.user.name} image={data.user.image} size={58} />
        </In>
        <Title u={u} scale={1.25} start={3}>{`Senin yılındı,\n${data.user.firstName}.`}</Title>
        <In i={5}>
          <Body u={u} style={{ marginTop: u(12) }}>
            {p ? "Sahada ve tribünde geçen 365 günün hikâyesi. Hazırsan başlayalım." : "Tribünde, tahminlerde ve oyunlarda geçen 365 günün hikâyesi."}
          </Body>
        </In>
      </View>
    </View>
  ),
  undefined,
  "giant",
  );

  if (p) {
    /* 2 · SAHADA */
    const maxMonth = Math.max(1, ...p.months.map((m) => m.matches));
    add("pitch", "cyan", (u) => (
      <View style={{ flex: 1 }}>
        <In i={0}>
          <Kicker u={u} color={TONES.cyan.a}>Sahada</Kicker>
        </In>
        <In i={1}>
          <Body u={u}>2026'da tam</Body>
          <Mega u={u} color={TONES.cyan.a}>{n(p.totals.matches)}</Mega>
          <Title u={u}>maça çıktın.</Title>
        </In>
        <In i={2} style={{ flexDirection: "row", flexWrap: "wrap", gap: u(8), marginTop: u(18) }}>
          <Pill u={u} color={TONES.cyan.a}>{`${p.opponents} farklı rakip`}</Pill>
          {p.totals.captain ? <Pill u={u} color={TONES.cyan.a}>{`${p.totals.captain} kez kaptan`}</Pill> : null}
          {p.teams.slice(0, 2).map((team) => (
            <Pill key={team} u={u} color={TONES.cyan.a}>{team}</Pill>
          ))}
        </In>
        <View style={{ flex: 1 }} />
        <In i={3}>
          <Glass u={u}>
            <Text style={[font(u, "label"), { color: P.onDarkMuted, marginBottom: u(10) }]}>AY AY MAÇLARIN</Text>
            <View style={[styles.row, { alignItems: "flex-end", height: u(96), gap: u(5) }]}>
              {p.months.map((m, i) => {
                const best = p.bestMonth?.month === i + 1;
                return (
                  <View key={i} style={{ flex: 1, alignItems: "center", gap: u(6) }}>
                    <View
                      style={{
                        width: "100%",
                        height: Math.max(u(4), (m.matches / maxMonth) * u(74)),
                        borderRadius: u(5),
                        backgroundColor: best ? TONES.cyan.a : withAlpha(P.onDark, m.matches ? 0.32 : 0.1),
                      }}
                    />
                    <Text style={[font(u, "micro"), { color: best ? TONES.cyan.a : P.onDarkMuted }]}>{MONTH_INITIALS[i]}</Text>
                  </View>
                );
              })}
            </View>
          </Glass>
        </In>
      </View>
    ),
    undefined,
    "edge",
    );

    /* 3 · GOLLER */
    if (p.totals.goals + p.totals.assists > 0) {
      const types = [
        { label: "Sağ ayak", value: p.goalTypes.right },
        { label: "Sol ayak", value: p.goalTypes.left },
        { label: "Kafa", value: p.goalTypes.head },
        { label: "Penaltı", value: p.goalTypes.penalty },
        { label: "Frikik", value: p.goalTypes.freeKick },
      ].filter((t) => t.value > 0);
      const maxType = Math.max(1, ...types.map((t) => t.value));
      add(
        "goals",
        "pink",
        (u) => (
          <View style={{ flex: 1 }}>
            <In i={0}>
              <Kicker u={u} color={TONES.pink.a}>Fileler</Kicker>
            </In>
            <In i={1} style={[styles.row, { alignItems: "flex-end", gap: u(10) }]}>
              <Mega u={u} scale={1.25} color={TONES.pink.a}>{n(p.totals.goals)}</Mega>
              <Text style={[font(u, "title", 1.2), { color: P.onDark, marginBottom: u(14) }]}>GOL</Text>
            </In>
            <In i={2} style={[styles.row, { gap: u(8) }]}>
              <Pill u={u} color={TONES.pink.a}>{`+${n(p.totals.assists)} asist`}</Pill>
              <Pill u={u} color={TONES.pink.a}>{`${n(p.totals.goals + p.totals.assists)} skor katkısı`}</Pill>
            </In>
            <View style={{ flex: 1 }} />
            {types.length ? (
              <In i={3}>
                <Glass u={u}>
                  <Text style={[font(u, "label"), { color: P.onDarkMuted, marginBottom: u(12) }]}>GOLLERİNİ NASIL ATTIN</Text>
                  <View style={{ gap: u(11) }}>
                    {types.map((t) => (
                      <View key={t.label} style={[styles.row, { gap: u(10) }]}>
                        <Text style={[font(u, "row", 1.05), { color: P.onDark, width: u(64) }]}>{t.label}</Text>
                        <View style={{ flex: 1, height: u(12), borderRadius: u(6), backgroundColor: withAlpha(P.onDark, 0.08), overflow: "hidden" }}>
                          <LinearGradient
                            colors={[TONES.pink.b, TONES.pink.a]}
                            start={{ x: 0, y: 0.5 }}
                            end={{ x: 1, y: 0.5 }}
                            style={{ width: `${Math.max(6, (t.value / maxType) * 100)}%`, height: "100%", borderRadius: u(6) }}
                          />
                        </View>
                        <Text style={[font(u, "numStrong", 1.1), { color: P.onDark, width: u(24), textAlign: "right" }]}>{t.value}</Text>
                      </View>
                    ))}
                  </View>
                </Glass>
              </In>
            ) : null}
          </View>
        ),
        "bottom",
      );
    }

    /* 3b · GOL KAMERASI — Kasım'da başlayan canlı yayın gol klipleri */
    const clips = (p.clips ?? []).filter((c) => c.url);
    if (clips.length) {
      const main = clips[0];
      add(
        "clip",
        "pink",
        (u) => (
          <View style={{ flex: 1 }}>
            <In i={0}>
              <View style={[styles.row, { alignItems: "center", gap: u(8) }]}>
                <View style={{ width: u(8), height: u(8), borderRadius: u(4), backgroundColor: P.liveOnDark }} />
                <Text style={[font(u, "label", 1.15), { color: P.onDark }]}>GOL KAMERASI</Text>
              </View>
            </In>
            <View style={{ flex: 1 }} />
            <Title u={u} scale={1.2} start={1}>{clips.length > 1 ? `Kamera ${clips.length} golünü\nyakaladı.` : "Kamera o golü\nyakaladı."}</Title>
            <In i={3} style={[styles.row, { gap: u(8), marginTop: u(12), flexWrap: "wrap" }]}>
              {main.minute != null ? <Pill u={u} color={TONES.pink.a}>{`${main.minute}. dakika`}</Pill> : null}
              {main.label ? <Pill u={u} color={TONES.pink.a}>{main.label}</Pill> : null}
            </In>
            {clips.length > 1 ? (
              <In i={4} style={[styles.row, { gap: u(8), marginTop: u(14) }]}>
                {clips.slice(1, 4).map((c) => (
                  <View key={c.id} style={{ width: u(54), height: u(72), borderRadius: u(10), overflow: "hidden", borderWidth: 1, borderColor: withAlpha(P.onDark, 0.3), backgroundColor: withAlpha(P.onDark, 0.08) }}>
                    {c.poster ? <Image source={{ uri: mediaUrl(c.poster) ?? c.poster }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
                    <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}>
                      <Ionicons name="play" size={u(16)} color={P.onDark} />
                    </View>
                  </View>
                ))}
              </In>
            ) : null}
          </View>
        ),
        undefined,
        "corner",
        (u, ctx) => <ClipBackdrop u={u} clip={main} still={Boolean(ctx.capturing)} />,
      );
    }

    /* 4 · EN PARLAK AY + SERİ */
    if (p.bestMonth && p.bestMonth.goals + p.bestMonth.assists > 0) {
      const bm = p.bestMonth;
      const dots = Math.min(p.streak, 12);
      add("month", "gold", (u) => (
        <View style={{ flex: 1 }}>
          <In i={0}>
            <Kicker u={u} color={TONES.gold.a}>En parlak ayın</Kicker>
          </In>
          <In i={1} zoom>
            <Mega u={u} scale={0.78} color={TONES.gold.a}>{upperTR(MONTHS[bm.month - 1])}</Mega>
          </In>
          <In i={2} style={[styles.row, { marginTop: u(14) }]}>
            <Stat u={u} value={n(bm.goals)} label="gol" />
            <Stat u={u} value={n(bm.assists)} label="asist" />
            <Stat u={u} value={n(bm.matches)} label="maç" />
          </In>
          <View style={{ flex: 1 }} />
          {p.streak >= 2 ? (
            <In i={3}>
              <Glass u={u}>
                <Text style={[font(u, "label"), { color: P.onDarkMuted }]}>EN UZUN SERİN</Text>
                <Title u={u} scale={0.9} style={{ marginTop: u(6) }}>
                  {`${p.streak} maç üst üste\ngol ya da asist.`}
                </Title>
                <View style={[styles.row, { gap: u(6), marginTop: u(14), flexWrap: "wrap" }]}>
                  {Array.from({ length: dots }, (_, i) => (
                    <View key={i} style={{ width: u(18), height: u(18), borderRadius: u(9), backgroundColor: TONES.gold.a, alignItems: "center", justifyContent: "center" }}>
                      <Ionicons name="flame" size={u(11)} color={P.medalInk} />
                    </View>
                  ))}
                </View>
              </Glass>
            </In>
          ) : null}
        </View>
      ),
      undefined,
      "giant",
      );
    }

    /* 5 · YILIN MAÇI */
    if (p.bestMatch) {
      const bm = p.bestMatch;
      add(
        "match",
        "violet",
        (u) => (
          <View style={{ flex: 1 }}>
            <In i={0}>
              <Kicker u={u} color={TONES.violet.a}>Yılın maçı</Kicker>
              <Title u={u} scale={1.1}>O akşamı unutmadın.</Title>
              <Body u={u} style={{ marginTop: u(6) }}>{dateTR(bm.date)}</Body>
            </In>
            <View style={{ flex: 1, justifyContent: "center" }}>
              <In i={1} zoom>
                <Glass u={u} style={{ paddingVertical: u(22) }}>
                  <View style={[styles.row, { justifyContent: "space-between", alignItems: "center" }]}>
                    <TeamName u={u} name={bm.home} mine={bm.side === "home"} />
                    <Text style={[font(u, "score", 0.62), { color: P.onDark, flex: 1, textAlign: "center" }]} numberOfLines={1} adjustsFontSizeToFit>
                      {`${bm.homeScore ?? "-"}–${bm.awayScore ?? "-"}`}
                    </Text>
                    <TeamName u={u} name={bm.away} mine={bm.side === "away"} align="right" />
                  </View>
                  {bm.result ? (
                    <View style={{ alignItems: "center", marginTop: u(12) }}>
                      <Pill u={u} color={bm.result === "W" ? P.win : bm.result === "D" ? P.draw : P.loss}>
                        {bm.result === "W" ? "Galibiyet" : bm.result === "D" ? "Beraberlik" : "Mağlubiyet"}
                      </Pill>
                    </View>
                  ) : null}
                </Glass>
              </In>
            </View>
            <In i={2} style={styles.row}>
              <Stat u={u} value={n(bm.goals)} label="gol" color={TONES.violet.a} />
              <Stat u={u} value={n(bm.assists)} label="asist" color={TONES.violet.a} />
              <Stat u={u} value={bm.rating != null ? bm.rating.toFixed(1) : "–"} label="reyting" color={TONES.violet.a} />
            </In>
          </View>
        ),
        "split",
        "edge",
      );
    }

    /* 6 · DENGE */
    const played = p.record.wins + p.record.draws + p.record.losses;
    if (played > 0) {
      add("record", "mint", (u) => (
        <View style={{ flex: 1 }}>
          <In i={0}>
            <Kicker u={u} color={TONES.mint.a}>Skor tabelası</Kicker>
            <Title u={u} scale={1.1}>{p.record.winRate != null && p.record.winRate >= 50 ? "Sahaya çıktığın maçların\nçoğu zaferle bitti." : "Her maç bir ders,\nher hafta yeni bir şans."}</Title>
          </In>
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
            <In i={1} zoom>
              <RecordRing u={u} wins={p.record.wins} draws={p.record.draws} losses={p.record.losses} rate={p.record.winRate} />
            </In>
          </View>
          <In i={2} style={styles.row}>
            <Stat u={u} value={n(p.record.wins)} label="galibiyet" color={P.win} />
            <Stat u={u} value={n(p.record.draws)} label="beraberlik" color={P.draw} />
            <Stat u={u} value={n(p.record.losses)} label="mağlubiyet" color={P.loss} />
          </In>
        </View>
      ),
      undefined,
      "giant",
      );
    }

    /* 7 · ÖDÜLLER */
    const medals = [
      { value: p.awards.motm, label: "Maçın Adamı", icon: "star" as const },
      { value: p.fanVoteWins, label: "Taraftarın favorisi", icon: "heart" as const },
      { value: p.awards.weekly, label: "Haftanın Enleri", icon: "ribbon" as const },
    ].filter((m) => m.value > 0);
    if (medals.length || p.favoriteVictim) {
      add(
        "awards",
        "gold",
        (u) => (
          <View style={{ flex: 1 }}>
            <In i={0}>
              <Kicker u={u} color={TONES.gold.a}>Vitrin</Kicker>
              <Title u={u} scale={1.1}>Alkışlar senin içindi.</Title>
            </In>
            <View style={{ flex: 1, justifyContent: "center", gap: u(10) }}>
              {medals.map((m, i) => (
                <In key={m.label} i={i + 1}>
                  <Glass u={u} style={[styles.row, { gap: u(14), alignItems: "center" }]}>
                    <LinearGradient colors={P.medalGold} start={{ x: 1, y: 0.5 }} end={{ x: 0, y: 0.5 }} style={{ width: u(48), height: u(48), borderRadius: u(24), alignItems: "center", justifyContent: "center" }}>
                      <Ionicons name={m.icon} size={u(24)} color={P.medalInk} />
                    </LinearGradient>
                    <Text style={[font(u, "score", 0.5), { color: P.onDark }]}>{n(m.value)}</Text>
                    <Text style={[font(u, "row", 1.2), { color: P.onDark, flex: 1 }]}>{m.label}</Text>
                  </Glass>
                </In>
              ))}
            </View>
            {p.favoriteVictim ? (
              <In i={medals.length + 1}>
                <Body u={u}>{`${p.favoriteVictim.team} kalecisinin kabusu oldun:`}</Body>
                <Title u={u} color={TONES.gold.a} style={{ marginTop: u(4) }}>
                  {`${p.favoriteVictim.matches} maçta ${p.favoriteVictim.goals} gol.`}
                </Title>
              </In>
            ) : null}
          </View>
        ),
        "bottom",
        "edge",
      );
    }

    /* 8 · SIRALAMA */
    if (p.goalRank && p.goalRank.of >= 10 && p.totals.goals > 0) {
      const gr = p.goalRank;
      const cells = 50;
      const mine = Math.min(cells - 1, Math.floor(((gr.rank - 1) / gr.of) * cells));
      add("rank", "cyan", (u) => (
        <View style={{ flex: 1 }}>
          <In i={0}>
            <Kicker u={u} color={TONES.cyan.a}>Gol krallığı</Kicker>
            <Body u={u}>Liglerindeki golcüler arasında</Body>
          </In>
          <In i={1} zoom>
            <Text style={[font(u, "title", 1.4), { color: P.onDark, marginTop: u(8) }]}>İLK</Text>
            <Mega u={u} scale={1.25} color={TONES.cyan.a}>{`%${gr.topPercent}`}</Mega>
          </In>
          <In i={2}>
            <Title u={u}>{`${n(gr.of)} oyuncu arasında ${gr.rank}. sıradasın.`}</Title>
          </In>
          <View style={{ flex: 1 }} />
          <In i={3}>
            <View style={[styles.row, { flexWrap: "wrap", gap: u(6) }]}>
              {Array.from({ length: cells }, (_, i) => (
                <View
                  key={i}
                  style={{
                    width: u(25.5),
                    height: u(25.5),
                    borderRadius: u(13),
                    backgroundColor: i === mine ? TONES.cyan.a : withAlpha(P.onDark, i < mine ? 0.32 : 0.1),
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {i === mine ? <Ionicons name="person" size={u(13)} color={INK_DEEP} /> : null}
                </View>
              ))}
            </View>
          </In>
        </View>
      ));
    }
  }

  /* 9 · TAHMİN LİGİ */
  if (f.predictions) {
    const pr = f.predictions;
    add("predict", "pink", (u) => (
      <View style={{ flex: 1 }}>
        <In i={0}>
          <Kicker u={u} color={TONES.pink.a}>Tahmin Ligi</Kicker>
          <Body u={u}>Maçlardan önce tam</Body>
          <Mega u={u} color={TONES.pink.a}>{n(pr.count)}</Mega>
          <Title u={u}>skor tahmini yaptın.</Title>
        </In>
        <View style={{ flex: 1 }} />
        <In i={1}>
          <Glass u={u}>
            <View style={styles.row}>
              <Stat u={u} value={pr.accuracy != null ? `%${pr.accuracy}` : "–"} label="isabet" color={TONES.pink.a} />
              <Stat u={u} value={n(pr.exact)} label="tam skor" />
              <Stat u={u} value={n(pr.points)} label="puan" />
            </View>
          </Glass>
        </In>
        {pr.exact > 0 ? (
          <In i={2}>
            <Body u={u} style={{ marginTop: u(14) }}>
              {`${pr.exact} maçın skorunu maç başlamadan bildin.${pr.scorerHits ? ` ${pr.scorerHits} kez de golü kimin atacağını.` : ""}`}
            </Body>
          </In>
        ) : null}
      </View>
    ),
    undefined,
    "giant",
    );
  }

  /* 10 · TRİBÜN (takip, taraftar oyu, arena) */
  if (f.follows.teamCount || f.follows.matches || f.fanVotes || f.arena) {
    add(
      "stands",
      "mint",
      (u) => (
        <View style={{ flex: 1 }}>
          <In i={0}>
            <Kicker u={u} color={TONES.mint.a}>Tribünde</Kicker>
            <Title u={u} scale={1.1}>{f.follows.teamCount ? "Kalbin hep\nbu formalar için attı." : "Maç günleri\nsenin günlerindi."}</Title>
          </In>
          {f.follows.teams.length ? (
            <In i={1} style={{ gap: u(8), marginTop: u(18) }}>
              {f.follows.teams.slice(0, 3).map((team, i) => (
                <View key={team.id} style={[styles.row, { gap: u(12), alignItems: "center" }]}>
                  <Text style={[font(u, "numStrong", 1.2), { color: TONES.mint.a, width: u(22) }]}>{`0${i + 1}`}</Text>
                  <Text style={[font(u, "hero", 0.85), { color: P.onDark, flex: 1 }]} numberOfLines={1}>
                    {team.name}
                  </Text>
                </View>
              ))}
            </In>
          ) : null}
          <View style={{ flex: 1 }} />
          <In i={2} style={{ gap: u(10) }}>
            <Glass u={u}>
              <View style={styles.row}>
                <Stat u={u} value={n(f.follows.matches)} label="maç takibi" color={TONES.mint.a} />
                <Stat u={u} value={n(f.fanVotes)} label="taraftar oyu" />
              </View>
            </Glass>
            {f.arena ? (
              <Glass u={u} style={[styles.row, { alignItems: "center", gap: u(12) }]}>
                <View style={{ width: u(44), height: u(44), borderRadius: u(14), backgroundColor: withAlpha(TONES.mint.a, 0.18), alignItems: "center", justifyContent: "center" }}>
                  <Ionicons name="game-controller" size={u(22)} color={TONES.mint.a} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[font(u, "row", 1.15), { color: P.onDark }]}>{`${n(f.arena.plays)} arena oyunu`}</Text>
                  <Text style={[font(u, "body"), { color: P.onDarkMuted, marginTop: u(2) }]}>
                    {`Favorin ${ARENA_GAMES[f.arena.favorite] ?? f.arena.favorite} · rekor ${n(f.arena.favoriteBest)}`}
                  </Text>
                </View>
              </Glass>
            ) : null}
          </In>
        </View>
      ),
      "split",
      "edge",
    );
  }

  /* 11 · KİŞİLİK */
  add("persona", "violet", (u) => (
    <View style={{ flex: 1, justifyContent: "space-between" }}>
      <In i={0}>
        <Kicker u={u} color={TONES.violet.a}>{`${Y} tipin`}</Kicker>
      </In>
      <View style={{ alignItems: "center" }}>
        <In i={1} zoom>
          <View style={{ width: u(170), height: u(170), alignItems: "center", justifyContent: "center" }}>
            <Svg width={u(170)} height={u(170)} style={StyleSheet.absoluteFill}>
              <Defs>
                <SvgLinear id="ring" x1="0" y1="0" x2="1" y2="1">
                  <Stop offset="0" stopColor={P.tileTones.cyan[0]} />
                  <Stop offset="1" stopColor={P.tileTones.pink[0]} />
                </SvgLinear>
              </Defs>
              <Circle cx={u(85)} cy={u(85)} r={u(80)} stroke="url(#ring)" strokeWidth={u(5)} fill={withAlpha(P.onDark, 0.06)} />
              <Circle cx={u(85)} cy={u(85)} r={u(64)} stroke={withAlpha(P.onDark, 0.16)} strokeWidth={1} fill="none" strokeDasharray={`${u(3)} ${u(6)}`} />
            </Svg>
            <Ionicons name={PERSONA_ICONS[data.persona.key]} size={u(64)} color={P.onDark} />
          </View>
        </In>
        <In i={2} style={{ alignItems: "center", marginTop: u(22) }}>
          <Text style={[font(u, "poster", data.persona.title.length > 10 ? 0.72 : 0.9), { color: P.onDark, textAlign: "center" }]} numberOfLines={1} adjustsFontSizeToFit>
            {upperTR(data.persona.title)}
          </Text>
        </In>
      </View>
      <In i={3}>
        <Title u={u} scale={0.82} style={{ textAlign: "center" }}>
          {data.persona.line}
        </Title>
      </In>
    </View>
  ),
  undefined,
  "giant",
  );

  /* 12 · KAPANIŞ KARTI */
  add(
    "final",
    "pink",
    (u) => {
      const cells: { value: string; label: string }[] = p
        ? [
            { value: n(p.totals.matches), label: "maç" },
            { value: n(p.totals.goals), label: "gol" },
            { value: n(p.totals.assists), label: "asist" },
            { value: p.totals.rating != null ? p.totals.rating.toFixed(1) : "–", label: "reyting" },
            { value: p.record.winRate != null ? `%${p.record.winRate}` : "–", label: "galibiyet" },
            { value: n(p.awards.motm), label: "maçın adamı" },
          ]
        : [
            { value: n(f.predictions?.count ?? 0), label: "tahmin" },
            { value: f.predictions?.accuracy != null ? `%${f.predictions.accuracy}` : "–", label: "isabet" },
            { value: n(f.follows.matches), label: "maç takibi" },
            { value: n(f.fanVotes), label: "taraftar oyu" },
            { value: n(f.arena?.plays ?? 0), label: "arena oyunu" },
            { value: n(f.follows.teamCount), label: "takım" },
          ];
      return (
        <View style={{ flex: 1 }}>
          <In i={0}>
            <Kicker u={u} color={TONES.pink.a}>{`Benim ${Y}'üm`}</Kicker>
          </In>
          <In i={1} zoom style={{ flex: 1 }}>
            <View style={{ flex: 1, borderRadius: u(24), overflow: "hidden", borderWidth: 1, borderColor: withAlpha(P.onDark, 0.16) }}>
              <LinearGradient colors={[withAlpha(TONES.violet.b, 0.55), withAlpha(TONES.pink.b, 0.35)]} start={{ x: 1, y: 0.5 }} end={{ x: 0, y: 0.5 }} style={StyleSheet.absoluteFill} />
              <Image source={LOGO} style={{ position: "absolute", right: -u(40), top: -u(30), width: u(220), height: u(220), opacity: 0.12 }} resizeMode="contain" />
              <View style={{ padding: u(20), flex: 1 }}>
                <View style={[styles.row, { justifyContent: "space-between", alignItems: "flex-start", marginBottom: u(14) }]}>
                  <PlayerPhoto u={u} name={data.user.name} image={data.user.image} size={64} />
                  <Image source={LOGO} style={{ width: u(44), height: u(44) }} resizeMode="contain" />
                </View>
                <Text style={[font(u, "label"), { color: P.onDarkMuted }]}>{upperTR(p?.position ?? "ElitLig üyesi")}</Text>
                <Text style={[font(u, "hero", data.user.name.length > 14 ? 1.05 : 1.3), { color: P.onDark, marginTop: u(6) }]} numberOfLines={2}>
                  {data.user.name}
                </Text>
                <View style={[styles.row, { gap: u(8), marginTop: u(10), alignItems: "center" }]}>
                  <Ionicons name={PERSONA_ICONS[data.persona.key]} size={u(16)} color={TONES.pink.a} />
                  <Text style={[font(u, "row", 1.15), { color: TONES.pink.a }]}>{data.persona.title}</Text>
                </View>
                <View style={{ flex: 1 }} />
                <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: u(18) }}>
                  {cells.map((c) => (
                    <View key={c.label} style={{ width: "33.33%" }}>
                      <Text style={[font(u, "score", 0.44), { color: P.onDark }]} numberOfLines={1} adjustsFontSizeToFit>
                        {c.value}
                      </Text>
                      <Text style={[font(u, "label"), { color: P.onDarkMuted, marginTop: u(3) }]} numberOfLines={1}>
                        {upperTR(c.label)}
                      </Text>
                    </View>
                  ))}
                </View>
                <View style={{ height: 1, backgroundColor: withAlpha(P.onDark, 0.16), marginVertical: u(16) }} />
                <Text style={[font(u, "title", 0.9), { color: P.onDark }]}>{`#ElitLig${Y}`}</Text>
                <Text style={[font(u, "body"), { color: P.onDarkMuted, marginTop: u(4) }]}>Kendi yılını ElitLig uygulamasında gör</Text>
              </View>
            </View>
          </In>
        </View>
      );
    },
    "split",
    "giant",
  );

  return slides;
}

/* ───────────────────────── Parçalar ───────────────────────── */

function TeamName({ u, name, mine, align = "left" }: { u: Unit; name: string; mine: boolean; align?: "left" | "right" }) {
  return (
    <View style={{ width: u(86), alignItems: align === "left" ? "flex-start" : "flex-end" }}>
      {mine ? (
        <Text style={[font(u, "micro"), { color: TONES.violet.a, marginBottom: u(4) }]}>SENİN TAKIMIN</Text>
      ) : (
        <View style={{ height: u(12) }} />
      )}
      <Text style={[font(u, "name", 0.95), { color: mine ? P.onDark : P.onDarkMuted, textAlign: align }]} numberOfLines={2}>
        {name}
      </Text>
    </View>
  );
}

/** Tam ekran gol klibi: sessiz, döngüde; paylaşım anında kapak karesi (video yakalanamaz). */
function ClipBackdrop({ u, clip, still }: { u: Unit; clip: WrappedClip; still: boolean }) {
  const poster = clip.poster ? (mediaUrl(clip.poster) ?? clip.poster) : null;
  return (
    <View style={StyleSheet.absoluteFill}>
      {still || !clip.url ? (
        poster ? <Image source={{ uri: poster }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null
      ) : (
        <ClipVideo url={mediaUrl(clip.url) ?? clip.url} />
      )}
      {/* Okunabilirlik: üstte künye için hafif, altta metin için koyu perde. */}
      <LinearGradient colors={[withAlpha(INK_DEEP, 0.55), withAlpha(INK_DEEP, 0), withAlpha(INK_DEEP, 0.2), withAlpha(INK_DEEP, 0.92)]} locations={[0, 0.22, 0.5, 0.86]} style={StyleSheet.absoluteFill} />
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: u(6), backgroundColor: TONES.pink.a }} />
    </View>
  );
}

function ClipVideo({ url }: { url: string }) {
  const player = useVideoPlayer(url, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} surfaceType="textureView" />;
}

/** Oyuncu fotoğrafı ya da baş harfli rozet; degrade halka. */
function PlayerPhoto({ u, name, image, size }: { u: Unit; name: string; image: string | null; size: number }) {
  const uri = image ? mediaUrl(image) : null;
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toLocaleUpperCase("tr-TR");
  return (
    <LinearGradient colors={[TONES.cyan.a, TONES.pink.a]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: u(size), height: u(size), borderRadius: u(size / 2), padding: u(3) }}>
      <View style={{ flex: 1, borderRadius: u(size / 2), overflow: "hidden", backgroundColor: INK, alignItems: "center", justifyContent: "center" }}>
        {uri ? (
          <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : (
          <Text style={[font(u, "title", size / 70), { color: P.onDark }]}>{initials}</Text>
        )}
      </View>
    </LinearGradient>
  );
}

function RecordRing({ u, wins, draws, losses, rate }: { u: Unit; wins: number; draws: number; losses: number; rate: number | null }) {
  const size = u(200);
  const r = u(84);
  const c = 2 * Math.PI * r;
  const total = Math.max(1, wins + draws + losses);
  const gap = u(6);
  const parts = [
    { v: wins, color: P.win },
    { v: draws, color: P.draw },
    { v: losses, color: P.loss },
  ];
  let offset = 0;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={withAlpha(P.onDark, 0.08)} strokeWidth={u(18)} fill="none" />
        {parts.map((part, i) => {
          if (!part.v) return null;
          const len = Math.max(0, (part.v / total) * c - gap);
          const el = (
            <Circle
              key={i}
              cx={size / 2}
              cy={size / 2}
              r={r}
              stroke={part.color}
              strokeWidth={u(18)}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={`${len} ${c}`}
              strokeDashoffset={-offset}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          );
          offset += (part.v / total) * c;
          return el;
        })}
      </Svg>
      <Text style={[font(u, "score", 0.6), { color: P.onDark }]}>{rate != null ? `%${rate}` : "–"}</Text>
      <Text style={[font(u, "label"), { color: P.onDarkMuted, marginTop: u(4) }]}>GALİBİYET</Text>
    </View>
  );
}

/** Tek kareyi verilen genişlikte çizer (9:16). */
export function WrappedCanvas({ slide, width, index, total, capturing }: { slide: SlideDef; width: number; index: number; total: number; capturing?: boolean }) {
  const u = unitFor(width);
  return <View style={{ width, height: (width * 16) / 9 }}>{slide.render(u, { index, total, capturing })}</View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: "row" },
  mast: { position: "absolute", flexDirection: "row", justifyContent: "space-between", zIndex: 2 },
  foot: { position: "absolute", alignSelf: "center" },
});
