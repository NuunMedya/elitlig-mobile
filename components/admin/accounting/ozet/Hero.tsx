/**
 * ÖZET KAHRAMANI — koyu sahne: toplam bakiye (dönen rakam), dönem seçici,
 * dönemin gelir · gider · net tutarı (sayarak gelir) ve önceki döneme göre değişim.
 * Altında gelir/gider oranı çubuğu soldan dolar. Dönem değişince rakamlar ve çubuk yeniden canlanır.
 */

import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { Delta, STAGE_TONE, ToolStage } from "@/components/admin/tools/ToolKit";
import { CountMoney } from "@/components/admin/accounting/charts/CountText";
import { Skeleton, Touchable } from "@/components/ui";
import { money } from "@/lib/api/admin/accounting";
import { colors, hairline, radius, space, textScale, type, upperTR } from "@/theme";

export type HeroPeriod = { key: string; label: string };

export function Hero({
  total,
  accountCount,
  periods,
  period,
  onPeriod,
  summary,
  deltaPct,
  periodCaption,
}: {
  total: number;
  accountCount: number;
  periods: HeroPeriod[];
  period: string;
  onPeriod: (key: string) => void;
  summary: { income: number; expense: number; net: number } | undefined;
  deltaPct: number | null;
  periodCaption: string;
}) {
  const sum = summary ? summary.income + summary.expense : 0;
  const incomeShare = sum > 0 && summary ? summary.income / sum : 0.5;
  return (
    <ToolStage
      icon="wallet"
      tone="mint"
      overline="Toplam bakiye"
      value={money(total)}
      valueTone={total < 0 ? "danger" : undefined}
      caption={`${accountCount} hesap`}
      chips={
        <View style={styles.periodRow} accessibilityRole="tablist">
          {periods.map((p) => (
            <Touchable
              key={p.key}
              feedback="chip"
              haptic="selection"
              onPress={() => onPeriod(p.key)}
              hitSlop={space.sm}
              style={[styles.period, period === p.key ? styles.periodOn : null]}
              accessibilityRole="tab"
              accessibilityState={{ selected: period === p.key }}
              accessibilityLabel={p.label}
            >
              <Text style={[styles.periodText, period === p.key ? styles.periodTextOn : null]} {...textScale.badge}>
                {p.label}
              </Text>
            </Touchable>
          ))}
        </View>
      }
    >
      {summary ? (
        <View style={styles.block}>
          <View style={styles.stats}>
            <Stat label="Gelir" value={summary.income} color={STAGE_TONE.win} replayKey={period} />
            <View style={styles.divider} />
            <Stat label="Gider" value={summary.expense} color={STAGE_TONE.danger} replayKey={period} />
            <View style={styles.divider} />
            <Stat label={summary.net >= 0 ? "Net kâr" : "Net zarar"} value={summary.net} color={summary.net >= 0 ? STAGE_TONE.win : STAGE_TONE.danger} replayKey={period} />
          </View>
          <Split share={incomeShare} replayKey={period} />
          <View style={styles.netLine}>
            {deltaPct != null ? <Delta onDark value={deltaPct} text={`%${Math.abs(Math.round(deltaPct))}`} /> : null}
            <Text style={styles.netText} numberOfLines={1} {...textScale.dense}>
              {deltaPct != null ? `önceki döneme göre · net ${periodCaption}` : `Net sonuç · ${periodCaption}`}
            </Text>
          </View>
        </View>
      ) : (
        <Skeleton height={86} radius="md" />
      )}
    </ToolStage>
  );
}

function Stat({ label, value, color, replayKey }: { label: string; value: number; color: string; replayKey: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${money(value)}`}>
      <CountMoney key={replayKey} value={value} style={[styles.statValue, { color }]} />
      <Text style={styles.statLabel} numberOfLines={1} {...textScale.badge}>
        {upperTR(label)}
      </Text>
    </View>
  );
}

/** Gelir (yeşil) ve gider (kırmızı) payı: tek çubuk, soldan açılır. */
function Split({ share, replayKey }: { share: number; replayKey: string }) {
  const [p, setP] = React.useState(0);
  React.useEffect(() => {
    let raf = 0;
    const began = Date.now() + 150;
    setP(0);
    const step = () => {
      const x = Math.min(1, Math.max(0, (Date.now() - began) / 900));
      setP(1 - (1 - x) ** 3);
      if (x < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [replayKey, share]);
  return (
    <View style={styles.splitTrack}>
      <View style={[styles.splitFill, { width: `${p * 100}%` }]}>
        <View style={{ flex: share, backgroundColor: STAGE_TONE.win, borderRadius: radius.pill }} />
        <View style={{ flex: 1 - share, backgroundColor: STAGE_TONE.danger, borderRadius: radius.pill }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  periodRow: { flexDirection: "row", gap: space.xs },
  period: {
    minHeight: 32,
    justifyContent: "center",
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: colors.inkPill,
    borderWidth: hairline,
    borderColor: colors.inkPillBorder,
  },
  periodOn: { backgroundColor: colors.onDark, borderColor: colors.onDark },
  periodText: { ...type.labelXs, color: colors.onDarkMuted },
  periodTextOn: { color: colors.inkBlock },
  block: { gap: space.md },
  stats: { flexDirection: "row", alignItems: "center", paddingVertical: space.md, borderRadius: radius.xl, backgroundColor: colors.inkTile, borderWidth: hairline, borderColor: colors.inkTileBorder },
  stat: { flex: 1, alignItems: "center", gap: space.xxs, paddingHorizontal: space.xs },
  statValue: { ...type.metricSm },
  statLabel: { ...type.micro, color: colors.onDarkMuted },
  divider: { width: hairline, alignSelf: "stretch", backgroundColor: colors.inkTileBorder },
  splitTrack: { height: 8, borderRadius: radius.pill, backgroundColor: colors.inkPill, overflow: "hidden" },
  splitFill: { flexDirection: "row", height: 8, gap: 3 },
  netLine: { flexDirection: "row", alignItems: "center", gap: space.sm },
  netText: { ...type.caption, color: colors.onDarkMuted, flex: 1 },
});
