/**
 * TEKLİFLER ve SPONSORLUK (web proposals/Proposals.js, ProposalEditor.js,
 * Sponsorship.js). Teklif: liste + durum süzgeci + canlı toplamlı düzenleyici,
 * tek dokunuşla durum akışı, revize / kopyala / sil, paylaşım bağlantısı,
 * e-posta (cihaz posta uygulaması + gönderim kaydı). Sponsorluk: paketler,
 * özellik matrisi, anlaşmalar, sunumlar.
 *
 * Sunum tasarımcısı ve HTML önizleme web panelinde kalır (paylaşım bağlantısı
 * telefondan da açılır).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useEffect, useMemo, useState } from "react";
import { Linking, Share, StyleSheet, Text, TextInput, View } from "react-native";

import { ActionSheet, FormFields, FormSheet, confirmAction, validateFields, type FieldDef, type FormValues, type SheetAction } from "@/components/admin";
import { CountFormatted } from "@/components/admin/tools/charts/CountText";
import { GrowBar } from "@/components/admin/tools/charts/MiniTrend";
import { SwipeRow } from "@/components/admin/tools/SwipeRow";
import { BottomSheet, Button, Chip, ChipGroup, EmptyState, ErrorState, SegmentedControl, SkeletonCard, Touchable, withAlpha } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { formatDay } from "@/lib/admin/lifecycleUtils";
import { DEAL_STATUS, OPEN_PROPOSAL, PLAN_PRESETS, PROPOSAL_STATUS, TIERS, VAT_RATES, computeTotals, daysLeft, emptyItem, packageItem, parseAmount, salesMoney } from "@/lib/admin/salesUtils";
import {
  createDeal,
  createFeature,
  createPackage,
  createProposal,
  createShare,
  duplicatePackage,
  duplicatePresentation,
  duplicateProposal,
  getProposal,
  getSales,
  mailLog,
  removeDeal,
  removeFeature,
  removePackage,
  removePresentation,
  removeProposal,
  reviseProposal,
  salesKeys,
  salesStarter,
  setProposalStatus,
  updateDeal,
  updatePackage,
  updateProposal,
  type DealStatus,
  type Proposal,
  type ProposalItem,
  type ProposalStatus,
  type SalesDeal,
  type SalesPackage,
  type SalesSummary,
} from "@/lib/api/admin/projectProposals";
import { colors, fonts, hairline, radius, space, textScale, type } from "@/theme";

import { useProject } from "./ProjectContext";
import { Muted } from "./ui";

function useSales() {
  const { id } = useProject();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: salesKeys.summary(id), queryFn: () => getSales(id), enabled: id > 0 });
  const reload = () => queryClient.invalidateQueries({ queryKey: salesKeys.summary(id) });
  return { data: query.data ?? null, loading: query.isLoading, error: query.error, reload, refetch: () => query.refetch() };
}

function Gate({ s, children }: { s: ReturnType<typeof useSales>; children: (d: SalesSummary) => React.ReactNode }) {
  if (!s.data) return s.error ? <ErrorState error={s.error} onRetry={() => void s.refetch()} variant="inline" /> : <><SkeletonCard /><SkeletonCard /></>;
  return <>{children(s.data)}</>;
}

function Kpi({ label, value, format, tone }: { label: string; value: number; format?: (n: number) => string; tone?: string }) {
  return (
    <View style={styles.kpi}>
      <CountFormatted value={value} format={format ?? ((n) => String(Math.round(n)))} style={[styles.kpiValue, tone ? { color: tone } : null]} />
      <Text style={styles.muted} numberOfLines={1} {...textScale.badge}>{label}</Text>
    </View>
  );
}

function StatusPill({ status }: { status: ProposalStatus }) {
  const m = PROPOSAL_STATUS[status];
  return (
    <View style={[styles.pill, { backgroundColor: withAlpha(m.color, 0.14) }]}>
      <Ionicons name={m.icon} size={12} color={m.color} />
      <Text style={[styles.pillText, { color: m.color }]} {...textScale.badge}>{m.label}</Text>
    </View>
  );
}

/* ============================== TEKLİFLER ============================== */

export function Proposals() {
  const { id, canEdit, notify, compose, data: project } = useProject();
  const s = useSales();
  const [filter, setFilter] = useState("open");
  const [editing, setEditing] = useState<Proposal | "new" | null>(null);
  const [open, setOpen] = useState<Proposal | null>(null);

  useEffect(() => {
    if (compose?.kind === "proposal" && canEdit) setEditing("new");
  }, [compose?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Gate s={s}>
      {(d) => {
        const list = d.proposals.filter((p) => (filter === "all" ? true : filter === "open" ? OPEN_PROPOSAL.includes(p.status) : p.status === filter));
        const accepted = d.proposals.filter((p) => p.status === "accepted");
        return (
          <View style={styles.wrap}>
            <View style={styles.kpis}>
              <Kpi label="Açık teklif" value={d.stats.open_proposals} />
              <Kpi label="Kabul edilen" value={d.stats.accepted_value} format={(n) => salesMoney(n, { round: true })} tone={colors.win} />
              <Kpi label="Satılan paket" value={d.stats.sold_count} />
            </View>
            <SegmentedControl
              items={[
                { key: "open", label: "Açık" },
                { key: "accepted", label: "Kabul" },
                { key: "rejected", label: "Red" },
                { key: "all", label: "Tümü" },
              ]}
              value={filter}
              onChange={setFilter}
              size="sm"
            />
            {!list.length ? (
              <EmptyState
                variant="inline"
                icon="document-text-outline"
                title={d.proposals.length ? "Bu süzgeçte teklif yok" : "Henüz teklif yok"}
                body="Sponsor ya da müşteri adaylarına KDV'li, ödeme planlı teklif hazırlayın; durumunu buradan izleyin."
                action={canEdit ? { label: "Teklif hazırla", onPress: () => setEditing("new") } : undefined}
              />
            ) : (
              list.map((p) => {
                const left = daysLeft(p.valid_until);
                return (
                  <SwipeRow
                    key={p.id}
                    rounded
                    right={canEdit && OPEN_PROPOSAL.includes(p.status) ? { label: "Kabul", icon: "checkmark-circle-outline", color: colors.win, onTrigger: () => void quickStatus(p, "accepted") } : undefined}
                    left={canEdit ? { label: "Sil", icon: "trash-outline", color: colors.danger, onTrigger: () => void remove(p) } : undefined}
                  >
                    <Touchable onPress={() => setOpen(p)} style={styles.row} accessibilityRole="button" accessibilityLabel={`${p.display_number} ${p.title}, ${PROPOSAL_STATUS[p.status].label}`}>
                      <View style={styles.flex}>
                        <Text style={styles.title} numberOfLines={1} {...textScale.dense}>{p.title || "Başlıksız teklif"}</Text>
                        <Text style={styles.muted} numberOfLines={1} {...textScale.dense}>
                          {p.display_number} · {p.recipient_company || p.recipient_name || p.lead_name || "Alıcı yok"}
                        </Text>
                        <View style={styles.meta}>
                          <StatusPill status={p.status} />
                          {left != null && OPEN_PROPOSAL.includes(p.status) ? (
                            <Text style={[styles.muted, left < 0 ? { color: colors.danger } : null]} {...textScale.badge}>
                              {left < 0 ? `${-left} gün geçti` : left === 0 ? "Bugün bitiyor" : `${left} gün kaldı`}
                            </Text>
                          ) : null}
                        </View>
                      </View>
                      <Text style={styles.amount} {...textScale.dense}>{salesMoney(p.total, { round: true })}</Text>
                    </Touchable>
                  </SwipeRow>
                );
              })
            )}
            {accepted.length ? <Muted>{accepted.length} kabul edilen teklif sponsorluk / gelir kayıtlarına bağlanır.</Muted> : null}

            <ProposalEditor
              target={editing}
              onClose={() => setEditing(null)}
              onSaved={() => { void s.reload(); setEditing(null); }}
            />
            <ProposalSheet proposal={open} onClose={() => setOpen(null)} onEdit={(p) => { setOpen(null); setEditing(p); }} onChanged={() => void s.reload()} />
          </View>
        );

        async function quickStatus(p: Proposal, status: ProposalStatus) {
          try {
            await setProposalStatus(id, p.id, { status });
            void s.reload();
            notify(`Teklif ${PROPOSAL_STATUS[status].label.toLocaleLowerCase("tr-TR")}.`);
          } catch (err) {
            notify(errorText(err, "Durum değiştirilemedi."), "danger");
          }
        }
        async function remove(p: Proposal) {
          if (!(await confirmAction({ title: "Teklif silinsin mi?", message: p.display_number, confirmLabel: "Sil", destructive: true }))) return;
          try {
            await removeProposal(id, p.id);
            void s.reload();
            notify("Teklif silindi.");
          } catch (err) {
            notify(errorText(err, "Silinemedi."), "danger");
          }
        }
      }}
    </Gate>
  );
  void project;
}

/* ---------------------------- teklif ayrıntısı ---------------------------- */

function ProposalSheet({ proposal, onClose, onEdit, onChanged }: { proposal: Proposal | null; onClose: () => void; onEdit: (p: Proposal) => void; onChanged: () => void }) {
  const { id, canEdit, notify } = useProject();
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const detail = useQuery({
    queryKey: salesKeys.proposal(id, proposal?.id ?? 0),
    queryFn: () => getProposal(id, proposal!.id),
    enabled: Boolean(proposal),
  });
  const p = detail.data?.item ?? proposal;
  if (!proposal || !p) return null;

  const status = async (next: ProposalStatus) => {
    setBusy(true);
    try {
      await setProposalStatus(id, p.id, { status: next });
      onChanged();
      void detail.refetch();
      notify(`Durum: ${PROPOSAL_STATUS[next].label}.`);
    } catch (err) {
      notify(errorText(err, "Durum değiştirilemedi."), "danger");
    } finally {
      setBusy(false);
    }
  };
  const share = async () => {
    try {
      const res = await createShare(id, { kind: "proposal", ref_id: p.id, lead_id: p.lead_id });
      await Share.share({ message: `${p.title}\n${res.item.url}`, url: res.item.url });
      if (p.status === "draft") void status("sent");
    } catch (err) {
      notify(errorText(err, "Bağlantı oluşturulamadı."), "danger");
    }
  };
  const mail = async () => {
    if (!p.recipient_email) {
      notify("Alıcının e-postası yok; teklifi düzenleyip ekleyin.", "danger");
      return;
    }
    try {
      const res = await createShare(id, { kind: "proposal", ref_id: p.id, lead_id: p.lead_id });
      const subject = `${p.title} - ${p.display_number}`;
      const body = `Merhaba ${p.recipient_name || ""},\n\nTeklifimize aşağıdaki bağlantıdan ulaşabilirsiniz:\n${res.item.url}\n\nİyi çalışmalar.`;
      await Linking.openURL(`mailto:${p.recipient_email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`);
      void mailLog(id, { lead_id: p.lead_id, to_email: p.recipient_email, to_name: p.recipient_name, subject, transport: "mailto" }).catch(() => undefined);
      if (p.status === "draft") void status("sent");
    } catch (err) {
      notify(errorText(err, "E-posta hazırlanamadı."), "danger");
    }
  };
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      onChanged();
      notify(ok);
    } catch (err) {
      notify(errorText(err, "İşlem yapılamadı."), "danger");
    }
  };
  const next: ProposalStatus[] = p.status === "draft" ? ["sent"] : p.status === "accepted" || p.status === "rejected" ? [] : ["accepted", "rejected", "revision"];
  const actions: SheetAction[] = [
    { label: "Düzenle", icon: "create-outline", hidden: !canEdit, onPress: () => onEdit(p) },
    { label: "Yeni revizyon", icon: "refresh-outline", hidden: !canEdit, onPress: () => void act(() => reviseProposal(id, p.id), "Revizyon oluşturuldu.") },
    { label: "Kopyasını oluştur", icon: "copy-outline", hidden: !canEdit, onPress: () => void act(() => duplicateProposal(id, p.id), "Teklif kopyalandı.") },
    { label: "Taslağa al", icon: "create-outline", hidden: !canEdit || p.status === "draft", onPress: () => void status("draft") },
    {
      label: "Sil",
      icon: "trash-outline",
      danger: true,
      hidden: !canEdit,
      onPress: async () => {
        if (!(await confirmAction({ title: "Teklif silinsin mi?", message: p.display_number, confirmLabel: "Sil", destructive: true }))) return;
        await act(() => removeProposal(id, p.id), "Teklif silindi.");
        onClose();
      },
    },
  ];
  const items = detail.data?.item.items ?? [];
  const logs = detail.data?.mail_log ?? [];
  return (
    <BottomSheet
      visible
      onClose={onClose}
      title={p.display_number}
      snap="full"
      footer={
        <View style={styles.footer}>
          <Button label="Bağlantıyı paylaş" icon="share-outline" variant="secondary" onPress={() => void share()} />
          <Button label="E-posta" icon="mail-outline" variant="secondary" onPress={() => void mail()} />
          {canEdit ? <Button label="Diğer" icon="ellipsis-horizontal" variant="ghost" onPress={() => setMenu(true)} /> : null}
        </View>
      }
    >
      <View style={styles.wrap}>
        <Text style={styles.big} {...textScale.dense}>{p.title}</Text>
        <View style={styles.meta}>
          <StatusPill status={p.status} />
          <Text style={styles.muted} {...textScale.dense}>
            {p.recipient_company || p.recipient_name || "Alıcı yok"}
            {p.valid_until ? ` · geçerlilik ${formatDay(p.valid_until)}` : ""}
          </Text>
        </View>
        {canEdit && next.length ? (
          <ChipGroup contentPadding={0}>
            {next.map((st) => (
              <Chip key={st} label={st === "sent" ? "Gönderildi say" : PROPOSAL_STATUS[st].label} icon={PROPOSAL_STATUS[st].icon} onPress={() => void status(st)} disabled={busy} />
            ))}
          </ChipGroup>
        ) : null}
        <View style={styles.box}>
          {items.map((it, i) => (
            <View key={i} style={styles.line}>
              <Text style={[styles.title, styles.flex]} numberOfLines={2} {...textScale.dense}>{it.description || "Kalem"}</Text>
              <Text style={styles.muted} {...textScale.dense}>{it.quantity} × {salesMoney(it.unit_price, { round: true })}</Text>
            </View>
          ))}
          <View style={styles.line}><Text style={styles.muted} {...textScale.dense}>Ara toplam</Text><Text style={styles.title} {...textScale.dense}>{salesMoney(p.net_total)}</Text></View>
          <View style={styles.line}><Text style={styles.muted} {...textScale.dense}>KDV</Text><Text style={styles.title} {...textScale.dense}>{salesMoney(p.vat_total)}</Text></View>
          <View style={styles.line}><Text style={styles.title} {...textScale.dense}>Genel toplam</Text><Text style={styles.amount} {...textScale.dense}>{salesMoney(p.total)}</Text></View>
        </View>
        {p.payment_plan?.length ? (
          <View style={styles.box}>
            <Text style={styles.sub} {...textScale.dense}>Ödeme planı</Text>
            {p.payment_plan.map((r, i) => (
              <View key={i} style={styles.line}>
                <Text style={[styles.title, styles.flex]} {...textScale.dense}>{r.label}</Text>
                <Text style={styles.muted} {...textScale.dense}>%{r.percent}{r.due_date ? ` · ${formatDay(r.due_date)}` : ""}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {p.revisions?.length ? <Muted>{p.revisions.length} önceki revizyon kayıtlı.</Muted> : null}
        {logs.length ? (
          <View style={styles.box}>
            <Text style={styles.sub} {...textScale.dense}>E-posta geçmişi</Text>
            {logs.slice(0, 5).map((l) => (
              <Text key={l.id} style={styles.muted} numberOfLines={1} {...textScale.dense}>{formatDay(l.created_at)} · {l.to_email} · {l.status}</Text>
            ))}
          </View>
        ) : null}
      </View>
      <ActionSheet visible={menu} onClose={() => setMenu(false)} title={p.display_number} actions={actions} />
    </BottomSheet>
  );
}

/* ---------------------------- teklif düzenleyici ---------------------------- */

function ProposalEditor({ target, onClose, onSaved }: { target: Proposal | "new" | null; onClose: () => void; onSaved: () => void }) {
  const { id, data, notify } = useProject();
  const sales = useQuery({ queryKey: salesKeys.summary(id), queryFn: () => getSales(id), enabled: Boolean(target) });
  const isNew = target === "new";
  const full = useQuery({
    queryKey: salesKeys.proposal(id, !isNew && target ? target.id : 0),
    queryFn: () => getProposal(id, (target as Proposal).id),
    enabled: Boolean(target) && !isNew,
  });
  const [values, setValues] = useState<FormValues>({});
  const [items, setItems] = useState<ProposalItem[]>([emptyItem()]);
  const [plan, setPlan] = useState<{ label: string; percent: number | string | null; due_date: string | null }[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const ready = isNew || Boolean(full.data);

  useEffect(() => {
    if (!target || !ready) return;
    if (isNew) {
      setValues({ title: "", lead_id: null, recipient_name: "", recipient_company: "", recipient_email: "", valid_until: null, intro: "", terms: "", note: "" });
      setItems([emptyItem()]);
      setPlan([]);
    } else if (full.data) {
      const p = full.data.item;
      setValues({ title: p.title, lead_id: p.lead_id, recipient_name: p.recipient_name, recipient_company: p.recipient_company, recipient_email: p.recipient_email, valid_until: p.valid_until, intro: p.intro, terms: p.terms, note: p.note });
      setItems(p.items?.length ? p.items : [emptyItem()]);
      setPlan(p.payment_plan || []);
    }
    setErrors({});
  }, [target, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const fields: FieldDef[] = useMemo(
    () => [
      { key: "title", label: "Teklif başlığı", kind: "text", required: true, group: "Teklif" },
      {
        key: "lead_id",
        label: "Kişi / kurum (aday)",
        kind: "select",
        clearable: true,
        options: data.leads.map((l) => ({ value: l.id, label: l.company ? `${l.name} · ${l.company}` : l.name })),
        onChange: (v, vals) => {
          const l = data.leads.find((x) => x.id === v);
          return l ? { ...vals, lead_id: v, recipient_name: vals.recipient_name || l.name, recipient_company: vals.recipient_company || l.company || "", recipient_email: vals.recipient_email || l.email || "" } : undefined;
        },
      },
      { key: "recipient_name", label: "Alıcı adı", kind: "text", group: "Alıcı" },
      { key: "recipient_company", label: "Kurum", kind: "text" },
      { key: "recipient_email", label: "E-posta", kind: "email" },
      { key: "valid_until", label: "Geçerlilik tarihi", kind: "date", clearable: true },
      { key: "intro", label: "Giriş metni", kind: "multiline", group: "Metinler" },
      { key: "terms", label: "Koşullar", kind: "multiline" },
      { key: "note", label: "İç not", kind: "multiline" },
    ],
    [data.leads]
  );
  const totals = computeTotals(items);
  const planSum = plan.reduce((n, r) => n + (parseAmount(r.percent) ?? 0), 0);
  const setItem = (i: number, patch: Partial<ProposalItem>) => setItems((list) => list.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  const packages: SalesPackage[] = sales.data?.packages.filter((p) => p.active) ?? [];

  const submit = async () => {
    const found = validateFields(fields, values);
    setErrors(found);
    if (Object.keys(found).length) return;
    const clean = items.filter((it) => it.description.trim() || parseAmount(it.unit_price));
    if (!clean.length) {
      notify("En az bir kalem ekleyin.", "danger");
      return;
    }
    setBusy(true);
    try {
      const body = { ...values, items: clean, payment_plan: plan.filter((r) => r.label.trim()) };
      if (isNew) await createProposal(id, body);
      else await updateProposal(id, (target as Proposal).id, body);
      notify(isNew ? "Teklif oluşturuldu." : "Teklif kaydedildi.");
      onSaved();
    } catch (err) {
      notify(errorText(err, "Teklif kaydedilemedi."), "danger");
    } finally {
      setBusy(false);
    }
  };

  if (!target) return null;
  return (
    <BottomSheet
      visible
      onClose={busy ? () => undefined : onClose}
      title={isNew ? "Yeni teklif" : "Teklifi düzenle"}
      snap="full"
      footer={
        <View style={styles.footer}>
          <View style={styles.flex}>
            <Text style={styles.muted} {...textScale.badge}>Genel toplam</Text>
            <Text style={styles.amount} {...textScale.dense}>{salesMoney(totals.total)}</Text>
          </View>
          <Button label="Kaydet" icon="checkmark" onPress={() => void submit()} loading={busy} disabled={!ready} haptic="success" />
        </View>
      }
    >
      {!ready ? <SkeletonCard /> : (
        <View style={styles.wrap}>
          <FormFields fields={fields} values={values} onChange={setValues} errors={errors} grouped />

          <Text style={styles.sub} {...textScale.dense}>Kalemler</Text>
          {packages.length ? (
            <ChipGroup contentPadding={0}>
              {packages.map((pk) => (
                <Chip key={pk.id} label={`+ ${pk.name}`} size="sm" onPress={() => setItems((l) => [...l.filter((x) => x.description.trim() || parseAmount(x.unit_price)), packageItem(pk)])} />
              ))}
            </ChipGroup>
          ) : null}
          {items.map((it, i) => (
            <View key={i} style={styles.box}>
              <View style={styles.line}>
                <TextInput value={it.description} onChangeText={(t) => setItem(i, { description: t })} placeholder="Kalem açıklaması" placeholderTextColor={colors.textTertiary} style={[styles.input, styles.flex]} accessibilityLabel={`Kalem ${i + 1} açıklaması`} />
                {items.length > 1 ? (
                  <Touchable feedback="icon" haptic="light" onPress={() => setItems((l) => l.filter((_, j) => j !== i))} style={styles.tool} accessibilityRole="button" accessibilityLabel="Kalemi sil">
                    <Ionicons name="close" size={20} color={colors.textTertiary} />
                  </Touchable>
                ) : null}
              </View>
              <View style={styles.line}>
                <NumBox label="Adet" value={String(it.quantity ?? "")} onChange={(v) => setItem(i, { quantity: v })} />
                <NumBox label="Birim fiyat" value={String(it.unit_price ?? "")} onChange={(v) => setItem(i, { unit_price: v })} wide />
                <NumBox label="İskonto %" value={String(it.discount ?? "")} onChange={(v) => setItem(i, { discount: v })} />
              </View>
              <ChipGroup contentPadding={0}>
                {VAT_RATES.map((r) => (
                  <Chip key={r} label={`KDV %${r}`} size="sm" selected={Number(it.vat_rate) === r} onPress={() => setItem(i, { vat_rate: r })} />
                ))}
              </ChipGroup>
              <Text style={styles.muted} {...textScale.badge}>Satır toplamı {salesMoney(totals.lines[i]?.total)}</Text>
            </View>
          ))}
          <Button label="Kalem ekle" icon="add" variant="secondary" onPress={() => setItems((l) => [...l, emptyItem()])} />

          <View style={styles.box}>
            <View style={styles.line}><Text style={styles.muted} {...textScale.dense}>Ara toplam (net)</Text><Text style={styles.title} {...textScale.dense}>{salesMoney(totals.net_total)}</Text></View>
            <View style={styles.line}><Text style={styles.muted} {...textScale.dense}>KDV</Text><Text style={styles.title} {...textScale.dense}>{salesMoney(totals.vat_total)}</Text></View>
          </View>

          <Text style={styles.sub} {...textScale.dense}>Ödeme planı</Text>
          <ChipGroup contentPadding={0}>
            {PLAN_PRESETS.map((pr) => (
              <Chip key={pr.label} label={pr.label} size="sm" onPress={() => setPlan(pr.plan.map((r) => ({ ...r, due_date: null })))} />
            ))}
            {plan.length ? <Chip label="Temizle" size="sm" icon="close" onPress={() => setPlan([])} /> : null}
          </ChipGroup>
          {plan.map((r, i) => (
            <View key={i} style={styles.line}>
              <TextInput value={r.label} onChangeText={(t) => setPlan((l) => l.map((x, j) => (j === i ? { ...x, label: t } : x)))} style={[styles.input, styles.flex]} placeholder="Taksit adı" placeholderTextColor={colors.textTertiary} accessibilityLabel={`Taksit ${i + 1} adı`} />
              <NumBox label="%" value={String(r.percent ?? "")} onChange={(v) => setPlan((l) => l.map((x, j) => (j === i ? { ...x, percent: v } : x)))} />
            </View>
          ))}
          {plan.length && Math.round(planSum) !== 100 ? <Text style={[styles.muted, { color: colors.warn }]} {...textScale.dense}>Taksit yüzdeleri toplamı %{planSum}; %100 olmalı.</Text> : null}
        </View>
      )}
    </BottomSheet>
  );
}

function NumBox({ label, value, onChange, wide }: { label: string; value: string; onChange: (v: string) => void; wide?: boolean }) {
  return (
    <View style={wide ? styles.numWide : styles.num}>
      <Text style={styles.muted} {...textScale.badge}>{label}</Text>
      <TextInput value={value} onChangeText={onChange} keyboardType="decimal-pad" style={styles.input} placeholderTextColor={colors.textTertiary} accessibilityLabel={label} />
    </View>
  );
}

/* ============================== SPONSORLUK ============================== */

export function Sponsorship() {
  const { id, canEdit, notify, compose, data: project } = useProject();
  const s = useSales();
  const [pkgForm, setPkgForm] = useState<SalesPackage | "new" | null>(null);
  const [dealForm, setDealForm] = useState<SalesDeal | "new" | null>(null);
  const [featForm, setFeatForm] = useState(false);
  const [menu, setMenu] = useState<{ title: string; actions: SheetAction[] } | null>(null);

  useEffect(() => {
    if (!canEdit) return;
    if (compose?.kind === "package") setPkgForm("new");
    if (compose?.kind === "deal") setDealForm("new");
  }, [compose?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      void s.reload();
      notify(ok);
    } catch (err) {
      notify(errorText(err, "İşlem yapılamadı."), "danger");
    }
  };

  return (
    <Gate s={s}>
      {(d) => {
        const dealStatus = (deal: SalesDeal, st: DealStatus) => act(() => updateDeal(id, deal.id, { status: st }), `Anlaşma: ${DEAL_STATUS[st].label}.`);
        return (
          <View style={styles.wrap}>
            <View style={styles.kpis}>
              <Kpi label="Satılan paket" value={d.stats.sold_count} />
              <Kpi label="Satış tutarı" value={d.stats.sold_value} format={(n) => salesMoney(n, { round: true })} tone={colors.win} />
              <Kpi label="Aktif paket" value={d.packages.filter((p) => p.active).length} />
            </View>

            <View style={styles.headRow}>
              <Text style={styles.sub} {...textScale.dense}>Paketler</Text>
              <View style={styles.flex} />
              {canEdit ? <Button label="Paket" icon="add" size="sm" variant="secondary" onPress={() => setPkgForm("new")} /> : null}
            </View>
            {!d.packages.length ? (
              <EmptyState
                variant="inline"
                icon="ribbon-outline"
                title="Sponsorluk paketi yok"
                body="Ana, Altın, Gümüş gibi paketleri kota ve özellikleriyle tanımlayın; teklife tek dokunuşla ekleyin."
                action={canEdit ? { label: "Örnek paketlerle başla", onPress: () => void act(() => salesStarter(id), "Örnek paketler eklendi.") } : undefined}
              />
            ) : (
              d.packages.map((pk) => {
                const tier = TIERS.find((t) => t.key === pk.tier);
                const color = pk.color || tier?.color || colors.brand;
                return (
                  <Touchable
                    key={pk.id}
                    onPress={() =>
                      canEdit
                        ? setMenu({
                            title: pk.name,
                            actions: [
                              { label: "Düzenle", icon: "create-outline", onPress: () => setPkgForm(pk) },
                              { label: pk.active ? "Pasife al" : "Aktif yap", icon: pk.active ? "eye-off-outline" : "eye-outline", onPress: () => void act(() => updatePackage(id, pk.id, { active: !pk.active }), "Paket güncellendi.") },
                              { label: "Kopyasını oluştur", icon: "copy-outline", onPress: () => void act(() => duplicatePackage(id, pk.id), "Paket kopyalandı.") },
                              { label: "Bu paketi sat", icon: "cash-outline", onPress: () => setDealForm({ id: 0, package_id: pk.id, package_name: pk.name, lead_id: null, lead_name: null, company: "", proposal_id: null, status: "offered", price: pk.prices.gross, note: "", sold_at: null, finance_entry_id: null }) },
                              {
                                label: "Sil",
                                icon: "trash-outline",
                                danger: true,
                                onPress: async () => {
                                  if (await confirmAction({ title: "Paket silinsin mi?", message: pk.name, confirmLabel: "Sil", destructive: true })) void act(() => removePackage(id, pk.id), "Paket silindi.");
                                },
                              },
                            ],
                          })
                        : undefined
                    }
                    style={[styles.pkg, { borderLeftColor: color }, !pk.active ? styles.dim : null]}
                    accessibilityRole="button"
                    accessibilityLabel={`${pk.name} paketi, ${salesMoney(pk.prices.gross, { round: true })}`}
                  >
                    <View style={styles.line}>
                      <Text style={[styles.title, styles.flex]} numberOfLines={1} {...textScale.dense}>{pk.name}{pk.highlight ? " · öne çıkan" : ""}</Text>
                      <Text style={styles.amount} {...textScale.dense}>{salesMoney(pk.prices.gross, { round: true })}</Text>
                    </View>
                    <Text style={styles.muted} numberOfLines={2} {...textScale.dense}>{[tier?.label, pk.tagline, pk.duration].filter(Boolean).join(" · ")}</Text>
                    {pk.quota ? (
                      <>
                        <GrowBar ratio={Math.min(1, pk.sold / pk.quota)} color={color} height={6} />
                        <Text style={styles.muted} {...textScale.badge}>{pk.sold}/{pk.quota} satıldı · {pk.remaining ?? 0} kalan</Text>
                      </>
                    ) : (
                      <Text style={styles.muted} {...textScale.badge}>{pk.sold} satıldı · {pk.offered} teklifte</Text>
                    )}
                    <Text style={styles.muted} numberOfLines={2} {...textScale.badge}>
                      {Object.entries(pk.features || {}).map(([fid, v]) => d.features.find((f) => String(f.id) === fid)?.name + (v === true ? "" : `: ${v}`)).filter(Boolean).join(" · ")}
                    </Text>
                  </Touchable>
                );
              })
            )}

            <View style={styles.headRow}>
              <Text style={styles.sub} {...textScale.dense}>Özellikler ({d.features.length})</Text>
              <View style={styles.flex} />
              {canEdit ? <Button label="Özellik" icon="add" size="sm" variant="secondary" onPress={() => setFeatForm(true)} /> : null}
            </View>
            {d.features.length ? (
              <ChipGroup contentPadding={0}>
                {d.features.map((f) => (
                  <Chip
                    key={f.id}
                    label={f.name}
                    size="sm"
                    onDismiss={canEdit ? async () => { if (await confirmAction({ title: "Özellik silinsin mi?", message: f.name, confirmLabel: "Sil", destructive: true })) void act(() => removeFeature(id, f.id), "Özellik silindi."); } : undefined}
                  />
                ))}
              </ChipGroup>
            ) : <Muted>Paketlerde karşılaştırılacak özellikleri (logo, stand, anons…) ekleyin.</Muted>}

            <View style={styles.headRow}>
              <Text style={styles.sub} {...textScale.dense}>Anlaşmalar ({d.deals.length})</Text>
              <View style={styles.flex} />
              {canEdit && d.packages.length ? <Button label="Anlaşma" icon="add" size="sm" variant="secondary" onPress={() => setDealForm("new")} /> : null}
            </View>
            {d.deals.map((deal) => (
              <SwipeRow
                key={deal.id}
                rounded
                right={canEdit && deal.status !== "sold" ? { label: "Satıldı", icon: "checkmark-circle-outline", color: colors.win, onTrigger: () => void dealStatus(deal, "sold") } : undefined}
                left={canEdit ? { label: "Sil", icon: "trash-outline", color: colors.danger, onTrigger: () => void act(() => removeDeal(id, deal.id), "Anlaşma silindi.") } : undefined}
              >
                <Touchable onPress={() => canEdit && setDealForm(deal)} style={styles.row} accessibilityRole="button" accessibilityLabel={`${deal.company || deal.lead_name}, ${DEAL_STATUS[deal.status].label}`}>
                  <View style={styles.flex}>
                    <Text style={styles.title} numberOfLines={1} {...textScale.dense}>{deal.company || deal.lead_name || "Anlaşma"}</Text>
                    <Text style={styles.muted} numberOfLines={1} {...textScale.dense}>{deal.package_name}</Text>
                    <Text style={[styles.muted, { color: DEAL_STATUS[deal.status].color }]} {...textScale.badge}>{DEAL_STATUS[deal.status].label}</Text>
                  </View>
                  <Text style={styles.amount} {...textScale.dense}>{salesMoney(deal.price, { round: true })}</Text>
                </Touchable>
              </SwipeRow>
            ))}

            {d.presentations.length ? (
              <>
                <Text style={styles.sub} {...textScale.dense}>Sunumlar ({d.presentations.length})</Text>
                {d.presentations.map((pr) => (
                  <Touchable
                    key={pr.id}
                    onPress={() =>
                      setMenu({
                        title: pr.title,
                        actions: [
                          {
                            label: "Bağlantıyı paylaş",
                            icon: "share-outline",
                            onPress: async () => {
                              try {
                                const res = await createShare(id, { kind: "presentation", ref_id: pr.id });
                                await Share.share({ message: `${pr.title}\n${res.item.url}`, url: res.item.url });
                              } catch (err) {
                                notify(errorText(err, "Bağlantı oluşturulamadı."), "danger");
                              }
                            },
                          },
                          { label: "Kopyasını oluştur", icon: "copy-outline", hidden: !canEdit, onPress: () => void act(() => duplicatePresentation(id, pr.id), "Sunum kopyalandı.") },
                          {
                            label: "Sil",
                            icon: "trash-outline",
                            danger: true,
                            hidden: !canEdit,
                            onPress: async () => {
                              if (await confirmAction({ title: "Sunum silinsin mi?", message: pr.title, confirmLabel: "Sil", destructive: true })) void act(() => removePresentation(id, pr.id), "Sunum silindi.");
                            },
                          },
                        ],
                      })
                    }
                    style={styles.row}
                    accessibilityRole="button"
                    accessibilityLabel={`${pr.title} sunumu`}
                  >
                    <Ionicons name="easel-outline" size={22} color={colors.textSecondary} />
                    <Text style={[styles.title, styles.flex]} numberOfLines={1} {...textScale.dense}>{pr.title}</Text>
                    <Ionicons name="ellipsis-horizontal" size={18} color={colors.textTertiary} />
                  </Touchable>
                ))}
                <Muted>Sunum tasarımı web panelinden yapılır; burada paylaşabilir, kopyalayabilirsiniz.</Muted>
              </>
            ) : null}

            <PackageForm target={pkgForm} features={d.features} onClose={() => setPkgForm(null)} onDone={() => { void s.reload(); }} />
            <DealForm target={dealForm} packages={d.packages} onClose={() => setDealForm(null)} onDone={() => { void s.reload(); }} />
            <FormSheet
              visible={featForm}
              onClose={() => setFeatForm(false)}
              title="Yeni özellik"
              snap="content"
              fields={[{ key: "name", label: "Özellik adı", kind: "text", required: true }, { key: "group_name", label: "Grup", kind: "text", placeholder: "Görünürlük, Etkinlik…" }]}
              onSubmit={async (v) => { await createFeature(id, { name: String(v.name), group_name: v.group_name ? String(v.group_name) : null }); void s.reload(); notify("Özellik eklendi."); }}
            />
            <ActionSheet visible={Boolean(menu)} onClose={() => setMenu(null)} title={menu?.title} actions={menu?.actions ?? []} />
          </View>
        );
      }}
    </Gate>
  );
  void project;
}

function PackageForm({ target, features, onClose, onDone }: { target: SalesPackage | "new" | null; features: SalesSummary["features"]; onClose: () => void; onDone: () => void }) {
  const { id, notify } = useProject();
  const pk = target && target !== "new" ? target : null;
  const fields: FieldDef[] = [
    { key: "name", label: "Paket adı", kind: "text", required: true, group: "Paket" },
    { key: "tier", label: "Seviye", kind: "select", clearable: true, options: TIERS.map((t) => ({ value: t.key, label: t.label })) },
    { key: "tagline", label: "Kısa slogan", kind: "text" },
    { key: "price", label: "Fiyat", kind: "money", group: "Fiyat" },
    { key: "price_includes_vat", label: "Fiyat KDV dahil", kind: "toggle" },
    { key: "vat_rate", label: "KDV oranı", kind: "chips", options: VAT_RATES.map((r) => ({ value: r, label: `%${r}` })) },
    { key: "quota", label: "Kota (adet)", kind: "number", group: "Kota" },
    { key: "duration", label: "Süre / kapsam", kind: "text" },
    { key: "highlight", label: "Öne çıkan paket", kind: "toggle" },
    { key: "active", label: "Aktif", kind: "toggle" },
    ...features.map<FieldDef>((f, i) => ({ key: `f_${f.id}`, label: f.name, kind: "toggle", group: i === 0 ? "Özellikler" : undefined })),
  ];
  const initial: FormValues = pk
    ? { name: pk.name, tier: pk.tier, tagline: pk.tagline, price: pk.price, price_includes_vat: pk.price_includes_vat, vat_rate: pk.vat_rate, quota: pk.quota, duration: pk.duration, highlight: pk.highlight, active: pk.active, ...Object.fromEntries(features.map((f) => [`f_${f.id}`, Boolean(pk.features?.[String(f.id)])])) }
    : { price_includes_vat: false, vat_rate: 20, active: true, highlight: false };
  return (
    <FormSheet
      visible={Boolean(target)}
      onClose={onClose}
      title={pk ? "Paketi düzenle" : "Yeni paket"}
      fields={fields}
      initial={initial}
      onSubmit={async (v) => {
        const feats: Record<string, true | string> = {};
        for (const f of features) if (v[`f_${f.id}`]) feats[String(f.id)] = pk?.features?.[String(f.id)] && pk.features[String(f.id)] !== true ? pk.features[String(f.id)] : true;
        const body = { name: v.name, tier: v.tier || null, tagline: v.tagline || "", price: v.price ?? null, price_includes_vat: Boolean(v.price_includes_vat), vat_rate: Number(v.vat_rate ?? 20), quota: v.quota ?? null, duration: v.duration || "", highlight: Boolean(v.highlight), active: v.active !== false, features: feats };
        if (pk) await updatePackage(id, pk.id, body);
        else await createPackage(id, body);
        onDone();
        notify(pk ? "Paket kaydedildi." : "Paket eklendi.");
      }}
    />
  );
}

function DealForm({ target, packages, onClose, onDone }: { target: SalesDeal | "new" | null; packages: SalesPackage[]; onClose: () => void; onDone: () => void }) {
  const { id, data, notify } = useProject();
  const deal = target && target !== "new" ? target : null;
  const existing = deal && deal.id > 0 ? deal : null;
  const fields: FieldDef[] = [
    { key: "package_id", label: "Paket", kind: "select", required: true, options: packages.map((p) => ({ value: p.id, label: p.name })), onChange: (v, vals) => { const p = packages.find((x) => x.id === v); return p && !vals.price ? { ...vals, package_id: v, price: p.prices.gross } : undefined; } },
    { key: "lead_id", label: "Kişi / kurum", kind: "select", clearable: true, options: data.leads.map((l) => ({ value: l.id, label: l.company ? `${l.name} · ${l.company}` : l.name })) },
    { key: "company", label: "Kurum adı", kind: "text" },
    { key: "status", label: "Durum", kind: "segment", options: (Object.keys(DEAL_STATUS) as DealStatus[]).map((k) => ({ value: k, label: DEAL_STATUS[k].label })) },
    { key: "price", label: "Tutar", kind: "money" },
    { key: "note", label: "Not", kind: "multiline" },
  ];
  return (
    <FormSheet
      visible={Boolean(target)}
      onClose={onClose}
      title={existing ? "Anlaşmayı düzenle" : "Yeni anlaşma"}
      fields={fields}
      initial={deal ? { package_id: deal.package_id, lead_id: deal.lead_id, company: deal.company, status: deal.status, price: deal.price, note: deal.note } : { status: "offered" }}
      onSubmit={async (v) => {
        const body = { package_id: v.package_id, lead_id: v.lead_id ?? null, company: v.company || "", status: v.status || "offered", price: v.price ?? null, note: v.note || "" };
        if (existing) await updateDeal(id, existing.id, body);
        else await createDeal(id, body);
        onDone();
        notify(body.status === "sold" ? "Satış kaydedildi; gelir kaydı oluşturuldu." : "Anlaşma kaydedildi.");
      }}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  wrap: { gap: space.md },
  muted: { ...type.caption, color: colors.textSecondary },
  title: { ...type.label, color: colors.textPrimary },
  sub: { ...type.h4, color: colors.textPrimary },
  big: { ...type.h3, color: colors.textPrimary },
  amount: { ...type.tableNumStrong, color: colors.textPrimary },
  kpis: { flexDirection: "row", gap: space.sm },
  kpi: { flex: 1, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border, gap: space.xxs },
  kpiValue: { ...type.h2, color: colors.textPrimary },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 64, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  meta: { flexDirection: "row", alignItems: "center", gap: space.sm, flexWrap: "wrap" },
  pill: { flexDirection: "row", alignItems: "center", gap: space.xxs, paddingHorizontal: space.sm, paddingVertical: space.xxs, borderRadius: radius.pill },
  pillText: { ...type.labelXs },
  footer: { flexDirection: "row", alignItems: "center", gap: space.sm },
  box: { gap: space.sm, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  line: { flexDirection: "row", alignItems: "center", gap: space.sm },
  input: { ...type.body, fontFamily: fonts.regular, color: colors.textPrimary, minHeight: 44, paddingHorizontal: space.sm, borderRadius: radius.md, backgroundColor: colors.surface2 },
  num: { width: 84, gap: space.xxs },
  numWide: { flex: 1, gap: space.xxs },
  tool: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  headRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  pkg: { gap: space.xs, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border, borderLeftWidth: 4 },
  dim: { opacity: 0.55 },
});
