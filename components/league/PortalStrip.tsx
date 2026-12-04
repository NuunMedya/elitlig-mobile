/**
 * LİG SAYFASI KAPISI — Ligler sekmesinde, lig seçicinin altındaki şerit.
 *
 * Sitede özel lig sayfaları (Junior Cup vb.) kendi adreslerinde yaşar; uygulamada
 * karşılığı `/portal/[slug]`. Şerit etkin sayfaları `/api/league-portals`
 * ucundan okur; uç boş dönerse ya da hata verirse HİÇBİR ŞEY çizilmez (Ligler
 * sekmesi eskisi gibi kalır). Her sayfa 44px yüksekliğinde bir hap olarak yatay
 * kayar.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React from "react";
import { ScrollView, StyleSheet, Text } from "react-native";
import { Avatar, Touchable } from "@/components/ui";
import { getLeaguePortals, PORTALS_QUERY_KEY } from "@/lib/api/portals";
import { mediaUrl } from "@/lib/format";
import { colors, fonts, hairline, layout, radius, space, type } from "@/theme";

export function PortalStrip() {
  const router = useRouter();
  const query = useQuery({ queryKey: PORTALS_QUERY_KEY, queryFn: getLeaguePortals, staleTime: 5 * 60_000, retry: false });
  const portals = (query.data ?? []).filter((portal) => portal.active !== false);
  if (portals.length === 0) return null;

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {portals.map((portal) => (
        <Touchable
          key={portal.id}
          feedback="card"
          style={styles.pill}
          onPress={() => router.push({ pathname: "/portal/[slug]", params: { slug: portal.slug } })}
          accessibilityRole="button"
          accessibilityLabel={`${portal.name} lig sayfasını aç`}
        >
          <Avatar name={portal.shortName || portal.name} image={mediaUrl(portal.logoUrl)} size={28} />
          <Text style={styles.label} numberOfLines={1}>
            {portal.name}
          </Text>
          <Ionicons name="chevron-forward" size={14} color={colors.textTertiary} />
        </Touchable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: layout.screenPadding, paddingBottom: space.xs, gap: space.sm },
  pill: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: space.s,
    paddingHorizontal: space.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surface1,
    borderWidth: hairline,
    borderColor: colors.border,
  },
  label: { ...type.h3, fontFamily: fonts.semibold, color: colors.textPrimary, maxWidth: 200 },
});
