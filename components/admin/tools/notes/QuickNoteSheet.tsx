/**
 * HIZLI NOT — alt çubuktaki (+) sayfası (web'deki hızlı not + şablon seçicinin
 * sayfa karşılığı).
 *
 * Yaz ve kaydet: ilk satır başlık, kalanı metin; `#etiket` etiket olur (ne
 * anlaşıldığı kutunun altında gönderilmeden ÖNCE gösterilir). "Liste" seçilirse
 * her satır işaretlenebilir madde olur. Renk ve defter tek dokunuşluk çiplerdir;
 * şablon çipi notu şablonla açar. Gelişmiş düzenleme için "Ayrıntılı": not
 * oluşturulur ve tam düzenleyici açılır.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { BottomSheet, Button, Chip, ChipGroup, Touchable, withAlpha } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { NOTE_COLORS } from "@/lib/admin/toolPalette";
import type { Notebook, NoteInput } from "@/lib/api/admin/tools";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { TEMPLATES, notebookPath, quickNote } from "./noteUtils";

const APP = TOOL_APPS["not-defteri"];

export interface QuickNotePayload extends NoteInput {
  notebook_id?: number | null;
}

export function QuickNoteSheet({
  visible,
  nonce,
  initialKind = "text",
  notebooks,
  defaultNotebook,
  defaultTag,
  onClose,
  onSave,
  onDetailed,
  onTemplate,
}: {
  visible: boolean;
  /** Her açılışta değişir: form sıfırlanır ve yazı alanı odaklanır. */
  nonce: number;
  initialKind?: "text" | "checklist";
  notebooks: Notebook[];
  defaultNotebook: number | null;
  defaultTag: string;
  onClose: () => void;
  onSave: (input: QuickNotePayload) => Promise<boolean>;
  onDetailed: (input: QuickNotePayload) => Promise<void>;
  onTemplate: (key: string) => void;
}) {
  const [text, setText] = useState("");
  const [kind, setKind] = useState<"text" | "checklist">("text");
  const [color, setColor] = useState("");
  const [notebook, setNotebook] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<TextInput>(null);

  useEffect(() => {
    if (!visible) return;
    setText(defaultTag ? `#${defaultTag} ` : "");
    setKind(initialKind);
    setColor("");
    setNotebook(defaultNotebook);
    setError("");
    const t = setTimeout(() => input.current?.focus(), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce]);

  const parsed = useMemo(() => {
    if (kind === "checklist") {
      const items = text
        .split("\n")
        .map((l) => l.replace(/^\s*(?:[-*•]\s*(?:\[[ xX]\]\s*)?)?/, "").trim())
        .filter(Boolean);
      return { title: null as string | null, body: "", tags: quickNote(text).tags, checklist: items.map((t) => ({ text: t, done: false })) };
    }
    const q = quickNote(text);
    return { ...q, checklist: [] as { text: string; done: boolean }[] };
  }, [text, kind]);

  const empty = kind === "checklist" ? parsed.checklist.length === 0 : !text.trim();
  const payload = (): QuickNotePayload => ({
    kind,
    title: parsed.title ?? "",
    body: kind === "checklist" ? "" : parsed.body,
    checklist: parsed.checklist,
    tags: parsed.tags,
    color: color || null,
    notebook_id: notebook,
  });

  const save = async () => {
    if (empty) return;
    setBusy(true);
    setError("");
    try {
      await onSave(payload());
    } catch (err) {
      setError(errorText(err, "Not kaydedilemedi."));
    } finally {
      setBusy(false);
    }
  };
  const detailed = async () => {
    setBusy(true);
    try {
      await onDetailed(payload());
    } catch (err) {
      setError(errorText(err, "Not açılamadı."));
    } finally {
      setBusy(false);
    }
  };

  const understood = [
    parsed.title ? `Başlık: ${parsed.title}` : null,
    parsed.tags.length ? parsed.tags.map((t) => `#${t}`).join(" ") : null,
    kind === "checklist" && parsed.checklist.length ? `${parsed.checklist.length} madde` : null,
  ].filter(Boolean);

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={kind === "checklist" ? "Yeni liste" : "Yeni not"}
      snap="content"
      footer={
        <View style={styles.footer}>
          <Button label="Ayrıntılı" icon="expand-outline" variant="secondary" onPress={() => void detailed()} disabled={busy} />
          <View style={styles.grow}>
            <Button label="Kaydet" icon="checkmark" onPress={() => void save()} loading={busy} disabled={empty} fullWidth haptic="success" />
          </View>
        </View>
      }
    >
      <View style={styles.stack}>
        <View style={[styles.box, color ? { backgroundColor: withAlpha(color, 0.2), borderColor: withAlpha(color, 0.7) } : null]}>
          <TextInput
            ref={input}
            value={text}
            onChangeText={setText}
            placeholder={kind === "checklist" ? "Her satır bir madde olur…" : "Aklına geleni yaz… ilk satır başlık olur, #etiket ekle"}
            placeholderTextColor={colors.textTertiary}
            style={styles.input}
            multiline
            textAlignVertical="top"
            autoFocus
            accessibilityLabel="Not metni"
          />
        </View>
        {understood.length ? (
          <View style={styles.understood} accessibilityLiveRegion="polite">
            <Ionicons name="sparkles-outline" size={14} color={APP.accent} />
            <Text style={styles.understoodText} numberOfLines={2} {...textScale.dense}>
              {understood.join(" · ")}
            </Text>
          </View>
        ) : null}
        {error ? (
          <Text style={styles.error} {...textScale.dense}>
            {error}
          </Text>
        ) : null}

        <ChipGroup contentPadding={0}>
          <Chip label="Not" icon="document-text-outline" size="sm" selected={kind === "text"} onPress={() => setKind("text")} />
          <Chip label="Liste" icon="checkbox-outline" size="sm" selected={kind === "checklist"} onPress={() => setKind("checklist")} />
          {notebooks.slice(0, 8).map((nb) => (
            <Chip
              key={nb.id}
              label={notebookPath(notebooks, nb.id).split(" › ").pop() || nb.name}
              icon="folder-outline"
              size="sm"
              selected={notebook === nb.id}
              onPress={() => setNotebook(notebook === nb.id ? null : nb.id)}
            />
          ))}
        </ChipGroup>

        <View style={styles.colors} accessibilityRole="radiogroup" accessibilityLabel="Not rengi">
          {NOTE_COLORS.map((c) => {
            const on = (color || "") === c.key;
            return (
              <Touchable
                key={c.key || "none"}
                feedback="icon"
                haptic="selection"
                onPress={() => setColor(c.key)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={c.label}
                style={[styles.swatch, c.key ? { backgroundColor: c.key } : styles.swatchNone, on ? styles.swatchOn : null]}
              >
                {!c.key ? <Ionicons name="ban-outline" size={16} color={colors.textTertiary} /> : on ? <Ionicons name="checkmark" size={16} color={colors.inkBlock} /> : null}
              </Touchable>
            );
          })}
        </View>

        <Text style={styles.label} {...textScale.dense}>
          Şablonla başla
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.templates} keyboardShouldPersistTaps="handled">
          {TEMPLATES.filter((t) => t.key !== "blank").map((t) => (
            <Touchable
              key={t.key}
              feedback="card"
              haptic="light"
              onPress={() => onTemplate(t.key)}
              style={styles.template}
              accessibilityRole="button"
              accessibilityLabel={`${t.label}. ${t.description}`}
            >
              <View style={styles.templateIcon}>
                <Ionicons name={t.icon} size={18} color={APP.accent} />
              </View>
              <Text style={styles.templateTitle} numberOfLines={1} {...textScale.dense}>
                {t.label}
              </Text>
              <Text style={styles.templateHint} numberOfLines={2} {...textScale.dense}>
                {t.description}
              </Text>
            </Touchable>
          ))}
        </ScrollView>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  grow: { flex: 1 },
  footer: { flexDirection: "row", alignItems: "center", gap: space.md },
  box: { borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1, padding: space.md },
  input: { ...type.bodyLg, color: colors.textPrimary, minHeight: 110, maxHeight: 220 },
  understood: { flexDirection: "row", alignItems: "center", gap: space.xs },
  understoodText: { ...type.caption, color: colors.textSecondary, flex: 1 },
  error: { ...type.caption, color: colors.danger },
  colors: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  swatch: { width: 36, height: 36, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", borderWidth: hairline, borderColor: colors.border },
  swatchNone: { backgroundColor: colors.surface2 },
  swatchOn: { borderWidth: 2, borderColor: APP.accent },
  label: { ...type.label, color: colors.textSecondary },
  templates: { gap: space.sm },
  template: { width: 150, gap: space.xs, padding: space.md, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  templateIcon: { width: 32, height: 32, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: APP.accentSoft },
  templateTitle: { ...type.h3, color: colors.textPrimary },
  templateHint: { ...type.caption, color: colors.textSecondary },
});
