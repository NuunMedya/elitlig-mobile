/**
 * FİNAL TAHMİNİ — Ankara finali için kupon kur, kaydet, görsel olarak paylaş.
 *
 * WEB: /final-tahmin (pages/FinalTahminPage.jsx). Aynı uçlar ve kurallar
 * (lib/api/finalTahmin.ts): 4–6 tahmin, tekil kategoride yeni seçim eskisini
 * değiştirir, oyuncu başına kategori başına tek seçim.
 *
 * `app/tahmin.tsx` ("Kim Kazandı?") ve Tahmin Ligi'nden BAĞIMSIZ bir oyundur;
 * Oyunlar sekmesinde "Final tahmini" satırından açılır.
 *
 * DURUMLAR: iskelet · erişilemiyor/kapalı (oran listesi boş ya da 404: "şu an
 * açık değil") · hata · kupon kaydedilirken · kayıt sonrası paylaşım. Kupon
 * göndermek giriş gerektirebilir: sunucu 401 dönerse "Giriş yap" önerilir.
 *
 * TELEFON: kategori sekmeleri yatay kayar; oranlar 44px yüksekliğinde
 * düğmelerdir; kupon alttaki sabit çubuktan alttan açılan sayfada görülür.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import * as Sharing from "expo-sharing";
import React, { useCallback, useMemo, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import ViewShot, { captureRef } from "react-native-view-shot";
import {
  BottomSheet,
  Button,
  EmptyState,
  ErrorState,
  Skeleton,
  SkeletonListRow,
  Stepper,
  Tabs,
  Touchable,
  refreshControlProps,
  useHeaderScroll,
  useRefresh,
  useToast,
  ScreenHeader,
  type TabItem,
} from "@/components/ui";
import {
  COUPON_STAKE,
  FINAL_AWAY,
  FINAL_CATEGORY_TITLES,
  FINAL_HOME,
  MAX_SELECTIONS,
  MIN_SELECTIONS,
  addOddToCoupon,
  createFinalTahminCoupon,
  formatOdds,
  formatSelectionLabel,
  getFinalTahminOptions,
  isCouponSubmittable,
  mapCouponItem,
  multiplyOdds,
  normalizeCouponResponse,
  type FinalCategory,
  type FinalCoupon,
  type FinalOdd,
  type FinalPlayer,
} from "@/lib/api/finalTahmin";
import { ApiError } from "@/lib/http";
import { shareFileName } from "@/lib/share/shareFileName";
import { frame, colors, fonts, hairline, layout, radius, space, type, upperTR, displayName } from "@/theme";

const ORDER: FinalCategory[] = ["SCORE", "TOTAL_GOALS", "BTTS", "FIRST_HALF", "MATCH_RESULT", "GOAL_SCORER", "CARD"];
const TAB_ITEMS: TabItem<FinalCategory>[] = ORDER.map((key) => ({ key, label: FINAL_CATEGORY_TITLES[key] }));

export default function FinalTahminScreen() {
  const router = useRouter();
  const toast = useToast();
  const { scrollY, scrollProps } = useHeaderScroll();

  const query = useQuery({
    queryKey: ["final-tahmin", "options"] as const,
    queryFn: getFinalTahminOptions,
    staleTime: 60_000,
    retry: false,
  });
  const data = query.data;
  const empty = !!data && data.players.length === 0 && data.generalOdds.length === 0;
  const closed = query.error instanceof ApiError && query.error.status === 404;

  const [category, setCategory] = useState<FinalCategory>("SCORE");
  const [coupon, setCoupon] = useState<FinalOdd[]>([]);
  const [score, setScore] = useState({ home: 0, away: 0 });
  const [slip, setSlip] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<FinalCoupon | null>(null);
  const shotRef = useRef<View>(null);

  const refresh = useRefresh(query.refetch, { refreshing: query.isRefetching });
  const refreshControl = useMemo(
    () => <RefreshControl {...refreshControlProps(refresh.refreshing, refresh.onRefresh)} />,
    [refresh.refreshing, refresh.onRefresh]
  );

  const generalBy = useMemo(() => {
    const out: Partial<Record<FinalCategory, FinalOdd[]>> = {};
    for (const odd of data?.generalOdds ?? []) (out[odd.category_key] ||= []).push(odd);
    return out;
  }, [data]);

  const teams = useMemo(() => {
    const map = new Map<string, FinalPlayer[]>();
    for (const player of data?.players ?? []) {
      const list = map.get(player.team_key) ?? [];
      list.push(player);
      map.set(player.team_key, list);
    }
    return [...map.values()];
  }, [data]);

  const teamNames = useMemo(() => {
    const out: Record<string, string> = {};
    for (const player of data?.players ?? []) out[player.team_key] = player.team_name;
    return out;
  }, [data]);

  const total = useMemo(() => multiplyOdds(coupon), [coupon]);
  const selected = useCallback((id: number) => coupon.some((item) => item.id === id), [coupon]);

  const add = useCallback(
    (odd: FinalOdd) => {
      const next = addOddToCoupon(coupon, odd);
      setCoupon(next.coupon);
      if (next.error) toast.show({ message: next.error, tone: "warn" });
    },
    [coupon, toast]
  );
  const remove = useCallback((id: number) => setCoupon((c) => c.filter((item) => item.id !== id)), []);

  const addScore = useCallback(() => {
    const odd = (generalBy.SCORE ?? []).find((item) => item.selection_key === `SCORE_${score.home}_${score.away}`);
    if (odd) add(odd);
    else toast.show({ message: "Bu skor için oran bulunamadı. Yenilemeyi dene.", tone: "warn" });
  }, [add, generalBy.SCORE, score, toast]);

  const submit = useCallback(async () => {
    if (busy) return;
    if (!isCouponSubmittable(coupon)) {
      toast.show({ message: `Kuponu göndermek için ${MIN_SELECTIONS}–${MAX_SELECTIONS} tahmin seç.`, tone: "warn" });
      return;
    }
    setBusy(true);
    try {
      const result = await createFinalTahminCoupon(coupon.map((item) => item.id));
      setSaved(normalizeCouponResponse(result));
      toast.show({ message: "Kupon kaydedildi.", tone: "success" });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        toast.show({ message: "Kuponu kaydetmek için giriş yapmalısın.", tone: "warn" });
        setSlip(false);
        router.push("/giris");
      } else {
        toast.show({ message: error instanceof Error ? error.message : "Kupon kaydedilemedi.", tone: "danger" });
      }
    } finally {
      setBusy(false);
    }
  }, [busy, coupon, router, toast]);

  const shareImage = useCallback(async () => {
    if (!saved) return;
    try {
      const uri = await captureRef(shotRef, { format: "png", quality: 1, result: "tmpfile", fileName: shareFileName("final-tahmin", saved.couponNo) });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle: "Kuponu paylaş" });
      else toast.show({ message: "Bu cihazda paylaşım menüsü açılamıyor.", tone: "warn" });
    } catch {
      toast.show({ message: "Görsel oluşturulamadı, tekrar dener misin?", tone: "danger" });
    }
  }, [saved, toast]);

  const newCoupon = useCallback(() => {
    setSaved(null);
    setCoupon([]);
    setSlip(false);
  }, []);

  /* ───────────── Gövde ───────────── */

  const oddButton = (odd: FinalOdd, label: string, decorate?: Partial<FinalOdd>) => {
    const on = selected(odd.id);
    return (
      <Touchable
        key={odd.id}
        feedback="card"
        haptic="selection"
        style={[styles.odd, on && styles.oddOn]}
        onPress={() => add({ ...odd, ...decorate })}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        accessibilityLabel={`${label}, oran ${formatOdds(odd.odds)}${on ? ", seçili" : ""}`}
      >
        <Text style={[styles.oddLabel, on && styles.oddLabelOn]} numberOfLines={2}>
          {label}
        </Text>
        <Text style={[styles.oddValue, on && styles.oddLabelOn]}>{formatOdds(odd.odds)}</Text>
      </Touchable>
    );
  };

  let body: React.ReactNode = null;
  if (category === "SCORE") {
    body = (
      <View style={styles.card}>
        <Stepper label={FINAL_HOME} value={score.home} onChange={(v) => setScore((s) => ({ ...s, home: v }))} min={0} max={12} accessibilityLabel={`${FINAL_HOME} golü`} />
        <Stepper label={FINAL_AWAY} value={score.away} onChange={(v) => setScore((s) => ({ ...s, away: v }))} min={0} max={12} accessibilityLabel={`${FINAL_AWAY} golü`} />
        <Button label={`${score.home} - ${score.away} kupona ekle`} icon="add-circle-outline" onPress={addScore} fullWidth />
        {(generalBy.SCORE ?? []).length === 0 ? <Text style={styles.hint}>Skor oranları henüz girilmedi.</Text> : null}
      </View>
    );
  } else if (category === "GOAL_SCORER" || category === "CARD") {
    body = (
      <View style={styles.sections}>
        {teams.map((players) => (
          <View key={players[0].team_key} style={styles.card}>
            <Text style={styles.teamTitle}>{displayName(players[0].team_name)}</Text>
            {players.map((player) => {
              const odds = (player.odds ?? []).filter((odd) => odd.category_key === category);
              if (odds.length === 0) return null;
              return (
                <View key={player.id} style={styles.playerBlock}>
                  <Text style={styles.playerName}>{displayName(player.player_name)}</Text>
                  <View style={styles.oddGrid}>
                    {odds.map((odd) =>
                      oddButton(odd, odd.selection_label, {
                        player_id: odd.player_id ?? player.id,
                        player_name: player.player_name,
                        team_name: player.team_name,
                      })
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        ))}
        {teams.length === 0 ? <Text style={styles.hint}>Bu kategoride oyuncu oranı yok.</Text> : null}
      </View>
    );
  } else {
    const odds = generalBy[category] ?? [];
    body = (
      <View style={styles.card}>
        <View style={styles.oddGrid}>{odds.map((odd) => oddButton(odd, formatSelectionLabel(odd.category_key, odd.selection_label)))}</View>
        {odds.length === 0 ? <Text style={styles.hint}>Bu kategoride oran henüz girilmedi.</Text> : null}
      </View>
    );
  }

  const lines = coupon.map((item) => ({
    odd: item,
    title: FINAL_CATEGORY_TITLES[item.category_key],
    text: [item.team_name, item.player_name].filter(Boolean).join(" · "),
    pick: formatSelectionLabel(item.category_key, item.selection_label),
  }));

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScreenHeader
        title="Final tahmini"
        overline="ANKARA FİNALİ"
        subtitle={`${FINAL_HOME} - ${FINAL_AWAY}`}
        back
        scrollY={scrollY}
        bottom={
          data && !empty ? (
            <View style={styles.tabBand}>
              <Tabs items={TAB_ITEMS} value={category} onChange={setCategory} distribute="scroll" tone="paper" />
            </View>
          ) : undefined
        }
      />

      {query.isLoading ? (
        <View style={styles.loading}>
          <Skeleton height={140} radius="xl" />
          <SkeletonListRow count={4} />
        </View>
      ) : closed || empty ? (
        <EmptyState
          icon="ticket-outline"
          title="Final tahmini şu an açık değil"
          body="Tahmin oranları yayınlanınca bu sayfadan kupon kurabilirsin."
          action={{ label: "Yenile", onPress: () => void query.refetch() }}
        />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={query.refetch} />
      ) : (
        <>
          <ScrollView
            {...scrollProps}
            contentContainerStyle={styles.content}
            refreshControl={refreshControl}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.lead}>
              {MIN_SELECTIONS}–{MAX_SELECTIONS} tahmin seç, kuponunu kaydet ve görsel olarak paylaş. Bir kategoride yeni seçim eskisinin yerine geçer.
            </Text>
            {body}
          </ScrollView>

          <View style={styles.bar}>
            <View style={styles.barInfo}>
              <Text style={styles.barCount}>
                {coupon.length}/{MAX_SELECTIONS} seçim
              </Text>
              <Text style={styles.barOdds}>Oran {formatOdds(total)}</Text>
            </View>
            <Button
              label={coupon.length ? "Kuponu gör" : "Tahmin seç"}
              icon="ticket-outline"
              disabled={coupon.length === 0}
              onPress={() => setSlip(true)}
            />
          </View>
        </>
      )}

      <BottomSheet
        visible={slip}
        onClose={() => setSlip(false)}
        title={saved ? "Kuponun hazır" : "Kuponun"}
        snap="full"
        footer={
          saved ? (
            <View style={styles.footerRow}>
              <Button label="Görseli paylaş" icon="share-social-outline" onPress={() => void shareImage()} style={styles.flex} />
              <Button label="Yeni kupon" variant="secondary" onPress={newCoupon} />
            </View>
          ) : (
            <Button
              label={busy ? "Kaydediliyor" : "Kaydet ve paylaş"}
              icon="checkmark-circle-outline"
              loading={busy}
              disabled={!isCouponSubmittable(coupon)}
              onPress={() => void submit()}
              fullWidth
            />
          )
        }
      >
        {saved ? (
          <ViewShot ref={shotRef} options={{ format: "png", quality: 1 }}>
            <View style={styles.ticket}>
              <Text style={styles.ticketBrand}>{upperTR("elitlig · final 2026")}</Text>
              <Text style={styles.ticketMatch}>
                {FINAL_HOME} - {FINAL_AWAY}
              </Text>
              <Text style={styles.ticketNo}>{saved.couponNo}</Text>
              {saved.items.map((item, index) => {
                const row = mapCouponItem(item, teamNames);
                return (
                  <View key={`${row.key}-${index}`} style={styles.ticketRow}>
                    <Text style={styles.ticketIndex}>{String(index + 1).padStart(2, "0")}</Text>
                    <View style={styles.flex}>
                      <Text style={styles.ticketCat}>{FINAL_CATEGORY_TITLES[row.categoryKey as FinalCategory] ?? row.categoryKey}</Text>
                      <Text style={styles.ticketPick} numberOfLines={2}>
                        {displayName([row.teamName, row.playerName].filter(Boolean).join(" · ")) || "Maç tahmini"}
                      </Text>
                      <Text style={styles.ticketSel}>{formatSelectionLabel(row.categoryKey, row.selectionLabel)}</Text>
                    </View>
                    <Text style={styles.ticketOdds}>{formatOdds(row.odds)}</Text>
                  </View>
                );
              })}
              <View style={styles.ticketFoot}>
                <Text style={styles.ticketFootText}>Toplam oran {formatOdds(saved.totalOdds)}</Text>
                <Text style={styles.ticketFootText}>
                  Bedel {formatOdds(saved.stakeAmount || COUPON_STAKE)} ETL · Olası kazanç {formatOdds(saved.potentialWinnings)} ETL
                </Text>
                <Text style={styles.ticketSite}>elitlig.com</Text>
              </View>
            </View>
          </ViewShot>
        ) : (
          <View style={styles.sections}>
            {lines.map((line, index) => (
              <View key={line.odd.id} style={styles.slipRow}>
                <Text style={styles.ticketIndex}>{String(index + 1).padStart(2, "0")}</Text>
                <View style={styles.flex}>
                  <Text style={styles.ticketCat}>{line.title}</Text>
                  <Text style={styles.playerName} numberOfLines={2}>
                    {[line.text, line.pick].filter(Boolean).join(" · ")}
                  </Text>
                </View>
                <Text style={styles.oddValue}>{formatOdds(line.odd.odds)}</Text>
                <Touchable style={styles.removeBtn} onPress={() => remove(line.odd.id)} accessibilityRole="button" accessibilityLabel="Seçimi kaldır">
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </Touchable>
              </View>
            ))}
            <View style={styles.summary}>
              <Text style={styles.summaryText}>Seçim {coupon.length}/{MAX_SELECTIONS}</Text>
              <Text style={styles.summaryText}>Toplam oran {formatOdds(total)}</Text>
              <Text style={styles.summaryText}>Kupon bedeli {formatOdds(COUPON_STAKE)} ETL</Text>
              <Text style={styles.summaryStrong}>Olası kazanç {formatOdds(total * COUPON_STAKE)} ETL</Text>
            </View>
            {coupon.length < MIN_SELECTIONS ? (
              <Text style={styles.hint}>Göndermek için {MIN_SELECTIONS - coupon.length} seçim daha ekle.</Text>
            ) : null}
          </View>
        )}
      </BottomSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1, minWidth: 0 },
  loading: { padding: layout.screenPadding, gap: space.md },
  tabBand: { paddingBottom: space.xs },
  content: { ...frame.page, padding: layout.screenPadding, gap: space.md, paddingBottom: space.xxl },
  sections: { gap: space.md },
  lead: { ...type.bodySm, color: colors.textSecondary },
  hint: { ...type.bodySm, color: colors.textTertiary },
  card: {
    backgroundColor: colors.surface1,
    borderRadius: radius.xl,
    borderWidth: hairline,
    borderColor: colors.border,
    padding: space.md,
    gap: space.md,
  },
  teamTitle: { ...type.h2, color: colors.textPrimary },
  playerBlock: { gap: space.xs },
  playerName: { ...type.h3, color: colors.textPrimary },
  oddGrid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  odd: {
    minHeight: 48,
    minWidth: 96,
    flexGrow: 1,
    flexBasis: "30%",
    paddingHorizontal: space.sm,
    paddingVertical: space.s,
    borderRadius: radius.md,
    backgroundColor: colors.surface2,
    borderWidth: hairline,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    gap: space.xxs,
  },
  oddOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  oddLabel: { ...type.bodySm, fontFamily: fonts.semibold, color: colors.textPrimary, textAlign: "center" },
  oddLabelOn: { color: colors.textOnBrand },
  oddValue: { ...type.tableNum, color: colors.accent },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: layout.screenPadding,
    paddingVertical: space.sm,
    backgroundColor: colors.surface1,
    borderTopWidth: hairline,
    borderTopColor: colors.border,
  },
  barInfo: { flex: 1 },
  barCount: { ...type.h3, color: colors.textPrimary },
  barOdds: { ...type.bodySm, color: colors.textSecondary },
  footerRow: { flexDirection: "row", gap: space.sm },
  slipRow: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 56 },
  removeBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  summary: { gap: space.xxs, paddingTop: space.sm },
  summaryText: { ...type.body, color: colors.textSecondary },
  summaryStrong: { ...type.h3, color: colors.textPrimary },
  ticket: { backgroundColor: colors.inkBlock, borderRadius: radius.xxl, padding: space.lg, gap: space.md },
  ticketBrand: { ...type.overline, color: colors.brandOnDark },
  ticketMatch: { ...type.h2, color: colors.onDark },
  ticketNo: { ...type.bodySm, color: colors.onDarkMuted },
  ticketRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  ticketIndex: { ...type.tableNum, color: colors.textTertiary },
  ticketCat: { ...type.caption, color: colors.onDarkMuted },
  ticketPick: { ...type.bodySm, color: colors.onDark },
  ticketSel: { ...type.h3, color: colors.onDark },
  ticketOdds: { ...type.tableNum, color: colors.onDark },
  ticketFoot: { gap: space.xxs, paddingTop: space.sm },
  ticketFootText: { ...type.bodySm, color: colors.onDark },
  ticketSite: { ...type.overline, color: colors.brandOnDark },
});
