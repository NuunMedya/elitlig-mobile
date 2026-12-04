/**
 * MUHASEBE MENÜSÜ — alt çubuktaki "Menü" düğmesinin açtığı sayfa.
 *
 * Web Muhasebe'nin bütün bölümleri tek dokunuşla burada: büyük, simgeli kartlar
 * (yetkiye göre; Türkiye geneli yalnız rolü olana, Maç muhasebesi yalnız
 * accounting.* yetkisi olana görünür) ve altında web başlığındaki "…" menüsünün
 * karşılığı hızlı işlemler (Virman yap, Dışa aktar).
 * Alt çubukta zaten sekme olan bölümler de burada durur; menü eksiksiz bir dizindir.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";

import { BottomSheet, IconTile, Touchable, type IconTileTone } from "@/components/ui";
import { hasAnyPermission } from "@/lib/admin/access";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { visibleSections } from "@/lib/api/admin/accounting";
import { useAuth } from "@/providers/AuthProvider";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

const APP = TOOL_APPS.muhasebe;
export const MUHASEBE_HOME = "/yonetim/araclar/muhasebe";

type IconName = keyof typeof Ionicons.glyphMap;

export type MenuKey = "turkiye" | "mac" | "hesaplar" | "hareketler" | "duzenli" | "butce" | "projeler" | "raporlar";

export interface MenuEntry {
  key: MenuKey;
  label: string;
  hint: string;
  icon: IconName;
  tone: IconTileTone;
  route: string;
}

/** Yetkiye göre görünen bütün bölümler (sıra: en önemlisi önce). */
export function useMuhasebeEntries(): { entries: MenuEntry[]; hasMac: boolean; hasTr: boolean } {
  const auth = useAuth();
  return useMemo(() => {
    const sections = visibleSections(auth.user, (perms) => hasAnyPermission(auth.user, perms));
    const hasMac = sections.some((s) => s.key === "mac");
    const hasTr = sections.some((s) => s.key === "turkiye");
    const entries: MenuEntry[] = [];
    if (hasTr) entries.push({ key: "turkiye", label: "Türkiye geneli", hint: "İllerin ödemesi gereken, ödediği ve kalan borcu", icon: "earth", tone: "gold", route: `${MUHASEBE_HOME}/turkiye` });
    if (hasMac) entries.push({ key: "mac", label: "Maç muhasebesi", hint: "İl defteri: maç geliri, takım ve personel", icon: "football", tone: "mint", route: `${MUHASEBE_HOME}/mac` });
    entries.push(
      { key: "hesaplar", label: "Hesaplar ve virman", hint: "Kasa, banka, kart bakiyeleri ve aktarma", icon: "wallet", tone: "cyan", route: `${MUHASEBE_HOME}/hesaplar` },
      { key: "hareketler", label: "Hareketler", hint: "Ön muhasebe: gelir-gider defteri", icon: "receipt", tone: "violet", route: `${MUHASEBE_HOME}/on-muhasebe` },
      { key: "duzenli", label: "Düzenli ödemeler", hint: "Fatura, kira, maaş; tek dokunuşla öde", icon: "repeat", tone: "pink", route: `${MUHASEBE_HOME}/duzenli` },
      { key: "butce", label: "Bütçe", hint: "Kategori başına aylık limit ve harcama", icon: "speedometer", tone: "gold", route: `${MUHASEBE_HOME}/butce` },
      { key: "projeler", label: "Proje maliyetleri", hint: "Planlanan, gerçekleşen ve fark", icon: "git-network", tone: "signature", route: `${MUHASEBE_HOME}/projeler` },
      { key: "raporlar", label: "Raporlar", hint: "Kategori, cari ve dönem raporları", icon: "bar-chart", tone: "red", route: `${MUHASEBE_HOME}/raporlar` }
    );
    return { entries, hasMac, hasTr };
  }, [auth.user]);
}

export function MuhasebeMenu({
  visible,
  onClose,
  entries,
  activeKey,
  onOpen,
  onTransfer,
  onExport,
}: {
  visible: boolean;
  onClose: () => void;
  entries: MenuEntry[];
  activeKey: MenuKey | null;
  onOpen: (entry: MenuEntry) => void;
  onTransfer: () => void;
  onExport: () => void;
}) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Muhasebe menüsü" snap="full">
      <View style={styles.grid}>
        {entries.map((entry) => {
          const on = entry.key === activeKey;
          return (
            <Touchable
              key={entry.key}
              feedback="card"
              haptic="light"
              onPress={() => onOpen(entry)}
              style={[styles.card, on ? { borderColor: APP.accent, backgroundColor: APP.accentSoft } : null]}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${entry.label}. ${entry.hint}`}
            >
              <IconTile icon={entry.icon} tone={entry.tone} size={44} />
              <Text style={styles.title} numberOfLines={2} {...textScale.dense}>
                {entry.label}
              </Text>
              <Text style={styles.hint} numberOfLines={2} {...textScale.dense}>
                {entry.hint}
              </Text>
            </Touchable>
          );
        })}
      </View>

      <Text style={styles.overline} {...textScale.badge}>
        HIZLI İŞLEMLER
      </Text>
      <View style={styles.actions}>
        <Action icon="swap-horizontal" label="Virman yap" hint="Hesaplar arası aktarma" onPress={onTransfer} />
        <Action icon="share-outline" label="Dışa aktar" hint="Hareketler, düzenli ödemeler, projeler, iller (CSV)" onPress={onExport} />
      </View>
    </BottomSheet>
  );
}

function Action({ icon, label, hint, onPress }: { icon: IconName; label: string; hint: string; onPress: () => void }) {
  return (
    <Touchable feedback="row" haptic="light" onPress={onPress} style={styles.action} accessibilityRole="button" accessibilityLabel={`${label}. ${hint}`}>
      <View style={styles.actionIcon}>
        <Ionicons name={icon} size={20} color={APP.accent} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.actionTitle} {...textScale.dense}>
          {label}
        </Text>
        <Text style={styles.hint} numberOfLines={2} {...textScale.dense}>
          {hint}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
    </Touchable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  card: {
    width: "48%",
    flexGrow: 1,
    minHeight: 132,
    gap: space.xs,
    padding: space.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surface1,
    borderWidth: hairline,
    borderColor: colors.border,
  },
  title: { ...type.h3, color: colors.textPrimary, marginTop: space.xs },
  hint: { ...type.caption, color: colors.textSecondary },
  overline: { ...type.overline, color: colors.textTertiary, marginTop: space.lg, marginBottom: space.sm },
  actions: { gap: space.sm, paddingBottom: space.lg },
  action: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surface1,
    borderWidth: hairline,
    borderColor: colors.border,
  },
  actionIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: APP.accentSoft },
  actionTitle: { ...type.h3, color: colors.textPrimary },
});
