/**
 * HESAPLAR — alt çubuğun dördüncü sekmesi (web Muhasebe → Hesaplar).
 *
 * Kişisel, il, Türkiye geneli ve ortak/proje kasa-banka hesapları:
 *   · Üstte yatay kart destesi (parmakla kaydır, hesap değişir); kart hesabın
 *     renginde degrade, bakiye Archivo. Kapsam anahtarı yalnız birden çok kapsam
 *     görülebiliyorsa çıkar.
 *   · Seçili kartın altında: bakiye çizgisi (ekstre), gelir/gider/virman/bekleyen
 *     özeti, Gelir · Gider · Virman düğmeleri (hızlı ekle sayfasını o hesapla açar),
 *     son 5 hareket ve tam sayfa Ekstre (CSV paylaşımlı).
 *   · Düzenle, Yetkiler, Arşivle, Sil: "Hesap ayarları" sayfasında.
 * "Hesap aç" yalnız bir kapsamda `manage` erişimi olanlara görünür.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";

import { ActionSheet, AdminScreen, confirmAction, useAdminMutation, type SheetAction } from "@/components/admin";
import { AccessSheet, AccountSheet } from "@/components/admin/accounting/financeSheets";
import { Note } from "@/components/admin/accounting/parts";
import { BalanceLine } from "@/components/admin/accounting/ozet/BalanceLine";
import { useQuickAdd } from "@/components/admin/accounting/shell/QuickAddContext";
import { PillTabs } from "@/components/admin/accounting/shell/PillTabs";
import { LineRow, Lines, categoryVisual } from "@/components/admin/tools/ToolKit";
import { Badge, EmptyState, Skeleton, SkeletonCard, Touchable, withAlpha } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { formatDate } from "@/lib/admin/format";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import {
  KIND_ICON,
  LEVELS,
  SCOPES,
  SCOPE_LABEL,
  STATEMENT_SOURCE,
  accountLevel,
  accountStatement,
  canManageAccount,
  canPostAccount,
  compactMoney,
  createAccount,
  listAccounts,
  money,
  removeAccount,
  setAccountAccess,
  updateAccount,
  type AccountScope,
  type FinanceAccount,
} from "@/lib/api/admin/accounting";
import { colors, hairline, haptics, layout, radius, space, textScale, type } from "@/theme";

const APP = TOOL_APPS.muhasebe;
const KEY = ["admin", "finance"] as const;
const GAP = space.sm;

export default function AccountsScreen() {
  const router = useRouter();
  const quick = useQuickAdd();
  const { width } = useWindowDimensions();
  const cardW = Math.min(360, width - layout.screenPadding * 2 - space.xxl);
  const [scope, setScope] = useState<"all" | AccountScope>("all");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [menu, setMenu] = useState<FinanceAccount | null>(null);
  const [editing, setEditing] = useState<FinanceAccount | "new" | null>(null);
  const [access, setAccess] = useState<FinanceAccount | null>(null);
  const deck = useRef<ScrollView>(null);

  const query = useQuery({ queryKey: [...KEY, "accounts"], queryFn: () => listAccounts() });
  const data = query.data;
  const accounts = useMemo(() => (data?.items || []).filter((a) => !a.archived), [data]);
  const scopes = SCOPES.filter((s) => data?.access?.[s]?.view || accounts.some((a) => a.scope === s));
  const canCreate = SCOPES.some((s) => data?.access?.[s]?.manage);
  const shown = useMemo(() => accounts.filter((a) => scope === "all" || a.scope === scope), [accounts, scope]);
  const selected = shown.find((a) => a.id === selectedId) || shown[0] || null;
  const manageable = accounts.filter(canManageAccount).length;

  useEffect(() => {
    if (shown.length && !shown.some((a) => a.id === selectedId)) setSelectedId(shown[0].id);
  }, [shown, selectedId]);

  const statement = useQuery({
    queryKey: [...KEY, "statement", selected?.id, "deck"],
    queryFn: () => accountStatement(selected!.id),
    enabled: selected != null,
    retry: false,
  });
  const lines = statement.data?.items || [];
  const series = useMemo(() => (statement.data ? [statement.data.opening, ...lines.slice(-30).map((l) => l.balance)] : []), [statement.data, lines]);
  const lastFive = useMemo(() => [...lines].slice(-5).reverse(), [lines]);

  const invalidate = [[...KEY]];
  const saveAccount = useAdminMutation(
    ({ body, id }: { body: Parameters<typeof createAccount>[0]; id?: number }) => (id ? updateAccount(id, body) : createAccount(body)),
    { success: (_r, v) => (v.id ? "Hesap güncellendi." : "Hesap açıldı."), invalidate, silentError: true }
  );
  const saveAccess = useAdminMutation(({ id, body }: { id: number; body: Parameters<typeof setAccountAccess>[1] }) => setAccountAccess(id, body), {
    success: "Hesap yetkileri kaydedildi.",
    invalidate,
    silentError: true,
  });
  const archive = useAdminMutation((a: FinanceAccount) => updateAccount(a.id, { archived: true } as never), { success: (_r, a) => `"${a.name}" arşivlendi.`, invalidate });
  const remove = useAdminMutation((a: FinanceAccount) => removeAccount(a.id), {
    success: (res) => (res?.archived ? res.message || "Hesap arşivlendi." : "Hesap kaldırıldı."),
    invalidate,
  });

  const settingsActions = (a: FinanceAccount): SheetAction[] => [
    { label: "Düzenle", icon: "create-outline", onPress: () => setEditing(a) },
    { label: "Yetkiler", icon: "shield-checkmark-outline", hint: a.shared_with ? `${a.shared_with} kişi / rol / ekip` : "Kimler görür, kimler kayıt girer", onPress: () => setAccess(a) },
    { label: "Arşivle", icon: "archive-outline", onPress: () => archive.mutate(a) },
    {
      label: "Sil",
      icon: "trash-outline",
      danger: true,
      hint: "Hareketi varsa arşivlenir",
      onPress: async () => {
        if (await confirmAction({ title: "Hesap kaldırılsın mı?", message: `"${a.name}" kaldırılacak. Hareket ya da virman geçmişi varsa arşivlenir.`, confirmLabel: "Kaldır", destructive: true })) remove.mutate(a);
      },
    },
  ];

  const pick = (index: number) => {
    const a = shown[index];
    if (a && a.id !== selected?.id) {
      haptics.select();
      setSelectedId(a.id);
    }
  };
  const loadError = query.error ? errorText(query.error) : null;

  return (
    <AdminScreen
      app="muhasebe"
      title="Hesaplar"
      subtitle={data ? `Toplam ${money(data.totals?.all || 0)}` : "Kasa · banka · kart"}
      onRefresh={() => {
        void query.refetch();
        void statement.refetch();
      }}
      refreshing={query.isRefetching}
      actions={canCreate ? [{ icon: "add", accessibilityLabel: "Hesap aç", onPress: () => setEditing("new") }] : undefined}
    >
      {query.isLoading ? (
        <>
          <Skeleton height={160} radius="xl" />
          <SkeletonCard />
        </>
      ) : loadError ? (
        <Note tone="danger" icon="alert-circle-outline" text={loadError} action={{ label: "Tekrar dene", onPress: () => void query.refetch() }} />
      ) : !accounts.length ? (
        <EmptyState
          icon="business-outline"
          title="Henüz hesap yok"
          body="Kasa, banka ya da kart hesabı açın. Hesabı bir ödeme yöntemine bağlarsanız o defterdeki ödenmiş kayıtlar bakiyeye kendiliğinden yansır."
          action={canCreate ? { label: "Hesap aç", onPress: () => setEditing("new") } : undefined}
          variant="inline"
        />
      ) : (
        <>
          {scopes.length > 1 ? (
            <PillTabs scroll items={[{ key: "all", label: "Tümü", badge: undefined }, ...scopes.map((s) => ({ key: s, label: SCOPE_LABEL[s] }))]} value={scope} onChange={(k) => { setScope(k as "all" | AccountScope); deck.current?.scrollTo({ x: 0, animated: false }); }} />
          ) : null}

          <ScrollView
            ref={deck}
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={cardW + GAP}
            decelerationRate="fast"
            style={styles.deck}
            contentContainerStyle={styles.deckRow}
            scrollEventThrottle={16}
            onMomentumScrollEnd={(e) => pick(Math.round(e.nativeEvent.contentOffset.x / (cardW + GAP)))}
            onScrollEndDrag={(e) => pick(Math.round(e.nativeEvent.contentOffset.x / (cardW + GAP)))}
          >
            {shown.map((a, i) => (
              <DeckCard
                key={a.id}
                a={a}
                width={cardW}
                active={a.id === selected?.id}
                onPress={() => {
                  setSelectedId(a.id);
                  deck.current?.scrollTo({ x: i * (cardW + GAP), animated: true });
                }}
              />
            ))}
            {canCreate ? (
              <Touchable feedback="card" haptic="light" onPress={() => setEditing("new")} style={[styles.addCard, { width: cardW }]} accessibilityRole="button" accessibilityLabel="Hesap aç">
                <Ionicons name="add-circle-outline" size={32} color={APP.accent} />
                <Text style={styles.addText} {...textScale.dense}>
                  Hesap aç
                </Text>
              </Touchable>
            ) : null}
          </ScrollView>

          {shown.length > 1 ? (
            <View style={styles.dots} accessibilityElementsHidden>
              {shown.map((a) => (
                <View key={a.id} style={[styles.dot, a.id === selected?.id ? styles.dotOn : null]} />
              ))}
            </View>
          ) : null}

          {selected ? (
            <>
              <View style={styles.selHead}>
                <View style={styles.flex}>
                  <Text style={styles.selName} numberOfLines={1} {...textScale.dense}>
                    {selected.name}
                  </Text>
                  <Text style={styles.selSub} numberOfLines={1} {...textScale.dense}>
                    {selected.linked_method ? "Defterdeki ödenmiş kayıtlar bakiyeye yansır" : "Açılış + virman + doğrudan hareketler"} · {LEVELS.find((l) => l.key === accountLevel(selected))?.label}
                  </Text>
                </View>
                {canManageAccount(selected) ? (
                  <Touchable feedback="icon" haptic="light" onPress={() => setMenu(selected)} style={styles.gear} accessibilityRole="button" accessibilityLabel={`${selected.name} hesap ayarları`}>
                    <Ionicons name="settings-outline" size={22} color={colors.textPrimary} />
                  </Touchable>
                ) : null}
              </View>

              <View style={styles.card}>
                {statement.isLoading ? <Skeleton height={96} radius="md" /> : series.length >= 2 ? <BalanceLine values={series} tint={selected.color || colors.brand} replayKey={String(selected.id)} /> : <Text style={styles.empty} {...textScale.dense}>Bakiye çizgisi için hareket gerekir.</Text>}
                <View style={styles.stats}>
                  <Stat label="Gelir" value={`+${compactMoney(selected.income ?? 0)}`} color={colors.win} />
                  <Stat label="Gider" value={`−${compactMoney(selected.expense ?? 0)}`} color={colors.danger} />
                  <Stat label="Virman" value={money((selected.transfersIn || 0) - (selected.transfersOut || 0), { signed: true })} />
                  {selected.pending && (selected.pending.income || selected.pending.expense) ? <Stat label="Bekleyen" value={money(selected.pending.income - selected.pending.expense, { signed: true })} color={colors.warn} /> : null}
                </View>
              </View>

              <View style={styles.actions}>
                {canPostAccount(selected) ? (
                  <>
                    <Action icon="arrow-down" label="Gelir" tint={colors.win} dim={colors.winDim} onPress={() => quick.open({ kind: "income", accountId: selected.id })} />
                    <Action icon="arrow-up" label="Gider" tint={colors.danger} dim={colors.dangerDim} onPress={() => quick.open({ kind: "expense", accountId: selected.id })} />
                  </>
                ) : null}
                {canManageAccount(selected) && manageable >= 2 ? <Action icon="swap-horizontal" label="Virman" tint={colors.brand} dim={colors.brandDim} onPress={() => quick.open({ kind: "transfer", accountId: selected.id })} /> : null}
              </View>

              <View style={styles.listHead}>
                <Text style={styles.listTitle} {...textScale.dense}>
                  Son hareketler
                </Text>
                <Touchable feedback="row" onPress={() => router.push({ pathname: "/yonetim/araclar/muhasebe/hesap/[id]", params: { id: String(selected.id), tab: "statement" } } as never)} style={styles.link} accessibilityRole="button" accessibilityLabel="Ekstreyi aç">
                  <Text style={styles.linkText} {...textScale.dense}>
                    Ekstre
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color={APP.accent} />
                </Touchable>
              </View>
              {statement.isLoading ? (
                <Skeleton height={120} radius="xl" />
              ) : lastFive.length ? (
                <Lines>
                  {lastFive.map((m, i) => {
                    const visual = m.source === "transfer" ? { icon: "swap-horizontal" as const, tone: "violet" as const } : categoryVisual(m.title, m.amount >= 0 ? "income" : "expense");
                    return (
                      <LineRow
                        key={`${m.source}-${m.ref}-${i}`}
                        icon={visual.icon}
                        tone={visual.tone}
                        title={m.title}
                        sub={m.party || null}
                        meta={`${formatDate(m.date)} · ${STATEMENT_SOURCE[m.source] || m.source}`}
                        value={money(m.amount, { signed: true })}
                        valueTone={m.amount >= 0 ? "win" : "danger"}
                        valueSub={`Bakiye ${money(m.balance)}`}
                      />
                    );
                  })}
                </Lines>
              ) : (
                <EmptyState compact variant="inline" icon="receipt-outline" title="Hareket yok" body="Gelir, gider ya da virman ekleyin." />
              )}
            </>
          ) : null}
        </>
      )}

      <ActionSheet visible={menu != null} onClose={() => setMenu(null)} title={menu ? `${menu.name} · Hesap ayarları` : undefined} actions={menu ? settingsActions(menu) : []} />
      {data ? (
        <AccountSheet
          visible={editing != null}
          onClose={() => setEditing(null)}
          account={editing && editing !== "new" ? editing : null}
          meta={data}
          onSubmit={(body) => saveAccount.mutateAsync({ body, id: editing && editing !== "new" ? editing.id : undefined })}
        />
      ) : null}
      <AccessSheet visible={access != null} account={access} onClose={() => setAccess(null)} onSubmit={(body) => saveAccess.mutateAsync({ id: access!.id, body })} />
    </AdminScreen>
  );
}

function DeckCard({ a, width, active, onPress }: { a: FinanceAccount; width: number; active: boolean; onPress: () => void }) {
  const tint = a.color || colors.brand;
  const restricted = a.visibility === "restricted" || a.scope === "shared";
  return (
    <Touchable feedback="card" onPress={onPress} style={[styles.deckCard, { width }, active ? { borderColor: tint } : null]} accessibilityRole="button" accessibilityState={{ selected: active }} accessibilityLabel={`${a.name}, ${SCOPE_LABEL[a.scope]}, bakiye ${money(a.balance)}`}>
      <LinearGradient colors={[withAlpha(tint, 0.5), withAlpha(tint, 0.1)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={styles.cardTop}>
        <View style={[styles.cardIcon, { backgroundColor: tint }]}>
          <Ionicons name={KIND_ICON[a.kind] || "wallet-outline"} size={18} color={colors.onDark} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.cardName} numberOfLines={1} {...textScale.dense}>
            {a.name}
          </Text>
          <Text style={styles.cardSub} numberOfLines={1} {...textScale.dense}>
            {SCOPE_LABEL[a.scope]}
            {a.city_name ? ` · ${a.city_name}` : ""}
          </Text>
        </View>
        {restricted ? <Badge label="Kısıtlı" icon="lock-closed-outline" tone="warn" size="xs" /> : null}
      </View>
      <Text style={[styles.cardBalance, a.balance < 0 ? { color: colors.danger } : null]} numberOfLines={1} adjustsFontSizeToFit {...textScale.badge}>
        {money(a.balance)}
      </Text>
    </Touchable>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel} {...textScale.badge}>
        {label.toLocaleUpperCase("tr-TR")}
      </Text>
      <Text style={[styles.statValue, color ? { color } : null]} numberOfLines={1} adjustsFontSizeToFit {...textScale.badge}>
        {value}
      </Text>
    </View>
  );
}

function Action({ icon, label, tint, dim, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; tint: string; dim: string; onPress: () => void }) {
  return (
    <Touchable feedback="card" haptic="light" onPress={onPress} style={[styles.action, { backgroundColor: dim }]} accessibilityRole="button" accessibilityLabel={label}>
      <Ionicons name={icon} size={22} color={tint} />
      <Text style={[styles.actionText, { color: tint }]} {...textScale.dense}>
        {label}
      </Text>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  deck: { marginHorizontal: -layout.screenPadding },
  deckRow: { gap: GAP, paddingHorizontal: layout.screenPadding },
  deckCard: { minHeight: 148, justifyContent: "space-between", gap: space.lg, padding: space.lg, borderRadius: radius.xxl, borderWidth: hairline * 2, borderColor: colors.border, backgroundColor: colors.surface1, overflow: "hidden" },
  cardTop: { flexDirection: "row", alignItems: "center", gap: space.md },
  cardIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  cardName: { ...type.h3, color: colors.textPrimary },
  cardSub: { ...type.caption, color: colors.textSecondary },
  cardBalance: { ...type.scoreHero, color: colors.textPrimary },
  addCard: { minHeight: 148, alignItems: "center", justifyContent: "center", gap: space.sm, borderRadius: radius.xxl, borderWidth: hairline * 2, borderStyle: "dashed", borderColor: APP.accent },
  addText: { ...type.h3, color: APP.accent },
  dots: { flexDirection: "row", justifyContent: "center", gap: space.xs },
  dot: { width: 6, height: 6, borderRadius: radius.pill, backgroundColor: colors.border },
  dotOn: { width: 18, backgroundColor: APP.accent },
  selHead: { flexDirection: "row", alignItems: "center", gap: space.md },
  selName: { ...type.h2, color: colors.textPrimary },
  selSub: { ...type.caption, color: colors.textSecondary },
  gear: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  card: { gap: space.md, padding: space.lg, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  empty: { ...type.caption, color: colors.textTertiary },
  stats: { flexDirection: "row", gap: space.md, paddingTop: space.sm, borderTopWidth: hairline, borderTopColor: colors.separator },
  stat: { flex: 1, gap: space.xxs },
  statLabel: { ...type.micro, color: colors.textTertiary },
  statValue: { ...type.tableNumStrong, color: colors.textPrimary },
  actions: { flexDirection: "row", gap: space.sm },
  action: { flex: 1, minHeight: 64, alignItems: "center", justifyContent: "center", gap: space.xs, borderRadius: radius.xl },
  actionText: { ...type.label },
  listHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: space.xs },
  listTitle: { ...type.h2, color: colors.textPrimary },
  link: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: space.xxs, paddingLeft: space.md },
  linkText: { ...type.label, color: APP.accent },
});
