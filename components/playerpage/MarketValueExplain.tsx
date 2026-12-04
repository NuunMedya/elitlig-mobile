/**
 * "NEDEN BU DEĞER?" — piyasa değerinin (TL modeli, "tl-v2") açıklaması.
 * Web: src/components/marketValue/MarketValueExplain.js ile aynı içerik.
 *
 * Tipik oyuncu tabanından başlar; her kriterin (performans, oynanan maç,
 * takım başarısı, lig, yaş, ödüller, disiplin, aktiflik) değere TL olarak ne
 * kattığını / ne düşürdüğünü sırayla gösterir. Etkisi olmayan kriterler tek
 * satırda özetlenir. Açıklama sunucuda üretilir (value_breakdown); istemci
 * hiçbir şeyi yeniden hesaplamaz.
 *
 * `collapsible` açıkken başlık bir düğmedir; dokununca ayrıntı açılır
 * (oyuncu profilinde kart kalabalığını önlemek için).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Touchable } from "@/components/ui";
import {
  FACTOR_LABELS,
  formatTl,
  formatTlChange,
  formatTlCompact,
  type MarketValueExplanation,
} from "@/lib/api/marketValue";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

const NEUTRAL = 0.005;

const FACTOR_ICONS: Record<string, React.ComponentProps<typeof Ionicons>["name"]> = {
  performance: "football-outline",
  reliability: "calendar-outline",
  team: "people-outline",
  league: "layers-outline",
  age: "hourglass-outline",
  awards: "trophy-outline",
  discipline: "shield-half-outline",
  activity: "walk-outline",
};

export interface MarketValueExplainProps {
  explanation: MarketValueExplanation | null | undefined;
  manualValue?: number | null;
  manualNote?: string | null;
  title?: string;
  collapsible?: boolean;
  /** Kart içinde (kenarlıksız) ya da kendi kartıyla. */
  bare?: boolean;
}

export function MarketValueExplain({
  explanation,
  manualValue = null,
  manualNote = null,
  title = "Neden bu değer?",
  collapsible = false,
  bare = false,
}: MarketValueExplainProps) {
  const [open, setOpen] = useState(!collapsible);
  const rows = Array.isArray(explanation?.contributions) ? explanation!.contributions : [];

  const head = (
    <View style={styles.head}>
      <Ionicons name="help-circle-outline" size={18} color={colors.brandAccent} />
      <Text style={styles.title} {...textScale.dense}>
        {title}
      </Text>
      {collapsible ? <Ionicons name={open ? "chevron-up" : "chevron-down"} size={16} color={colors.textTertiary} /> : null}
    </View>
  );

  let body: React.ReactNode;
  if (!explanation || rows.length === 0) {
    body = (
      <Text style={styles.note} {...textScale.long}>
        Bu değerin ayrıntılı açıklaması bir sonraki hesaplamada oluşacak.
      </Text>
    );
  } else {
    const active = rows.filter((r) => r.key !== "rounding" && Math.abs(Number(r.factor) - 1) >= NEUTRAL);
    const neutral = rows.filter((r) => r.key !== "rounding" && Math.abs(Number(r.factor) - 1) < NEUTRAL);
    const rounding = rows.find((r) => r.key === "rounding");
    const max = Math.max(1, ...active.map((r) => Math.abs(Number(r.amount) || 0)));
    const stats = explanation.stats ?? {};
    const facts = [
      stats.matches != null ? `${stats.matches} maç` : null,
      stats.averageRating != null ? `ort. puan ${Number(stats.averageRating).toLocaleString("tr-TR", { maximumFractionDigits: 2 })}` : null,
      stats.goals ? `${stats.goals} gol` : null,
      stats.assists ? `${stats.assists} asist` : null,
      stats.saves ? `${stats.saves} kurtarış` : null,
      stats.mvp ? `${stats.mvp} kez maçın oyuncusu` : null,
    ].filter(Boolean);

    body = (
      <View style={styles.body}>
        <Text style={styles.note} {...textScale.long}>
          Tipik bir oyuncu {formatTlCompact(explanation.base)} ile başlar; aşağıdaki kriterler değeri artırır ya da azaltır.
          {explanation.targetAverage ? ` Aktif oyuncu ortalaması ${formatTlCompact(explanation.targetAverage)} olacak şekilde ayarlanır.` : ""}
        </Text>

        {active.map((row) => {
          const amount = Number(row.amount) || 0;
          const up = amount >= 0;
          const tone = up ? colors.win : colors.loss;
          const label = row.label || FACTOR_LABELS[row.key] || row.key;
          return (
            <View
              key={row.key}
              style={styles.row}
              accessible
              accessibilityLabel={`${label}: ${up ? "artırdı" : "azalttı"} ${formatTl(Math.abs(amount))}${row.note ? `, ${row.note}` : ""}`}
            >
              <View style={[styles.icon, { backgroundColor: up ? colors.winDim : colors.lossDim }]}>
                <Ionicons name={FACTOR_ICONS[row.key] ?? "ellipse-outline"} size={14} color={tone} />
              </View>
              <View style={styles.rowMain}>
                <View style={styles.rowHead}>
                  <Text style={styles.rowLabel} numberOfLines={1} {...textScale.dense}>
                    {label}
                  </Text>
                  <Text style={[styles.rowAmount, { color: tone }]} numberOfLines={1} {...textScale.badge}>
                    {formatTlChange(amount)}
                  </Text>
                </View>
                {row.note ? (
                  <Text style={styles.rowNote} numberOfLines={2} {...textScale.dense}>
                    {row.note}
                    {row.effect ? ` · ${row.effect}` : ""}
                  </Text>
                ) : null}
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${Math.max(4, Math.round((Math.abs(amount) / max) * 100))}%`, backgroundColor: tone }]} />
                </View>
              </View>
            </View>
          );
        })}

        {neutral.length ? (
          <Text style={styles.caption} {...textScale.dense}>
            Etkisiz: {neutral.map((r) => `${r.label}${r.note ? ` (${r.note})` : ""}`).join(" · ")}
          </Text>
        ) : null}

        <View style={styles.total}>
          <Text style={styles.totalLabel} {...textScale.dense}>
            Formül değeri
          </Text>
          <Text style={styles.totalValue} numberOfLines={1} {...textScale.badge}>
            {formatTl(explanation.formulaValue)}
          </Text>
        </View>
        {rounding && Math.abs(Number(rounding.amount) || 0) >= 1 ? (
          <Text style={styles.caption} {...textScale.dense}>
            {rounding.label}: {formatTlChange(rounding.amount)}
            {rounding.note ? ` — ${rounding.note}` : ""}.
          </Text>
        ) : null}
        {manualValue != null ? (
          <Text style={styles.manual} {...textScale.long}>
            Yönetici değeri {formatTl(manualValue)} olarak düzeltti{manualNote ? `: “${manualNote}”` : "."}
          </Text>
        ) : null}
        {facts.length ? (
          <Text style={styles.caption} {...textScale.dense}>
            Hesaba giren: {facts.join(" · ")}
          </Text>
        ) : null}
      </View>
    );
  }

  return (
    <View style={bare ? styles.bare : styles.card}>
      {collapsible ? (
        <Touchable
          onPress={() => setOpen((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityHint="Değeri oluşturan kriterleri gösterir"
          style={styles.toggle}
        >
          {head}
        </Touchable>
      ) : (
        head
      )}
      {open ? body : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.surface1,
    borderWidth: hairline,
    borderColor: colors.border,
  },
  bare: { gap: space.md },
  toggle: { minHeight: 44, justifyContent: "center" },
  head: { flexDirection: "row", alignItems: "center", gap: space.sm },
  title: { ...type.h4, color: colors.textPrimary, flex: 1 },
  body: { gap: space.md },
  note: { ...type.bodySm, color: colors.textSecondary },
  row: { flexDirection: "row", gap: space.md, alignItems: "flex-start" },
  icon: { width: 28, height: 28, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  rowMain: { flex: 1, minWidth: 0, gap: 2 },
  rowHead: { flexDirection: "row", alignItems: "baseline", gap: space.sm },
  rowLabel: { ...type.label, color: colors.textPrimary, flex: 1 },
  rowAmount: { ...type.numSmStrong },
  rowNote: { ...type.caption, color: colors.textTertiary },
  track: { height: 4, borderRadius: radius.pill, backgroundColor: colors.surface2, overflow: "hidden", marginTop: 2 },
  fill: { height: 4, borderRadius: radius.pill },
  caption: { ...type.caption, color: colors.textTertiary },
  total: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: space.sm,
    borderTopWidth: hairline,
    borderTopColor: colors.separator,
  },
  totalLabel: { ...type.label, color: colors.textSecondary },
  totalValue: { ...type.scoreSm, color: colors.textPrimary },
  manual: { ...type.bodySm, color: colors.warn },
});
