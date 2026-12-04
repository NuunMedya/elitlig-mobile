/**
 * RAPOR MERKEZİ (web /yonetim/raporlar — ReportsHub)
 *
 * Tüm raporların tek kapısı. Kartlar kullanıcının yetkisine göre süzülür;
 * hiçbiri görünmüyorsa boş durum gösterilir. Kapı yetkisi web ile aynı:
 * analytics.view, activity_logs.view veya career.view (admin her zaman).
 */

import { useRouter, type Href } from "expo-router";
import React, { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { Ionicons } from "@expo/vector-icons";

import { AdminScreen, RecordCard } from "@/components/admin";
import { EmptyState } from "@/components/ui";
import { hasAnyPermission, hasRole } from "@/lib/admin/access";
import { useAuth } from "@/providers/AuthProvider";
import { colors, space, textScale, type } from "@/theme";

interface Card {
  route: string;
  title: string;
  hint: string;
  icon: keyof typeof Ionicons.glyphMap;
  section: "usage" | "audit" | "game";
  permission?: string[];
  roles?: string[];
}

const SECTIONS: { key: Card["section"]; title: string }[] = [
  { key: "usage", title: "Kullanım ve trafik" },
  { key: "audit", title: "Kayıt ve denetim" },
  { key: "game", title: "Oyun ve ekonomi" },
];

const CARDS: Card[] = [
  { route: "/yonetim/panel-hareketleri", title: "Panel hareketleri", hint: "Kim panelde hangi sayfayı gezdi, ne kadar kaldı, ne yaptı?", icon: "trending-up-outline", section: "usage", roles: ["admin"] },
  { route: "/yonetim/ziyaretci-analizi", title: "Ziyaretçi analizi", hint: "Siteye kaç kişi geldi, hangi sayfalar okundu, nereden gelindi?", icon: "people-outline", section: "usage", permission: ["analytics.view"] },
  { route: "/yonetim/uygulama-analizi", title: "Uygulama analizi", hint: "Mobil uygulamada ne kadar zaman geçiriliyor, hangi ekranlar açılıyor?", icon: "phone-portrait-outline", section: "usage", permission: ["analytics.view"] },
  { route: "/yonetim/wrapped-analizi", title: "Yılın Özeti analizi", hint: "Yılın Özeti'ni kaç kişi gördü, sonuna kadar izledi ve paylaştı?", icon: "sparkles-outline", section: "usage", permission: ["analytics.view"] },
  { route: "/yonetim/islem-kayitlari", title: "İşlem kayıtları", hint: "Kim, ne zaman, neyi ekledi, değiştirdi ya da sildi?", icon: "document-text-outline", section: "audit", permission: ["activity_logs.view"] },
  { route: "/yonetim/gorev-raporu", title: "Görev ve XP raporu", hint: "Üyeler hangi görevleri tamamladı, ne kadar XP kazandı?", icon: "trophy-outline", section: "game", permission: ["career.view"] },
  { route: "/yonetim/elit-lira", title: "Elit Lira raporları", hint: "Kampanya kazananları, ekonomi, akademi ve şüpheli hareketler.", icon: "cash-outline", section: "game", permission: ["career.view"] },
];

export default function ReportsHubScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const visible = useMemo(
    () => CARDS.filter((c) => (c.roles ? hasRole(user, c.roles) : hasAnyPermission(user, c.permission))),
    [user],
  );

  return (
    <AdminScreen
      title="Rapor merkezi"
      subtitle="Kullanım, denetim ve oyun raporları"
      permission={["analytics.view", "activity_logs.view", "career.view"]}
    >
      {visible.length === 0 ? (
        <EmptyState icon="bar-chart-outline" title="Görebileceğiniz bir rapor yok" body="Rapor yetkisi için yöneticinizle görüşün." />
      ) : (
        SECTIONS.map((s) => {
          const items = visible.filter((c) => c.section === s.key);
          if (!items.length) return null;
          return (
            <View key={s.key} style={styles.group}>
              <Text style={styles.heading} {...textScale.dense}>{s.title}</Text>
              {items.map((c) => (
                <RecordCard key={c.route} title={c.title} subtitle={c.hint} icon={c.icon} onPress={() => router.push(c.route as Href)} />
              ))}
            </View>
          );
        })
      )}
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.sm },
  heading: { ...type.labelXs, color: colors.textTertiary },
});
