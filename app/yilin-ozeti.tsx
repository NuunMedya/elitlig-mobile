/**
 * YILIN ÖZETİ — "ElitLig 2026" hikâye serisi (GET /api/career/year-wrapped).
 *
 * Tam ekran, Instagram hikâyesi gibi akar: üstte bölümlü ilerleme çubuğu,
 * sağa dokun → sonraki, sola dokun → önceki, basılı tut → duraklat. Her kare
 * kendi başına paylaşılabilir: "Paylaş" görünen kareyi 1080 × 1920 PNG
 * olarak dışa aktarır (lib/share/capture). Kontroller karenin dışındadır;
 * görselde ilerleme çubuğu ya da düğme görünmez.
 *
 * Oyuncu profili bağlı olmayan üye de girer: taraftar kareleri (Tahmin Ligi,
 * takip, taraftar oyu, arena) ve kişilik + kapanış kartı gösterilir.
 *
 * Geliştirmede `?demo=oyuncu|taraftar` örnek veriyle açar (ekran görüntüsü,
 * tasarım incelemesi); üretimde parametre yok sayılır.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button, ErrorState, Touchable, useToast } from "@/components/ui";
import { buildSlides, SLIDE_MS, WrappedCanvas } from "@/components/wrapped/WrappedSlides";
import { demoWrapped, getYearWrapped } from "@/lib/api/wrapped";
import { captureAndShare, shareFileName } from "@/lib/share/capture";
import { useAuth } from "@/providers/AuthProvider";
import { dark as P, radius, space, type } from "@/theme";

const YEAR = 2026;
const CONTROLS_H = 76;
const TOPBAR_H = 40;

export default function YearWrappedScreen() {
  const auth = useAuth();
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const params = useLocalSearchParams<{ demo?: string; kare?: string }>();
  const demo = __DEV__ ? demoWrapped(params.demo) : null;

  const query = useQuery({
    queryKey: ["career", "year-wrapped", YEAR, auth.user?.id ?? 0],
    queryFn: () => getYearWrapped(YEAR),
    enabled: Boolean(auth.user) && !demo,
    staleTime: 30 * 60_000,
  });
  const data = demo ?? query.data;
  const slides = useMemo(() => (data ? buildSlides(data) : []), [data]);

  const [index, setIndex] = useState(() => Math.max(0, Number(params.kare) || 0));
  const [paused, setPaused] = useState(false);
  const [sharing, setSharing] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const shotRef = useRef<View>(null);
  const frozen = __DEV__ && params.kare != null; // ekran görüntüsü modu: otomatik ilerleme yok

  // Kare boyu: genişliğe sığ, ekran kısa ise yüksekliğe göre daral (9:16 korunur).
  const availH = screenH - insets.top - insets.bottom - CONTROLS_H - TOPBAR_H;
  const canvasW = Math.min(screenW, (availH * 9) / 16);
  const canvasH = (canvasW * 16) / 9;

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

  // Etkin kare çubuğu: SLIDE_MS boyunca dolar, bitince sonraki kare.
  useEffect(() => {
    progress.stopAnimation();
    progress.setValue(0);
  }, [index, progress]);

  useEffect(() => {
    if (!slides.length || paused || sharing || frozen) {
      progress.stopAnimation();
      return;
    }
    let cancelled = false;
    progress.stopAnimation((value) => {
      if (cancelled) return;
      Animated.timing(progress, {
        toValue: 1,
        duration: SLIDE_MS * (1 - value),
        easing: Easing.linear,
        useNativeDriver: false,
      }).start(({ finished }) => {
        if (finished && !cancelled && index < slides.length - 1) go(1);
      });
    });
    return () => {
      cancelled = true;
      progress.stopAnimation();
    };
  }, [index, paused, sharing, frozen, slides.length, go, progress]);

  if (!auth.user && !demo) return <Redirect href="/giris" />;

  const share = async () => {
    const slide = slides[index];
    if (!slide) return;
    setSharing(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 120)); // video → kapak karesi çizilsin
      const outcome = await captureAndShare(shotRef, "story", shareFileName(`${YEAR}-ozetim`, slide.key));
      if (outcome === "unavailable") toast.show({ message: "Bu cihazda paylaşım kapalı.", tone: "warn" });
    } catch {
      toast.show({ message: "Görsel hazırlanamadı. Tekrar dene.", tone: "danger" });
    } finally {
      setSharing(false);
    }
  };

  const close = () => (router.canGoBack() ? router.back() : router.replace("/profil"));
  const slide = slides[index];
  const last = index === slides.length - 1;

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <StatusBar style="light" />
      {!data ? (
        query.isError ? (
          <View style={styles.center}>
            <ErrorState error={query.error} onRetry={query.refetch} />
          </View>
        ) : (
          <View style={styles.center}>
            <Text style={styles.loading}>{`${YEAR} hikâyen hazırlanıyor…`}</Text>
          </View>
        )
      ) : slide ? (
        <>
          {/* İlerleme çubuğu + kapat: karenin ÜSTÜNDE ayrı şerit (karenin künyesini örtmez). */}
          <View style={[styles.topBar, { width: canvasW }]}>
            <View style={styles.bars}>
              {slides.map((s, i) => (
                <View key={s.key} style={styles.barTrack}>
                  <Animated.View
                    style={[
                      styles.barFill,
                      {
                        width: i < index ? "100%" : i > index ? "0%" : frozen ? "100%" : progress.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }),
                      },
                    ]}
                  />
                </View>
              ))}
            </View>
            <Touchable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel="Kapat" style={styles.close}>
              <Ionicons name="close" size={22} color={P.onDark} />
            </Touchable>
          </View>
          <View style={[styles.stage, { width: canvasW, height: canvasH }]}>
            {/* Yakalanan alan yalnız bu kap: kontroller kardeş katmanda. */}
            <View ref={shotRef} collapsable={false} style={styles.canvas}>
              <WrappedCanvas key={slide.key} slide={slide} width={canvasW} index={index} total={slides.length} capturing={sharing} />
            </View>

            {/* Dokunma bölgeleri: sol üçte bir geri, kalan ileri; basılı tut duraklatır. */}
            <View style={StyleSheet.absoluteFill}>
              <View style={styles.tapRow}>
                <Pressable
                  style={styles.tapBack}
                  onPress={() => go(-1)}
                  onLongPress={() => setPaused(true)}
                  onPressOut={() => setPaused(false)}
                  delayLongPress={220}
                  accessibilityRole="button"
                  accessibilityLabel="Önceki kare"
                />
                <Pressable
                  style={styles.tapNext}
                  onPress={() => go(1)}
                  onLongPress={() => setPaused(true)}
                  onPressOut={() => setPaused(false)}
                  delayLongPress={220}
                  accessibilityRole="button"
                  accessibilityLabel="Sonraki kare"
                />
              </View>
            </View>

          </View>

          <View style={[styles.controls, { width: canvasW }]}>
            <Button label={last ? "Kartımı paylaş" : "Bu kareyi paylaş"} icon="share-social-outline" onPress={share} loading={sharing} onDark size="lg" style={styles.flex} />
            {last ? (
              <Touchable onPress={() => setIndex(0)} style={styles.round} accessibilityRole="button" accessibilityLabel="Baştan izle">
                <Ionicons name="refresh" size={20} color={P.onDark} />
              </Touchable>
            ) : (
              <Touchable onPress={() => go(1)} style={styles.round} accessibilityRole="button" accessibilityLabel="Sonraki kare">
                <Ionicons name="chevron-forward" size={22} color={P.onDark} />
              </Touchable>
            )}
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: P.gradientInk[1], alignItems: "center" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: space.lg },
  loading: { ...type.body, color: P.onDarkMuted },
  stage: { borderRadius: radius.xl, overflow: "hidden" },
  canvas: { flex: 1 },
  tapRow: { flex: 1, flexDirection: "row" },
  tapBack: { flex: 1 },
  tapNext: { flex: 2 },
  topBar: { height: TOPBAR_H, paddingHorizontal: space.sm, flexDirection: "row", alignItems: "center", gap: space.sm },
  bars: { flex: 1, flexDirection: "row", gap: 3 },
  barTrack: { flex: 1, height: 3, borderRadius: 2, backgroundColor: P.borderOnDark, overflow: "hidden" },
  barFill: { height: 3, backgroundColor: P.onDark },
  close: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  controls: { height: CONTROLS_H, flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.md },
  flex: { flex: 1 },
  round: { width: 52, height: 52, borderRadius: radius.pill, borderWidth: 1, borderColor: P.borderOnDark, alignItems: "center", justifyContent: "center" },
});
