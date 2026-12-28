/**
 * MAÇ MERKEZİ — başkanın maç günü ekranı.
 * `/takimim/mac-merkezi?tab=<yaklasan|oynanan>`
 *
 * NE: `GET /api/match-center/team/matches` takımın maçlarını duruma göre ikiye
 * ayırır (saate değil `mac_durumu`'na bakar: canlıya/yayına geçmemiş maç, saati
 * geçse bile "yaklaşan" sayılır). Segment seçimi `?tab=` ile URL'de taşınır.
 *
 * İLK YAKLAŞAN MAÇ AÇIK GELİR: ekrana gelen başkanın asıl derdi sıradaki
 * maçtır; kartı açmak için ayrıca dokunmak gerekmiyor. Diğer kartlar kapalı
 * kalır (yoklama isteği yalnız açılan karta atılır).
 *
 * YOKLAMA ÖLÇERİ: dört sayaç rozeti yerine `AttendanceMeter` — oran tek
 * çubukta, altında "ilk 8 için N oyuncu eksik" eşiği (bkz. components/club).
 *
 * YAKLAŞAN MAÇ: kart açıldığında takımın yoklama dağılımı TEMBEL yüklenir
 * (`GET /api/match-availability/:matchId/team` — başkana özel). Dört sayaç
 * rozeti (Geliyor / Belirsiz / Gelmiyor / Yanıtsız) ve gelemeyecek oyuncuların
 * adları gösterilir. Yoklama isteği düşerse düz metin değil `ErrorState`
 * çizilir; "Tekrar dene" düğmesi yalnız o kartın sorgusunu yeniler.
 *
 * OYNANAN MAÇ: "Maç Karnesi" alt sayfası altı görevliyi 1-10 arası puanlar
 * (`PUT /api/match-center/matches/:matchId/review`). Sunucu altı alanı da
 * zorunlu tutar (400 INVALID_SCORE), bu yüzden Stepper'lar 1-10 sınırlıdır ve
 * varsayılan 5'ten başlar. Mevcut değerlendirme `my-review` ile ön doldurulur;
 * ikinci kayıt upsert'tir, yani karne güncellenebilir.
 *
 * NEDEN KARNE DÜĞMESİ HER OYNANAN MAÇTA: bu liste zaten YALNIZ yönetilen
 * takımın maçlarını döndürür; sunucu tarafında başkan kendi takımının her
 * oynanmış maçını değerlendirebilir (`managesThisMatch`). Yetki hatası
 * doğmadığı için düğme kilitlenmez.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import {
  Badge,
  BottomSheet,
  Odometer,
  Reveal,
  TeamLogo,
  Button,
  EmptyState,
  ErrorState,
  Input,
  ScreenHeader,
  SegmentedControl,
  Skeleton,
  SkeletonMatchRow,
  Stepper,
  Touchable,
  refreshControlProps,
  toneColors,
  useHeaderScroll,
  useRefresh,
  useToast,
  type SegmentedItem,
  type Tone,
} from "@/components/ui";
import { AttendanceMeter } from "@/components/club/AttendanceMeter";
import { daysUntil } from "@/components/club/NextMatchCard";
import { PrepChecklist, type PrepStep } from "@/components/club/Panel";
import {
  MAX_STARTERS,
  REVIEW_SCORE_FIELDS,
  getMyMatchReview,
  getTeamAvailability,
  getTeamMatchPlan,
  getTeamMatches,
  submitMatchReview,
  type MatchReviewScores,
  type TeamMatch,
} from "@/lib/api/team";
import { formatDateShort, formatTime } from "@/lib/format";
import { ApiError } from "@/lib/http";
import { useAuth } from "@/providers/AuthProvider";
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
  displayName,
} from "@/theme";

/* ══════════════════════════════════════════════════════════════════════════
   Sabitler ve saf yardımcılar
   ══════════════════════════════════════════════════════════════════════════ */

type CenterTab = "yaklasan" | "oynanan";

const TAB_ITEMS: SegmentedItem<CenterTab>[] = [
  { key: "yaklasan", label: "Yaklaşan" },
  { key: "oynanan", label: "Oynanan" },
];

/** Karne varsayılanı — sunucu altı alanı da zorunlu tutar. */
const DEFAULT_SCORES: MatchReviewScores = {
  announcer_score: 5,
  director_score: 5,
  referee_score: 5,
  photographer_score: 5,
  medic_score: 5,
  opponent_score: 5,
};

function resolveTab(raw: string | string[] | undefined): CenterTab {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === "oynanan" ? "oynanan" : "yaklasan";
}

/** Takımımızın attığı / yediği gol — ev sahibi olup olmamaya göre. */
function ourScore(match: TeamMatch): { ours: number | null; theirs: number | null } {
  return match.is_home
    ? { ours: match.first_team_score, theirs: match.second_team_score }
    : { ours: match.second_team_score, theirs: match.first_team_score };
}

type MatchResult = "G" | "B" | "M" | null;

function resultOf(match: TeamMatch): MatchResult {
  const { ours, theirs } = ourScore(match);
  if (ours == null || theirs == null) return null;
  if (ours > theirs) return "G";
  if (ours < theirs) return "M";
  return "B";
}

const RESULT_TONE: Record<"G" | "B" | "M", Tone> = {
  G: "win",
  B: "neutral",
  M: "danger",
};

const RESULT_LABEL: Record<"G" | "B" | "M", string> = {
  G: "Galibiyet",
  B: "Beraberlik",
  M: "Mağlubiyet",
};

/* ══════════════════════════════════════════════════════════════════════════
   Ekran
   ══════════════════════════════════════════════════════════════════════════ */

export default function MatchCenterScreen() {
  const auth = useAuth();
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const { scrollY, scrollProps } = useHeaderScroll();

  /* `undefined` = kullanıcı henüz seçmedi → ilk yaklaşan maç açık gelir. */
  const [expandedId, setExpandedId] = useState<number | null | undefined>(undefined);
  const [reviewing, setReviewing] = useState<TeamMatch | null>(null);

  const tab = resolveTab(params.tab);

  const query = useQuery({
    queryKey: ["takim", "matches"],
    queryFn: getTeamMatches,
    enabled: Boolean(auth.user),
    staleTime: 60_000,
    retry: false,
  });

  const refresh = useRefresh(query.refetch, { refreshing: query.isRefetching });
  const refreshControl = (
    <RefreshControl {...refreshControlProps(refresh.refreshing, refresh.onRefresh)} />
  );

  const rows = useMemo(
    () => (tab === "yaklasan" ? query.data?.upcoming ?? [] : query.data?.past ?? []),
    [query.data, tab]
  );

  /** Oynanan sekmesinin üst şeridi: sezon karnesi bu listeden türer. */
  const record = useMemo(() => {
    const past = query.data?.past ?? [];
    const acc = { G: 0, B: 0, M: 0, scored: 0, conceded: 0 };
    past.forEach((match) => {
      const result = resultOf(match);
      if (!result) return;
      acc[result] += 1;
      const { ours, theirs } = ourScore(match);
      acc.scored += ours ?? 0;
      acc.conceded += theirs ?? 0;
    });
    const played = acc.G + acc.B + acc.M;
    return played ? { ...acc, played } : null;
  }, [query.data]);

  const openId =
    expandedId === undefined ? (tab === "yaklasan" ? (query.data?.upcoming?.[0]?.id ?? null) : null) : expandedId;

  const changeTab = useCallback(
    (next: CenterTab) => {
      setExpandedId(undefined);
      scrollY.setValue(0);
      router.setParams({ tab: next });
    },
    [router, scrollY]
  );

  const toggleExpanded = useCallback(
    (matchId: number) => {
      setExpandedId(openId === matchId ? null : matchId);
    },
    [openId],
  );

  const openMatch = useCallback((matchId: number) => router.push(`/mac/${matchId}`), [router]);
  const editSquad = useCallback(
    (matchId: number, sekme: "kadro" | "yoklama" | "analiz" = "kadro") =>
      router.push(`/takimim/mac/${matchId}?sekme=${sekme}`),
    [router]
  );
  const openReview = useCallback((match: TeamMatch) => setReviewing(match), []);
  const closeReview = useCallback(() => setReviewing(null), []);

  const renderItem = useCallback(
    ({ item, index }: { item: TeamMatch; index: number }) => (
      <Reveal index={index} limit={8} replayKey={tab}>
        {tab === "yaklasan" ? (
          <UpcomingCard
            match={item}
            expanded={openId === item.id}
            onToggle={toggleExpanded}
            onOpenMatch={openMatch}
            onEditSquad={editSquad}
          />
        ) : (
          <PastCard match={item} onReview={openReview} onOpenMatch={openMatch} />
        )}
      </Reveal>
    ),
    [editSquad, openId, openMatch, openReview, tab, toggleExpanded]
  );

  if (!auth.user) {
    return <Redirect href="/giris" />;
  }

  const noAccess =
    query.isError && query.error instanceof ApiError && query.error.status === 403;

  const header = (
    <ScreenHeader
      title="Maç Merkezi"
      subtitle="Fikstür, yoklama ve maç karnesi"
      back
      scrollY={scrollY}
      /* Maç talepleri ayrı bir ekranda yaşıyor ("Maç Al"); buraya gelen başkan
         çoğu zaman bir sonraki maçı ALMAK için geliyor. Başlıktaki kısayol o
         geçişi panelin köküne dönmeden yapar. */
      actions={[
        {
          icon: "add-circle-outline",
          accessibilityLabel: "Maç al ve taleplerim",
          onPress: () => router.push("/takimim/mac-al"),
        },
      ]}
      bottom={
        <View style={styles.headerBottom}>
          <SegmentedControl items={TAB_ITEMS} value={tab} onChange={changeTab} />
        </View>
      }
    />
  );

  if (query.isLoading && !query.data) {
    return (
      <SafeAreaView style={styles.screen} edges={["top"]}>
        {header}
        <View style={styles.loading}>
          <SkeletonMatchRow count={6} />
        </View>
      </SafeAreaView>
    );
  }

  if (noAccess) {
    return (
      <SafeAreaView style={styles.screen} edges={["top"]}>
        {header}
        <EmptyState
          icon="shield-outline"
          title="Takım başkanlığı gerekli"
          body="Maç merkezi yalnızca takımının yönetimini üstlenen başkanlara açıktır."
        />
      </SafeAreaView>
    );
  }

  if (query.isError && !query.data) {
    return (
      <SafeAreaView style={styles.screen} edges={["top"]}>
        {header}
        <ErrorState error={query.error} onRetry={query.refetch} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      {header}

      <FlatList
        {...scrollProps}
        data={rows}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        contentContainerStyle={styles.content}
        refreshControl={refreshControl}
        initialNumToRender={8}
        ListHeaderComponent={
          <>
            {query.isError ? (
              <ErrorState
                error={query.error}
                onRetry={query.refetch}
                variant="banner"
                style={styles.banner}
              />
            ) : null}
            {tab === "oynanan" && record ? (
              <SeasonRecord record={record} />
            ) : null}
          </>
        }
        ListEmptyComponent={
          <EmptyState
            icon="calendar-outline"
            title={tab === "yaklasan" ? "Yaklaşan maç yok" : "Oynanan maç yok"}
            body={
              tab === "yaklasan"
                ? "Takımının programına maç eklendiğinde burada görünür."
                : "Takımının oynadığı maçlar sonuçlandıkça burada listelenir."
            }
            variant="inline"
          />
        }
      />

      {reviewing ? <ReviewSheet match={reviewing} onClose={closeReview} /> : null}
    </SafeAreaView>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   Yaklaşan maç kartı
   ══════════════════════════════════════════════════════════════════════════ */

const UpcomingCard = React.memo(function UpcomingCard({
  match,
  expanded,
  onToggle,
  onOpenMatch,
  onEditSquad,
}: {
  match: TeamMatch;
  expanded: boolean;
  onToggle: (matchId: number) => void;
  onOpenMatch: (matchId: number) => void;
  onEditSquad: (matchId: number, sekme?: "kadro" | "yoklama" | "analiz") => void;
}) {
  const handleToggle = useCallback(() => onToggle(match.id), [match.id, onToggle]);
  const handleOpen = useCallback(() => onOpenMatch(match.id), [match.id, onOpenMatch]);

  /** Tembel yükleme: yalnızca kart açıldığında istenir. */
  const availability = useQuery({
    queryKey: ["takim", "availability", match.id],
    queryFn: () => getTeamAvailability(match.id),
    enabled: expanded,
    staleTime: 30_000,
    retry: false,
  });

  /** Maç planı — maç ekranıyla AYNI anahtar; kayıt sonrası kart da tazelenir. */
  const plan = useQuery({
    queryKey: ["takim", "match-plan", match.id],
    queryFn: () => getTeamMatchPlan(match.id),
    enabled: expanded,
    staleTime: 60_000,
    retry: false,
  });

  const counts = availability.data?.counts;
  const notComing = useMemo(
    () => (availability.data?.players ?? []).filter((player) => player.status === "not_coming"),
    [availability.data]
  );

  const lineup = plan.data?.plan?.lineup ?? [];
  const starters = lineup.filter((row) => row.starter).length;

  /* Hazırlık adımları — Yönetim ▸ Kulübüm'deki "Maç hazırlığı" kartıyla aynı
     kurallar: geliyor ≥ ilk 8 ve ilk 8 dolu → tamam; eksik → uyarı. */
  const steps: PrepStep[] = [
    {
      key: "yoklama",
      label: "Yoklama",
      state: !counts ? "todo" : counts.coming >= MAX_STARTERS ? "done" : "warn",
      detail: counts
        ? `${counts.coming}/${MAX_STARTERS} geliyor${counts.unanswered ? ` · ${counts.unanswered} yanıtsız` : ""}`
        : availability.isLoading
          ? "…"
          : "Bilgi yok",
      onPress: () => onEditSquad(match.id, "yoklama"),
    },
    {
      key: "kadro",
      label: "Maç kadrosu",
      state: !lineup.length ? "todo" : starters >= MAX_STARTERS ? "done" : "warn",
      detail: plan.isLoading
        ? "…"
        : lineup.length
          ? `${starters} ilk · ${lineup.length - starters} yedek`
          : "Girilmedi",
      onPress: () => onEditSquad(match.id, "kadro"),
    },
    {
      key: "analiz",
      label: "Analiz ve tahmin",
      state: "todo",
      detail: lineup.length ? "Taktikleri karşılaştır" : "Önce kadro",
      onPress: () => onEditSquad(match.id, "analiz"),
    },
  ];

  const venue = [match.is_home ? "Ev sahibi" : "Deplasman", match.match_field]
    .filter(Boolean)
    .join(" · ");
  const countdown = daysUntil(match.date);

  return (
    <View style={[styles.card, expanded ? styles.cardOpen : null]}>
      {expanded ? <LinearGradient colors={colors.gradientSignature} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.strip} /> : null}
      <Touchable
        feedback="row"
        haptic="selection"
        onPress={handleToggle}
        accessibilityRole="button"
        accessibilityLabel={`${match.opponent_name ?? "Rakip"} maçının hazırlığını ${expanded ? "kapat" : "aç"}`}
        style={styles.cardHead}
      >
        <DateTile date={match.date} time={match.time} />
        <TeamLogo name={match.opponent_name ?? "?"} size={layout.crestLg} />

        <View style={styles.cardBody}>
          <Text style={styles.opponent} numberOfLines={1} {...textScale.dense}>
            {displayName(match.opponent_name ?? "Rakip belirlenmedi")}
          </Text>
          <Text style={styles.meta} numberOfLines={1} {...textScale.dense}>
            {venue}
          </Text>
        </View>

        {countdown ? <Badge label={countdown} tone="brand" size="xs" /> : null}

        <Ionicons
          name={expanded ? "chevron-up" : "chevron-down"}
          size={14}
          color={colors.textTertiary}
        />
      </Touchable>

      {expanded ? (
        <View style={styles.panel}>
          {availability.isLoading ? (
            <View style={styles.availLoading}>
              <Skeleton width="60%" height={10} radius="sm" />
            </View>
          ) : availability.isError ? (
            <ErrorState
              error={availability.error}
              onRetry={availability.refetch}
              variant="inline"
            />
          ) : counts ? (
            <>
              <AttendanceMeter counts={counts} need={MAX_STARTERS} />
              {notComing.length > 0 ? (
                <Text style={styles.notComing} numberOfLines={3} {...textScale.long}>
                  <Text style={styles.notComingLead}>Gelemeyenler: </Text>
                  {notComing.map((player) => player.name).join(", ")}
                </Text>
              ) : null}
            </>
          ) : null}

          <PrepChecklist steps={steps} />

          <View style={styles.actionRow}>
            <Button
              label={lineup.length ? "Kadroyu düzenle" : "Kadroyu kur"}
              size="sm"
              icon="people-outline"
              onPress={() => onEditSquad(match.id, "kadro")}
              style={styles.flex}
            />
            <Button
              label="Maç sayfası"
              variant="secondary"
              size="sm"
              onPress={handleOpen}
              style={styles.flex}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
});

/* ══════════════════════════════════════════════════════════════════════════
   Oynanan maç kartı
   ══════════════════════════════════════════════════════════════════════════ */

const PastCard = React.memo(function PastCard({
  match,
  onReview,
  onOpenMatch,
}: {
  match: TeamMatch;
  onReview: (match: TeamMatch) => void;
  onOpenMatch: (matchId: number) => void;
}) {
  const handleReview = useCallback(() => onReview(match), [match, onReview]);
  const handleOpen = useCallback(() => onOpenMatch(match.id), [match.id, onOpenMatch]);

  const { ours, theirs } = ourScore(match);
  const result = resultOf(match);
  const palette = toneColors(result ? RESULT_TONE[result] : "neutral");

  return (
    <View style={styles.card}>
      {result ? <View style={[styles.strip, { backgroundColor: palette.fg }]} /> : null}
      <Touchable
        feedback="row"
        haptic="selection"
        onPress={handleOpen}
        accessibilityRole="button"
        accessibilityLabel={`${match.opponent_name ?? "Rakip"} maçının detayı`}
        style={styles.cardHead}
      >
        <DateTile date={match.date} />
        <TeamLogo name={match.opponent_name ?? "?"} size={layout.crestLg} />

        <View style={styles.cardBody}>
          <Text style={styles.opponent} numberOfLines={1} {...textScale.dense}>
            {upperTR(String(match.opponent_name ?? "Rakip"))}
          </Text>
          <Text style={styles.meta} numberOfLines={1} {...textScale.dense}>
            {[match.is_home ? "Ev sahibi" : "Deplasman", result ? RESULT_LABEL[result] : "Sonuç girilmedi"].join(" · ")}
          </Text>
        </View>

        {/* Skor kutusu sonucun renginde (G yeşil · B nötr · M kırmızı). */}
        <View style={[styles.scoreBox, { backgroundColor: palette.dim, borderColor: palette.fg }]}>
          <Text style={[styles.score, { color: result ? palette.fg : colors.textPrimary }]} numberOfLines={1} {...textScale.dense}>
            {ours ?? "-"}–{theirs ?? "-"}
          </Text>
        </View>
      </Touchable>

      <Touchable
        feedback="row"
        onPress={handleReview}
        accessibilityRole="button"
        accessibilityLabel="Maç karnesini doldur"
        style={styles.cardFooter}
      >
        <Ionicons name="clipboard-outline" size={13} color={colors.brandAccent} />
        <Text style={styles.footerLink} {...textScale.dense}>
          Maç karnesi
        </Text>
        <Ionicons name="chevron-forward" size={12} color={colors.textTertiary} />
      </Touchable>
    </View>
  );
});

/** Takvim karosu: gün rakamı (Archivo) + ay; varsa altında saat. */
const MONTHS_TR = ["OCA", "ŞUB", "MAR", "NİS", "MAY", "HAZ", "TEM", "AĞU", "EYL", "EKİ", "KAS", "ARA"];

function DateTile({ date, time }: { date: string; time?: string | null }) {
  const d = new Date(String(date).slice(0, 10) + "T12:00:00");
  const valid = Number.isFinite(d.getTime());
  return (
    <View style={styles.dateTile} accessibilityLabel={formatDateShort(date)}>
      <Text style={styles.dateDay} {...textScale.badge}>
        {valid ? String(d.getDate()).padStart(2, "0") : "—"}
      </Text>
      <Text style={styles.dateMonth} {...textScale.badge}>
        {valid ? MONTHS_TR[d.getMonth()] : ""}
      </Text>
      {time ? (
        <Text style={styles.dateTime} {...textScale.badge}>
          {formatTime(time)}
        </Text>
      ) : null}
    </View>
  );
}

/** Oynanan maçların karnesi: G-B-M dağılım çubuğu, gol averajı, galibiyet oranı. */
function SeasonRecord({ record }: { record: { G: number; B: number; M: number; scored: number; conceded: number; played: number } }) {
  const winRate = Math.round((record.G / record.played) * 100);
  const diff = record.scored - record.conceded;
  return (
    <View style={styles.record}>
      <View style={styles.recordTop}>
        <View style={styles.recordMain}>
          <Text style={styles.recordLabel} {...textScale.badge}>
            {upperTR("Galibiyet oranı")}
          </Text>
          <View style={styles.recordRateRow}>
            <Text style={[styles.recordRate, { color: record.G >= record.M ? colors.win : colors.danger }]} {...textScale.badge}>
              %
            </Text>
            <Odometer value={winRate} style={[styles.recordRate, { color: record.G >= record.M ? colors.win : colors.danger }]} />
          </View>
        </View>
        <View style={styles.recordStat}>
          <Text style={styles.recordValue} {...textScale.badge}>
            {record.played}
          </Text>
          <Text style={styles.recordLabel} {...textScale.badge}>
            MAÇ
          </Text>
        </View>
        <View style={styles.recordStat}>
          <Text style={styles.recordValue} {...textScale.badge}>
            {`${record.scored}:${record.conceded}`}
          </Text>
          <Text style={[styles.recordLabel, { color: diff > 0 ? colors.win : diff < 0 ? colors.loss : colors.textTertiary }]} {...textScale.badge}>
            {diff > 0 ? `▲ +${diff}` : diff < 0 ? `▼ −${Math.abs(diff)}` : "AVERAJ 0"}
          </Text>
        </View>
      </View>
      {/* Dağılım çubuğu: segment genişliği maç sayısıyla orantılı. */}
      <View style={styles.recordBar}>
        {record.G ? <View style={[styles.recordSeg, { flex: record.G, backgroundColor: colors.win }]} /> : null}
        {record.B ? <View style={[styles.recordSeg, { flex: record.B, backgroundColor: colors.draw }]} /> : null}
        {record.M ? <View style={[styles.recordSeg, { flex: record.M, backgroundColor: colors.loss }]} /> : null}
      </View>
      <View style={styles.recordLegend}>
        {(["G", "B", "M"] as const).map((key) => (
          <Text key={key} style={styles.recordLegendText} {...textScale.badge}>
            <Text style={{ color: key === "G" ? colors.win : key === "B" ? colors.draw : colors.loss }}>● </Text>
            {`${record[key]} ${RESULT_LABEL[key].toLocaleLowerCase("tr-TR")}`}
          </Text>
        ))}
      </View>
    </View>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   Maç karnesi alt sayfası
   ══════════════════════════════════════════════════════════════════════════ */

function ReviewSheet({ match, onClose }: { match: TeamMatch; onClose: () => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [scores, setScores] = useState<MatchReviewScores>(DEFAULT_SCORES);
  const [comment, setComment] = useState("");
  const [prefilled, setPrefilled] = useState(false);

  const myReview = useQuery({
    queryKey: ["takim", "my-review", match.id],
    queryFn: () => getMyMatchReview(match.id),
    staleTime: 30_000,
    retry: false,
  });

  /** Mevcut değerlendirme geldiğinde BİR KEZ ön doldurulur. */
  useEffect(() => {
    if (prefilled || !myReview.data) return;
    const review = myReview.data.review;
    if (review) {
      setScores({
        announcer_score: review.announcer_score,
        director_score: review.director_score,
        referee_score: review.referee_score,
        photographer_score: review.photographer_score,
        medic_score: review.medic_score,
        opponent_score: review.opponent_score,
      });
      setComment(review.comment ?? "");
    }
    setPrefilled(true);
  }, [myReview.data, prefilled]);

  const submitMutation = useMutation({
    mutationFn: () => submitMatchReview(match.id, scores, comment.trim() || undefined),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["takim", "my-review", match.id] });
      toast.show({ message: result.message, tone: "success" });
      onClose();
    },
    onError: (error: unknown) => {
      toast.show({
        message: error instanceof ApiError ? error.userMessage : "Karne kaydedilemedi.",
        tone: "danger",
      });
    },
  });

  const setScore = useCallback((key: keyof MatchReviewScores, value: number) => {
    setScores((prev) => ({ ...prev, [key]: value }));
  }, []);

  const submit = useCallback(() => submitMutation.mutate(), [submitMutation]);

  const existing = Boolean(myReview.data?.review);
  const loading = myReview.isLoading && !prefilled;

  return (
    <BottomSheet
      visible
      onClose={onClose}
      title="Maç Karnesi"
      snap="content"
      footer={
        <Button
          label={existing ? "Karneyi güncelle" : "Karneyi kaydet"}
          icon="checkmark"
          onPress={submit}
          loading={submitMutation.isPending}
          disabled={loading || submitMutation.isPending}
          haptic="success"
          fullWidth
        />
      }
    >
      <View style={styles.sheetBody}>
        <View style={styles.sheetHead}>
          <View style={styles.cardBody}>
            <Text style={styles.sheetTitle} numberOfLines={1} {...textScale.dense}>
              {displayName(match.opponent_name ?? "Rakip")}
            </Text>
            <Text style={styles.meta} numberOfLines={1} {...textScale.dense}>
              {formatDateShort(match.date)}
              {match.match_field ? ` · ${match.match_field}` : ""}
            </Text>
          </View>
          {existing ? <Badge label="KAYITLI" tone="win" size="xs" /> : null}
        </View>

        {loading ? (
          <View style={styles.availLoading}>
            <Skeleton width="100%" height={32} radius="md" />
            <Skeleton width="100%" height={32} radius="md" />
            <Skeleton width="100%" height={32} radius="md" />
          </View>
        ) : (
          <>
            <Text style={styles.fieldLabel} {...textScale.badge}>
              {upperTR("Puanlama (1-10)")}
            </Text>

            {REVIEW_SCORE_FIELDS.map((field) => (
              <ScoreRow
                key={field.key}
                field={field.key}
                label={field.label}
                value={scores[field.key]}
                onChange={setScore}
              />
            ))}

            <Text style={styles.fieldLabel} {...textScale.badge}>
              {upperTR("Yorum (isteğe bağlı)")}
            </Text>
            <Input
              value={comment}
              onChangeText={setComment}
              placeholder="Organizasyonla ilgili notun…"
              multiline
              maxLength={1000}
              hint="En fazla 1000 karakter."
            />
          </>
        )}
      </View>
    </BottomSheet>
  );
}

/** Tek puanlama satırı — etiket solda, Stepper sağda. */
const ScoreRow = React.memo(function ScoreRow({
  field,
  label,
  value,
  onChange,
}: {
  field: keyof MatchReviewScores;
  label: string;
  value: number;
  onChange: (field: keyof MatchReviewScores, value: number) => void;
}) {
  const handleChange = useCallback((next: number) => onChange(field, next), [field, onChange]);

  return (
    <View style={styles.scoreRow}>
      <Text style={styles.scoreLabel} numberOfLines={1} {...textScale.dense}>
        {label}
      </Text>
      <Stepper
        value={value}
        onChange={handleChange}
        min={1}
        max={10}
        size="sm"
        accessibilityLabel={`${label} puanı`}
      />
    </View>
  );
});

/* ══════════════════════════════════════════════════════════════════════════
   Stiller
   ══════════════════════════════════════════════════════════════════════════ */

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  actionRow: {
    flexDirection: "row",
    gap: space.sm,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  headerBottom: {
    paddingHorizontal: layout.screenPadding,
    paddingBottom: space.sm,
  },
  content: {
    ...frame.page,
    paddingHorizontal: layout.screenPadding,
    paddingTop: space.sm,
    paddingBottom: space.xxxl,
  },
  loading: {
    paddingHorizontal: layout.screenPadding,
  },
  banner: {
    marginBottom: space.sm,
  },

  /* Maç kartı */
  card: {
    borderRadius: radius.xl,
    borderWidth: hairline,
    borderColor: colors.glassLine,
    backgroundColor: colors.surface1,
    marginBottom: space.sm,
    overflow: "hidden",
  },
  cardOpen: {
    borderColor: colors.brandBorder,
  },
  strip: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
    zIndex: 1,
  },
  dateTile: {
    width: 46,
    paddingVertical: space.xs,
    borderRadius: radius.md,
    alignItems: "center",
    backgroundColor: colors.surface2,
  },
  dateDay: { ...type.scoreSm, color: colors.textPrimary },
  dateMonth: { ...type.nano, color: colors.textTertiary, letterSpacing: 0.6 },
  dateTime: { ...type.nano, color: colors.brandAccent, marginTop: space.xxs },
  scoreBox: {
    minWidth: 56,
    height: 34,
    paddingHorizontal: space.sm,
    borderRadius: radius.md,
    borderWidth: hairline,
    alignItems: "center",
    justifyContent: "center",
  },
  record: {
    gap: space.md,
    padding: space.md,
    marginBottom: space.md,
    borderRadius: radius.xl,
    borderWidth: hairline,
    borderColor: colors.glassLine,
    backgroundColor: colors.surface1,
  },
  recordTop: { flexDirection: "row", alignItems: "flex-end", gap: space.lg },
  recordMain: { flex: 1, gap: space.xxs },
  recordRateRow: { flexDirection: "row", alignItems: "flex-end" },
  recordRate: { ...type.scoreLg },
  recordStat: { alignItems: "flex-end", gap: space.xxs },
  recordValue: { ...type.metricSm, color: colors.textPrimary },
  recordLabel: { ...type.micro, color: colors.textTertiary },
  recordBar: { flexDirection: "row", height: 8, gap: 2, borderRadius: radius.pill, overflow: "hidden", backgroundColor: colors.surface3 },
  recordSeg: { height: 8 },
  recordLegend: { flexDirection: "row", gap: space.md },
  recordLegendText: { ...type.caption, color: colors.textSecondary },
  cardHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: 64,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  dateCol: {
    width: 50,
    gap: 2,
  },
  dateText: {
    ...type.caption,
    fontFamily: fonts.bold,
    color: colors.textPrimary,
  },
  timeText: {
    ...type.caption,
    color: colors.textTertiary,
  },
  cardBody: {
    flex: 1,
    gap: 2,
  },
  opponent: {
    ...type.h4,
    color: colors.textPrimary,
  },
  meta: {
    ...type.caption,
    color: colors.textTertiary,
  },
  resultChip: {
    width: 20,
    height: 20,
    borderRadius: radius.xs,
    alignItems: "center",
    justifyContent: "center",
  },
  resultText: {
    ...type.micro,
  },
  score: {
    ...type.scoreSm,
    color: colors.textPrimary,
  },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.s,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderTopWidth: hairline,
    borderTopColor: colors.separator,
  },
  footerLink: {
    ...type.caption,
    color: colors.brandAccent,
    flex: 1,
  },
  countdown: {
    ...type.micro,
    color: colors.brandAccent,
    backgroundColor: colors.brandDim,
    paddingHorizontal: space.s,
    paddingVertical: 2,
    borderRadius: radius.pill,
    overflow: "hidden",
  },

  /* Açılan yoklama paneli */
  panel: {
    borderTopWidth: hairline,
    borderTopColor: colors.separator,
    paddingHorizontal: space.md,
    paddingTop: space.md,
    paddingBottom: space.md,
    gap: space.sm,
  },
  availLoading: {
    gap: space.sm,
  },
  notComing: {
    ...type.caption,
    color: colors.textSecondary,
  },
  notComingLead: {
    color: colors.danger,
    fontFamily: fonts.bold,
  },
  panelNote: {
    ...type.caption,
    color: colors.textTertiary,
  },

  /* Karne alt sayfası */
  sheetBody: {
    gap: space.xs,
    paddingBottom: space.sm,
  },
  sheetHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingBottom: space.sm,
  },
  sheetTitle: {
    ...type.h2,
    color: colors.textPrimary,
  },
  fieldLabel: {
    ...type.micro,
    color: colors.textTertiary,
    marginTop: space.md,
    marginBottom: space.xs,
  },
  scoreRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
    minHeight: 44,
  },
  scoreLabel: {
    ...type.bodySm,
    color: colors.textPrimary,
    flex: 1,
  },
});
