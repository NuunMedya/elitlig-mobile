/**
 * HAREKETLER — alt çubuğun ikinci sekmesi (web Ön Muhasebe → Hareketler + Vade takibi).
 *
 * Kişisel gelir-gider defteri tek akışta:
 *   · Üstte (yapışkan): ‹ ay › gezgini ve dönem toplamları (Gelir / Gider / Net).
 *   · Arama + süzgeç düğmesi (tür, durum, kategori, hesap sayfası); etkin süzgeçler
 *     çubuğun altında kaldırılabilir çip olarak görünür.
 *   · Tümü | Gelir | Gider | Bekleyen segmenti (Vade takibi "Bekleyen"e katıldı;
 *     rozet = bekleyen sayısı).
 *   · Gün gün gruplu liste, gün neti başlıkta. Satırı SAĞA kaydır: Ödendi / Tahsil
 *     edildi; SOLA kaydır: Sil ("Geri al" toast'u). Uzun basma menüsü yedek olarak durur.
 *   · Satıra dokunmak salt okunur ayrıntı sayfasını açar ("Düzenle" tam formu açar).
 *
 * Kayıt eklemek alt çubuktaki (+) düğmesindedir. Düzenli ödemeler, kategori ve
 * cari dağılımı Raporlar'a taşındı.
 *
 * Rota parametreleri: ?yeni=income|expense (form açık), ?duzenle=<id> (kaydı düzenle),
 * ?tur ?kategori ?cari ?from ?to (Raporlar'dan süzgeçli geliş).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { ActionSheet, AdminScreen, confirmAction, useAdminMutation, type FormValues } from "@/components/admin";
import { LedgerEntrySheet, blankLedger, ledgerToForm } from "@/components/admin/accounting/LedgerEntrySheet";
import { Note } from "@/components/admin/accounting/parts";
import { shareCsv } from "@/components/admin/accounting/share";
import { PeriodBar, useLedgerPeriod } from "@/components/admin/accounting/shell/period";
import { PillTabs } from "@/components/admin/accounting/shell/PillTabs";
import { SwipeRow } from "@/components/admin/accounting/shell/SwipeRow";
import { LineRow, Lines, categoryVisual } from "@/components/admin/tools/ToolKit";
import { BottomSheet, Button, Chip, EmptyState, Input, SkeletonListRow, Touchable, useRefresh, useToast } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { formatDate } from "@/lib/admin/format";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import {
  LEDGER_METHODS,
  LEDGER_STATUS_BY_TYPE,
  LEDGER_TYPE_LABELS,
  createLedgerEntry,
  filterLedger,
  getLedger,
  getToolContacts,
  isLedgerOverdue,
  ledgerCsv,
  ledgerTotals,
  listAccounts,
  money,
  removeLedgerEntry,
  todayKey,
  updateLedgerEntry,
  type LedgerBody,
  type LedgerEntry,
  type LedgerFilters,
} from "@/lib/api/admin/accounting";
import { colors, hairline, layout, radius, space, textScale, type, upperTR } from "@/theme";

const APP = TOOL_APPS.muhasebe;
const EMPTY_FILTERS: LedgerFilters = { type: "", status: "", category: "", query: "", account: "" };
const KEY = ["admin", "ledger"] as const;
type Seg = "all" | "income" | "expense" | "pending";

const bodyOf = (e: LedgerEntry): LedgerBody => ({
  type: e.type,
  amount: e.amount,
  vat_rate: e.vat_rate || 0,
  category: e.category || "",
  party: e.party || "",
  description: e.description || "",
  entry_date: e.entry_date,
  due_date: e.due_date,
  status: e.status,
  method: e.method || "cash",
  document_no: e.document_no || "",
  note: e.note || "",
  account_id: e.account_id,
});

export default function LedgerScreen() {
  const toast = useToast();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ yeni?: string; duzenle?: string; tur?: string; kategori?: string; cari?: string; from?: string; to?: string }>();
  const period = useLedgerPeriod("tools:ledger:period");
  const [filters, setFilters] = useState<LedgerFilters>(EMPTY_FILTERS);
  const [filterSheet, setFilterSheet] = useState(false);
  const [editor, setEditor] = useState<{ initial: FormValues; id?: number; nonce: number } | null>(null);
  const [menu, setMenu] = useState<LedgerEntry | null>(null);
  const [detail, setDetail] = useState<LedgerEntry | null>(null);
  const [wantEdit, setWantEdit] = useState<number | null>(null);
  const [hint, setHint] = useState(true);
  const { range } = period;

  // Rota parametreleri: yeni kayıt formu, tek kaydı düzenle, Raporlar'dan süzgeçli geliş.
  useEffect(() => {
    if (params.yeni === "income" || params.yeni === "expense") setEditor({ initial: blankLedger(params.yeni), nonce: Date.now() });
  }, [params.yeni]);
  useEffect(() => {
    if (params.duzenle) setWantEdit(Number(params.duzenle));
  }, [params.duzenle]);
  useEffect(() => {
    if (!params.tur && !params.kategori && !params.cari && !params.from) return;
    setFilters({ ...EMPTY_FILTERS, type: params.tur === "income" || params.tur === "expense" ? params.tur : "", category: params.kategori || "", query: params.cari || "" });
    if (params.from && params.to) period.setCustom({ from: params.from, to: params.to });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.tur, params.kategori, params.cari, params.from, params.to]);

  const query = useQuery({ queryKey: [...KEY, range.from, range.to], queryFn: () => getLedger({ from: range.from || undefined, to: range.to || undefined }) });
  const contacts = useQuery({ queryKey: ["admin", "tools", "contacts"], queryFn: getToolContacts, staleTime: 5 * 60_000 });
  const postable = useQuery({ queryKey: ["admin", "finance", "accounts", "postable"], queryFn: () => listAccounts({ postable: true }), retry: false });
  const accounts = useMemo(() => (postable.data?.items || []).filter((a) => !a.archived), [postable.data]);
  const accountName = (id: string | number) => accounts.find((a) => String(a.id) === String(id))?.name || `Hesap #${id}`;
  const refresh = useRefresh(() => query.refetch(), { refreshing: query.isRefetching });

  const items = useMemo(() => query.data?.items || [], [query.data]);
  const filtered = useMemo(() => filterLedger(items, filters), [items, filters]);
  const sums = useMemo(() => ledgerTotals(filtered), [filtered]);
  const categories = useMemo(() => [...new Set(items.map((e) => e.category).filter(Boolean) as string[])], [items]);
  const parties = useMemo(
    () => [...new Set([...items.map((e) => e.party), ...(contacts.data?.items || []).map((c) => c.company || c.name)].filter(Boolean) as string[])],
    [items, contacts.data]
  );
  const pendingAll = useMemo(() => items.filter((e) => e.status === "pending"), [items]);
  const accountIds = [...new Set([...accounts.map((a) => String(a.id)), ...items.filter((e) => e.account_id).map((e) => String(e.account_id))])];

  const seg: Seg = filters.status === "pending" ? "pending" : filters.type === "income" ? "income" : filters.type === "expense" ? "expense" : "all";
  const setSeg = (next: Seg) =>
    setFilters((f) => ({
      ...f,
      type: next === "income" || next === "expense" ? next : "",
      status: next === "pending" ? "pending" : f.status === "pending" ? "" : f.status,
    }));

  const listed = useMemo(
    () => (seg === "pending" ? [...filtered].sort((a, b) => (a.due_date || "9999").localeCompare(b.due_date || "9999")) : filtered),
    [filtered, seg]
  );

  const invalidate = [[...KEY], ["admin", "finance"], ["admin", "tools"]];
  const save = useAdminMutation(({ body, id }: { body: LedgerBody; id?: number | null }) => (id ? updateLedgerEntry(id, body) : createLedgerEntry(body)), {
    success: (res, v) => {
      const item = res?.item;
      const posted = item?.account_id && item.status === "paid" ? ` Hesaba işlendi: ${accountName(item.account_id)}.` : "";
      return `${v.id ? "Kayıt güncellendi." : "Kayıt eklendi."}${posted}`;
    },
    invalidate,
    silentError: true,
  });

  const open = (initial: FormValues, id?: number) => setEditor({ initial, id, nonce: Date.now() });

  // Özet'teki satır ya da başka ekranlardan ?duzenle=<id>: kayıt dönemde yoksa dönem "Son 12 ay"a genişler.
  useEffect(() => {
    if (wantEdit == null || query.isLoading || query.isFetching) return;
    const entry = items.find((x) => x.id === wantEdit);
    if (entry) {
      open(ledgerToForm(entry), entry.id);
      setWantEdit(null);
    } else if (period.kind !== "last_12" && period.kind !== "all") period.choose("last_12");
    else setWantEdit(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantEdit, items, query.isLoading, query.isFetching, period.kind]);

  const after = () => Promise.all(invalidate.map((key) => qc.invalidateQueries({ queryKey: key })));

  /* ---- tek dokunuş eylemleri (geri al toast'uyla) ---- */
  const markPaid = async (e: LedgerEntry) => {
    try {
      await updateLedgerEntry(e.id, { status: "paid", entry_date: todayKey() });
      await after();
      toast.show({
        message: e.type === "income" ? "Tahsil edildi olarak işaretlendi." : "Ödendi olarak işaretlendi.",
        tone: "success",
        duration: 5000,
        action: { label: "Geri al", onPress: () => void updateLedgerEntry(e.id, { status: "pending", entry_date: e.entry_date, due_date: e.due_date }).then(() => after()).catch((x) => toast.show({ message: errorText(x), tone: "danger" })) },
      });
    } catch (x) {
      toast.show({ message: errorText(x), tone: "danger" });
    }
  };
  const removeWithUndo = async (e: LedgerEntry) => {
    try {
      await removeLedgerEntry(e.id);
      await after();
      toast.show({
        message: `"${e.description || LEDGER_TYPE_LABELS[e.type]}" silindi.`,
        tone: "neutral",
        duration: 6000,
        action: { label: "Geri al", onPress: () => void createLedgerEntry(bodyOf(e)).then(() => after()).catch((x) => toast.show({ message: errorText(x), tone: "danger" })) },
      });
    } catch (x) {
      toast.show({ message: errorText(x), tone: "danger" });
    }
  };
  const askRemove = async (e: LedgerEntry) => {
    if (await confirmAction({ title: "Kayıt silinsin mi?", message: `"${e.description || LEDGER_TYPE_LABELS[e.type]}" silinecek.`, confirmLabel: "Sil", destructive: true })) {
      setEditor(null);
      void removeWithUndo(e);
    }
  };

  const exportCsv = () => void shareCsv(`hareketler-${range.from || "tum"}-${range.to || "kayitlar"}.csv`, ledgerCsv(filtered));
  const activeCount = [filters.status && filters.status !== "pending" ? 1 : 0, filters.category ? 1 : 0, filters.account ? 1 : 0].reduce((a, b) => a + b, 0);
  const statusLabel = (s: LedgerFilters["status"]) => ({ "": "", paid: "Gerçekleşen", pending: "Bekleyen", overdue: "Vadesi geçen" })[s];

  return (
    <AdminScreen
      app="muhasebe"
      title="Hareketler"
      subtitle="Kişisel gelir-gider defteri"
      scroll={false}
      actions={filtered.length ? [{ icon: "share-outline", accessibilityLabel: "Kayıtları CSV olarak paylaş", onPress: exportCsv }] : undefined}
    >
      <ScrollView stickyHeaderIndices={[0]} refreshControl={refresh.control} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {/* Yapışkan: ay gezgini + dönem toplamları */}
        <View style={styles.sticky}>
          <PeriodBar period={period} />
          <View style={styles.totals} accessible accessibilityLabel={`Gelir ${money(sums.income)}, gider ${money(sums.expense)}, net ${money(sums.net)}`}>
            <Total label="Gelir" value={money(sums.income)} color={colors.win} />
            <View style={styles.divider} />
            <Total label="Gider" value={money(sums.expense)} color={colors.danger} />
            <View style={styles.divider} />
            <Total label={sums.net >= 0 ? "Net kâr" : "Net zarar"} value={money(sums.net)} color={sums.net >= 0 ? colors.win : colors.danger} />
          </View>
        </View>

        <View style={styles.body}>
          <View style={styles.searchRow}>
            <View style={styles.flex}>
              <Input variant="search" leadingIcon="search" value={filters.query} onChangeText={(q) => setFilters((f) => ({ ...f, query: q }))} placeholder="Açıklama, cari, belge no…" autoCapitalize="none" />
            </View>
            <Touchable feedback="icon" haptic="selection" onPress={() => setFilterSheet(true)} style={[styles.filterBtn, activeCount ? styles.filterOn : null]} accessibilityRole="button" accessibilityLabel={activeCount ? `Süzgeçler, ${activeCount} etkin` : "Süzgeçler"}>
              <Ionicons name="options-outline" size={22} color={activeCount ? APP.accent : colors.textPrimary} />
              {activeCount ? <View style={styles.filterDot} /> : null}
            </Touchable>
          </View>

          {activeCount ? (
            <View style={styles.chips}>
              {filters.status && filters.status !== "pending" ? <Chip label={statusLabel(filters.status)} size="sm" selected onDismiss={() => setFilters((f) => ({ ...f, status: "" }))} /> : null}
              {filters.category ? <Chip label={filters.category} size="sm" selected onDismiss={() => setFilters((f) => ({ ...f, category: "" }))} /> : null}
              {filters.account ? <Chip label={filters.account === "none" ? "Hesapsız" : accountName(filters.account)} size="sm" selected onDismiss={() => setFilters((f) => ({ ...f, account: "" }))} /> : null}
            </View>
          ) : null}

          <PillTabs
            items={[
              { key: "all", label: "Tümü" },
              { key: "income", label: "Gelir" },
              { key: "expense", label: "Gider" },
              { key: "pending", label: "Bekleyen", badge: pendingAll.length || undefined },
            ]}
            value={seg}
            onChange={setSeg}
          />

          {query.isLoading ? (
            <>
              <SkeletonListRow />
              <SkeletonListRow />
              <SkeletonListRow />
              <SkeletonListRow />
            </>
          ) : query.error ? (
            <Note tone="danger" text={errorText(query.error)} action={{ label: "Tekrar dene", onPress: () => void query.refetch() }} />
          ) : listed.length ? (
            <>
              {seg === "pending" ? (
                <Lines>{listed.map((e) => rowOf(e))}</Lines>
              ) : (
                groupByDay(listed).map((group) => (
                  <View key={group.day} style={styles.dayGroup}>
                    <View style={styles.dayHead}>
                      <Text style={styles.dayTitle} {...textScale.dense}>
                        {upperTR(formatDate(group.day, false))}
                      </Text>
                      <Text style={[styles.dayNet, { color: group.net >= 0 ? colors.win : colors.danger }]} {...textScale.badge}>
                        {money(group.net, { signed: true })}
                      </Text>
                    </View>
                    <Lines>{group.items.map((e) => rowOf(e))}</Lines>
                  </View>
                ))
              )}
              {hint ? (
                <Touchable feedback="row" onPress={() => setHint(false)} style={styles.hint} accessibilityRole="button" accessibilityLabel="İpucunu kapat">
                  <Ionicons name="swap-horizontal" size={16} color={colors.textTertiary} />
                  <Text style={styles.hintText} {...textScale.dense}>
                    Sağa kaydır: ödendi · sola kaydır: sil · dokun: ayrıntı
                  </Text>
                </Touchable>
              ) : null}
            </>
          ) : (
            <EmptyState
              icon="receipt-outline"
              title={items.length ? "Süzgece uyan kayıt yok" : "Bu dönemde kayıt yok"}
              body={items.length ? "Süzgeçleri değiştirip yeniden deneyin." : "Alt çubuktaki (+) ile ilk gelir ya da giderinizi ekleyin."}
              action={items.length ? { label: "Süzgeçleri temizle", onPress: () => setFilters(EMPTY_FILTERS) } : undefined}
              variant="inline"
            />
          )}
        </View>
      </ScrollView>

      <ActionSheet
        visible={menu != null}
        onClose={() => setMenu(null)}
        title={menu ? menu.description || LEDGER_TYPE_LABELS[menu.type] : undefined}
        actions={
          menu
            ? [
                { label: menu.type === "income" ? "Tahsil edildi" : "Ödendi", icon: "checkmark-circle-outline", hidden: menu.status !== "pending", onPress: () => void markPaid(menu) },
                { label: "Benzerini ekle", icon: "copy-outline", onPress: () => open(ledgerToForm(menu, { id: undefined, entry_date: todayKey(), status: "paid", due_date: "" })) },
                { label: "Düzenle", icon: "create-outline", onPress: () => open(ledgerToForm(menu), menu.id) },
                { label: "Sil", icon: "trash-outline", danger: true, onPress: () => void removeWithUndo(menu) },
              ]
            : []
        }
      />

      <FilterSheet
        visible={filterSheet}
        onClose={() => setFilterSheet(false)}
        filters={filters}
        onChange={setFilters}
        categories={categories}
        accounts={accountIds.map((id) => ({ key: id, label: accountName(id) }))}
        count={filtered.length}
      />

      <DetailSheet
        entry={detail}
        accountName={accountName}
        onClose={() => setDetail(null)}
        onEdit={(e) => {
          setDetail(null);
          open(ledgerToForm(e), e.id);
        }}
        onPaid={(e) => {
          setDetail(null);
          void markPaid(e);
        }}
      />

      {editor ? (
        <LedgerEntrySheet
          key={editor.nonce}
          visible
          onClose={() => setEditor(null)}
          initial={editor.initial}
          editingId={editor.id}
          categories={categories}
          parties={parties}
          accounts={accounts}
          accountName={accountName}
          onSubmit={(body, id) => save.mutateAsync({ body, id })}
          onDelete={editor.id ? () => { const e = items.find((x) => x.id === editor.id); if (e) void askRemove(e); } : undefined}
        />
      ) : null}
    </AdminScreen>
  );

  function rowOf(e: LedgerEntry) {
    return (
      <SwipeRow
        key={e.id}
        right={e.status === "pending" ? { label: e.type === "income" ? "Tahsil et" : "Öde", icon: "checkmark-circle", onTrigger: () => void markPaid(e) } : undefined}
        left={{ label: "Sil", icon: "trash-outline", onTrigger: () => void removeWithUndo(e) }}
      >
        <LedgerCard entry={e} accountName={accountName} onPress={() => setDetail(e)} onLongPress={() => setMenu(e)} />
      </SwipeRow>
    );
  }
}

function Total({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={styles.total}>
      <Text style={styles.totalLabel} {...textScale.badge}>
        {upperTR(label)}
      </Text>
      <Text style={[styles.totalValue, { color }]} numberOfLines={1} adjustsFontSizeToFit {...textScale.badge}>
        {value}
      </Text>
    </View>
  );
}

/* ------------------------------- süzgeç sayfası ------------------------------- */

function FilterSheet({
  visible,
  onClose,
  filters,
  onChange,
  categories,
  accounts,
  count,
}: {
  visible: boolean;
  onClose: () => void;
  filters: LedgerFilters;
  onChange: (f: LedgerFilters) => void;
  categories: string[];
  accounts: { key: string; label: string }[];
  count: number;
}) {
  const set = (patch: Partial<LedgerFilters>) => onChange({ ...filters, ...patch });
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Süzgeçler"
      snap="content"
      footer={
        <View style={styles.sheetFooter}>
          <Button label="Temizle" variant="secondary" onPress={() => onChange({ ...EMPTY_FILTERS, query: filters.query })} style={styles.flex} />
          <Button label={`${count} kaydı göster`} onPress={onClose} style={styles.flexWide} />
        </View>
      }
    >
      <View style={styles.sheet}>
        <Text style={styles.sheetLabel} {...textScale.badge}>TÜR</Text>
        <PillTabs
          items={[{ key: "", label: "Tümü" }, { key: "income", label: "Gelir" }, { key: "expense", label: "Gider" }]}
          value={filters.type}
          onChange={(k) => set({ type: k as LedgerFilters["type"] })}
        />
        <Text style={styles.sheetLabel} {...textScale.badge}>DURUM</Text>
        <PillTabs
          scroll
          items={[{ key: "", label: "Tümü" }, { key: "paid", label: "Gerçekleşen" }, { key: "pending", label: "Bekleyen" }, { key: "overdue", label: "Vadesi geçen" }]}
          value={filters.status}
          onChange={(k) => set({ status: k as LedgerFilters["status"] })}
        />
        {categories.length ? (
          <>
            <Text style={styles.sheetLabel} {...textScale.badge}>KATEGORİ</Text>
            <PillTabs scroll items={[{ key: "", label: "Tümü" }, ...categories.map((c) => ({ key: c, label: c })), { key: "Diğer", label: "Diğer" }]} value={filters.category} onChange={(k) => set({ category: k })} />
          </>
        ) : null}
        {accounts.length ? (
          <>
            <Text style={styles.sheetLabel} {...textScale.badge}>HESAP</Text>
            <PillTabs scroll items={[{ key: "", label: "Tümü" }, { key: "none", label: "Hesapsız" }, ...accounts.map((a) => ({ key: a.key, label: a.label }))]} value={filters.account} onChange={(k) => set({ account: k })} />
          </>
        ) : null}
      </View>
    </BottomSheet>
  );
}

/* ------------------------------- ayrıntı sayfası ------------------------------- */

function DetailSheet({ entry, accountName, onClose, onEdit, onPaid }: { entry: LedgerEntry | null; accountName: (id: number) => string; onClose: () => void; onEdit: (e: LedgerEntry) => void; onPaid: (e: LedgerEntry) => void }) {
  const e = entry;
  const method = e ? LEDGER_METHODS.find((m) => m.key === e.method)?.label : null;
  const overdue = e ? isLedgerOverdue(e) : false;
  const rows: [string, string | null][] = e
    ? [
        ["Tür", LEDGER_TYPE_LABELS[e.type]],
        ["Kategori", e.category],
        ["Cari", e.party],
        ["İşlem tarihi", formatDate(e.entry_date)],
        ["Vade", e.due_date ? formatDate(e.due_date) : null],
        ["Durum", overdue ? "Vadesi geçti" : LEDGER_STATUS_BY_TYPE[e.type][e.status]],
        ["Hesap", e.account_id ? accountName(e.account_id) : null],
        ["Ödeme yöntemi", method || null],
        ["KDV", e.vat_rate ? `%${e.vat_rate} · matrah ${money(e.net_amount)}` : null],
        ["Belge no", e.document_no],
        ["Not", e.note],
      ]
    : [];
  return (
    <BottomSheet
      visible={e != null}
      onClose={onClose}
      title={e ? e.description || LEDGER_TYPE_LABELS[e.type] : undefined}
      snap="content"
      footer={
        e ? (
          <View style={styles.sheetFooter}>
            {e.status === "pending" ? <Button label={e.type === "income" ? "Tahsil et" : "Öde"} icon="checkmark" variant="secondary" onPress={() => onPaid(e)} style={styles.flex} /> : null}
            <Button label="Düzenle" icon="create-outline" onPress={() => onEdit(e)} style={styles.flexWide} />
          </View>
        ) : undefined
      }
    >
      {e ? (
        <View style={styles.sheet}>
          <Text style={[styles.detailAmount, { color: e.type === "income" ? colors.win : colors.danger }]} numberOfLines={1} adjustsFontSizeToFit {...textScale.badge}>
            {e.type === "income" ? "+" : "−"}
            {money(e.amount)}
          </Text>
          {rows
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <View key={k} style={styles.detailRow}>
                <Text style={styles.detailKey} {...textScale.dense}>
                  {k}
                </Text>
                <Text style={styles.detailVal} {...textScale.dense}>
                  {v}
                </Text>
              </View>
            ))}
        </View>
      ) : null}
    </BottomSheet>
  );
}

function LedgerCard({ entry: e, accountName, onPress, onLongPress }: { entry: LedgerEntry; accountName: (id: number) => string; onPress: () => void; onLongPress: () => void }) {
  const overdue = isLedgerOverdue(e);
  const method = LEDGER_METHODS.find((m) => m.key === e.method)?.label;
  const visual = categoryVisual(e.category, e.type);
  return (
    <LineRow
      icon={visual.icon}
      tone={visual.tone}
      title={e.description || LEDGER_TYPE_LABELS[e.type]}
      sub={[e.category, e.party].filter(Boolean).join(" · ") || null}
      meta={[method, e.account_id ? accountName(e.account_id) : null, e.vat_rate ? `KDV %${e.vat_rate}` : null].filter(Boolean).join(" · ") || null}
      value={`${e.type === "income" ? "+" : "−"}${money(e.amount)}`}
      valueTone={e.type === "income" ? "win" : "danger"}
      valueSub={e.status === "pending" && e.due_date ? `Vade ${formatDate(e.due_date, false)}` : null}
      badge={e.status === "paid" ? null : { label: overdue ? "Vadesi geçti" : LEDGER_STATUS_BY_TYPE[e.type][e.status], tone: overdue ? "danger" : "warn" }}
      stripe={overdue ? colors.danger : null}
      onPress={onPress}
      onLongPress={onLongPress}
    />
  );
}

/** Kayıtları gün gün toplar (sıra korunur); her günün net toplamıyla. */
function groupByDay(entries: LedgerEntry[]) {
  const map = new Map<string, { day: string; items: LedgerEntry[]; net: number }>();
  const sorted = [...entries].sort((a, b) => (b.entry_date || "").localeCompare(a.entry_date || "") || b.id - a.id);
  for (const e of sorted) {
    const day = e.entry_date || "";
    const group = map.get(day) ?? { day, items: [], net: 0 };
    group.items.push(e);
    group.net += (e.type === "income" ? 1 : -1) * e.amount;
    map.set(day, group);
  }
  return [...map.values()];
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flexWide: { flex: 2 },
  content: { paddingBottom: space.giant * 2 },
  sticky: { gap: space.sm, paddingHorizontal: layout.screenPadding, paddingTop: space.sm, paddingBottom: space.sm, backgroundColor: colors.bg },
  totals: { flexDirection: "row", alignItems: "center", paddingVertical: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  total: { flex: 1, alignItems: "center", gap: space.xxs, paddingHorizontal: space.xs },
  totalLabel: { ...type.micro, color: colors.textTertiary },
  totalValue: { ...type.metricSm },
  divider: { width: hairline, alignSelf: "stretch", backgroundColor: colors.separator },
  body: { gap: space.md, paddingHorizontal: layout.screenPadding, paddingTop: space.xs },
  searchRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  filterBtn: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  filterOn: { backgroundColor: APP.accentSoft, borderColor: APP.accent },
  filterDot: { position: "absolute", top: 8, right: 9, width: 8, height: 8, borderRadius: radius.pill, backgroundColor: APP.accent },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  dayGroup: { gap: space.xs },
  dayHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space.xs, paddingTop: space.xs },
  dayTitle: { ...type.overline, color: colors.textTertiary },
  dayNet: { ...type.numSmStrong },
  hint: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm },
  hintText: { ...type.caption, color: colors.textTertiary },
  sheet: { gap: space.md, paddingBottom: space.md },
  sheetLabel: { ...type.overline, color: colors.textTertiary },
  sheetFooter: { flexDirection: "row", gap: space.sm },
  detailAmount: { ...type.scoreHero, textAlign: "center" },
  detailRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.lg, minHeight: 44, borderTopWidth: hairline, borderTopColor: colors.separator },
  detailKey: { ...type.bodySm, color: colors.textTertiary },
  detailVal: { ...type.h4, color: colors.textPrimary, flexShrink: 1, textAlign: "right" },
});
