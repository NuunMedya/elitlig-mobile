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
 * 2026-12 v11 "3B": harita oyun evinin diliyle: üretilmiş çim zemin
 * (assets/game3d/grass), kenarlı krem patika, geçilen kısımda altın orta
 * şerit, kalanında beyaz kesik çizgi; yolun boş yanında 3B dekor (ağaç,
 * köşe bayrağı, bank, koni …); düğümler parlak 3B taşlar (geçilen yeşil,
 * sıradaki büyük mor + ışıma, her 5. turuncu, her 10. kırmızı kupa,
 * kilitli arduvaz + kilit), üstünde 3B yıldızlar; lig pankartı mor pano.
 *
 * NEDEN TERS FLATLIST: yol aşağıdan yukarı okunur (bölüm 1 en altta) ve
 * açılışta oyuncunun bulunduğu yere kaydırılır; sabit satır yüksekliği
 * (getItemLayout) 300+ bölümde de akıcı tutar. Her satır yolun kendi
 * parçasını çizer (alt komşuyla orta noktada, dikey teğetle birleşir).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useCallback, useEffect, useMemo, useRef } from "react";
import { FlatList, Image, StyleSheet, View, useWindowDimensions, type CellRendererProps } from "react-native";
import Svg, { Circle, Defs, Ellipse, G, LinearGradient as SvgGradient, Path, Stop } from "react-native-svg";

import { Bob } from "@/components/gamehome/GameMotion";
import { ToonPanel, ToonText } from "@/components/game3d/Toon";
import { ART3D, MAP_DECOR, TOON, type ToonTone } from "@/lib/game/toon";
import { Touchable } from "@/components/ui";
import { zoneOf, type MapZone } from "@/lib/puzzle/mapPalette";
import { radius, space } from "@/theme";

const ROW = 108;
const NODE = 54;
const NODE_CURRENT = 68;
const NODE_BOSS = 64;
const ROAD = 34;
/** Dekor boyu. */
const DECOR = 70;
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
    <View style={styles.fill}>
    <Image source={ART3D.grass} style={[StyleSheet.absoluteFill, styles.backdrop]} resizeMode="cover" />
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
    </View>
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

/** Satırın dekoru: her üç satırdan ikisinde, yolun boş yanında bir 3B parça (bölüme göre sabit). */
function decorOf(level: number, xn: number, w: number) {
  if (level % 3 === 0 || (level - 1) % 20 === 0) return null;
  const src = MAP_DECOR[(level * 5 + Math.floor(level / 7)) % MAP_DECOR.length];
  const leftSide = xn > w / 2;
  const size = DECOR + ((level * 13) % 3) * 8;
  const x = leftSide ? Math.max(4, xn - 150 - size / 2) : Math.min(w - size - 4, xn + 150 - size / 2);
  return { src, size, x, y: ROW * 0.5 - size * 0.75 + ((level * 7) % 3) * 6 };
}

const LevelRow = React.memo(function LevelRow({ row, geo, game, side, onPlay, avatar }: { row: Row; geo: Geo; game: string | null; side: number; onPlay: (level: number) => void; avatar: string | null }) {
  const zone = zoneOf(row.level, game);
  const { h, xn, lower, upper, full } = roadPaths(row.level, geo);
  const w = geo.w;
  const lowerDone = row.state !== "locked";
  const upperDone = row.state === "done";
  const tierStart = (row.level - 1) % 20 === 0;
  const decor = decorOf(row.level, xn, w);

  return (
    <View style={[styles.row, { height: h }]}>
      <Svg width={w} height={h + OVER} style={[styles.rowSvg, { top: -OVER }]} pointerEvents="none">
        <G transform={`translate(0 ${OVER})`}>
          <Road full={full} lower={lower} upper={upper} lowerDone={lowerDone} upperDone={upperDone} />
        </G>
      </Svg>
      {decor ? <Image source={decor.src} style={[styles.decor, { left: decor.x, top: decor.y, width: decor.size, height: decor.size }]} resizeMode="contain" /> : null}
      {tierStart ? <TierBanner level={row.level} zone={zone} width={w} side={side} /> : null}
      <LevelNode row={row} x={xn} onPlay={onPlay} avatar={avatar} />
    </View>
  );
});

/* ═══════════════════════ yol ═══════════════════════ */

/** Patika: gölge + kenar + krem dolgu; geçilen kısımda altın orta şerit, kalanında beyaz kesik çizgi. */
function Road({ full, lower, upper, lowerDone, upperDone }: { full: string; lower: string; upper: string; lowerDone: boolean; upperDone: boolean }) {
  const part = (d: string, done: boolean) =>
    done ? (
      <Path d={d} stroke={TOON.yellow.grad[1]} strokeWidth={8} fill="none" strokeLinecap="round" />
    ) : (
      <Path d={d} stroke={TOON.roadDash} strokeWidth={6} strokeDasharray="2 14" fill="none" strokeLinecap="round" />
    );
  return (
    <G>
      <G transform="translate(0 5)">
        <Path d={full} stroke={TOON.roadShade} strokeWidth={ROAD + 10} fill="none" />
      </G>
      <Path d={full} stroke={TOON.roadEdge} strokeWidth={ROAD + 8} fill="none" />
      <Path d={full} stroke={TOON.roadFill} strokeWidth={ROAD} fill="none" />
      {part(lower, lowerDone)}
      {part(upper, upperDone)}
    </G>
  );
}

/* ═══════════════════════ düğüm ═══════════════════════ */

/** Düğüm kutusu genişliği. */
const BOX = 120;

function nodeTone(row: Row): ToonTone {
  if (row.state === "locked") return TOON.stone;
  if (row.level % 10 === 0) return TOON.red;
  if (row.state === "current") return TOON.purple;
  if (row.level % 5 === 0) return TOON.orange;
  return TOON.green;
}

function LevelNode({ row, x, onPlay, avatar }: { row: Row; x: number; onPlay: (level: number) => void; avatar: string | null }) {
  const isCurrent = row.state === "current";
  const locked = row.state === "locked";
  const done = row.state === "done";
  const boss = row.level % 10 === 0;
  const hard = !boss && row.level % 5 === 0;
  const size = isCurrent ? NODE_CURRENT : boss ? NODE_BOSS : NODE;
  const top = ROW / 2 - size / 2;
  const tone = nodeTone(row);

  const body = (
    <Touchable
      onPress={() => !locked && onPlay(row.level)}
      disabled={locked}
      haptic="selection"
      feedback="icon"
      style={[styles.node, { width: size, height: size + 6, marginTop: 26 }]}
      accessibilityRole="button"
      accessibilityLabel={`${row.level}. bölüm${boss ? ", süper zor, kupa bölümü" : hard ? ", zor" : ""}${done ? `, ${row.stars} yıldız` : locked ? ", kilitli" : ", oyna"}`}
    >
      <NodeArt size={size} tone={tone} ring={isCurrent || boss} id={`n${row.level}`} />
      <View style={[styles.nodeCenter, { height: size }]} pointerEvents="none">
        {boss ? (
          <Image source={ART3D.trophy} style={{ width: size * 0.62, height: size * 0.62, opacity: locked ? 0.55 : 1 }} resizeMode="contain" />
        ) : locked ? (
          <Image source={ART3D.lock} style={styles.lockArt} resizeMode="contain" />
        ) : (
          <ToonText size={isCurrent ? 28 : 22} stroke={tone.ink}>
            {String(row.level)}
          </ToonText>
        )}
      </View>
    </Touchable>
  );

  return (
    <View pointerEvents="box-none" style={[styles.nodeWrap, { left: x - BOX / 2, top: top - 26, height: size + 58 }]}>
      {isCurrent ? <Halo size={size} /> : null}
      {isCurrent ? <Bob amount={3}>{body}</Bob> : body}
      {boss ? (
        <View pointerEvents="none" style={[styles.bossRibbon, { top: 26 + size - 8 }]}>
          <ToonPanel tone={locked ? TOON.stone : TOON.yellow} rounded={radius.pill} depth={2} inner={styles.bossRibbonFace}>
            <ToonText size={13} stroke={locked ? TOON.stone.ink : TOON.yellow.ink}>
              {String(row.level)}
            </ToonText>
          </ToonPanel>
        </View>
      ) : null}
      {done ? (
        <View pointerEvents="none" style={[styles.stars, { top: 26 - 20 }]}>
          <StarArc lit={row.stars} />
        </View>
      ) : null}
      {hard && !locked ? (
        <View pointerEvents="none" style={[styles.flame, { top: 26 - 4, left: BOX / 2 + size / 2 - 16 }]}>
          <Ionicons name="flame" size={13} color={TOON.white} />
        </View>
      ) : null}
      {isCurrent ? <AvatarPin avatar={avatar} /> : null}
    </View>
  );
}

/** Parlak 3B taş: altta gölge ve koyu dudak, dikey gradyan yüz, beyaz (sıradaki/kupada altın) halka, üst ışık. */
const NodeArt = React.memo(function NodeArt({ size, tone, ring, id }: { size: number; tone: ToonTone; ring: boolean; id: string }) {
  const c = size / 2;
  const r = c - 3;
  return (
    <Svg width={size} height={size + 6}>
      <Defs>
        <SvgGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={tone.grad[0]} />
          <Stop offset="1" stopColor={tone.grad[1]} />
        </SvgGradient>
      </Defs>
      <Ellipse cx={c} cy={size + 1} rx={r * 0.85} ry={4} fill={TOON.roadShade} />
      <Circle cx={c} cy={c + 4} r={r} fill={tone.lip} />
      <Circle cx={c} cy={c} r={r} fill={`url(#${id})`} />
      <Circle cx={c} cy={c} r={r - 1.5} fill="none" stroke={ring ? TOON.yellow.grad[0] : TOON.white} strokeWidth={ring ? 4 : 3} />
      <Ellipse cx={c} cy={c - r * 0.5} rx={r * 0.55} ry={r * 0.22} fill={TOON.white} opacity={0.35} />
    </Svg>
  );
});

/** Sıradaki düğümün çevresinde mor ışıma. */
function Halo({ size }: { size: number }) {
  const d = size * 1.8;
  return (
    <View pointerEvents="none" style={[styles.halo, { width: d, height: d, top: 26 + size / 2 - d / 2, left: BOX / 2 - d / 2 }]}>
      <Svg width={d} height={d}>
        <Circle cx={d / 2} cy={d / 2} r={d / 2 - 2} fill={TOON.white} opacity={0.35} />
        <Circle cx={d / 2} cy={d / 2} r={d / 2 - 12} fill={TOON.purple.hi} opacity={0.4} />
      </Svg>
    </View>
  );
}

/** Üç 3B yıldız (ortadaki büyük); kazanılmayan yıldız arduvaz gölge. */
const StarArc = React.memo(function StarArc({ lit }: { lit: number }) {
  return (
    <View style={styles.arc}>
      {[0, 1, 2].map((i) => {
        const s = i === 1 ? 26 : 21;
        return <Image key={i} source={ART3D.star} style={{ width: s, height: s, marginTop: i === 1 ? 0 : 6, tintColor: i < lit ? undefined : TOON.stone.lip, opacity: i < lit ? 1 : 0.55 }} resizeMode="contain" />;
      })}
    </View>
  );
});

/** "SEN" iğnesi: mavi rozet + beyaz çerçeve + uç; düğümün üstünde süzülür. */
function AvatarPin({ avatar }: { avatar: string | null }) {
  return (
    <View pointerEvents="none" style={styles.pinWrap}>
      <Bob amount={4}>
        <View style={styles.pin}>
          <Svg width={46} height={58} style={StyleSheet.absoluteFill}>
            <Path d="M 23 56 L 13 38 L 33 38 Z" fill={TOON.white} />
            <Circle cx={23} cy={23} r={22} fill={TOON.white} />
            <Circle cx={23} cy={23} r={18} fill={TOON.blue.grad[1]} />
          </Svg>
          <View style={styles.pinFace}>
            {avatar ? (
              <ToonText size={15} stroke={TOON.blue.ink}>
                {avatar}
              </ToonText>
            ) : (
              <Ionicons name="football" size={20} color={TOON.white} />
            )}
          </View>
        </View>
      </Bob>
    </View>
  );
}

/* ═══════════════════════ pankart, kapı ═══════════════════════ */

/** Her 20 bölümde bir: lig basamağının mor panosu (mekân adı altta). */
function TierBanner({ level, zone, width, side }: { level: number; zone: MapZone; width: number; side: number }) {
  const bw = Math.min(280, width - side * 2 - 24);
  return (
    <View pointerEvents="none" style={[styles.banner, { top: ROW + (BANNER - 52) / 2 - 2 }]}>
      <ToonPanel tone={TOON.purple} rounded={radius.lg} depth={4} inner={[styles.bannerBox, { width: bw }]}>
        <ToonText size={17} stroke={TOON.purple.ink}>
          {tierOf(level)}
        </ToonText>
        <ToonText size={11} stroke={null} color={TOON.purple.hi}>
          {`${zone.place} · ${level}–${level + 19}`}
        </ToonText>
      </ToonPanel>
    </View>
  );
}

/** Haritanın başı: yolun başladığı yeşil "Başlangıç" panosu. */
function StartGate({ geo }: { geo: Geo; game: string | null }) {
  const x = nodeX(1, geo);
  const w = geo.w;
  return (
    <View style={styles.gate}>
      <Svg width={w} height={GATE} style={StyleSheet.absoluteFill}>
        <Path d={`M ${x} 0 L ${x} 64`} stroke={TOON.roadEdge} strokeWidth={ROAD + 8} strokeLinecap="round" />
        <Path d={`M ${x} 0 L ${x} 64`} stroke={TOON.roadFill} strokeWidth={ROAD} strokeLinecap="round" />
      </Svg>
      <View style={[styles.gateTag, { left: x - 70 }]}>
        <ToonPanel tone={TOON.green} rounded={radius.pill} depth={3} inner={styles.gateFace}>
          <ToonText size={16} stroke={TOON.green.ink}>
            Başlangıç
          </ToonText>
        </ToonPanel>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  /* Görselin kendi pikseli `absoluteFill`i ezer; tablette zemin yarıda kesilmesin. */
  backdrop: { width: "100%", height: "100%" },
  fill: { flex: 1 },
  list: { backgroundColor: "transparent" },
  row: { height: ROW, overflow: "visible" },
  rowSvg: { position: "absolute", left: 0 },
  decor: { position: "absolute" },
  nodeWrap: { position: "absolute", width: BOX, alignItems: "center" },
  node: { alignItems: "center" },
  nodeCenter: { position: "absolute", left: 0, right: 0, top: 0, alignItems: "center", justifyContent: "center" },
  lockArt: { width: 24, height: 30 },
  arc: { flexDirection: "row", alignItems: "flex-start", gap: 0 },
  stars: { position: "absolute", alignItems: "center" },
  halo: { position: "absolute" },
  flame: { position: "absolute", width: 22, height: 22, borderRadius: radius.pill, backgroundColor: TOON.orange.grad[1], alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: TOON.white },
  bossRibbon: { position: "absolute", alignItems: "center" },
  bossRibbonFace: { minWidth: 44, height: 22, paddingHorizontal: space.sm, alignItems: "center", justifyContent: "center" },
  pinWrap: { position: "absolute", top: -34, left: BOX / 2 - 23 },
  pin: { width: 46, height: 58 },
  pinFace: { position: "absolute", top: 5, left: 5, width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  banner: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  bannerBox: { height: 50, alignItems: "center", justifyContent: "center" },
  gate: { height: GATE },
  gateTag: { position: "absolute", top: 70, width: 140, alignItems: "center" },
  gateFace: { height: 36, paddingHorizontal: space.lg, alignItems: "center", justifyContent: "center" },
});
