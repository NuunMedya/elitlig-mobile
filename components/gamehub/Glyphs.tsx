/**
 * OYUN SİMGELERİ — 2026-12 v8 "SADE".
 *
 * Her oyunun TEK RENKLİ, tek parça, sade simgesi. Kullanıcı v6/v7'nin
 * ayrıntılı çizimlerini kalabalık buldu; v8'de oyun bloğunun üstünde yalnız
 * bu beyaz simge durur. Simge oyunu anlatır ama süslemez:
 *   Elit Üçlü üç top · Üçle Kazan rafta üç karo · Soyunma Odası forma ·
 *   Kantin ince belli bardak · Kariyer Yolu basamak · Penaltı kale ve top ·
 *   Kadro Koşusu üç oyuncu · Savunma Hattı kalkan · Slalom koni ·
 *   Top Sektir baraj üstünde top · ELITELEAGUE kupa · Günün Testi takvim ·
 *   Kim Bu? soru işareti · Gol Düellosu VS · Kim Kazandı? 1X2 ·
 *   Fantezi oyuncu kartı · Tahmin Ligi 2:1 · Final Kuponu kupon ·
 *   Kulüp Arenası kürsü.
 * 48×48 tuval; `size` yalnız ölçekler. `cut`: simgenin içindeki oyuk rengi
 * (bloğun rengi; takvimdeki "10", kupondaki çizgiler).
 */

import React from "react";
import { View } from "react-native";
import Svg, { Circle, Path, Rect, Text as SvgText } from "react-native-svg";

import { fonts } from "@/theme";

type Draw = (c: string, cut: string) => React.ReactNode;

const txt = (s: string, y: number, size: number, c: string) => (
  <SvgText x={24} y={y} fontFamily={fonts.heading} fontSize={size} fill={c} textAnchor="middle">
    {s}
  </SvgText>
);

const GLYPH: Record<string, Draw> = {
  uclu: (c) => (
    <>
      <Circle cx={9.5} cy={24} r={7} fill={c} />
      <Circle cx={24} cy={24} r={7} fill={c} />
      <Circle cx={38.5} cy={24} r={7} fill={c} />
    </>
  ),
  ucle: (c) => (
    <>
      <Rect x={5} y={14} width={11} height={14} rx={3} fill={c} />
      <Rect x={18.5} y={14} width={11} height={14} rx={3} fill={c} />
      <Rect x={32} y={14} width={11} height={14} rx={3} fill={c} />
      <Rect x={3} y={33} width={42} height={4.5} rx={2.25} fill={c} opacity={0.6} />
    </>
  ),
  soyunma: (c) => <Path d="M16 7 L20 7 Q24 11 28 7 L32 7 L44 14 L39 23 L35 21 L35 41 L13 41 L13 21 L9 23 L4 14 Z" fill={c} />,
  kantin: (c) => (
    <>
      <Path d="M13 7 L35 7 Q34 19 28 24 Q26 26.5 28 29.5 Q33 34 32 39 L16 39 Q15 34 20 29.5 Q22 26.5 20 24 Q14 19 13 7 Z" fill={c} />
      <Rect x={8} y={41} width={32} height={3.5} rx={1.75} fill={c} opacity={0.6} />
    </>
  ),
  kariyer: (c) => (
    <>
      <Rect x={5} y={30} width={11} height={12} rx={2} fill={c} />
      <Rect x={18.5} y={21} width={11} height={21} rx={2} fill={c} />
      <Rect x={32} y={12} width={11} height={30} rx={2} fill={c} />
      <Circle cx={37.5} cy={5.5} r={3.5} fill={c} />
    </>
  ),
  penalti: (c) => (
    <>
      <Path d="M5 40 L5 10 L43 10 L43 40" stroke={c} strokeWidth={4} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      <Circle cx={33} cy={21} r={5.5} fill={c} />
    </>
  ),
  kadro: (c) => (
    <>
      <Circle cx={12} cy={16} r={4.6} fill={c} opacity={0.75} />
      <Circle cx={36} cy={16} r={4.6} fill={c} opacity={0.75} />
      <Rect x={6} y={22.5} width={12} height={15} rx={5} fill={c} opacity={0.75} />
      <Rect x={30} y={22.5} width={12} height={15} rx={5} fill={c} opacity={0.75} />
      <Circle cx={24} cy={13} r={5.4} fill={c} />
      <Rect x={17} y={20.5} width={14} height={19} rx={6} fill={c} />
    </>
  ),
  savunma: (c) => <Path d="M24 4 Q34 8.5 42 8.5 L42 22 Q42 36 24 44 Q6 36 6 22 L6 8.5 Q14 8.5 24 4 Z" fill={c} />,
  slalom: (c) => (
    <>
      <Path d="M20 5 L28 5 L37 37 L11 37 Z" fill={c} />
      <Rect x={6} y={37} width={36} height={5} rx={2.5} fill={c} />
    </>
  ),
  sektir: (c) => (
    <>
      <Circle cx={24} cy={11} r={7} fill={c} />
      <Rect x={5} y={27} width={15} height={5} rx={2.5} fill={c} />
      <Rect x={28} y={27} width={15} height={5} rx={2.5} fill={c} />
      <Circle cx={24} cy={40} r={3} fill={c} opacity={0.6} />
    </>
  ),
  eliteleague: (c) => (
    <>
      <Path d="M13 6 L35 6 L35 15 Q35 27 24 29 Q13 27 13 15 Z" fill={c} />
      <Path d="M13 9 Q5 9 6 16 Q7 22 14 23" stroke={c} strokeWidth={3.4} fill="none" strokeLinecap="round" />
      <Path d="M35 9 Q43 9 42 16 Q41 22 34 23" stroke={c} strokeWidth={3.4} fill="none" strokeLinecap="round" />
      <Rect x={21.5} y={28} width={5} height={7} fill={c} />
      <Rect x={14} y={35} width={20} height={7} rx={2} fill={c} />
    </>
  ),
  gunun: (c, cut) => (
    <>
      <Rect x={6} y={9} width={36} height={33} rx={7} fill={c} />
      <Rect x={14} y={4} width={4} height={10} rx={2} fill={c} />
      <Rect x={30} y={4} width={4} height={10} rx={2} fill={c} />
      {txt("10", 36, 16, cut)}
    </>
  ),
  kimbu: (c) => txt("?", 40, 42, c),
  seri: (c) => txt("VS", 32, 22, c),
  tahmin: (c) => txt("1X2", 31, 17, c),
  fantezi: (c, cut) => (
    <>
      <Rect x={10} y={4} width={28} height={40} rx={6} fill={c} />
      <Circle cx={24} cy={18} r={6} fill={cut} />
      <Rect x={16} y={28} width={16} height={4} rx={2} fill={cut} />
      <Rect x={19} y={35} width={10} height={3} rx={1.5} fill={cut} opacity={0.7} />
    </>
  ),
  tahminLigi: (c) => txt("2:1", 32, 22, c),
  finalTahmin: (c, cut) => (
    <>
      <Path d="M8 8 L40 8 L40 19 Q36 19 36 24 Q36 29 40 29 L40 40 L8 40 L8 29 Q12 29 12 24 Q12 19 8 19 Z" fill={c} />
      <Rect x={16} y={16} width={16} height={3.4} rx={1.7} fill={cut} />
      <Rect x={16} y={22.5} width={16} height={3.4} rx={1.7} fill={cut} />
      <Rect x={16} y={29} width={10} height={3.4} rx={1.7} fill={cut} />
    </>
  ),
  kulupArenasi: (c) => (
    <>
      <Rect x={4} y={24} width={12} height={18} rx={2} fill={c} opacity={0.75} />
      <Rect x={18} y={14} width={12} height={28} rx={2} fill={c} />
      <Rect x={32} y={29} width={12} height={13} rx={2} fill={c} opacity={0.75} />
      <Path d="M18.5 9 L21 4 L24 7.5 L27 4 L29.5 9 Z" fill={c} />
    </>
  ),
};

/** Oyunun sade simgesi. */
export const Glyph = React.memo(function Glyph({ game, size, color, cut = "transparent" }: { game: string; size: number; color: string; cut?: string }) {
  const draw = GLYPH[game] ?? GLYPH.penalti;
  return (
    <View pointerEvents="none" style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 48 48">
        {draw(color, cut)}
      </Svg>
    </View>
  );
});
