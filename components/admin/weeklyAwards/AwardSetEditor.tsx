/**
 * Haftanın enleri — TEK EKRANDA hafta kaydı (web: weeklyAwards/WeekEditor.js).
 *
 *   1. Hafta      lig + sezon, "Geçen hafta / Bu hafta" kısayolları, tarih
 *                 aralığı; ad OTOMATİK ("2026 · 49. Hafta — 1–7 Aralık").
 *   2. Sitede     ne kadar kalacağı: yeni hafta gelene kadar / N gün /
 *                 belirli güne kadar; ileri tarihte başlama. Altında
 *                 "Sitede şu tarihe kadar görünür" cümlesi.
 *   3. Kategoriler yöneticinin tanımladığı tüm aktif kategoriler alt alta;
 *                 her birinde o haftanın maç verisinden öneriler ve arama.
 *   4. Eylemler   taslak kaydet, yayınla, arşive al, taslağa al, sonraki
 *                 haftaya kopyala.
 * Lig ve sezon seçilmeden kaydetme / yayınlama yapılmaz (sunucu kuralı).
 */

import { useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { ChipsField, DateField, Panel, SegmentField, SelectField, ToggleField, confirmAction } from "@/components/admin";
import { Badge, Button, Chip, ChipGroup, Input, useToast, type Tone } from "@/components/ui";
import { hasAnyPermission } from "@/lib/admin/access";
import { errorText } from "@/lib/admin/errors";
import {
  catKey,
  createAwardSet,
  duplicateAwardSet,
  entryFilled,
  entryFromSuggestion,
  formFromSet,
  getAwardLeagues,
  getAwardSeasons,
  getAwardSuggestions,
  listCategories,
  payloadFromForm,
  PHASE_LABELS,
  phaseOf,
  publishAwardSet,
  searchAwardStaff,
  shiftDay,
  todayKey,
  unpublishAwardSet,
  updateAwardSet,
  visibilityPayload,
  visibilityPreview,
  warningText,
  weekBounds,
  withdrawAwardSet,
  type AwardCategory,
  type AwardForm,
  type PickEntry,
  type PublishWarning,
  type VisForm,
  type VisMode,
} from "@/lib/api/admin/weeklyAwards";
import { weekName } from "@/lib/api/weeklyAwards";
import { useAuth } from "@/providers/AuthProvider";
import { colors, radius, space, textScale, type } from "@/theme";

import { PlayerPickerSheet, TeamPickerSheet } from "./AwardPickers";
import { CategoryPicks } from "./CategoryPicks";

export const PHASE_TONE: Record<string, Tone> = { DRAFT: "neutral", SCHEDULED: "info", LIVE: "win", ARCHIVED: "warn" };

type PickerState =
  | null
  | { kind: "player"; category: AwardCategory; add: (e: PickEntry) => void; exclude: number[] }
  | { kind: "team"; add: (e: PickEntry) => void };

export function AwardSetEditor({ initial, onClose, onOpen }: { initial: AwardForm; onClose: () => void; onOpen?: (form: AwardForm) => void }) {
  const auth = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const canCreate = hasAnyPermission(auth.user, ["weekly_awards.create"]);
  const canUpdate = hasAnyPermission(auth.user, ["weekly_awards.update"]);
  const canPublish = hasAnyPermission(auth.user, ["weekly_awards.publish"]);
  const canUnpublish = hasAnyPermission(auth.user, ["weekly_awards.unpublish"]);

  const [f, setF] = useState<AwardForm>(initial);
  const [busy, setBusy] = useState("");
  const [dirty, setDirty] = useState(false);
  const [warnings, setWarnings] = useState<PublishWarning[]>([]);
  const [picker, setPicker] = useState<PickerState>(null);
  const set = (v: Partial<AwardForm>) => {
    setF((p) => ({ ...p, ...v }));
    setDirty(true);
  };
  const setVis = (v: Partial<VisForm>) => set({ vis: { ...f.vis, ...v } });
  const editable = f.id ? canUpdate : canCreate;

  const leagues = useQuery({
    queryKey: ["admin", "weeklyAwards", "leagues", f.id ? f.city_id ?? null : null],
    queryFn: () => getAwardLeagues(f.id ? f.city_id : null),
  });
  const league = leagues.data?.find((l) => l.id === f.league_id);
  const cityId = f.city_id ?? league?.cityId ?? null;

  const seasons = useQuery({
    queryKey: ["admin", "weeklyAwards", "seasons", f.league_id, cityId],
    queryFn: () => getAwardSeasons(f.league_id!, cityId),
    enabled: f.league_id != null,
  });
  // Yeni kayıtta en güncel sezon kendiliğinden seçilsin.
  useEffect(() => {
    if (!f.season_id && seasons.data?.length) setF((p) => ({ ...p, season_id: seasons.data[0].id }));
  }, [seasons.data, f.season_id]);

  // Bu kapsam için aktif kategoriler + sette seçimi olan eski / pasif olanlar.
  const cats = useQuery({
    queryKey: ["admin", "weeklyAwards", "categories", "active", cityId, f.league_id, f.season_id],
    queryFn: () => listCategories({ cityId, leagueId: f.league_id, seasonId: f.season_id, active: true }),
  });
  useEffect(() => {
    if (!cats.data) return;
    setF((p) => {
      const keys = new Set(cats.data.map(catKey));
      const keep = p.categories.filter((c) => !keys.has(catKey(c)) && (p.picks[catKey(c)] ?? []).length > 0);
      return { ...p, categories: [...cats.data, ...keep].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)) };
    });
  }, [cats.data]);

  const needsStaff = f.categories.some((c) => c.kind === "REFEREE");
  const staff = useQuery({
    queryKey: ["admin", "weeklyAwards", "staff", "hakem", cityId],
    queryFn: () => searchAwardStaff({ duty: "hakem", cityId }),
    enabled: needsStaff,
    staleTime: 5 * 60_000,
  });

  const rangeOk = Boolean(f.start_date && f.end_date && f.start_date <= f.end_date);
  const suggestions = useQuery({
    queryKey: ["admin", "weeklyAwards", "suggestions", cityId, f.league_id, f.season_id, f.start_date, f.end_date, f.id ?? null],
    queryFn: () => getAwardSuggestions({ cityId, leagueId: f.league_id!, seasonId: f.season_id, startDate: f.start_date, endDate: f.end_date, setId: f.id }),
    enabled: f.league_id != null && rangeOk,
    staleTime: 2 * 60_000,
  });
  const suggestMap = useMemo(() => {
    const map: Record<string, NonNullable<typeof suggestions.data>["categories"][number]["suggestions"]> = {};
    for (const c of suggestions.data?.categories ?? []) map[c.category_id != null ? `id:${c.category_id}` : `code:${c.code}`] = c.suggestions ?? [];
    return map;
  }, [suggestions.data]);

  const setEntries = (c: AwardCategory, list: PickEntry[]) => {
    setF((p) => ({ ...p, picks: { ...p.picks, [catKey(c)]: list } }));
    setDirty(true);
  };

  /** Boş tek kişilik kategorileri ilk öneriyle doldur (aynı oyuncu iki kez önerilmez). */
  const fillEmpty = () => {
    const used = new Set<number>();
    Object.values(f.picks).flat().forEach((e) => e.player_id && used.add(Number(e.player_id)));
    const next = { ...f.picks };
    let n = 0;
    for (const c of f.categories) {
      const k = catKey(c);
      if ((next[k] ?? []).length || c.display === "LINEUP" || !["PLAYER", "TEAM", "REFEREE"].includes(c.kind)) continue;
      const s = (suggestMap[k] ?? []).find((x) => x.kind !== "PLAYER" || !used.has(Number(x.player_id)));
      if (!s) continue;
      if (s.player_id) used.add(Number(s.player_id));
      next[k] = [entryFromSuggestion(s, c)];
      n += 1;
    }
    set({ picks: next });
    toast.show({ message: n ? `${n} kategori önerilerle dolduruldu. Kontrol edip kaydet.` : "Doldurulacak boş kategori ya da öneri yok.", tone: n ? "success" : "neutral" });
  };

  const autoName = weekName(f.start_date, f.end_date);
  const filledCats = f.categories.filter((c) => (f.picks[catKey(c)] ?? []).some((e) => entryFilled(e, c.kind))).length;
  const totalPicks = f.categories.reduce((n, c) => n + (f.picks[catKey(c)] ?? []).filter((e) => entryFilled(e, c.kind)).length, 0);
  const phase = phaseOf(f.visibility ? { visibility: f.visibility } : { status: f.status });
  const status = f.status ?? "DRAFT";

  const ensureReady = () => {
    let msg = "";
    if (!f.league_id) msg = "Lig seçimi zorunludur.";
    else if (!f.season_id) msg = "Sezon seçimi zorunludur.";
    else if (!rangeOk) msg = "Başlangıç tarihi bitiş tarihinden sonra olamaz.";
    else if (f.vis.mode === "until" && !f.vis.until) msg = "Sitede kalacağı son günü seç ya da başka bir süre seçeneği belirle.";
    else {
      const half = f.categories.find((c) => (f.picks[catKey(c)] ?? []).some((e) => !entryFilled(e, c.kind)));
      if (half) msg = `“${half.name}” kutusunda yarım kalan bir seçim var. Doldur ya da kaldır.`;
    }
    if (msg) toast.show({ message: msg, tone: "danger" });
    return !msg;
  };

  const run = async (name: string, task: () => Promise<void>) => {
    setBusy(name);
    try {
      await task();
      void queryClient.invalidateQueries({ queryKey: ["admin", "weeklyAwards", "list"] });
    } catch (e) {
      toast.show({ message: errorText(e), tone: "danger" });
    } finally {
      setBusy("");
    }
  };

  const persist = async () => {
    const body = payloadFromForm({ ...f, city_id: cityId });
    const saved = f.id ? await updateAwardSet(f.id, body) : await createAwardSet(body);
    const id = saved.id ?? f.id!;
    setF((p) => ({ ...p, id, status: saved.status ?? p.status, city_id: saved.city_id ?? p.city_id, visibility: saved.visibility ?? p.visibility }));
    setDirty(false);
    return id;
  };

  const saveDraft = () =>
    ensureReady() &&
    run("save", async () => {
      await persist();
      toast.show({ message: status === "PUBLISHED" ? "Kaydedildi; sitede de güncellendi." : "Taslak kaydedildi.", tone: "success" });
    });

  const publish = async () => {
    if (!ensureReady()) return;
    if (!totalPicks) {
      toast.show({ message: "Yayınlamak için en az bir kategoride seçim yap.", tone: "danger" });
      return;
    }
    if (!(await confirmAction({ title: `${autoName} yayınlansın mı?`, message: `${visibilityPreview(f.vis)} Oyuncuların piyasa değerleri güncellenir.`, confirmLabel: "Yayınla" }))) return;
    await run("publish", async () => {
      const id = await persist();
      const res = await publishAwardSet(id, visibilityPayload(f.vis));
      setWarnings(res.warnings ?? []);
      setF((p) => ({ ...p, id, status: "PUBLISHED", visibility: res.set?.visibility ?? p.visibility }));
      toast.show({ message: `Yayınlandı. ${res.set?.visibility?.label ?? ""}`.trim(), tone: "success" });
    });
  };

  const withdraw = async () => {
    if (!f.id) return;
    if (!(await confirmAction({ title: "Arşive alınsın mı?", message: "Siteden ve uygulamadan kalkar; oyuncuların ödülleri ve piyasa değeri korunur.", confirmLabel: "Arşive al" }))) return;
    await run("withdraw", async () => {
      const res = await withdrawAwardSet(f.id!);
      setF((p) => ({ ...p, status: res?.status ?? "UNPUBLISHED", visibility: res?.visibility ?? p.visibility }));
      toast.show({ message: "Arşive alındı. Ödüller ve piyasa değeri korunuyor.", tone: "success" });
    });
  };
  const unpublish = async () => {
    if (!f.id) return;
    if (!(await confirmAction({ title: "Taslağa alınsın mı?", message: "Siteden kalkar ve piyasa değeri etkisi geri alınır.", confirmLabel: "Taslağa al", destructive: true }))) return;
    await run("unpublish", async () => {
      const res = await unpublishAwardSet(f.id!);
      setF((p) => ({ ...p, status: "DRAFT", visibility: res?.visibility ?? undefined }));
      toast.show({ message: "Taslağa alındı. Piyasa değeri etkisi geri alındı.", tone: "success" });
    });
  };
  const duplicate = () =>
    f.id &&
    run("copy", async () => {
      if (dirty) await persist();
      const copy = await duplicateAwardSet(f.id!, true);
      toast.show({ message: `Kopyalandı: ${copy.display_name ?? weekName(copy.start_date, copy.end_date)} taslak olarak açıldı.`, tone: "success" });
      onOpen?.(formFromSet(copy));
    });

  const quick = [
    { label: "Geçen hafta", range: weekBounds(shiftDay(todayKey(), -7)) },
    { label: "Bu hafta", range: weekBounds(todayKey()) },
  ];
  const visText = visibilityPreview(f.vis);
  const liveLabel = f.visibility?.label;

  return (
    <View style={styles.wrap}>
      <View style={styles.rowBetween}>
        <Button label="Haftalar" icon="chevron-back" variant="ghost" size="sm" onPress={onClose} disabled={Boolean(busy)} />
        <Badge label={PHASE_LABELS[phase] ?? phase} tone={PHASE_TONE[phase] ?? "neutral"} dot={phase === "LIVE"} />
      </View>
      <View>
        <Text style={styles.eyebrow} {...textScale.badge}>
          {f.id ? "HAFTA KAYDI" : "YENİ HAFTA"}
        </Text>
        <Text style={styles.name} accessibilityRole="header" {...textScale.dense}>
          {autoName}
        </Text>
        {f.title ? (
          <Text style={styles.hint} {...textScale.dense}>
            {f.title}
          </Text>
        ) : null}
      </View>

      {/* ───── HAFTA ───── */}
      <Panel title="Hafta">
        <View style={styles.wrap}>
          <SelectField<number>
            label="Lig"
            required
            value={f.league_id}
            options={(leagues.data ?? []).map((l) => ({ value: l.id, label: l.label }))}
            onChange={(v) => {
              const l = leagues.data?.find((x) => x.id === v);
              set({ league_id: v, season_id: null, ...(f.id ? {} : { city_id: l?.cityId ?? null }) });
            }}
            disabled={!editable}
          />
          <SelectField<number>
            label="Sezon"
            required
            value={f.season_id}
            options={(seasons.data ?? []).map((s) => ({ value: s.id, label: s.label }))}
            placeholder={f.league_id ? "Sezon seç" : "Önce lig seç"}
            onChange={(v) => set({ season_id: v })}
            disabled={!editable || !f.league_id}
          />
          <ChipGroup scrollable contentPadding={0}>
            {quick.map((o) => (
              <Chip
                key={o.label}
                size="sm"
                label={o.label}
                selected={f.start_date === o.range.start_date && f.end_date === o.range.end_date}
                disabled={!editable}
                onPress={() => set({ start_date: o.range.start_date, end_date: o.range.end_date })}
              />
            ))}
            <Chip size="sm" icon="chevron-back" label="1 hafta geri" disabled={!editable} onPress={() => set({ start_date: shiftDay(f.start_date, -7), end_date: shiftDay(f.end_date, -7) })} />
            <Chip size="sm" icon="chevron-forward" label="1 hafta ileri" disabled={!editable} onPress={() => set({ start_date: shiftDay(f.start_date, 7), end_date: shiftDay(f.end_date, 7) })} />
          </ChipGroup>
          <View style={styles.pair}>
            <View style={styles.flex}>
              <DateField label="Başlangıç" required value={f.start_date} onChange={(v) => v && set({ start_date: v })} />
            </View>
            <View style={styles.flex}>
              <DateField label="Bitiş" required value={f.end_date} onChange={(v) => v && set({ end_date: v })} />
            </View>
          </View>
          <Text style={styles.hint} {...textScale.long}>
            Ad tarihten otomatik oluşur. Öneriler bu tarihlerdeki maçlardan gelir.
          </Text>
          <Input label="Özel başlık (isteğe bağlı)" value={f.title} onChangeText={(t) => set({ title: t })} editable={editable} placeholder="Ör. Derbi haftası" />
          <Input label="Not (yalnız yönetimde görünür)" value={f.notes} onChangeText={(t) => set({ notes: t })} multiline editable={editable} />
        </View>
      </Panel>

      {/* ───── SİTEDE NE KADAR KALSIN ───── */}
      <Panel title="Sitede ne kadar kalsın?">
        <View style={styles.wrap}>
          <SegmentField<VisMode>
            value={f.vis.mode}
            onChange={(m) => setVis(m === "until" ? { mode: m, until: f.vis.until || shiftDay(f.end_date || todayKey(), 7) } : { mode: m })}
            options={[
              { key: "next", label: "Yeni hafta gelene kadar" },
              { key: "days", label: "Belirli süre" },
              { key: "until", label: "Belirli güne kadar" },
            ]}
          />
          {f.vis.mode === "days" ? (
            <ChipsField<string>
              label="Kaç gün?"
              value={String(f.vis.days)}
              onChange={(v) => v && !Array.isArray(v) && setVis({ days: Number(v) })}
              options={[3, 5, 7, 10, 14, 21, 30].map((d) => ({ key: String(d), label: `${d} gün` }))}
            />
          ) : null}
          {f.vis.mode === "until" ? <DateField label="Sitede kalacağı son gün" value={f.vis.until} onChange={(v) => setVis({ until: v ?? "" })} /> : null}
          {f.vis.mode !== "next" ? <ToggleField label="Yeni hafta yayınlanınca daha erken kalksın" value={f.vis.replace} onChange={(v) => setVis({ replace: v })} /> : null}
          <DateField label="Görünmeye başlayacağı gün (boşsa hemen)" value={f.vis.from || null} clearable onChange={(v) => setVis({ from: v ?? "" })} />
          <View style={styles.visline}>
            <Text style={styles.vistext} {...textScale.long}>
              {phase === "DRAFT" || dirty ? visText : liveLabel || visText}
            </Text>
            {liveLabel && phase !== "DRAFT" && dirty ? (
              <Text style={styles.hint} {...textScale.long}>
                Şu an: {liveLabel}
              </Text>
            ) : null}
          </View>
        </View>
      </Panel>

      {/* ───── KATEGORİLER ───── */}
      <View style={styles.rowBetween}>
        <View style={styles.flex}>
          <Text style={styles.section} {...textScale.dense}>
            Bu haftanın enleri
          </Text>
          <Text style={styles.hint} {...textScale.dense}>
            {filledCats}/{f.categories.length} kategori dolu
            {suggestions.data ? ` · ${suggestions.data.match_count} maç, ${suggestions.data.player_count} oyuncu verisi` : ""}
          </Text>
        </View>
      </View>
      {editable && Object.keys(suggestMap).length ? <Button label="Boş kategorileri önerilerle doldur" icon="sparkles-outline" variant="secondary" size="sm" onPress={fillEmpty} /> : null}
      {!f.league_id ? (
        <Text style={styles.hint} {...textScale.long}>
          Lig seçince o haftanın maçlarından öneriler gelir.
        </Text>
      ) : null}
      {f.categories.length === 0 && !cats.isLoading ? (
        <Text style={styles.hint} {...textScale.long}>
          Bu kapsamda aktif kategori yok. “Kategoriler” sekmesinden ekleyebilir ya da aktifleştirebilirsin.
        </Text>
      ) : null}
      {f.categories.map((c) => (
        <CategoryPicks
          key={catKey(c)}
          category={c}
          entries={f.picks[catKey(c)] ?? []}
          onChange={(list) => setEntries(c, list)}
          suggestions={suggestMap[catKey(c)] ?? []}
          staff={staff.data ?? []}
          editable={editable}
          onPickPlayer={(add, exclude) => setPicker({ kind: "player", category: c, add, exclude })}
          onPickTeam={(add) => setPicker({ kind: "team", add })}
        />
      ))}

      {warnings.length ? (
        <Panel title="Yayın uyarıları">
          {warnings.map((w, i) => (
            // eslint-disable-next-line react/no-array-index-key
            <Text key={i} style={styles.warn} {...textScale.long}>
              {warningText(w, f.categories.find((c) => c.code === w.category)?.name)}
            </Text>
          ))}
        </Panel>
      ) : null}

      <View style={styles.actions}>
        {editable ? <Button label={status === "DRAFT" ? "Taslak kaydet" : "Kaydet"} icon="save-outline" variant="secondary" loading={busy === "save"} disabled={Boolean(busy)} onPress={() => void saveDraft()} /> : null}
        {canPublish && editable && status !== "PUBLISHED" ? (
          <Button label={status === "DRAFT" ? "Yayınla" : "Yeniden yayınla"} icon="megaphone-outline" loading={busy === "publish"} disabled={Boolean(busy)} onPress={() => void publish()} haptic="success" />
        ) : null}
        {canCreate && f.id ? <Button label="Sonraki haftaya kopyala" icon="copy-outline" variant="ghost" loading={busy === "copy"} disabled={Boolean(busy)} onPress={() => void duplicate()} /> : null}
        {canUnpublish && f.id && status === "PUBLISHED" ? <Button label="Arşive al" icon="archive-outline" variant="secondary" loading={busy === "withdraw"} disabled={Boolean(busy)} onPress={() => void withdraw()} /> : null}
        {canUnpublish && f.id && status !== "DRAFT" ? <Button label="Taslağa al" variant="ghost" loading={busy === "unpublish"} disabled={Boolean(busy)} onPress={() => void unpublish()} /> : null}
      </View>

      <PlayerPickerSheet
        visible={picker?.kind === "player"}
        onClose={() => setPicker(null)}
        title={picker?.kind === "player" ? picker.category.name : "Oyuncu seç"}
        position={picker?.kind === "player" && picker.category.display !== "LINEUP" ? picker.category.position_group : null}
        cityId={cityId}
        exclude={picker?.kind === "player" ? picker.exclude : []}
        onPick={(p) => {
          if (picker?.kind !== "player") return;
          const lineup = picker.category.display === "LINEUP";
          picker.add({
            key: `p${Date.now().toString(36)}${p.playerId}`,
            player_id: Number(p.playerId),
            group: lineup ? (p.positionKnown !== false && p.positionGroup) || "MIDFIELDER" : undefined,
            view: { name: p.playerName, img: p.playerImg, sub: p.teamName || "" },
          });
        }}
      />
      <TeamPickerSheet
        visible={picker?.kind === "team"}
        onClose={() => setPicker(null)}
        cityId={cityId}
        onPick={(t) => {
          if (picker?.kind !== "team") return;
          picker.add({ key: `t${Date.now().toString(36)}${t.teamId}`, team_id: t.teamId, view: { name: t.teamName, img: t.teamLogo, sub: "" } });
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  flex: { flex: 1, minWidth: 0 },
  pair: { flexDirection: "row", gap: space.sm },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  eyebrow: { ...type.overline, color: colors.textTertiary },
  name: { ...type.h2, color: colors.textPrimary },
  section: { ...type.h3, color: colors.textPrimary },
  hint: { ...type.caption, color: colors.textSecondary },
  warn: { ...type.bodySm, color: colors.warn },
  visline: { gap: space.xxs, padding: space.md, borderRadius: radius.lg, backgroundColor: colors.brandDim },
  vistext: { ...type.bodySm, color: colors.textPrimary },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
