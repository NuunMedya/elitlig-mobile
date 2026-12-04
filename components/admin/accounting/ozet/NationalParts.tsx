/**
 * TÜRKİYE GENELİ PARÇALARI — Özet kartı ile Türkiye ekranının ortak görsel dili.
 *
 *   NationalCard   Özet'in üstündeki kart: ödemesi gereken · ödenen · kalan borç,
 *                  tahsilat çubuğu ve en çok borcu olan 3 il; dokununca Türkiye ekranı.
 *   NationalStage  Türkiye ekranının tepesi: koyu sahne, sayarak gelen üç toplam + çubuk.
 *   CityCard       İller listesindeki il kartı: web tablosunun her sütunu
 *                  (devreden, maç, tahakkuk, tahsilat, kalan borç, son ödeme).
 *
 * Adlandırma: "ödemesi gereken" = tahakkuk (oynanan maç × maç başı ücret ± düzeltme),
 * "ödenen" = tahsilat, "kalan" = devreden dahil kalan borç (bakiye).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { CountMoney } from "@/components/admin/accounting/charts/CountText";
import { GrowBar } from "@/components/admin/accounting/charts/MiniTrend";
import { Note } from "@/components/admin/accounting/parts";
import { useNationalStatement } from "@/components/admin/accounting/useNational";
import { STAGE_TONE, StageChip, ToolStage } from "@/components/admin/tools/ToolKit";
import { IconTile, Skeleton, Touchable } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { formatDate } from "@/lib/admin/format";
import { NATIONAL_PRESETS, compactMoney, money, monthLabel, type NaCity, type NaStatement } from "@/lib/api/admin/accounting";
import { colors, hairline, radius, space, textScale, type, upperTR } from "@/theme";

const ROUTE = "/yonetim/araclar/muhasebe/turkiye";

/** Tahsilat oranı: ödenen / (devreden + tahakkuk). */
export const collectedRatio = (t: { due: number; paid: number; opening: number }) => {
  const owed = t.due + t.opening;
  return owed > 0 ? Math.max(0, Math.min(1, t.paid / owed)) : 0;
};

/** En çok borcu olan `count` il (kalan borç > 0). */
export const topDebtors = (cities: NaCity[], count = 3) => [...cities].filter((c) => c.balance > 0).sort((a, b) => b.balance - a.balance).slice(0, count);

/* ============================== ÖZET KARTI ============================== */

export function NationalCard() {
  const router = useRouter();
  const range = React.useMemo(() => NATIONAL_PRESETS[0].range(), []);
  const query = useNationalStatement(range, true);
  const data = query.data;
  const open = () => router.push(ROUTE as never);

  if (query.isLoading && !data) return <Skeleton height={230} radius="xl" />;
  if (query.error && !data)
    return <Note tone="danger" icon="alert-circle-outline" text={`Türkiye geneli yüklenemedi. ${errorText(query.error)}`} action={{ label: "Tekrar dene", onPress: () => void query.refetch() }} />;
  if (!data) return null;

  const t = data.totals;
  const top = topDebtors(data.cities);
  const maxBalance = top[0]?.balance || 1;
  const ratio = collectedRatio(t);

  return (
    <Touchable
      feedback="card"
      haptic="light"
      onPress={open}
      style={styles.card}
      accessibilityRole="button"
      accessibilityLabel={`Türkiye geneli. Ödemesi gereken ${money(t.due)}, ödenen ${money(t.paid)}, kalan borç ${money(t.balance)}. İller tablosunu aç`}
    >
      <View style={styles.head}>
        <IconTile icon="earth" tone="gold" size={40} />
        <View style={styles.flex}>
          <Text style={styles.title} numberOfLines={1} {...textScale.dense}>
            Türkiye geneli
          </Text>
          <Text style={styles.sub} numberOfLines={1} {...textScale.dense}>
            {monthLabel(data.range.from)} – {monthLabel(data.range.to)} · {t.cityCount} il · {t.debtorCount} borçlu
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
      </View>

      <View style={styles.stats}>
        <LightStat label="Ödemesi gereken" caption="tahakkuk" value={t.due} />
        <View style={styles.divider} />
        <LightStat label="Ödenen" caption="tahsilat" value={t.paid} color={colors.win} />
        <View style={styles.divider} />
        <LightStat label="Kalan borç" caption={t.opening ? `devreden ${compactMoney(t.opening)} dahil` : "bakiye"} value={t.balance} color={t.balance > 0 ? colors.danger : colors.win} />
      </View>

      <View style={styles.flex}>
        <GrowBar ratio={ratio} color={colors.win} height={8} delay={200} replayKey={`${t.paid}-${t.due}`} />
        <Text style={[styles.sub, styles.barText]} {...textScale.dense}>
          %{Math.round(ratio * 100)} tahsil edildi
        </Text>
      </View>

      {top.length ? (
        <View style={styles.top}>
          <Text style={styles.overline} {...textScale.badge}>
            {upperTR("En çok borcu olan iller")}
          </Text>
          {top.map((c, i) => (
            <View key={c.cityId} style={styles.topRow} accessible accessibilityLabel={`${i + 1}. ${c.name}, kalan borç ${money(c.balance)}`}>
              <Text style={styles.rank} {...textScale.badge}>
                {i + 1}
              </Text>
              <View style={styles.flex}>
                <View style={styles.topLine}>
                  <Text style={styles.topName} numberOfLines={1} {...textScale.dense}>
                    {c.name}
                  </Text>
                  <Text style={styles.topValue} numberOfLines={1} {...textScale.badge}>
                    {money(c.balance)}
                  </Text>
                </View>
                <GrowBar ratio={c.balance / maxBalance} color={colors.danger} height={5} delay={260 + i * 90} replayKey={`${t.balance}`} />
              </View>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.sub} {...textScale.dense}>
          Bu dönemde borçlu il yok.
        </Text>
      )}
    </Touchable>
  );
}

function LightStat({ label, caption, value, color = colors.textPrimary }: { label: string; caption: string; value: number; color?: string }) {
  return (
    <View style={styles.stat}>
      <CountMoney value={value} style={[styles.statValue, { color }]} replayKey={String(value)} />
      <Text style={styles.statLabel} numberOfLines={1} {...textScale.badge}>
        {upperTR(label)}
      </Text>
      <Text style={styles.statCaption} numberOfLines={1} {...textScale.dense}>
        {caption}
      </Text>
    </View>
  );
}

/* ============================== EKRAN SAHNESİ ============================== */

export function NationalStage({ data }: { data: NaStatement }) {
  const t = data.totals;
  const ratio = collectedRatio(t);
  return (
    <ToolStage
      icon="earth"
      tone="gold"
      overline={`Türkiye toplamı · ${t.debtorCount} il borçlu`}
      value={money(t.balance)}
      valueTone={t.balance > 0 ? "danger" : undefined}
      caption={`Kalan borç · ${monthLabel(data.range.from)} – ${monthLabel(data.range.to)} · ${t.cityCount} il · ${t.matchCount} maç`}
      chips={t.opening ? <StageChip label={`Devreden ${compactMoney(t.opening)}`} icon="return-down-forward" /> : undefined}
    >
      <View style={styles.darkStats}>
        <DarkStat label="Ödemesi gereken" caption="tahakkuk" value={t.due} color={colors.onDark} />
        <View style={styles.darkDivider} />
        <DarkStat label="Ödenen" caption="tahsilat" value={t.paid} color={STAGE_TONE.win} />
        <View style={styles.darkDivider} />
        <DarkStat label="Kalan borç" caption="bakiye" value={t.balance} color={t.balance > 0 ? STAGE_TONE.danger : STAGE_TONE.win} />
      </View>
      <GrowBar ratio={ratio} color={STAGE_TONE.win} track={colors.inkPill} height={8} delay={200} replayKey={`${t.paid}-${t.due}`} />
      <Text style={styles.darkNote} numberOfLines={1} {...textScale.dense}>
        %{Math.round(ratio * 100)} tahsil edildi
        {t.adjustment ? ` · hesaplanan ${compactMoney(t.calculated)}, düzeltme ${money(t.adjustment, { signed: true })}` : ""}
      </Text>
    </ToolStage>
  );
}

function DarkStat({ label, caption, value, color }: { label: string; caption: string; value: number; color: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${money(value)}`}>
      <CountMoney value={value} style={[styles.statValue, { color }]} replayKey={String(value)} />
      <Text style={styles.darkLabel} numberOfLines={1} {...textScale.badge}>
        {upperTR(label)}
      </Text>
      <Text style={styles.darkLabel} numberOfLines={1} {...textScale.dense}>
        {caption}
      </Text>
    </View>
  );
}

/* ============================== İL KARTI ============================== */

export function CityCard({ city: c, index, onPress, replayKey }: { city: NaCity; index: number; onPress: () => void; replayKey: string }) {
  const owed = c.due + c.opening;
  const ratio = owed > 0 ? Math.max(0, Math.min(1, c.paid / owed)) : c.paid > 0 ? 1 : 0;
  const tone = c.balance > 0 ? colors.danger : c.balance < 0 ? colors.win : colors.textPrimary;
  return (
    <Touchable
      feedback="card"
      haptic="light"
      onPress={onPress}
      style={[styles.city, c.balance > 0 ? styles.cityDebt : null]}
      accessibilityRole="button"
      accessibilityLabel={`${c.name}. Ödemesi gereken ${money(c.due)}, ödenen ${money(c.paid)}, kalan ${money(c.balance)}. İl hesabını aç`}
    >
      <View style={styles.cityHead}>
        <Text style={styles.cityName} numberOfLines={1} {...textScale.dense}>
          {c.name}
        </Text>
        <Text style={styles.cityState} numberOfLines={1} {...textScale.dense}>
          {c.balance > 0 ? "borçlu" : c.balance < 0 ? "fazla ödeme" : "kapalı"}
        </Text>
        <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
      </View>

      <View style={styles.cityStats}>
        <Col label="Ödemesi gereken" caption="tahakkuk" value={money(c.due)} />
        <Col label="Ödenen" caption="tahsilat" value={money(c.paid)} color={colors.win} />
        <Col label="Kalan" caption="borç" value={money(c.balance)} color={tone} />
      </View>

      <GrowBar ratio={ratio} color={colors.win} height={6} delay={120 + Math.min(index, 8) * 60} replayKey={replayKey} />

      <View style={styles.cityMeta}>
        <Meta icon="return-down-forward-outline" text={`Devreden ${money(c.opening)}`} />
        <Meta icon="football-outline" text={`${c.matchCount} maç`} />
        <Meta icon="time-outline" text={c.lastPayment ? `Son ödeme ${formatDate(c.lastPayment.date)} · ${money(c.lastPayment.amount)}` : "Ödeme yok"} />
      </View>
    </Touchable>
  );
}

function Col({ label, caption, value, color = colors.textPrimary }: { label: string; caption: string; value: string; color?: string; }) {
  return (
    <View style={styles.col}>
      <Text style={styles.colLabel} numberOfLines={1} {...textScale.badge}>
        {upperTR(label)}
      </Text>
      <Text style={[styles.colValue, { color }]} numberOfLines={1} adjustsFontSizeToFit {...textScale.badge}>
        {value}
      </Text>
      <Text style={styles.colCaption} numberOfLines={1} {...textScale.dense}>
        {caption}
      </Text>
    </View>
  );
}

function Meta({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={styles.meta}>
      <Ionicons name={icon} size={13} color={colors.textTertiary} />
      <Text style={styles.metaText} numberOfLines={1} {...textScale.dense}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: { gap: space.md, padding: space.lg, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  head: { flexDirection: "row", alignItems: "center", gap: space.md },
  title: { ...type.h2, color: colors.textPrimary },
  sub: { ...type.caption, color: colors.textSecondary },
  barText: { marginTop: space.xs },
  stats: { flexDirection: "row", alignItems: "flex-start", paddingVertical: space.md, borderRadius: radius.xl, backgroundColor: colors.surface2 },
  stat: { flex: 1, alignItems: "center", gap: space.xxs, paddingHorizontal: space.xs },
  statValue: { ...type.metricSm },
  statLabel: { ...type.micro, color: colors.textTertiary },
  statCaption: { ...type.caption, color: colors.textTertiary },
  divider: { width: hairline, alignSelf: "stretch", backgroundColor: colors.border },
  top: { gap: space.sm },
  overline: { ...type.overline, color: colors.textTertiary },
  topRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  rank: { ...type.numSmStrong, width: 18, textAlign: "center", color: colors.textTertiary },
  topLine: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm, marginBottom: space.xxs },
  topName: { ...type.h3, color: colors.textPrimary, flexShrink: 1 },
  topValue: { ...type.tableNumStrong, color: colors.danger },

  darkStats: { flexDirection: "row", alignItems: "flex-start", paddingVertical: space.md, borderRadius: radius.xl, backgroundColor: colors.inkTile, borderWidth: hairline, borderColor: colors.inkTileBorder },
  darkDivider: { width: hairline, alignSelf: "stretch", backgroundColor: colors.inkTileBorder },
  darkLabel: { ...type.micro, color: colors.onDarkMuted },
  darkNote: { ...type.caption, color: colors.onDarkMuted },

  city: { gap: space.md, padding: space.lg, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  cityDebt: { borderLeftWidth: 3, borderLeftColor: colors.danger },
  cityHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
  cityName: { ...type.h2, color: colors.textPrimary, flex: 1 },
  cityState: { ...type.caption, color: colors.textSecondary },
  cityStats: { flexDirection: "row", gap: space.sm },
  col: { flex: 1, gap: space.xxs, minWidth: 0 },
  colLabel: { ...type.micro, color: colors.textTertiary },
  colValue: { ...type.metricSm },
  colCaption: { ...type.caption, color: colors.textTertiary },
  cityMeta: { gap: space.xs },
  meta: { flexDirection: "row", alignItems: "center", gap: space.xs },
  metaText: { ...type.caption, color: colors.textSecondary, flexShrink: 1 },
});
