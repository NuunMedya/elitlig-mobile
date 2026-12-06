/**
 * LİG YOLU HARİTASI — futbol dünyasında aşağıdan yukarı kıvrılan resimli yol.
 *
 * NE: her satır bir bölüm. Yol düğümden düğüme S kıvrımlarla akar; her 20
 * bölümde MEKÂN değişir (lib/puzzle/mapPalette): Mahalle Parkı'nın toprak
 * patikası, Sokak Sahası'nın asfaltı, Sahil'in iskelesi, Antrenman
 * Tesisi'nin koşu pisti, Kasaba Stadı'nın taş yolu, Stadyum Bölgesi'nin
 * meydanı … Altın Lig'in kırmızı halısı. İlk altı mekânın sırası oyuna göre
 * döner (`game`): her oyunun evi farklı bir dünyada başlar.
 *
 * 2026-11 v3 (v2 "sade" düz daireler ve şerit zemin çirkin bulundu):
 *   · Zemin: ana renk + yumuşak lekeler + çim tutamları (eğitim tesisinde
 *     biçilmiş saha şeritleri). Yol mekâna göre çizilir (kenar, dolgu, iç
 *     ışık, desen). Geçilen kısmın orta çizgisi ışıklı.
 *   · Dekor: satır başına 0–2 özenli parça (ağaç, bank, fener, gölet, ev,
 *     koni, merdiven, baraj mankenleri, top filesi, mini kale, tribün,
 *     projektör, skor tabelası, şemsiye, tekne, kupa …), yolun BOŞ yanında,
 *     üst satırın düğümünden de uzakta. Parçalar üst satıra taşabilir
 *     (aşağıdaki satır üstte çizilir: doğal derinlik).
 *   · Düğümler katmanlı: koyu kontur, beyaz halka, gradyan gövde, ışık
 *     lekesi; geçilende üstte üç yıldız yayı. Sıradaki büyük ve YEŞİL
 *     (OYNA), arkasında ışıma, üstünde süzülen "SEN" iğnesi. Kilitli soluk
 *     arduvaz + kilit. Her 5. turuncu halka (zor), her 10. KUPA düğümü
 *     (kırmızı gövde, altın halka, kupa, altında numara kurdelesi).
 *   · Düğümler `side` kadar kenardan uzak durur: ana sayfanın yan rafları
 *     yolun üstüne binmez.
 *
 * NEDEN TERS FLATLIST: yol aşağıdan yukarı okunur (bölüm 1 en altta) ve
 * açılışta oyuncunun bulunduğu yere kaydırılır; sabit satır yüksekliği
 * (getItemLayout) 300+ bölümde de akıcı tutar. Her satır yolun kendi
 * parçasını çizer (alt komşuyla orta noktada, dikey teğetle birleşir).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useCallback, useEffect, useMemo, useRef } from "react";
import { FlatList, StyleSheet, Text, View, useWindowDimensions, type CellRendererProps } from "react-native";
import Svg, { Circle, Defs, Ellipse, G, LinearGradient as SvgGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";

import { useGid } from "@/components/gamehome/GameArt";
import { Bob } from "@/components/gamehome/GameMotion";
import { GameText } from "@/components/gamehub/HubKit";
import { StarObj } from "@/components/gamehub/Objects";
import { Touchable } from "@/components/ui";
import { MAP_COMMON as M, MAP_LIGHT as L, zoneOf, type MapZone } from "@/lib/puzzle/mapPalette";
import { fonts, radius, space, textScale, type } from "@/theme";

const ROW = 108;
const NODE = 54;
const NODE_CURRENT = 68;
const NODE_BOSS = 64;
const ROAD = 34;
/** Bölge başlangıcındaki satırın altına eklenen pankart şeridi. */
const BANNER = 58;
/** Dekorun üst satıra taşabildiği yükseklik. */
const OVER = 76;
const rowHeight = (level: number) => ((level - 1) % 20 === 0 ? ROW + BANNER : ROW);
/** index (0 = 1. bölüm) satırının listedeki ofseti: her 20 satırda bir pankart şeridi. */
const rowOffset = (index: number) => ROW * index + BANNER * Math.floor((index + 19) / 20);
/** Başlangıç kapısının yüksekliği (listenin en altı). */
const GATE = 128;
/** Haritada açık bölümün ötesinde gösterilen kilitli bölüm sayısı. */
const AHEAD = 25;

/** Lig basamakları — her 20 bölüm bir basamak. */
export const LEAGUE_TIERS = [
  "Amatör Lig",
  "Mahalle Kupası",
  "Bölgesel Amatör Lig",
  "3. Lig",
  "2. Lig",
  "1. Lig",
  "Süper Lig",
  "Şampiyonlar Gecesi",
  "Elitlig",
];

export const tierOf = (level: number) => LEAGUE_TIERS[Math.min(LEAGUE_TIERS.length - 1, Math.floor((level - 1) / 20))];

interface Row {
  level: number;
  stars: number;
  state: "done" | "current" | "locked";
}

interface Geo {
  w: number;
  /** Düğüm merkezinin kenardan en az uzaklığı. */
  amp: number;
}

export function LevelMap({
  cleared,
  stars,
  onPlay,
  header,
  contentTop = 0,
  contentBottom = 0,
  avatar,
  game,
  side = 0,
}: {
  /** Geçilmiş son bölüm. */
  cleared: number;
  stars: Record<string, number>;
  onPlay: (level: number) => void;
  /** Eski imza (kullanılmıyor): düğüm rengi mekândan gelir. */
  tone?: string;
  header?: React.ReactElement | null;
  /** Üst şeridin altında kalan boşluk (harita şeridin altından kayar). */
  contentTop?: number;
  /** Alt şeridin (büyük OYNA düğmesi) kapladığı boşluk. */
  contentBottom?: number;
  /** Bulunduğun bölümün iğnesindeki baş harfler (yoksa top ikonu). */
  avatar?: string | null;
  /** Oyun anahtarı: mekân sırası oyuna göre döner. */
  game?: string | null;
  /** Yan rafların kapladığı genişlik (düğümler bunun içine girmez). */
  side?: number;
}) {
  const { width, height } = useWindowDimensions();
  const current = cleared + 1;
  const geo = useMemo<Geo>(() => ({ w: width, amp: Math.max(26, Math.min(width * 0.24, width / 2 - side - NODE_CURRENT / 2 - 2)) }), [side, width]);
  const data = useMemo<Row[]>(() => {
    const total = current + AHEAD;
    return Array.from({ length: total }, (_, i) => {
      const level = i + 1;
      return { level, stars: Number(stars[String(level)] || 0), state: level < current ? "done" : level === current ? "current" : "locked" };
    });
  }, [current, stars]);

  const listRef = useRef<FlatList<Row>>(null);
  const avatarRef = useRef(avatar ?? null);
  avatarRef.current = avatar ?? null;
  const renderItem = useCallback(
    ({ item }: { item: Row }) => <LevelRow row={item} geo={geo} game={game ?? null} side={side} onPlay={onPlay} avatar={item.state === "current" ? avatarRef.current : null} />,
    [game, geo, onPlay, side]
  );
  // Bulunduğun bölüme yumuşak kaydırma: düğüm iki şerit arasındaki boş alanın ortasına gelir.
  useEffect(() => {
    const id = setTimeout(() => {
      const free = Math.max(ROW, height - contentTop - contentBottom);
      const offset = rowOffset(current - 1) + GATE + rowHeight(current) - ROW / 2 - free * 0.42;
      listRef.current?.scrollToOffset({ offset: Math.max(0, offset), animated: true });
    }, 350);
    return () => clearTimeout(id);
  }, [contentBottom, contentTop, current, height]);
  return (
    <FlatList
      ref={listRef}
      data={data}
      inverted
      keyExtractor={(item) => String(item.level)}
      renderItem={renderItem}
      getItemLayout={(_, index) => ({ length: rowHeight(index + 1), offset: rowOffset(index), index })}
      // Alt satır üsttekinin üstünde çizilsin: dekor, yıldızlar ve "SEN" iğnesi yukarı taşar.
      CellRendererComponent={RowCell}
      initialScrollIndex={Math.max(0, current - 3)}
      initialNumToRender={12}
      removeClippedSubviews={false}
      windowSize={7}
      style={styles.list}
      contentContainerStyle={{ paddingTop: contentBottom, paddingBottom: contentTop }}
      onScrollToIndexFailed={() => undefined}
      ListHeaderComponent={<StartGate geo={geo} game={game ?? null} />}
      ListFooterComponent={header ?? <View style={{ height: ROW * 1.4 }} />}
      showsVerticalScrollIndicator={false}
    />
  );
}

/** Alt satırın hücresi üsttekinin üstünde çizilsin (taşan dekor ve iğne). */
function RowCell({ index, style, children, onLayout }: CellRendererProps<Row>) {
  return (
    <View style={[style, { zIndex: 100000 - index }]} onLayout={onLayout}>
      {children}
    </View>
  );
}

/* ═══════════════════════ geometri ═══════════════════════ */

const nodeX = (level: number, g: Geo) => g.w / 2 + Math.sin(level * 0.9) * g.amp;

/** Satırdaki yol parçası: alt orta nokta → düğüm → üst orta nokta (dikey teğetli S). */
function roadPaths(level: number, g: Geo) {
  const h = rowHeight(level);
  const xn = nodeX(level, g);
  const xb = level === 1 ? xn : (nodeX(level - 1, g) + xn) / 2;
  const xa = (xn + nodeX(level + 1, g)) / 2;
  const m = (h + ROW * 0.5) / 2;
  const lower = `M ${xb} ${h} C ${xb} ${m}, ${xn} ${m}, ${xn} ${ROW * 0.5}`;
  const upper = `M ${xn} ${ROW * 0.5} C ${xn} ${ROW * 0.25}, ${xa} ${ROW * 0.25}, ${xa} 0`;
  return { h, xn, xa, xb, lower, upper, full: `${lower} C ${xn} ${ROW * 0.25}, ${xa} ${ROW * 0.25}, ${xa} 0` };
}

/* ═══════════════════════ satır ═══════════════════════ */

const LevelRow = React.memo(function LevelRow({ row, geo, game, side, onPlay, avatar }: { row: Row; geo: Geo; game: string | null; side: number; onPlay: (level: number) => void; avatar: string | null }) {
  const zone = zoneOf(row.level, game);
  const { h, xn, lower, upper, full } = roadPaths(row.level, geo);
  const w = geo.w;
  const lowerDone = row.state !== "locked";
  const upperDone = row.state === "done";
  const tierStart = (row.level - 1) % 20 === 0;

  return (
    <View style={[styles.row, { height: h }]}>
      <Svg width={w} height={h + OVER} style={[styles.rowSvg, { top: -OVER }]} pointerEvents="none">
        <G transform={`translate(0 ${OVER})`}>
          <Road full={full} lower={lower} upper={upper} lowerDone={lowerDone} upperDone={upperDone} />
        </G>
      </Svg>
      {tierStart ? <TierBanner level={row.level} zone={zone} width={w} side={side} /> : null}
      <LevelNode row={row} x={xn} zone={zone} onPlay={onPlay} avatar={avatar} />
    </View>
  );
});

/* ═══════════════════════ yol ═══════════════════════ */

/** Işık yolu: yumuşak hale + cam şerit; geçilen kısım altın ışık, kalan kesik beyaz. */
function Road({ full, lower, upper, lowerDone, upperDone }: { full: string; lower: string; upper: string; lowerDone: boolean; upperDone: boolean }) {
  const part = (d: string, done: boolean) =>
    done ? (
      <G>
        <Path d={d} stroke={L.doneGlow} strokeWidth={16} fill="none" />
        <Path d={d} stroke={L.done} strokeWidth={6} fill="none" strokeLinecap="round" />
      </G>
    ) : (
      <Path d={d} stroke={L.dash} strokeWidth={4} strokeDasharray="1 11" fill="none" strokeLinecap="round" />
    );
  return (
    <G>
      <Path d={full} stroke={L.glow} strokeWidth={ROAD + 22} fill="none" />
      <Path d={full} stroke={L.road} strokeWidth={ROAD} fill="none" />
      <Path d={full} stroke={L.roadCore} strokeWidth={ROAD - 14} fill="none" />
      {part(lower, lowerDone)}
      {part(upper, upperDone)}
    </G>
  );
}

/* ═══════════════════════ düğüm ═══════════════════════ */

/** Düğüm kutusu genişliği. */
const BOX = 120;

function LevelNode({ row, x, zone, onPlay, avatar }: { row: Row; x: number; zone: MapZone; onPlay: (level: number) => void; avatar: string | null }) {
  const isCurrent = row.state === "current";
  const locked = row.state === "locked";
  const done = row.state === "done";
  const boss = row.level % 10 === 0;
  const hard = !boss && row.level % 5 === 0;
  const size = isCurrent ? NODE_CURRENT : boss ? NODE_BOSS : NODE;
  const top = ROW / 2 - size / 2;

  return (
    <View pointerEvents="box-none" style={[styles.nodeWrap, { left: x - BOX / 2, top: top - 26, height: size + 52 }]}>
      {isCurrent ? <Halo size={size} /> : null}
      <Touchable
        onPress={() => !locked && onPlay(row.level)}
        disabled={locked}
        haptic="selection"
        feedback="icon"
        style={[styles.node, { width: size, height: size + 6, marginTop: 26 }]}
        accessibilityRole="button"
        accessibilityLabel={`${row.level}. bölüm${boss ? ", süper zor, kupa bölümü" : hard ? ", zor" : ""}${done ? `, ${row.stars} yıldız` : locked ? ", kilitli" : ", oyna"}`}
      >
        <NodeArt size={size} state={row.state} boss={boss} hard={hard} zone={zone} />
        {boss ? (
          <View style={styles.bossIcon} pointerEvents="none">
            <Ionicons name="trophy" size={size * 0.4} color={locked ? L.lockedInk : M.cup} />
          </View>
        ) : locked ? (
          <View style={styles.nodeCenter} pointerEvents="none">
            <Ionicons name="lock-closed" size={18} color={L.lockedInk} />
          </View>
        ) : (
          <View style={styles.nodeCenter} pointerEvents="none">
            <Text style={[styles.nodeText, isCurrent && styles.nodeTextCurrent]} numberOfLines={1} {...textScale.badge}>
              {row.level}
            </Text>
          </View>
        )}
      </Touchable>
      {boss ? (
        <View pointerEvents="none" style={[styles.bossRibbon, { top: 26 + size - 8 }, locked && styles.bossRibbonLocked]}>
          <Text style={styles.bossRibbonText} {...textScale.badge}>{row.level}</Text>
        </View>
      ) : null}
      {done ? (
        <View pointerEvents="none" style={[styles.stars, { top: 26 - 14 }]}>
          <StarArc lit={row.stars} />
        </View>
      ) : null}
      {hard && !locked ? (
        <View pointerEvents="none" style={[styles.flame, { top: 26 - 2, left: BOX / 2 + size / 2 - 14 }]}>
          <Ionicons name="flame" size={11} color={M.white} />
        </View>
      ) : null}
      {isCurrent ? <AvatarPin avatar={avatar} /> : null}
    </View>
  );
}

/** Parlak küre düğüm: temas gölgesi · (zor/kupa) renkli çerçeve · küre gövde · parlama. Kontur yok. */
const NodeArt = React.memo(function NodeArt({ size, state, boss, hard, zone }: { size: number; state: Row["state"]; boss: boolean; hard: boolean; zone: MapZone }) {
  const g = useGid("node");
  const c = size / 2;
  const locked = state === "locked";
  const current = state === "current";
  const stops = locked ? L.locked : current ? M.current : boss ? M.boss : zone.node;
  const bezel = !locked && (boss || hard) ? (boss ? L.gold : L.hard) : null;
  const inset = bezel ? (boss ? 5 : 4) : 0;
  return (
    <Svg width={size} height={size + 6}>
      <Defs>
        <RadialGradient id={`${g}b`} cx="0.38" cy="0.3" r="0.78" fx="0.38" fy="0.3">
          <Stop offset="0" stopColor={stops[0]} />
          <Stop offset="0.5" stopColor={stops[1]} />
          <Stop offset="1" stopColor={stops[2]} />
        </RadialGradient>
        {bezel ? (
          <SvgGradient id={`${g}r`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={bezel[0]} />
            <Stop offset="0.5" stopColor={bezel[1]} />
            <Stop offset="1" stopColor={bezel[2]} />
          </SvgGradient>
        ) : null}
        <RadialGradient id={`${g}s`} cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor={L.shadow} stopOpacity={locked ? 0.18 : 0.36} />
          <Stop offset="1" stopColor={L.shadow} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id={`${g}h`} cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor={L.white} stopOpacity={locked ? 0.6 : 0.95} />
          <Stop offset="1" stopColor={L.white} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Ellipse cx={c} cy={size + 1} rx={c * 0.85} ry={5} fill={`url(#${g}s)`} />
      {bezel ? <Circle cx={c} cy={c} r={c - 0.5} fill={`url(#${g}r)`} /> : null}
      <Circle cx={c} cy={c} r={c - 0.5 - inset} fill={`url(#${g}b)`} />
      <Ellipse cx={c - c * 0.24} cy={c - c * 0.44} rx={c * 0.4} ry={c * 0.2} fill={`url(#${g}h)`} />
    </Svg>
  );
});

/** Sıradaki düğümün arkasındaki ışıma. */
function Halo({ size }: { size: number }) {
  const g = useGid("halo");
  const d = size * 1.9;
  return (
    <View pointerEvents="none" style={[styles.halo, { width: d, height: d, top: 26 + size / 2 - d / 2, left: BOX / 2 - d / 2 }]}>
      <Svg width={d} height={d}>
        <Defs>
          <RadialGradient id={g} cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0.35" stopColor={M.halo} />
            <Stop offset="1" stopColor={M.haloClear} />
          </RadialGradient>
        </Defs>
        <Circle cx={d / 2} cy={d / 2} r={d / 2} fill={`url(#${g})`} />
      </Svg>
    </View>
  );
}

/** Üç yıldız yayı (ortadaki büyük); kazanılmayan yıldız soluk. */
const StarArc = React.memo(function StarArc({ lit }: { lit: number }) {
  return (
    <View style={styles.arc}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={{ opacity: i < lit ? 1 : 0.32, marginTop: i === 1 ? 0 : 5 }}>
          <StarObj size={i === 1 ? 24 : 19} />
        </View>
      ))}
    </View>
  );
});

/** "SEN" iğnesi: düğümün ÜSTÜNDE süzülür (yan rafa ve komşu düğüme çarpmaz). */
function AvatarPin({ avatar }: { avatar: string | null }) {
  const g = useGid("pin");
  return (
    <View pointerEvents="none" style={styles.pinWrap}>
      <Bob amount={4}>
        <View style={styles.pin}>
          <Svg width={46} height={56} style={StyleSheet.absoluteFill}>
            <Defs>
              <SvgGradient id={g} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={M.avatar[0]} />
                <Stop offset="1" stopColor={M.avatar[1]} />
              </SvgGradient>
            </Defs>
            <Path d="M 23 54 L 13 38 A 20 20 0 1 1 33 38 Z" fill={M.avatarEdge} />
            <Circle cx={23} cy={22} r={18.5} fill={M.white} />
            <Circle cx={23} cy={22} r={15.5} fill={`url(#${g})`} />
            <Ellipse cx={18} cy={14} rx={7} ry={3.5} fill={M.white} opacity={0.35} />
          </Svg>
          <View style={styles.pinFace}>
            {avatar ? (
              <Text style={styles.pinText} numberOfLines={1} {...textScale.badge}>{avatar}</Text>
            ) : (
              <Ionicons name="football" size={18} color={M.white} />
            )}
          </View>
        </View>
      </Bob>
    </View>
  );
}

/* ═══════════════════════ pankart, kapı, sis ═══════════════════════ */

/** Her 20 bölümde bir: lig basamağının cam levhası (mekân renginde). */
function TierBanner({ level, zone, width, side }: { level: number; zone: MapZone; width: number; side: number }) {
  const bw = Math.min(280, width - side * 2 - 24);
  return (
    <View pointerEvents="none" style={[styles.banner, { top: ROW + (BANNER - 46) / 2 - 4 }]}>
      <View style={[styles.bannerBox, { width: bw }]}>
        <Svg width={bw} height={46} style={StyleSheet.absoluteFill}>
          <Defs>
            <SvgGradient id={`ban${level}`} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={zone.banner[0]} />
              <Stop offset="1" stopColor={zone.banner[1]} />
            </SvgGradient>
            <SvgGradient id={`banG${level}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={L.white} stopOpacity={0.4} />
              <Stop offset="0.5" stopColor={L.white} stopOpacity={0} />
            </SvgGradient>
          </Defs>
          <Rect x={0} y={0} width={bw} height={46} rx={23} fill={`url(#ban${level})`} />
          <Rect x={0} y={0} width={bw} height={46} rx={23} fill={`url(#banG${level})`} />
        </Svg>
        <GameText size={19} black>
          {tierOf(level)}
        </GameText>
        <Text style={styles.bannerSub} numberOfLines={1} {...textScale.badge}>
          {zone.place} · {level}–{level + 19}
        </Text>
      </View>
    </View>
  );
}

/** Haritanın başı: yolun doğduğu ışık havuzu ve "Başlangıç" levhası. */
function StartGate({ geo }: { geo: Geo; game: string | null }) {
  const g = useGid("gate");
  const x = nodeX(1, geo);
  const w = geo.w;
  return (
    <View style={styles.gate}>
      <Svg width={w} height={GATE} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id={`${g}p`} cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0" stopColor={L.white} stopOpacity={0.45} />
            <Stop offset="0.6" stopColor={L.white} stopOpacity={0.12} />
            <Stop offset="1" stopColor={L.white} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Path d={`M ${x} 0 L ${x} 70`} stroke={L.glow} strokeWidth={ROAD + 22} />
        <Path d={`M ${x} 0 L ${x} 70`} stroke={L.road} strokeWidth={ROAD} />
        <Ellipse cx={x} cy={78} rx={96} ry={30} fill={`url(#${g}p)`} />
      </Svg>
      <View style={[styles.gateTag, { left: x - 60 }]}>
        <GameText size={16} black>
          Başlangıç
        </GameText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { backgroundColor: "transparent" },
  row: { height: ROW, overflow: "visible" },
  rowSvg: { position: "absolute", left: 0 },
  nodeWrap: { position: "absolute", width: BOX, alignItems: "center" },
  node: { alignItems: "center" },
  nodeCenter: { position: "absolute", left: 0, right: 0, top: 0, bottom: 6, alignItems: "center", justifyContent: "center" },
  bossIcon: { position: "absolute", left: 0, right: 0, top: 0, bottom: 8, alignItems: "center", justifyContent: "center" },
  nodeText: { ...type.h1, fontFamily: fonts.gameBlack, color: M.ink, textShadowColor: M.inkShadow, textShadowOffset: { width: 0, height: 1.5 }, textShadowRadius: 3, paddingRight: 2 },
  nodeTextCurrent: { ...type.scoreMd, fontFamily: fonts.gameBlack, color: M.currentInk, textShadowColor: M.inkShadow, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 4 },
  arc: { flexDirection: "row", alignItems: "flex-start", gap: 0 },
  stars: { position: "absolute", alignItems: "center" },
  halo: { position: "absolute" },
  flame: { position: "absolute", width: 18, height: 18, borderRadius: radius.pill, backgroundColor: M.hardRim, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: M.white },
  bossRibbon: { position: "absolute", minWidth: 40, paddingHorizontal: space.sm, height: 20, borderRadius: radius.pill, backgroundColor: M.boss[2], alignItems: "center", justifyContent: "center" },
  bossRibbonLocked: { backgroundColor: L.locked[1] },
  bossRibbonText: { ...type.numSmStrong, color: M.white },
  pinWrap: { position: "absolute", top: -27, left: BOX / 2 - 23 },
  pin: { width: 46, height: 56 },
  pinFace: { position: "absolute", top: 7, left: 8, width: 30, height: 30, alignItems: "center", justifyContent: "center" },
  pinText: { ...type.labelSm, fontFamily: fonts.bold, color: M.white },
  banner: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  bannerBox: { height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: L.bannerRim, overflow: "hidden" },
  bannerSub: { ...type.micro, fontFamily: fonts.semibold, color: M.bannerInk, opacity: 0.92, marginTop: -2 },
  gate: { height: GATE },
  gateTag: { position: "absolute", top: 72, width: 120, alignItems: "center" },
});
