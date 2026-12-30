/**
 * CollapsibleScreen — kimlik taşıyan detay sayfalarının (maç, takım, oyuncu)
 * KAYAN başlığı.
 *
 *   ┌ sabit satır: ‹  [ad — kaydırınca belirir]            ⤴ ┐  ← hep yerinde
 *   │ kimlik (hero) ─ listenin İÇİNDE, içerikle birlikte kayar│
 *   ├ sekme şeridi ─ kimliğin altında; kimlik geçince satırın │
 *   │                 altına YAPIŞIR                           │
 *   └ sekme içeriği …                                          ┘
 *
 * NEDEN (ScreenHeader + useHeaderScroll yerine): eski başlık listenin DIŞINDA
 * duruyordu; kimlik eşik aşılınca kısa bir animasyonla kapanıyor, o ana kadar
 * ekranın üstü yerinde sabit kalıyordu — kullanıcı aşağı kaydırırken başlığın
 * "kaymadığını", yalnız altındaki listenin oynadığını görüyordu. Şimdi kimlik
 * her sekmenin kaydırma içeriğinin ilk parçasıdır (`CollapsibleTop`), yani
 * parmağı birebir izler; yalnız geri/eylem satırı ve sekme şeridi sabit kalır.
 *
 * NEDEN ŞERİT AYRI KATMAN: yapışkan şerit kaydırma içeriğinde olsaydı her
 * sekme listesinin (ScrollView, FlatList, SectionList) yapışkan başlık
 * düzenini ayrı ayrı kurmak gerekirdi. Şerit bunun yerine listenin üstünde
 * duran bir katmandır; konumu kaydırma değerinden YEREL sürücüyle türetilir
 * (`translateY`) — düzen değişmez, liste parmağın altında oynamaz, eski
 * başlığın geri besleme titremesi (bkz. useHeaderScroll) kurulamaz. İçerikte
 * şeridin yüksekliği kadar boşluk bırakılır.
 *
 * KULLANIM:
 *   const collapse = useCollapsibleHeader();
 *   <CollapsibleScreen collapse={collapse} title=… hero={…} strip={<Tabs …/>}>
 *     <SekmeIçeriği scrollProps={collapse.scrollProps} … />
 *   </CollapsibleScreen>
 *
 * Sekme içeriği kaydırma kabının (Animated.ScrollView / Animated.FlatList —
 * `onScroll` yerel sürücülü bir Animated.event'tir, düz ScrollView kabul
 * etmez) İLK çocuğu olarak `<CollapsibleTop contentStyle={…} />` çizer;
 * kaydırmayan hâller (yükleniyor, boş, hata) `<CollapsibleBody>` ile sarılır.
 * Bağlam yokken ikisi de hiçbir şey eklemez — bileşenler başka ekranlarda
 * değişmeden çalışır.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import {
  Animated,
  StyleSheet,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, frame, hairline, layout, radius, space, textScale, touchSlop, type } from "@/theme";
import { Aurora } from "./Aurora";
import { Badge, toneColors } from "./Badge";
import { HeaderToneContext, type HeaderTone } from "./HeaderTone";
import { Touchable } from "./Pressable";
import type { ScreenHeaderAction } from "./ScreenHeader";

/** Sabit satır: geri · ad · eylemler. */
const BAR_HEIGHT = layout.headerHeightCollapsed;
/** Satır zemini bu kadar kaydırmada tamamen opaklaşır. */
const BAR_FADE = 24;
/** iOS'ta aşağı çekince (esneme) içeriğin üstünde açılan boşluğu boyayan zemin. */
const OVERSCROLL = 1000;

const INK_START = { x: 1, y: 0.5 } as const;
const INK_END = { x: 0, y: 0.5 } as const;

export interface CollapsibleHeader {
  /** İçerik kaydırma konumu — yerel sürücüyle akar. */
  scrollY: Animated.Value;
  /** Sekme kaydırma kabına yayılır. */
  scrollProps: {
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
    scrollEventThrottle: number;
  };
  /** Sekme değişiminde: yeni liste tepeden başlar, başlık da açılır. */
  reset: () => void;
  /** Aşağı çekip yenile göstergesi sabit satırın altında belirsin. */
  refreshOffset: number;
}

export function useCollapsibleHeader(): CollapsibleHeader {
  const insets = useSafeAreaInsets();
  const scrollY = useRef(new Animated.Value(0)).current;
  const scrollProps = useMemo(
    () => ({
      // Yerel sürücü: yalnız transform/opaklık türetilir, JS iş parçacığı
      // kaydırma boyunca hiç uyanmaz.
      onScroll: Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
        useNativeDriver: true,
      }) as unknown as (event: NativeSyntheticEvent<NativeScrollEvent>) => void,
      scrollEventThrottle: 16,
    }),
    [scrollY],
  );
  const reset = useCallback(() => scrollY.setValue(0), [scrollY]);
  return { scrollY, scrollProps, reset, refreshOffset: insets.top + BAR_HEIGHT };
}

/* ───────────────────────── İçerikteki üst parça ───────────────────────── */

interface TopContext {
  node: React.ReactNode;
  refreshOffset: number;
}

const CollapsibleTopContext = createContext<TopContext | null>(null);

/** Kayan başlığın içinde miyiz? (Sekme bileşenleri dal ayırmak isterse.) */
export function useInCollapsibleScreen(): boolean {
  return useContext(CollapsibleTopContext) != null;
}

/**
 * Sekmenin kendi `useRefresh`'ine verilecek gösterge kayması: kayan başlıkta
 * sabit satırın yüksekliği, başka yerde 0.
 */
export function useCollapsibleRefreshOffset(): number {
  return useContext(CollapsibleTopContext)?.refreshOffset ?? 0;
}

const num = (value: unknown) => (typeof value === "number" ? value : 0);

/**
 * Kaydırma içeriğinin ilk çocuğu: atmosfer + kimlik + şerit boşluğu.
 *
 * `contentStyle` kaydırma kabının `contentContainerStyle`'ıdır: oradaki üst ve
 * yatay dolgu negatif kenar boşluğuyla geri alınır — kimlik kenardan kenara,
 * ekranın tepesinden başlar; dolgu kimlikten SONRAKİ içerik için kalır.
 */
export function CollapsibleTop({ contentStyle }: { contentStyle?: StyleProp<ViewStyle> }) {
  const ctx = useContext(CollapsibleTopContext);
  const { width } = useWindowDimensions();
  if (!ctx) return null;
  const flat = (StyleSheet.flatten(contentStyle) ?? {}) as ViewStyle;
  const top = num(flat.paddingTop ?? flat.paddingVertical ?? flat.padding);
  const side = num(flat.paddingHorizontal ?? flat.padding);
  /* TABLET: içerik `frame` ile daraltılıp ortalanmışsa kimlik yine kenardan
     kenara uzanır; kalan iki yan boşluk da geri alınır. */
  const gutter = typeof flat.maxWidth === "number" ? Math.max(0, (width - flat.maxWidth) / 2) : 0;
  return <View style={{ marginTop: -top, marginHorizontal: -side - gutter }}>{ctx.node}</View>;
}

/** Kaydırmayan hâller (yükleniyor, boş, hata): üst parça + içerik. */
export function CollapsibleBody({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const ctx = useContext(CollapsibleTopContext);
  if (!ctx) return <>{children}</>;
  return (
    <View style={[styles.body, style]}>
      {ctx.node}
      {children}
    </View>
  );
}

/* ───────────────────────────── Kabuk ───────────────────────────── */

export interface CollapsibleScreenProps {
  collapse: CollapsibleHeader;
  /** Kimlik kaydırılıp geçince sabit satırda beliren ad. */
  title: string;
  back?: boolean;
  onBack?: () => void;
  actions?: ScreenHeaderAction[];
  /**
   * "stage": grafit/mor sahne gradyanı (takım, oyuncu).
   * "transparent": kendi atmosferi olan ekran (maç) — `backdrop` çizilir.
   */
  variant?: "stage" | "transparent";
  /** Şeffaf kipte kimliğin arkasındaki atmosfer (mutlak konumlu). */
  backdrop?: React.ReactNode;
  /** Şeffaf kipte kaydırınca sabit satırın altına serilen zemin. */
  surface?: string;
  /** Kimlik bloğu. */
  hero: React.ReactNode;
  /** Yapışkan şerit (sayfa sekmeleri). */
  strip: React.ReactNode;
  /** Şeridin tonu: sahnede "ink", kâğıtta "paper". */
  stripTone?: HeaderTone;
  /** Şeridin zemini; verilmezse sahne gradyanı. */
  stripSurface?: string;
  /**
   * Şeridin altında, kâğıtta içerikle BİRLİKTE kayan ikinci düzey seçici
   * (ör. Maçlar ▸ Yaklaşan / Sonuçlar). `CollapsibleTop`/`CollapsibleBody`
   * çizdiği için yükleniyor, boş ve hata hâllerinde de yerinde durur.
   */
  lead?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

export function CollapsibleScreen({
  collapse,
  title,
  back = true,
  onBack,
  actions,
  variant = "stage",
  backdrop,
  surface,
  hero,
  strip,
  stripTone = variant === "stage" ? "ink" : "paper",
  stripSurface,
  lead,
  style,
  children,
}: CollapsibleScreenProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { scrollY } = collapse;
  const barHeight = insets.top + BAR_HEIGHT;
  const stage = variant === "stage";

  const [heroHeight, setHeroHeight] = useState(0);
  const [stripHeight, setStripHeight] = useState(0);

  const onHeroLayout = useCallback((event: LayoutChangeEvent) => {
    const next = Math.round(event.nativeEvent.layout.height);
    setHeroHeight((current) => (current === next ? current : next));
  }, []);
  const onStripLayout = useCallback((event: LayoutChangeEvent) => {
    const next = Math.round(event.nativeEvent.layout.height);
    setStripHeight((current) => (current === next ? current : next));
  }, []);

  const range = Math.max(heroHeight, 1);

  /* Şerit kimliğin altından başlar, kimlik geçince satırın altına yapışır;
     iOS esnemesinde (negatif konum) içerikle birlikte aşağı iner. */
  const stripY = useMemo(
    () =>
      scrollY.interpolate({
        inputRange: [0, range],
        outputRange: [barHeight + heroHeight, barHeight],
        extrapolateLeft: "extend",
        extrapolateRight: "clamp",
      }),
    [barHeight, heroHeight, range, scrollY],
  );
  const barOpacity = useMemo(
    () => scrollY.interpolate({ inputRange: [0, BAR_FADE], outputRange: [0, 1], extrapolate: "clamp" }),
    [scrollY],
  );
  const titleOpacity = useMemo(
    () => scrollY.interpolate({ inputRange: [range * 0.6, range], outputRange: [0, 1], extrapolate: "clamp" }),
    [range, scrollY],
  );
  const pinned = useMemo(
    () => scrollY.interpolate({ inputRange: [range - 1, range], outputRange: [0, 1], extrapolate: "clamp" }),
    [range, scrollY],
  );

  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  /* İçerikteki üst parça — her sekme kendi listesinin başında çizer. */
  const top = useMemo<TopContext>(
    () => ({
      node: (
        <>
        <HeaderToneContext.Provider value="ink">
          <View style={[styles.top, stage ? styles.topInk : styles.topBare]}>
            <View
              pointerEvents="none"
              style={[styles.overscroll, { backgroundColor: stage ? colors.inkBlock : colors.matchTint }]}
            />
            {stage ? (
              <View style={StyleSheet.absoluteFill} pointerEvents="none">
                <InkFill />
                <Aurora variant="stage" />
              </View>
            ) : (
              backdrop
            )}
            <View style={{ height: barHeight }} />
            <View onLayout={onHeroLayout}>{hero}</View>
            <View style={{ height: stripHeight }} />
          </View>
        </HeaderToneContext.Provider>
        {lead ? <View style={styles.lead}>{lead}</View> : null}
        </>
      ),
      refreshOffset: barHeight,
    }),
    [backdrop, barHeight, hero, lead, onHeroLayout, stage, stripHeight],
  );

  const ink = colors.onDark;

  return (
    <View style={[styles.screen, style]}>
      <CollapsibleTopContext.Provider value={top}>{children}</CollapsibleTopContext.Provider>

      {/* YAPIŞKAN ŞERİT — kimlik ölçülene dek gizli (yanlış yerde bir kare çizilmesin). */}
      <Animated.View
        onLayout={onStripLayout}
        style={[
          styles.strip,
          stripSurface ? { backgroundColor: stripSurface } : styles.stripInk,
          { opacity: heroHeight > 0 ? 1 : 0, transform: [{ translateY: stripY }] },
        ]}
      >
        {stripSurface ? null : <InkFill />}
        <HeaderToneContext.Provider value={stripTone}>{strip}</HeaderToneContext.Provider>
        <Animated.View
          pointerEvents="none"
          style={[styles.border, stripTone === "ink" ? styles.borderOnDark : null, { opacity: pinned }]}
        />
      </Animated.View>

      {/* SABİT SATIR — güvenli alanı da kaplar; zemini kaydırınca belirir. */}
      <View style={[styles.bar, { paddingTop: insets.top }]} pointerEvents="box-none">
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            stage ? styles.barInk : { backgroundColor: surface ?? colors.matchTint },
            { opacity: barOpacity },
          ]}
        >
          {stage ? <InkFill /> : null}
        </Animated.View>

        <HeaderToneContext.Provider value="ink">
          <View style={styles.row}>
            {back ? (
              <Touchable
                feedback="icon"
                onPress={handleBack}
                hitSlop={touchSlop(36)}
                accessibilityRole="button"
                accessibilityLabel="Geri"
                style={styles.backButton}
              >
                <Ionicons name="chevron-back" size={24} color={ink} />
              </Touchable>
            ) : null}

            <View style={[styles.titleBlock, back ? null : styles.titleBlockFlush]} pointerEvents="none">
              <Animated.Text
                accessibilityRole="header"
                numberOfLines={1}
                style={[styles.title, { color: ink, opacity: titleOpacity }]}
                {...textScale.dense}
              >
                {title}
              </Animated.Text>
            </View>

            {actions?.slice(0, 3).map((action) => (
              <Touchable
                key={action.icon + action.accessibilityLabel}
                feedback="icon"
                haptic="light"
                onPress={action.onPress}
                hitSlop={touchSlop(34)}
                accessibilityRole="button"
                accessibilityLabel={action.accessibilityLabel}
                style={styles.action}
              >
                <Ionicons name={action.icon} size={20} color={action.tone ? toneColors(action.tone).fg : ink} />
                {action.badge != null ? (
                  <Badge
                    tone="brand"
                    variant="solid"
                    size="xs"
                    dot={action.badge === "dot"}
                    label={action.badge === "dot" ? undefined : action.badge}
                    floating
                    style={styles.actionBadge}
                    accessibilityLabel={action.badge === "dot" ? "Yeni" : `${action.badge} yeni`}
                  />
                ) : null}
              </Touchable>
            ))}
          </View>
        </HeaderToneContext.Provider>
      </View>
    </View>
  );
}

/** Sahne gradyanı — ışık sağdan (ScreenHeader ile aynı). */
function InkFill() {
  return <LinearGradient colors={colors.gradientInk} start={INK_START} end={INK_END} style={StyleSheet.absoluteFill} />;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  body: {
    flex: 1,
  },
  top: {
    overflow: "visible",
  },
  topInk: {
    backgroundColor: colors.inkBlock,
  },
  lead: {
    ...frame.page,
    paddingHorizontal: layout.screenPadding,
    paddingTop: space.md,
    paddingBottom: space.md,
  },
  topBare: {
    backgroundColor: colors.matchTint,
  },
  /* İçeriğin üstünde, ekran dışında kalan zemin: iOS esnemesinde beyaz boşluk
     yerine sahnenin rengi görünür. */
  overscroll: {
    position: "absolute",
    left: 0,
    right: 0,
    top: -OVERSCROLL,
    height: OVERSCROLL,
  },
  strip: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    overflow: "hidden",
  },
  stripInk: {
    backgroundColor: colors.inkBlock,
  },
  bar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
  },
  barInk: {
    backgroundColor: colors.inkBlock,
  },
  row: {
    height: BAR_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    gap: space.xxs,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  titleBlock: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
  },
  titleBlockFlush: {
    paddingLeft: layout.screenPadding - space.sm,
  },
  title: {
    ...type.h1,
  },
  action: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: space.xs,
    backgroundColor: colors.inkPill,
    borderWidth: hairline,
    borderColor: colors.borderOnDark,
  },
  actionBadge: {
    top: -2,
    right: -2,
    borderWidth: 2,
    borderColor: colors.inkBlock,
  },
  border: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: hairline,
    backgroundColor: colors.border,
  },
  borderOnDark: {
    backgroundColor: colors.chalk,
  },
});
