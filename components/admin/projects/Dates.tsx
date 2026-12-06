/**
 * TARİHLER — projenin dönemleri ve kilometre taşları.
 *
 * Üstte tek satırlık mini çizgi (dönemler tek çizgide, çakışma kesikli), hazır
 * dönem çipleri (Hazırlık, Erken kayıt, Kayıt, Organizasyon, Play-Off, Final…
 * sunucu `meta.presets`; yoksa yerel liste) ve serbest adla özel kalem. Her
 * kalem: ad, başlangıç – bitiş, süre, bugüne göre durum; dokununca düzenle /
 * sil. Kilometre taşı tek günlüktür.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { DateField, Panel, confirmAction } from "@/components/admin";
import { BottomSheet, Button, Chip, EmptyState, ErrorState, Input, SegmentedControl, SkeletonCard, Touchable } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import {
  COLOR_CHOICES,
  FALLBACK_MILESTONES,
  FALLBACK_PRESETS,
  STATE_LABEL,
  addIsoDays,
  dayNum,
  durationDays,
  isHex,
  presetColor,
  rangeText,
  shortPresetLabel,
  stateOf,
  todayIsoLocal,
} from "@/lib/admin/projectTimeline";
import { lifecycleKeys } from "@/lib/api/admin/projectLifecycle";
import {
  createPeriod,
  deletePeriod,
  listPeriods,
  timelineKeys,
  updatePeriod,
  type Period,
  type PeriodInput,
  type PeriodKind,
  type PeriodPreset,
  type PeriodsView,
} from "@/lib/api/admin/projectTimeline";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { useProject } from "./ProjectContext";
import { PeriodStrip } from "./timeline/PeriodStrip";
import { Help, Pill } from "./ui";

interface Draft {
  id: number | null;
  kind: PeriodKind;
  preset: string | null;
  name: string;
  start: string | null;
  end: string | null;
  color: string | null;
  description: string;
}

export function DatesSection() {
  const { id, canEdit, notify, ops } = useProject();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: timelineKeys.periods(id), queryFn: () => listPeriods(id), enabled: id > 0 });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const view = q.data;
  const items = view?.items ?? [];
  const presets: PeriodPreset[] = view?.meta?.presets?.length ? view.meta.presets : FALLBACK_PRESETS;
  const milestones: PeriodPreset[] = view?.meta?.milestones?.length ? view.meta.milestones : FALLBACK_MILESTONES;

  const refreshOthers = () => {
    void qc.invalidateQueries({ queryKey: timelineKeys.all });
    void qc.invalidateQueries({ queryKey: lifecycleKeys.brief(id) });
    void qc.invalidateQueries({ queryKey: ["admin", "tools", "events"] });
    void ops.reload();
  };
  const apply = (next: PeriodsView) => {
    if (next?.items) qc.setQueryData(timelineKeys.periods(id), (old: PeriodsView | undefined) => ({ ...(old ?? ({} as PeriodsView)), ...next }));
    refreshOthers();
  };

  const startNew = (kind: PeriodKind, preset: PeriodPreset | null) => {
    const last = items.filter((p) => p.kind === "period").reduce<string | null>((m, p) => (!m || p.end_date > m ? p.end_date : m), null);
    const start = last && last >= todayIsoLocal() ? addIsoDays(last, 1) : todayIsoLocal();
    setError("");
    setDraft({
      id: null,
      kind,
      preset: preset?.key ?? null,
      name: preset ? shortPresetLabel(preset.label) : "",
      start,
      end: kind === "milestone" ? start : addIsoDays(start, 13),
      color: null,
      description: "",
    });
  };
  const edit = (p: Period) => {
    setError("");
    setDraft({ id: p.id, kind: p.kind, preset: p.preset, name: p.name, start: p.start_date, end: p.end_date, color: p.color, description: p.description || "" });
  };

  const save = async () => {
    if (!draft) return;
    const name = draft.name.trim();
    if (!name) return setError("Bir ad yazın ya da hazır dönem seçin.");
    if (!draft.start) return setError("Başlangıç tarihi gerekli.");
    const end = draft.kind === "milestone" ? draft.start : draft.end || draft.start;
    if (end < draft.start) return setError("Bitiş, başlangıçtan önce olamaz.");
    const body: PeriodInput = { kind: draft.kind, name, preset: draft.preset, start_date: draft.start, end_date: end, description: draft.description.trim() };
    if (isHex(draft.color)) body.color = draft.color;
    setBusy(true);
    setError("");
    try {
      const res = draft.id ? await updatePeriod(id, draft.id, body) : await createPeriod(id, body);
      apply(res);
      setDraft(null);
      notify(draft.id ? "Kalem güncellendi." : "Kalem eklendi.");
    } catch (err) {
      setError(errorText(err, "Kaydedilemedi."));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!draft?.id) return;
    const ok = await confirmAction({ title: "Kalem silinsin mi?", message: `"${draft.name}" takvimden kalkacak.`, confirmLabel: "Sil", destructive: true });
    if (!ok) return;
    setBusy(true);
    try {
      apply(await deletePeriod(id, draft.id));
      setDraft(null);
      notify("Kalem silindi.");
    } catch (err) {
      setError(errorText(err, "Silinemedi."));
    } finally {
      setBusy(false);
    }
  };

  if (q.isLoading) return <SkeletonCard />;
  if (q.error && !view) return <ErrorState error={q.error} onRetry={() => void q.refetch()} variant="inline" />;

  return (
    <View style={styles.wrap}>
      <Panel title="Proje çizgisi" titleAccessory={<Help k="dashed" />}>
        {items.length ? (
          <>
            <PeriodStrip periods={items} />
            {view?.span ? <Text style={styles.muted} {...textScale.dense}>{rangeText({ kind: "period", start_date: view.span.start, end_date: view.span.end })} · {dayNum(view.span.end) - dayNum(view.span.start) + 1} gün</Text> : null}
          </>
        ) : (
          <Text style={styles.muted} {...textScale.long}>Henüz tarih yok. Aşağıdan Hazırlık, Organizasyon, Play-Off gibi bir dönem seçip başlangıç ve bitişini girin.</Text>
        )}
        {(view?.warnings ?? []).filter((w) => w.type === "dependency" || w.type === "project_range").slice(0, 2).map((w, i) => (
          <View key={i} style={styles.warn}>
            <Ionicons name="alert-circle-outline" size={14} color={colors.warn} />
            <Text style={styles.warnText} {...textScale.dense}>{w.message}</Text>
          </View>
        ))}
      </Panel>

      {canEdit ? (
        <Panel title="Hazır dönemler">
          <View style={styles.chips}>
            {presets.map((p) => (
              <Chip key={p.key} label={shortPresetLabel(p.label)} size="sm" onPress={() => startNew("period", p)} />
            ))}
            <Chip label="Özel dönem" icon="add" size="sm" selected onPress={() => startNew("period", null)} />
          </View>
          <View style={styles.chips}>
            {milestones.map((p) => (
              <Chip key={p.key} label={p.label} icon="diamond-outline" size="sm" onPress={() => startNew("milestone", p)} />
            ))}
          </View>
        </Panel>
      ) : null}

      <Panel title={`Dönemler ve kilometre taşları${items.length ? ` (${items.length})` : ""}`} titleAccessory={<Help k="period" />}>
        {!items.length ? (
          <EmptyState compact variant="inline" icon="calendar-outline" title="Dönem eklenmedi" body="Eklediğiniz tarihler Projeler takvimine ve Ajanda'ya da yansır." />
        ) : (
          items.map((p) => {
            const st = stateOf(p);
            const color = presetColor(p.preset, p.color);
            return (
              <Touchable key={p.id} feedback="row" haptic="light" onPress={() => (canEdit ? edit(p) : undefined)} style={styles.row} accessibilityRole="button" accessibilityLabel={`${p.name}, ${rangeText(p)}, ${STATE_LABEL[st]}`}>
                <View style={[styles.swatch, { backgroundColor: color }, p.kind === "milestone" ? styles.diamond : null]} />
                <View style={styles.flex}>
                  <Text style={styles.rowTitle} numberOfLines={1} {...textScale.dense}>{p.name}</Text>
                  <Text style={styles.muted} numberOfLines={1} {...textScale.dense}>
                    {rangeText(p)}{p.kind === "period" ? ` · ${durationDays(p)} gün` : ""}
                  </Text>
                </View>
                <Pill label={STATE_LABEL[st]} color={st === "now" ? colors.win : st === "past" ? colors.textSecondary : colors.info} />
                {canEdit ? <Ionicons name="create-outline" size={18} color={colors.textTertiary} /> : null}
              </Touchable>
            );
          })
        )}
      </Panel>

      <PeriodSheet draft={draft} presets={draft?.kind === "milestone" ? milestones : presets} busy={busy} error={error} onChange={setDraft} onClose={() => setDraft(null)} onSave={() => void save()} onRemove={() => void remove()} />
    </View>
  );
}

function PeriodSheet({ draft, presets, busy, error, onChange, onClose, onSave, onRemove }: {
  draft: Draft | null;
  presets: PeriodPreset[];
  busy: boolean;
  error: string;
  onChange: (d: Draft | null) => void;
  onClose: () => void;
  onSave: () => void;
  onRemove: () => void;
}) {
  const last = React.useRef(draft);
  if (draft) last.current = draft;
  const d = draft ?? last.current;
  if (!d) return null;
  const set = (patch: Partial<Draft>) => onChange({ ...d, ...patch });
  const milestone = d.kind === "milestone";
  return (
    <BottomSheet
      visible={draft != null}
      onClose={onClose}
      title={d.id ? "Kalemi düzenle" : milestone ? "Kilometre taşı ekle" : "Dönem ekle"}
      snap="full"
      footer={
        <View style={styles.footer}>
          {d.id ? <Button label="Sil" variant="ghost" onPress={onRemove} disabled={busy} /> : null}
          <View style={styles.flex} />
          <Button label={d.id ? "Kaydet" : "Ekle"} onPress={onSave} loading={busy} />
        </View>
      }
    >
      <View style={styles.form}>
        <SegmentedControl
          items={[{ key: "period", label: "Dönem" }, { key: "milestone", label: "Kilometre taşı" }]}
          value={d.kind}
          onChange={(k) => set({ kind: k as PeriodKind, preset: null, end: k === "milestone" ? d.start : d.end })}
          size="sm"
        />
        <View style={styles.kindHelp}>
          <Text style={styles.kindHelpText} {...textScale.dense}>
            Dönem mi, kilometre taşı mı?
          </Text>
          <Help k="period" />
          <Help k="milestone" />
        </View>
        <View style={styles.chips}>
          {presets.map((p) => (
            <Chip key={p.key} label={shortPresetLabel(p.label)} size="sm" selected={d.preset === p.key} onPress={() => set({ preset: p.key, name: shortPresetLabel(p.label), color: null })} />
          ))}
        </View>
        <Input label="Ad" value={d.name} onChangeText={(name) => set({ name, preset: d.preset && shortPresetLabel(presets.find((p) => p.key === d.preset)?.label || "") === name ? d.preset : null })} placeholder="ör. Erken kayıt dönemi" />
        <DateField
          label={milestone ? "Tarih" : "Başlangıç"}
          value={d.start}
          onChange={(v) => set({ start: v, end: milestone || !v || (d.end && d.end >= v) ? (milestone ? v : d.end) : addIsoDays(v, 13) })}
          required
        />
        {!milestone ? <DateField label="Bitiş" value={d.end} onChange={(v) => set({ end: v })} required /> : null}
        <Text style={styles.label} {...textScale.badge}>RENK</Text>
        <View style={styles.chips}>
          {COLOR_CHOICES.map((c) => (
            <Touchable key={c} feedback="icon" haptic="selection" onPress={() => set({ color: c })} style={[styles.colorDot, { backgroundColor: c }, d.color?.toLowerCase() === c.toLowerCase() ? styles.colorOn : null]} accessibilityRole="button" accessibilityLabel="Renk seç" />
          ))}
        </View>
        <Input label="Not" value={d.description} onChangeText={(description) => set({ description })} placeholder="İsteğe bağlı" multiline numberOfLines={2} />
        {error ? <Text style={styles.error} {...textScale.dense}>{error}</Text> : null}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  kindHelp: { flexDirection: "row", alignItems: "center", gap: space.sm },
  kindHelpText: { ...type.caption, color: colors.textSecondary },
  wrap: { gap: space.md },
  flex: { flex: 1, minWidth: 0 },
  muted: { ...type.caption, color: colors.textTertiary },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  warn: { flexDirection: "row", alignItems: "center", gap: space.xs, marginTop: space.xs },
  warnText: { ...type.caption, color: colors.warn, flex: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 56, paddingVertical: space.sm, borderBottomWidth: hairline, borderBottomColor: colors.border },
  swatch: { width: 14, height: 14, borderRadius: radius.sm },
  diamond: { transform: [{ rotate: "45deg" }], borderRadius: 2, width: 12, height: 12 },
  rowTitle: { ...type.h3, color: colors.textPrimary },
  footer: { flexDirection: "row", alignItems: "center", gap: space.sm },
  form: { gap: space.md, paddingBottom: space.lg },
  label: { ...type.overline, color: colors.textTertiary },
  colorDot: { width: 32, height: 32, borderRadius: radius.pill, borderWidth: 2, borderColor: "transparent" },
  colorOn: { borderColor: colors.textPrimary },
  error: { ...type.bodySm, color: colors.danger },
});
