/**
 * YILIN ÖZETİ — "ElitLig 2026" hikâye serisi (GET /api/career/year-wrapped).
 *
 * Tam ekran, Instagram hikâyesi gibi akar: üstte bölümlü ilerleme çubuğu,
 * sağa dokun → sonraki, sola dokun → önceki, basılı tut → duraklat.
 * Altta simetrik şerit: [‹] [Paylaş] [›]. "Paylaş" paneli iki seçenek sunar:
 *   · Bu kare   → görünen kare 1080 × 1920 PNG
 *   · Tüm seri  → bütün kareler tek MP4 (sunucuda kurgulanır, bkz. lib/wrapped/seriesVideo)
 *
 * Görsel/video yakalama kareyi ANİMASYONSUZ son hâliyle çizen gizli bir
 * kaptan yapılır (sahnenin arkasında, ekranda görünmez); kullanıcının
 * izlediği kare yarıda kalmış animasyonla yakalanmaz.
 *
 * Oyuncu profili bağlı olmayan üye de girer: taraftar kareleri, kişilik ve
 * kapanış kartı gösterilir. Ölçüm: lib/wrapped/useWrappedTracking.
 *
 * Geliştirmede `?demo=oyuncu|taraftar` örnek veriyle açar; `&kare=N` o kareyi
 * otomatik ilerlemesiz gösterir (ekran görüntüsü). Üretimde yok sayılır.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { captureRef } from "react-native-view-shot";

import { ErrorState, Touchable, useToast } from "@/components/ui";
import { ShareDock, ShareSheet, type VideoState } from "@/components/wrapped/ShareSheet";
import { buildSlides, SLIDE_MS, WrappedCanvas } from "@/components/wrapped/WrappedSlides";
import { demoWrapped, getYearWrapped } from "@/lib/api/wrapped";
import { captureAndShare, shareFileName } from "@/lib/share/capture";
import { WRAPPED_SEEN_KEY, WRAPPED_YEAR } from "@/lib/wrapped/constants";
import { shareSeriesVideo } from "@/lib/wrapped/seriesVideo";
import { useWrappedTracking } from "@/lib/wrapped/useWrappedTracking";
import { useAuth } from "@/providers/AuthProvider";
import { dark as P, radius, space, type } from "@/theme";

const DOCK_H = 84;
const TOPBAR_H = 40;
const IDLE_VIDEO: VideoState = { phase: "idle", progress: 0 };

export default function YearWrappedScreen() {
  const auth = useAuth();
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const params = useLocalSearchParams<{ demo?: string; kare?: string; panel?: string }>();
  const demo = __DEV__ ? demoWrapped(params.demo) : null;

  const query = useQuery({
    queryKey: ["career", "year-wrapped", WRAPPED_YEAR, auth.user?.id ?? 0],
    queryFn: () => getYearWrapped(WRAPPED_YEAR),
    enabled: Boolean(auth.user) && !demo,
    staleTime: 30 * 60_000,
  });
  const data = demo ?? query.data;
  const slides = useMemo(() => (data ? buildSlides(data) : []), [data]);
  const track = useWrappedTracking(WRAPPED_YEAR, Boolean(data?.player), Boolean(data) && !demo);

  const [index, setIndex] = useState(() => Math.max(0, Number(params.kare) || 0));
  const [paused, setPaused] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(__DEV__ && params.panel === "1");
  const [imageBusy, setImageBusy] = useState(false);
  const [video, setVideo] = useState<VideoState>(IDLE_VIDEO);
  /** Yakalama kabında çizilen kare (null → kap boş). */
  const [captureIndex, setCaptureIndex] = useState<number | null>(null);
  const progress = useRef(new Animated.Value(0)).current;
  const hostRef = useRef<View>(null);
  const cancelled = useRef(false);
  const frozen = __DEV__ && params.kare != null;

  const availH = screenH - insets.top - insets.bottom - DOCK_H - TOPBAR_H;
  const canvasW = Math.min(screenW, (availH * 9) / 16);
  const canvasH = (canvasW * 16) / 9;

  /* Ölçüm: açılış, görülen kare, sona varış. */
  useEffect(() => {
    if (!data) return;
    track("open", undefined, true);
    void AsyncStorage.setItem(WRAPPED_SEEN_KEY, "1").catch(() => undefined);
  }, [data, track]);
  useEffect(() => {
    const slide = slides[index];
    if (!slide) return;
    track("slide", slide.key, true);
    if (index === slides.length - 1) track("complete", undefined, true);
  }, [index, slides, track]);
  useEffect(
    () => () => {
      cancelled.current = true;
    },
    [],
  );

  const go = useCallback(
    (delta: number) => {
      setIndex((current) => {
        const next = current + delta;
        if (next < 0) return 0;
        if (next >= slides.length) return current;
        return next;
      });
    },
    [slides.length],
  );

  const busy = sheetOpen || imageBusy || paused || frozen;

  useEffect(() => {
    progress.stopAnimation();
    progress.setValue(0);
  }, [index, progress]);

  useEffect(() => {
    if (!slides.length || busy) {
      progress.stopAnimation();
      return;
    }
    let stop = false;
    progress.stopAnimation((value) => {
      if (stop) return;
      Animated.timing(progress, { toValue: 1, duration: SLIDE_MS * (1 - value), easing: Easing.linear, useNativeDriver: false }).start(({ finished }) => {
        if (finished && !stop && index < slides.length - 1) go(1);
      });
    });
    return () => {
      stop = true;
      progress.stopAnimation();
    };
  }, [index, busy, slides.length, go, progress]);

  /** Gizli kapta `i`. kareyi son hâliyle çizip yakalar. */
  const captureSlide = useCallback(
    async (i: number) => {
      setCaptureIndex(i);
      // Kare çizilsin, görseller (foto, klip kapağı, logo) yüklensin.
      await new Promise((resolve) => setTimeout(resolve, slides[i]?.key === "clip" ? 700 : 320));
      return captureRef(hostRef, { format: "jpg", quality: 0.88, width: 1080, height: 1920, result: "tmpfile" });
    },
    [slides],
  );

  if (!auth.user && !demo) return <Redirect href="/giris" />;

  const shareImage = async () => {
    const slide = slides[index];
    if (!slide) return;
    setImageBusy(true);
    try {
      setCaptureIndex(index);
      await new Promise((resolve) => setTimeout(resolve, slide.key === "clip" ? 700 : 320));
      const outcome = await captureAndShare(hostRef, "story", shareFileName(`${WRAPPED_YEAR}-ozetim`, slide.key));
      if (outcome === "unavailable") toast.show({ message: "Bu cihazda paylaşım kapalı.", tone: "warn" });
      else track("share_image", slide.key);
    } catch {
      toast.show({ message: "Görsel hazırlanamadı. Tekrar dene.", tone: "danger" });
    } finally {
      setCaptureIndex(null);
      setImageBusy(false);
    }
  };

  const shareVideo = async () => {
    if (Platform.OS === "web" || !slides.length) return;
    cancelled.current = false;
    track("video_requested");
    try {
      const result = await shareSeriesVideo({
        year: WRAPPED_YEAR,
        count: slides.length,
        capture: captureSlide,
        onState: setVideo,
        isCancelled: () => cancelled.current,
      });
      setCaptureIndex(null);
      if (result === "shared") {
        track("share_video");
        setVideo(IDLE_VIDEO);
      }
    } catch (error) {
      setCaptureIndex(null);
      setVideo({ phase: "error", progress: 0, note: error instanceof Error && error.message ? error.message : "Video hazırlanamadı." });
    }
  };

  const close = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/skorlar"));
  const slide = slides[index];
  const hostSlide = captureIndex != null ? slides[captureIndex] : null;

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <StatusBar style="light" />
      {!data ? (
        <View style={styles.center}>
          {query.isError ? <ErrorState error={query.error} onRetry={query.refetch} /> : <Text style={styles.loading}>{`${WRAPPED_YEAR} hikâyen hazırlanıyor…`}</Text>}
        </View>
      ) : slide ? (
        <>
          <View style={[styles.topBar, { width: canvasW }]}>
            <View style={styles.bars}>
              {slides.map((s, i) => (
                <View key={s.key} style={styles.barTrack}>
                  <Animated.View
                    style={[
                      styles.barFill,
                      { width: i < index ? "100%" : i > index ? "0%" : frozen ? "100%" : progress.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) },
                    ]}
                  />
                </View>
              ))}
            </View>
            <Touchable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel="Kapat" style={styles.close}>
              <Ionicons name="close" size={22} color={P.onDark} />
            </Touchable>
          </View>

          <View style={{ width: canvasW, height: canvasH }}>
            {/* YAKALAMA KABI — sahnenin arkasında; animasyonsuz son hâl. */}
            {hostSlide && captureIndex != null ? (
              <View style={styles.host} pointerEvents="none" importantForAccessibility="no-hide-descendants">
                <View ref={hostRef} collapsable={false} style={{ width: canvasW, height: canvasH }}>
                  <WrappedCanvas key={`cap-${hostSlide.key}`} slide={hostSlide} width={canvasW} index={captureIndex} total={slides.length} still />
                </View>
              </View>
            ) : null}

            <View style={styles.stage}>
              <WrappedCanvas key={slide.key} slide={slide} width={canvasW} index={index} total={slides.length} />
              <View style={[StyleSheet.absoluteFill, styles.tapRow]}>
                <Pressable style={styles.tapBack} onPress={() => go(-1)} onLongPress={() => setPaused(true)} onPressOut={() => setPaused(false)} delayLongPress={220} accessibilityRole="button" accessibilityLabel="Önceki kare" />
                <Pressable style={styles.tapNext} onPress={() => go(1)} onLongPress={() => setPaused(true)} onPressOut={() => setPaused(false)} delayLongPress={220} accessibilityRole="button" accessibilityLabel="Sonraki kare" />
              </View>
            </View>
          </View>

          <View style={styles.dockWrap}>
            <ShareDock width={canvasW} first={index === 0} last={index === slides.length - 1} onPrev={() => go(-1)} onNext={() => go(1)} onRestart={() => setIndex(0)} onShare={() => setSheetOpen(true)} />
          </View>

          <ShareSheet
            visible={sheetOpen}
            onClose={() => {
              cancelled.current = true;
              setVideo(IDLE_VIDEO);
              setSheetOpen(false);
            }}
            slides={slides}
            index={index}
            onShareImage={shareImage}
            onShareVideo={shareVideo}
            imageBusy={imageBusy}
            video={video}
            videoSupported={Platform.OS !== "web" || Boolean(demo)}
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: P.gradientInk[1], alignItems: "center" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: space.lg },
  loading: { ...type.body, color: P.onDarkMuted },
  topBar: { height: TOPBAR_H, paddingHorizontal: space.sm, flexDirection: "row", alignItems: "center", gap: space.sm },
  bars: { flex: 1, flexDirection: "row", gap: 3 },
  barTrack: { flex: 1, height: 3, borderRadius: 2, backgroundColor: P.borderOnDark, overflow: "hidden" },
  barFill: { height: 3, backgroundColor: P.onDark },
  close: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  host: { position: "absolute", left: 0, top: 0 },
  stage: { ...StyleSheet.absoluteFillObject, borderRadius: radius.xl, overflow: "hidden", backgroundColor: P.gradientInk[1] },
  tapRow: { flexDirection: "row" },
  tapBack: { flex: 1 },
  tapNext: { flex: 2 },
  dockWrap: { height: DOCK_H, justifyContent: "center" },
});
