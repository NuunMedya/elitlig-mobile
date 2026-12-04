/**
 * HAFTANIN ENLERİ — yönetim (web: pages/management/weeklyAwards/).
 *
 * İki sekme:
 *   Haftalar    : hafta kayıtları; adı tarihten otomatik ("2026 · 49. Hafta —
 *                 1–7 Aralık"), durum sade (Taslak / Planlandı / Sitede /
 *                 Arşivde) ve "Sitede şu tarihe kadar görünür" satırı. Karta
 *                 dokununca tek ekranlı düzenleyici
 *                 (components/admin/weeklyAwards/AwardSetEditor) açılır.
 *                 Basılı tutunca: kopyala, yayınla, arşive al, taslağa al, sil.
 *   Kategoriler : hangi ödüllerin verileceği (oyuncu, takım, teknik direktör,
 *                 hakem, serbest içerik), kaç kişi, kapsam ve sıra.
 */

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import Ionicons from "@expo/vector-icons/Ionicons";
import { StyleSheet, Text, View } from "react-native";

import { ActionSheet, AdminList, AdminScreen, confirmAction, useAdminMutation } from "@/components/admin";
import { StatusTiles, toneColor } from "@/components/admin/matches/opsKit";
import { AwardSetEditor, PHASE_TONE } from "@/components/admin/weeklyAwards/AwardSetEditor";
import { CategoryManager } from "@/components/admin/weeklyAwards/CategoryManager";
import { Badge, FAB, SegmentedControl, Touchable, useToast } from "@/components/ui";
import { colors, hairline, radius, space, textScale, type } from "@/theme";
import { hasAnyPermission } from "@/lib/admin/access";
import { errorText } from "@/lib/admin/errors";
import {
  deleteAwardSet,
  duplicateAwardSet,
  emptyAwardForm,
  formFromSet,
  getAwardSet,
  listAwardSets,
  PHASE_LABELS,
  phaseOf,
  publishAwardSet,
  unpublishAwardSet,
  withdrawAwardSet,
  type AdminAwardSet,
  type AwardForm,
} from "@/lib/api/admin/weeklyAwards";
import { iconOf, isoWeek, itemLabel, setName } from "@/lib/api/weeklyAwards";
import { useAuth } from "@/providers/AuthProvider";

const PERMS = ["weekly_awards.view", "weekly_awards.update"] as const;

const FILTERS = [
  { key: "ALL", label: "Tümü" },
  { key: "LIVE", label: "Sitede" },
  { key: "DRAFT", label: "Taslak" },
  { key: "SCHEDULED", label: "Planlandı" },
  { key: "ARCHIVED", label: "Arşivde" },
];

type Tab = "weeks" | "categories";

export default function WeeklyAwardsAdminScreen() {
  const auth = useAuth();
  const toast = useToast();
  const canCreate = hasAnyPermission(auth.user, ["weekly_awards.create"]);
  const canPublish = hasAnyPermission(auth.user, ["weekly_awards.publish"]);
  const canUnpublish = hasAnyPermission(auth.user, ["weekly_awards.unpublish"]);
  const canDelete = hasAnyPermission(auth.user, ["weekly_awards.delete"]);
  const [tab, setTab] = useState<Tab>("weeks");
  const [phase, setPhase] = useState("ALL");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<AwardForm | null>(null);
  const [editorKey, setEditorKey] = useState(0);
  const [menu, setMenu] = useState<AdminAwardSet | null>(null);

  const list = useQuery({ queryKey: ["admin", "weeklyAwards", "list"], queryFn: () => listAwardSets(), enabled: !editing });
  const invalidate = [["admin", "weeklyAwards", "list"]];
  const withdraw = useAdminMutation((s: AdminAwardSet) => withdrawAwardSet(s.id), { success: "Arşive alındı. Oyuncuların ödülleri ve piyasa değeri korunuyor.", invalidate });
  const unpublish = useAdminMutation((s: AdminAwardSet) => unpublishAwardSet(s.id), { success: "Taslağa alındı. Piyasa değeri etkisi geri alındı.", invalidate });
  const publish = useAdminMutation((s: AdminAwardSet) => publishAwardSet(s.id), {
    success: (r) => (r.warnings?.length ? `Yayınlandı · ${r.warnings.length} uyarı var. ${r.set?.visibility?.label ?? ""}` : `Yayınlandı. ${r.set?.visibility?.label ?? ""}`),
    invalidate,
  });
  const remove = useAdminMutation((s: AdminAwardSet) => deleteAwardSet(s.id), { success: "Hafta kaydı silindi.", invalidate });

  const openForm = (form: AwardForm) => {
    setEditing(form);
    setEditorKey((k) => k + 1);
  };
  const open = async (id: number) => {
    try {
      openForm(formFromSet(await getAwardSet(id)));
    } catch (e) {
      toast.show({ message: errorText(e), tone: "danger" });
    }
  };
  const duplicate = async (s: AdminAwardSet) => {
    try {
      const copy = await duplicateAwardSet(s.id, true);
      toast.show({ message: `${setName(copy)} taslak olarak oluşturuldu. Seçimleri güncelleyip yayınla.`, tone: "success" });
      openForm(formFromSet(copy));
    } catch (e) {
      toast.show({ message: errorText(e), tone: "danger" });
    }
  };

  if (editing) {
    return (
      <AdminScreen title="Haftanın enleri" subtitle={editing.id ? "Hafta kaydı" : "Yeni hafta"} permission={PERMS}>
        <AwardSetEditor key={editorKey} initial={editing} onClose={() => setEditing(null)} onOpen={openForm} />
      </AdminScreen>
    );
  }

  const data = list.data ?? [];
  const count = (k: string) => (k === "ALL" ? data.length : data.filter((s) => phaseOf(s) === k).length);
  const needle = q.trim().toLocaleLowerCase("tr-TR");
  const items = data.filter(
    (s) =>
      (phase === "ALL" || phaseOf(s) === phase) &&
      (!needle || [setName(s), s.title].join(" ").toLocaleLowerCase("tr-TR").includes(needle)),
  );
  const tabs = (
    <SegmentedControl<Tab>
      items={[
        { key: "weeks", label: "Haftalar", icon: "calendar-outline" },
        { key: "categories", label: "Kategoriler", icon: "layers-outline" },
      ]}
      value={tab}
      onChange={setTab}
    />
  );

  if (tab === "categories") {
    return (
      <AdminScreen title="Haftanın enleri" subtitle="Kategoriler (kulvarlar)" permission={PERMS} bottom={tabs}>
        <CategoryManager />
      </AdminScreen>
    );
  }

  const menuPhase = menu ? phaseOf(menu) : null;
  return (
    <AdminScreen
      title="Haftanın enleri"
      subtitle="Haftalar, süreler ve ödüller"
      permission={PERMS}
      scroll={false}
      bottom={tabs}
      overlay={canCreate ? <FAB icon="add" label="Yeni hafta" extended onPress={() => openForm(emptyAwardForm())} accessibilityLabel="Yeni hafta" /> : null}
    >
      <AdminList
        data={items}
        loading={list.isLoading}
        error={list.error}
        onRetry={list.refetch}
        refreshing={list.isRefetching}
        onRefresh={list.refetch}
        search={q}
        onSearch={setQ}
        searchPlaceholder="Hafta ara (ör. 49. Hafta, Aralık)"
        filters={FILTERS.map((f) => ({ ...f, count: count(f.key) }))}
        filter={phase}
        onFilter={setPhase}
        emptyIcon="ribbon-outline"
        emptyTitle="Henüz hafta kaydı yok"
        emptyBody="Lig ve sezonu seç; öneriler o haftanın maçlarından gelir. Seçip yayınlaman yeterli."
        keyExtractor={(s) => String(s.id)}
        extraHeader={
          data.length ? (
            <StatusTiles
              items={[
                { key: "LIVE", label: "Sitede", value: count("LIVE"), tone: "win", icon: "globe-outline" },
                { key: "DRAFT", label: "Taslak", value: count("DRAFT"), tone: "neutral", icon: "create-outline" },
                { key: "ARCHIVED", label: "Arşivde", value: count("ARCHIVED"), tone: "warn", icon: "archive-outline" },
              ]}
              value={phase === "ALL" ? null : (phase as "LIVE")}
              onChange={(k) => setPhase(k ?? "ALL")}
            />
          ) : null
        }
        renderItem={({ item }) => <AwardCard set={item} onPress={() => void open(item.id)} onLongPress={() => setMenu(item)} />}
      />
      <ActionSheet
        visible={menu != null}
        onClose={() => setMenu(null)}
        title={menu ? setName(menu) : undefined}
        actions={[
          { label: menu?.status === "DRAFT" ? "Düzenle" : "Aç", icon: "create-outline", onPress: () => menu && void open(menu.id) },
          { label: "Sonraki haftaya kopyala", hint: "Aynı lig, sezon ve süre; seçimler taslağa kopyalanır", icon: "copy-outline", hidden: !canCreate, onPress: () => menu && void duplicate(menu) },
          { label: "Yayınla", icon: "megaphone-outline", hidden: !canPublish || menu?.status !== "DRAFT", onPress: () => menu && publish.mutate(menu) },
          { label: "Arşive al", hint: "Siteden kalkar; ödüller ve piyasa değeri korunur", icon: "archive-outline", hidden: !canUnpublish || menu?.status !== "PUBLISHED", onPress: () => menu && withdraw.mutate(menu) },
          { label: "Yeniden yayınla", icon: "megaphone-outline", hidden: !canPublish || !(menu?.status === "UNPUBLISHED" || menu?.status === "ARCHIVED" || (menu?.status === "PUBLISHED" && menuPhase === "ARCHIVED")), onPress: () => menu && publish.mutate(menu) },
          {
            label: "Taslağa al",
            hint: "Piyasa değeri etkisi geri alınır",
            icon: "arrow-undo-outline",
            hidden: !canUnpublish || !menu || menu.status === "DRAFT",
            onPress: async () => {
              const s = menu;
              if (s && (await confirmAction({ title: "Taslağa alınsın mı?", message: "Siteden kalkar ve piyasa değeri etkisi geri alınır.", confirmLabel: "Taslağa al", destructive: true }))) unpublish.mutate(s);
            },
          },
          {
            label: "Sil",
            icon: "trash-outline",
            danger: true,
            hidden: !canDelete || menu?.status !== "DRAFT",
            onPress: async () => {
              const s = menu;
              if (s && (await confirmAction({ title: `“${setName(s)}” silinsin mi?`, confirmLabel: "Sil", destructive: true }))) remove.mutate(s);
            },
          },
        ]}
      />
    </AdminScreen>
  );
}

/**
 * Hafta kartı: solda hafta pulu (ISO hafta no), otomatik ad, durum ve
 * "sitede şu tarihe kadar" satırı; altında doldurulan kategorilerin
 * simgeleri (yöneticinin tanımladığı kategoriler, sayısı sabit değil).
 */
function AwardCard({ set, onPress, onLongPress }: { set: AdminAwardSet; onPress: () => void; onLongPress: () => void }) {
  const items = set.items ?? [];
  const phase = phaseOf(set);
  const tone = PHASE_TONE[phase] ?? "neutral";
  const name = setName(set);
  const week = set.start_date ? isoWeek(String(set.start_date).slice(0, 10)).week : null;
  // Doldurulan kategoriler (aynı kategori bir kez), sıra korunur.
  const shelf: { key: string; icon: string; label: string; n: number }[] = [];
  for (const it of items) {
    const key = String(it.category_id ?? it.award_type);
    const found = shelf.find((x) => x.key === key);
    if (found) found.n += 1;
    else shelf.push({ key, icon: it.category_icon ?? "", label: itemLabel(it), n: 1 });
  }
  return (
    <Touchable
      feedback="card"
      onPress={onPress}
      onLongPress={onLongPress}
      style={styles.card}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${PHASE_LABELS[phase] ?? phase}, ${shelf.length} kategori dolu. ${set.visibility?.label ?? ""}`}
      accessibilityHint="Eylemler için basılı tut"
    >
      <View style={[styles.rail, { backgroundColor: toneColor(tone) }]} />
      <View style={styles.head}>
        <View style={styles.week}>
          <Text style={styles.weekNo} {...textScale.badge}>
            {week ?? "—"}
          </Text>
          <Text style={styles.weekLabel} {...textScale.badge}>
            HAFTA
          </Text>
        </View>
        <View style={styles.flex}>
          <Text style={styles.title} numberOfLines={2} {...textScale.dense}>
            {name}
          </Text>
          {set.title ? (
            <Text style={styles.meta} numberOfLines={1} {...textScale.dense}>
              {set.title}
            </Text>
          ) : null}
        </View>
        <Badge label={PHASE_LABELS[phase] ?? phase} tone={tone} size="xs" dot={phase === "LIVE"} />
      </View>
      {set.visibility?.label ? (
        <View style={styles.vis}>
          <Ionicons name="time-outline" size={14} color={colors.textTertiary} />
          <Text style={styles.visText} numberOfLines={2} {...textScale.dense}>
            {set.visibility.label}
          </Text>
        </View>
      ) : null}
      {shelf.length ? (
        <View style={styles.shelf}>
          {shelf.map((x) => (
            <View key={x.key} style={styles.award} accessibilityLabel={`${x.label}${x.n > 1 ? `, ${x.n} seçim` : ""}`}>
              <View style={styles.medal}>
                <Ionicons name={iconOf(x.icon)} size={13} color={colors.onDark} />
              </View>
              <Text style={styles.awardLabel} numberOfLines={2} {...textScale.badge}>
                {x.n > 1 ? `${x.n} kişi` : x.label.replace(/^Haftanın\s+/i, "")}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.meta} {...textScale.dense}>
          Henüz seçim yapılmadı
        </Text>
      )}
    </Touchable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: {
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.surface1,
    borderWidth: hairline,
    borderColor: colors.glassLine,
    overflow: "hidden",
  },
  rail: { position: "absolute", left: 0, top: 0, bottom: 0, width: 3 },
  head: { flexDirection: "row", alignItems: "center", gap: space.md },
  week: {
    width: 46,
    height: 46,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.brandDim,
    borderWidth: hairline,
    borderColor: colors.brandBorder,
  },
  weekNo: { ...type.scoreSm, color: colors.brandAccent },
  weekLabel: { ...type.nano, color: colors.textTertiary },
  title: { ...type.h3, color: colors.textPrimary },
  meta: { ...type.caption, color: colors.textTertiary, marginTop: space.xxs },
  vis: { flexDirection: "row", alignItems: "center", gap: space.xs },
  visText: { ...type.caption, color: colors.textSecondary, flex: 1 },
  shelf: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  award: { alignItems: "center", gap: space.xxs, width: 62 },
  medal: {
    width: 28,
    height: 28,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.brand,
  },
  awardLabel: { ...type.nano, color: colors.textSecondary, textAlign: "center" },
});
