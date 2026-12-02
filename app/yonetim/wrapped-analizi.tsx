/**
 * 2026 WRAPPED ANALİZİ — Yılın Özeti hikâyesinin raporu
 * (web pages/management/analytics/wrapped/WrappedAnalytics.js, analytics.view).
 *
 * NE: yıl seçici (2026 varsayılan). Gören kişi, sonuna kadar izleyen ve
 * tamamlama oranı, görsel / video paylaşan ve paylaşım sayıları, paylaşım
 * oranı, oyuncu / taraftar payı; günlük gören ve paylaşım grafiği, kare
 * hunisi (hikâye sırasıyla her karede kalan kişi ve paylaşım), platform payı
 * ve video üretimi (istenen / hazırlanan).
 *
 * Veri: GET /api/admin/wrapped/stats?year=2026 (lib/api/adminWrapped.ts).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { AdminScreen, InfoLine } from "@/components/admin";
import { SysGroup, SysStage } from "@/components/admin/system/SysKit";
import { BarList, KpiGrid, KpiTile, SERIES_COLORS, TrendChart } from "@/components/admin/system/charts";
import { ErrorState, ProgressRing, SegmentedControl, SkeletonCard } from "@/components/ui";
import {
  WRAPPED_FIRST_YEAR,
  adminWrappedKeys,
  getWrappedStats,
  orderWrappedSlides,
  wrappedPlatformLabel,
  wrappedSlideLabel,
  wrappedYears,
} from "@/lib/api/adminWrapped";
import { fmtBucket, fmtNum, fmtPct } from "@/lib/api/admin/system";
import { colors, radius, space, textScale, type } from "@/theme";

const PERMS = ["analytics.view"];

const ratio = (part: unknown, whole: unknown) => (Number(whole) > 0 ? (Number(part || 0) / Number(whole)) * 100 : 0);

export default function WrappedAnalyticsScreen() {
  const years = useMemo(() => wrappedYears(), []);
  const [year, setYear] = useState<number>(WRAPPED_FIRST_YEAR);

  const query = useQuery({
    queryKey: adminWrappedKeys.stats(year),
    queryFn: () => getWrappedStats(year),
    staleTime: 60_000,
  });
  const data = query.data;
  const t = data?.totals;
  const daily = data?.daily ?? [];
  const slides = useMemo(() => orderWrappedSlides(data?.slides), [data?.slides]);
  const platforms = useMemo(() => [...(data?.platforms ?? [])].sort((a, b) => Number(b.viewers || 0) - Number(a.viewers || 0)), [data?.platforms]);
  const platformTotal = platforms.reduce((a, p) => a + Number(p.viewers || 0), 0);
  const roleTotal = Number(t?.playerViewers || 0) + Number(t?.fanViewers || 0);
  const video = data?.video ?? { requested: 0, ready: 0 };
  const videoReady = ratio(video.ready, video.requested);
  const empty = data && !Number(t?.viewers) && !Number(t?.opens);

  return (
    <AdminScreen title={`${year} Wrapped analizi`} permission={PERMS} onRefresh={query.refetch} refreshing={query.isRefetching}>
      <SegmentedControl items={years.map((y) => ({ key: String(y), label: String(y) }))} value={String(year)} onChange={(v) => setYear(Number(v))} stretch />

      {query.error ? <ErrorState error={query.error} onRetry={query.refetch} variant={data ? "banner" : "inline"} /> : null}
      {!data ? (
        query.isLoading ? (
          <>
            <SkeletonCard />
            <SkeletonCard />
          </>
        ) : null
      ) : (
        <View style={[styles.stack, query.isFetching ? styles.refreshing : null]}>
          <SysStage
            eyebrow={`Yılın Özeti · ${year}`}
            title="Wrapped nabzı"
            icon="sparkles"
            tone="signature"
            value={Number(t?.viewers || 0)}
            valueLabel="gören kişi"
            stats={[
              { label: "Tamamlama", value: fmtPct(t?.completionRate, 0), icon: "flag", tone: "win" },
              { label: "Paylaşım oranı", value: fmtPct(t?.shareRate, 0), icon: "share-social", tone: "info" },
              { label: "Açılış", value: Number(t?.opens || 0), icon: "play", tone: "warn" },
            ]}
          />

          <KpiGrid>
            <KpiTile label="Gören kişi" value={t?.viewers} icon="eye-outline" hint={`${fmtNum(t?.opens)} açılış`} spark={daily.map((d) => Number(d.viewers || 0))} />
            <KpiTile label="Sonuna kadar izleyen" value={t?.completers} icon="flag-outline" hint={`Tamamlama ${fmtPct(t?.completionRate, 0)}`} />
            <KpiTile label="Görsel paylaşan" value={t?.imageSharers} icon="image-outline" hint={`${fmtNum(t?.imageShares)} paylaşım`} />
            <KpiTile label="Video paylaşan" value={t?.videoSharers} icon="videocam-outline" hint={`${fmtNum(t?.videoShares)} video`} />
            <KpiTile label="Paylaşım oranı" value={t?.shareRate} icon="share-social-outline" format={(v) => fmtPct(v, 0)} hint="En az bir paylaşım yapan" />
            <KpiTile
              label="Oyuncu / Taraftar"
              value={t?.playerViewers}
              icon="people-outline"
              format={() => `${fmtNum(t?.playerViewers)} / ${fmtNum(t?.fanViewers)}`}
              hint={`Oyuncu payı ${fmtPct(ratio(t?.playerViewers, roleTotal), 0)}`}
            />
          </KpiGrid>

          {empty ? (
            <SysGroup>
              <Text style={styles.hint} {...textScale.long}>
                {year} özeti henüz kimse tarafından açılmadı.
              </Text>
            </SysGroup>
          ) : (
            <>
              <SysGroup title="Günlük seyir · gören ve paylaşım" icon="trending-up" tone="violet">
                <TrendChart
                  labels={daily.map((d) => fmtBucket(d.date))}
                  series={[
                    { label: "Gören kişi", data: daily.map((d) => Number(d.viewers || 0)) },
                    { label: "Paylaşım", data: daily.map((d) => Number(d.shares || 0)), color: SERIES_COLORS[1] },
                  ]}
                />
              </SysGroup>

              <SysGroup title="Kare hunisi" icon="funnel" tone="pink" hint="Hikâye sırasıyla; oran ilk kareye göre">
                <SlideFunnel slides={slides} />
              </SysGroup>

              <SysGroup title="Platform · gören kişi" icon="phone-portrait" tone="cyan">
                {platforms.length ? (
                  <View style={styles.split}>
                    {platforms.map((p, i) => (
                      <View
                        key={p.platform}
                        style={[styles.splitPart, { flex: Math.max(0.02, platformTotal ? Number(p.viewers || 0) / platformTotal : 0), backgroundColor: SERIES_COLORS[i % SERIES_COLORS.length] }]}
                      />
                    ))}
                  </View>
                ) : null}
                <BarList
                  rows={platforms.map((p, i) => ({ key: p.platform, label: wrappedPlatformLabel(p.platform), value: Number(p.viewers || 0), color: SERIES_COLORS[i % SERIES_COLORS.length] }))}
                  emptyText="Platform verisi yok."
                />
              </SysGroup>

              <SysGroup title="Oyuncu ve taraftar" icon="people" tone="gold">
                <BarList
                  rows={[
                    { key: "player", label: "Oyuncu", value: Number(t?.playerViewers || 0), color: SERIES_COLORS[0] },
                    { key: "fan", label: "Taraftar", value: Number(t?.fanViewers || 0), color: SERIES_COLORS[1] },
                  ]}
                />
              </SysGroup>

              <SysGroup title="Video" icon="videocam" tone="mint">
                <View style={styles.video}>
                  <ProgressRing value={Math.max(0, Math.min(1, videoReady / 100))} size={84} thickness={8} tone="live" label={fmtPct(videoReady, 0)} sublabel="hazır" />
                  <View style={styles.flex}>
                    <InfoLine label="İstenen video" value={fmtNum(video.requested)} />
                    <InfoLine label="Hazırlanan video" value={fmtNum(video.ready)} />
                    <InfoLine label="Video paylaşımı" value={fmtNum(t?.videoShares)} />
                  </View>
                </View>
              </SysGroup>
            </>
          )}

          <Text style={styles.foot} {...textScale.long}>
            Uygulama, Yılın Özeti açıldığında, her kare gösterildiğinde ve görsel ya da video paylaşıldığında kayıt gönderir. Kişi üye hesabıyla sayılır.
            Tamamlama, kapanış kartına ulaşanların görenlere oranıdır; paylaşım oranı en az bir paylaşım yapanların görenlere oranıdır.
          </Text>
        </View>
      )}
    </AdminScreen>
  );
}

/** Her karede kalan kişi (ilk kareye göre pay) ve karedeki paylaşım. */
function SlideFunnel({ slides }: { slides: { key: string; viewers: number; shares: number }[] }) {
  if (!slides.length) {
    return (
      <Text style={styles.hint} {...textScale.dense}>
        Bu yıl için kare verisi yok.
      </Text>
    );
  }
  const top = Math.max(1, ...slides.map((s) => Number(s.viewers || 0)));
  const first = Number(slides[0]?.viewers || 0) || top;
  return (
    <View style={styles.funnel}>
      {slides.map((s, i) => {
        const viewers = Number(s.viewers || 0);
        const shares = Number(s.shares || 0);
        const label = wrappedSlideLabel(s.key);
        return (
          <View
            key={s.key}
            style={styles.funnelRow}
            accessible
            accessibilityLabel={`${i + 1}. ${label}: ${fmtNum(viewers)} kişi, ${fmtPct(ratio(viewers, first), 0)}, ${fmtNum(shares)} paylaşım`}
          >
            <View style={styles.funnelHead}>
              <Text style={styles.funnelStep} {...textScale.badge}>
                {i + 1}
              </Text>
              <Text style={styles.funnelLabel} numberOfLines={1} {...textScale.dense}>
                {label}
              </Text>
              <Text style={styles.funnelValue} {...textScale.badge}>
                {fmtNum(viewers)}
              </Text>
              <Text style={styles.funnelPct} {...textScale.badge}>
                {fmtPct(ratio(viewers, first), 0)}
              </Text>
            </View>
            <View style={styles.funnelTrackRow}>
              <View style={styles.funnelTrack}>
                <View style={[styles.funnelFill, { width: `${Math.max(1, (viewers / top) * 100)}%` }]} />
              </View>
              <View style={styles.funnelShares}>
                <Ionicons name="share-social" size={11} color={shares ? colors.accent : colors.textTertiary} />
                <Text style={[styles.funnelSharesText, shares ? null : styles.muted]} {...textScale.badge}>
                  {fmtNum(shares)}
                </Text>
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  refreshing: { opacity: 0.6 },
  flex: { flex: 1 },
  hint: { ...type.caption, color: colors.textTertiary },
  split: { flexDirection: "row", height: 10, borderRadius: radius.pill, overflow: "hidden", gap: 2 },
  splitPart: { height: 10 },
  video: { flexDirection: "row", alignItems: "center", gap: space.md },
  funnel: { gap: space.sm },
  funnelRow: { gap: space.xs },
  funnelHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
  funnelStep: { ...type.numSmStrong, color: colors.textTertiary, width: 20, textAlign: "center" },
  funnelLabel: { ...type.bodySm, color: colors.textPrimary, flex: 1 },
  funnelValue: { ...type.numSmStrong, color: colors.textPrimary },
  funnelPct: { ...type.micro, color: colors.textTertiary, minWidth: 36, textAlign: "right" },
  funnelTrackRow: { flexDirection: "row", alignItems: "center", gap: space.sm, marginLeft: 28 },
  funnelTrack: { flex: 1, height: 8, borderRadius: radius.pill, backgroundColor: colors.surface3, overflow: "hidden" },
  funnelFill: { height: 8, borderRadius: radius.pill, backgroundColor: colors.brandAccent },
  funnelShares: { flexDirection: "row", alignItems: "center", gap: 2, minWidth: 44, justifyContent: "flex-end" },
  funnelSharesText: { ...type.micro, color: colors.accent },
  muted: { color: colors.textTertiary },
  foot: { ...type.caption, color: colors.textTertiary, marginTop: space.md },
});
