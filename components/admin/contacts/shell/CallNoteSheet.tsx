/**
 * GÖRÜŞME NOTU — arama / WhatsApp sonrası ya da "Not" düğmesinden açılır.
 * Kısa metin + isteğe bağlı "geri ara" günü (hızlı çipler). Var olan kayıt
 * açılırsa düzenlenir ve silinebilir. Kayıtlar cihazdadır (callLog.ts).
 */

import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Avatar, BottomSheet, Button, Chip, Input, useToast } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { colors, haptics, space, textScale, type, upperTR } from "@/theme";

import { addDaysIso, addLog, KIND_META, removeLog, todayIso, updateLog, type LogEntry } from "../callLog";
import type { NoteTarget } from "../useContactActions";

const APP = TOOL_APPS.rehber;

const CALLBACKS: { label: string; days: number }[] = [
  { label: "Bugün", days: 0 },
  { label: "Yarın", days: 1 },
  { label: "3 gün", days: 3 },
  { label: "1 hafta", days: 7 },
  { label: "2 hafta", days: 14 },
];

const SNIPPETS = ["Ulaşılamadı", "Mesaj bıraktım", "Konuştuk, sonra döneceğim", "İlgilendi"];

export function CallNoteSheet({ target, onClose }: { target: NoteTarget | null; onClose: () => void }) {
  const toast = useToast();
  const entry = target?.entry;
  const [text, setText] = useState("");
  const [callback, setCallback] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    setText(entry?.text ?? "");
    setCallback(entry?.callback ?? null);
  }, [target, entry]);

  if (!target) return <BottomSheet visible={false} onClose={onClose} title="Görüşme notu">{null}</BottomSheet>;
  const { who } = target;
  const existing = Boolean(entry && (entry.text || entry.callback));
  const meta = entry ? KIND_META[entry.kind] : KIND_META.note;

  const save = () => {
    const clean = text.trim();
    if (!clean && !callback) {
      onClose();
      return;
    }
    if (entry) updateLog(entry.id, { text: clean || undefined, callback, done: false });
    else addLog(who, "note", { text: clean, callback });
    haptics.success();
    toast.show({ message: callback ? "Not kaydedildi, geri arama eklendi." : "Not kaydedildi.", tone: "success" });
    onClose();
  };

  const remove = (e: LogEntry) => {
    removeLog(e.id);
    toast.show({
      message: "Kayıt silindi.",
      tone: "success",
      action: { label: "Geri al", onPress: () => addLog({ key: e.key, name: e.name, sub: e.sub, phone: e.phone, route: e.route }, e.kind, { text: e.text, callback: e.callback, at: e.at }) },
    });
    onClose();
  };

  return (
    <BottomSheet
      visible
      onClose={onClose}
      title="Görüşme notu"
      snap="content"
      footer={
        <View style={styles.footer}>
          {entry && existing ? <Button label="Sil" variant="ghost" icon="trash-outline" onPress={() => remove(entry)} /> : null}
          <View style={styles.flex} />
          <Button label="Kaydet" icon="checkmark" onPress={save} />
        </View>
      }
    >
      <View style={styles.who}>
        <Avatar name={who.name} size={44} />
        <View style={styles.flex}>
          <Text style={styles.name} numberOfLines={1} {...textScale.dense}>
            {who.name}
          </Text>
          <Text style={styles.sub} numberOfLines={1} {...textScale.dense}>
            {[entry ? meta.label : "Yeni not", who.sub].filter(Boolean).join(" · ")}
          </Text>
        </View>
      </View>
      <Input value={text} onChangeText={setText} placeholder="Ne konuştunuz? Ne karar verdiniz?" multiline numberOfLines={4} accessibilityLabel="Görüşme notu" />
      <View style={styles.wrap}>
        {SNIPPETS.map((s) => (
          <Chip key={s} label={s} size="sm" onPress={() => setText((t) => (t.trim() ? `${t.trim()}. ${s}` : s))} />
        ))}
      </View>
      <Text style={styles.overline} {...textScale.badge}>
        {upperTR("Geri ara")}
      </Text>
      <View style={styles.wrap}>
        <Chip label="Yok" size="sm" selected={!callback} onPress={() => setCallback(null)} />
        {CALLBACKS.map((c) => {
          const day = addDaysIso(c.days);
          return <Chip key={c.label} label={c.label} size="sm" icon="call-outline" selected={callback === day} onPress={() => setCallback(callback === day ? null : day)} />;
        })}
      </View>
      {callback ? (
        <Text style={styles.hint} {...textScale.dense}>
          {callback === todayIso() ? "Bugün Rehber özetinde geri aranacaklar arasında görünür." : `${new Date(`${callback}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "long" })} günü özette hatırlatılır.`}
        </Text>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  who: { flexDirection: "row", alignItems: "center", gap: space.md, marginBottom: space.md },
  name: { ...type.h3, color: colors.textPrimary },
  sub: { ...type.caption, color: colors.textSecondary },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginTop: space.sm },
  overline: { ...type.overline, color: APP.accent, marginTop: space.lg },
  hint: { ...type.caption, color: colors.textTertiary, marginTop: space.sm },
  footer: { flexDirection: "row", alignItems: "center", gap: space.sm },
});
