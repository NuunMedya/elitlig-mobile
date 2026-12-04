/**
 * STATÜ SİHİRBAZI (web features/seasonStructure/StructureBuilder.js).
 *
 * Önce bir şablon seçilir: tek grup lig (şampiyonluk / yükselme / düşme
 * bölgeleri), gruplar + eleme, en iyi 3.ler, aşamalı turnuva, lig + play-off,
 * üst/alt lig (baraj), kupa (bay ile), lig + kupa. Sonra parçalar ayarlanır:
 * grup aşaması, kim yükselir, eleme turları (rövanş, deplasman golü, bay),
 * kupa. Altta sunucunun ürettiği plan aşama aşama önizlenir; "Statüyü kur"
 * planı tek işlemde kaydeder (mevcut gruplar kaldırılır, maçlar silinmez).
 */

import { useQuery } from "@tanstack/react-query";
import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { FieldLabel, SegmentField, ToggleField, confirmAction } from "@/components/admin";
import { Badge, BottomSheet, Button, Chip, ChipGroup, Odometer, Skeleton } from "@/components/ui";
import { BumpButtons, NumberedSection } from "@/components/admin/matches/opsKit";
import { errorText } from "@/lib/admin/errors";
import { buildStructure, previewStructure, type StructurePreview, type StructureTemplate } from "@/lib/api/admin/leagues";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

const QUALIFIER_OPTIONS = [2, 4, 8, 16, 32];

type Advance = "groups" | "overall" | "none";

export interface Shape {
  preset: string;
  useGroups: boolean;
  groupCount: number;
  groupSize: number;
  format: "fikstur" | "serbest";
  groupDouble: boolean;
  advance: Advance;
  perGroup: number;
  qualifiers: number;
  bestCount: number;
  allowByes: boolean;
  koDouble: boolean;
  finalDouble: boolean;
  thirdPlace: boolean;
  pairing: "auto" | "seeded";
  awayGoals: boolean;
  champion: boolean;
  promotion: number;
  relegation: number;
  secondRound: boolean;
  srCount: number;
  srPerGroup: number;
  divisions: boolean;
  upperSize: number;
  lowerSize: number;
  divPromotion: number;
  divRelegation: number;
  divPlayoff: boolean;
  cup: boolean;
  cupTeams: number;
  cupDouble: boolean;
  cupThird: boolean;
}

export const DEFAULT_SHAPE: Shape = {
  preset: "grup-eleme",
  useGroups: true,
  groupCount: 4,
  groupSize: 4,
  format: "fikstur",
  groupDouble: false,
  advance: "groups",
  perGroup: 2,
  qualifiers: 4,
  bestCount: 0,
  allowByes: false,
  koDouble: false,
  finalDouble: false,
  thirdPlace: false,
  pairing: "auto",
  awayGoals: false,
  champion: false,
  promotion: 0,
  relegation: 0,
  secondRound: false,
  srCount: 2,
  srPerGroup: 2,
  divisions: false,
  upperSize: 8,
  lowerSize: 8,
  divPromotion: 2,
  divRelegation: 2,
  divPlayoff: false,
  cup: false,
  cupTeams: 16,
  cupDouble: false,
  cupThird: false,
};

/** Hazır şablonlar (web ile aynı). */
export const PRESETS: { key: string; label: string; patch: Partial<Shape> }[] = [
  { key: "lig", label: "Tek grup lig", patch: { useGroups: true, groupCount: 1, groupSize: 10, format: "fikstur", advance: "none", champion: true } },
  { key: "grup-eleme", label: "Gruplar + eleme", patch: { useGroups: true, groupCount: 4, groupSize: 4, advance: "groups", perGroup: 2 } },
  { key: "en-iyiler", label: "En iyi 3.ler", patch: { useGroups: true, groupCount: 6, groupSize: 4, advance: "groups", perGroup: 2, bestCount: 4 } },
  { key: "asamali", label: "Aşamalı turnuva", patch: { useGroups: true, groupCount: 4, groupSize: 4, secondRound: true, srCount: 2, srPerGroup: 2, advance: "groups", perGroup: 1 } },
  { key: "playoff", label: "Lig + play-off", patch: { useGroups: false, advance: "overall", qualifiers: 4 } },
  { key: "ust-alt", label: "Üst / alt lig", patch: { divisions: true, advance: "none" } },
  { key: "kupa", label: "Kupa", patch: { useGroups: false, advance: "none", cup: true, cupTeams: 16 } },
  { key: "lig-kupa", label: "Lig + kupa", patch: { useGroups: true, groupCount: 1, groupSize: 10, format: "fikstur", advance: "none", cup: true, cupTeams: 8, champion: true } },
];

const RESETTABLE: Partial<Shape> = { divisions: false, cup: false, secondRound: false, bestCount: 0, champion: false, promotion: 0, relegation: 0 };

export const applyPreset = (shape: Shape, key: string): Shape => {
  const preset = PRESETS.find((p) => p.key === key);
  return preset ? { ...shape, ...RESETTABLE, ...preset.patch, preset: key } : shape;
};

const advanceOf = (shape: Shape): Advance => (shape.useGroups ? shape.advance : shape.advance === "none" ? "none" : "overall");
const feederCount = (shape: Shape) => (shape.secondRound ? shape.srCount : shape.groupCount);
const feederSize = (shape: Shape) => (shape.secondRound ? (shape.groupCount * shape.srPerGroup) / Math.max(1, shape.srCount) : shape.groupSize);

/** Seçimleri sunucu şablonuna çevirir (web toTemplate ile aynı). null: kurulacak statü yok. */
export function toTemplate(shape: Shape): StructureTemplate | null {
  if (shape.divisions) {
    return {
      divisions: {
        upperSize: shape.upperSize,
        lowerSize: shape.lowerSize,
        promotion: shape.divPromotion,
        relegation: shape.divRelegation,
        playoff: shape.divPlayoff,
        format: shape.format,
        doubleRound: shape.groupDouble,
      },
      knockout: { enabled: false },
    };
  }
  const groups: NonNullable<StructureTemplate["groups"]> = shape.useGroups
    ? { count: shape.groupCount, size: shape.groupSize, format: shape.format, doubleRound: shape.groupDouble }
    : { count: 0 };
  if (shape.useGroups && shape.groupCount === 1) {
    const zones: NonNullable<NonNullable<StructureTemplate["groups"]>["zones"]> = [];
    if (shape.champion) zones.push({ type: "sampiyon", from: 1, to: 1 });
    if (shape.promotion > 0) zones.push({ type: "yukselme", from: 1, to: shape.promotion });
    if (shape.relegation > 0) zones.push({ type: "dusme", from: 1, to: shape.relegation, from_bottom: true });
    if (zones.length) groups.zones = zones;
  }
  const advance = advanceOf(shape);
  const cup = shape.cup
    ? { cup: { teams: shape.cupTeams, name: "Kupa", doubleRound: shape.cupDouble, finalDoubleRound: false, thirdPlace: shape.cupThird } }
    : {};
  const secondRound =
    shape.useGroups && shape.secondRound
      ? { secondRound: { count: shape.srCount, perGroup: shape.srPerGroup, format: shape.format, doubleRound: shape.groupDouble } }
      : {};
  if (advance === "none" && !shape.useGroups && !shape.cup) return null;
  if (advance === "none") return { groups, ...secondRound, knockout: { enabled: false, ...(shape.awayGoals ? { awayGoals: true } : {}) }, ...cup };
  return {
    groups,
    ...secondRound,
    knockout: {
      enabled: true,
      ...(advance === "groups" ? { perGroup: shape.perGroup } : { qualifiers: shape.qualifiers }),
      doubleRound: shape.koDouble,
      finalDoubleRound: shape.finalDouble,
      thirdPlace: shape.thirdPlace,
      pairing: shape.pairing,
      ...(advance === "groups" && shape.bestCount > 0 ? { bestOf: { rank: shape.perGroup + 1, count: shape.bestCount } } : {}),
      ...(shape.allowByes ? { allowByes: true } : {}),
      ...(shape.awayGoals ? { awayGoals: true } : {}),
    },
    ...cup,
  };
}

/** Önizleme planını (yarışma, aşama) sütunlarına böler. */
export function planColumns(groups: NonNullable<StructurePreview["groups"]>) {
  const columns: { key: string; competition: string; stage: number; items: typeof groups }[] = [];
  groups.forEach((item, index) => {
    const competition = item.competition || "lig";
    const stage = item.stage || index + 1;
    const key = `${competition}|${stage}`;
    let column = columns.find((c) => c.key === key);
    if (!column) {
      column = { key, competition, stage, items: [] };
      columns.push(column);
    }
    column.items.push(item);
  });
  return columns;
}

export function StructureSheet({
  visible,
  onClose,
  seasonId,
  hasExisting,
  onBuilt,
}: {
  visible: boolean;
  onClose: () => void;
  seasonId: number;
  hasExisting: boolean;
  onBuilt: (message: string) => void;
}) {
  const [shape, setShape] = useState<Shape>(DEFAULT_SHAPE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<Shape>) => setShape((s) => ({ ...s, ...patch }));

  useEffect(() => {
    if (visible) {
      setShape(DEFAULT_SHAPE);
      setError(null);
    }
  }, [visible]);

  const template = useMemo(() => toTemplate(shape), [shape]);
  const advance = advanceOf(shape);
  const feeders = feederCount(shape);
  const qualifierCount = advance === "groups" ? feeders * shape.perGroup + shape.bestCount : advance === "overall" ? shape.qualifiers : 0;
  const isPow2 = qualifierCount >= 2 && (qualifierCount & (qualifierCount - 1)) === 0;
  const single = shape.useGroups && shape.groupCount === 1 && !shape.divisions;
  const showAdvance = !shape.divisions && !(shape.cup && !shape.useGroups && advance === "none");

  // Canlı önizleme: şablon değiştikçe sunucu planı üretir (anahtar şablonun kendisi).
  const preview = useQuery({
    queryKey: ["admin", "season-structure", "preview", JSON.stringify(template)],
    queryFn: () => previewStructure(template!),
    enabled: visible && template != null,
    staleTime: 60_000,
  });

  const build = async () => {
    if (!template) return;
    if (hasExisting) {
      const ok = await confirmAction({
        title: "Statü yeniden kurulsun mu?",
        message:
          "Bu sezonun mevcut grupları ve eleme etapları kaldırılıp yeni statü kurulacak. Maçlar, skorlar ve istatistikler silinmez; yalnızca grup bilgileri temizlenir.",
        confirmLabel: "Yeniden kur",
        destructive: true,
      });
      if (!ok) return;
    }
    setBusy(true);
    setError(null);
    try {
      await buildStructure(seasonId, template);
      onBuilt("Statü kuruldu. Gruplara takımları yerleştirmek için kutulara dokun.");
      onClose();
    } catch (e) {
      setError(errorText(e, "Statü kurulamadı."));
    } finally {
      setBusy(false);
    }
  };

  const columns = planColumns(preview.data?.groups ?? []);

  return (
    <BottomSheet
      visible={visible}
      onClose={busy ? () => undefined : onClose}
      title="Statü sihirbazı"
      snap="full"
      footer={
        <Button
          label={hasExisting ? "Statüyü yeniden kur" : "Statüyü kur"}
          icon="construct-outline"
          onPress={build}
          loading={busy}
          disabled={!template || !preview.data || preview.isError}
          fullWidth
          haptic="success"
        />
      }
    >
      <View style={styles.stack}>
        <View style={styles.field}>
          <FieldLabel label="Şablon" />
          <ChipGroup contentPadding={0}>
            {PRESETS.map((p) => (
              <Chip key={p.key} label={p.label} size="sm" selected={shape.preset === p.key} onPress={() => setShape((s) => applyPreset(s, p.key))} />
            ))}
          </ChipGroup>
        </View>

        {shape.divisions ? (
          <NumberedSection index={1} title="Üst ve alt lig" right={<Badge label={`${shape.upperSize} + ${shape.lowerSize}`} tone="brand" size="xs" />}>
            <View style={styles.counterRow}>
              <CountCell label="Üst lig" value={shape.upperSize} min={2} max={32} onChange={(v) => set({ upperSize: v, divRelegation: Math.min(shape.divRelegation, v - 1) })} />
              <CountCell label="Alt lig" value={shape.lowerSize} min={2} max={32} onChange={(v) => set({ lowerSize: v, divPromotion: Math.min(shape.divPromotion, v - 1) })} />
            </View>
            <View style={styles.counterRow}>
              <CountCell label="Yükselen" value={shape.divPromotion} min={0} max={shape.lowerSize - 1} onChange={(v) => set({ divPromotion: v })} />
              <CountCell label="Düşen" value={shape.divRelegation} min={0} max={shape.upperSize - 1} onChange={(v) => set({ divRelegation: v })} />
            </View>
            <ToggleField
              label="Baraj maçı oynansın"
              hint={`Üst ligin ${Math.max(1, shape.upperSize - shape.divRelegation)}. sırası ile alt ligin ${shape.divPromotion + 1}. sırası karşılaşır.`}
              value={shape.divPlayoff}
              onChange={(v) => set({ divPlayoff: v })}
            />
            <ToggleField label="Çift devre (rövanşlı)" value={shape.groupDouble} onChange={(v) => set({ groupDouble: v })} />
          </NumberedSection>
        ) : (
          <NumberedSection index={1} title={single ? "Lig" : "Grup aşaması"} right={shape.useGroups ? <Badge label={`${shape.groupCount}×${shape.groupSize}`} tone="brand" size="xs" /> : null}>
            <ToggleField label="Sezon gruplara bölünsün" value={shape.useGroups} onChange={(v) => set({ useGroups: v, secondRound: v ? shape.secondRound : false })} />
            {shape.useGroups ? (
              <>
                <View style={styles.counterRow}>
                  <CountCell label="Grup" value={shape.groupCount} min={1} max={16} onChange={(v) => set({ groupCount: v })} />
                  <CountCell
                    label="Grupta takım"
                    value={shape.groupSize}
                    min={2}
                    max={32}
                    onChange={(v) => set({ groupSize: v, perGroup: Math.min(shape.perGroup, v), srPerGroup: Math.min(shape.srPerGroup, v) })}
                  />
                </View>
                <SegmentField
                  label="Maç düzeni"
                  value={shape.format}
                  onChange={(v) => set({ format: v })}
                  options={[
                    { key: "fikstur", label: "Fikstürlü" },
                    { key: "serbest", label: "Serbest" },
                  ]}
                />
                <ToggleField label="Grup maçları rövanşlı" value={shape.groupDouble} onChange={(v) => set({ groupDouble: v })} />
                {single ? (
                  <>
                    <ToggleField label="Şampiyonluk bölgesi" value={shape.champion} onChange={(v) => set({ champion: v })} />
                    <View style={styles.counterRow}>
                      <CountCell label="Yükselen" value={shape.promotion} min={0} max={shape.groupSize - 1} onChange={(v) => set({ promotion: v })} />
                      <CountCell label="Düşen" value={shape.relegation} min={0} max={shape.groupSize - 1} onChange={(v) => set({ relegation: v })} />
                    </View>
                  </>
                ) : null}
                {shape.groupCount > 1 ? (
                  <ToggleField label="2. tur grupları (aşamalı)" hint="1. tur gruplarından çıkanlar yeni gruplarda oynar." value={shape.secondRound} onChange={(v) => set({ secondRound: v })} />
                ) : null}
                {shape.secondRound && shape.groupCount > 1 ? (
                  <View style={styles.counterRow}>
                    <CountCell label="1. turdan çıkan" value={shape.srPerGroup} min={1} max={shape.groupSize} onChange={(v) => set({ srPerGroup: v })} />
                    <CountCell label="2. tur grubu" value={shape.srCount} min={1} max={16} onChange={(v) => set({ srCount: v })} />
                  </View>
                ) : null}
              </>
            ) : null}
          </NumberedSection>
        )}

        {showAdvance ? (
          <NumberedSection index={2} title="Eleme turuna çıkanlar" right={advance !== "none" ? <Badge label={`${qualifierCount} takım`} tone="info" size="xs" /> : null}>
            <SegmentField<Advance>
              value={advance}
              onChange={(v) => set({ advance: v })}
              options={[
                ...(shape.useGroups ? [{ key: "groups" as Advance, label: shape.secondRound ? "2. turdan" : "Gruplardan" }] : []),
                { key: "overall", label: "Genel tablodan" },
                { key: "none", label: "Eleme yok" },
              ]}
            />
            {advance === "groups" ? (
              <View style={styles.counterRow}>
                <CountCell label="Her gruptan ilk" value={shape.perGroup} min={1} max={Math.max(1, Math.floor(feederSize(shape)))} onChange={(v) => set({ perGroup: v })} />
                {feeders > 1 ? (
                  <CountCell label={`En iyi ${shape.perGroup + 1}.ler`} value={shape.bestCount} min={0} max={feeders - 1} onChange={(v) => set({ bestCount: v })} />
                ) : null}
              </View>
            ) : null}
            {advance === "overall" ? (
              <View style={styles.field}>
                <FieldLabel label="Genel tablonun ilk" />
                <ChipGroup contentPadding={0}>
                  {QUALIFIER_OPTIONS.map((n) => (
                    <Chip key={n} label={String(n)} size="sm" selected={shape.qualifiers === n} onPress={() => set({ qualifiers: n })} />
                  ))}
                </ChipGroup>
              </View>
            ) : null}
          </NumberedSection>
        ) : null}

        {showAdvance && advance !== "none" ? (
          <NumberedSection index={3} title="Eleme turları">
            <ToggleField label="Eleme maçları rövanşlı" hint="Toplam skorla tur atlanır." value={shape.koDouble} onChange={(v) => set({ koDouble: v })} />
            <ToggleField label="Final rövanşlı" value={shape.finalDouble} onChange={(v) => set({ finalDouble: v })} />
            {shape.koDouble || shape.finalDouble ? (
              <ToggleField
                label="Deplasman golü geçerli"
                hint="Toplam skor eşitse deplasmanda çok gol atan tur atlar; o da eşitse galibi sen seçersin."
                value={shape.awayGoals}
                onChange={(v) => set({ awayGoals: v })}
              />
            ) : null}
            {qualifierCount >= 4 ? (
              <ToggleField label="Üçüncülük maçı oynansın" value={shape.thirdPlace} onChange={(v) => set({ thirdPlace: v })} />
            ) : null}
            {advance === "groups" && !shape.bestCount && isPow2 ? (
              <SegmentField
                label="Eşleşme düzeni"
                value={shape.pairing}
                onChange={(v) => set({ pairing: v })}
                options={[
                  { key: "auto", label: "Çapraz (A1–B2)" },
                  { key: "seeded", label: "Sıralı" },
                ]}
              />
            ) : null}
            {!isPow2 ? (
              <ToggleField
                label="Eksik yerleri bay ile tamamla"
                hint={`${qualifierCount} takım 2'nin kuvveti değil; en iyi sıralılar ilk turu bay geçer.`}
                value={shape.allowByes}
                onChange={(v) => set({ allowByes: v })}
              />
            ) : null}
          </NumberedSection>
        ) : null}

        {!shape.divisions ? (
          <NumberedSection index={4} title="Kupa" right={shape.cup ? <Badge label={`${shape.cupTeams} takım`} tone="info" size="xs" /> : null}>
            <ToggleField label="Ayrı bir kupa ağacı kur" hint="Kupa ayrı yarışmadır: takım hem ligde hem kupada olabilir." value={shape.cup} onChange={(v) => set({ cup: v })} />
            {shape.cup ? (
              <>
                <View style={styles.counterRow}>
                  <CountCell label="Kupada takım" value={shape.cupTeams} min={2} max={64} onChange={(v) => set({ cupTeams: v })} />
                </View>
                <ToggleField label="Kupa maçları rövanşlı" value={shape.cupDouble} onChange={(v) => set({ cupDouble: v })} />
                {shape.cupTeams >= 4 ? <ToggleField label="Kupada üçüncülük maçı" value={shape.cupThird} onChange={(v) => set({ cupThird: v })} /> : null}
              </>
            ) : null}
          </NumberedSection>
        ) : null}

        <View style={styles.previewBox}>
          <View style={styles.previewHead}>
            <Ionicons name="eye-outline" size={14} color={colors.brandAccent} />
            <Text style={styles.previewTitle} {...textScale.dense}>
              ŞÖYLE KURULACAK{preview.data?.byes ? ` · ${preview.data.byes} BAY` : ""}
            </Text>
          </View>
          {!template ? (
            <Text style={[styles.muted, styles.inset]} {...textScale.long}>
              Grup ya da eleme seçilmedi: kurulacak statü yok. Sezon tek genel tabloyla oynanır.
            </Text>
          ) : preview.isError ? (
            <Text style={[styles.error, styles.inset]} {...textScale.long}>
              {errorText(preview.error, "Önizleme alınamadı.")}
            </Text>
          ) : !preview.data ? (
            <View style={styles.planSkeleton}>
              <Skeleton height={56} width={120} radius="md" />
              <Skeleton height={56} width={120} radius="md" />
            </View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.plan}>
              {columns.map((column, ci) => (
                <View key={column.key} style={styles.planStep}>
                  {ci > 0 ? <Ionicons name="chevron-forward" size={16} color={colors.brandAccent} /> : null}
                  <View style={styles.planCol}>
                    <Text style={styles.planLabel} numberOfLines={1} {...textScale.dense}>
                      {(column.competition === "lig" ? "LİG" : column.competition.toLocaleUpperCase("tr-TR"))} · {column.stage}. AŞAMA
                    </Text>
                    {column.items.map((g) =>
                      g.kind === "grup" ? (
                        <View key={g.name} style={[styles.planCard, styles.planCardPool]}>
                          <Text style={styles.planTitle} numberOfLines={1} {...textScale.dense}>
                            {g.name}
                          </Text>
                          <Text style={styles.muted} numberOfLines={1} {...textScale.dense}>
                            {g.slots.length} takım · {g.format === "fikstur" ? "fikstürlü" : "serbest"}
                            {g.double_round ? " · rövanş" : ""}
                          </Text>
                          {g.zones?.length ? (
                            <Text style={styles.muted} numberOfLines={2} {...textScale.dense}>
                              {g.zones.map((z) => z.label).join(" · ")}
                            </Text>
                          ) : null}
                        </View>
                      ) : (
                        <View key={g.name} style={styles.planCol}>
                          <Text style={styles.planTitle} numberOfLines={1} {...textScale.dense}>
                            {g.name}
                            {g.double_round ? " · R" : ""}
                          </Text>
                          {Array.from({ length: Math.ceil(g.slots.length / 2) }, (_, i) => (
                            <View key={i} style={styles.planCard}>
                              <Text style={styles.planSlot} numberOfLines={1} {...textScale.dense}>
                                {g.slots[i * 2]}
                              </Text>
                              <Text style={styles.planSlot} numberOfLines={1} {...textScale.dense}>
                                {g.slots[i * 2 + 1] ?? "?"}
                              </Text>
                            </View>
                          ))}
                        </View>
                      )
                    )}
                  </View>
                </View>
              ))}
            </ScrollView>
          )}
        </View>
        {error ? (
          <Text style={styles.error} {...textScale.long}>
            {error}
          </Text>
        ) : null}
      </View>
    </BottomSheet>
  );
}

/** Büyük rakamlı sayaç hücresi (Archivo) + altında ± düğmeleri. */
function CountCell({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <View style={styles.cell}>
      <Text style={styles.cellLabel} numberOfLines={1} {...textScale.badge}>
        {label.toLocaleUpperCase("tr-TR")}
      </Text>
      <Odometer value={value} style={styles.cellValue} />
      <View style={styles.cellStepper}>
        <BumpButtons value={value} min={min} max={max} onChange={onChange} label={label} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  field: { gap: space.xs },
  muted: { ...type.caption, color: colors.textTertiary },
  error: { ...type.bodySm, color: colors.danger },
  inset: { paddingHorizontal: space.lg },
  counterRow: { flexDirection: "row", gap: space.sm },
  cell: {
    flex: 1,
    alignItems: "center",
    gap: space.xxs,
    paddingVertical: space.m,
    borderRadius: radius.lg,
    backgroundColor: colors.surface2,
    borderWidth: hairline,
    borderColor: colors.glassLine,
  },
  cellLabel: { ...type.overline, color: colors.textTertiary },
  cellValue: { ...type.scoreLg, color: colors.textPrimary },
  cellStepper: { marginTop: space.xs },
  previewBox: {
    gap: space.m,
    paddingVertical: space.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.brandDim,
    borderWidth: hairline,
    borderColor: colors.brandBorder,
  },
  previewHead: { flexDirection: "row", alignItems: "center", gap: space.xs, paddingHorizontal: space.lg },
  previewTitle: { ...type.overline, color: colors.brandAccent },
  planSkeleton: { flexDirection: "row", gap: space.sm, paddingHorizontal: space.lg },
  plan: { paddingHorizontal: space.lg, gap: space.xs, alignItems: "center" },
  planStep: { flexDirection: "row", alignItems: "center", gap: space.xs },
  planCol: { gap: space.xs },
  planLabel: { ...type.overline, color: colors.textSecondary },
  planCard: {
    width: 132,
    padding: space.sm,
    borderRadius: radius.md,
    borderWidth: hairline,
    borderColor: colors.glassLine,
    backgroundColor: colors.surface1,
    gap: space.xxs,
  },
  planCardPool: { borderColor: colors.brandBorder },
  planTitle: { ...type.labelSm, color: colors.textPrimary },
  planSlot: { ...type.caption, color: colors.textSecondary },
});
