/**
 * HESAPLAR — alt çubuğun dördüncü sekmesi (web Muhasebe → Hesaplar).
 *
 * Kişisel, il, Türkiye geneli ve ortak/proje kasa-banka hesapları, düzgün bir kart listesi:
 *   · Üstte koyu sahne: toplam varlık (dönen rakam) + hesapların payını gösteren renkli,
 *     soldan dolan dağılım çubuğu. Kapsam anahtarı yalnız birden çok kapsam görülebiliyorsa çıkar.
 *   · Her hesap bir kart: sayarak gelen bakiye, eğilim çizgisi (ekstreden), toplam içindeki pay.
 *   · Karta dokunmak hesap ayrıntısını açar (bakiye çizgisi, Gelir/Gider/Virman, hareketler, ekstre,
 *     hesap ayarları).
 * "Hesap aç" yalnız bir kapsamda `manage` erişimi olanlara görünür.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { AdminScreen } from "@/components/admin";
import { useAccountSettings } from "@/components/admin/accounting/AccountSettings";
import { GrowBar } from "@/components/admin/accounting/charts/MiniTrend";
import { AccountCard, accountTint } from "@/components/admin/accounting/ozet/AccountCard";
import { Note } from "@/components/admin/accounting/parts";
import { PillTabs } from "@/components/admin/accounting/shell/PillTabs";
import { ToolStage } from "@/components/admin/tools/ToolKit";
import { EmptyState, Reveal, Skeleton, SkeletonCard, Touchable } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { SCOPES, SCOPE_LABEL, listAccounts, money, type AccountScope, type FinanceAccount } from "@/lib/api/admin/accounting";
import { colors, radius, space, textScale, type } from "@/theme";

const APP = TOOL_APPS.muhasebe;
const KEY = ["admin", "finance"] as const;

export default function AccountsScreen() {
  const router = useRouter();
  const [scope, setScope] = useState<"all" | AccountScope>("all");

  const query = useQuery({ queryKey: [...KEY, "accounts"], queryFn: () => listAccounts() });
  const data = query.data;
  const accounts = useMemo(() => (data?.items || []).filter((a) => !a.archived), [data]);
  const scopes = SCOPES.filter((s) => data?.access?.[s]?.view || accounts.some((a) => a.scope === s));
  const canCreate = SCOPES.some((s) => data?.access?.[s]?.manage);
  const shown = useMemo(() => accounts.filter((a) => scope === "all" || a.scope === scope), [accounts, scope]);
  const settings = useAccountSettings(data);

  const total = shown.reduce((n, a) => n + a.balance, 0);
  const positive = shown.reduce((n, a) => n + Math.max(0, a.balance), 0);
  const loadError = query.error ? errorText(query.error) : null;
  const replayKey = scope;

  return (
    <AdminScreen
      app="muhasebe"
      title="Hesaplar"
      subtitle={data ? `${accounts.length} hesap` : "Kasa · banka · kart"}
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
      actions={canCreate ? [{ icon: "add", accessibilityLabel: "Hesap aç", onPress: settings.openNew }] : undefined}
    >
      {query.isLoading ? (
        <>
          <Skeleton height={150} radius="xl" />
          <SkeletonCard />
          <SkeletonCard />
        </>
      ) : loadError ? (
        <Note tone="danger" icon="alert-circle-outline" text={loadError} action={{ label: "Tekrar dene", onPress: () => void query.refetch() }} />
      ) : !accounts.length ? (
        <EmptyState
          icon="business-outline"
          title="Henüz hesap yok"
          body="Kasa, banka ya da kart hesabı açın. Hesabı bir ödeme yöntemine bağlarsanız o defterdeki ödenmiş kayıtlar bakiyeye kendiliğinden yansır."
          action={canCreate ? { label: "Hesap aç", onPress: settings.openNew } : undefined}
          variant="inline"
        />
      ) : (
        <>
          <Reveal index={0}>
            <ToolStage
              icon="wallet"
              tone="mint"
              overline={scope === "all" ? "Toplam varlık" : `Toplam · ${SCOPE_LABEL[scope]}`}
              value={money(total)}
              valueTone={total < 0 ? "danger" : undefined}
              caption={`${shown.length} hesap`}
            >
              {positive > 0 ? <ShareBar accounts={shown} all={accounts} positive={positive} replayKey={replayKey} /> : null}
            </ToolStage>
          </Reveal>

          {scopes.length > 1 ? (
            <PillTabs scroll items={[{ key: "all", label: "Tümü" }, ...scopes.map((s) => ({ key: s, label: SCOPE_LABEL[s] }))]} value={scope} onChange={(k) => setScope(k as "all" | AccountScope)} />
          ) : null}

          {shown.map((a, i) => (
            <Reveal key={a.id} index={i + 1}>
              <AccountCard
                account={a}
                tint={accountTint(a, accounts)}
                layout="row"
                share={positive > 0 ? Math.max(0, a.balance) / positive : 0}
                replayKey={replayKey}
                onPress={() => router.push({ pathname: "/yonetim/araclar/muhasebe/hesap/[id]", params: { id: String(a.id) } } as never)}
              />
            </Reveal>
          ))}

          {canCreate ? (
            <Touchable feedback="card" haptic="light" onPress={settings.openNew} style={styles.addCard} accessibilityRole="button" accessibilityLabel="Hesap aç">
              <Ionicons name="add-circle-outline" size={24} color={APP.accent} />
              <Text style={styles.addText} {...textScale.dense}>
                Hesap aç
              </Text>
            </Touchable>
          ) : null}
        </>
      )}
      {settings.element}
    </AdminScreen>
  );
}

/** Hesapların toplam içindeki payı: hesap renginde bölmeli, soldan dolan çubuk + açıklama. */
function ShareBar({ accounts, all, positive, replayKey }: { accounts: FinanceAccount[]; all: FinanceAccount[]; positive: number; replayKey: string }) {
  const parts = accounts.filter((a) => a.balance > 0);
  return (
    <View style={styles.share}>
      <View style={styles.shareBar}>
        {parts.map((a, i) => (
          <View key={a.id} style={{ flex: a.balance / positive }}>
            <GrowBar ratio={1} color={accountTint(a, all)} height={10} track={colors.inkPill} delay={120 + i * 140} replayKey={replayKey} />
          </View>
        ))}
      </View>
      <View style={styles.legend}>
        {parts.slice(0, 4).map((a) => (
          <View key={a.id} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: accountTint(a, all) }]} />
            <Text style={styles.legendText} numberOfLines={1} {...textScale.badge}>
              {a.name}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  share: { gap: space.sm },
  shareBar: { flexDirection: "row", gap: space.xxs },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
  legendItem: { flexDirection: "row", alignItems: "center", gap: space.xs, maxWidth: "48%" },
  dot: { width: 8, height: 8, borderRadius: radius.pill },
  legendText: { ...type.micro, color: colors.onDarkMuted, flexShrink: 1 },
  addCard: { minHeight: 64, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm, borderRadius: radius.xxl, borderWidth: 1, borderStyle: "dashed", borderColor: APP.accent },
  addText: { ...type.h3, color: APP.accent },
});
