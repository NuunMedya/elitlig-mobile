/**
 * YILIN ÖZETİ SLAYTLARI — "ElitLig 2026" hikâye serisinin kareleri.
 *
 * Her kare 9:16 bir TUVALDİR (360 × 640 tasarım birimi, bkz. lib/share/canvas):
 * ekranda hangi genişlikte çizilirse çizilsin oranlar aynı kalır ve paylaşım
 * tam o kareyi 1080 × 1920 PNG olarak dışa aktarır. Kontroller karenin
 * DIŞINDADIR; görselde arayüz kalıntısı olmaz.
 *
 * DÜZEN SÖZLEŞMESİ (her kare):
 *   · künye: sol üstte logo, sağ üstte "2026 · 03/18" (Instagram üst payı)
 *   · bölüm etiketi (Kicker) → başlık (düşen kelimeler) → kahraman grafik
 *   · alt pay: logo + elitlig.com
 * Logo her karede vardır; bazı karelerde arka planın parçasıdır (dev
 * filigran, kenardan taşan yarım logo, alttan yükselen logo).
 *
 * RENK: paylaşılan görsel telefonun temasına göre değişmemeli; kareler DONMUŞ
 * `dark` paletten boyanır. Her karenin bir tonu var; ardışık kareler farklı
 * ışıkla açılır.
 *
 * VERİ: yalnız sunucunun döndürdüğü gerçek sayılar; boş blok → kare yok.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { useVideoPlayer, VideoView } from "expo-video";
import React from "react";
import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import Svg, { Circle, Defs, LinearGradient as SvgLinear, Path, Stop, Text as SvgText } from "react-native-svg";

import { withAlpha } from "@/components/ui";
import type { WrappedClip, WrappedPersonaKey, YearWrapped } from "@/lib/api/wrapped";
import { mediaUrl } from "@/lib/format";
import { font, unitFor, type Unit } from "@/lib/share/canvas";
import { dark as P, upperTR, displayName } from "@/theme";
import { Donut, Gauge, MonthArea, SplitBar, WeekColumns } from "./charts";
import { Blob, Drop, FINAL_MS, ImageTrackerContext, In, LOGO, n, Ribbon, SlideImage, StillContext, useCountUp, Watermark, type ImageTracker, type MarkKind } from "./motion";

export { SLIDE_MS } from "./motion";

/* ───────────────────────── Tonlar ───────────────────────── */

type ToneKey = "violet" | "cyan" | "pink" | "gold" | "mint";

const TONES: Record<ToneKey, { a: string; b: string }> = {
  violet: { a: P.tileTones.violet[0], b: P.tileTones.violet[1] },
  cyan: { a: P.tileTones.cyan[0], b: P.tileTones.cyan[1] },
  pink: { a: P.tileTones.pink[0], b: P.tileTones.pink[1] },
  gold: { a: P.tileTones.gold[0], b: P.tileTones.gold[1] },
  mint: { a: P.tileTones.mint[0], b: P.tileTones.mint[1] },
};

const INK_DEEP = P.gradientInk[1];
const INK = P.gradientInk[0];

/* ───────────────────────── Sözlük ───────────────────────── */

const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const DAY_NAMES = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];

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

/** "2 Aralık itibarıyla" (canlı) ya da "2026'nın kesin özeti" (dondurulmuş). */
function asOfNote(data: YearWrapped): string | null {
  if (data.frozen) return `${data.year} sezonunun kesin özeti`;
  if (!data.asOf) return null;
  const [, m, d] = data.asOf.split("-").map(Number);
  return `${d} ${MONTHS[(m || 1) - 1]} itibarıyla · yıl sonunda kesinleşir`;
}

function dateTR(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[(m || 1) - 1]} ${y}`;
}

function initials(name: string | null | undefined): string {
  return String(name ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toLocaleUpperCase("tr-TR");
}

/* ───────────────────────── Kare iskeleti ───────────────────────── */

interface FrameProps {
  u: Unit;
  tone: ToneKey;
  year: number;
  index: number;
  total: number;
  children: React.ReactNode;
  glow?: "top" | "bottom" | "split";
  mark?: MarkKind;
  media?: React.ReactNode;
  /** Künyede logonun yanındaki kimlik çipi (foto + ad); kahraman karelerde gizli. */
  who?: { name: string; image: string | null } | null;
}

function Frame({ u, tone, year, index, total, children, glow = "top", mark = "corner", media, who }: FrameProps) {
  const t = TONES[tone];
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
      {!media ? <Watermark u={u} kind={mark} tint={t.a} /> : null}
      {!media ? <Ribbon u={u} colors={[P.tileTones.cyan[0], P.tileTones.mint[0], P.tileTones.gold[0], t.a, P.tileTones.violet[0]]} flip={index % 2 === 1} /> : null}
      <View style={[styles.mast, { top: u(12), left: u(20), right: u(22) }]}>
        <View style={[styles.row, { alignItems: "center", gap: u(10), flex: 1 }]}>
          <SlideImage source={LOGO} style={{ width: u(30), height: u(30) }} resizeMode="contain" accessibilityLabel="ElitLig" />
          {who ? (
            <View style={[styles.row, { alignItems: "center", gap: u(7), paddingLeft: u(3), paddingRight: u(11), paddingVertical: u(3), borderRadius: u(20), backgroundColor: withAlpha(P.onDark, 0.1), borderWidth: 1, borderColor: withAlpha(P.onDark, 0.16), flexShrink: 1 }]}>
              <PlayerPhoto u={u} name={who.name} image={who.image} size={22} ring={1.5} />
              <Text style={[font(u, "label", 1.05), { color: P.onDark, flexShrink: 1 }]} numberOfLines={1}>
                {upperTR(who.name)}
              </Text>
            </View>
          ) : null}
        </View>
        <Text style={[font(u, "label"), { color: P.onDarkMuted, marginLeft: u(8) }]}>{`${year} · ${String(index + 1).padStart(2, "0")}/${String(total).padStart(2, "0")}`}</Text>
      </View>
      <View style={{ flex: 1, paddingTop: u(60), paddingBottom: u(80), paddingHorizontal: u(22) }}>{children}</View>
      {/* İmza: renkli logo rozeti + bağlantı (paylaşılan görselde her karede). */}
      <View style={[styles.foot, { left: u(20), right: u(22), bottom: u(24) }]}>
        <View style={{ width: u(42), height: u(42), borderRadius: u(21), backgroundColor: t.a, alignItems: "center", justifyContent: "center" }}>
          <SlideImage source={LOGO} style={{ width: u(30), height: u(30), tintColor: INK_DEEP }} resizeMode="contain" />
        </View>
        <Text style={[font(u, "title", 0.6), { color: t.a, letterSpacing: u(0.2) }]} numberOfLines={1}>
          ELITLIG.COM/{year}
        </Text>
      </View>
    </View>
  );
}

/* ───────────────────────── Tipografi parçaları ───────────────────────── */

function Kicker({ u, children, color }: { u: Unit; children: string; color: string }) {
  return (
    <View style={[styles.row, { gap: u(8), marginBottom: u(10), alignItems: "center" }]}>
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

function Title({ u, children, scale = 1, color = P.onDark, style, start }: { u: Unit; children: string; scale?: number; color?: string; style?: TextStyle; start?: number }) {
  const textStyle = [font(u, "title", scale), { color, fontFamily: font(u, "hero").fontFamily }, style];
  return <Drop u={u} text={children} style={textStyle} start={start} center={style?.textAlign === "center"} />;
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

function Stat({ u, value, label, color = P.onDark, align = "left" }: { u: Unit; value: string; label: string; color?: string; align?: "left" | "center" }) {
  const shown = useCountUp(value, 700);
  return (
    <View style={{ flex: 1, alignItems: align === "center" ? "center" : "flex-start" }}>
      <Text style={[font(u, "score", 0.42), { color }]} numberOfLines={1} adjustsFontSizeToFit>
        {shown}
      </Text>
      <Text style={[font(u, "label"), { color: P.onDarkMuted, marginTop: u(4) }]} numberOfLines={1}>
        {upperTR(label)}
      </Text>
    </View>
  );
}

function Pill({ u, children, color, icon }: { u: Unit; children: string; color: string; icon?: keyof typeof Ionicons.glyphMap }) {
  return (
    <View style={[styles.row, { alignItems: "center", gap: u(6), paddingHorizontal: u(12), paddingVertical: u(7), borderRadius: u(40), backgroundColor: withAlpha(color, 0.16), borderColor: withAlpha(color, 0.45), borderWidth: 1 }]}>
      {icon ? <Ionicons name={icon} size={u(12)} color={color} /> : null}
      <Text style={[font(u, "body", 1.1), { color: P.onDark }]} numberOfLines={1}>
        {children}
      </Text>
    </View>
  );
}

function Legend({ u, color, label, value }: { u: Unit; color: string; label: string; value: string }) {
  return (
    <View style={[styles.row, { alignItems: "center", gap: u(8) }]}>
      <View style={{ width: u(10), height: u(10), borderRadius: u(5), backgroundColor: color }} />
      <Text style={[font(u, "row", 1.05), { color: P.onDark, flex: 1 }]}>{label}</Text>
      <Text style={[font(u, "numStrong", 1.1), { color: P.onDark }]}>{value}</Text>
    </View>
  );
}

/* ───────────────────────── Kareler ───────────────────────── */

/** `capturing`: paylaşım görseli çekiliyor — video yerine kapak karesi çizilir. */
export type Ctx = { index: number; total: number; capturing?: boolean };

export interface SlideDef {
  key: string;
  tone: ToneKey;
  render: (u: Unit, ctx: Ctx) => React.ReactNode;
}

export function buildSlides(data: YearWrapped): SlideDef[] {
  const slides: SlideDef[] = [];
  const p = data.player;
  const f = data.fan;
  const Y = data.year;
  const who = { name: data.user.name, image: data.user.image };
  const photo = data.user.image ? mediaUrl(data.user.image) : null;
  const add = (key: string, tone: ToneKey, body: (u: Unit, ctx: Ctx) => React.ReactNode, opts: { glow?: FrameProps["glow"]; mark?: MarkKind; media?: (u: Unit, ctx: Ctx) => React.ReactNode; hero?: boolean } = {}) =>
    slides.push({
      key,
      tone,
      render: (u: Unit, ctx: Ctx) => (
        <Frame u={u} tone={tone} year={Y} index={ctx.index} total={ctx.total} glow={opts.glow} mark={opts.mark} media={opts.media?.(u, ctx)} who={opts.hero ? null : who}>
          {body(u, ctx)}
        </Frame>
      ),
    });

  /* ── AÇILIŞ: kişinin kendisi kahraman ──
     Fotoğraf varsa karenin üst yarısını kaplar (alta doğru mürekkebe erir);
     yoksa baş harfli büyük rozet. Ad iki satır: ad renk geçişli, soyad beyaz. */
  const [firstName, ...restName] = data.user.name.trim().split(/\s+/);
  const lastName = restName.join(" ");
  add(
    "intro",
    "violet",
    (u) => (
      <View style={{ flex: 1 }}>
        <In i={0} style={[styles.row, { justifyContent: "space-between", alignItems: "center" }]}>
          <Kicker u={u} color={TONES.violet.a}>Yılın özeti</Kicker>
          <Svg width={u(96)} height={u(40)} style={{ marginTop: -u(10) }}>
            <SvgText x={u(96)} y={u(34)} fontSize={u(42)} fontFamily={font(u, "mega").fontFamily} fill="none" stroke={P.onDark} strokeWidth={u(1.2)} textAnchor="end" letterSpacing={-u(1.5)}>
              {String(Y)}
            </SvgText>
          </Svg>
        </In>
        {photo ? <View style={{ flex: 1 }} /> : (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
            <In i={1} zoom>
              <PlayerPhoto u={u} name={data.user.name} image={null} size={170} ring={5} />
            </In>
          </View>
        )}
        <In i={2}>
          <Svg width={u(316)} height={u(78)}>
            <Defs>
              <SvgLinear id="fn" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={P.tileTones.cyan[0]} />
                <Stop offset="0.55" stopColor={P.tileTones.violet[0]} />
                <Stop offset="1" stopColor={P.tileTones.pink[0]} />
              </SvgLinear>
            </Defs>
            <SvgText x={0} y={u(68)} fontSize={Math.min(u(84), u(316) / Math.max(1, upperTR(firstName).length * 0.66))} fontFamily={font(u, "mega").fontFamily} fill="url(#fn)" letterSpacing={-u(2.5)}>
              {upperTR(firstName)}
            </SvgText>
          </Svg>
        </In>
        {lastName ? (
          <In i={3}>
            <Text style={[font(u, "poster", Math.min(1, 9 / Math.max(5, lastName.length))), { color: P.onDark, marginTop: -u(4) }]} numberOfLines={1}>
              {upperTR(lastName)}
            </Text>
          </In>
        ) : null}
        <In i={4} style={[styles.row, { gap: u(8), marginTop: u(12), flexWrap: "wrap" }]}>
          {p?.position ? <Pill u={u} color={TONES.violet.a} icon="person">{p.position}</Pill> : null}
          {p?.team?.name ?? p?.teams[0] ? <Pill u={u} color={TONES.cyan.a} icon="shield">{(p?.team?.name ?? p?.teams[0]) as string}</Pill> : null}
          {!p ? <Pill u={u} color={TONES.pink.a} icon="heart">ElitLig taraftarı</Pill> : null}
        </In>
        <Title u={u} scale={1.05} start={5} style={{ marginTop: u(14) }}>{`${Y} senin yılındı.`}</Title>
        <In i={6}>
          <Body u={u} style={{ marginTop: u(8) }}>
            {p ? "Sahada ve tribünde geçen 365 günün hikâyesi. Hazırsan başlayalım." : "Tribünde, tahminlerde ve oyunlarda geçen 365 günün hikâyesi."}
          </Body>
          {asOfNote(data) ? (
            <View style={[styles.row, { alignItems: "center", gap: u(6), marginTop: u(10) }]}>
              <Ionicons name={data.frozen ? "lock-closed" : "time-outline"} size={u(11)} color={TONES.violet.a} />
              <Text style={[font(u, "label"), { color: TONES.violet.a }]}>{upperTR(asOfNote(data) ?? "")}</Text>
            </View>
          ) : null}
        </In>
      </View>
    ),
    { mark: "giant", hero: true, media: photo ? (u) => <HeroPhoto u={u} uri={photo} height={400} tint={TONES.violet.b} /> : undefined },
  );

  if (p) {
    /* ── SAHADA: ay ay alan grafiği ── */
    add(
      "pitch",
      "cyan",
      (u) => (
        <View style={{ flex: 1 }}>
          <In i={0}>
            <Kicker u={u} color={TONES.cyan.a}>Sahada</Kicker>
            <Body u={u}>{`${data.user.firstName}, ${Y}'da tam`}</Body>
          </In>
          <In i={1}>
            <Mega u={u} color={TONES.cyan.a}>{n(p.totals.matches)}</Mega>
          </In>
          <Title u={u} start={2}>maça çıktın.</Title>
          <In i={3} style={{ flexDirection: "row", flexWrap: "wrap", gap: u(8), marginTop: u(16) }}>
            <Pill u={u} color={TONES.cyan.a} icon="flag">{`${p.opponents} farklı rakip`}</Pill>
            {p.totals.captain ? <Pill u={u} color={TONES.cyan.a} icon="ribbon">{`${p.totals.captain} kez kaptan`}</Pill> : null}
          </In>
          <View style={{ flex: 1 }} />
          <In i={4}>
            <Glass u={u} style={{ paddingHorizontal: u(8), paddingBottom: u(8) }}>
              <View style={[styles.row, { justifyContent: "space-between", paddingHorizontal: u(6), marginBottom: u(4) }]}>
                <Text style={[font(u, "label"), { color: P.onDarkMuted }]}>AY AY MAÇLARIN</Text>
                {p.bestMonth ? <Text style={[font(u, "label"), { color: TONES.cyan.a }]}>{upperTR(`zirve: ${MONTHS[p.bestMonth.month - 1]}`)}</Text> : null}
              </View>
              <MonthArea u={u} values={p.months.map((m) => m.matches)} highlight={p.bestMonth ? p.bestMonth.month - 1 : null} color={TONES.cyan.a} deep={TONES.cyan.b} width={300} height={124} />
            </Glass>
          </In>
        </View>
      ),
      { mark: "edge" },
    );

    /* ── GOLLER: gol türü halkası ── */
    if (p.totals.goals + p.totals.assists > 0) {
      const kinds = [
        { label: "Sağ ayak", value: p.goalTypes.right, color: P.tileTones.pink[0] },
        { label: "Sol ayak", value: p.goalTypes.left, color: P.tileTones.violet[0] },
        { label: "Kafa", value: p.goalTypes.head, color: P.tileTones.cyan[0] },
        { label: "Penaltı", value: p.goalTypes.penalty, color: P.tileTones.gold[0] },
        { label: "Frikik", value: p.goalTypes.freeKick, color: P.tileTones.mint[0] },
      ].filter((k) => k.value > 0);
      add(
        "goals",
        "pink",
        (u) => (
          <View style={{ flex: 1 }}>
            <In i={0}>
              <Kicker u={u} color={TONES.pink.a}>Fileler</Kicker>
            </In>
            <Title u={u} scale={1.1} start={1}>{p.totals.goals >= 20 ? "Kaleciler adını\nezbere biliyor." : "Fileleri sen\nhavalandırdın."}</Title>
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
              <In i={2} zoom>
                <Donut u={u} slices={kinds.length ? kinds : [{ value: 1, color: TONES.pink.a }]} size={214} thickness={20}>
                  <Mega u={u} scale={0.62} color={P.onDark}>{n(p.totals.goals)}</Mega>
                  <Text style={[font(u, "label", 1.1), { color: TONES.pink.a, marginTop: u(2) }]}>GOL</Text>
                </Donut>
              </In>
            </View>
            <In i={3}>
              <Glass u={u} style={{ gap: u(9) }}>
                {kinds.slice(0, 4).map((k) => (
                  <Legend key={k.label} u={u} color={k.color} label={k.label} value={String(k.value)} />
                ))}
                <View style={{ height: 1, backgroundColor: withAlpha(P.onDark, 0.12) }} />
                <Legend u={u} color={P.onDark} label="Asist" value={`+${n(p.totals.assists)}`} />
              </Glass>
            </In>
          </View>
        ),
        { glow: "bottom" },
      );
    }

    /* ── GOL KAMERASI ── */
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
              {main.minute != null ? <Pill u={u} color={TONES.pink.a} icon="time">{`${main.minute}. dakika`}</Pill> : null}
              {main.label ? <Pill u={u} color={TONES.pink.a}>{main.label}</Pill> : null}
            </In>
            {clips.length > 1 ? (
              <In i={4} style={[styles.row, { gap: u(8), marginTop: u(14) }]}>
                {clips.slice(1, 4).map((c) => (
                  <View key={c.id} style={{ width: u(54), height: u(72), borderRadius: u(10), overflow: "hidden", borderWidth: 1, borderColor: withAlpha(P.onDark, 0.3), backgroundColor: withAlpha(P.onDark, 0.08) }}>
                    {c.poster ? <SlideImage source={{ uri: mediaUrl(c.poster) ?? c.poster }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
                    <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}>
                      <Ionicons name="play" size={u(16)} color={P.onDark} />
                    </View>
                  </View>
                ))}
              </In>
            ) : null}
          </View>
        ),
        { media: (u, ctx) => <ClipBackdrop u={u} clip={main} still={Boolean(ctx.capturing)} /> },
      );
    }

    /* ── EN PARLAK AY ── */
    if (p.bestMonth && p.bestMonth.goals + p.bestMonth.assists > 0) {
      const bm = p.bestMonth;
      add(
        "month",
        "gold",
        (u) => (
          <View style={{ flex: 1 }}>
            <In i={0}>
              <Kicker u={u} color={TONES.gold.a}>En parlak ayın</Kicker>
            </In>
            <In i={1} zoom>
              <Mega u={u} scale={0.78} color={TONES.gold.a}>{upperTR(MONTHS[bm.month - 1])}</Mega>
            </In>
            <Title u={u} start={2}>{`${MONTHS[bm.month - 1]} ayında\nkimse seni durduramadı.`}</Title>
            <View style={{ flex: 1 }} />
            <In i={3}>
              <Glass u={u} style={styles.row}>
                <Stat u={u} value={n(bm.goals)} label="gol" color={TONES.gold.a} align="center" />
                <Divider u={u} />
                <Stat u={u} value={n(bm.assists)} label="asist" align="center" />
                <Divider u={u} />
                <Stat u={u} value={n(bm.matches)} label="maç" align="center" />
              </Glass>
            </In>
            {p.streak >= 2 ? (
              <In i={4} style={{ marginTop: u(10) }}>
                <Glass u={u}>
                  <Text style={[font(u, "label"), { color: P.onDarkMuted }]}>EN UZUN SERİN</Text>
                  <Text style={[font(u, "row", 1.3), { color: P.onDark, marginTop: u(4) }]}>{`${p.streak} maç üst üste gol ya da asist`}</Text>
                  <View style={[styles.row, { gap: u(5), marginTop: u(10), flexWrap: "wrap" }]}>
                    {Array.from({ length: Math.min(p.streak, 14) }, (_, i) => (
                      <View key={i} style={{ width: u(17), height: u(17), borderRadius: u(9), backgroundColor: TONES.gold.a, alignItems: "center", justifyContent: "center" }}>
                        <Ionicons name="flame" size={u(10)} color={P.medalInk} />
                      </View>
                    ))}
                  </View>
                </Glass>
              </In>
            ) : null}
          </View>
        ),
        { mark: "giant" },
      );
    }

    /* ── ANLAR: kilometre taşları zaman çizgisi ── */
    const ms = p.milestones;
    const moments: { icon: keyof typeof Ionicons.glyphMap; title: string; sub: string }[] = [];
    if (ms?.firstGoal) moments.push({ icon: "flag", title: "Yılın ilk golü", sub: `${dateTR(ms.firstGoal.date)} · ${ms.firstGoal.label}` });
    if (ms?.hatTricks) moments.push({ icon: "flame", title: `${ms.hatTricks} hat-trick`, sub: "Tek maçta 3 ve üzeri gol" });
    if (ms?.braces) moments.push({ icon: "football", title: `${ms.braces} kez iki gol`, sub: "Bir maçta iki kez ağları sarstın" });
    if (ms?.bestRating != null) moments.push({ icon: "star", title: `En yüksek reyting ${ms.bestRating.toFixed(1)}`, sub: "Yılın en iyi performansı" });
    if (ms?.cleanSheets) moments.push({ icon: "shield-checkmark", title: `${ms.cleanSheets} kez gol yemedin`, sub: "Kalen kapalıydı" });
    if (moments.length >= 2) {
      add(
        "moments",
        "mint",
        (u) => (
          <View style={{ flex: 1 }}>
            <In i={0}>
              <Kicker u={u} color={TONES.mint.a}>Anlar</Kicker>
            </In>
            <Title u={u} scale={1.1} start={1}>{"Yılın sana\nbıraktıkları."}</Title>
            <View style={{ flex: 1, justifyContent: "center", marginTop: u(10) }}>
              <View style={{ position: "absolute", left: u(19), top: u(30), bottom: u(30), width: 2, backgroundColor: withAlpha(TONES.mint.a, 0.3) }} />
              {moments.slice(0, 5).map((m, i) => (
                <In key={m.title} i={i + 2} style={[styles.row, { alignItems: "center", gap: u(14), marginVertical: u(9) }]}>
                  <View style={{ width: u(40), height: u(40), borderRadius: u(20), backgroundColor: i === 0 ? TONES.mint.a : INK, borderWidth: 2, borderColor: TONES.mint.a, alignItems: "center", justifyContent: "center" }}>
                    <Ionicons name={m.icon} size={u(18)} color={i === 0 ? INK_DEEP : TONES.mint.a} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[font(u, "row", 1.35), { color: P.onDark }]} numberOfLines={1}>
                      {m.title}
                    </Text>
                    <Text style={[font(u, "body"), { color: P.onDarkMuted, marginTop: u(2) }]} numberOfLines={1}>
                      {m.sub}
                    </Text>
                  </View>
                </In>
              ))}
            </View>
          </View>
        ),
        { glow: "split", mark: "edge" },
      );
    }

    /* ── YILIN MAÇI ── */
    if (p.bestMatch) {
      const bm = p.bestMatch;
      add(
        "match",
        "violet",
        (u) => (
          <View style={{ flex: 1 }}>
            <In i={0}>
              <Kicker u={u} color={TONES.violet.a}>Yılın maçı</Kicker>
            </In>
            <Title u={u} scale={1.1} start={1}>O akşamı unutmadın.</Title>
            <In i={2}>
              <Body u={u} style={{ marginTop: u(6) }}>{dateTR(bm.date)}</Body>
            </In>
            <View style={{ flex: 1, justifyContent: "center" }}>
              <In i={3} zoom>
                <Glass u={u} style={{ paddingVertical: u(22), borderRadius: u(24) }}>
                  <View style={[styles.row, { justifyContent: "space-between", alignItems: "center" }]}>
                    <TeamName u={u} name={bm.home} mine={bm.side === "home"} />
                    <Text style={[font(u, "score", 0.62), { color: P.onDark, flex: 1, textAlign: "center" }]} numberOfLines={1} adjustsFontSizeToFit>
                      {`${bm.homeScore ?? "-"}–${bm.awayScore ?? "-"}`}
                    </Text>
                    <TeamName u={u} name={bm.away} mine={bm.side === "away"} align="right" />
                  </View>
                  {bm.result ? (
                    <View style={{ alignItems: "center", marginTop: u(14) }}>
                      <Pill u={u} color={bm.result === "W" ? P.win : bm.result === "D" ? P.draw : P.loss} icon={bm.result === "W" ? "trophy" : undefined}>
                        {bm.result === "W" ? "Galibiyet" : bm.result === "D" ? "Beraberlik" : "Mağlubiyet"}
                      </Pill>
                    </View>
                  ) : null}
                </Glass>
              </In>
            </View>
            <In i={4}>
              <Glass u={u} style={styles.row}>
                <Stat u={u} value={n(bm.goals)} label="gol" color={TONES.violet.a} align="center" />
                <Divider u={u} />
                <Stat u={u} value={n(bm.assists)} label="asist" align="center" />
                <Divider u={u} />
                <Stat u={u} value={bm.rating != null ? bm.rating.toFixed(1) : "–"} label="reyting" align="center" />
              </Glass>
            </In>
          </View>
        ),
        { glow: "split", mark: "edge" },
      );
    }

    /* ── TAKIMIN ── */
    const team = p.team;
    if (team && team.record.played > 0) {
      const tr = team.record;
      const best = team.seasons[0];
      add(
        "team",
        "cyan",
        (u) => (
          <View style={{ flex: 1 }}>
            <In i={0}>
              <Kicker u={u} color={TONES.cyan.a}>Takımın</Kicker>
            </In>
            <In i={1} zoom style={{ alignItems: "center", marginTop: u(6) }}>
              <Crest u={u} name={team.name} logo={team.logo} size={104} champion={team.champion} />
              <Text style={[font(u, "hero", (team.name?.length ?? 0) > 16 ? 0.95 : 1.15), { color: P.onDark, marginTop: u(12), textAlign: "center" }]} numberOfLines={2}>
                {displayName(team.name)}
              </Text>
            </In>
            <In i={2} style={{ alignItems: "center", marginTop: u(10) }}>
              {team.champion ? (
                <Pill u={u} color={P.medalGold[0]} icon="trophy">{`${Y} şampiyonu`}</Pill>
              ) : best ? (
                <Pill u={u} color={TONES.cyan.a} icon="podium">{`${best.league ?? "Lig"} · ${best.rank}. / ${best.of}`}</Pill>
              ) : null}
            </In>
            <View style={{ flex: 1 }} />
            <In i={3}>
              <Glass u={u} style={{ gap: u(12) }}>
                <View style={styles.row}>
                  <Stat u={u} value={n(tr.played)} label="maç" align="center" />
                  <Stat u={u} value={n(tr.wins)} label="galibiyet" color={P.win} align="center" />
                  <Stat u={u} value={n(tr.goalsFor)} label="gol attı" color={TONES.cyan.a} align="center" />
                </View>
                <SplitBar u={u} parts={[{ value: tr.wins, color: P.win }, { value: tr.draws, color: P.draw }, { value: tr.losses, color: P.loss }]} />
                {team.biggestWin ? (
                  <Text style={[font(u, "body", 1.15), { color: P.onDarkMuted }]}>
                    {"En farklı galibiyet: "}
                    <Text style={{ color: P.onDark }}>{`${team.biggestWin.ours}–${team.biggestWin.theirs} ${team.biggestWin.opponent}`}</Text>
                  </Text>
                ) : null}
              </Glass>
            </In>
            {team.myShare != null && team.myShare > 0 ? (
              <In i={4} style={[styles.row, { alignItems: "center", gap: u(12), marginTop: u(12) }]}>
                <Donut u={u} slices={[{ value: team.myShare, color: TONES.cyan.a }, { value: 100 - team.myShare, color: withAlpha(P.onDark, 0.12) }]} size={56} thickness={8} gap={2}>
                  <Text style={[font(u, "numStrong", 0.95), { color: P.onDark }]}>{`%${team.myShare}`}</Text>
                </Donut>
                <Text style={[font(u, "row", 1.2), { color: P.onDark, flex: 1 }]}>
                  {team.topScorer?.isMe ? "Takımın golcüsü sendin. Gollerin bu kadarı senden." : "Takımın gollerinin bu kadarı senin ayağından."}
                </Text>
              </In>
            ) : null}
          </View>
        ),
        { mark: "low" },
      );
    }

    /* ── EN İYİ İKİLİ ── */
    const duo = p.duo;
    const duoName = duo?.name ?? null;
    if (duo && duoName) {
      add(
        "duo",
        "pink",
        (u) => (
          <View style={{ flex: 1 }}>
            <In i={0}>
              <Kicker u={u} color={TONES.pink.a}>En iyi ikilin</Kicker>
            </In>
            <Title u={u} scale={1.1} start={1}>{"Omuz omuza\nbir yıl."}</Title>
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
              <In i={2} zoom style={[styles.row, { alignItems: "center" }]}>
                <PlayerPhoto u={u} name={data.user.name} image={data.user.image} size={118} />
                <View style={{ width: u(44), height: u(44), borderRadius: u(22), marginHorizontal: -u(14), zIndex: 2, backgroundColor: TONES.pink.a, alignItems: "center", justifyContent: "center", borderWidth: 3, borderColor: INK_DEEP }}>
                  <Ionicons name="link" size={u(20)} color={INK_DEEP} />
                </View>
                <PlayerPhoto u={u} name={duoName} image={duo.image} size={118} />
              </In>
              <In i={3} style={[styles.row, { marginTop: u(14), width: "100%" }]}>
                <Text style={[font(u, "row", 1.15), { color: P.onDark, flex: 1, textAlign: "center" }]} numberOfLines={1}>
                  {data.user.firstName}
                </Text>
                <Text style={[font(u, "row", 1.15), { color: P.onDark, flex: 1, textAlign: "center" }]} numberOfLines={1}>
                  {duoName.split(/\s+/)[0]}
                </Text>
              </In>
            </View>
            <In i={4}>
              <Glass u={u} style={styles.row}>
                <Stat u={u} value={n(duo.matches)} label="birlikte maç" color={TONES.pink.a} align="center" />
                <Divider u={u} />
                <Stat u={u} value={n(duo.combinedGoals)} label="ortak gol" align="center" />
              </Glass>
            </In>
          </View>
        ),
        { mark: "giant", glow: "split" },
      );
    }

    /* ── SKOR TABELASI: G/B/M + iç saha / deplasman ── */
    const played = p.record.wins + p.record.draws + p.record.losses;
    if (played > 0) {
      const v = p.calendar?.venue;
      add(
        "record",
        "mint",
        (u) => (
          <View style={{ flex: 1 }}>
            <In i={0}>
              <Kicker u={u} color={TONES.mint.a}>Skor tabelası</Kicker>
            </In>
            <Title u={u} scale={1.05} start={1}>{p.record.winRate != null && p.record.winRate >= 50 ? "Çıktığın maçların\nçoğu zaferle bitti." : "Her maç bir ders,\nher hafta yeni bir şans."}</Title>
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
              <In i={2} zoom>
                <Donut u={u} slices={[{ value: p.record.wins, color: P.win }, { value: p.record.draws, color: P.draw }, { value: p.record.losses, color: P.loss }]} size={196} thickness={18}>
                  <Text style={[font(u, "score", 0.6), { color: P.onDark }]}>{p.record.winRate != null ? `%${p.record.winRate}` : "–"}</Text>
                  <Text style={[font(u, "label"), { color: P.onDarkMuted, marginTop: u(4) }]}>GALİBİYET</Text>
                </Donut>
              </In>
            </View>
            <In i={3}>
              <Glass u={u} style={{ gap: u(12) }}>
                <View style={styles.row}>
                  <Stat u={u} value={n(p.record.wins)} label="galibiyet" color={P.win} align="center" />
                  <Stat u={u} value={n(p.record.draws)} label="beraberlik" color={P.draw} align="center" />
                  <Stat u={u} value={n(p.record.losses)} label="mağlubiyet" color={P.loss} align="center" />
                </View>
                {v && v.home.w + v.home.d + v.home.l + v.away.w + v.away.d + v.away.l > 0 ? (
                  <View style={{ gap: u(8) }}>
                    <VenueRow u={u} label="İç saha" r={v.home} />
                    <VenueRow u={u} label="Deplasman" r={v.away} />
                  </View>
                ) : null}
              </Glass>
            </In>
          </View>
        ),
        { mark: "giant" },
      );
    }

    /* ── TAKVİM: haftanın günü ── */
    const wd = p.calendar?.weekdays;
    if (wd && wd.some((x) => x > 0)) {
      const dayIndex = wd.indexOf(Math.max(...wd));
      add(
        "calendar",
        "gold",
        (u) => (
          <View style={{ flex: 1 }}>
            <In i={0}>
              <Kicker u={u} color={TONES.gold.a}>Takvim</Kicker>
              <Body u={u}>Senin günün</Body>
            </In>
            <In i={1} zoom>
              <Mega u={u} scale={DAY_NAMES[dayIndex].length >= 8 ? 0.36 : DAY_NAMES[dayIndex].length >= 6 ? 0.48 : 0.62} color={TONES.gold.a}>{upperTR(DAY_NAMES[dayIndex])}</Mega>
            </In>
            <Title u={u} scale={0.95} start={2}>{`${wd[dayIndex]} maçın ${DAY_NAMES[dayIndex].toLocaleLowerCase("tr-TR")} günüydü.`}</Title>
            <View style={{ flex: 1 }} />
            <In i={3}>
              <WeekColumns u={u} values={wd} color={TONES.gold.a} />
            </In>
          </View>
        ),
        { mark: "edge", glow: "bottom" },
      );
    }

    /* ── RAKİP ── */
    const rival = p.rival;
    if (rival) {
      add(
        "rivals",
        "violet",
        (u) => (
          <View style={{ flex: 1 }}>
            <In i={0}>
              <Kicker u={u} color={TONES.violet.a}>Rakibin</Kicker>
            </In>
            <Title u={u} scale={1.05} start={1}>{"Yılın en çok\nkarşılaştığın takımı."}</Title>
            <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
              <In i={2} zoom style={{ alignItems: "center" }}>
                <Crest u={u} name={rival.team} logo={null} size={96} />
                <Text style={[font(u, "hero", rival.team.length > 16 ? 0.95 : 1.2), { color: P.onDark, marginTop: u(14), textAlign: "center" }]} numberOfLines={2}>
                  {rival.team}
                </Text>
                <Text style={[font(u, "body", 1.2), { color: P.onDarkMuted, marginTop: u(6) }]}>{`${rival.matches} maç · ona ${rival.goals} gol`}</Text>
              </In>
            </View>
            <In i={3}>
              <Glass u={u} style={{ gap: u(12) }}>
                <View style={styles.row}>
                  <Stat u={u} value={n(rival.w)} label="kazandın" color={P.win} align="center" />
                  <Stat u={u} value={n(rival.d)} label="berabere" color={P.draw} align="center" />
                  <Stat u={u} value={n(rival.l)} label="kaybettin" color={P.loss} align="center" />
                </View>
                <SplitBar u={u} parts={[{ value: rival.w, color: P.win }, { value: rival.d, color: P.draw }, { value: rival.l, color: P.loss }]} />
              </Glass>
            </In>
          </View>
        ),
        { mark: "edge", glow: "split" },
      );
    }

    /* ── VİTRİN ── */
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
            </In>
            <Title u={u} scale={1.1} start={1}>Alkışlar senin içindi.</Title>
            <View style={{ flex: 1, justifyContent: "center", gap: u(10) }}>
              {medals.map((m, i) => (
                <In key={m.label} i={i + 2}>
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
              <In i={medals.length + 2}>
                <Body u={u}>{`${p.favoriteVictim.team} kalecisinin kabusu oldun:`}</Body>
                <Text style={[font(u, "title"), { color: TONES.gold.a, fontFamily: font(u, "hero").fontFamily, marginTop: u(4) }]}>{`${p.favoriteVictim.matches} maçta ${p.favoriteVictim.goals} gol.`}</Text>
              </In>
            ) : null}
          </View>
        ),
        { glow: "bottom", mark: "edge" },
      );
    }

    /* ── GOL KRALLIĞI ── */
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
          <Title u={u} start={2}>{`${n(gr.of)} oyuncu arasında ${gr.rank}. sıradasın.`}</Title>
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

  /* ── TAHMİN LİGİ: isabet göstergesi ── */
  if (f.predictions) {
    const pr = f.predictions;
    add(
      "predict",
      "pink",
      (u) => (
        <View style={{ flex: 1 }}>
          <In i={0}>
            <Kicker u={u} color={TONES.pink.a}>Tahmin Ligi</Kicker>
            <Body u={u}>{`${data.user.firstName}, maçlardan önce tam`}</Body>
          </In>
          <In i={1}>
            <Mega u={u} color={TONES.pink.a}>{n(pr.count)}</Mega>
          </In>
          <Title u={u} start={2}>skor tahmini yaptın.</Title>
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
            {pr.accuracy != null ? (
              <In i={3} zoom>
                <Gauge u={u} value={pr.accuracy} color={TONES.pink.a} deep={TONES.violet.b} size={240}>
                  <Text style={[font(u, "score", 0.66), { color: P.onDark }]}>{`%${pr.accuracy}`}</Text>
                  <Text style={[font(u, "label"), { color: P.onDarkMuted, marginTop: u(2), marginBottom: u(4) }]}>İSABET</Text>
                </Gauge>
              </In>
            ) : null}
          </View>
          <In i={4}>
            <Glass u={u} style={styles.row}>
              <Stat u={u} value={n(pr.exact)} label="tam skor" color={TONES.pink.a} align="center" />
              <Divider u={u} />
              <Stat u={u} value={n(pr.points)} label="puan" align="center" />
              <Divider u={u} />
              <Stat u={u} value={n(pr.scorerHits)} label="golcü bildin" align="center" />
            </Glass>
          </In>
        </View>
      ),
      { mark: "giant" },
    );
  }

  /* ── TRİBÜNDE ── */
  if (f.follows.teamCount || f.follows.matches || f.fanVotes || f.arena) {
    add(
      "stands",
      "mint",
      (u) => (
        <View style={{ flex: 1 }}>
          <In i={0}>
            <Kicker u={u} color={TONES.mint.a}>Tribünde</Kicker>
          </In>
          <Title u={u} scale={1.1} start={1}>{f.follows.teamCount ? "Tribünden hiç\ngözünü ayırmadın." : "Maç günleri\nsenin günlerindi."}</Title>
          {f.follows.teams.length ? (
            <View style={{ gap: u(10), marginTop: u(18) }}>
              <Text style={[font(u, "label"), { color: P.onDarkMuted }]}>TAKİP ETTİĞİN TAKIMLAR</Text>
              {f.follows.teams.slice(0, 3).map((team, i) => (
                <In key={team.id} i={i + 2} style={[styles.row, { gap: u(12), alignItems: "center" }]}>
                  <Crest u={u} name={team.name} logo={team.logo} size={36} />
                  <Text style={[font(u, "hero", 0.82), { color: P.onDark, flex: 1 }]} numberOfLines={1}>
                    {displayName(team.name)}
                  </Text>
                  <Text style={[font(u, "numStrong", 1.1), { color: TONES.mint.a }]}>{`0${i + 1}`}</Text>
                </In>
              ))}
            </View>
          ) : null}
          <View style={{ flex: 1 }} />
          <In i={5} style={{ gap: u(10) }}>
            <Glass u={u} style={styles.row}>
              <Stat u={u} value={n(f.follows.matches)} label="maç takibi" color={TONES.mint.a} align="center" />
              <Divider u={u} />
              <Stat u={u} value={n(f.fanVotes)} label="taraftar oyu" align="center" />
            </Glass>
            {f.arena ? (
              <Glass u={u} style={[styles.row, { alignItems: "center", gap: u(12) }]}>
                <View style={{ width: u(44), height: u(44), borderRadius: u(14), backgroundColor: withAlpha(TONES.mint.a, 0.18), alignItems: "center", justifyContent: "center" }}>
                  <Ionicons name="game-controller" size={u(22)} color={TONES.mint.a} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[font(u, "row", 1.15), { color: P.onDark }]}>{`${n(f.arena.plays)} arena oyunu`}</Text>
                  <Text style={[font(u, "body"), { color: P.onDarkMuted, marginTop: u(2) }]}>{`Favorin ${ARENA_GAMES[f.arena.favorite] ?? f.arena.favorite} · rekor ${n(f.arena.favoriteBest)}`}</Text>
                </View>
              </Glass>
            ) : null}
          </In>
        </View>
      ),
      { glow: "split", mark: "edge" },
    );
  }

  /* ── KİŞİLİK ── */
  add(
    "persona",
    "violet",
    (u) => (
      <View style={{ flex: 1, justifyContent: "space-between" }}>
        <In i={0}>
          <Kicker u={u} color={TONES.violet.a}>{`${Y} tipin`}</Kicker>
        </In>
        <View style={{ alignItems: "center" }}>
          <In i={1} zoom>
            <View style={{ width: u(180), height: u(180), alignItems: "center", justifyContent: "center" }}>
              <Svg width={u(180)} height={u(180)} style={StyleSheet.absoluteFill}>
                <Defs>
                  <SvgLinear id="ring" x1="0" y1="0" x2="1" y2="1">
                    <Stop offset="0" stopColor={P.tileTones.cyan[0]} />
                    <Stop offset="1" stopColor={P.tileTones.pink[0]} />
                  </SvgLinear>
                </Defs>
                <Circle cx={u(90)} cy={u(90)} r={u(84)} stroke="url(#ring)" strokeWidth={u(5)} fill={withAlpha(P.onDark, 0.06)} />
                <Circle cx={u(90)} cy={u(90)} r={u(68)} stroke={withAlpha(P.onDark, 0.16)} strokeWidth={1} fill="none" strokeDasharray={`${u(3)} ${u(6)}`} />
              </Svg>
              {photo ? (
                <>
                  <View style={{ width: u(150), height: u(150), borderRadius: u(75), overflow: "hidden" }}>
                    <SlideImage source={{ uri: photo }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                  </View>
                  <View style={{ position: "absolute", right: u(8), bottom: u(8), width: u(52), height: u(52), borderRadius: u(26), backgroundColor: P.onDark, alignItems: "center", justifyContent: "center", borderWidth: 4, borderColor: INK_DEEP }}>
                    <Ionicons name={PERSONA_ICONS[data.persona.key]} size={u(24)} color={INK_DEEP} />
                  </View>
                </>
              ) : (
                <Ionicons name={PERSONA_ICONS[data.persona.key]} size={u(66)} color={P.onDark} />
              )}
            </View>
          </In>
          <In i={2} style={{ alignItems: "center", marginTop: u(22) }}>
            <Text style={[font(u, "label", 1.2), { color: TONES.violet.a, marginBottom: u(6) }]}>{upperTR(`${data.user.firstName}, sen bir`)}</Text>
            <Text style={[font(u, "poster", data.persona.title.length > 10 ? 0.72 : 0.9), { color: P.onDark, textAlign: "center" }]} numberOfLines={1} adjustsFontSizeToFit>
              {upperTR(data.persona.title)}
            </Text>
          </In>
        </View>
        <Title u={u} scale={0.82} start={3} style={{ textAlign: "center" }}>
          {data.persona.line}
        </Title>
      </View>
    ),
    { mark: "giant", hero: true },
  );

  /* ── KAPANIŞ KARTI ── */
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
              <LinearGradient colors={[withAlpha(TONES.violet.b, 0.6), withAlpha(TONES.pink.b, 0.38)]} start={{ x: 1, y: 0.5 }} end={{ x: 0, y: 0.5 }} style={StyleSheet.absoluteFill} />
              <SlideImage source={LOGO} style={{ position: "absolute", right: -u(60), bottom: -u(40), width: u(260), height: u(260), opacity: 0.1 }} resizeMode="contain" />
              {photo ? (
                <View style={{ height: u(210) }}>
                  <SlideImage source={{ uri: photo }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                  <LinearGradient colors={[withAlpha(INK_DEEP, 0.1), withAlpha(INK_DEEP, 0), withAlpha(INK_DEEP, 0.92)]} locations={[0, 0.4, 1]} style={StyleSheet.absoluteFill} />
                  <SlideImage source={LOGO} style={{ position: "absolute", top: u(14), right: u(14), width: u(46), height: u(46) }} resizeMode="contain" />
                </View>
              ) : null}
              <View style={{ padding: u(20), flex: 1, marginTop: photo ? -u(54) : 0 }}>
                {!photo ? (
                  <View style={[styles.row, { justifyContent: "space-between", alignItems: "flex-start", marginBottom: u(14) }]}>
                    <PlayerPhoto u={u} name={data.user.name} image={null} size={64} />
                    <SlideImage source={LOGO} style={{ width: u(46), height: u(46) }} resizeMode="contain" />
                  </View>
                ) : null}
                <Text style={[font(u, "label"), { color: P.onDarkMuted }]}>{upperTR(p ? [p.position, p.team?.name ?? p.teams[0]].filter(Boolean).join(" · ") : "ElitLig üyesi")}</Text>
                <Text style={[font(u, "hero", data.user.name.length > 14 ? 1.25 : 1.6), { color: P.onDark, marginTop: u(6) }]} numberOfLines={2}>
                  {data.user.name}
                </Text>
                <View style={[styles.row, { gap: u(8), marginTop: u(10), alignItems: "center" }]}>
                  <Ionicons name={PERSONA_ICONS[data.persona.key]} size={u(16)} color={TONES.pink.a} />
                  <Text style={[font(u, "row", 1.15), { color: TONES.pink.a }]}>{data.persona.title}</Text>
                  {p?.team?.champion ? <Pill u={u} color={P.medalGold[0]} icon="trophy">Şampiyon</Pill> : null}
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
                <Text style={[font(u, "body"), { color: P.onDarkMuted, marginTop: u(4) }]}>
                  {data.frozen ? "Kendi yılını ElitLig uygulamasında gör" : `${asOfNote(data)?.split(" · ")[0] ?? "Kendi yılını ElitLig uygulamasında gör"} · elitlig.com`}
                </Text>
              </View>
            </View>
          </In>
        </View>
      );
    },
    { glow: "split", mark: "low", hero: true },
  );

  return slides;
}

/* ───────────────────────── Parçalar ───────────────────────── */

function Divider({ u }: { u: Unit }) {
  return <View style={{ width: 1, alignSelf: "stretch", backgroundColor: withAlpha(P.onDark, 0.12), marginVertical: u(2) }} />;
}

function VenueRow({ u, label, r }: { u: Unit; label: string; r: { w: number; d: number; l: number } }) {
  const total = r.w + r.d + r.l;
  return (
    <View style={[styles.row, { alignItems: "center", gap: u(10) }]}>
      <Text style={[font(u, "row"), { color: P.onDark, width: u(66) }]}>{label}</Text>
      <View style={{ flex: 1 }}>
        <SplitBar u={u} height={8} parts={[{ value: r.w, color: P.win }, { value: r.d, color: P.draw }, { value: r.l, color: P.loss }]} />
      </View>
      <Text style={[font(u, "num", 1.05), { color: P.onDarkMuted, width: u(48), textAlign: "right" }]}>{total ? `${r.w}-${r.d}-${r.l}` : "–"}</Text>
    </View>
  );
}

function TeamName({ u, name, mine, align = "left" }: { u: Unit; name: string; mine: boolean; align?: "left" | "right" }) {
  return (
    <View style={{ width: u(86), alignItems: align === "left" ? "flex-start" : "flex-end" }}>
      {mine ? <Text style={[font(u, "micro"), { color: TONES.violet.a, marginBottom: u(4) }]}>SENİN TAKIMIN</Text> : <View style={{ height: u(12) }} />}
      <Text style={[font(u, "name", 0.95), { color: mine ? P.onDark : P.onDarkMuted, textAlign: align }]} numberOfLines={2}>
        {name}
      </Text>
    </View>
  );
}

/** Arma: takım logosu ya da baş harfli kalkan; şampiyonsa altın kenar + kupa. */
function Crest({ u, name, logo, size, champion }: { u: Unit; name: string | null; logo: string | null; size: number; champion?: boolean }) {
  const uri = logo ? mediaUrl(logo) : null;
  const S = u(size);
  const ring = champion ? P.medalGold : ([TONES.cyan.a, TONES.violet.a] as const);
  return (
    <View style={{ width: S, height: S }}>
      {uri ? (
        <LinearGradient colors={ring} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: S, height: S, borderRadius: S / 2, padding: u(size > 60 ? 3 : 2) }}>
          <View style={{ flex: 1, borderRadius: S / 2, overflow: "hidden", backgroundColor: P.onDark, alignItems: "center", justifyContent: "center" }}>
            <SlideImage source={{ uri }} style={{ width: "82%", height: "82%" }} resizeMode="contain" />
          </View>
        </LinearGradient>
      ) : (
        <Svg width={S} height={S} viewBox="0 0 100 100">
          <Defs>
            <SvgLinear id={`cr${size}`} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={ring[0]} />
              <Stop offset="1" stopColor={ring[1]} />
            </SvgLinear>
          </Defs>
          <Path d="M50 4 L90 18 L86 58 C82 78 66 90 50 97 C34 90 18 78 14 58 L10 18 Z" fill={`url(#cr${size})`} />
          <Path d="M50 12 L82 23 L79 57 C76 73 63 83 50 89 C37 83 24 73 21 57 L18 23 Z" fill={INK_DEEP} fillOpacity={0.55} />
          <SvgText x="50" y="62" fontSize={initials(name).length > 1 ? 30 : 36} fontFamily={font(u, "mega").fontFamily} fill={P.onDark} textAnchor="middle">
            {initials(name)}
          </SvgText>
        </Svg>
      )}
      {champion ? (
        <View style={{ position: "absolute", right: -u(4), bottom: -u(2), width: u(34), height: u(34), borderRadius: u(17), backgroundColor: P.medalGold[1], alignItems: "center", justifyContent: "center", borderWidth: 3, borderColor: INK_DEEP }}>
          <Ionicons name="trophy" size={u(16)} color={P.medalInk} />
        </View>
      ) : null}
    </View>
  );
}

/** Oyuncu fotoğrafı ya da baş harfli rozet; degrade halka. */
function PlayerPhoto({ u, name, image, size, ring = 3 }: { u: Unit; name: string; image: string | null; size: number; ring?: number }) {
  const uri = image ? mediaUrl(image) : null;
  return (
    <LinearGradient colors={[TONES.cyan.a, TONES.pink.a]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: u(size), height: u(size), borderRadius: u(size / 2), padding: u(ring) }}>
      <View style={{ flex: 1, borderRadius: u(size / 2), overflow: "hidden", backgroundColor: INK, alignItems: "center", justifyContent: "center" }}>
        {uri ? <SlideImage source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : <Text style={[font(u, "title", size / 70), { color: P.onDark }]}>{initials(name)}</Text>}
      </View>
    </LinearGradient>
  );
}

/**
 * Kahraman fotoğraf: karenin üstünü kaplar, alta doğru mürekkebe erir; üstte
 * tonun ışığı. Künye okunsun diye tepe hafif koyulaştırılır.
 */
function HeroPhoto({ u, uri, height, tint }: { u: Unit; uri: string; height: number; tint: string }) {
  return (
    <View style={{ position: "absolute", left: 0, right: 0, top: 0, height: u(height) }}>
      <SlideImage source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      <LinearGradient colors={[withAlpha(tint, 0.35), withAlpha(tint, 0)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.6 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={[withAlpha(INK_DEEP, 0.55), withAlpha(INK_DEEP, 0), withAlpha(INK_DEEP, 0.35), INK_DEEP]} locations={[0, 0.25, 0.65, 1]} style={StyleSheet.absoluteFill} />
    </View>
  );
}

/** Tam ekran gol klibi: sessiz, döngüde; paylaşım anında kapak karesi (video yakalanamaz). */
function ClipBackdrop({ u, clip, still }: { u: Unit; clip: WrappedClip; still: boolean }) {
  const poster = clip.poster ? (mediaUrl(clip.poster) ?? clip.poster) : null;
  return (
    <View style={StyleSheet.absoluteFill}>
      {still || !clip.url ? poster ? <SlideImage source={{ uri: poster }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null : <ClipVideo url={mediaUrl(clip.url) ?? clip.url} />}
      <LinearGradient colors={[withAlpha(INK_DEEP, 0.55), withAlpha(INK_DEEP, 0), withAlpha(INK_DEEP, 0.2), withAlpha(INK_DEEP, 0.92)]} locations={[0, 0.22, 0.5, 0.86]} style={StyleSheet.absoluteFill} />
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: u(6), backgroundColor: TONES.pink.a }} />
    </View>
  );
}

function ClipVideo({ url }: { url: string }) {
  const player = useVideoPlayer(url, (pl) => {
    pl.loop = true;
    pl.muted = true;
    pl.play();
  });
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} surfaceType="textureView" />;
}

/**
 * Tek kareyi verilen genişlikte çizer (9:16).
 * `still`: animasyonsuz son hâl; `phaseMs`: animasyonun o milisaniyesinde donuk
 * hâl (yakalama, "tüm seri" videosunun ara görüntüleri).
 */
export function WrappedCanvas({ slide, width, index, total, capturing, still, phaseMs, tracker }: { slide: SlideDef; width: number; index: number; total: number; capturing?: boolean; still?: boolean; phaseMs?: number | null; tracker?: ImageTracker | null }) {
  const u = unitFor(width);
  const phase = phaseMs ?? (still ? FINAL_MS : null);
  return (
    <ImageTrackerContext.Provider value={tracker ?? null}>
      <StillContext.Provider value={phase}>
        <View style={{ width, height: (width * 16) / 9 }}>{slide.render(u, { index, total, capturing: capturing || phase != null })}</View>
      </StillContext.Provider>
    </ImageTrackerContext.Provider>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row" },
  mast: { position: "absolute", flexDirection: "row", justifyContent: "space-between", alignItems: "center", zIndex: 2 },
  foot: { position: "absolute", flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
});
