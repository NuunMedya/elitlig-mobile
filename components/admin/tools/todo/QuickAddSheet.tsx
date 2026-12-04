/**
 * HIZLI EKLE — alt çubuktaki (+) sayfası (web todos/QuickAddBar.js'in sayfa karşılığı).
 *
 * Başlığı yaz, gerisi tek dokunuşluk çipler: ne zaman (Tarihsiz / Bugün / Yarın /
 * Haftaya / Tarih seç), öncelik (Normal / Önemli / Düşük) ve (atama yetkisi varsa)
 * kişi. Açıklama, aşama, bağlantı gerekiyorsa "Ayrıntılı" yazılan başlıkla tam
 * formu açar.
 *
 * DOĞAL DİL (masaüstü hızlı kayıt ile aynı): "yarın 14:00 sahayı ara !" yazınca
 * gün, saat ve öncelik başlıktan ayıklanır; ne anlaşıldığı kutunun altında
 * gönderilmeden ÖNCE gösterilir. Yazıdan anlaşılan tarih çiplerdeki seçimin
 * önüne geçer (lib/admin/quickParse.ts). Ayrıca #etiket, @kişi (atama yetkisi
 * varsa), "her gün / her hafta / hafta içi / her pazartesi" (tekrar) ve
 * "!düşük" de anlaşılır (quickExtras.ts, web ile aynı kurallar).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { DateSheet } from "@/components/admin";
import { BottomSheet, Button, Chip, Touchable } from "@/components/ui";
import { parseQuickTask } from "@/lib/admin/quickParse";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import type { TodoAssignee, TodoPriority, TodoRepeatEvery } from "@/lib/api/todos";
import { colors, fonts, hairline, radius, space, textScale, type } from "@/theme";

import { endOfDay, formatDue } from "./boardUtils";
import { parseQuickExtras, REPEAT_TEXT } from "./quickExtras";
import { PersonDot } from "./TodoCards";

const APP = TOOL_APPS.gorevler;

export interface QuickAddPayload {
  title: string;
  due_at: string | null;
  priority: TodoPriority;
  labels?: string[];
  assignee_ids?: number[];
  repeat?: { every: TodoRepeatEvery } | null;
}

export type When = "" | "today" | "tomorrow" | "week" | "pick";

const pad = (n: number) => String(n).padStart(2, "0");
const toDateInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Seçilen gün → gün sonu (23:59) ISO; listede saatsiz "Bugün / Yarın" görünür. */
export function dueFromChoice(when: When, picked: string): string | null {
  if (when === "today") return endOfDay(0).toISOString();
  if (when === "tomorrow") return endOfDay(1).toISOString();
  if (when === "week") return endOfDay(7).toISOString();
  if (when === "pick" && picked) {
    const [y, m, d] = picked.split("-").map(Number);
    return new Date(y, m - 1, d, 23, 59).toISOString();
  }
  return null;
}

const SHOWN_PEOPLE = 8;

export function QuickAddSheet({
  visible,
  nonce,
  onClose,
  onAdd,
  onDetailed,
  defaultWhen = "",
  placeholder,
  hint,
  people = [],
  canAssign = false,
}: {
  visible: boolean;
  /** Her açılışta değişir: form sıfırlanır ve yazı alanı odaklanır. */
  nonce: number;
  onClose: () => void;
  onAdd: (payload: QuickAddPayload) => Promise<boolean>;
  onDetailed: (title: string, assignees: number[]) => void;
  defaultWhen?: When;
  placeholder?: string;
  hint?: string;
  /** "@ad" ile ve kişi çipleriyle atanabilecek kişiler (atama yetkisi yoksa boş). */
  people?: TodoAssignee[];
  canAssign?: boolean;
}) {
  const input = useRef<TextInput>(null);
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState<When>(defaultWhen);
  const [picked, setPicked] = useState(() => toDateInput(endOfDay(2)));
  const [pickOpen, setPickOpen] = useState(false);
  const [priority, setPriority] = useState<TodoPriority>("normal");
  const [chosen, setChosen] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setTitle("");
    setWhen(defaultWhen);
    setPriority("normal");
    setChosen([]);
    const t = setTimeout(() => input.current?.focus(), 350);
    return () => clearTimeout(t);
  }, [nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const extras = useMemo(() => parseQuickExtras(title, canAssign ? people : []), [title, people, canAssign]);
  const parsed = useMemo(() => {
    const result = parseQuickTask(extras.rest);
    // Tekrar eden iş tarihsizse ilk kez bugün yapılır.
    if (extras.repeat && !result.dueAt) return { ...result, dueAt: endOfDay(0).toISOString() };
    return result;
  }, [extras]);
  const understood = [
    parsed.dueAt ? formatDue(parsed.dueAt) : null,
    extras.repeat ? REPEAT_TEXT[extras.repeat] : null,
    parsed.priority === "high" && priority !== "high" ? "Önemli" : extras.low && priority === "normal" ? "Düşük öncelik" : null,
    ...extras.labels.map((label) => `#${label}`),
    ...extras.assignees.map((person) => `→ ${person.name}`),
  ]
    .filter(Boolean)
    .join(" · ");

  const submit = async () => {
    const value = title.trim();
    if (!value || busy) return;
    setBusy(true);
    const ids = [...new Set([...chosen, ...extras.assignees.map((person) => person.id)])];
    const ok = await onAdd({
      title: (parsed.title || value).slice(0, 200),
      due_at: parsed.dueAt ?? dueFromChoice(when, picked),
      priority: priority === "high" || parsed.priority === "high" ? "high" : priority === "low" || extras.low ? "low" : "normal",
      ...(extras.labels.length ? { labels: extras.labels } : {}),
      ...(ids.length ? { assignee_ids: ids } : {}),
      ...(extras.repeat ? { repeat: { every: extras.repeat } } : {}),
    });
    setBusy(false);
    if (ok) onClose();
  };

  const pickedLabel = (() => {
    const [y, m, d] = picked.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
  })();
  const ready = Boolean(title.trim());
  const assignList = people.filter((p) => !p.isSelf).slice(0, SHOWN_PEOPLE);

  return (
    <BottomSheet
      visible={visible}
      onClose={busy ? () => undefined : onClose}
      title="Yeni iş"
      snap="content"
      footer={
        <View style={styles.footer}>
          <Button
            label={canAssign ? "Ayrıntılı / ata" : "Ayrıntılı"}
            variant="secondary"
            icon="options-outline"
            onPress={() => {
              onDetailed(title.trim(), chosen);
              onClose();
            }}
          />
          <View style={styles.flex}>
            <Button label={chosen.length ? `${chosen.length} kişiye ata` : "Ekle"} icon="checkmark" onPress={submit} loading={busy} disabled={!ready} fullWidth haptic="success" />
          </View>
        </View>
      }
    >
      <View style={styles.body}>
        <TextInput
          ref={input}
          value={title}
          onChangeText={setTitle}
          maxLength={200}
          placeholder={placeholder || "Ne yapılacak? Örn. yarın 14:00 sahayı ara !"}
          placeholderTextColor={colors.textTertiary}
          style={styles.input}
          returnKeyType="send"
          onSubmitEditing={submit}
          blurOnSubmit={false}
          accessibilityLabel="Yeni iş başlığı"
        />
        <View style={styles.understood} accessibilityLiveRegion="polite">
          <Ionicons name="sparkles" size={14} color={understood ? APP.accent : colors.textTertiary} />
          <Text style={[styles.understoodText, { color: understood ? APP.accent : colors.textTertiary }]} numberOfLines={1} {...textScale.dense}>
            {understood ? `${understood}  ·  “${parsed.title}”` : hint || "Gün, saat, #etiket ve ! önem yazıdan anlaşılır."}
          </Text>
        </View>

        <Group label="Ne zaman">
          <Chip label="Tarihsiz" size="sm" selected={when === ""} onPress={() => setWhen("")} />
          <Chip label="Bugün" icon="sunny-outline" size="sm" selected={when === "today"} onPress={() => setWhen("today")} />
          <Chip label="Yarın" size="sm" selected={when === "tomorrow"} onPress={() => setWhen("tomorrow")} />
          <Chip label="Haftaya" size="sm" selected={when === "week"} onPress={() => setWhen("week")} />
          <Chip
            label={when === "pick" ? pickedLabel : "Tarih seç"}
            icon="calendar-outline"
            size="sm"
            selected={when === "pick"}
            onPress={() => {
              setWhen("pick");
              setPickOpen(true);
            }}
          />
        </Group>

        <Group label="Öncelik">
          <Chip label="Normal" size="sm" selected={priority === "normal"} onPress={() => setPriority("normal")} />
          <Chip label="Önemli" icon="flag" size="sm" tone="warn" selected={priority === "high"} onPress={() => setPriority(priority === "high" ? "normal" : "high")} />
          <Chip label="Düşük" icon="arrow-down" size="sm" tone="neutral" selected={priority === "low"} onPress={() => setPriority(priority === "low" ? "normal" : "low")} />
        </Group>

        {canAssign && assignList.length ? (
          <Group label="Kime">
            <Chip label="Ben" icon="person" size="sm" selected={!chosen.length} onPress={() => setChosen([])} />
            {assignList.map((person) => {
              const on = chosen.includes(person.id);
              return (
                <Touchable
                  key={person.id}
                  feedback="chip"
                  haptic="selection"
                  onPress={() => setChosen((prev) => (on ? prev.filter((id) => id !== person.id) : [...prev, person.id]))}
                  style={[styles.person, on ? styles.personOn : null]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={person.name}
                >
                  <PersonDot person={person} size={20} />
                  <Text style={[styles.personName, on ? styles.personNameOn : null]} numberOfLines={1} {...textScale.badge}>
                    {person.name.split(" ")[0]}
                  </Text>
                </Touchable>
              );
            })}
          </Group>
        ) : null}
      </View>
      <DateSheet visible={pickOpen} onClose={() => setPickOpen(false)} title="Son gün" value={picked} onSelect={(v) => v && setPicked(v.slice(0, 10))} />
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
  group: { gap: space.xs },
  groupLabel: { ...type.overline, color: colors.textTertiary },
  chips: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingRight: space.lg },
  person: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    minHeight: 32,
    paddingLeft: space.xs,
    paddingRight: space.md,
    borderRadius: radius.pill,
    borderWidth: hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
  },
  personOn: { backgroundColor: APP.accent, borderColor: APP.accent },
  personName: { ...type.labelXs, color: colors.textPrimary, maxWidth: 80 },
  personNameOn: { color: APP.onAccent },
  footer: { flexDirection: "row", alignItems: "center", gap: space.sm },
});
