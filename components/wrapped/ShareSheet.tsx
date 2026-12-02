/**
 * YILIN ÖZETİ — PAYLAŞIM ŞERİDİ ve PAYLAŞIM PANELİ.
 *
 * ŞERİT (karenin altında): üç öğe, tam simetrik —
 *   [ ‹ ]   [   Paylaş   ]   [ › ]
 * Yanlar eşit boy yuvarlak cam düğme, orta degrade hap. Son karede sağ düğme
 * "baştan izle" olur; ilk karede sol düğme sönükleşir (yer kaplamaya devam
 * eder ki orta hap kaymasın).
 *
 * PANEL ("Paylaş"a basınca alttan açılır): iki EŞİT seçenek kartı yan yana —
 *   · Bu kare  — o karenin önizlemesi, "Görsel · 1080×1920"
 *   · Tüm seri — üç karenin yelpazesi, "Video · ~N sn"; hazırlanırken kartın
 *     altında ilerleme çubuğu ve aşama ("Kareler hazırlanıyor 7/18" …)
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, SlideInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Touchable, withAlpha } from "@/components/ui";
import { dark as P, fonts, radius, space, type } from "@/theme";
import { WrappedCanvas, type SlideDef } from "./WrappedSlides";

/* ───────────────────────── Şerit ───────────────────────── */

export function ShareDock({ width, first, last, onPrev, onNext, onRestart, onShare }: { width: number; first: boolean; last: boolean; onPrev: () => void; onNext: () => void; onRestart: () => void; onShare: () => void }) {
  return (
    <View style={[dock.row, { width }]}>
      <Touchable onPress={onPrev} disabled={first} haptic="light" style={[dock.side, first && dock.dim]} accessibilityRole="button" accessibilityLabel="Önceki kare">
        <Ionicons name="chevron-back" size={22} color={P.onDark} />
      </Touchable>
      <Touchable onPress={onShare} haptic="medium" style={dock.center} accessibilityRole="button" accessibilityLabel="Paylaş">
        <LinearGradient colors={P.gradientSignature} start={{ x: 1, y: 0.5 }} end={{ x: 0, y: 0.5 }} style={dock.fill}>
          <Ionicons name="paper-plane" size={18} color={P.onDark} />
          <Text style={dock.label}>Paylaş</Text>
        </LinearGradient>
      </Touchable>
      <Touchable onPress={last ? onRestart : onNext} haptic="light" style={dock.side} accessibilityRole="button" accessibilityLabel={last ? "Baştan izle" : "Sonraki kare"}>
        <Ionicons name={last ? "refresh" : "chevron-forward"} size={last ? 20 : 22} color={P.onDark} />
      </Touchable>
    </View>
  );
}

const SIDE = 52;

const dock = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space.lg, gap: space.lg },
  side: { width: SIDE, height: SIDE, borderRadius: SIDE / 2, alignItems: "center", justifyContent: "center", backgroundColor: withAlpha(P.onDark, 0.08), borderWidth: 1, borderColor: P.borderOnDark },
  dim: { opacity: 0.35 },
  center: { flex: 1, height: SIDE, borderRadius: SIDE / 2, overflow: "hidden" },
  fill: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm },
  label: { ...type.h3, color: P.onDark, fontFamily: fonts.heading },
});

/* ───────────────────────── Panel ───────────────────────── */

export type VideoPhase = "idle" | "capturing" | "uploading" | "rendering" | "downloading" | "ready" | "error";

export interface VideoState {
  phase: VideoPhase;
  /** 0–1 */
  progress: number;
  note?: string;
}

interface SheetProps {
  visible: boolean;
  onClose: () => void;
  slides: SlideDef[];
  index: number;
  onShareImage: () => void;
  onShareVideo: () => void;
  imageBusy: boolean;
  video: VideoState;
  videoSupported: boolean;
}

const THUMB = 104;

export function ShareSheet({ visible, onClose, slides, index, onShareImage, onShareVideo, imageBusy, video, videoSupported }: SheetProps) {
  const insets = useSafeAreaInsets();
  // Video arka planda hazırlanırken panel kapatılabilir, "Bu kare" kullanılabilir.
  const preparing = video.phase !== "idle" && video.phase !== "error" && video.phase !== "ready";
  const seconds = Math.round(slides.length * 2.6 + 1);
  const fan = [slides[0], slides[Math.floor(slides.length / 2)], slides[slides.length - 1]].filter(Boolean);

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View entering={FadeIn.duration(180)} style={sheet.scrim}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Kapat" />
      </Animated.View>
      <Animated.View entering={SlideInDown.springify().damping(18)} style={[sheet.panel, { paddingBottom: insets.bottom + space.lg }]}>
        <View style={sheet.handle} />
        <View style={sheet.head}>
          <View style={styles.flex}>
            <Text style={sheet.title}>Paylaş</Text>
            <Text style={sheet.sub}>Instagram hikâyesi, WhatsApp durumu ya da galerine.</Text>
          </View>
          <Touchable onPress={onClose} style={sheet.close} accessibilityRole="button" accessibilityLabel="Kapat">
            <Ionicons name="close" size={20} color={P.onDark} />
          </Touchable>
        </View>

        <View style={sheet.options}>
          {/* Bu kare */}
          <Touchable onPress={onShareImage} disabled={imageBusy} feedback="card" haptic="light" style={sheet.card} accessibilityRole="button" accessibilityLabel="Bu kareyi görsel olarak paylaş">
            <View style={sheet.preview}>
              {slides[index] ? (
                <View style={sheet.thumb}>
                  <WrappedCanvas slide={slides[index]} width={THUMB} index={index} total={slides.length} still />
                </View>
              ) : null}
            </View>
            <View style={sheet.meta}>
              <View style={[sheet.badge, { backgroundColor: withAlpha(P.tileTones.cyan[0], 0.18) }]}>
                <Ionicons name={imageBusy ? "hourglass" : "image"} size={14} color={P.tileTones.cyan[0]} />
              </View>
              <Text style={sheet.cardTitle}>Bu kare</Text>
              <Text style={sheet.cardSub}>{imageBusy ? "Hazırlanıyor…" : "Görsel · 1080×1920"}</Text>
            </View>
          </Touchable>

          {/* Tüm seri */}
          <Touchable onPress={onShareVideo} disabled={!videoSupported} feedback="card" haptic="light" style={[sheet.card, !videoSupported && sheet.dim]} accessibilityRole="button" accessibilityLabel="Tüm seriyi video olarak paylaş">
            <View style={sheet.preview}>
              {fan.map((s, i) => (
                <View key={s.key} style={[sheet.thumb, sheet.fanned, { transform: [{ rotate: `${(i - 1) * 9}deg` }, { translateX: (i - 1) * 16 }, { translateY: i === 1 ? -4 : 6 }], zIndex: i === 1 ? 2 : 1 }]}>
                  <WrappedCanvas slide={s} width={THUMB * 0.82} index={slides.indexOf(s)} total={slides.length} still />
                </View>
              ))}
              <View style={sheet.play}>
                <Ionicons name="play" size={18} color={P.onDark} />
              </View>
            </View>
            <View style={sheet.meta}>
              <View style={[sheet.badge, { backgroundColor: withAlpha(P.tileTones.pink[0], 0.18) }]}>
                <Ionicons name="videocam" size={14} color={P.tileTones.pink[0]} />
              </View>
              <Text style={sheet.cardTitle}>Tüm seri</Text>
              <Text style={sheet.cardSub}>{!videoSupported ? "Uygulamada" : video.phase === "ready" ? "Hazır · dokun, paylaş" : preparing ? `Hazırlanıyor %${Math.round(video.progress * 100)}` : `Video · ~${seconds} sn`}</Text>
            </View>
          </Touchable>
        </View>

        {video.phase !== "idle" ? (
          <View style={sheet.progressBox}>
            <View style={sheet.progressHead}>
              <Text style={sheet.progressLabel}>{phaseLabel(video, slides.length)}</Text>
              {video.phase !== "error" && video.phase !== "ready" ? <Text style={sheet.progressPct}>{`%${Math.round(video.progress * 100)}`}</Text> : null}
            </View>
            {video.phase !== "error" ? (
              <View style={sheet.track}>
                <LinearGradient colors={P.gradientSignature} start={{ x: 1, y: 0.5 }} end={{ x: 0, y: 0.5 }} style={[sheet.trackFill, { width: `${Math.max(4, video.progress * 100)}%` }]} />
              </View>
            ) : (
              <Touchable onPress={onShareVideo} style={sheet.retry} accessibilityRole="button">
                <Text style={sheet.retryText}>Tekrar dene</Text>
              </Touchable>
            )}
          </View>
        ) : null}
      </Animated.View>
    </Modal>
  );
}

function phaseLabel(v: VideoState, total: number): string {
  switch (v.phase) {
    case "capturing":
      return `Kareler hazırlanıyor ${Math.min(total, Math.round((v.progress / 0.3) * total))}/${total}`;
    case "ready":
      return "Videon hazır";
    case "uploading":
      return "Yükleniyor…";
    case "rendering":
      return "Videon kurgulanıyor… paneli kapatabilirsin, hazırlanmaya devam eder";
    case "downloading":
      return "Neredeyse hazır…";
    case "error":
      return v.note ?? "Video hazırlanamadı.";
    default:
      return "";
  }
}

const styles = StyleSheet.create({ flex: { flex: 1 } });

const sheet = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: P.overlay },
  panel: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: P.inkBlock, borderTopLeftRadius: radius.xxl, borderTopRightRadius: radius.xxl, paddingHorizontal: space.lg, paddingTop: space.sm, borderTopWidth: 1, borderColor: P.borderOnDark },
  handle: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: P.borderOnDark, marginBottom: space.md },
  head: { flexDirection: "row", alignItems: "flex-start", gap: space.md, marginBottom: space.lg },
  title: { ...type.h1, color: P.onDark },
  sub: { ...type.bodySm, color: P.onDarkMuted, marginTop: 2 },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: withAlpha(P.onDark, 0.08) },
  options: { flexDirection: "row", gap: space.md },
  card: { flex: 1, borderRadius: radius.xl, backgroundColor: withAlpha(P.onDark, 0.05), borderWidth: 1, borderColor: P.borderOnDark, overflow: "hidden" },
  dim: { opacity: 0.45 },
  preview: { height: THUMB * 1.78 + space.xl, alignItems: "center", justifyContent: "center", backgroundColor: withAlpha(P.onDark, 0.03) },
  thumb: { borderRadius: radius.sm, overflow: "hidden", borderWidth: 1, borderColor: withAlpha(P.onDark, 0.18) },
  fanned: { position: "absolute" },
  play: { position: "absolute", zIndex: 3, width: 40, height: 40, borderRadius: 20, backgroundColor: withAlpha(P.inkBlock, 0.7), borderWidth: 1, borderColor: P.borderOnDark, alignItems: "center", justifyContent: "center" },
  meta: { padding: space.md, gap: 2 },
  badge: { width: 28, height: 28, borderRadius: radius.xs, alignItems: "center", justifyContent: "center", marginBottom: space.xs },
  cardTitle: { ...type.h3, color: P.onDark },
  cardSub: { ...type.caption, color: P.onDarkMuted },
  progressBox: { marginTop: space.lg, gap: space.sm },
  progressHead: { flexDirection: "row", justifyContent: "space-between" },
  progressLabel: { ...type.bodySm, color: P.onDark },
  progressPct: { ...type.bodySm, color: P.onDarkMuted, fontFamily: fonts.display },
  track: { height: 6, borderRadius: 3, backgroundColor: withAlpha(P.onDark, 0.1), overflow: "hidden" },
  trackFill: { height: 6, borderRadius: 3 },
  retry: { alignSelf: "flex-start", paddingVertical: space.xs },
  retryText: { ...type.bodySm, color: P.tileTones.pink[0], fontFamily: fonts.semibold },
});
