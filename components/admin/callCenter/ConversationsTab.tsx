/**
 * ÇAĞRI MERKEZİ → GÖRÜŞMELER — web'deki "Görüşmeler" listesinin telefon hâli.
 *
 * NE: takımlarla yapılan görüşmeler tek listede; her satırda takım, durum,
 * tarihli saatler ve not. Satırdan tek dokunuşla ARA / WHATSAPP, görüşme
 * sonucunu kaydet (Yapılacaklar'a geri arama düşer), durumu değiştir.
 * Program'dan gelen havuz adayları ve ayarlanmış maçlar da (salt okunur)
 * listede durur.
 *
 * SÜZGEÇ: "Açık işler" varsayılandır (Yeni, Geri dönülecek, Haber bekleniyor,
 * Aday, Eşleşmeye hazır). Arama takım adı, not, saha, yetkili adı ve
 * telefonda; Türkçe harf farkına duyarsızdır. Sıra: sıradaki saati yakın
 * olan üstte.
 *
 * İYİMSER GÜNCELLEME: durum değişikliği ekranda hemen görünür; sunucu
 * reddederse eski hâline döner ve sebep söylenir.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import { Alert, FlatList, StyleSheet, Text, View, type FlatListProps } from "react-native";

import { ActionSheet, confirmAction, type SheetAction } from "@/components/admin";
import { useContactActions } from "@/components/admin/contacts/useContactActions";
import { Chip, ChipGroup, EmptyState, ErrorState, Input, SkeletonCard, Touchable, useRefresh, useToast } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import {
  callCenterKeys,
  createLead,
  deleteLead,
  getPlanList,
  getTeamContact,
  logCall,
  updateLead,
  type CallInput,
  type LeadContact,
  type LeadInput,
  type LeadStatus,
  type PlanLead,
  type PlanListResponse,
} from "@/lib/api/admin/callCenter";
import { colors, elevate, layout, radius, space, textScale, type } from "@/theme";

import { LEAD_STATUSES, countByStatus, filterLeads, nextSlot, slotTime, sortLeads, todayISO, type LeadFilter } from "./ccUtils";
import { LeadCard } from "./LeadCard";
import { CallLogSheet, LeadEditorSheet, StatusSheet } from "./LeadSheets";

type ScrollProps = Pick<FlatListProps<PlanLead>, "onScroll" | "scrollEventThrottle">;

export interface ConversationsTabProps {
  enabled: boolean;
  canManage: boolean;
  scrollProps?: ScrollProps;
}

export function ConversationsTab({ enabled, canManage, scrollProps }: ConversationsTabProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const contactActions = useContactActions();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<LeadFilter>("open");
  const [showProgram, setShowProgram] = useState(true);
  const [editor, setEditor] = useState<{ lead: PlanLead | null } | null>(null);
  const [statusFor, setStatusFor] = useState<PlanLead | null>(null);
  const [logFor, setLogFor] = useState<PlanLead | null>(null);
  const [menuFor, setMenuFor] = useState<PlanLead | null>(null);
  const [busy, setBusy] = useState<{ id: string; kind: "call" | "wa" } | null>(null);

  const listQuery = useQuery({
    queryKey: callCenterKeys.leads(),
    queryFn: getPlanList,
    enabled,
    staleTime: 15_000,
    retry: false,
  });
  const refresh = useRefresh(listQuery.refetch, { refreshing: listQuery.isRefetching });

  const all = useMemo<PlanLead[]>(() => {
    const data = listQuery.data;
    if (!data) return [];
    // Program'daki maçlar ve havuz adayları: listede aynı takım zaten varsa tekrar gösterilmez.
    const listed = new Set(data.items.filter((l) => l.team_id).map((l) => Number(l.team_id)));
    const program = showProgram ? (data.program ?? []).filter((p) => p.kind === "match" || !p.team_id || !listed.has(Number(p.team_id))) : [];
    return [...data.items, ...program];
  }, [listQuery.data, showProgram]);

  const counts = useMemo(() => countByStatus(all), [all]);
  const rows = useMemo(() => sortLeads(filterLeads(all, filter, query)), [all, filter, query]);
  const todayCount = useMemo(() => {
    const today = todayISO();
    return all.filter((l) => {
      const next = nextSlot(l);
      return next && new Date(slotTime(next)).toDateString() === new Date(`${today}T12:00:00`).toDateString();
    }).length;
  }, [all]);

  /* ─────────────────────────── yazma ─────────────────────────── */

  const patchCache = useCallback(
    (id: string, values: Partial<PlanLead>) =>
      queryClient.setQueryData<PlanListResponse>(callCenterKeys.leads(), (data) =>
        data ? { ...data, items: data.items.map((l) => (l.id === id ? { ...l, ...values } : l)) } : data
      ),
    [queryClient]
  );
  const invalidate = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: callCenterKeys.all });
    void queryClient.invalidateQueries({ queryKey: ["admin", "venue-board"] });
  }, [queryClient]);

  const setStatus = useCallback(
    async (lead: PlanLead, status: LeadStatus) => {
      setStatusFor(null);
      if (lead.status === status) return;
      const before = lead.status;
      patchCache(lead.id, { status });
      try {
        const result = await updateLead(lead.id, { status });
        patchCache(lead.id, result.item);
        if (result.message) toast.show({ message: result.message, tone: "success" });
        invalidate();
      } catch (error) {
        patchCache(lead.id, { status: before });
        toast.show({ message: errorText(error, "Durum değiştirilemedi."), tone: "danger" });
      }
    },
    [patchCache, invalidate, toast]
  );

  const saveMutation = useMutation({
    mutationFn: ({ input, lead }: { input: LeadInput; lead: PlanLead | null }) => (lead ? updateLead(lead.id, input) : createLead(input)),
    onSuccess: (result, vars) => {
      setEditor(null);
      invalidate();
      toast.show({ message: result.message || (vars.lead ? "Görüşme güncellendi." : "Görüşme listeye eklendi."), tone: "success" });
    },
    // Hata alt sayfa açıkken düşer: Toast Modal'ın altında kalır, Alert kullanılır.
    onError: (error) => Alert.alert("Kaydedilemedi", errorText(error)),
  });

  const removeLead = useCallback(
    async (lead: PlanLead) => {
      const ok = await confirmAction({
        title: "Görüşme silinsin mi?",
        message: `${lead.team_name || "Bu satır"} listeden kaldırılır. Havuza yazılmış saatleri de çıkarılır.`,
        confirmLabel: "Sil",
        destructive: true,
      });
      if (!ok) return;
      setEditor(null);
      try {
        const result = await deleteLead(lead.id);
        invalidate();
        toast.show({ message: result.message || "Görüşme silindi.", tone: "success" });
      } catch (error) {
        toast.show({ message: errorText(error, "Silinemedi."), tone: "danger" });
      }
    },
    [invalidate, toast]
  );

  const logMutation = useMutation({
    mutationFn: async ({ lead, call, next }: { lead: PlanLead; call: CallInput; next: LeadStatus | null }) => {
      const result = await logCall(call);
      if (next) await updateLead(lead.id, { status: next }).catch(() => null);
      return result;
    },
    onSuccess: (result) => {
      setLogFor(null);
      invalidate();
      void queryClient.invalidateQueries({ queryKey: ["todos"] });
      toast.show({ message: result.message || "Görüşme kaydedildi.", tone: "success" });
    },
    onError: (error) => Alert.alert("Görüşme kaydedilemedi", errorText(error)),
  });

  /* ─────────────────────────── iletişim ─────────────────────────── */

  const contactOf = useCallback(
    async (lead: PlanLead): Promise<LeadContact | null> => {
      if (lead.contact?.phone || lead.contact?.whatsapp) return lead.contact;
      if (!lead.team_id) return null;
      return queryClient.fetchQuery({
        queryKey: callCenterKeys.contact(Number(lead.team_id)),
        queryFn: () => getTeamContact(Number(lead.team_id)),
        staleTime: 5 * 60_000,
      });
    },
    [queryClient]
  );

  const reach = useCallback(
    async (lead: PlanLead, kind: "call" | "wa") => {
      setBusy({ id: lead.id, kind });
      try {
        const contact = await contactOf(lead);
        const number = kind === "call" ? contact?.phone || contact?.whatsapp : contact?.whatsapp || contact?.phone;
        if (!number) {
          toast.show({ message: "Bu takımın kayıtlı telefonu yok. Rehber'den ekleyebilirsiniz.", tone: "warn" });
          return;
        }
        if (kind === "call") await contactActions.call(number);
        else await contactActions.whatsapp(number);
        // Aradıktan sonra sonucu yazmak çoğu zaman bir sonraki adımdır.
        if (canManage && lead.team_id) setLogFor(lead);
      } catch (error) {
        toast.show({ message: errorText(error, "Takımın iletişim bilgisi alınamadı."), tone: "danger" });
      } finally {
        setBusy(null);
      }
    },
    [contactOf, contactActions, toast, canManage]
  );

  const menuActions: SheetAction[] = menuFor
    ? [
        { label: "Düzenle", icon: "create-outline", onPress: () => setEditor({ lead: menuFor }) },
        { label: "Durumu değiştir", icon: "swap-vertical-outline", onPress: () => setStatusFor(menuFor) },
        { label: "Görüşme kaydet", icon: "headset-outline", hidden: !menuFor.team_id, onPress: () => setLogFor(menuFor) },
        { label: "SMS gönder", icon: "chatbox-outline", hidden: !menuFor.contact?.phone, onPress: () => menuFor.contact?.phone && void contactActions.sms(menuFor.contact.phone) },
        { label: "Sil", icon: "trash-outline", danger: true, onPress: () => void removeLead(menuFor) },
      ]
    : [];

  const renderItem = useCallback(
    ({ item }: { item: PlanLead }) => (
      <LeadCard
        lead={item}
        canManage={canManage}
        busy={busy?.id === item.id ? busy.kind : null}
        onOpen={(lead) => (lead.source === "list" && canManage ? setEditor({ lead }) : lead.team_id && canManage ? setLogFor(lead) : undefined)}
        onStatus={setStatusFor}
        onCall={(lead) => void reach(lead, "call")}
        onWhatsApp={(lead) => void reach(lead, "wa")}
        onLog={setLogFor}
        onMore={setMenuFor}
      />
    ),
    [canManage, busy, reach]
  );

  const filtered = Boolean(query.trim()) || filter !== "all";

  return (
    <View style={styles.flex}>
      {listQuery.isLoading ? (
        <View style={styles.skeleton}>
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </View>
      ) : listQuery.isError && !listQuery.data ? (
        <ErrorState error={listQuery.error} onRetry={listQuery.refetch} />
      ) : (
        <FlatList
          {...scrollProps}
          data={rows}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={refresh.control}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          initialNumToRender={8}
          ListHeaderComponent={
            <View style={styles.header}>
              <Input variant="search" value={query} onChangeText={setQuery} placeholder="Takım, not, saha ya da telefon ara" leadingIcon="search" returnKeyType="search" />
              <ChipGroup contentPadding={0}>
                <Chip label="Açık işler" icon="flash-outline" count={counts.open} selected={filter === "open"} onPress={() => setFilter("open")} />
                <Chip label="Tümü" count={counts.all} selected={filter === "all"} onPress={() => setFilter("all")} />
                {LEAD_STATUSES.map((s) =>
                  counts[s.key] ? (
                    <Chip key={s.key} label={s.label} icon={s.icon} tone={s.tone} count={counts[s.key]} selected={filter === s.key} onPress={() => setFilter(filter === s.key ? "open" : s.key)} />
                  ) : null
                )}
              </ChipGroup>
              <View style={styles.summary}>
                <Text style={styles.summaryText} numberOfLines={1} {...textScale.dense}>
                  {rows.length} görüşme{todayCount ? ` · bugün ${todayCount} saat` : ""}
                  {counts.callback ? ` · ${counts.callback} geri dönülecek` : ""}
                </Text>
                <Touchable
                  feedback="icon"
                  onPress={() => setShowProgram((v) => !v)}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: showProgram }}
                  accessibilityLabel="Program kayıtlarını göster"
                  style={styles.programToggle}
                >
                  <Ionicons name={showProgram ? "eye-outline" : "eye-off-outline"} size={15} color={colors.textTertiary} />
                  <Text style={styles.summaryText} {...textScale.dense}>
                    Program
                  </Text>
                </Touchable>
              </View>
            </View>
          }
          ListEmptyComponent={
            <EmptyState
              variant="inline"
              icon={filtered ? "search-outline" : "headset-outline"}
              title={filtered ? "Bu süzgece uyan görüşme yok" : "Görüşme listesi boş"}
              body={filtered ? "Aramayı temizleyin ya da başka bir durum seçin." : "Aradığınız ya da sizi arayan takımları buraya yazın; saatleri Program'da aday olarak görünür."}
              action={
                filtered
                  ? { label: "Tümünü göster", onPress: () => { setQuery(""); setFilter("all"); } }
                  : canManage
                    ? { label: "Yeni görüşme", onPress: () => setEditor({ lead: null }) }
                    : undefined
              }
            />
          }
          ItemSeparatorComponent={Separator}
        />
      )}

      {canManage ? (
        <Touchable
          feedback="fab"
          haptic="medium"
          onPress={() => setEditor({ lead: null })}
          accessibilityRole="button"
          accessibilityLabel="Yeni görüşme"
          style={styles.fab}
        >
          <Ionicons name="add" size={22} color={colors.textOnBrand} />
          <Text style={styles.fabText} {...textScale.badge}>
            Görüşme
          </Text>
        </Touchable>
      ) : null}

      <StatusSheet lead={statusFor} onClose={() => setStatusFor(null)} onPick={(lead, status) => void setStatus(lead, status)} />
      <LeadEditorSheet
        visible={editor != null}
        lead={editor?.lead ?? null}
        busy={saveMutation.isPending}
        onClose={() => setEditor(null)}
        onSave={(input, lead) => saveMutation.mutate({ input, lead })}
        onDelete={(lead) => void removeLead(lead)}
      />
      <CallLogSheet lead={logFor} busy={logMutation.isPending} onClose={() => setLogFor(null)} onSave={(lead, call, next) => logMutation.mutate({ lead, call, next })} />
      <ActionSheet visible={menuFor != null} onClose={() => setMenuFor(null)} title={menuFor?.team_name || "Görüşme"} actions={menuActions} />
    </View>
  );
}

function Separator() {
  return <View style={styles.sep} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  skeleton: { paddingHorizontal: layout.screenPadding, paddingTop: space.sm, gap: space.sm },
  list: { paddingHorizontal: layout.screenPadding, paddingTop: space.sm, paddingBottom: space.giant * 2, flexGrow: 1 },
  header: { gap: space.md, marginBottom: space.md },
  summary: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  summaryText: { ...type.caption, color: colors.textTertiary, flexShrink: 1 },
  programToggle: { flexDirection: "row", alignItems: "center", gap: space.xs, minHeight: 36, paddingHorizontal: space.sm },
  sep: { height: space.sm },
  fab: {
    // elevate() kendi yüzey rengini taşır; önce yayılır ki marka zemini ezilmesin.
    ...elevate(3),
    position: "absolute",
    right: layout.screenPadding,
    bottom: space.xxl,
    minHeight: 56,
    paddingHorizontal: space.xl,
    borderRadius: radius.pill,
    backgroundColor: colors.brand,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  fabText: { ...type.label, color: colors.textOnBrand },
});
