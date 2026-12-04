/**
 * SIRALAMA KURALLARI ve BÜTÜNLÜK DENETİMİ — web features/seasonStructure
 * (StandingRulesPanel, IntegrityPanel).
 *
 * Sıralama: puan eşitliğinde bakılacak ölçütler ve rövanşlı elemede deplasman
 * golü. Sunucu tek yerde uygular (genel tablo, grup tabloları, en iyi
 * sıralılar, eleme eşleşmeleri). Sezonun kural kitapçığı sıralamayı
 * yönetiyorsa burası salt okunurdur.
 *
 * Bütünlük: aynı aşamada iki grupta olan takım, yetim/kopuk kayıtlar, bayat
 * üyelik. "Güvenli onarım" maç ve skor silmez.
 */

import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { ToggleField, confirmAction } from "@/components/admin";
import { OpsGroup } from "@/components/admin/matches/opsKit";
import { Button, Chip, ChipGroup } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import {
  DEFAULT_TIEBREAKERS,
  TIEBREAKER_LABELS,
  TIEBREAKER_PRESETS,
  getSeasonIntegrity,
  repairSeasonIntegrity,
  type IntegrityReport,
  type SeasonOverview,
  type StandingRules,
} from "@/lib/api/admin/leagues";
import { colors, radius, space, textScale, type } from "@/theme";

const same = (a: string[], b: string[]) => a.length === b.length && a.every((item, i) => item === b[i]);

export function StandingRulesCard({
  settings,
  disabled,
  onSave,
}: {
  settings: NonNullable<SeasonOverview["settings"]>;
  disabled?: boolean;
  onSave: (rules: StandingRules | null) => void;
}) {
  const current = settings.standing_rules;
  const initial = useMemo(
    () => (current?.tiebreakers?.length ? current.tiebreakers : DEFAULT_TIEBREAKERS),
    [current?.tiebreakers]
  );
  const [list, setList] = useState<string[]>(initial);
  const [awayGoals, setAwayGoals] = useState(Boolean(current?.away_goals));
  const managed = Boolean(settings.standing_rules_managed);

  useEffect(() => {
    setList(initial);
    setAwayGoals(Boolean(current?.away_goals));
  }, [initial, current?.away_goals]);

  const dirty = !same(list, initial) || awayGoals !== Boolean(current?.away_goals);
  const preset = TIEBREAKER_PRESETS.find((p) => same(p.tiebreakers, list));

  return (
    <OpsGroup
      title="Sıralama kuralları"
      icon="podium-outline"
      tone="gold"
      hint="Puanlar eşitse sırayla bu ölçütlere bakılır; tüm tablolar ve eleme eşleşmeleri aynı kuralı kullanır."
    >
      <Text style={styles.rule} {...textScale.long}>
        Puan → {list.map((key) => TIEBREAKER_LABELS[key] || key).join(" → ")}
      </Text>
      {managed ? (
        <Text style={styles.muted} {...textScale.long}>
          Deplasman golü: {current?.away_goals ? "geçerli" : "geçerli değil"}. Bu sezonun sıralama kurallarını bağlı kural
          kitapçığı belirliyor; değişikliği kitapçığın puanlama bölümünden yap.
        </Text>
      ) : (
        <>
          {/* Kart içinde yatay kaydırma son çipi kenarda kesiyordu: sarılır. */}
          <ChipGroup contentPadding={0} scrollable={false}>
            {TIEBREAKER_PRESETS.map((p) => (
              <Chip key={p.key} label={p.label} size="sm" selected={preset?.key === p.key} onPress={() => !disabled && setList(p.tiebreakers)} />
            ))}
          </ChipGroup>
          {!preset ? (
            <Text style={styles.muted} {...textScale.dense}>
              Özel sıra (web'den düzenlendi).
            </Text>
          ) : null}
          <ToggleField
            label="Rövanşlı elemede deplasman golü"
            hint="Toplam skor eşitse deplasmanda çok gol atan tur atlar."
            value={awayGoals}
            disabled={disabled}
            onChange={setAwayGoals}
          />
          <View style={styles.row}>
            <Button label="Varsayılana dön" variant="ghost" size="sm" disabled={disabled} onPress={() => onSave(null)} />
            <Button
              label="Kaydet"
              size="sm"
              disabled={disabled || !dirty}
              onPress={() => onSave({ tiebreakers: list, away_goals: awayGoals })}
            />
          </View>
        </>
      )}
    </OpsGroup>
  );
}

/** Rapor satırını kısa metne çevirir. */
function describeItem(item: Record<string, unknown>): string {
  const groups = item.groups as { group_name?: string; group_id?: number }[] | undefined;
  if (groups) {
    return `${item.team_name || `Takım #${item.team_id}`}: ${item.stage}. aşamada ${groups.map((g) => g.group_name || `#${g.group_id}`).join(", ")}`;
  }
  if (item.source_group_name && item.rank) return `${item.group_name ?? "Grup"}: ${item.source_group_name} ${item.rank}. sırası`;
  if (item.source_group_name) return `${item.group_name}: kaynağı ${item.source_group_name} bu gruptan önce değil`;
  if (item.match_id) return `Maç #${item.match_id}${item.label ? ` (${item.label})` : ""}`;
  if (item.slot_id) return `${item.group_name || `Grup #${item.group_id}`}: kutu #${item.slot_id}`;
  if (item.fixture_id) return `Fikstür kaydı #${item.fixture_id}`;
  if (item.state) return `Grup #${item.group_id}: takım #${item.team_id} üyeliği ${item.state}`;
  return Object.entries(item)
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join(", ");
}

export function IntegrityCard({ seasonId, canRepair, onRepaired }: { seasonId: number; canRepair?: boolean; onRepaired?: () => void }) {
  const [report, setReport] = useState<IntegrityReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setReport(null);
    setMessage(null);
    setError(null);
  }, [seasonId]);

  const check = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      setReport(await getSeasonIntegrity(seasonId));
    } catch (e) {
      setError(errorText(e, "Denetim yapılamadı."));
    } finally {
      setBusy(false);
    }
  };

  const repair = async () => {
    const ok = await confirmAction({
      title: "Güvenli onarım",
      message: "Yetim kayıtlar temizlenir ve üyelikler tazelenir. Maçlar, skorlar ve takım seçimleri silinmez.",
      confirmLabel: "Onar",
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      const result = await repairSeasonIntegrity(seasonId);
      setReport(result.report);
      setMessage(`${result.fixed ?? 0} kayıt düzeltildi.`);
      onRepaired?.();
    } catch (e) {
      setError(errorText(e, "Onarım yapılamadı."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <OpsGroup title="Bütünlük denetimi" icon="medkit-outline" tone="cyan" hint="Aynı aşamada iki grupta takım, kopuk bağlantı, sahipsiz kayıt.">
      <View style={styles.row}>
        <Button label={busy && !report ? "Denetleniyor…" : "Denetle"} variant="secondary" size="sm" loading={busy && !report} onPress={check} />
        {canRepair && report?.repairable ? <Button label="Güvenli onarım" size="sm" loading={busy && !!report} onPress={repair} /> : null}
      </View>
      {error ? (
        <Text style={styles.error} {...textScale.long}>
          {error}
        </Text>
      ) : null}
      {message ? (
        <Text style={styles.ok} {...textScale.long}>
          {message}
        </Text>
      ) : null}
      {report ? (
        report.issues.length === 0 ? (
          <Text style={styles.ok} {...textScale.long}>
            Sorun bulunmadı; statü tutarlı.
          </Text>
        ) : (
          report.issues.map((issue) => (
            <View key={issue.code} style={[styles.issue, issue.severity === "error" ? styles.issueError : null]}>
              <Text style={styles.issueTitle} {...textScale.dense}>
                {issue.severity === "error" ? "Hata" : "Uyarı"} · {issue.title} ({issue.count})
              </Text>
              <Text style={styles.muted} {...textScale.dense}>
                {issue.repairable ? "Güvenli onarımla düzeltilir." : "Elle düzeltilmeli."}
              </Text>
              {issue.items.slice(0, 4).map((item, i) => (
                <Text key={i} style={styles.muted} numberOfLines={2} {...textScale.dense}>
                  {describeItem(item)}
                </Text>
              ))}
            </View>
          ))
        )
      ) : null}
    </OpsGroup>
  );
}

const styles = StyleSheet.create({
  rule: { ...type.bodySm, color: colors.textPrimary },
  muted: { ...type.caption, color: colors.textTertiary },
  error: { ...type.bodySm, color: colors.danger },
  ok: { ...type.bodySm, color: colors.textSecondary },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  issue: { gap: space.xxs, padding: space.sm, borderRadius: radius.md, backgroundColor: colors.surface2 },
  issueError: { borderLeftWidth: 3, borderLeftColor: colors.danger },
  issueTitle: { ...type.labelSm, color: colors.textPrimary },
});
