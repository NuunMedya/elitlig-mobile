/**
 * ÇAĞRI MERKEZİ → ÇALIŞMA ALANIM — web'deki yapboz ekranının telefon hâli
 * (web: editor_pages/venues/Workspace.js, düzen /admin/plan-list/layout).
 *
 * Webdeki sürükle-bırak ızgara telefonda okunmaz; bu yüzden kişinin sunucuda
 * kayıtlı düzeni AYNI SIRAYLA kısayol kartları olarak gelir: her bileşen
 * (Program, Görüşmeler, Takımlar, Kayıtlar, Kimi arayalım, Yapılacaklar, Notlar,
 * Rehber...) telefondaki karşılığına tek dokunuşla açılır. Düzeni değiştirmek
 * (ekle / çıkar / sırala) web'den yapılır ve buraya yansır.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { ScrollView, StyleSheet, Text, View, type ScrollViewProps } from "react-native";

import { EmptyState, ErrorState, SkeletonCard, Touchable, useRefresh } from "@/components/ui";
import { callCenterExtraKeys, getPlanLayout, type LayoutWidget } from "@/lib/api/admin/callCenter";
import { colors, hairline, layout, radius, space, textScale, type } from "@/theme";

export type WorkspaceTarget = { tab: "gorusmeler" | "talepler" | "takimlar" | "sahalar" | "kayitlar" } | { route: string };

interface WidgetMeta {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  desc: string;
  target: WorkspaceTarget;
}

const WIDGETS: Record<string, WidgetMeta> = {
  program: { label: "Program", icon: "calendar-outline", desc: "Sahaların haftalık saat panosu.", target: { tab: "sahalar" } },
  list: { label: "Görüşmeler", icon: "chatbubbles-outline", desc: "Talepler, havuz adayları, geri aramalar ve notlar.", target: { tab: "gorusmeler" } },
  inbox: { label: "Talepler", icon: "mail-unread-outline", desc: "Maç alma talepleri; toplu onay / ret.", target: { tab: "talepler" } },
  teams: { label: "Takımlar", icon: "people-outline", desc: "Hazır takım listeleri: yeni kayıtlar, son görüşülenler…", target: { tab: "takimlar" } },
  log: { label: "Kayıtlar", icon: "time-outline", desc: "Kart hareketleri ve görüşmeler zaman çizelgesi.", target: { tab: "kayitlar" } },
  suggestions: { label: "Kimi arayalım", icon: "bulb-outline", desc: "Sistem önerileri: rakip bekleyenler, boş saatler.", target: { tab: "talepler" } },
  teamcard: { label: "Takımı ara / mesaj", icon: "headset-outline", desc: "Takım seç, ara ya da WhatsApp'tan yaz.", target: { tab: "takimlar" } },
  templates: { label: "Mesaj şablonları", icon: "chatbox-ellipses-outline", desc: "Hazır mesajlar; Rehber'den gönderilir.", target: { route: "/yonetim/araclar/rehber" } },
  timer: { label: "Arama zamanlayıcı", icon: "stopwatch-outline", desc: "Odak sayacı ile görüşme süresini ölç.", target: { route: "/yonetim/araclar/odak-sayaci" } },
  todos: { label: "Yapılacaklar", icon: "checkbox-outline", desc: "Görevler ve geri aramalar; gecikenler önde.", target: { route: "/yonetim/gorev-panosu" } },
  notes: { label: "Notlar", icon: "document-text-outline", desc: "Hızlı notlar ve not defteri.", target: { route: "/yonetim/araclar/not-defteri" } },
  sticky: { label: "Not kağıdı", icon: "pin-outline", desc: "Yapışkan notlar not defterinde durur.", target: { route: "/yonetim/araclar/not-defteri" } },
  noteboard: { label: "Not panosu", icon: "grid-outline", desc: "Bütün notların panosu.", target: { route: "/yonetim/araclar/not-defteri" } },
  contacts: { label: "Rehber", icon: "book-outline", desc: "Kişi ve takım ara; tek dokunuşla ara ya da yaz.", target: { route: "/yonetim/araclar/rehber" } },
  teamnew: { label: "Yeni takım", icon: "add-circle-outline", desc: "Takım yönetiminden yeni takım ekle.", target: { route: "/yonetim/takimlar" } },
  teamedit: { label: "Takım güncelle", icon: "create-outline", desc: "Takım adı ve aktiflik.", target: { route: "/yonetim/takimlar" } },
  teammerge: { label: "Takım birleştir", icon: "git-merge-outline", desc: "Aynı takımın iki kaydını birleştir.", target: { route: "/yonetim/takim-birlestirme" } },
  playeredit: { label: "Oyuncu güncelle", icon: "person-outline", desc: "Oyuncu ara ve düzenle.", target: { route: "/yonetim/oyuncular" } },
  playermerge: { label: "Oyuncu birleştir", icon: "people-circle-outline", desc: "Çift oyuncu kaydını birleştir.", target: { route: "/yonetim/oyuncu-birlestirme" } },
};

/** Düzen hiç kaydedilmemişse web'in açılış düzeni. */
const DEFAULT_ORDER = ["list", "suggestions", "program", "teams", "log", "todos", "contacts"];

const widgetsOf = (data: Awaited<ReturnType<typeof getPlanLayout>> | undefined): LayoutWidget[] => {
  const raw = data?.layout;
  if (!raw) return [];
  return Array.isArray(raw) ? raw : raw.widgets ?? [];
};

export function WorkspaceTab({
  enabled,
  onOpen,
  scrollProps,
}: {
  enabled: boolean;
  onOpen: (target: WorkspaceTarget) => void;
  scrollProps?: Pick<ScrollViewProps, "onScroll" | "scrollEventThrottle">;
}) {
  const query = useQuery({
    queryKey: callCenterExtraKeys.layout(),
    queryFn: getPlanLayout,
    enabled,
    staleTime: 60_000,
    retry: false,
  });
  const refresh = useRefresh(query.refetch, { refreshing: query.isRefetching });

  const cards = useMemo(() => {
    const saved = widgetsOf(query.data);
    const types = saved.length ? saved.map((w) => w.type) : DEFAULT_ORDER;
    const counts = new Map<string, number>();
    types.forEach((t) => counts.set(t, (counts.get(t) ?? 0) + 1));
    return Array.from(new Set(types))
      .filter((t) => WIDGETS[t])
      .map((t) => ({ type: t, meta: WIDGETS[t], count: counts.get(t) ?? 1 }));
  }, [query.data]);

  if (query.isLoading) {
    return (
      <View style={styles.skeleton}>
        <SkeletonCard lines={2} />
        <SkeletonCard lines={2} />
      </View>
    );
  }
  if (query.isError && !query.data) return <ErrorState error={query.error} onRetry={query.refetch} />;

  return (
    <ScrollView {...scrollProps} contentContainerStyle={styles.list} refreshControl={refresh.control}>
      <Text style={styles.intro} {...textScale.long}>
        Kendi çalışma alanın: web'de seçtiğin bileşenler aynı sırayla kısayol olarak durur. Düzeni web'den düzenlersin.
      </Text>
      {cards.length === 0 ? (
        <EmptyState variant="inline" icon="apps-outline" title="Düzenin boş" body="Web'deki Çalışma alanım ekranından bileşen ekleyin." />
      ) : (
        cards.map(({ type: key, meta, count }) => (
          <Touchable key={key} feedback="card" haptic="light" onPress={() => onOpen(meta.target)} accessibilityRole="button" accessibilityLabel={`${meta.label}. ${meta.desc}`} style={styles.card}>
            <View style={styles.iconWrap}>
              <Ionicons name={meta.icon} size={22} color={colors.brandAccent} />
            </View>
            <View style={styles.body}>
              <Text style={styles.title} {...textScale.dense}>
                {meta.label}
                {count > 1 ? ` · ${count}` : ""}
              </Text>
              <Text style={styles.desc} numberOfLines={2} {...textScale.dense}>
                {meta.desc}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
          </Touchable>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  skeleton: { paddingHorizontal: layout.screenPadding, paddingTop: space.sm, gap: space.sm },
  list: { paddingHorizontal: layout.screenPadding, paddingTop: space.sm, paddingBottom: space.giant * 2, gap: space.sm },
  intro: { ...type.caption, color: colors.textTertiary, marginBottom: space.xs },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: 64,
    padding: space.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surface1,
    borderWidth: hairline,
    borderColor: colors.glassLine,
  },
  iconWrap: { width: 44, height: 44, borderRadius: radius.lg, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  body: { flex: 1, minWidth: 0, gap: space.xxs },
  title: { ...type.label, color: colors.textPrimary },
  desc: { ...type.caption, color: colors.textSecondary },
});
