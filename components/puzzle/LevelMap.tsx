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
 * 2026-12 v8 "SADE": harita açık zeminde. Yol açık gri şerit; geçilen kısım
 * oyunun renginde, kalan kesik gri. Düğümler düz daire: geçilen oyunun
 * renginde, sıradaki büyük ve halkalı, kilitli açık gri; her 10. kupa
 * düğümü koyu tonda altın kupalı. Pankart beyaz hap, yazılar koyu mürekkep.
 * Mekân renkleri (mapPalette) artık yalnız pankart altyazısında (mekân adı).
 *
 * 2026-12 v9: GÜNDÜZ "ATÖLYE" aynı kıvrımlı yol, düğümlerin altında koyu
 * ton dudak. GECE "GECE MAÇI" bir TAKTİK TAHTASI: zeminde silik saha
 * çizgileri (WorldBackdrop), geçilen bölümler arasında oyunun renginde düz
 * PAS OKLARI, kalanlar kesik çizgi; sıradaki bölüm neon daire, rakamı dar
 * italik.
 *
 * NEDEN TERS FLATLIST: yol aşağıdan yukarı okunur (bölüm 1 en altta) ve
 * açılışta oyuncunun bulunduğu yere kaydırılır; sabit satır yüksekliği
 * (getItemLayout) 300+ bölümde de akıcı tutar. Her satır yolun kendi
 * parçasını çizer (alt komşuyla orta noktada, dikey teğetle birleşir).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useCallback, useEffect, useMemo, useRef } from "react";
import { FlatList, StyleSheet, Text, View, useWindowDimensions, type CellRendererProps } from "react-native";
import Svg, { Circle, G, Path } from "react-native-svg";

import { Bob } from "@/components/gamehome/GameMotion";
import { GameText } from "@/components/gamehub/HubKit";
import { Touchable } from "@/components/ui";
import { WP, gameColor, gameDeep } from "@/lib/game/worldPalette";
import { MAP_COMMON as M, zoneOf, type MapZone } from "@/lib/puzzle/mapPalette";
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
  // Gece (taktik tahtası): düğümden düğüme düz çizgi; satır sınırını kestiği nokta.
  const xp = level === 1 ? xn : nodeX(level - 1, g);
  const xbS = xn + ((xp - xn) * (h - ROW * 0.5)) / h;
  const xaS = xn + ((nodeX(level + 1, g) - xn) * (ROW * 0.5)) / rowHeight(level + 1);
  return { h, xn, xa, xb, lower, upper, full: `${lower} C ${xn} ${ROW * 0.25}, ${xa} ${ROW * 0.25}, ${xa} 0`, xbS, xaS };
}

/* ═══════════════════════ satır ═══════════════════════ */

const LevelRow = React.memo(function LevelRow({ row, geo, game, side, onPlay, avatar }: { row: Row; geo: Geo; game: string | null; side: number; onPlay: (level: number) => void; avatar: string | null }) {
  const zone = zoneOf(row.level, game);
  const color = gameColor(game);
  const deep = gameDeep(game);
  const { h, xn, lower, upper, full, xbS, xaS } = roadPaths(row.level, geo);
  const size = row.state === "current" ? NODE_CURRENT : row.level % 10 === 0 ? NODE_BOSS : NODE;
  const w = geo.w;
  const lowerDone = row.state !== "locked";
  const upperDone = row.state === "done";
  const tierStart = (row.level - 1) % 20 === 0;

  return (
    <View style={[styles.row, { height: h }]}>
      <Svg width={w} height={h + OVER} style={[styles.rowSvg, { top: -OVER }]} pointerEvents="none">
        <G transform={`translate(0 ${OVER})`}>
          {WP.night ? (
            <PassLines x={xn} xb={row.level === 1 ? null : xbS} xa={xaS} h={h} r={size / 2} lowerDone={lowerDone} upperDone={upperDone} color={color} />
          ) : (
            <Road full={full} lower={lower} upper={upper} lowerDone={lowerDone} upperDone={upperDone} color={color} />
          )}
        </G>
      </Svg>
      {tierStart ? <TierBanner level={row.level} zone={zone} width={w} side={side} /> : null}
      <LevelNode row={row} x={xn} color={color} deep={deep} onPlay={onPlay} avatar={avatar} />
    </View>
  );
});

/* ═══════════════════════ yol ═══════════════════════ */

/** Yol: açık gri şerit; geçilen kısım oyunun renginde, kalan kesik gri. */
function Road({ full, lower, upper, lowerDone, upperDone, color }: { full: string; lower: string; upper: string; lowerDone: boolean; upperDone: boolean; color: string }) {
  const part = (d: string, done: boolean) =>
    done ? (
      <Path d={d} stroke={color} strokeWidth={8} fill="none" strokeLinecap="round" />
    ) : (
      <Path d={d} stroke={WP.dash} strokeWidth={5} strokeDasharray="1 11" fill="none" strokeLinecap="round" />
    );
  return (
    <G>
      <Path d={full} stroke={WP.road} strokeWidth={ROAD} fill="none" />
      {part(lower, lowerDone)}
      {part(upper, upperDone)}
    </G>
  );
}

/** Gece: düz pas çizgileri; geçilen bölüme oyunun renginde ok. */
function PassLines({ x, xb, xa, h, r, lowerDone, upperDone, color }: { x: number; xb: number | null; xa: number; h: number; r: number; lowerDone: boolean; upperDone: boolean; color: string }) {
  const y = ROW * 0.5;
  let lowerEl: React.ReactNode = null;
  if (xb != null) {
    const dx = x - xb;
    const dy = y - h;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const ex = x - ux * (r + 3);
    const ey = y - uy * (r + 3);
    if (lowerDone) {
      const bx = ex - ux * 13;
      const by = ey - uy * 13;
      lowerEl = (
        <G>
          <Path d={`M ${xb} ${h} L ${bx} ${by}`} stroke={color} strokeWidth={3.5} />
          <Path d={`M ${ex} ${ey} L ${bx - uy * 7} ${by + ux * 7} L ${bx + uy * 7} ${by - ux * 7} Z`} fill={color} />
        </G>
      );
    } else {
      lowerEl = <Path d={`M ${xb} ${h} L ${x} ${y}`} stroke={WP.dash} strokeWidth={2.5} strokeDasharray="3 7" />;
    }
  }
  return (
    <G>
      {lowerEl}
      <Path d={`M ${x} ${y} L ${xa} 0`} stroke={upperDone ? color : WP.dash} strokeWidth={upperDone ? 3.5 : 2.5} strokeDasharray={upperDone ? undefined : "3 7"} />
    </G>
  );
}

/* ═══════════════════════ düğüm ═══════════════════════ */

/** Düğüm kutusu genişliği. */
const BOX = 120;

function LevelNode({ row, x, color, deep, onPlay, avatar }: { row: Row; x: number; color: string; deep: string; onPlay: (level: number) => void; avatar: string | null }) {
  const isCurrent = row.state === "current";
  const locked = row.state === "locked";
  const done = row.state === "done";
  const boss = row.level % 10 === 0;
  const hard = !boss && row.level % 5 === 0;
  const size = isCurrent ? NODE_CURRENT : boss ? NODE_BOSS : NODE;
  const top = ROW / 2 - size / 2;

  return (
    <View pointerEvents="box-none" style={[styles.nodeWrap, { left: x - BOX / 2, top: top - 26, height: size + 52 }]}>
      {isCurrent ? <Halo size={size} color={color} /> : null}
      <Touchable
        onPress={() => !locked && onPlay(row.level)}
        disabled={locked}
        haptic="selection"
        feedback="icon"
        style={[styles.node, { width: size, height: size, marginTop: 26 }]}
        accessibilityRole="button"
        accessibilityLabel={`${row.level}. bölüm${boss ? ", süper zor, kupa bölümü" : hard ? ", zor" : ""}${done ? `, ${row.stars} yıldız` : locked ? ", kilitli" : ", oyna"}`}
      >
        <NodeArt size={size} state={row.state} boss={boss} color={color} deep={deep} />
        {boss ? (
          <View style={styles.bossIcon} pointerEvents="none">
            <Ionicons name="trophy" size={size * 0.42} color={locked ? WP.lockedInk : WP.star} />
          </View>
        ) : locked ? (
          <View style={styles.nodeCenter} pointerEvents="none">
            <Ionicons name="lock-closed" size={18} color={WP.lockedInk} />
          </View>
        ) : (
          <View style={styles.nodeCenter} pointerEvents="none">
            <Text style={[styles.nodeText, isCurrent && styles.nodeTextCurrent, done && WP.night && styles.nodeTextDoneN]} numberOfLines={1} {...textScale.badge}>
              {row.level}
            </Text>
          </View>
        )}
      </Touchable>
      {boss ? (
        <View pointerEvents="none" style={[styles.bossRibbon, { top: 26 + size - 10 }, locked ? styles.bossRibbonLocked : { backgroundColor: WP.ink }]}>
          <Text style={[styles.bossRibbonText, locked && { color: WP.soft }]} {...textScale.badge}>{row.level}</Text>
        </View>
      ) : null}
      {done ? (
        <View pointerEvents="none" style={[styles.stars, { top: 26 - 14 }]}>
          <StarArc lit={row.stars} />
        </View>
      ) : null}
      {hard && !locked ? (
        <View pointerEvents="none" style={[styles.flame, { top: 26 - 2, left: BOX / 2 + size / 2 - 14 }]}>
          <Ionicons name="flame" size={11} color={WP.white} />
        </View>
      ) : null}
      {isCurrent ? <AvatarPin avatar={avatar} /> : null}
    </View>
  );
}

/**
 * Düz daire düğüm. Gündüz: oyunun renginde, altında koyu ton dudak; sıradaki
 * beyaz halkalı; kupa koyu tonda; kilitli açık gri. Gece: geçilen oyunun
 * renginde, sıradaki neon, kilitli koyu daire + ince çerçeve.
 */
const NodeArt = React.memo(function NodeArt({ size, state, boss, color, deep }: { size: number; state: Row["state"]; boss: boolean; color: string; deep: string }) {
  const c = size / 2;
  const locked = state === "locked";
  const current = state === "current";
  if (WP.night) {
    return (
      <Svg width={size} height={size}>
        {locked ? (
          <>
            <Circle cx={c} cy={c} r={c - 0.5} fill={WP.lockedEdge} />
            <Circle cx={c} cy={c} r={c - 2} fill={WP.locked} />
          </>
        ) : (
          <Circle cx={c} cy={c} r={c - 0.5} fill={current ? WP.current : boss ? deep : color} />
        )}
      </Svg>
    );
  }
  const r = c - 2.5;
  return (
    <Svg width={size} height={size}>
      <Circle cx={c} cy={c + 2} r={r} fill={locked ? WP.lockedEdge : deep} />
      <Circle cx={c} cy={c - 2} r={r} fill={locked ? WP.locked : boss ? deep : color} />
      {current ? <Circle cx={c} cy={c - 2} r={r - 6} fill="none" stroke={WP.white} strokeWidth={3} /> : null}
    </Svg>
  );
});

/** Sıradaki düğümün çevresinde soluk halka (gündüz oyunun renginde, gece neon). */
function Halo({ size, color }: { size: number; color: string }) {
  const d = size * 1.6;
  return (
    <View pointerEvents="none" style={[styles.halo, { width: d, height: d, top: 26 + size / 2 - d / 2, left: BOX / 2 - d / 2 }]}>
      <Svg width={d} height={d}>
        <Circle cx={d / 2} cy={d / 2} r={d / 2 - 2} fill={WP.night ? WP.current : color} opacity={WP.night ? 0.12 : 0.14} />
      </Svg>
    </View>
  );
}

/** Üç yıldız yayı (ortadaki büyük); kazanılmayan yıldız açık gri. */
const StarArc = React.memo(function StarArc({ lit }: { lit: number }) {
  return (
    <View style={styles.arc}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={{ marginTop: i === 1 ? 0 : 5 }}>
          <Ionicons name="star" size={i === 1 ? 22 : 17} color={i < lit ? WP.star : WP.lockedEdge} />
        </View>
      ))}
    </View>
  );
});

/** "SEN" iğnesi: düğümün ÜSTÜNDE süzülür (yan rafa ve komşu düğüme çarpmaz). */
function AvatarPin({ avatar }: { avatar: string | null }) {
  return (
    <View pointerEvents="none" style={styles.pinWrap}>
      <Bob amount={4}>
        <View style={styles.pin}>
          <Svg width={46} height={56} style={StyleSheet.absoluteFill}>
            <Path d="M 23 54 L 13 38 A 20 20 0 1 1 33 38 Z" fill={WP.pin} />
            <Circle cx={23} cy={22} r={18.5} fill={WP.pin} />
          </Svg>
          <View style={styles.pinFace}>
            {avatar ? (
              <Text style={styles.pinText} numberOfLines={1} {...textScale.badge}>{avatar}</Text>
            ) : (
              <Ionicons name="football" size={18} color={WP.night ? WP.bg : WP.white} />
            )}
          </View>
        </View>
      </Bob>
    </View>
  );
}

/* ═══════════════════════ pankart, kapı, sis ═══════════════════════ */

/** Her 20 bölümde bir: lig basamağının beyaz hapı (koyu yazı, mekân adı gri). */
function TierBanner({ level, zone, width, side }: { level: number; zone: MapZone; width: number; side: number }) {
  const bw = Math.min(280, width - side * 2 - 24);
  return (
    <View pointerEvents="none" style={[styles.banner, { top: ROW + (BANNER - 46) / 2 - 4 }]}>
      <View style={[styles.bannerBox, { width: bw }]}>
        <GameText size={17} ink={WP.ink}>
          {tierOf(level)}
        </GameText>
        <Text style={styles.bannerSub} numberOfLines={1} {...textScale.badge}>
          {zone.place} · {level}–{level + 19}
        </Text>
      </View>
    </View>
  );
}

/** Haritanın başı: yolun başladığı "Başlangıç" levhası. */
function StartGate({ geo }: { geo: Geo; game: string | null }) {
  const x = nodeX(1, geo);
  const w = geo.w;
  return (
    <View style={styles.gate}>
      <Svg width={w} height={GATE} style={StyleSheet.absoluteFill}>
        {WP.night ? (
          <Path d={`M ${x} 0 L ${x} 64`} stroke={WP.dash} strokeWidth={2.5} strokeDasharray="3 7" />
        ) : (
          <Path d={`M ${x} 0 L ${x} 64`} stroke={WP.road} strokeWidth={ROAD} strokeLinecap="round" />
        )}
      </Svg>
      <View style={[styles.gateTag, { left: x - 60 }]}>
        <GameText size={15} ink={WP.soft}>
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
  nodeCenter: { position: "absolute", left: 0, right: 0, top: 0, bottom: WP.night ? 0 : 4, alignItems: "center", justifyContent: "center" },
  bossIcon: { position: "absolute", left: 0, right: 0, top: 0, bottom: 4, alignItems: "center", justifyContent: "center" },
  nodeText: { ...type.h1, fontFamily: fonts.heading, color: WP.white },
  nodeTextCurrent: WP.night ? { ...type.scoreMd, fontFamily: fonts.gameBlack, color: WP.currentInk } : { ...type.h1, fontFamily: fonts.heading, color: WP.white },
  nodeTextDoneN: { ...type.label, fontFamily: fonts.heading },
  arc: { flexDirection: "row", alignItems: "flex-start", gap: 0 },
  stars: { position: "absolute", alignItems: "center" },
  halo: { position: "absolute" },
  flame: { position: "absolute", width: 18, height: 18, borderRadius: radius.pill, backgroundColor: M.hardRim, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: WP.white },
  bossRibbon: { position: "absolute", minWidth: 40, paddingHorizontal: space.sm, height: 20, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  bossRibbonLocked: { backgroundColor: WP.locked },
  bossRibbonText: { ...type.numSmStrong, color: WP.white },
  pinWrap: { position: "absolute", top: -27, left: BOX / 2 - 23 },
  pin: { width: 46, height: 56 },
  pinFace: { position: "absolute", top: 7, left: 8, width: 30, height: 30, alignItems: "center", justifyContent: "center" },
  pinText: { ...type.labelSm, fontFamily: fonts.bold, color: WP.night ? WP.bg : WP.white },
  banner: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  bannerBox: { height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: WP.surface, borderWidth: 1, borderColor: WP.line },
  bannerSub: { ...type.micro, fontFamily: fonts.semibold, color: WP.soft, marginTop: -1 },
  gate: { height: GATE },
  gateTag: { position: "absolute", top: 74, width: 120, alignItems: "center" },
});
