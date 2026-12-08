/**
 * OYUN EVİ YAN SÜTUNLARI — 2026-12 v10.
 *
 * Popüler mobil oyunlardaki gibi: ödüller ve etkinlikler ekranın iki
 * yanında, üst şeridin hemen altında, dikey sütunlarda durur. Her düğme
 * dudaklı renkli bir karo + elde çizilmiş simge (lib/game/rewardArt) +
 * karonun altına binen durum hapı:
 *   · alınabilir ödül → kırmızı "AL!" / "BEDAVA" hapı, rozet ve kıpırdama,
 *   · bekleyen ödül → yenilenmeye kalan süre (İstanbul gece yarısı),
 *   · araç → adı.
 * Yıldız sandığı hapı ilerlemeyle dolar.
 */

import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { SvgXml } from "react-native-svg";

import { GameText } from "@/components/gamehub/HubKit";
import { Touchable } from "@/components/ui";
import { REWARD_TILE, rewardArtXml, type RewardArtKey } from "@/lib/game/rewardArt";
import { WP } from "@/lib/game/worldPalette";
import { radius } from "@/theme";

import { Bob, Wiggle } from "./GameMotion";

export interface SideItem {
  key: string;
  art: RewardArtKey;
  label: string;
  onPress: () => void;
  /** Hapta yazan (yoksa ad). */
  status?: string | null;
  /** Alınabilir: kırmızı hap, rozet, kıpırdama. */
  ready?: boolean;
  /** 0–1: hap bu oranda dolar (yıldız sandığı). */
  progress?: number | null;
}

/* ═══════════════════════ GERİ SAYIM ═══════════════════════ */

const TR_OFFSET = 3 * 3_600_000;

/** Günlük ödüllerin yenilenmesine kalan süre (sunucu günü İstanbul'a göre döner). */
export function useResetCountdown(active = true): string {
  const calc = () => {
    const now = Date.now();
    const tr = now + TR_OFFSET;
    const next = Math.floor(tr / 86_400_000 + 1) * 86_400_000;
    const left = Math.max(0, Math.floor((next - tr) / 1000));
    const h = Math.floor(left / 3600);
    const m = Math.floor((left % 3600) / 60);
    const s = left % 60;
    return h > 0 ? `${h}sa ${String(m).padStart(2, "0")}dk` : `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };
  const [text, setText] = useState(calc);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setText(calc()), 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  return text;
}

/* ═══════════════════════ DÜĞME ═══════════════════════ */

export function SideButton({ item, size = 56, index = 0 }: { item: SideItem; size?: number; index?: number }) {
  const tile = REWARD_TILE[item.art];
  const ready = Boolean(item.ready);
  const pillW = size + 14;
  const prog = item.progress == null ? null : Math.max(0, Math.min(1, item.progress));
  const text = item.status ?? item.label;
  return (
    <Touchable
      onPress={item.onPress}
      haptic="selection"
      feedback="icon"
      style={[styles.btn, { width: pillW }]}
      accessibilityRole="button"
      accessibilityLabel={`${item.label}${ready ? ", alınacak ödül var" : item.status ? `, ${item.status}` : ""}`}
    >
      <Bob active={ready} delay={index * 180} amount={3}>
        <Wiggle active={ready} delay={index * 700}>
          <View style={[styles.lip, { width: size, height: size + 4, borderRadius: size * 0.3, backgroundColor: tile.lip }]}>
            <View style={[styles.face, { width: size, height: size, borderRadius: size * 0.3, backgroundColor: tile.face }]}>
              <View style={[styles.gloss, { height: size * 0.42, borderTopLeftRadius: size * 0.3, borderTopRightRadius: size * 0.3 }]} />
              <View pointerEvents="none" style={{ width: Math.round(size * 0.84), height: Math.round(size * 0.84) }}>
                <SvgXml xml={rewardArtXml(item.art)} width={Math.round(size * 0.84)} height={Math.round(size * 0.84)} />
              </View>
            </View>
          </View>
        </Wiggle>
        {ready ? (
          <View style={styles.badge}>
            <GameText size={12} ink={WP.white}>!</GameText>
          </View>
        ) : null}
      </Bob>
      <View style={[styles.pill, { width: pillW, marginTop: -9 }, ready ? styles.pillReady : null]}>
        {prog != null ? <View style={[styles.pillFill, { width: `${Math.max(prog * 100, prog > 0 ? 12 : 0)}%` }]} /> : null}
        <GameText size={text.length > 7 ? 10 : 11} ink={ready ? WP.white : WP.night ? WP.bg : WP.white} style={styles.pillText}>
          {text}
        </GameText>
      </View>
    </Touchable>
  );
}

/** Bir düğmenin kapladığı yükseklik (yerleşim hesabı). */
export const sideButtonHeight = (size: number) => size + 4 + 22 - 9;

/** Dikey sütun. */
export function SideColumn({ items, size = 56, align, offset = 0 }: { items: SideItem[]; size?: number; align: "left" | "right"; offset?: number }) {
  return (
    <View style={[styles.col, align === "left" ? { alignItems: "flex-start" } : { alignItems: "flex-end" }]} pointerEvents="box-none">
      {items.map((it, i) => (
        <SideButton key={it.key} item={it} size={size} index={i + offset} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  col: { gap: 10 },
  btn: { alignItems: "center" },
  lip: { justifyContent: "flex-start" },
  face: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
  gloss: { position: "absolute", top: 0, left: 0, right: 0, backgroundColor: WP.onColorChip, opacity: 0.35 },
  badge: {
    position: "absolute",
    top: -5,
    right: -5,
    minWidth: 20,
    height: 20,
    borderRadius: radius.pill,
    backgroundColor: WP.badge,
    borderWidth: 2,
    borderColor: WP.white,
    alignItems: "center",
    justifyContent: "center",
  },
  pill: {
    height: 22,
    borderRadius: radius.pill,
    backgroundColor: WP.ink,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderWidth: 2,
    borderColor: WP.night ? WP.bg : WP.white,
  },
  pillReady: { backgroundColor: WP.badge },
  pillFill: { position: "absolute", left: 0, top: 0, bottom: 0, backgroundColor: WP.coin, opacity: 0.55 },
  pillText: { textAlign: "center", paddingHorizontal: 4 },
});
