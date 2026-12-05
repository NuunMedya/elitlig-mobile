/**
 * KARŞILAMA — uygulamanın ilk karesi.
 *
 * İKİ AYRI DAVRANIŞ, TEK EKRAN:
 *
 *  1. İLK AÇILIŞ (`INTRO_SEEN_KEY` yok) → ÜÇ SLAYT. Kullanıcı ürünün ne
 *     yaptığını üç cümlede öğrenir ve sonunda ligini seçer. Slaytlar KENDİ
 *     KENDİNE İLERLEMEZ: okuma hızı kişiseldir ve otomatik geçen bir tanıtım,
 *     okumaya çalışan kullanıcıyla güreşir.
 *
 *  2. SONRAKİ AÇILIŞLAR → hiçbir şey göstermeden doğrudan sekmelere geçer.
 *     Eskiden burada 2,2 saniyelik ikinci bir yükleme karesi ("Ligin
 *     başlıyor") vardı; açılış animasyonunun (IntroSplash) hemen ardından
 *     gelen ikinci bir yükleme ekranı vakit kaybıydı ve kaldırıldı
 *     (kullanıcı isteği, Aralık 2026).
 *
 * SON DÜĞMENİN ADI SONUCUN ADIDIR: "Başlayalım" değil **"Ligini seç"** —
 * çünkü düğmeye basınca gerçekten şehir/lig seçim ekranı açılır. Butonun adı
 * ile varılan yerin adı aynı olmalı.
 *
 * GÖRSEL DİLİ: stok oyuncu fotoğrafı YOK. Uygulamanın kendi imza öğesi olan
 * tebeşir geometrisi (`ChalkArc`) koyu blok üstünde kullanılıyor. Sahip
 * olmadığımız bir fotoğrafı temsili koymak, ürünün geri kalanında ısrarla
 * kaçınılan "hazır şablon" hissinin ta kendisi olurdu.
 *
 * NEDEN İKİ EKRAN DA KOYU MOR: bu ekran, işletim sisteminin açılış
 * (splash) karesinin DEVAMIDIR. Splash mor bir alanın ortasında beyaz
 * markadır; buraya gelince zemin açık lavantaya atlayınca marka bir kare
 * için yanıp sönüyor, üstelik beyaz logo açık zeminde GÖRÜNMÜYORDU. Aynı
 * mor alanda aynı yerde duran aynı marka, açılışı iki ayrı ekran değil tek
 * bir hareket yapar; lavanta kâğıt ancak sekmelere geçince açılır.
 *
 * LOGO ARTIK `BrandMark`TIR: ham `Image` + beyaz PNG bırakılmadı, çünkü o
 * kombinasyon zeminin koyu olmasına BEL BAĞLIYORDU. `BrandMark` kendi mor
 * karosunu getirir; ekran hangi zeminde olursa olsun marka görünür.
 *
 * HAREKET (yerel sürücü, "Hareketi azalt"a uyar):
 *   · Slaytlar parmakla birlikte akar: ikon sahnesi kayarken hafifçe küçülüp
 *     sönükleşir, metin biraz daha hızlı kayar (derinlik hissi); sayfa
 *     noktaları kaydırma konumundan beslenir (`PagerDots`).
 *   · İlk slayt açılışta aşağıdan belirir; düğme metni slayta göre değişir.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  type FlatList,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Aurora, BrandMark, Button, ChalkArc, PagerDots, Reveal, Touchable, useReduceMotion } from "@/components/ui";
import { INTRO_SEEN_KEY } from "@/lib/storage";
import { colors, glowStyle, radius, space, textScale, type, upperTR } from "@/theme";

/**
 * Üç slayt — üç cümle.
 *
 * Metinler ürünün GERÇEKTEN yaptığı şeyi söyler; "hayalini yaşa" tarzı bir
 * vaat yok. Her başlık 16px (sayfa başlığı istisnası), gövde 13px.
 */
const SLIDES = [
  {
    key: "lig",
    icon: "trophy-outline" as const,
    title: "Şehrindeki amatör lig, cebinde",
    body: "Fikstür, puan durumu, canlı skor ve kadrolar — hepsi kendi ligin için.",
  },
  {
    key: "mac",
    icon: "football-outline" as const,
    title: "Maçı dakika dakika takip et",
    body: "Goller, kartlar ve değişiklikler canlı düşer; takımın gol atınca telefonun titrer.",
  },
  {
    key: "oyuncu",
    icon: "person-outline" as const,
    title: "Kendi istatistiğini gör",
    body: "Maç puanların, gollerin ve piyasa değerin oyuncu sayfanda birikir.",
  },
];

export default function HosgeldinScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();

  /** null = henüz okunmadı; ekran o an hiçbir şey çizmez (tek kare). */
  const [intro, setIntro] = useState<boolean | null>(null);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    AsyncStorage.getItem(INTRO_SEEN_KEY)
      .then((value) => setIntro(value !== "1"))
      .catch(() => setIntro(false));
  }, []);

  /*
   * SONRAKİ AÇILIŞLAR: ikinci bir yükleme karesi ("Ligin başlıyor") YOK.
   * Açılış animasyonu (IntroSplash) uygulamanın üstünde oynarken burası
   * doğrudan sekmelere geçer; kullanıcı logo animasyonundan sonra
   * bekletilmeden ana ekranı görür. Tanıtım yalnız ilk açılışta gösterilir.
   */
  useFocusEffect(
    useCallback(() => {
      if (intro === false) router.replace("/(tabs)");
    }, [intro, router]),
  );
  /** "Geç": tanıtım bayrağı yazılmazsa sekmeler yeniden şehir seçimine yönlendirir. */
  const skip = useCallback(() => {
    void AsyncStorage.setItem(INTRO_SEEN_KEY, "1")
      .catch(() => undefined)
      .then(() => router.replace("/(tabs)"));
  }, [router]);
  /** Tanıtımın sonu: şehir/lig seçimi. Düğmenin adı buranın adıdır. */
  const chooseLeague = useCallback(() => router.replace("/sehir"), [router]);

  return intro === null ? (
    <SafeAreaView style={styles.screen} />
  ) : intro ? (
    <IntroSlides
      width={width}
      index={index}
      onIndex={setIndex}
      onSkip={skip}
      onFinish={chooseLeague}
      onLogin={() => router.push("/giris")}
    />
  ) : (
    // Tanıtımı görmüş kullanıcı: yukarıdaki etki sekmelere geçer; bu kare
    // açılış animasyonunun altında kalır, görünmez.
    <SafeAreaView style={styles.screen} />
  );
}

/* ============================== ÜÇ SLAYT ============================== */

function IntroSlides({
  width,
  index,
  onIndex,
  onSkip,
  onFinish,
  onLogin,
}: {
  width: number;
  index: number;
  onIndex: (value: number) => void;
  onSkip: () => void;
  onFinish: () => void;
  onLogin: () => void;
}) {
  const listRef = useRef<FlatList<(typeof SLIDES)[number]>>(null);
  /* Kaydırma konumu yerel sürücüde: noktalar ve slayt paralaksı JS'e uğramaz. */
  const scrollX = useRef(new Animated.Value(0)).current;
  const progress = useMemo(() => Animated.divide(scrollX, Math.max(1, width)), [scrollX, width]);
  const handleScroll = useMemo(
    () => Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: true }),
    [scrollX],
  );
  const last = index === SLIDES.length - 1;
  /* Slayt yüksekliği listenin ölçülen yüksekliğidir: yatay listede öğe
     yüksekliği içerikten gelir ve slayt ekranın üst yarısına yapışıyordu;
     ölçülen yükseklikle içerik dikeyde ortalanır. */
  const [listHeight, setListHeight] = useState(0);

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const next = Math.round(e.nativeEvent.contentOffset.x / width);
      if (next !== index && next >= 0 && next < SLIDES.length) onIndex(next);
    },
    [width, index, onIndex],
  );

  const next = useCallback(() => {
    if (last) {
      onFinish();
      return;
    }
    listRef.current?.scrollToOffset({ offset: (index + 1) * width, animated: true });
    onIndex(index + 1);
  }, [last, index, width, onFinish, onIndex]);

  return (
    <SafeAreaView style={[styles.screen, styles.dark]} edges={["top", "bottom"]}>
      {/* Gece teması: tanıtımın arkasında kayan aurora ışığı. */}
      <Aurora variant="stage" style={StyleSheet.absoluteFill} />
      {/* Marka tanıtım boyunca ekranda kalır: üç slayt boyunca kullanıcının
          NEREDE olduğunu söyleyen tek sabit öğe odur. */}
      <View style={styles.skipRow}>
        <BrandMark size="sm" />
        <Touchable
          feedback="button"
          haptic="none"
          onPress={onSkip}
          accessibilityRole="button"
          accessibilityLabel="Tanıtımı geç"
        >
          <Text style={styles.skip} {...textScale.dense}>
            Geç
          </Text>
        </Touchable>
      </View>

      <Animated.FlatList
        ref={listRef}
        data={SLIDES}
        keyExtractor={(item) => item.key}
        renderItem={({ item, index: i }) => (
          <Slide slide={item} width={width} height={listHeight} step={i + 1} progress={progress} />
        )}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        bounces={false}
        onLayout={(event) => setListHeight(Math.round(event.nativeEvent.layout.height))}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScroll}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
      />

      <View style={styles.footer}>
        {/* Sayfa noktaları — aktif olan mercan, diğerleri sönük. */}
        <PagerDots count={SLIDES.length} progress={progress} onDark />

        <Button
          label={last ? "Ligini seç" : "Devam"}
          icon={last ? "arrow-forward" : undefined}
          iconPosition="right"
          size="lg"
          fullWidth
          onPress={next}
          accessibilityHint={last ? "Şehir ve lig seçim ekranını açar" : undefined}
          testID="intro-next"
        />

        {/* Üyesi olan kullanıcı üç slaytı ve sihirbazı beklemeden girebilsin. */}
        <Touchable
          feedback="button"
          haptic="none"
          onPress={onLogin}
          accessibilityRole="button"
          accessibilityLabel="Hesabım var, giriş yap"
          style={styles.introLogin}
        >
          <Text style={styles.fastLink} {...textScale.dense}>
            Hesabım var, giriş yap
          </Text>
        </Touchable>
      </View>
    </SafeAreaView>
  );
}

/**
 * Tek slayt. Görsel yerine imza geometrisi: koyu blok + tebeşir yayı + ikon.
 * Sahip olmadığımız bir stok fotoğrafı koymaktansa ürünün kendi dili.
 */
function Slide({
  slide,
  width,
  height,
  step,
  progress,
}: {
  slide: (typeof SLIDES)[number];
  width: number;
  height: number;
  step: number;
  /** Sayfa ilerlemesi (0 … SLIDES.length-1), kaydırmayla akar. */
  progress: Animated.AnimatedInterpolation<number> | Animated.AnimatedDivision<number>;
}) {
  const reduceMotion = useReduceMotion();
  const page = step - 1;
  const inputRange = [page - 1, page, page + 1];

  /* Sahne yerinde hafifçe küçülür ve söner; metin sayfadan biraz hızlı kayar.
     "Hareketi azalt" açıkken slaytlar düz kayar. */
  const artStyle = reduceMotion
    ? null
    : {
        opacity: progress.interpolate({ inputRange, outputRange: [0.25, 1, 0.25], extrapolate: "clamp" }),
        transform: [
          { scale: progress.interpolate({ inputRange, outputRange: [0.86, 1, 0.86], extrapolate: "clamp" }) },
        ],
      };
  const textStyle = reduceMotion
    ? null
    : {
        opacity: progress.interpolate({ inputRange, outputRange: [0, 1, 0], extrapolate: "clamp" }),
        transform: [
          {
            translateX: progress.interpolate({
              inputRange,
              outputRange: [width * 0.18, 0, -width * 0.18],
              extrapolate: "clamp",
            }),
          },
        ],
      };

  return (
    <View style={[styles.slide, { width }, height > 0 ? { height } : null]}>
      <Animated.View style={[styles.art, artStyle]}>
        <ChalkArc
          width={width - space.xl * 2}
          height={260}
          color={colors.onDarkMuted}
          thickness={1}
        />
        {/* Yalnız ilk slaytın ikonu açılışta büyüyerek gelir. */}
        <Reveal enabled={page === 0} distance={0} scaleFrom={0.8} style={styles.artHalo}>
          <View style={[styles.artIcon, glowStyle(colors.glow, 3)]}>
            {/* Gece teması: ikon kutusu imza degradesiyle parlar. */}
            <LinearGradient
              colors={colors.gradientSignature}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[StyleSheet.absoluteFill, { borderRadius: radius.xl }]}
            />
            <Ionicons name={slide.icon} size={40} color={colors.onDark} />
          </View>
        </Reveal>
      </Animated.View>

      <Animated.View style={[styles.slideTexts, textStyle]}>
        <Reveal enabled={page === 0} delay={120} style={styles.slideTexts}>
          <Text style={styles.slideStep} {...textScale.badge}>
            {upperTR(`${step} / ${SLIDES.length}`)}
          </Text>
          <Text style={styles.slideTitle} {...textScale.dense}>
            {slide.title}
          </Text>
          <Text style={styles.slideBody} {...textScale.long}>
            {slide.body}
          </Text>
        </Reveal>
      </Animated.View>
    </View>
  );
}

/* ================================ STİLLER ================================ */

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  /* Tanıtım koyu blok üstünde: üç slayt ürünün "sahne" hâlidir.
     DAİMA KOYU (`inkBlock`): `inverse` koyu temada açık bir yüzeydir ve
     slaytların beyaz metni orada görünmüyordu. */
  dark: {
    backgroundColor: colors.inkBlock,
  },

  /* — Üç slayt — */
  skipRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space.xl,
    paddingTop: space.md,
  },
  skip: {
    ...type.caption,
    color: colors.onDarkMuted,
  },
  slide: {
    justifyContent: "center",
    paddingHorizontal: space.xl,
    gap: space.sm,
  },
  art: {
    height: 260,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: space.xxl,
  },
  /* İkonun etrafında ikinci, daha geniş bir halka: tebeşir yayının merkezini
     işaret eder ve ikonu "sahnenin ortasına" oturtur. */
  artHalo: {
    width: 132,
    height: 132,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    /* Opak: tebeşir yayı halkanın ARKASINDAN geçer, ikonu kesmez. */
    backgroundColor: colors.inkBlock,
    borderWidth: 1,
    borderColor: colors.inkPillBorder,
  },
  artIcon: {
    width: 88,
    height: 88,
    borderRadius: radius.xl,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.inkPill,
    borderWidth: 1,
    borderColor: colors.inkPillBorder,
  },
  slideStep: {
    ...type.overline,
    color: colors.brandOnDark,
  },
  slideTitle: {
    ...type.display,
    color: colors.onDark,
  },
  slideBody: {
    ...type.body,
    color: colors.onDarkMuted,
  },
  footer: {
    paddingHorizontal: space.xl,
    paddingBottom: space.lg,
    gap: space.lg,
  },
  slideTexts: {
    gap: space.sm,
  },
  introLogin: {
    alignSelf: "center",
    paddingVertical: space.xs,
  },

  fastLink: {
    ...type.label,
    color: colors.brandOnDark,
  },
});
