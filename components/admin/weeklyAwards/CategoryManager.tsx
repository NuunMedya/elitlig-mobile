/**
 * Haftanın enleri — KATEGORİLER (kulvarlar). Web: weeklyAwards/CategoryManager.js.
 *
 * Yönetici her hafta hangi ödüllerin verileceğini belirler: ad, tür (oyuncu,
 * takım, teknik direktör / yönetici, hakem, serbest içerik), kaç seçim
 * yapılacağı, kart ya da saha dizilişi, mevki, öneri ölçütü, simge ve
 * kapsam (her yer / tek lig / tek sezon). Sıra hem düzenleyicideki hem
 * sitedeki sıradır. Eski sabit kategoriler silinmez, pasifleştirilir;
 * kullanılmış kategorinin türü değişmez (geçmiş haftalar bozulmasın).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { FormSheet, confirmAction, type FieldDef, type FormValues } from "@/components/admin";
import { Badge, Button, EmptyState, SkeletonListRow, Toggle, Touchable, useToast } from "@/components/ui";
import { hasAnyPermission } from "@/lib/admin/access";
import { errorText } from "@/lib/admin/errors";
import {
  createCategory,
  deleteCategory,
  getAwardLeagues,
  getAwardSeasons,
  ICON_KEYS,
  KIND_HINTS,
  KIND_LABELS,
  listCategories,
  MAX_LINEUP,
  MAX_PICKS,
  POS_GROUPS,
  reorderCategories,
  SUGGEST_LABELS,
  SUGGESTS_BY_KIND,
  updateCategory,
  type AwardCategory,
  type CategoryInput,
} from "@/lib/api/admin/weeklyAwards";
import { iconOf, type CategoryKind } from "@/lib/api/weeklyAwards";
import { useAuth } from "@/providers/AuthProvider";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { pickSummary } from "./CategoryPicks";

const ICON_LABELS: Record<string, string> = {
  star: "Yıldız",
  glove: "Eldiven",
  shield: "Kalkan",
  network: "Ağ",
  bolt: "Şimşek",
  handshake: "Centilmenlik",
  trophy: "Kupa",
  pitch: "Saha",
  clipboard: "Taktik tahtası",
  goal: "Top",
  whistle: "Düdük",
  medal: "Madalya",
  fire: "Alev",
  camera: "Kamera",
  heart: "Kalp",
  crown: "Taç",
};

type Scope = "ALL" | "LEAGUE" | "SEASON";

function formFrom(c?: AwardCategory | null): FormValues {
  if (!c) {
    return { name: "", description: "", kind: "PLAYER", display: "CARDS", pick_count: "1", position_group: "", suggest_by: "RATING", icon: "star", scope: "ALL", league_id: null, season_id: null, market_points: "", is_active: true, is_required: false };
  }
  return {
    name: c.name,
    description: c.description ?? "",
    kind: c.kind,
    display: c.display,
    pick_count: String(c.pick_count),
    position_group: c.position_group ?? "",
    suggest_by: c.suggest_by ?? "",
    icon: c.icon ?? "star",
    scope: c.season_id ? "SEASON" : c.league_id ? "LEAGUE" : "ALL",
    league_id: c.league_id,
    season_id: c.season_id,
    market_points: c.market_points == null ? "" : String(c.market_points),
    is_active: c.is_active,
    is_required: c.is_required,
  };
}

export function CategoryManager() {
  const auth = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const canEdit = hasAnyPermission(auth.user, ["weekly_awards.update"]);
  const canDelete = hasAnyPermission(auth.user, ["weekly_awards.delete"]);
  const [showPassive, setShowPassive] = useState(false);
  const [editing, setEditing] = useState<AwardCategory | "new" | null>(null);
  const [leagueId, setLeagueId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const key = ["admin", "weeklyAwards", "categories", "all"];
  const list = useQuery({ queryKey: key, queryFn: () => listCategories() });
  const leagues = useQuery({ queryKey: ["admin", "weeklyAwards", "leagues", null], queryFn: () => getAwardLeagues(null) });
  const seasons = useQuery({
    queryKey: ["admin", "weeklyAwards", "seasons", leagueId, "cat"],
    queryFn: () => getAwardSeasons(leagueId!, leagues.data?.find((l) => l.id === leagueId)?.cityId ?? null),
    enabled: leagueId != null,
  });

  const all = useMemo(() => [...(list.data ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)), [list.data]);
  const visible = all.filter((c) => showPassive || c.is_active);
  const activeCount = all.filter((c) => c.is_active).length;
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["admin", "weeklyAwards", "categories"] });
  };

  const run = async (task: () => Promise<unknown>, success: string) => {
    setBusy(true);
    try {
      await task();
      toast.show({ message: success, tone: "success" });
      refresh();
    } catch (e) {
      toast.show({ message: errorText(e), tone: "danger" });
    } finally {
      setBusy(false);
    }
  };

  const move = (index: number, d: number) => {
    const t = index + d;
    if (t < 0 || t >= visible.length) return;
    const ids = visible.map((c) => c.id).filter((id): id is number => id != null);
    [ids[index], ids[t]] = [ids[t], ids[index]];
    // Gizli (pasif) kategoriler sıranın sonunda korunur.
    const rest = all.map((c) => c.id).filter((id): id is number => id != null && !ids.includes(id));
    void run(() => reorderCategories([...ids, ...rest]), "Sıra güncellendi.");
  };

  const toggleActive = (c: AwardCategory) =>
    c.id != null && run(() => updateCategory(c.id!, { is_active: !c.is_active }), c.is_active ? `“${c.name}” pasifleştirildi. Yeni haftalarda görünmez; geçmiş haftalar korunur.` : `“${c.name}” aktifleştirildi.`);

  const remove = async (c: AwardCategory) => {
    if (c.id == null) return;
    if (!(await confirmAction({ title: `“${c.name}” silinsin mi?`, message: "Hiç kullanılmamış kategori kalıcı olarak silinir.", confirmLabel: "Sil", destructive: true }))) return;
    void run(() => deleteCategory(c.id!), "Kategori silindi.");
  };

  const current = editing && editing !== "new" ? editing : null;
  const lockedKind = Boolean(current && (current.is_legacy || (current.usage ?? 0) > 0));

  const fields: FieldDef[] = [
    { key: "name", label: "Kategori adı", kind: "text", required: true, placeholder: "Ör. Haftanın Teknik Direktörü", maxLength: 80 },
    { key: "description", label: "Kısa açıklama (isteğe bağlı)", kind: "text", maxLength: 200 },
    {
      key: "kind",
      label: "Kim ödüllendirilecek?",
      kind: "select",
      required: true,
      disabled: lockedKind,
      hint: lockedKind ? "Kullanılmış kategorinin türü değiştirilemez (geçmiş haftalar bozulmasın)." : undefined,
      options: (Object.keys(KIND_LABELS) as CategoryKind[]).map((k) => ({ value: k, label: KIND_LABELS[k], hint: KIND_HINTS[k] })),
      onChange: (v, values) => ({ ...values, kind: v, display: "CARDS", pick_count: values.display === "LINEUP" ? "1" : values.pick_count, suggest_by: SUGGESTS_BY_KIND[v as CategoryKind]?.[0] ?? "" }),
    },
    {
      key: "display",
      label: "Gösterim",
      kind: "segment",
      options: [
        { value: "CARDS", label: "Kart" },
        { value: "LINEUP", label: "Saha dizilişi" },
      ],
      hidden: (v) => v.kind !== "PLAYER",
      onChange: (v, values) => ({ ...values, display: v, pick_count: v === "LINEUP" ? String(Math.max(5, Number(values.pick_count) || 7)) : "1" }),
    },
    {
      key: "pick_count",
      label: "Kaç seçim yapılacak?",
      kind: "number",
      required: true,
      hint: "Kart için 1–20 (ör. “Haftanın Golcüleri” için 3); saha dizilişi için 2–11 (halı saha 7 ya da 8, büyük saha 11).",
    },
    {
      key: "position_group",
      label: "Mevki (önerileri süzer)",
      kind: "select",
      clearable: true,
      options: [{ value: "", label: "Tümü" }, ...POS_GROUPS.map((g) => ({ value: g.value, label: g.label }))],
      hidden: (v) => v.kind !== "PLAYER" || v.display === "LINEUP",
    },
    {
      key: "suggest_by",
      label: "Öneriler neye göre sıralansın?",
      kind: "select",
      options: (Object.keys(SUGGEST_LABELS) as (keyof typeof SUGGEST_LABELS)[]).map((k) => ({ value: k, label: SUGGEST_LABELS[k] })),
      hint: "Oyuncu: puan, gol, asist…; takım ve teknik direktör: takım sonuçları; hakem: değerlendirme.",
      hidden: (v) => !(SUGGESTS_BY_KIND[v.kind as CategoryKind] ?? []).length,
    },
    { key: "icon", label: "Simge", kind: "select", options: ICON_KEYS.map((k) => ({ value: k, label: ICON_LABELS[k] ?? k })) },
    {
      key: "scope",
      label: "Nerede kullanılsın?",
      kind: "segment",
      options: [
        { value: "ALL", label: "Her yerde" },
        { value: "LEAGUE", label: "Tek lig" },
        { value: "SEASON", label: "Tek sezon" },
      ],
    },
    {
      key: "league_id",
      label: "Lig",
      kind: "select",
      options: (leagues.data ?? []).map((l) => ({ value: l.id, label: l.label })),
      hidden: (v) => v.scope === "ALL",
      onChange: (v, values) => {
        setLeagueId(v == null ? null : Number(v));
        return { ...values, league_id: v, season_id: null };
      },
    },
    {
      key: "season_id",
      label: "Sezon",
      kind: "select",
      options: (seasons.data ?? []).map((s) => ({ value: s.id, label: s.label })),
      hidden: (v) => v.scope !== "SEASON",
    },
    { key: "market_points", label: "Piyasa değeri puanı (isteğe bağlı)", kind: "number", hint: "Boşsa genel ayardaki puan kullanılır.", hidden: (v) => v.kind !== "PLAYER" },
    { key: "is_active", label: "Aktif — yeni haftalarda seçim kutusu olarak görünür", kind: "toggle" },
    { key: "is_required", label: "Zorunlu — yayınlarken boşsa uyarı verir", kind: "toggle" },
  ];

  const submit = async (v: FormValues) => {
    const kind = v.kind as CategoryKind;
    const display = kind === "PLAYER" ? (v.display as "CARDS" | "LINEUP") : "CARDS";
    const count = Number(v.pick_count) || 1;
    const max = display === "LINEUP" ? MAX_LINEUP : MAX_PICKS;
    if (count < 1 || count > max) throw new Error(display === "LINEUP" ? "Saha dizilişi 2–11 kişi olabilir." : `Kişi sayısı 1–${MAX_PICKS} arasında olmalı.`);
    const scope = v.scope as Scope;
    if (scope !== "ALL" && !v.league_id) throw new Error("Lige özel kategori için bir lig seç.");
    if (scope === "SEASON" && !v.season_id) throw new Error("Sezona özel kategori için bir sezon seç.");
    const allowed = SUGGESTS_BY_KIND[kind] ?? [];
    const body: CategoryInput & { city_id?: number | null } = {
      name: String(v.name ?? "").trim(),
      description: String(v.description ?? "").trim() || null,
      kind,
      display,
      pick_count: count,
      position_group: kind === "PLAYER" && display === "CARDS" && v.position_group ? (v.position_group as CategoryInput["position_group"]) : null,
      suggest_by: allowed.includes(v.suggest_by as never) ? (v.suggest_by as CategoryInput["suggest_by"]) : allowed[0] ?? null,
      icon: String(v.icon || "star"),
      league_id: scope === "ALL" ? null : Number(v.league_id),
      season_id: scope === "SEASON" ? Number(v.season_id) : null,
      market_points: kind === "PLAYER" && String(v.market_points ?? "").trim() !== "" ? Number(v.market_points) : null,
      is_active: Boolean(v.is_active),
      is_required: Boolean(v.is_required),
    };
    const league = leagues.data?.find((l) => l.id === body.league_id);
    if (scope !== "ALL" && league?.cityId) body.city_id = league.cityId;
    // Hata FormSheet içinde gösterilir; form açık kalır.
    if (current?.id != null) await updateCategory(current.id, body);
    else await createCategory(body);
    toast.show({ message: current ? `“${body.name}” güncellendi.` : `“${body.name}” eklendi. Yeni haftalarda seçim kutusu olarak görünür.`, tone: "success" });
    setEditing(null);
    refresh();
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.hint} {...textScale.long}>
        Her hafta hangi ödüllerin verileceğini buradan belirle. Sıra, hem hafta ekranındaki hem de sitedeki sıradır. {activeCount} kategori aktif.
      </Text>
      <View style={styles.rowBetween}>
        <View style={styles.toggle}>
          <Toggle value={showPassive} onValueChange={setShowPassive} accessibilityLabel="Pasif kategorileri de göster" />
          <Text style={styles.hint} {...textScale.dense}>
            Pasifleri de göster
          </Text>
        </View>
        {canEdit ? (
          <Button
            label="Yeni kategori"
            icon="add"
            size="sm"
            onPress={() => {
              setLeagueId(null);
              setEditing("new");
            }}
          />
        ) : null}
      </View>

      {list.isLoading ? <SkeletonListRow count={5} /> : null}
      {!list.isLoading && visible.length === 0 ? <EmptyState icon="layers-outline" title="Kategori yok" body="“Yeni kategori” ile haftanın oyuncusu, teknik direktörü gibi kulvarlar ekle." variant="inline" compact /> : null}

      {visible.map((c, index) => (
        <View key={c.id ?? c.code} style={[styles.row, !c.is_active ? styles.rowOff : null]}>
          <View style={[styles.icon, c.is_active ? styles.iconOn : null]}>
            <Ionicons name={iconOf(c.icon)} size={16} color={c.is_active ? colors.onDark : colors.textTertiary} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.name} numberOfLines={2} {...textScale.dense}>
              {c.name}
            </Text>
            <Text style={styles.meta} numberOfLines={2} {...textScale.dense}>
              {KIND_LABELS[c.kind].split(" (")[0]} · {pickSummary(c)}
              {c.league_id ? ` · ${leagues.data?.find((l) => l.id === c.league_id)?.label ?? "tek lig"}${c.season_id ? " · tek sezon" : ""}` : ""}
              {c.usage ? ` · ${c.usage} haftada` : ""}
            </Text>
            <View style={styles.badges}>
              {!c.is_active ? <Badge label="Pasif" tone="neutral" size="xs" /> : null}
              {c.is_required ? <Badge label="Zorunlu" tone="warn" size="xs" /> : null}
            </View>
          </View>
          {canEdit ? (
            <View style={styles.tools}>
              <Touchable onPress={() => move(index, -1)} disabled={index === 0 || busy} accessibilityRole="button" accessibilityLabel={`${c.name}: yukarı taşı`} hitSlop={6}>
                <Ionicons name="chevron-up" size={18} color={index === 0 ? colors.textDisabled : colors.textSecondary} />
              </Touchable>
              <Touchable onPress={() => move(index, 1)} disabled={index === visible.length - 1 || busy} accessibilityRole="button" accessibilityLabel={`${c.name}: aşağı taşı`} hitSlop={6}>
                <Ionicons name="chevron-down" size={18} color={index === visible.length - 1 ? colors.textDisabled : colors.textSecondary} />
              </Touchable>
            </View>
          ) : null}
          {canEdit ? (
            <View style={styles.tools}>
              <Touchable
                onPress={() => {
                  setLeagueId(c.league_id);
                  setEditing(c);
                }}
                accessibilityRole="button"
                accessibilityLabel={`${c.name} kategorisini düzenle`}
                hitSlop={6}
              >
                <Ionicons name="create-outline" size={20} color={colors.textSecondary} />
              </Touchable>
              <Touchable onPress={() => void toggleActive(c)} disabled={busy} accessibilityRole="button" accessibilityLabel={`${c.name} kategorisini ${c.is_active ? "pasifleştir" : "aktifleştir"}`} hitSlop={6}>
                <Ionicons name={c.is_active ? "eye-off-outline" : "eye-outline"} size={20} color={colors.textSecondary} />
              </Touchable>
              {canDelete && !c.is_legacy && !c.usage ? (
                <Touchable onPress={() => void remove(c)} disabled={busy} accessibilityRole="button" accessibilityLabel={`${c.name} kategorisini sil`} hitSlop={6}>
                  <Ionicons name="trash-outline" size={20} color={colors.danger} />
                </Touchable>
              ) : null}
            </View>
          ) : null}
        </View>
      ))}

      <FormSheet
        key={current ? `c${current.id}` : editing ? "new" : "closed"}
        visible={editing != null}
        onClose={() => setEditing(null)}
        title={current ? `“${current.name}” düzenleniyor` : "Yeni kategori"}
        intro="Ör. Haftanın Teknik Direktörü (teknik direktör / yönetici, 1 kişi) ya da Haftanın 7'si (oyuncu, saha dizilişi, 7 kişi)."
        fields={fields}
        initial={formFrom(current)}
        submitLabel={current ? "Değişiklikleri kaydet" : "Kategoriyi ekle"}
        onSubmit={submit}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  flex: { flex: 1, minWidth: 0, gap: 2 },
  hint: { ...type.caption, color: colors.textSecondary },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  toggle: { flexDirection: "row", alignItems: "center", gap: space.sm },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface1,
    borderWidth: hairline,
    borderColor: colors.border,
  },
  rowOff: { opacity: 0.7 },
  icon: { width: 32, height: 32, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface3 },
  iconOn: { backgroundColor: colors.brand },
  name: { ...type.h4, color: colors.textPrimary },
  meta: { ...type.caption, color: colors.textTertiary },
  badges: { flexDirection: "row", gap: space.xs },
  tools: { gap: space.sm, alignItems: "center" },
});
