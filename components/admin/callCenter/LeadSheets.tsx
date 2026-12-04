/**
 * ÇAĞRI MERKEZİ ALT SAYFALARI
 *
 *   StatusSheet     durum seçimi: yedi büyük satır (ikon + ad + açıklama).
 *   LeadEditorSheet yeni / düzenle: takım (sistemden seç ya da elle yaz),
 *                   durum, tarihli saatler (gün çipi + saat), not.
 *   CallLogSheet    görüşme sonucu: sonuç karoları, not, tekrar arama zamanı,
 *                   "durumu da güncelle" ve takımın son görüşmeleri.
 *
 * Hepsi tek elle: dokunma alanları ≥ 44 px, birincil düğme altta.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { SelectField, type Option } from "@/components/admin";
import { BottomSheet, Button, Chip, Input, Toggle, Touchable, toneColors, withAlpha } from "@/components/ui";
import { getTeamsForCity } from "@/lib/api/admin/matches";
import {
  callCenterKeys,
  getCalls,
  type CallInput,
  type CallOutcome,
  type LeadInput,
  type LeadSlot,
  type LeadStatus,
  type PlanLead,
} from "@/lib/api/admin/callCenter";
import { formatDateShort, timeAgo } from "@/lib/format";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { CALL_OUTCOMES, LEAD_STATUSES, dayLabel, nextDays, outcomeMeta, parseTime, slotKey, slotLabel, slotTime, statusMeta } from "./ccUtils";

/* ═══════════════════════════ DURUM ═══════════════════════════ */

export function StatusSheet({
  lead,
  onClose,
  onPick,
}: {
  lead: PlanLead | null;
  onClose: () => void;
  onPick: (lead: PlanLead, status: LeadStatus) => void;
}) {
  return (
    <BottomSheet visible={lead != null} onClose={onClose} title={lead ? `${lead.team_name || "Görüşme"} · durum` : undefined} snap="content">
      <View style={styles.sheet}>
        {LEAD_STATUSES.map((s) => {
          const t = toneColors(s.tone);
          const active = lead?.status === s.key;
          return (
            <Touchable
              key={s.key}
              feedback="row"
              haptic="selection"
              onPress={() => lead && onPick(lead, s.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${s.label}. ${s.hint}`}
              style={[styles.statusRow, active ? { backgroundColor: t.dim, borderColor: withAlpha(t.fg, 0.5) } : null]}
            >
              <View style={[styles.statusIcon, { backgroundColor: t.dim }]}>
                <Ionicons name={s.icon} size={18} color={t.fg} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.rowTitle} {...textScale.dense}>
                  {s.label}
                </Text>
                <Text style={styles.rowHint} numberOfLines={1} {...textScale.dense}>
                  {s.hint}
                </Text>
              </View>
              {active ? <Ionicons name="checkmark-circle" size={20} color={t.fg} /> : null}
            </Touchable>
          );
        })}
      </View>
    </BottomSheet>
  );
}

/* ═══════════════════════════ SAAT SEÇİCİ ═══════════════════════════ */

const QUICK_TIMES = ["19:00", "20:00", "21:00", "22:00", "23:00", "00:00"];

function SlotPicker({ slots, onChange }: { slots: LeadSlot[]; onChange: (slots: LeadSlot[]) => void }) {
  const days = useMemo(() => nextDays(21), []);
  const [day, setDay] = useState(days[0]);
  const [time, setTime] = useState("21:00");
  const parsed = parseTime(time);
  const sorted = [...slots].sort((a, b) => slotTime(a) - slotTime(b));

  const add = (value = time) => {
    const t = parseTime(value);
    if (!t) return;
    const slot = { date: day, hour: t.hour, minute: t.minute };
    if (slots.some((s) => slotKey(s) === slotKey(slot))) return;
    onChange([...slots, slot]);
  };

  return (
    <View style={styles.block}>
      <Text style={styles.label} {...textScale.dense}>
        SAATLER
      </Text>
      {sorted.length ? (
        <View style={styles.tickets}>
          {sorted.map((slot) => (
            <Chip key={slotKey(slot)} label={slotLabel(slot)} size="md" selected tone="brand" onDismiss={() => onChange(slots.filter((s) => slotKey(s) !== slotKey(slot)))} />
          ))}
        </View>
      ) : (
        <Text style={styles.rowHint} {...textScale.dense}>
          Henüz saat yok. Gün seçip saati ekleyin.
        </Text>
      )}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayRow} keyboardShouldPersistTaps="handled">
        {days.map((iso) => (
          <Chip key={iso} label={dayLabel(iso)} size="md" selected={day === iso} onPress={() => setDay(iso)} />
        ))}
      </ScrollView>
      <View style={styles.timeRow}>
        <Input
          value={time}
          onChangeText={setTime}
          placeholder="21:00"
          keyboardType="numbers-and-punctuation"
          leadingIcon="time-outline"
          containerStyle={styles.flex}
          error={time && !parsed ? "Saat 21:00 gibi yazılmalı" : undefined}
          onSubmitEditing={() => add()}
          returnKeyType="done"
          accessibilityLabel="Saat"
        />
        <Button label="Ekle" icon="add" onPress={() => add()} disabled={!parsed} />
      </View>
      <View style={styles.tickets}>
        {QUICK_TIMES.map((t) => (
          <Chip key={t} label={`+ ${t}`} size="sm" onPress={() => { setTime(t); add(t); }} />
        ))}
      </View>
      <Text style={styles.rowHint} {...textScale.dense}>
        00:00–05:59 arası saatler seçilen günün gecesine yazılır.
      </Text>
    </View>
  );
}

/* ═══════════════════════════ YENİ / DÜZENLE ═══════════════════════════ */

export function LeadEditorSheet({
  visible,
  lead,
  busy,
  onClose,
  onSave,
  onDelete,
}: {
  visible: boolean;
  /** null = yeni görüşme. */
  lead: PlanLead | null;
  busy: boolean;
  onClose: () => void;
  onSave: (input: LeadInput, lead: PlanLead | null) => void;
  onDelete?: (lead: PlanLead) => void;
}) {
  const [teamId, setTeamId] = useState<number | null>(null);
  const [teamName, setTeamName] = useState("");
  const [freeName, setFreeName] = useState(false);
  const [status, setStatus] = useState<LeadStatus>("candidate");
  const [slots, setSlots] = useState<LeadSlot[]>([]);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!visible) return;
    setTeamId(lead?.team_id ?? null);
    setTeamName(lead?.team_name ?? "");
    setFreeName(Boolean(lead && !lead.team_id && lead.team_name));
    setStatus(lead?.status ?? "new");
    setSlots((lead?.slots ?? []).map((s) => ({ date: s.date, hour: s.hour, minute: s.minute })));
    setNote(lead?.note ?? "");
  }, [visible, lead]);

  const teamsQuery = useQuery({
    queryKey: ["admin", "matches", "teams", "all"],
    queryFn: () => getTeamsForCity(null),
    enabled: visible && !freeName,
    staleTime: 5 * 60_000,
  });
  const options = useMemo<Option<number>[]>(
    () => (teamsQuery.data ?? []).map((t) => ({ value: Number(t.id), label: t.team_name, hint: t.current_league ?? null })),
    [teamsQuery.data]
  );

  const valid = freeName ? teamName.trim().length > 0 : teamId != null;
  const save = () => {
    if (!valid) return;
    onSave(
      {
        ...(freeName ? { teamId: null, teamName: teamName.trim() } : { teamId }),
        status,
        slots: slots.map((s) => ({ date: s.date, hour: s.hour, minute: s.minute })),
        note: note.trim(),
      },
      lead
    );
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={lead ? "Görüşmeyi düzenle" : "Yeni görüşme"}
      snap="full"
      footer={
        <View style={styles.footer}>
          {lead && onDelete ? <Button label="Sil" variant="ghost" icon="trash-outline" onPress={() => onDelete(lead)} /> : null}
          <Button label={lead ? "Kaydet" : "Listeye ekle"} icon="checkmark" onPress={save} loading={busy} disabled={!valid} style={styles.flex} />
        </View>
      }
    >
      <View style={styles.sheet}>
        <View style={styles.block}>
          <View style={styles.between}>
            <Text style={styles.label} {...textScale.dense}>
              TAKIM
            </Text>
            <View style={styles.toggleRow}>
              <Text style={styles.rowHint} {...textScale.dense}>
                Sistemde yok
              </Text>
              <Toggle value={freeName} onValueChange={setFreeName} accessibilityLabel="Takım adını elle yaz" />
            </View>
          </View>
          {freeName ? (
            <Input value={teamName} onChangeText={setTeamName} placeholder="Takım adı" leadingIcon="shield-outline" autoCapitalize="words" />
          ) : (
            <SelectField<number>
              value={teamId}
              valueLabel={lead?.team_id === teamId ? lead?.team_name ?? null : null}
              options={options}
              icon="shield-outline"
              placeholder={teamsQuery.isLoading ? "Takımlar yükleniyor…" : "Takım seç"}
              sheetTitle="Takım seç"
              onChange={(value) => setTeamId(value)}
            />
          )}
        </View>

        <View style={styles.block}>
          <Text style={styles.label} {...textScale.dense}>
            DURUM
          </Text>
          <View style={styles.tickets}>
            {LEAD_STATUSES.map((s) => (
              <Chip key={s.key} label={s.label} icon={s.icon} tone={s.tone} selected={status === s.key} onPress={() => setStatus(s.key)} />
            ))}
          </View>
        </View>

        <SlotPicker slots={slots} onChange={setSlots} />

        <View style={styles.block}>
          <Text style={styles.label} {...textScale.dense}>
            NOT
          </Text>
          <Input value={note} onChangeText={setNote} placeholder="Kaleci eksik, 21:00 sonrası olur…" multiline />
        </View>
      </View>
    </BottomSheet>
  );
}

/* ═══════════════════════════ GÖRÜŞME KAYDI ═══════════════════════════ */

/** Hızlı geri arama zamanları (yerel saat). */
function callbackChoices(now = new Date()) {
  const at = (days: number, hour: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + days);
    d.setHours(hour, 0, 0, 0);
    return d;
  };
  const inHour = new Date(now.getTime() + 3600_000);
  const list = [
    { key: "1h", label: "1 saat sonra", at: inHour },
    { key: "eve", label: "Bu akşam 19:00", at: at(0, 19) },
    { key: "tm10", label: "Yarın 10:00", at: at(1, 10) },
    { key: "tm18", label: "Yarın 18:00", at: at(1, 18) },
    { key: "w", label: "2 gün sonra", at: at(2, 12) },
  ];
  return list.filter((c) => c.at.getTime() > now.getTime() + 5 * 60_000);
}

export function CallLogSheet({
  lead,
  busy,
  onClose,
  onSave,
}: {
  lead: PlanLead | null;
  busy: boolean;
  onClose: () => void;
  onSave: (lead: PlanLead, call: CallInput, nextStatus: LeadStatus | null) => void;
}) {
  const [outcome, setOutcome] = useState<CallOutcome | null>(null);
  const [note, setNote] = useState("");
  const [when, setWhen] = useState<string | null>(null);
  const [applyStatus, setApplyStatus] = useState(true);
  const choices = useMemo(() => callbackChoices(), [lead]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!lead) return;
    setOutcome(null);
    setNote("");
    setWhen(null);
    setApplyStatus(true);
  }, [lead]);

  const teamId = lead?.team_id ?? null;
  const callsQuery = useQuery({
    queryKey: callCenterKeys.calls(teamId),
    queryFn: () => getCalls(teamId, 5),
    enabled: teamId != null,
    staleTime: 15_000,
  });

  const meta = outcome ? outcomeMeta(outcome) : null;
  const needsTime = meta?.time === "required";
  const canTime = Boolean(meta?.time);
  const next = meta?.next && lead && meta.next !== lead.status && lead.source === "list" ? meta.next : null;
  const valid = Boolean(outcome) && (!needsTime || when != null) && (outcome !== "note" || note.trim().length > 0);

  const save = () => {
    if (!lead || !outcome || !lead.team_id || !valid) return;
    const picked = choices.find((c) => c.key === when);
    onSave(
      lead,
      { teamId: lead.team_id, outcome, note: note.trim() || undefined, callbackAt: canTime && picked ? picked.at.toISOString() : undefined },
      applyStatus ? next : null
    );
  };

  const recent = callsQuery.data?.items ?? [];

  return (
    <BottomSheet
      visible={lead != null}
      onClose={onClose}
      title={lead ? `${lead.team_name} · görüşme` : undefined}
      snap="full"
      footer={
        <View style={styles.footer}>
          <Button label="Görüşmeyi kaydet" icon="checkmark" onPress={save} loading={busy} disabled={!valid} fullWidth />
        </View>
      }
    >
      <View style={styles.sheet}>
        <View style={styles.block}>
          <Text style={styles.label} {...textScale.dense}>
            NE OLDU?
          </Text>
          <View style={styles.grid}>
            {CALL_OUTCOMES.map((o) => {
              const t = toneColors(o.tone);
              const active = outcome === o.key;
              return (
                <Touchable
                  key={o.key}
                  feedback="card"
                  haptic="selection"
                  onPress={() => setOutcome(o.key)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={o.label}
                  style={[styles.outcome, active ? { backgroundColor: t.dim, borderColor: withAlpha(t.fg, 0.6) } : null]}
                >
                  <Ionicons name={o.icon} size={20} color={active ? t.fg : colors.textSecondary} />
                  <Text style={[styles.outcomeText, active ? { color: t.fg } : null]} numberOfLines={2} {...textScale.dense}>
                    {o.label}
                  </Text>
                </Touchable>
              );
            })}
          </View>
        </View>

        {canTime ? (
          <View style={styles.block}>
            <Text style={styles.label} {...textScale.dense}>
              {needsTime ? "NE ZAMAN ARANACAK? (ZORUNLU)" : "NE ZAMAN DÖNÜLECEK? (İSTEĞE BAĞLI)"}
            </Text>
            <View style={styles.tickets}>
              {choices.map((c) => (
                <Chip key={c.key} label={c.label} icon="alarm-outline" selected={when === c.key} onPress={() => setWhen(when === c.key ? null : c.key)} />
              ))}
            </View>
            <Text style={styles.rowHint} {...textScale.dense}>
              Seçilen zaman Yapılacaklar'a geri arama görevi olarak düşer.
            </Text>
          </View>
        ) : null}

        <View style={styles.block}>
          <Text style={styles.label} {...textScale.dense}>
            NOT {outcome === "note" ? "(ZORUNLU)" : ""}
          </Text>
          <Input value={note} onChangeText={setNote} placeholder="Görüşmenin özeti…" multiline />
        </View>

        {next ? (
          <View style={styles.applyRow}>
            <View style={styles.flex}>
              <Text style={styles.rowTitle} {...textScale.dense}>
                Durumu "{statusMeta(next).label}" yap
              </Text>
              <Text style={styles.rowHint} {...textScale.dense}>
                Şu an: {statusMeta(lead?.status).label}
              </Text>
            </View>
            <Toggle value={applyStatus} onValueChange={setApplyStatus} accessibilityLabel="Durumu da güncelle" />
          </View>
        ) : null}

        {recent.length ? (
          <View style={styles.block}>
            <Text style={styles.label} {...textScale.dense}>
              SON GÖRÜŞMELER
            </Text>
            {recent.map((c) => {
              const m = outcomeMeta(c.outcome);
              const t = toneColors(m.tone);
              return (
                <View key={c.call_id} style={styles.callRow}>
                  <Ionicons name={m.icon} size={16} color={t.fg} />
                  <View style={styles.flex}>
                    <Text style={styles.rowTitle} numberOfLines={1} {...textScale.dense}>
                      {c.outcome_label || m.label}
                      <Text style={styles.rowHint}> · {c.created_at ? timeAgo(c.created_at) || formatDateShort(c.created_at) : ""}</Text>
                    </Text>
                    {c.note ? (
                      <Text style={styles.rowHint} numberOfLines={2} {...textScale.long}>
                        {c.note}
                      </Text>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  sheet: { gap: space.lg, paddingBottom: space.lg },
  block: { gap: space.sm },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  toggleRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  label: { ...type.overline, color: colors.textTertiary },
  rowTitle: { ...type.label, color: colors.textPrimary },
  rowHint: { ...type.caption, color: colors.textTertiary },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: 56,
    paddingHorizontal: space.md,
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: colors.border,
  },
  statusIcon: { width: 36, height: 36, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  tickets: { flexDirection: "row", flexWrap: "wrap", gap: space.s },
  dayRow: { gap: space.s, paddingVertical: space.xxs },
  timeRow: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  footer: { flexDirection: "row", gap: space.sm, alignItems: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  outcome: {
    width: "48%",
    flexGrow: 1,
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
  },
  outcomeText: { ...type.labelSm, color: colors.textPrimary, flex: 1 },
  applyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface2,
  },
  callRow: { flexDirection: "row", gap: space.sm, alignItems: "flex-start", paddingVertical: space.xs },
});
