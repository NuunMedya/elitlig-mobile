/**
 * YILBAŞI BİLETİ — Elitlig Yılbaşı Çekilişi (GET/POST /api/new-year).
 *
 * AKIŞ: desteden bir bilet seç (beğenmezsen yenile) → bilet kullanıcı adınla
 * kaydedilir → iki hesabı takip et, bileti hikâyende paylaş → bilet çekilişe
 * dahil olur. Yılbaşına kadar 24 saatte bir yeni bilet alınır; önceki biletler
 * "Biletlerin" altında durur ve eksik adımları oradan tamamlanır.
 *
 * Ekran donmuş koyu paletle çizilir (Yılın Özeti gibi): sahne iki temada aynı.
 * Kural ve süreler sunucudadır; cihaz saati yalnız geri sayımı çizer ve
 * `serverNow` ile düzeltilir.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useRef, useState } from "react";
import { Image, PixelRatio, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TicketArt } from "@/components/newyear/TicketArt";
import { TicketSteps, type StepKey } from "@/components/newyear/TicketSteps";
import { TicketStory } from "@/components/newyear/TicketStory";
import { useNewYearAccess } from "@/components/newyear/useNewYearAccess";
import { ErrorState, Reveal, Skeleton, Touchable, useToast } from "@/components/ui";
import {
  claimNewYearTicket,
  confirmNewYearFollow,
  confirmNewYearShare,
  getNewYear,
  getNewYearDeck,
  type InstagramAccount,
  type NewYearState,
  type NewYearTicket,
} from "@/lib/api/newYear";
import { ApiError } from "@/lib/http";
import { countdownLabel } from "@/lib/newYear";
import { captureAndShare, shareFileName } from "@/lib/share/capture";
import { useAuth } from "@/providers/AuthProvider";
import { dark as P, fonts, hairline, layout, radius, space, textScale, type } from "@/theme";

const HERO = require("../assets/yilbasi/serit.webp");
const DECK_GAP = space.m;
const MAX_WIDTH = 520;

const RULES = [
  "24 saatte bir yeni bilet alabilirsin. Bilet alımı 31 Aralık gece yarısı biter.",
  "Biletin, takip ve hikâye paylaşımı tamamlanınca çekilişe girer.",
  "Paylaşım her bilet için ayrı yapılır; takip bir kez yeterlidir.",
  "Takip ve paylaşım, kazanan açıklanmadan önce kontrol edilir.",
  "Çekilişi Elitlig düzenler. Apple, Google ve Instagram çekilişin sponsoru ya da düzenleyicisi değildir.",
];

const messageOf = (error: unknown) => (error instanceof Error && error.message ? error.message : "İşlem tamamlanamadı. Tekrar dene.");

/** Sunucu saatine göre "şimdi"; saniyede bir ilerler. */
function useServerNow(serverNow: string | undefined): number {
  const [now, setNow] = useState(() => Date.now());
  const offset = useRef(0);
  useEffect(() => {
    if (serverNow) offset.current = Date.parse(serverNow) - Date.now();
    const tick = () => setNow(Date.now() + offset.current);
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [serverNow]);
  return now;
}

export default function NewYearTicketScreen() {
  const auth = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const width = Math.min(windowWidth, MAX_WIDTH) - layout.screenPadding * 2;
  const userId = auth.user?.id ?? 0;

  const access = useNewYearAccess();
  const visible = access.data?.visible === true;
  const query = useQuery({ queryKey: ["new-year", userId], queryFn: getNewYear, enabled: Boolean(auth.user && visible), staleTime: 60_000 });
  const close = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/skorlar"));

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <Touchable onPress={close} style={styles.back} accessibilityRole="button" accessibilityLabel="Geri">
          <Ionicons name="chevron-back" size={24} color={P.onDark} />
        </Touchable>
        <Text style={styles.headerTitle} accessibilityRole="header" {...textScale.dense}>
          Yılbaşı Bileti
        </Text>
        <View style={styles.back} />
      </View>
      {access.isError && !access.data ? (
        <ErrorState error={access.error} onRetry={access.refetch} />
      ) : access.data && !visible ? (
        <Text style={styles.guest}>Bu sayfa şu an kullanılamıyor.</Text>
      ) : auth.initializing || !visible || (auth.user && query.isPending) ? (
        <View style={[styles.column, styles.loading]}>
          <Skeleton height={150} radius="xl" />
          <Skeleton height={380} radius="xl" />
        </View>
      ) : !auth.user ? (
        <ScrollView contentContainerStyle={styles.column}>
          <Hero title="Biletini seç, çekilişe katıl" />
          <Text style={styles.guest}>Biletin kullanıcı adına kaydedilir. Bilet almak için giriş yap.</Text>
          <GoldButton label="Giriş yap" onPress={() => router.push("/giris")} />
          <Touchable feedback="button" onPress={() => router.push("/kayit")} style={styles.link} accessibilityRole="button">
            <Text style={styles.linkText}>Hesabın yok mu? Üye ol</Text>
          </Touchable>
          <Rules />
        </ScrollView>
      ) : query.data ? (
        <Campaign data={query.data} width={width} userId={userId} bottom={insets.bottom} onRefresh={query.refetch} />
      ) : (
        <ErrorState error={query.error} onRetry={query.refetch} />
      )}
    </View>
  );
}

function Campaign({ data, width, userId, bottom, onRefresh }: { data: NewYearState; width: number; userId: number; bottom: number; onRefresh: () => unknown }) {
  const toast = useToast();
  const client = useQueryClient();
  const now = useServerNow(data.serverNow);
  const scrollRef = useRef<ScrollView>(null);

  const open = data.open && now < Date.parse(data.endsAt);
  const nextAt = data.nextTicketAt ? Date.parse(data.nextTicketAt) : 0;
  const canPick = open && nextAt <= now;

  const [selected, setSelected] = useState<string | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [busy, setBusy] = useState<StepKey | null>(null);
  const storyRef = useRef<View>(null);

  const deck = useQuery({
    queryKey: ["new-year", "deck", userId],
    queryFn: getNewYearDeck,
    enabled: canPick,
    staleTime: Infinity,
    gcTime: 0,
  });

  const store = (next: NewYearState) => client.setQueryData(["new-year", userId], next);

  const claim = useMutation({
    mutationFn: claimNewYearTicket,
    onSuccess: (next) => {
      store(next);
      setSelected(null);
      setOpenId(null);
      client.removeQueries({ queryKey: ["new-year", "deck", userId] });
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    },
    onError: (error) => {
      toast.show({ message: messageOf(error), tone: "danger" });
      const code = error instanceof ApiError ? error.code : null;
      if (code === "NUMBER_TAKEN") void newDeck();
      if (code === "COOLDOWN" || code === "CAMPAIGN_CLOSED") void onRefresh();
    },
  });

  const newDeck = async () => {
    setSelected(null);
    const result = await deck.refetch();
    if (result.error) toast.show({ message: messageOf(result.error), tone: "danger" });
  };

  const run = async (key: StepKey, action: () => Promise<NewYearState>, ticketId: number) => {
    setBusy(key);
    try {
      const next = await action();
      store(next);
      if (next.tickets.find((ticket) => ticket.id === ticketId)?.qualified) {
        toast.show({ message: "Biletin çekilişe dahil edildi. Bol şans!", tone: "success" });
      }
    } catch (error) {
      toast.show({ message: messageOf(error), tone: "danger" });
    } finally {
      setBusy(null);
    }
  };

  /** Açık bilet: seçilen; seçim yoksa ve deste görünmüyorsa en yenisi. */
  const active = data.tickets.find((ticket) => ticket.id === openId) ?? (canPick ? null : data.tickets[0]) ?? null;

  const share = async (ticket: NewYearTicket): Promise<boolean> => {
    const tags = [ticket.mainAccount, ticket.cityAccount].flatMap((account) => (account ? [`@${account.handle}`] : [])).join(" ");
    try {
      await Clipboard.setStringAsync(tags).catch(() => false);
      const outcome = await captureAndShare(storyRef, "story", shareFileName("yilbasi-bileti", ticket.number));
      if (outcome === "unavailable") {
        toast.show({ message: "Bu cihazda paylaşım kapalı.", tone: "warn" });
        return false;
      }
      return true;
    } catch {
      toast.show({ message: "Görsel hazırlanamadı. Tekrar dene.", tone: "danger" });
      return false;
    }
  };

  const numbers = deck.data?.numbers ?? [];
  const cell = Math.floor((width - DECK_GAP) / 2);
  const title = !open
    ? "Bilet alımı sona erdi"
    : canPick
      ? "Şanslı biletini seç"
      : data.lastTicket
        ? "Yılbaşına kadarki son biletini aldın"
        : "Biletin hazır";

  return (
    <View style={styles.body}>
      {/* YAKALAMA KABI — kaydırma yüzeyinin arkasında, tam 1080 × 1920 px. */}
      {active ? (
        <View style={styles.host} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <View ref={storyRef} collapsable={false}>
            <TicketStory ticket={active} width={1080 / PixelRatio.get()} />
          </View>
        </View>
      ) : null}

      <ScrollView ref={scrollRef} style={styles.scroll} contentContainerStyle={[styles.column, { paddingBottom: bottom + space.huge }]}>
        <Hero title={title} countdown={open ? { label: "Yılbaşına kalan", value: countdownLabel(Date.parse(data.endsAt) - now) } : null} />

        {canPick ? (
          <View style={styles.section}>
            {deck.isError && !numbers.length ? (
              <ErrorState error={deck.error} onRetry={deck.refetch} />
            ) : (
              <View style={styles.deck}>
                {numbers.length
                  ? numbers.map((number, index) => (
                      <Reveal key={number} index={index} scaleFrom={0.94}>
                        <Touchable
                          feedback="card"
                          haptic="selection"
                          onPress={() => setSelected(number)}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: selected === number }}
                          accessibilityLabel={`Bilet ${number.split("").join(" ")}`}
                          testID={`deck-${index}`}
                          style={selected && selected !== number ? styles.dim : null}
                        >
                          <TicketArt number={number} width={cell} selected={selected === number} notchColor={P.bg} />
                        </Touchable>
                      </Reveal>
                    ))
                  : Array.from({ length: 8 }, (_, index) => <Skeleton key={index} width={cell} height={cell / 1.75} radius="md" />)}
              </View>
            )}
            <Touchable feedback="button" haptic="light" onPress={() => void newDeck()} disabled={deck.isFetching || claim.isPending} style={styles.refresh} accessibilityRole="button" testID="deck-refresh">
              <Ionicons name="refresh" size={18} color={P.onDark} />
              <Text style={styles.refreshText} {...textScale.dense}>
                {deck.isFetching ? "Yeni biletler geliyor…" : "Beğenmedim, yenile"}
              </Text>
            </Touchable>
          </View>
        ) : null}

        {open && !canPick && !data.lastTicket ? (
          <View style={styles.next}>
            <Text style={styles.nextLabel} {...textScale.dense}>
              Yeni bilet hakkına kalan
            </Text>
            <Text style={styles.nextTime} {...textScale.dense}>
              {countdownLabel(nextAt - now)}
            </Text>
          </View>
        ) : null}

        {data.tickets.length ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle} accessibilityRole="header">
              {data.tickets.length > 1 ? `Biletlerin (${data.tickets.length})` : "Biletin"}
            </Text>
            {data.tickets.map((ticket) =>
              ticket.id === active?.id ? (
                <Reveal key={ticket.id} scaleFrom={0.97} style={styles.card}>
                  <TicketArt number={ticket.number} username={ticket.username} width={width - space.md * 2} notchColor={P.surface1} />
                  <Status ticket={ticket} open={open} />
                  <TicketSteps
                    ticket={ticket}
                    locked={!open}
                    busy={busy}
                    onConfirmFollow={(account: InstagramAccount, key) => void run(key, () => confirmNewYearFollow(account.handle), ticket.id)}
                    onShare={() => share(ticket)}
                    onConfirmShare={() => void run("share", () => confirmNewYearShare(ticket.id), ticket.id)}
                  />
                  {open && !ticket.shared ? <Text style={styles.tagHint}>Paylaş dediğinde etiketler panoya kopyalanır. Hikâyene yazı ekleyip yapıştır; hesaplar mutlaka etiketli olsun.</Text> : null}
                </Reveal>
              ) : (
                <Touchable key={ticket.id} feedback="row" haptic="selection" onPress={() => setOpenId(ticket.id)} style={styles.row} accessibilityRole="button" accessibilityLabel={`${ticket.number} numaralı bileti aç`}>
                  <TicketArt number={ticket.number} width={96} />
                  <View style={styles.rowBody}>
                    <Text style={styles.rowNumber} {...textScale.dense}>
                      {ticket.number}
                    </Text>
                    <Status ticket={ticket} open={open} />
                  </View>
                  <Ionicons name="chevron-down" size={18} color={P.textSecondary} />
                </Touchable>
              ),
            )}
          </View>
        ) : null}

        <Rules />
      </ScrollView>

      {canPick && selected ? (
        <View style={[styles.dock, { paddingBottom: bottom + space.md }]}>
          <GoldButton label={`${selected} numaralı bileti al`} loading={claim.isPending} onPress={() => claim.mutate(selected)} testID="claim" />
        </View>
      ) : null}
    </View>
  );
}

function Hero({ title, countdown }: { title: string; countdown?: { label: string; value: string } | null }) {
  return (
    <View style={styles.hero}>
      <Image source={HERO} style={styles.heroArt} resizeMode="cover" />
      <View style={styles.heroBody}>
        <Text style={styles.heroOver} numberOfLines={1} {...textScale.dense}>
          ELİTLİG YILBAŞI ÇEKİLİŞİ
        </Text>
        <Text style={styles.heroTitle} numberOfLines={3} {...textScale.dense}>
          {title}
        </Text>
        {countdown ? (
          <View style={styles.heroCount}>
            <Text style={styles.heroCountLabel} {...textScale.dense}>
              {countdown.label}
            </Text>
            <Text style={styles.heroCountValue} {...textScale.dense}>
              {countdown.value}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function Status({ ticket, open }: { ticket: NewYearTicket; open: boolean }) {
  const [icon, color, label] = ticket.qualified
    ? (["checkmark-circle", P.win, "Çekilişe dahil"] as const)
    : open
      ? (["time", P.adminAccent, "Çekilişe girmesi için adımları tamamla"] as const)
      : (["close-circle", P.textSecondary, "Adımlar tamamlanmadı, çekilişe dahil değil"] as const);
  return (
    <View style={styles.status}>
      <Ionicons name={icon} size={16} color={color} />
      <Text style={[styles.statusText, { color }]} numberOfLines={2} {...textScale.dense}>
        {label}
      </Text>
    </View>
  );
}

function Rules() {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        Katılım kuralları
      </Text>
      {RULES.map((rule) => (
        <View key={rule} style={styles.rule}>
          <View style={styles.ruleDot} />
          <Text style={styles.ruleText} {...textScale.long}>
            {rule}
          </Text>
        </View>
      ))}
    </View>
  );
}

function GoldButton({ label, onPress, loading = false, testID }: { label: string; onPress: () => void; loading?: boolean; testID?: string }) {
  return (
    <Touchable feedback="button" haptic="medium" onPress={onPress} disabled={loading} style={styles.gold} accessibilityRole="button" accessibilityState={{ busy: loading }} testID={testID}>
      <Text style={styles.goldText} numberOfLines={1} {...textScale.dense}>
        {loading ? "Biletin kaydediliyor…" : label}
      </Text>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: P.bg },
  header: { height: 52, flexDirection: "row", alignItems: "center", paddingHorizontal: space.sm },
  back: { width: layout.minTouch, height: layout.minTouch, alignItems: "center", justifyContent: "center" },
  headerTitle: { ...type.h2, flex: 1, textAlign: "center", color: P.onDark },
  body: { flex: 1, overflow: "hidden" },
  host: { position: "absolute", left: 0, top: 0 },
  scroll: { flex: 1, backgroundColor: P.bg },
  column: { width: "100%", maxWidth: MAX_WIDTH, alignSelf: "center", paddingHorizontal: layout.screenPadding, paddingBottom: space.huge },
  loading: { gap: space.lg },

  hero: { minHeight: 150, borderRadius: radius.xl, overflow: "hidden", justifyContent: "center", backgroundColor: P.gradientInk[1] },
  heroArt: { ...StyleSheet.absoluteFillObject, width: "100%", height: "100%" },
  heroBody: { width: "62%", padding: space.lg, gap: space.xs },
  heroOver: { ...type.overline, color: P.adminAccent },
  heroTitle: { ...type.h1, color: P.onDark },
  heroCount: { marginTop: space.xs },
  heroCountLabel: { ...type.caption, color: P.onDarkMuted },
  heroCountValue: { ...type.scoreSm, color: P.adminAccent },

  guest: { ...type.body, color: P.textSecondary, textAlign: "center", marginVertical: space.xl },
  link: { minHeight: layout.minTouch, alignItems: "center", justifyContent: "center" },
  linkText: { ...type.label, color: P.brandAccent },

  section: { marginTop: space.xl, gap: space.m },
  sectionTitle: { ...type.h2, color: P.onDark },
  deck: { flexDirection: "row", flexWrap: "wrap", gap: DECK_GAP },
  dim: { opacity: 0.55 },
  refresh: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm, minHeight: 46, borderRadius: radius.pill, backgroundColor: P.inkPill, borderWidth: hairline, borderColor: P.inkPillBorder },
  refreshText: { ...type.label, color: P.onDark },

  next: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: space.md, padding: space.lg, borderRadius: radius.xl, backgroundColor: P.surface1 },
  nextLabel: { ...type.h3, color: P.onDark },
  nextTime: { ...type.scoreMd, color: P.adminAccent },

  card: { padding: space.md, gap: space.md, borderRadius: radius.xl, backgroundColor: P.surface1 },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.xl, backgroundColor: P.surface1 },
  rowBody: { flex: 1, minWidth: 0, gap: space.xxs },
  rowNumber: { ...type.scoreSm, color: P.onDark },
  status: { flexDirection: "row", alignItems: "center", gap: space.s },
  statusText: { ...type.labelSm, flexShrink: 1 },
  tagHint: { ...type.bodySm, color: P.textSecondary },

  rule: { flexDirection: "row", gap: space.m },
  ruleDot: { width: 5, height: 5, borderRadius: radius.pill, marginTop: space.sm, backgroundColor: P.adminAccent },
  ruleText: { ...type.body, flex: 1, color: P.textSecondary },

  dock: { paddingHorizontal: layout.screenPadding, paddingTop: space.md, backgroundColor: P.surface1, borderTopWidth: hairline, borderTopColor: P.border },
  gold: { minHeight: 54, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", paddingHorizontal: space.lg, backgroundColor: P.adminAccent, width: "100%", maxWidth: MAX_WIDTH, alignSelf: "center" },
  goldText: { ...type.h2, fontFamily: fonts.heading, color: P.adminAccentInk },
});
