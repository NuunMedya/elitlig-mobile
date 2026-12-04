/**
 * PAYLAŞIM STÜDYOSU — her sayfanın "paylaş" kapısı.
 *
 * NE: tam ekran pencere. Üstte canlı ÖNİZLEME (ekrana sığan ölçekte), altında
 * denetimler: boy (Story 1080×1920 · Gönderi 1080×1350), stil (Gece · Saha ·
 * Neon · Minimal — adlı haplar), tasarım seçici (gruplara ayrılmış yatay
 * kaydırmalı küçük önizlemeler: "Skor", "Detay", "Oyuncu"…), sayfaya özgü
 * ayar yuvası (sıra aralığı, ölçüt, gün…) ve "Kaydet / Paylaş".
 *
 * TAM ÇÖZÜNÜRLÜK: önizleme ölçeklenmiş bir KOPYADIR; yakalanan şey ondan
 * ayrı, ekranın arkasında duran görünmez bir kaptır. O kap 1080 px ÷
 * PixelRatio genişliğinde çizilir (3x telefonda 360 dp) — yani cihazın
 * gerçek pikselleriyle tam 1080 px; `captureRef` `width/height` ile çıktıyı
 * kesin 1080 × 1920 / 1080 × 1350'ye sabitler. Şablonlar tasarım birimiyle
 * çizildiği için (bkz. lib/share/canvas.ts) iki kap birebir aynı düzendedir.
 *
 * KAYDET / PAYLAŞ: cihazın yerel paylaşım sayfası açılır — "Görüntüyü
 * Kaydet" galeriye indirir; Instagram, WhatsApp vb. doğrudan alır. Web
 * önizlemesinde PNG dosyası indirilir (bkz. lib/share/capture.ts).
 *
 * METİN (isteğe bağlı, `editableText`): yönetimdeki İçerik havuzu gibi
 * girişler görselin üstüne ya da altına kendi yazısını (ör. "HAFTA SONU
 * BÜYÜK DERBİ") ekleyebilir. Yazı önizlemede ve yakalanan PNG'de aynı
 * bantla çizilir; küçük resimlere çizilmez. Kapalıyken eski davranış aynen.
 *
 * KAPSAM: stüdyo veri bilmez; sayfa ona şablon listesini (`templates`) ve
 * varsa ayar bileşenini (`setup`) verir. Sayfa girişleri
 * `components/share/*Share.tsx` dosyalarındadır.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  PixelRatio,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Defs, LinearGradient, Stop } from "react-native-svg";

import { Aurora, Button, Input, SegmentedControl, Touchable } from "@/components/ui";
import { font, SAFE, SHARE_FORMATS, type ShareFormat } from "@/lib/share/canvas";
import { captureAndShare, shareFileName } from "@/lib/share/capture";
import { SHARE_THEMES, shareTheme, type ShareThemeKey } from "@/lib/share/palette";
import { colors, fonts, glowStyle, hairline, layout, radius, space, textScale, type, upperTR } from "@/theme";
import { makeFrame, type ShareFrame, type ShareTemplateDef } from "./canvas/types";

export interface ShareStudioProps {
  visible: boolean;
  onClose: () => void;
  /** Başlık: "Maç sonucu", "Puan durumu"… */
  title: string;
  /** Başlık altı bağlam: "Saint Diriliş – Haymana · FREELİG". */
  subtitle?: string | null;
  templates: ShareTemplateDef[];
  /** Dosya adının parçaları ("mac-sonucu", 11192). */
  fileParts: (string | number | null | undefined)[];
  /** Sayfaya özgü ayar (aralık sorusu, ölçüt, gün seçimi). */
  setup?: React.ReactNode;
  /** Veri henüz yok: önizleme yerine bekleme / boş durum. */
  status?: { kind: "loading" } | { kind: "empty"; message: string } | null;
  /** Başlangıç teması ("neon" maç sonu kutlaması gibi). */
  initialTheme?: ShareThemeKey;
  /** Kullanıcı görsele kendi yazısını ekleyebilsin (üstte / altta bant). */
  editableText?: boolean;
}

type CaptionPos = "top" | "bottom";
const CAPTION_POS_ITEMS: { key: CaptionPos; label: string }[] = [
  { key: "top", label: "Yazı üstte" },
  { key: "bottom", label: "Yazı altta" },
];
const CAPTION_MAX = 60;

/** Kullanıcı yazısı: tuval birimiyle çizilen, okunaklı koyu bant. */
function CaptionBand({ f, text, pos }: { f: ShareFrame; text: string; pos: CaptionPos }) {
  const { u, t } = f;
  const safe = SAFE[f.fmt];
  const edge = pos === "top" ? { top: u(safe.top + 6) } : { bottom: u(safe.bottom + 22) };
  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", left: u(safe.side), right: u(safe.side), alignItems: "center", ...edge }}
    >
      <View
        style={{
          paddingHorizontal: u(12),
          paddingVertical: u(6),
          borderRadius: u(8),
          backgroundColor: t.dark ? "rgba(6,8,18,0.82)" : "rgba(255,255,255,0.9)",
          borderWidth: Math.max(1, u(0.8)),
          borderColor: t.sigA,
        }}
      >
        <Text
          allowFontScaling={false}
          numberOfLines={2}
          style={[font(u, "name", text.length > 32 ? 0.82 : 1), { color: t.ink, textAlign: "center" }]}
        >
          {text}
        </Text>
      </View>
    </View>
  );
}

const FORMAT_ITEMS = (Object.keys(SHARE_FORMATS) as ShareFormat[]).map((key) => ({
  key,
  label: key === "story" ? "Story · 9:16" : "Gönderi · 4:5",
}));

/** Küçük resim genişliği (dp). */
const THUMB_W = 56;

export function ShareStudio({
  visible,
  onClose,
  title,
  subtitle,
  templates,
  fileParts,
  setup,
  status,
  initialTheme = "gece",
  editableText = false,
}: ShareStudioProps) {
  const insets = useSafeAreaInsets();
  const [fmt, setFmt] = useState<ShareFormat>("story");
  const [themeKey, setThemeKey] = useState<ShareThemeKey>(initialTheme);
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const [area, setArea] = useState<{ w: number; h: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const shotRef = useRef<View>(null);
  const [caption, setCaption] = useState("");
  const [captionPos, setCaptionPos] = useState<CaptionPos>("top");
  const captionText = editableText ? caption.trim() : "";

  const theme = shareTheme(themeKey);
  const active = templates.find((item) => item.key === pickedKey) ?? templates[0] ?? null;

  /* Seçici grupları: aynı `group` adını taşıyanlar ilk göründükleri sırada
     yan yana toplanır. Tek grup (ya da hiç grup) varsa başlık çizilmez. */
  const groups = useMemo(() => {
    const out: { name: string; items: ShareTemplateDef[] }[] = [];
    for (const item of templates) {
      const name = item.group ?? "";
      const found = out.find((g) => g.name === name);
      if (found) found.items.push(item);
      else out.push({ name, items: [item] });
    }
    return out.length > 1 ? out : out.map((g) => ({ ...g, name: "" }));
  }, [templates]);

  // Şablon listesi değişirse (veri geldi, ayar değişti) seçim geçerli kalsın.
  useEffect(() => {
    if (pickedKey && !templates.some((item) => item.key === pickedKey)) setPickedKey(null);
  }, [pickedKey, templates]);

  useEffect(() => {
    if (!visible) setNote(null);
  }, [visible]);

  const [uw, uh] = SHARE_FORMATS[fmt].units;
  const preview = useMemo(() => {
    if (!area) return null;
    const maxW = area.w - layout.screenPadding * 2;
    const maxH = area.h - space.lg * 2;
    const width = Math.max(120, Math.min(maxW, (maxH * uw) / uh));
    return makeFrame(fmt, Math.floor(width), theme);
  }, [area, fmt, theme, uh, uw]);

  /* Yakalama kabı: cihazın gerçek pikselleriyle 1080 genişlik. */
  const captureFrame = useMemo(() => makeFrame(fmt, SHARE_FORMATS[fmt].px[0] / PixelRatio.get(), theme), [fmt, theme]);
  const thumbFrame = useMemo(() => makeFrame(fmt, THUMB_W, theme), [fmt, theme]);

  const onArea = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (!area || Math.abs(area.w - width) > 1 || Math.abs(area.h - height) > 1) setArea({ w: width, h: height });
  };

  const save = async () => {
    if (!active || busy) return;
    setBusy(true);
    setNote(null);
    try {
      const outcome = await captureAndShare(shotRef, fmt, shareFileName(...fileParts, active.key, fmt));
      if (outcome === "downloaded") setNote({ tone: "ok", text: "PNG indirildi." });
      else if (outcome === "unavailable") setNote({ tone: "err", text: "Bu cihazda paylaşım menüsü açılamadı." });
    } catch (error) {
      if (__DEV__) console.warn("Paylaşım görseli oluşturulamadı", error);
      setNote({ tone: "err", text: "Görsel oluşturulamadı. Görseller yüklendikten sonra yeniden dene." });
    } finally {
      setBusy(false);
    }
  };

  const ready = !status && active;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        {/* YAKALAMA KABI — perdenin arkasında, ekranda görünmez. */}
        {visible && ready ? (
          <View style={styles.captureHost} pointerEvents="none" importantForAccessibility="no-hide-descendants">
            <View
              ref={shotRef}
              collapsable={false}
              style={{ width: captureFrame.W, height: captureFrame.H, overflow: "hidden", backgroundColor: theme.bgBottom }}
            >
              {active.render(captureFrame)}
              {captionText ? <CaptionBand f={captureFrame} text={captionText} pos={captionPos} /> : null}
            </View>
          </View>
        ) : null}

        {/* Yazı alanı açıkken iOS klavyesi denetimleri örtmesin (Android pencereyi kendisi küçültür). */}
        <KeyboardAvoidingView
          style={[styles.cover, { paddingTop: insets.top }]}
          behavior="padding"
          enabled={editableText && Platform.OS === "ios"}
        >
          <View style={styles.topBar}>
            <Touchable
              feedback="icon"
              haptic="light"
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Kapat"
              style={styles.closeBtn}
              hitSlop={8}
            >
              <Ionicons name="close" size={22} color={colors.textPrimary} />
            </Touchable>
            <View style={styles.titleBox}>
              <Text style={styles.overline} {...textScale.badge}>
                PAYLAŞIM STÜDYOSU
              </Text>
              <Text style={styles.title} numberOfLines={1} {...textScale.dense}>
                {title}
              </Text>
              {subtitle ? (
                <Text style={styles.subtitle} numberOfLines={1} {...textScale.dense}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
            <View style={styles.sizeTag}>
              <Text style={styles.sizeTagText} {...textScale.badge}>
                {SHARE_FORMATS[fmt].px.join("×")}
              </Text>
            </View>
          </View>

          {/* ÖNİZLEME */}
          <View style={styles.previewArea} onLayout={onArea}>
            <Aurora variant="header" style={StyleSheet.absoluteFill} />
            {status?.kind === "loading" ? (
              <ActivityIndicator color={colors.brand} />
            ) : status?.kind === "empty" ? (
              <View style={styles.emptyBox}>
                <Ionicons name="image-outline" size={28} color={colors.textTertiary} />
                <Text style={styles.emptyText} {...textScale.dense}>
                  {status.message}
                </Text>
              </View>
            ) : preview && active ? (
              <View
                style={[styles.previewFrame, { width: preview.W, height: preview.H }, glowStyle(colors.glow, 2)]}
                accessibilityRole="image"
                accessibilityLabel={`${active.label} önizlemesi`}
              >
                <View style={{ width: preview.W, height: preview.H, overflow: "hidden", borderRadius: radius.md }}>
                  {active.render(preview)}
                  {captionText ? <CaptionBand f={preview} text={captionText} pos={captionPos} /> : null}
                </View>
              </View>
            ) : null}
          </View>

          {/* DENETİMLER */}
          <View style={[styles.panel, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
            <SegmentedControl items={FORMAT_ITEMS} value={fmt} onChange={setFmt} size="sm" />

            {/* STİL — dört yayın paketi; her biri adıyla (renk noktası tek başına okunmuyordu). */}
            <View style={styles.styleRow} accessibilityRole="radiogroup" accessibilityLabel="Görsel stili">
              {SHARE_THEMES.map((item) => (
                <StylePill
                  key={item.key}
                  colors={item.swatch}
                  label={item.label}
                  selected={item.key === themeKey}
                  onPress={() => setThemeKey(item.key)}
                />
              ))}
            </View>

            {templates.length > 0 && !status ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.rail}
                style={styles.railScroll}
              >
                {groups.map((group, gi) => (
                  <View key={group.name || gi} style={[styles.group, gi > 0 ? styles.groupDivided : null]}>
                    {group.name ? (
                      <Text style={styles.groupLabel} numberOfLines={1} {...textScale.badge}>
                        {upperTR(group.name)}
                      </Text>
                    ) : null}
                    <View style={styles.groupRow}>
                      {group.items.map((item) => {
                        const selected = item.key === active?.key;
                        return (
                          <Touchable
                            key={item.key}
                            feedback="chip"
                            haptic="selection"
                            onPress={() => setPickedKey(item.key)}
                            accessibilityRole="button"
                            accessibilityState={{ selected }}
                            accessibilityLabel={`Tasarım: ${item.label}`}
                            style={styles.thumbCell}
                          >
                            <View style={[styles.thumb, selected ? styles.thumbOn : null]}>
                              <View style={{ width: thumbFrame.W, height: thumbFrame.H, overflow: "hidden", borderRadius: radius.xs }}>
                                {item.render(thumbFrame)}
                              </View>
                            </View>
                            <Text
                              style={[styles.thumbLabel, selected ? styles.thumbLabelOn : null]}
                              numberOfLines={1}
                              {...textScale.badge}
                            >
                              {item.label}
                            </Text>
                          </Touchable>
                        );
                      })}
                    </View>
                  </View>
                ))}
              </ScrollView>
            ) : null}

            {setup ? <View style={styles.setup}>{setup}</View> : null}

            {editableText && !status ? (
              <View style={styles.setup}>
                <Input
                  size="sm"
                  value={caption}
                  onChangeText={(value) => setCaption(value.slice(0, CAPTION_MAX))}
                  placeholder="Görsele yazı ekle (isteğe bağlı)"
                  accessibilityLabel="Görsele eklenecek yazı"
                  leadingIcon="text-outline"
                  maxLength={CAPTION_MAX}
                  returnKeyType="done"
                />
                {captionText ? (
                  <SegmentedControl items={CAPTION_POS_ITEMS} value={captionPos} onChange={setCaptionPos} size="sm" />
                ) : null}
              </View>
            ) : null}

            <Button
              label={busy ? "Hazırlanıyor…" : "Kaydet / Paylaş"}
              icon="download-outline"
              size="lg"
              fullWidth
              loading={busy}
              disabled={!ready}
              onPress={save}
              accessibilityHint="Görseli tam çözünürlükte oluşturur ve paylaşım menüsünü açar"
            />
            <Text style={[styles.hint, note?.tone === "err" ? styles.hintErr : null]} {...textScale.dense}>
              {note?.text ??
                (Platform.OS === "web"
                  ? "Görsel 1080 px PNG olarak indirilir."
                  : "Menüden “Görüntüyü kaydet” ile galeriye indir ya da Instagram’a gönder.")}
            </Text>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

/** Stil hapı: iki renkli degrade nokta + ad; seçiliyse marka çerçevesi. */
function StylePill({
  colors: pair,
  label,
  selected,
  onPress,
}: {
  colors: readonly [string, string];
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const id = useMemo(() => `sw${label.replace(/\W/g, "")}${Math.random().toString(36).slice(2, 7)}`, [label]);
  return (
    <Touchable
      feedback="chip"
      haptic="selection"
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${label} stili`}
      style={[styles.stylePill, selected ? styles.stylePillOn : null]}
      hitSlop={4}
    >
      <Svg width={SWATCH} height={SWATCH}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={pair[0]} />
            <Stop offset="1" stopColor={pair[1]} />
          </LinearGradient>
        </Defs>
        <Circle cx={SWATCH / 2} cy={SWATCH / 2} r={SWATCH / 2 - 0.5} fill={`url(#${id})`} stroke={colors.border} strokeWidth={1} />
      </Svg>
      <Text style={[styles.stylePillText, selected ? styles.stylePillTextOn : null]} numberOfLines={1} {...textScale.badge}>
        {label}
      </Text>
    </Touchable>
  );
}

const SWATCH = 14;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
    overflow: "hidden",
  },
  captureHost: {
    position: "absolute",
    left: 0,
    top: 0,
  },
  /* Perde: yakalama kabının ÜSTÜNDE opak zemin. */
  cover: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: layout.screenPadding,
    paddingTop: space.sm,
    paddingBottom: space.sm,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.glass,
    borderWidth: hairline,
    borderColor: colors.glassLine,
  },
  titleBox: {
    flex: 1,
  },
  overline: {
    ...type.overline,
    color: colors.brandAccent,
  },
  title: {
    ...type.h3,
    color: colors.textPrimary,
  },
  subtitle: {
    ...type.caption,
    color: colors.textTertiary,
  },
  sizeTag: {
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.accentDim,
  },
  sizeTagText: {
    ...type.nano,
    color: colors.accentText,
  },
  previewArea: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  previewFrame: {
    borderRadius: radius.md,
    borderWidth: hairline,
    borderColor: colors.glassLine,
    backgroundColor: colors.surface1,
  },
  emptyBox: {
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.huge,
  },
  emptyText: {
    ...type.bodySm,
    color: colors.textSecondary,
    textAlign: "center",
  },
  panel: {
    backgroundColor: colors.surface1,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    borderTopWidth: hairline,
    borderColor: colors.border,
    paddingHorizontal: layout.screenPadding,
    paddingTop: space.lg,
    gap: space.md,
  },
  styleRow: {
    flexDirection: "row",
    gap: space.s,
  },
  stylePill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
    height: 32,
    paddingHorizontal: space.s,
    borderRadius: radius.pill,
    borderWidth: hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
  },
  stylePillOn: {
    borderColor: colors.brand,
    backgroundColor: colors.brandDim,
  },
  stylePillText: {
    ...type.meta,
    color: colors.textSecondary,
  },
  stylePillTextOn: {
    fontFamily: fonts.semibold,
    color: colors.brandAccent,
  },
  group: {
    gap: space.xs,
  },
  groupDivided: {
    paddingLeft: space.md,
    borderLeftWidth: hairline,
    borderLeftColor: colors.border,
  },
  groupLabel: {
    ...type.nano,
    color: colors.textTertiary,
  },
  groupRow: {
    flexDirection: "row",
    gap: space.sm,
  },
  railScroll: {
    marginHorizontal: -layout.screenPadding,
  },
  rail: {
    paddingHorizontal: layout.screenPadding,
    gap: space.md,
  },
  thumbCell: {
    alignItems: "center",
    gap: space.xs,
  },
  thumb: {
    padding: space.xxs,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: colors.border,
  },
  thumbOn: {
    borderColor: colors.brand,
    backgroundColor: colors.brandDim,
  },
  thumbLabel: {
    ...type.meta,
    color: colors.textTertiary,
    maxWidth: THUMB_W + 12,
  },
  thumbLabelOn: {
    fontFamily: fonts.semibold,
    color: colors.brandAccent,
  },
  setup: {
    gap: space.sm,
  },
  hint: {
    ...type.caption,
    color: colors.textTertiary,
    textAlign: "center",
  },
  hintErr: {
    color: colors.danger,
  },
});


