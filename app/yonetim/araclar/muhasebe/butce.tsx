/**
 * BÜTÇE — web Muhasebe → Bütçe (tools/accounting/Budget.js). Menüden açılır.
 *
 * Kategori başına aylık limit: gerçekleşen (ödenen) + bekleyen tutar Ön
 * Muhasebe kayıtlarından hesaplanır. Üstte seçili ayın toplam bütçesi, harcanan
 * ve kalan; altında gider limitleri (soldan dolan çubuk, aşımda kırmızı), gelir
 * hedefleri ve bütçesi olmayan harcamalar ("Bütçe koy" kısayoluyla).
 * Yeni bütçe (+) başlık eyleminden; satıra dokunmak düzenler / siler.
 */

import { useQuery } from "@tanstack/react-query";
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { AdminScreen, confirmAction, useAdminMutation, type FormValues } from "@/components/admin";
import { EditorSheet } from "@/components/admin/accounting/EditorSheet";
import { Note, SuggestChips } from "@/components/admin/accounting/parts";
import { GrowBar } from "@/components/admin/accounting/charts/MiniTrend";
import { MonthBar } from "@/components/admin/accounting/shell/period";
import { ToolStage } from "@/components/admin/tools/ToolKit";
import { Badge, Button, EmptyState, Reveal, SectionHeader, Skeleton, SkeletonCard, Touchable } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import {
  BUDGET_SUGGESTED_EXPENSE,
  PRESET_CATEGORIES,
  amountInput,
  budgetShare,
  createBudget,
  currentPeriod,
  getBudgets,
  money,
  monthLabel,
  parseAmount,
  removeBudget,
  shiftPeriod,
  updateBudget,
  type BudgetBody,
  type BudgetItem,
  type EntryType,
} from "@/lib/api/admin/accounting";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

const KEY = ["admin", "budgets"] as const;
const INVALIDATE = [[...KEY]];

interface Editor {
  nonce: number;
  item?: BudgetItem;
  seed?: { type: EntryType; category: string; amount: string };
}

export default function BudgetScreen() {
  const [month, setMonth] = useState(currentPeriod());
  const [editor, setEditor] = useState<Editor | null>(null);
  const query = useQuery({ queryKey: [...KEY, month], queryFn: () => getBudgets(month), placeholderData: (p) => p });

  const save = useAdminMutation((v: { body: BudgetBody; id?: number }) => (v.id ? updateBudget(v.id, v.body) : createBudget(v.body)), {
    success: (_r, v) => (v.id ? "Bütçe güncellendi." : "Bütçe eklendi."),
    invalidate: INVALIDATE,
    silentError: true,
  });
  const remove = useAdminMutation((item: BudgetItem) => removeBudget(item.id), { success: "Bütçe silindi.", invalidate: INVALIDATE });

  const askRemove = async (item: BudgetItem) => {
    if (await confirmAction({ title: `"${item.category}" bütçesi silinsin mi?`, confirmLabel: "Sil", destructive: true })) {
      remove.mutate(item);
      setEditor(null);
    }
  };

  const data = query.data;
  const expense = (data?.items || []).filter((b) => b.type === "expense");
  const income = (data?.items || []).filter((b) => b.type === "income");
  const totals = data?.totals;
  const empty = !!data && !data.items.length && !data.unbudgeted.length;
  const open = () => setEditor({ nonce: Date.now() });

  return (
    <AdminScreen
      app="muhasebe"
      title="Bütçe"
      subtitle="Kategori başına aylık limit"
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
      actions={[{ icon: "add", accessibilityLabel: "Bütçe ekle", onPress: open }]}
    >
      <MonthBar label={monthLabel(month)} onPrev={() => setMonth((m) => shiftPeriod(m, -1))} onNext={() => setMonth((m) => shiftPeriod(m, 1))} />

      {query.isLoading ? (
        <>
          <Skeleton height={150} radius="xl" />
          <SkeletonCard />
          <SkeletonCard />
        </>
      ) : query.error && !data ? (
        <Note tone="danger" icon="alert-circle-outline" text={errorText(query.error)} action={{ label: "Tekrar dene", onPress: () => void query.refetch() }} />
      ) : empty ? (
        <EmptyState
          icon="speedometer-outline"
          title="Henüz bütçe yok"
          body="Saha kirası, hakem ücreti, faturalar gibi kategorilere aylık limit koy; harcama arttıkça uyarı gör."
          action={{ label: "Bütçe ekle", onPress: open }}
          variant="inline"
        />
      ) : data && totals ? (
        <>
          <Reveal index={0}>
            <ToolStage
              icon="speedometer"
              tone="gold"
              overline={totals.remaining >= 0 ? "Kalan bütçe" : "Bütçe aşımı"}
              value={money(Math.abs(totals.remaining))}
              valueTone={totals.remaining < 0 ? "danger" : undefined}
              caption={totals.over_count ? `${totals.over_count} kategori aşıldı` : "Limitler içinde"}
              stats={[
                { label: "Toplam bütçe", value: money(totals.budget) },
                { label: "Harcanan", value: money(totals.spent), tone: totals.spent > totals.budget ? "danger" : undefined },
                { label: "Bütçesiz", value: money(totals.unbudgeted), tone: totals.unbudgeted ? "warn" : undefined },
              ]}
            />
          </Reveal>

          {expense.length ? (
            <View style={styles.section}>
              <SectionHeader title="Gider limitleri" meta={String(expense.length)} inset="flush" />
              {expense.map((b, i) => (
                <BudgetCard key={b.id} item={b} index={i} month={month} onPress={() => setEditor({ nonce: Date.now(), item: b })} />
              ))}
            </View>
          ) : null}

          {income.length ? (
            <View style={styles.section}>
              <SectionHeader title="Gelir hedefleri" meta={String(income.length)} inset="flush" />
              {income.map((b, i) => (
                <BudgetCard key={b.id} item={b} index={i} month={month} onPress={() => setEditor({ nonce: Date.now(), item: b })} />
              ))}
            </View>
          ) : null}

          <View style={styles.section}>
            <SectionHeader title="Bütçesi olmayan harcamalar" meta={data.unbudgeted.length ? String(data.unbudgeted.length) : undefined} inset="flush" />
            {data.unbudgeted.length ? (
              data.unbudgeted.map((u) => (
                <View key={u.category} style={styles.card}>
                  <View style={styles.cardTop}>
                    <View style={styles.flex}>
                      <Text style={styles.name} numberOfLines={1} {...textScale.dense}>
                        {u.category}
                      </Text>
                      <Text style={styles.sub} numberOfLines={1} {...textScale.dense}>
                        {u.count} kayıt{u.avg3 ? ` · 3 ay ort. ${money(u.avg3)}` : ""}
                      </Text>
                    </View>
                    <Text style={styles.amount} numberOfLines={1} {...textScale.badge}>
                      {money(u.actual + u.pending)}
                    </Text>
                  </View>
                  <Button
                    label="Bütçe koy"
                    icon="add"
                    size="sm"
                    variant="secondary"
                    onPress={() => setEditor({ nonce: Date.now(), seed: { type: "expense", category: u.category, amount: amountInput(Math.ceil(Math.max(u.actual + u.pending, u.avg3) / 100) * 100) } })}
                  />
                </View>
              ))
            ) : (
              <Text style={styles.sub} {...textScale.long}>
                Bu ay tüm harcamalar bir bütçeye bağlı.
              </Text>
            )}
          </View>
        </>
      ) : null}

      {editor ? (
        <EditorSheet
          key={editor.nonce}
          visible
          onClose={() => setEditor(null)}
          title={editor.item ? "Bütçeyi düzenle" : "Yeni bütçe"}
          initial={
            editor.item
              ? { type: editor.item.type, category: editor.item.category, amount: amountInput(editor.item.amount), note: editor.item.note || "" }
              : ({ type: "expense", category: "", amount: "", note: "", ...(editor.seed || {}) } as FormValues)
          }
          fields={(v) => [
            { key: "type", label: "Tür", kind: "segment", options: [{ value: "expense", label: "Gider limiti" }, { value: "income", label: "Gelir hedefi" }] },
            { key: "category", label: "Kategori", kind: "text", required: true, maxLength: 60, placeholder: "Ön Muhasebe kategorisiyle aynı" },
            { key: "amount", label: v.type === "income" ? "Aylık hedef (₺)" : "Aylık limit (₺)", kind: "money", required: true, placeholder: "0,00" },
            { key: "note", label: "Not", kind: "multiline", maxLength: 300 },
          ]}
          extra={(v, set) => <SuggestChips items={v.type === "income" ? PRESET_CATEGORIES.income : BUDGET_SUGGESTED_EXPENSE} value={String(v.category || "")} onPick={(c) => set({ category: c })} label="Öneriler" />}
          validate={(v) => {
            if (!String(v.category || "").trim()) return "Kategori seç ya da yaz.";
            const n = parseAmount(v.amount);
            return n != null && Number.isFinite(n) && n > 0 ? null : "Sıfırdan büyük bir aylık tutar yaz. Örnek: 5.000";
          }}
          secondary={editor.item ? { label: "Sil", danger: true, onPress: () => void askRemove(editor.item!) } : undefined}
          onSubmit={async (v) => {
            await save.mutateAsync({
              id: editor.item?.id,
              body: { type: (v.type as EntryType) || "expense", category: String(v.category).trim(), amount: parseAmount(v.amount) as number, note: String(v.note || "") },
            });
            setEditor(null);
          }}
        />
      ) : null}
    </AdminScreen>
  );
}

function BudgetCard({ item, index, month, onPress }: { item: BudgetItem; index: number; month: string; onPress: () => void }) {
  const income = item.type === "income";
  const share = budgetShare(item);
  const spent = item.actual + item.pending;
  const bad = !income && share.over;
  const color = income ? colors.win : bad ? colors.danger : share.warn ? colors.warn : colors.win;
  const left = income ? (item.remaining > 0 ? `${money(item.remaining)} eksik` : "Hedefe ulaşıldı") : item.remaining < 0 ? `${money(-item.remaining)} aşıldı` : `${money(item.remaining)} kaldı`;
  return (
    <Reveal index={index}>
      <Touchable
        feedback="card"
        haptic="light"
        onPress={onPress}
        style={[styles.card, bad ? styles.cardBad : null]}
        accessibilityRole="button"
        accessibilityLabel={`${item.category}, ${money(spent)} / ${money(item.amount)}, yüzde ${item.ratio}. Düzenle`}
      >
        <View style={styles.cardTop}>
          <View style={styles.flex}>
            <Text style={styles.name} numberOfLines={1} {...textScale.dense}>
              {item.category}
            </Text>
            <Text style={styles.sub} numberOfLines={1} {...textScale.dense}>
              {item.count} kayıt{item.pending ? ` · ${money(item.pending)} bekleyen` : ""}{item.avg3 ? ` · 3 ay ort. ${money(item.avg3)}` : ""}
            </Text>
          </View>
          {income ? <Badge label="hedef" tone="info" size="xs" /> : null}
          <View style={styles.right}>
            <Text style={styles.amount} numberOfLines={1} {...textScale.badge}>
              {money(spent)}
            </Text>
            <Text style={styles.sub} numberOfLines={1} {...textScale.dense}>
              / {money(item.amount)}
            </Text>
          </View>
        </View>
        <GrowBar ratio={share.paid + share.pending} color={color} height={8} delay={120 + index * 70} replayKey={month} />
        <View style={styles.cardTop}>
          <Text style={styles.sub} {...textScale.dense}>
            %{String(item.ratio).replace(".", ",")}
          </Text>
          <Text style={[styles.left, { color: bad ? colors.danger : colors.textSecondary }]} numberOfLines={1} {...textScale.dense}>
            {left}
          </Text>
        </View>
      </Touchable>
    </Reveal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  section: { gap: space.sm, marginTop: space.sm },
  card: { gap: space.sm, padding: space.lg, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  cardBad: { borderColor: colors.danger },
  cardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  right: { alignItems: "flex-end" },
  name: { ...type.h3, color: colors.textPrimary },
  sub: { ...type.caption, color: colors.textSecondary },
  amount: { ...type.tableNumStrong, color: colors.textPrimary },
  left: { ...type.label },
});
