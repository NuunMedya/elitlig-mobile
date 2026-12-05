/**
 * ARAÇ KARTI — Araçlar merkezinin ızgarasındaki her aracın kartı.
 *
 * Sol üstte aracın renkli simge pulu, sağ üstte uyarı sayacı (gecikmiş iş,
 * vadesi geçen ödeme…) ya da ok; altında aracın CANLI rakamı (sayarak gelir:
 * "12 açık iş", "4.250 ₺ bu ay net") ve tek satırlık bağlam. Veri gelene
 * kadar rakamın yerinde iskelet durur. Kartlar `Pop` ile kademeli belirir.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { appTone, Pop } from "@/components/admin/home/AppTiles";
import { CountFormatted, CountNumber } from "@/components/admin/tools/charts/CountText";
import { IconTile, Skeleton, Touchable } from "@/components/ui";
import { formatMoney } from "@/lib/admin/format";
import type { ToolApp } from "@/lib/admin/toolApps";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

export interface ToolLive {
  /** Büyük rakam: adet, tutar (₺) ya da kısa metin; yoksa yalnız tanım gösterilir. */
  figure?: { n: number } | { money: number } | { text: string };
  /** Rakamın yanındaki/altındaki bağlam ("açık iş · 3 bugün"). */
  caption: string;
  /** Uyarı sayısı (0 ya da yok: görünmez). */
  alert?: number;
  /** Veri yükleniyor: rakam yerinde iskelet. */
  loading?: boolean;
}

export function ToolCard({ app, live, index, onPress }: { app: ToolApp; live: ToolLive; index: number; onPress: () => void }) {
  const figure = live.figure;
  const alert = live.alert ?? 0;
  return (
    <Pop index={index} style={styles.cell}>
      <Touchable
        feedback="card"
        haptic="light"
        onPress={onPress}
        style={styles.card}
        accessibilityRole="button"
        accessibilityLabel={[app.shortTitle, figure ? figureLabel(figure) : null, live.caption, alert ? `${alert} uyarı` : null].filter(Boolean).join(". ")}
      >
        <View style={styles.head}>
          <IconTile icon={app.icon} tone={appTone(app.key)} size={40} />
          {alert > 0 ? (
            <View style={styles.alert}>
              <Text style={styles.alertText} {...textScale.badge}>
                {alert > 99 ? "99+" : alert}
              </Text>
            </View>
          ) : (
            <Ionicons name="arrow-forward" size={15} color={colors.textTertiary} />
          )}
        </View>
        <Text style={styles.title} numberOfLines={1} {...textScale.dense}>
          {app.shortTitle}
        </Text>
        {live.loading ? (
          <Skeleton height={26} width="55%" radius="sm" />
        ) : figure ? (
          "n" in figure ? (
            <CountNumber value={figure.n} style={styles.figure} />
          ) : "money" in figure ? (
            <CountFormatted value={figure.money} format={(v) => formatMoney(v)} style={[styles.figure, figure.money < 0 ? styles.negative : null]} />
          ) : (
            <Text style={styles.figure} numberOfLines={1} adjustsFontSizeToFit {...textScale.badge}>
              {figure.text}
            </Text>
          )
        ) : null}
        <Text style={[styles.caption, alert > 0 ? styles.captionAlert : null]} numberOfLines={2} {...textScale.dense}>
          {live.caption}
        </Text>
      </Touchable>
    </Pop>
  );
}

const figureLabel = (f: NonNullable<ToolLive["figure"]>) => ("n" in f ? String(f.n) : "money" in f ? formatMoney(f.money) : f.text);

const styles = StyleSheet.create({
  cell: { flexBasis: "47%", flexGrow: 1 },
  card: { flex: 1, minHeight: 148, gap: space.xs, padding: space.md, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: space.xxs },
  alert: { minWidth: 24, height: 24, paddingHorizontal: space.xs, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.danger },
  alertText: { ...type.nano, color: colors.onDark },
  title: { ...type.label, color: colors.textSecondary },
  figure: { ...type.metric, color: colors.textPrimary },
  negative: { color: colors.danger },
  caption: { ...type.caption, color: colors.textTertiary },
  captionAlert: { color: colors.danger },
});
