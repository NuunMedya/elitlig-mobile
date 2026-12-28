/**
 * HABER DETAYI — okuma ekranı (GET /api/news/:publicId).
 *
 * NE DEĞİŞTİ: eski ekran kapak görselini kartın içinde küçük bir resim gibi
 * gösteriyor, başlığı görselin altına yığıyordu; paylaş düğmesi ise tarihin
 * yanında kaybolmuş bir dairenin içindeydi. Artık ekran bir OKUMA ekranıdır:
 *
 *   1. Kapak GÖRSELİ tam genişlikte, metinsiz durur. (Önceki sürüm başlığı
 *      görselin üstüne koyuyordu; koyu scrim'in üstünde `textPrimary` —
 *      açık temada siyah — başlık okunmuyordu. Afiş türü kapaklarda da
 *      başlık afişin kendi yazısıyla çakışıyordu.) Başlık görselin ALTINDA,
 *      kâğıtta, editoryal düzende: üst satır (kategori · tarih · okuma
 *      süresi) → büyük başlık → kaynak.
 *   2. Görsel yoksa aynı blok görselsiz çizilir; hiyerarşi değişmez.
 *   3. Gövde `type.bodyLg` + 26px satır aralığıyla ve `textScale.long` ile
 *      yazılır: uzun metin kullanıcının yazı tipi tercihine kadar büyüyebilir
 *      (tavan ×2), çünkü burada tabloya sığma kaygısı yoktur.
 *   4. PAYLAŞ yalnız başlığın SAĞ ÜST köşesindedir ("share-outline", RN
 *      `Share`) — detay sayfalarının ortak sözleşmesi; metnin akışını bölmez.
 *      Gövdenin sonundaki ikinci "Haberi paylaş" düğmesi kaldırıldı (tek
 *      eylem, tek yer).
 *
 * İKİNCİ TUR — OKUMA DÜZENİ:
 *   · Kapak tam genişlikte; alt kenarı kâğıda erir (zemine degrade) ve
 *     başlık bloğu kapağın üstüne hafifçe biner — görsel ile metin tek parça.
 *   · Üst satır: kategori `Badge`ı + takvim/saat ikonlu tarih ve okuma süresi.
 *   · Kaynak satırı cam hap (marka işareti + "Elitlig Haber Merkezi").
 *   · ÖZET (lead) solda imza degradeli şeritle ayrılır; gövde makale
 *     puntosunda, paragraf arası 16px.
 *   · İlgili sayfalar degrade ikon karolu kartlardır (`IconTile`).
 *   · Metnin sonu marka işaretli ince bir bitiş çizgisiyle kapanır (paylaş
 *     eylemi yalnız başlıkta — tek eylem, tek yer).
 *
 * İÇERİK HTML: sunucu içeriği temizlenmiş HTML olarak saklar. React Native
 * HTML render etmediği için blok etiketleri paragraf sınırı sayılıp düz metne
 * indirgenir. GÖVDEDEKİ GÖRSELLER (`<img>`) artık atılmaz: kendi blokları
 * olur ve gerçek oranlarıyla tam genişlikte çizilir — editörün afişi
 * haberin parçasıdır. Kapakla aynı görsel ve başlığı tekrar eden ilk
 * paragraf ikinci kez gösterilmez.
 *
 * İLGİLİ BAĞLANTI: editör haberinin gövdesinde maç/takım kimliği YOKTUR;
 * sunucu `serializeNews` yalnız kapsam alanlarını (city/league/season) döndürür.
 * Otomatik üretilen duyurular (transfer/disiplin) ise `meta` taşır. Bu yüzden
 * bağlantı kartı savunmacı okunur: `meta` içinde maç/takım/oyuncu kimliği VARSA
 * kart çizilir, yoksa hiç çizilmez — uydurma bağlantı kullanıcıyı 404'e götürür.
 */

import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useMemo } from "react";
import {
  Animated,
  Image,
  Share,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  Badge,
  BrandMark,
  EmptyState,
  ErrorState,
  IconTile,
  ScreenHeader,
  SectionHeader,
  Skeleton,
  Touchable,
  withAlpha,
  useHeaderScroll,
  useRefresh,
  useToast,
} from "@/components/ui";
import { getNews } from "@/lib/api/news";
import { formatDateLong, mediaUrl, stripHtml } from "@/lib/format";
import { webNewsUrl } from "@/lib/links";
import { queryKeys } from "@/lib/queryKeys";
import type { NewsItem } from "@/lib/types";
import { SignatureStripe } from "@/components/league/kit";
import {
  frame,
  colors,
  fonts,
  hairline,
  layout,
  radius,
  space,
  textScale,
  type,
  upperTR,
} from "@/theme";
import { AdBanner } from "@/components/ads/AdBanner";

/* ============================ SABİTLER / TİPLER ============================ */

/**
 * Haberin kaynağı: uygulama içinde yayımlanan her haber Elitlig haber
 * merkezinden gelir (dış ajans beslemesi yok). Sunucu bir gün `source` alanı
 * eklerse bu sabit yerine o okunur.
 */
const SOURCE_LABEL = "Elitlig Haber Merkezi";

/** Ortalama okuma hızı — dakikada 200 kelime (basın standardı). */
const WORDS_PER_MINUTE = 200;

/**
 * Otomatik duyuruların taşıdığı ilişki bilgisi (newsService → transferItems /
 * penaltyItems `meta` alanı). Editör haberlerinde bulunmaz; bu yüzden her alan
 * isteğe bağlıdır ve varlığı tek tek sınanır.
 */
interface NewsRelation {
  match_id?: number | null;
  team_id?: number | null;
  team_name?: string | null;
  player_id?: number | null;
  player_name?: string | null;
}

/** Sunucu yanıtı + (varsa) ilişki bilgisi. */
type NewsDetail = NewsItem & { meta?: NewsRelation | null };

/** Kartta gösterilecek tek bir bağlantı satırı. */
interface RelatedLink {
  key: string;
  icon: "football" | "shield" | "person";
  tone: "cyan" | "violet" | "pink";
  title: string;
  subtitle: string;
  href: string;
}

/* ============================== SAF YARDIMCILAR =========================== */

/** Gövde bloğu: düz paragraf ya da görsel. */
type BodyBlock =
  | { kind: "text"; text: string }
  | { kind: "heading"; text: string }
  | { kind: "image"; uri: string };

const HEADING_MARK = "\u0000H:";

const IMAGE_MARK = "\u0000IMG:";

/**
 * Blok etiketlerini paragraf sınırı sayarak HTML'i okunur bloklara çevirir.
 * `<img src>` kendi bloğu olur; kapakla aynı görsel ve başlığın tekrarı atılır.
 */
function toBlocks(html: string | null | undefined, skip: { cover: string | null; title: string }): BodyBlock[] {
  if (!html) return [];
  const blocks = String(html)
    .replace(/<img[^>]*?src=["']([^"']+)["'][^>]*>/gi, (_m, src: string) => `\n\n${IMAGE_MARK}${src}\n\n`)
    // Ara başlıklar ayrı blok olarak işaretlenir; liste maddeleri madde imiyle
    // kalır (eskiden hepsi aynı düz paragrafa dönüşüyordu).
    .replace(/<h[1-6][^>]*>/gi, `\n\n${HEADING_MARK}`)
    .replace(/<li[^>]*>/gi, "\n\n• ")
    .replace(/<\/(p|div|h[1-6]|li|blockquote)>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .split("\n\n")
    .map((block): BodyBlock | null => {
      const trimmed = block.trim();
      if (trimmed.startsWith(IMAGE_MARK)) {
        const uri = mediaUrl(trimmed.slice(IMAGE_MARK.length));
        return uri ? { kind: "image", uri } : null;
      }
      if (trimmed.startsWith(HEADING_MARK)) {
        const text = stripHtml(trimmed.slice(HEADING_MARK.length), 500);
        return text ? { kind: "heading", text } : null;
      }
      const text = stripHtml(block, 5000);
      return text ? { kind: "text", text } : null;
    })
    .filter((block): block is BodyBlock => block != null);

  const title = skip.title.trim();
  return blocks.filter((block, index) => {
    if (block.kind === "image") return block.uri !== skip.cover;
    // Başlığın gövdede birebir tekrarı (ilk birkaç blokta) atılır.
    return !(index < 3 && block.text.trim() === title);
  });
}

/**
 * Gövde görseli: gerçek oranıyla tam genişlikte. Oran yüklenene kadar 4:3
 * yer tutulur ki metin zıplamasın; aşırı uç oranlar (çok uzun afiş) 3:4'te
 * sınırlanır, yoksa tek görsel üç ekran boyu kaplar.
 */
const BodyImage = React.memo(function BodyImage({ uri }: { uri: string }) {
  const [ratio, setRatio] = React.useState(4 / 3);
  React.useEffect(() => {
    let alive = true;
    Image.getSize(
      uri,
      (width, height) => {
        if (alive && width > 0 && height > 0) setRatio(Math.min(2.2, Math.max(0.75, width / height)));
      },
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [uri]);
  return (
    <View style={[styles.bodyImage, { aspectRatio: ratio }]}>
      <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
    </View>
  );
});

/** "4 dk okuma" — kelime sayısından tahmin, en az 1 dakika. */
function readingMinutes(content?: string | null): number {
  const words = stripHtml(content, 99_999).split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}

/**
 * `meta` içinden gerçekten var olan rota bağlantılarını çıkarır.
 * Kimlik yoksa satır üretilmez — boş bir "ilgili" kartı gürültüdür.
 */
function relatedLinks(item: NewsDetail): RelatedLink[] {
  const meta = item.meta;
  if (!meta) return [];
  const links: RelatedLink[] = [];

  if (meta.match_id) {
    links.push({
      key: `match-${meta.match_id}`,
      icon: "football",
      tone: "cyan",
      title: "Maç detayı",
      subtitle: "Kadro, olaylar ve istatistikler",
      href: `/mac/${meta.match_id}`,
    });
  }
  if (meta.team_id) {
    links.push({
      key: `team-${meta.team_id}`,
      icon: "shield",
      tone: "violet",
      title: meta.team_name?.trim() || "Takım sayfası",
      subtitle: "Kadro, fikstür ve form",
      href: `/takim/${meta.team_id}`,
    });
  }
  if (meta.player_id) {
    links.push({
      key: `player-${meta.player_id}`,
      icon: "person",
      tone: "pink",
      title: meta.player_name?.trim() || "Oyuncu sayfası",
      subtitle: "Sezon istatistikleri ve kariyer",
      href: `/oyuncu/${meta.player_id}`,
    });
  }
  return links;
}

/* ================================= EKRAN ================================== */

export default function NewsDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const publicId = String(id ?? "");
  const router = useRouter();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const { scrollY, scrollProps } = useHeaderScroll();

  const query = useQuery({
    queryKey: queryKeys.news(publicId),
    queryFn: () => getNews(publicId),
    enabled: Boolean(publicId),
    staleTime: 5 * 60_000,
  });

  const refresh = useRefresh(query.refetch, { refreshing: query.isRefetching });

  const item = query.data as NewsDetail | undefined;
  const cover = mediaUrl(item?.cover_image_url);
  const blocks = useMemo(
    () => toBlocks(item?.content, { cover, title: item?.title ?? "" }),
    [item?.content, item?.title, cover],
  );
  const links = useMemo(() => (item ? relatedLinks(item) : []), [item]);

  /**
   * Paylaşım metni: başlık + özet + sitedeki haber ayrıntı sayfasının
   * okunaklı adresi.
   */
  const share = useCallback(() => {
    if (!item) return;
    const summary = item.summary?.trim() || stripHtml(item.content, 220);
    const url = webNewsUrl({ id: item.id || publicId, path: item.path });
    void Share.share({
      title: item.title,
      message: [item.title, summary, url].filter(Boolean).join("\n\n"),
    }).catch(() => {
      toast.show({ message: "Paylaşım penceresi açılamadı.", tone: "danger" });
    });
  }, [item, publicId, toast]);

  const openLink = useCallback((href: string) => router.push(href as never), [router]);

  const headerActions = useMemo(
    () =>
      item
        ? [
            {
              icon: "share-outline" as const,
              onPress: share,
              accessibilityLabel: "Haberi paylaş",
            },
          ]
        : undefined,
    [item, share],
  );

  /* ------------------------------- Yükleme ------------------------------- */

  if (query.isLoading) {
    return (
      <SafeAreaView style={styles.screen} edges={["top"]}>
        <ScreenHeader title="Haber" back />
        <View style={styles.loading}>
          <Skeleton height={Math.min(420, Math.round(width * 0.58))} radius="none" />
          <View style={styles.loadingText}>
            <Skeleton height={20} width="88%" />
            <Skeleton height={20} width="62%" />
            <Skeleton height={12} width="40%" />
            <Skeleton height={14} width="100%" />
            <Skeleton height={14} width="96%" />
            <Skeleton height={14} width="90%" />
            <Skeleton height={14} width="70%" />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  /* -------------------------------- Hata --------------------------------- */

  if (query.isError || !item) {
    return (
      <SafeAreaView style={styles.screen} edges={["top"]}>
        <ScreenHeader title="Haber" back />
        {query.isError ? (
          <ErrorState error={query.error} onRetry={query.refetch} />
        ) : (
          <EmptyState
            icon="newspaper-outline"
            title="Haber bulunamadı"
            body="Bu haber kaldırılmış ya da bağlantı geçersiz olabilir."
            action={{ label: "Haberlere dön", onPress: () => router.replace("/(tabs)/ligler?tab=haberler") }}
          />
        )}
      </SafeAreaView>
    );
  }

  /* ------------------------------- İçerik -------------------------------- */

  const minutes = readingMinutes(item.content);
  const category = item.category_label?.trim() || "Haber";

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScreenHeader
        title="Haber"
        back
        scrollY={scrollY}
        actions={headerActions}
      />

      <Animated.ScrollView
        {...scrollProps}
        contentContainerStyle={styles.content}
        refreshControl={refresh.control}
      >
        <Hero cover={cover} width={width} />

        <View style={[styles.body, cover ? styles.bodyOverlap : null]}>
          <View style={styles.titleBlock}>
            <View style={styles.kickerRow}>
              <Badge label={category} tone="brand" variant="solid" size="xs" />
              <View style={styles.metaItem}>
                <Ionicons name="calendar-outline" size={12} color={colors.textTertiary} />
                <Text style={styles.meta} numberOfLines={1} {...textScale.dense}>
                  {formatDateLong(item.published_at)}
                </Text>
              </View>
              <View style={styles.metaItem}>
                <Ionicons name="time-outline" size={12} color={colors.textTertiary} />
                <Text style={styles.meta} {...textScale.dense}>
                  {minutes} dk okuma
                </Text>
              </View>
            </View>
            <Text style={styles.title} accessibilityRole="header" {...textScale.long}>
              {item.title}
            </Text>
            <View style={styles.sourceRow}>
              <BrandMark size="sm" />
              <Text style={styles.source} {...textScale.dense}>
                {SOURCE_LABEL}
              </Text>
            </View>
          </View>

          {item.summary ? (
            <View style={styles.leadBox}>
              <SignatureStripe />
              <Text style={styles.lead} {...textScale.long}>
                {item.summary.trim()}
              </Text>
            </View>
          ) : null}

          {blocks.length ? (
            blocks.map((block, index) =>
              block.kind === "image" ? (
                <BodyImage key={`img-${index}`} uri={block.uri} />
              ) : block.kind === "heading" ? (
                <Text key={`h-${index}`} style={[styles.paragraph, styles.subheading]} accessibilityRole="header" {...textScale.long}>
                  {block.text}
                </Text>
              ) : (
                <Text key={`p-${index}`} style={styles.paragraph} {...textScale.long}>
                  {block.text}
                </Text>
              ),
            )
          ) : (
            <EmptyState
              icon="document-text-outline"
              title="İçerik yok"
              body="Bu haberin gövde metni henüz yayımlanmamış."
              variant="inline"
              compact
            />
          )}

          <View style={styles.endMark}>
            <View style={styles.endLine} />
            <BrandMark size="sm" />
            <View style={styles.endLine} />
          </View>

          {/* Reklam alanı "app_inline": haber metninin sonunda. */}
          <AdBanner zone="app_inline" />

          {links.length ? (
            <View style={styles.related}>
              <SectionHeader title="İlgili sayfalar" inset="flush" size="group" />
              <View style={styles.relatedList}>
                {links.map((link) => (
                  <Touchable
                    key={link.key}
                    feedback="card"
                    haptic="selection"
                    onPress={() => openLink(link.href)}
                    style={styles.relatedCard}
                    accessibilityRole="button"
                    accessibilityLabel={link.title}
                  >
                    <IconTile icon={link.icon} tone={link.tone} size={40} />
                    <View style={styles.flex}>
                      <Text style={styles.relatedTitle} numberOfLines={1} {...textScale.dense}>
                        {link.title}
                      </Text>
                      <Text style={styles.relatedSub} numberOfLines={1} {...textScale.dense}>
                        {link.subtitle}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.textDisabled} />
                  </Touchable>
                ))}
              </View>
            </View>
          ) : null}
        </View>
      </Animated.ScrollView>
    </SafeAreaView>
  );
}

/* ============================== ALT BİLEŞENLER ============================ */

/**
 * Kapak: tam genişlikte, metinsiz görsel (bkz. dosya başlığı). Görsel yoksa
 * hiçbir şey çizilmez — başlık bloğu doğrudan kâğıtta başlar.
 */
const Hero = React.memo(function Hero({ cover, width }: { cover: string | null; width: number }) {
  if (!cover) return null;
  return (
    <View style={[styles.hero, { height: Math.min(420, Math.round(width * 0.62)) }]}>
      <Image
        source={{ uri: cover }}
        style={StyleSheet.absoluteFill}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
      />
      {/* Alt kenar kâğıda erir: başlık bloğu kapağın üstüne biner. */}
      <LinearGradient
        colors={[withAlpha(colors.bg, 0), colors.bg]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.heroFade}
      />
    </View>
  );
});

/* ================================ STİLLER ================================= */

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    ...frame.read,
    paddingBottom: space.xxxl,
  },

  /* — Yükleme — */
  loading: {
    gap: space.lg,
  },
  loadingText: {
    paddingHorizontal: layout.screenPadding,
    gap: space.m,
  },

  /* — Kapak — */
  hero: {
    backgroundColor: colors.surface3,
  },
  heroFade: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: "45%",
  },

  /* — Gövde — */
  flex: {
    flex: 1,
    minWidth: 0,
  },
  body: {
    paddingHorizontal: layout.screenPadding + space.xxs,
    paddingTop: space.lg,
    gap: space.lg,
  },
  /** Kapak varken başlık bloğu kapağın erimiş alt kenarına biner. */
  bodyOverlap: {
    marginTop: -space.lg,
    paddingTop: 0,
  },
  titleBlock: {
    gap: space.m,
  },
  kickerRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: space.md,
  },
  metaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  meta: {
    ...type.caption,
    color: colors.textTertiary,
  },
  title: {
    ...type.display,
    letterSpacing: -0.6,
    color: colors.textPrimary,
  },
  sourceRow: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingLeft: space.xs,
    paddingRight: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.glass,
    borderWidth: hairline,
    borderColor: colors.glassLine,
  },
  source: {
    ...type.labelSm,
    color: colors.textSecondary,
  },
  leadBox: {
    paddingLeft: space.lg,
    paddingVertical: space.xxs,
  },
  lead: {
    ...type.article,
    color: colors.textPrimary,
    fontFamily: fonts.semibold,
  },
  subheading: {
    fontFamily: fonts.heading,
    marginTop: space.sm,
  },
  paragraph: {
    ...type.article,
    color: colors.textPrimary,
  },
  bodyImage: {
    width: "100%",
    borderRadius: radius.lg,
    overflow: "hidden",
    backgroundColor: colors.surface3,
  },
  endMark: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    marginTop: space.sm,
  },
  endLine: {
    flex: 1,
    height: hairline,
    backgroundColor: colors.border,
  },
  related: {
    marginTop: space.sm,
  },
  relatedList: {
    gap: space.sm,
  },
  relatedCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surface1,
    borderWidth: hairline,
    borderColor: colors.border,
  },
  relatedTitle: {
    ...type.h3,
    color: colors.textPrimary,
  },
  relatedSub: {
    ...type.caption,
    color: colors.textTertiary,
  },
});
