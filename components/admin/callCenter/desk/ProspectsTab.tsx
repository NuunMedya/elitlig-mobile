/** ADAYLAR — henüz takımı olmayan ilgililer: hızlı ekle, durumunu değiştir, sıraya alıp ara. */

import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import React, { useDeferredValue, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";

import { ActionSheet, FormSheet, OptionSheet, confirmAction, type FieldDef } from "@/components/admin";
import { LineRow, Lines } from "@/components/admin/tools/ToolKit";
import { Button, Chip, ChipGroup, EmptyState, ErrorState, Input, Skeleton, useToast, type Tone } from "@/components/ui";
import { dueText, fromProspect, type DeskItem } from "@/lib/admin/callDesk";
import { errorText } from "@/lib/admin/errors";
import { createProspect, getProspects, markDoNotCall, salesKeys, updateProspect, type Prospect, type ProspectInput, type ProspectStatus } from "@/lib/api/admin/sales";
import { uuid } from "@/lib/offline/net";
import { layout, space } from "@/theme";

import { TabScroll, type DeskEnv } from "./deskParts";

const STATUSES: { key: ProspectStatus; label: string; tone: Tone }[] = [
  { key: "new", label: "Yeni", tone: "accent" },
  { key: "calling", label: "Aranıyor", tone: "warn" },
  { key: "interested", label: "İlgili", tone: "info" },
  { key: "offered", label: "Teklif verildi", tone: "brand" },
  { key: "won", label: "Maç aldı", tone: "win" },
  { key: "lost", label: "Olmadı", tone: "neutral" },
  { key: "dnc", label: "Aranmasın", tone: "danger" },
];
const statusOf = (key: string) => STATUSES.find((x) => x.key === key) ?? STATUSES[0];
/** Elle verilebilen durumlar; "Maç aldı" ve "Aranmasın" kendi işlemiyle olur. */
const MANUAL: ProspectStatus[] = ["new", "calling", "interested", "offered", "lost"];

const options = (list: (string | { key: string; label: string })[] | undefined) => (list ?? []).map((x) => (typeof x === "string" ? { value: x, label: x } : { value: x.key, label: x.label }));

export function ProspectsTab({ env, onCall }: { env: DeskEnv; onCall: (item: DeskItem) => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [status, setStatus] = useState<ProspectStatus | "">("");
  const [q, setQ] = useState("");
  const search = useDeferredValue(q.trim());
  const [selected, setSelected] = useState<Prospect | null>(null);
  const [form, setForm] = useState<{ item: Prospect | null; clientId: string } | null>(null);
  const [statusFor, setStatusFor] = useState<Prospect | null>(null);

  const query = useInfiniteQuery({
    queryKey: salesKeys.prospects(env.city, status, search),
    queryFn: ({ pageParam }) => getProspects({ status: status || undefined, q: search || undefined, page: pageParam, city_id: env.city }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.pages ? last.page + 1 : undefined),
    enabled: env.sales,
    placeholderData: (previous) => previous,
  });
  const items = useMemo(() => query.data?.pages.flatMap((p) => p.items) ?? [], [query.data]);
  const counts = query.data?.pages[0]?.counts ?? {};
  const refresh = () => void queryClient.invalidateQueries({ queryKey: salesKeys.all });

  const fields = useMemo<FieldDef[]>(
    () => [
      { key: "team_name", label: "Takım adı", kind: "text", required: true, maxLength: 120 },
      { key: "phone", label: "Telefon", kind: "phone", required: true, placeholder: "05xx xxx xx xx" },
      { key: "contact_name", label: "Yetkili", kind: "text", maxLength: 120 },
      { key: "district", label: "İlçe", kind: "select", options: options(env.meta?.districts), clearable: true },
      { key: "source", label: "Nereden geldi?", kind: "select", options: options(env.meta?.sources), clearable: true },
      { key: "note", label: "Not", kind: "multiline", maxLength: 1000 },
    ],
    [env.meta]
  );

  if (!env.sales) {
    return (
      <TabScroll onRefresh={() => undefined}>
        <EmptyState icon="person-add-outline" title="Adaylar henüz açılmadı" body="Bu bölüm sunucu güncellenince kendiliğinden açılır. Takım aramaları ve teyit şimdiden çalışıyor." />
      </TabScroll>
    );
  }

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.show({ message: ok, tone: "success" });
    } catch (error) {
      toast.show({ message: errorText(error), tone: "danger" });
    } finally {
      refresh();
    }
  };

  return (
    <TabScroll onRefresh={() => query.refetch()} dock={env.canManage ? <Button fullWidth label="Aday ekle" icon="add" size="lg" onPress={() => setForm({ item: null, clientId: uuid() })} /> : undefined}>
      <Input variant="search" leadingIcon="search" value={q} onChangeText={setQ} placeholder="Takım, yetkili ya da telefon" autoCapitalize="none" accessibilityLabel="Aday ara" />
      <View style={s.rail}>
        <ChipGroup>
          <Chip label="Tümü" selected={!status} onPress={() => setStatus("")} />
          {STATUSES.map((x) => (
            <Chip key={x.key} label={x.label} count={counts[x.key] || undefined} selected={status === x.key} onPress={() => setStatus(status === x.key ? "" : x.key)} />
          ))}
        </ChipGroup>
      </View>
      {query.isLoading ? (
        [0, 1, 2, 3].map((i) => <Skeleton key={i} height={64} radius="lg" />)
      ) : query.error && !items.length ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : !items.length ? (
        <EmptyState icon="person-add-outline" title={search || status ? "Eşleşen aday yok" : "Henüz aday yok"} body={search || status ? "Aramayı ya da durumu değiştirin." : "Maç isteyebilecek takımları telefonuyla ekleyin; arama sırasına girerler."} />
      ) : (
        <>
          <Lines>
            {items.map((p) => {
              const meta = statusOf(p.status);
              return (
                <LineRow
                  key={p.id}
                  avatar={{ name: p.team_name }}
                  title={p.team_name}
                  sub={[p.contact_name, p.district].filter(Boolean).join(" · ") || null}
                  meta={p.next_call_at ? `Aranacak: ${dueText(p.next_call_at)}` : p.attempts ? `${p.attempts} deneme` : null}
                  badge={{ label: p.status_label || meta.label, tone: meta.tone }}
                  onPress={() => setSelected(p)}
                />
              );
            })}
          </Lines>
          {query.hasNextPage ? <Button label="Daha fazla" variant="secondary" loading={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : null}
        </>
      )}

      <ActionSheet
        visible={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.team_name}
        actions={
          selected
            ? [
                {
                  label: selected.status === "won" ? "Takım olarak aç" : "Sıraya al ve ara",
                  hint: "Ara ekranında ilk kart olur",
                  icon: "call-outline",
                  hidden: selected.status === "dnc" || !fromProspect(selected),
                  onPress: () => {
                    const item = fromProspect(selected);
                    if (item) onCall(item);
                  },
                },
                { label: "Durumu değiştir", icon: "swap-horizontal-outline", hidden: !env.canManage || selected.status === "dnc" || selected.status === "won", onPress: () => setStatusFor(selected) },
                { label: "Düzenle", icon: "create-outline", hidden: !env.canManage, onPress: () => setForm({ item: selected, clientId: "" }) },
                {
                  label: "Aranmasın",
                  hint: "Sıraya ve kampanyalara girmez",
                  icon: "ban-outline",
                  danger: true,
                  hidden: selected.status === "dnc" || !env.canManage,
                  onPress: () =>
                    void confirmAction({ title: "Bu numara aranmasın mı?", message: `${selected.team_name} arama sırasından çıkar. Web yönetiminden geri açılabilir.`, confirmLabel: "Aranmasın", destructive: true }).then(
                      (yes) => (yes ? act(() => markDoNotCall(selected.phone, env.city), "Numara aranmayacaklara eklendi.") : undefined)
                    ),
                },
              ]
            : []
        }
      />
      <OptionSheet<string>
        visible={Boolean(statusFor)}
        onClose={() => setStatusFor(null)}
        title="Durum"
        searchable={false}
        value={statusFor?.status}
        options={MANUAL.map((key) => ({ value: key, label: statusOf(key).label }))}
        onSelect={(value) => {
          const target = statusFor;
          if (target && typeof value === "string" && value !== target.status) void act(() => updateProspect(target.id, { status: value as ProspectStatus, city_id: env.city }), "Durum değişti.");
        }}
      />
      <FormSheet
        visible={Boolean(form)}
        onClose={() => setForm(null)}
        title={form?.item ? "Adayı düzenle" : "Aday ekle"}
        fields={fields}
        initial={form?.item ? { team_name: form.item.team_name, phone: form.item.phone, contact_name: form.item.contact_name, district: form.item.district, source: form.item.source, note: form.item.note } : {}}
        onSubmit={async (values) => {
          const body: ProspectInput = {
            team_name: String(values.team_name || "").trim(),
            phone: String(values.phone || "").trim(),
            contact_name: String(values.contact_name || "").trim(),
            district: (values.district as string) || null,
            source: (values.source as string) || null,
            note: String(values.note || "").trim(),
            city_id: env.city,
          };
          if (form?.item) await updateProspect(form.item.id, body);
          else await createProspect({ ...body, client_id: form?.clientId });
          toast.show({ message: form?.item ? "Aday güncellendi." : "Aday eklendi.", tone: "success" });
          refresh();
        }}
      />
    </TabScroll>
  );
}

const s = StyleSheet.create({
  rail: { marginHorizontal: -layout.screenPadding, marginVertical: -space.xs },
});
