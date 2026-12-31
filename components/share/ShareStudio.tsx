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
import * as Clipboard from "expo-clipboard";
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
import { ShareTurn } from "./ShareTurn";
import { makeFrame, type ShareFrame, type ShareTemplateDef } from "./canvas/types";

/**
 * İçerik havuzunun ek denetimleri (yönetim). Verilmezse stüdyo eski hâliyle
 * çalışır; üyelerin gördüğü paylaşım ekranı değişmez.
 */
export interface StudioExtras {
  /** Kare (1:1) boyu da sun. */
  square?: boolean;
  initialFormat?: ShareFormat;
  initialTheme?: ShareThemeKey;
  /** Açılışta seçili tasarım (şablon anahtarı); veride yoksa ilk tasarım. */
  initialTemplate?: string;
  /** Hazır gönderi metni: düzenlenir, kopyalanır, paylaşırken panoya alınır. */
  postText?: string | null;
  /** Kullanıcı "Paylaştım" dedi. */
  onShared?: () => void;
  /** Kullanıcının son boy / stil / tasarım seçimi (cihazda hatırlanır). */
  onChoice?: (choice: { format: ShareFormat; theme: ShareThemeKey; template: string | null }) => void;
  /** Aynı içeriği tam düzenleyicide aç. */
  onAdvanced?: () => void;
}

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
  status?: { kind: "loading" } | { kind: "empty"; message: string; onRetry?: () => void } | null;
  /** Başlangıç teması ("neon" maç sonu kutlaması gibi). */
  initialTheme?: ShareThemeKey;
  /** Kullanıcı görsele kendi yazısını ekleyebilsin (üstte / altta bant). */
  editableText?: boolean;
  /** İçerik havuzu ekleri. */
  studio?: StudioExtras;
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

const FORMAT_ITEMS: { key: ShareFormat; label: string }[] = [
  { key: "story", label: "Story · 9:16" },
  { key: "post", label: "Gönderi · 4:5" },
];
/* İçerik havuzunda üç boy vardır; etiketler telefona sığsın diye kısadır. */
const POOL_FORMAT_ITEMS: { key: ShareFormat; label: string }[] = [
  { key: "post", label: "Gönderi 4:5" },
  { key: "story", label: "Hikâye 9:16" },
  { key: "square", label: "Kare 1:1" },
];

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
  studio,
}: ShareStudioProps) {
  const insets = useSafeAreaInsets();
  const [fmt, setFmt] = useState<ShareFormat>(studio?.initialFormat ?? "story");
  const [themeKey, setThemeKey] = useState<ShareThemeKey>(studio?.initialTheme ?? initialTheme);
  const [pickedKey, setPickedKey] = useState<string | null>(studio?.initialTemplate ?? null);
  // Gönderi metni: kullanıcı dokunana kadar veriden gelen metin gösterilir.
  const [postDraft, setPostDraft] = useState<string | null>(null);
  const [postOpen, setPostOpen] = useState(false);
  const postText = postDraft ?? studio?.postText ?? "";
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
    if (templates.length && pickedKey && !templates.some((item) => item.key === pickedKey)) setPickedKey(null);
  }, [pickedKey, templates]);

  useEffect(() => {
    if (!visible) {
      setNote(null);
      setTurn(null);
    }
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

  /* Tek görsele sığmayan liste (kalabalık gün) birden çok görsele bölünür. */
  const [page, setPage] = useState(0);
  const pages = active?.pages?.(fmt) ?? 1;
  const shownPage = Math.min(page, pages - 1);
  /* Menüsü az önce kapanan görsel: kullanıcı işaretler ve sıradakine geçer. */
  const [turn, setTurn] = useState<number | null>(null);

  const onChoice = studio?.onChoice;
  const choose = (next: { format?: ShareFormat; theme?: ShareThemeKey; template?: string }) => {
    setTurn(null);
    if (next.format) setFmt(next.format);
    if (next.theme) setThemeKey(next.theme);
    if (next.template) setPickedKey(next.template);
    onChoice?.({ format: next.format ?? fmt, theme: next.theme ?? themeKey, template: next.template ?? active?.key ?? null });
  };

  const copyPost = async () => {
    try {
      await Clipboard.setStringAsync(postText);
      setNote({ tone: "ok", text: "Metin kopyalandı." });
    } catch {
      setNote({ tone: "err", text: "Metin kopyalanamadı." });
    }
  };

  const save = async (from = 0) => {
    if (!active || busy) return;
    setBusy(true);
    setNote(null);
    try {
      // Menüden Instagram'a geçilince metin yapıştırılmaya hazır olsun.
      if (postText) await Clipboard.setStringAsync(postText).catch(() => false);
      if (pages > 1) {
        // Sayfa çizilip arma görselleri otursun diye kısa beklenir.
        setPage(from);
        await new Promise((resolve) => setTimeout(resolve, 450));
      }
      const outcome = await captureAndShare(shotRef, fmt, shareFileName(...fileParts, active.key, fmt, pages > 1 ? from + 1 : null));
      setTurn(outcome !== "unavailable" && (pages > 1 || studio?.onShared) ? from : null);
      if (outcome === "downloaded") setNote({ tone: "ok", text: postText ? "PNG indirildi, metin kopyalandı." : "PNG indirildi." });
      else if (outcome === "shared" && postText) setNote({ tone: "ok", text: "Metin de kopyalandı; gönderiye yapıştırabilirsin." });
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
              {active.render(captureFrame, shownPage)}
              {captionText ? <CaptionBand f={captureFrame} text={captionText} pos={captionPos} /> : null}
            </View>
          </View>
        ) : null}

        {/* Yazı alanı açıkken iOS klavyesi denetimleri örtmesin (Android pencereyi kendisi küçültür). */}
        <KeyboardAvoidingView
          style={[styles.cover, { paddingTop: insets.top }]}
          behavior="padding"
          enabled={(editableText || Boolean(studio)) && Platform.OS === "ios"}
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
            {studio?.onAdvanced ? (
              <Touchable
                feedback="icon"
                haptic="light"
                onPress={studio.onAdvanced}
                accessibilityRole="button"
                accessibilityLabel="Stüdyoda düzenle"
                style={styles.closeBtn}
                hitSlop={8}
              >
                <Ionicons name="color-wand-outline" size={20} color={colors.textPrimary} />
              </Touchable>
            ) : null}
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
                {status.onRetry ? <Button label="Yeniden dene" icon="refresh" variant="secondary" size="sm" style={{ alignSelf: "center" }} onPress={status.onRetry} /> : null}
              </View>
            ) : preview && active ? (
              <View
                style={[styles.previewFrame, { width: preview.W, height: preview.H }, glowStyle(colors.glow, 2)]}
                accessibilityRole="image"
                accessibilityLabel={`${active.label} önizlemesi`}
              >
                <View style={{ width: preview.W, height: preview.H, overflow: "hidden", borderRadius: radius.md }}>
                  {active.render(preview, shownPage)}
                  {captionText ? <CaptionBand f={preview} text={captionText} pos={captionPos} /> : null}
                </View>
              </View>
            ) : null}
          </View>

          {/* DENETİMLER */}
          <View style={[styles.panel, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
            <SegmentedControl items={studio?.square ? POOL_FORMAT_ITEMS : FORMAT_ITEMS} value={fmt} onChange={(format) => choose({ format })} size="sm" />

            {/* STİL — dört yayın paketi; her biri adıyla (renk noktası tek başına okunmuyordu). */}
            <View style={styles.styleRow} accessibilityRole="radiogroup" accessibilityLabel="Görsel stili">
              {SHARE_THEMES.map((item) => (
                <StylePill
                  key={item.key}
                  colors={item.swatch}
                  label={item.label}
                  selected={item.key === themeKey}
                  onPress={() => choose({ theme: item.key })}
                />
              ))}
            </View>

            {templates.length > 0 && !status && !postOpen ? (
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
                            onPress={() => choose({ template: item.key })}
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

            {pages > 1 && !status && !postOpen ? (
              <SegmentedControl
                items={Array.from({ length: pages }, (_, i) => ({ key: String(i), label: `${i + 1}. görsel` }))}
                value={String(shownPage)}
                onChange={(key) => setPage(Number(key))}
                size="sm"
              />
            ) : null}

            {setup && !postOpen ? <View style={styles.setup}>{setup}</View> : null}

            {editableText && !status && !postOpen ? (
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

            {studio && postText && !status ? (
              postOpen ? (
                <View style={styles.setup}>
                  <Input
                    value={postText}
                    onChangeText={setPostDraft}
                    multiline
                    numberOfLines={7}
                    accessibilityLabel="Gönderi metni"
                    hint="Metin lig verisinden hazırlandı; istediğin gibi değiştir."
                  />
                  <Button label="Metni bitir" variant="secondary" size="sm" onPress={() => setPostOpen(false)} />
                </View>
              ) : (
                <View style={styles.postRow}>
                  <Touchable
                    feedback="row"
                    onPress={() => setPostOpen(true)}
                    style={styles.postText}
                    accessibilityRole="button"
                    accessibilityLabel="Gönderi metnini düzenle"
                  >
                    <Text style={styles.postTitle} {...textScale.badge}>
                      Gönderi metni
                    </Text>
                    <Text style={styles.postPreview} numberOfLines={1} {...textScale.dense}>
                      {postText.replace(/\s*\n+\s*/g, " · ")}
                    </Text>
                  </Touchable>
                  <Button label="Kopyala" icon="copy-outline" variant="secondary" size="sm" onPress={() => void copyPost()} />
                </View>
              )
            ) : null}

            {turn != null && !busy ? (
              <ShareTurn
                label={pages > 1 ? "Görsel paylaşım menüsüne verildi" : "Bunu paylaştın mı?"}
                index={turn}
                total={pages}
                onMark={studio?.onShared && turn + 1 === pages ? studio.onShared : undefined}
                onNext={() => void save(turn + 1)}
                onFinish={() => setTurn(null)}
              />
            ) : (
              <Button
                label={busy ? "Hazırlanıyor…" : pages > 1 ? `${pages} görseli sırayla paylaş` : "Kaydet / Paylaş"}
                icon="download-outline"
                size="lg"
                fullWidth
                loading={busy}
                disabled={!ready}
                onPress={() => void save()}
                accessibilityHint="Görseli tam çözünürlükte oluşturur ve paylaşım menüsünü açar"
              />
            )}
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
  postRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  postText: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    justifyContent: "center",
  },
  postTitle: {
    ...type.meta,
    color: colors.textTertiary,
  },
  postPreview: {
    ...type.bodySm,
    color: colors.textPrimary,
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


