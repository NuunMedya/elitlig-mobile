/**
 * DİKKAT GEREKTİRENLER — Özet'in eylem kartı.
 *
 * Ön muhasebedeki bekleyen alacak/borçlar ile düzenli ödemelerin geciken ya da
 * yaklaşan dönemleri tek listede, vadesi en acil olan üstte. Her satırda TEK
 * dokunuşluk "Öde" / "Tahsil et": kayıt ödendi olarak işaretlenir, satır
 * daralarak kaybolur, "Geri al" eylemli toast açılır.
 *
 *   · Defter kaydı  → updateLedgerEntry(status: paid, tarih: bugün);
 *                     geri al = eski durum ve tarih.
 *   · Düzenli ödeme → postRecurringOccurrence(paid); geri al = oluşan kaydı sil.
 *   · Tutarı her ay değişen düzenli ödeme tek dokunuşla işlenemez: satır
 *     "Aç" ile Hareketler'e götürür.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { categoryVisual } from "@/components/admin/tools/ToolKit";
import { Badge, IconTile, Touchable, useToast } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import {
  getRecurring,
  money,
  postRecurringOccurrence,
  removeLedgerEntry,
  todayKey,
  updateLedgerEntry,
  type LedgerEntry,
  type RecurringOccurrence,
} from "@/lib/api/admin/accounting";
import { animateNextLayout, colors, hairline, radius, space, textScale, type } from "@/theme";

const APP = TOOL_APPS.muhasebe;
const RECURRING_ROUTE = "/yonetim/araclar/muhasebe/raporlar?sekme=duzenli";
const SHOWN = 4;

interface Row {
  id: string;
  title: string;
  sub: string;
  days: number | null;
  income: boolean;
  amount: number;
  category: string | null;
  recurring: boolean;
  act: "pay" | "open";
  source: { kind: "ledger"; entry: LedgerEntry } | { kind: "recurring"; occ: RecurringOccurrence };
}

const dayDiff = (day: string | null | undefined) =>
  day ? Math.round((new Date(`${day}T00:00:00`).getTime() - new Date(`${todayKey()}T00:00:00`).getTime()) / 86_400_000) : null;

const whenText = (days: number | null) =>
  days == null ? "Vade belirtilmedi" : days < 0 ? `${-days} gün gecikti` : days === 0 ? "Bugün vadesi" : `${days} gün kaldı`;

export function AttentionCard({ entries, loading }: { entries: LedgerEntry[]; loading: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [all, setAll] = useState(false);

  const recurring = useQuery({ queryKey: ["admin", "ledger", "recurring"], queryFn: () => getRecurring(), retry: false, staleTime: 60_000 });

  const rows = useMemo<Row[]>(() => {
    const list: Row[] = [];
    for (const e of entries) {
      if (e.status !== "pending") continue;
      const days = dayDiff(e.due_date);
      list.push({
        id: `l${e.id}`,
        title: e.description || e.party || e.category || (e.type === "income" ? "Alacak" : "Borç"),
        sub: [e.type === "income" ? "Alacak" : "Borç", e.party && e.party !== e.description ? e.party : null].filter(Boolean).join(" · "),
        days,
        income: e.type === "income",
        amount: e.amount,
        category: e.category,
        recurring: false,
        act: "pay",
        source: { kind: "ledger", entry: e },
      });
    }
    const occurrences = [...(recurring.data?.overdue || []), ...(recurring.data?.occurrences || []).filter((o) => o.status === "due_soon")];
    const seen = new Set<string>();
    for (const o of occurrences) {
      if (seen.has(o.key)) continue;
      seen.add(o.key);
      list.push({
        id: `r${o.key}`,
        title: o.name,
        sub: `Düzenli ${o.type === "income" ? "gelir" : "ödeme"}${o.party ? ` · ${o.party}` : ""}`,
        days: dayDiff(o.due_date),
        income: o.type === "income",
        amount: o.amount,
        category: o.category,
        recurring: true,
        act: o.variable_amount ? "open" : "pay",
        source: { kind: "recurring", occ: o },
      });
    }
    return list.filter((r) => !hidden.has(r.id)).sort((a, b) => (a.days ?? 9999) - (b.days ?? 9999));
  }, [entries, recurring.data, hidden]);

  const invalidate = () => {
    for (const key of [["admin", "ledger"], ["admin", "finance"], ["admin", "tools"]]) void queryClient.invalidateQueries({ queryKey: key });
  };
  const hide = (id: string, on: boolean) => {
    animateNextLayout();
    setHidden((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const act = async (row: Row) => {
    if (row.act === "open") {
      // Tutarı değişken düzenli ödeme: tutar girişi ve ödeme Raporlar ▸ Düzenli'de.
      router.push(RECURRING_ROUTE as never);
      return;
    }
    if (busy) return;
    setBusy(row.id);
    try {
      let undo: () => Promise<unknown>;
      if (row.source.kind === "ledger") {
        const e = row.source.entry;
        await updateLedgerEntry(e.id, { status: "paid", entry_date: todayKey() });
        undo = () => updateLedgerEntry(e.id, { status: "pending", entry_date: e.entry_date, due_date: e.due_date });
      } else {
        const o = row.source.occ;
        const res = await postRecurringOccurrence(o.recurring_id, { period: o.period, status: "paid", entry_date: todayKey() });
        undo = () => removeLedgerEntry(res.item.id);
      }
      hide(row.id, true);
      invalidate();
      toast.show({
        message: `${money(row.amount)} ${row.income ? "tahsil edildi" : "ödendi"}: ${row.title}`,
        tone: "success",
        icon: "checkmark-circle",
        duration: 5000,
        action: {
          label: "Geri al",
          onPress: () => {
            undo()
              .then(() => {
                hide(row.id, false);
                invalidate();
              })
              .catch((e) => toast.show({ message: errorText(e), tone: "danger" }));
          },
        },
      });
    } catch (e) {
      toast.show({ message: errorText(e), tone: "danger" });
    } finally {
      setBusy(null);
    }
  };

  const overdueCount = rows.filter((r) => r.days != null && r.days < 0).length;
  const shown = all ? rows : rows.slice(0, SHOWN);

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title} {...textScale.dense}>
          Dikkat gerektirenler
        </Text>
        {rows.length ? <Badge label={`${rows.length}`} tone={overdueCount ? "danger" : "warn"} size="xs" /> : null}
      </View>
      {loading ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText} {...textScale.dense}>
            Yükleniyor…
          </Text>
        </View>
      ) : rows.length ? (
        <>
          {shown.map((row, i) => {
            const late = row.days != null && row.days < 0;
            const soon = row.days != null && row.days >= 0 && row.days <= 3;
            const visual = categoryVisual(row.category, row.income ? "income" : "expense");
            const label = row.act === "open" ? "Aç" : row.income ? "Tahsil et" : "Öde";
            return (
              <View key={row.id} style={[styles.row, i ? styles.rowDivider : null]}>
                <IconTile icon={row.recurring ? "repeat" : visual.icon} tone={late ? "red" : visual.tone} size={40} glow={false} />
                <View style={styles.body}>
                  <Text style={styles.rowTitle} numberOfLines={1} {...textScale.dense}>
                    {row.title}
                  </Text>
                  <Text style={[styles.rowSub, late ? { color: colors.danger } : soon ? { color: colors.warn } : null]} numberOfLines={1} {...textScale.dense}>
                    {whenText(row.days)} · {row.sub}
                  </Text>
                </View>
                <View style={styles.end}>
                  <Text style={[styles.amount, { color: row.income ? colors.win : colors.textPrimary }]} numberOfLines={1} {...textScale.badge}>
                    {money(row.amount)}
                  </Text>
                  <Touchable
                    feedback="button"
                    haptic="success"
                    onPress={() => void act(row)}
                    disabled={busy === row.id}
                    hitSlop={space.s}
                    style={[styles.action, busy === row.id ? styles.actionBusy : null]}
                    accessibilityRole="button"
                    accessibilityLabel={`${label}: ${row.title}, ${money(row.amount)}`}
                  >
                    <Ionicons name={row.act === "open" ? "open-outline" : "checkmark"} size={14} color={APP.onAccent} />
                    <Text style={styles.actionText} {...textScale.badge}>
                      {label}
                    </Text>
                  </Touchable>
                </View>
              </View>
            );
          })}
          {rows.length > SHOWN ? (
            <Touchable feedback="row" onPress={() => (all ? setAll(false) : setAll(true))} style={styles.more} accessibilityRole="button" accessibilityLabel={all ? "Daha az göster" : `${rows.length - SHOWN} kayıt daha`}>
              <Text style={styles.moreText} {...textScale.dense}>
                {all ? "Daha az göster" : `${rows.length - SHOWN} kayıt daha`}
              </Text>
              <Ionicons name={all ? "chevron-up" : "chevron-down"} size={14} color={APP.accent} />
            </Touchable>
          ) : null}
        </>
      ) : (
        <View style={styles.empty}>
          <IconTile icon="checkmark-done" tone="mint" size={40} glow={false} />
          <View style={styles.body}>
            <Text style={styles.rowTitle} {...textScale.dense}>
              Her şey yolunda
            </Text>
            <Text style={styles.rowSub} {...textScale.dense}>
              Geciken ya da yaklaşan ödeme ve tahsilat yok.
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border, overflow: "hidden" },
  head: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.xs },
  title: { ...type.h3, color: colors.textPrimary },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
  rowDivider: { borderTopWidth: hairline, borderTopColor: colors.separator },
  body: { flex: 1, minWidth: 0, gap: space.xxs },
  rowTitle: { ...type.h4, color: colors.textPrimary },
  rowSub: { ...type.caption, color: colors.textSecondary },
  end: { alignItems: "flex-end", gap: space.xs },
  amount: { ...type.tableNumStrong },
  action: {
    minHeight: 32,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: APP.accent,
  },
  actionBusy: { opacity: 0.5 },
  actionText: { ...type.labelXs, color: APP.onAccent },
  more: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.xs, borderTopWidth: hairline, borderTopColor: colors.separator },
  moreText: { ...type.label, color: APP.accent },
  empty: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.lg },
  emptyText: { ...type.bodySm, color: colors.textSecondary },
});
