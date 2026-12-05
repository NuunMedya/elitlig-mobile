/**
 * HIZLI ETKİNLİK — alt çubuktaki (+) sayfası. Başlığı yaz; gün, saat, süre,
 * yer, tekrar ve hatırlatma yazıdan anlaşılır ("yarın 14:00 takım toplantısı
 * 1 saat @ofis her hafta") ve ne anlaşıldığı göndermeden ÖNCE gösterilir.
 * Yazıda belirtilmeyen her şey, aşağıdaki tek dokunuşluk çiplerden gelir.
 * Daha fazlası için "Ayrıntılı" aynı yazıyla tam formu açar.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { DateSheet } from "@/components/admin";
import { BottomSheet, Button, Chip } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import {
  EVENT_CATEGORIES,
  EVENT_CATEGORY_LABELS,
  RECURRENCES,
  RECURRENCE_LABELS,
  REMINDER_OPTIONS,
  type EventCategory,
  type Recurrence,
} from "@/lib/api/admin/tools";
import { colors, fonts, space, textScale, type } from "@/theme";

import { addDays, isoDate, parseLocal, startOfDay, type EventForm } from "../agendaUtils";
import { parseQuickEvent, quickToForm, type TimeChoice } from "./quickEvent";

const APP = TOOL_APPS.ajanda;

type Day = "base" | "today" | "tomorrow" | "week" | "pick";
const TIMES: { key: TimeChoice; label: string }[] = [
  { key: "", label: "Otomatik" },
  { key: "allday", label: "Tüm gün" },
  { key: "09:00", label: "09:00" },
  { key: "12:00", label: "12:00" },
  { key: "14:00", label: "14:00" },
  { key: "19:00", label: "19:00" },
];

const dayLabel = (day: Date) => day.toLocaleDateString("tr-TR", { day: "numeric", month: "short", weekday: "short" });

export function QuickEventSheet({
  visible,
  nonce,
  baseDay,
  onClose,
  onAdd,
  onDetailed,
}: {
  visible: boolean;
  /** Her açılışta değişir: form sıfırlanır, yazı alanı odaklanır. */
  nonce: number;
  /** Ajandada seçili gün (varsayılan gün). */
  baseDay: Date;
  onClose: () => void;
  onAdd: (form: EventForm) => Promise<boolean>;
  onDetailed: (form: EventForm) => void;
}) {
  const input = useRef<TextInput>(null);
  const [text, setText] = useState("");
  const [dayChoice, setDayChoice] = useState<Day>("base");
  const [picked, setPicked] = useState(() => isoDate(baseDay));
  const [pickOpen, setPickOpen] = useState(false);
  const [time, setTime] = useState<TimeChoice>("");
  const [category, setCategory] = useState<EventCategory>("general");
  const [recurrence, setRecurrence] = useState<Recurrence>("none");
  const [remind, setRemind] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setText("");
    setDayChoice("base");
    setPicked(isoDate(baseDay));
    setTime("");
    setCategory("general");
    setRecurrence("none");
    setRemind("");
    setError(null);
    const t = setTimeout(() => input.current?.focus(), 350);
    return () => clearTimeout(t);
  }, [nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const day = useMemo(() => {
    const today = startOfDay(new Date());
    if (dayChoice === "today") return today;
    if (dayChoice === "tomorrow") return addDays(today, 1);
    if (dayChoice === "week") return addDays(today, 7);
    if (dayChoice === "pick") return parseLocal(picked);
    return startOfDay(baseDay);
  }, [dayChoice, picked, baseDay]);

  const form = useMemo(() => quickToForm(text, { day, time, category, recurrence, remind }), [text, day, time, category, recurrence, remind]);
  const parsed = useMemo(() => parseQuickEvent(text), [text]);
  const when = new Date(form.all_day ? `${form.start_date}T00:00` : form.start_at);
  const understood = text.trim()
    ? [
        when.toLocaleDateString("tr-TR", { day: "numeric", month: "short", weekday: "short" }),
        form.all_day ? "tüm gün" : when.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }),
        parsed.durationMin ? `${parsed.durationMin >= 60 ? `${Math.round((parsed.durationMin / 60) * 10) / 10} sa` : `${parsed.durationMin} dk`}` : null,
        form.recurrence !== "none" ? RECURRENCE_LABELS[form.recurrence] : null,
        form.location ? form.location : null,
        form.remind_minutes !== "" ? REMINDER_OPTIONS.find((o) => o.key === form.remind_minutes)?.label ?? null : null,
        parsed.category ? EVENT_CATEGORY_LABELS[parsed.category] : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

  const submit = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError(null);
    const ok = await onAdd(form);
    setBusy(false);
    if (ok) onClose();
    else setError("Etkinlik eklenemedi. Tekrar dene.");
  };

  const ready = Boolean(form.title.trim());

  return (
    <BottomSheet
      visible={visible}
      onClose={busy ? () => undefined : onClose}
      title="Yeni etkinlik"
      snap="content"
      footer={
        <View style={styles.footer}>
          <Button label="Ayrıntılı" variant="secondary" icon="options-outline" onPress={() => { onDetailed(form); onClose(); }} />
          <View style={styles.flex}>
            <Button label="Ekle" icon="checkmark" onPress={submit} loading={busy} disabled={!ready} fullWidth haptic="success" />
          </View>
        </View>
      }
    >
      <View style={styles.body}>
        <TextInput
          ref={input}
          value={text}
          onChangeText={setText}
          maxLength={240}
          placeholder="Örn. yarın 14:00 takım toplantısı 1 saat @ofis"
          placeholderTextColor={colors.textTertiary}
          style={styles.input}
          returnKeyType="send"
          onSubmitEditing={submit}
          blurOnSubmit={false}
          accessibilityLabel="Yeni etkinlik başlığı"
        />
        <View style={styles.understood} accessibilityLiveRegion="polite">
          <Ionicons name="sparkles" size={14} color={understood ? APP.accent : colors.textTertiary} />
          <Text style={[styles.understoodText, { color: understood ? APP.accent : colors.textTertiary }]} numberOfLines={2} {...textScale.dense}>
            {understood ? `${understood}  ·  “${form.title}”` : "Gün, saat, süre, @yer, #tür, her hafta, 10 dk önce hatırlat yazıdan anlaşılır."}
          </Text>
        </View>
        {error ? (
          <Text style={styles.error} {...textScale.dense}>
            {error}
          </Text>
        ) : null}

        <Group label="Gün">
          <Chip label={`Seçili: ${dayLabel(baseDay)}`} size="sm" selected={dayChoice === "base"} onPress={() => setDayChoice("base")} />
          <Chip label="Bugün" icon="sunny-outline" size="sm" selected={dayChoice === "today"} onPress={() => setDayChoice("today")} />
          <Chip label="Yarın" size="sm" selected={dayChoice === "tomorrow"} onPress={() => setDayChoice("tomorrow")} />
          <Chip label="Haftaya" size="sm" selected={dayChoice === "week"} onPress={() => setDayChoice("week")} />
          <Chip
            label={dayChoice === "pick" ? dayLabel(parseLocal(picked)) : "Tarih seç"}
            icon="calendar-outline"
            size="sm"
            selected={dayChoice === "pick"}
            onPress={() => {
              setDayChoice("pick");
              setPickOpen(true);
            }}
          />
        </Group>
        <Group label="Saat">
          {TIMES.map((t) => (
            <Chip key={t.key || "auto"} label={t.label} size="sm" selected={time === t.key} onPress={() => setTime(t.key)} />
          ))}
        </Group>
        <Group label="Tür">
          {EVENT_CATEGORIES.map((key) => (
            <Chip key={key} label={EVENT_CATEGORY_LABELS[key]} size="sm" selected={category === key} onPress={() => setCategory(key)} />
          ))}
        </Group>
        <Group label="Tekrar">
          {RECURRENCES.map((key) => (
            <Chip key={key} label={RECURRENCE_LABELS[key]} size="sm" selected={recurrence === key} onPress={() => setRecurrence(key)} />
          ))}
        </Group>
        <Group label="Hatırlatma">
          {REMINDER_OPTIONS.map((o) => (
            <Chip key={o.key || "none"} label={o.label} size="sm" selected={remind === o.key} onPress={() => setRemind(o.key)} />
          ))}
        </Group>
      </View>
      <DateSheet visible={pickOpen} onClose={() => setPickOpen(false)} title="Etkinlik günü" value={picked} onSelect={(v) => v && setPicked(v.slice(0, 10))} />
    </BottomSheet>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.group}>
      <Text style={styles.groupLabel} {...textScale.badge}>
        {label.toLocaleUpperCase("tr-TR")}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chips}>
        {children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { gap: space.md, paddingBottom: space.sm },
  input: {
    ...type.h1,
    fontFamily: fonts.semibold,
    color: colors.textPrimary,
    paddingVertical: space.sm,
    borderBottomWidth: 2,
    borderBottomColor: APP.accent,
    ...({ outlineStyle: "none" } as object),
  },
  understood: { flexDirection: "row", alignItems: "center", gap: space.xs, minHeight: 20 },
  understoodText: { ...type.labelSm, flexShrink: 1 },
  error: { ...type.bodySm, color: colors.danger },
  group: { gap: space.xs },
  groupLabel: { ...type.overline, color: colors.textTertiary },
  chips: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingRight: space.lg },
  footer: { flexDirection: "row", alignItems: "center", gap: space.sm },
});
