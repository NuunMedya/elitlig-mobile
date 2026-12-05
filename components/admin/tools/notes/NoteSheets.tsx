/**
 * NOT DEFTERİ SAYFALARI — alttan açılan küçük işlem sayfaları.
 *
 * Web NoteDialogs.js'in karşılığı: defter (oluştur / düzenle / sil), defter
 * seçici, paylaşım, sürüm geçmişi, göreve çevir, ajandaya etkinlik, proje ve
 * kişi bağlama; ayrıca toplu işlemler için renk ve etiket seçicileri.
 * Hepsi mevcut sunucu uçlarını kullanır (lib/api/admin/tools.ts).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { DateSheet } from "@/components/admin";
import { BottomSheet, Button, Chip, ChipGroup, EmptyState, Input, Skeleton, Touchable, useToast, withAlpha } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { formatDateTime } from "@/lib/admin/format";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { NOTE_COLORS } from "@/lib/admin/toolPalette";
import { listContacts, type PersonalContact } from "@/lib/api/admin/contacts";
import { listProjects, type Project } from "@/lib/api/admin/projects";
import {
  createEvent,
  createNotebook,
  getNote,
  leaveNote,
  listNoteShareCandidates,
  listNoteVersions,
  removeNotebook,
  restoreNoteVersion,
  setNoteShares,
  toolKeys,
  updateNotebook,
  type Notebook,
  type NoteShare,
  type NoteVersion,
  type ToolNote,
} from "@/lib/api/admin/tools";
import { createTodo, todoKeys, type TodoPriority } from "@/lib/api/todos";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { NoteColorPicker } from "../NoteParts";
import { firstLine, lowerTr, notebookPath, notebookTree, parentChoices, plainText } from "./noteUtils";

const APP = TOOL_APPS["not-defteri"];
const pad = (n: number) => String(n).padStart(2, "0");

function SheetLabel({ children }: { children: string }) {
  return (
    <Text style={styles.label} {...textScale.dense}>
      {children}
    </Text>
  );
}

function ErrorLine({ text }: { text: string }) {
  return text ? (
    <Text style={styles.error} accessibilityLiveRegion="polite" {...textScale.dense}>
      {text}
    </Text>
  ) : null;
}

/* ═══════════════════════════ DEFTER ═══════════════════════════ */

export function NotebookSheet({
  visible,
  initial,
  notebooks,
  onClose,
  onSaved,
  onDeleted,
}: {
  visible: boolean;
  /** id yoksa yeni defter. */
  initial: Partial<Notebook> | null;
  notebooks: Notebook[];
  onClose: () => void;
  onSaved: (item: Notebook, edited: boolean) => void;
  onDeleted: (nb: Notebook) => void;
}) {
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("");
  const [color, setColor] = useState("");
  const [parent, setParent] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const editing = Boolean(initial?.id);

  useEffect(() => {
    if (!visible) return;
    setName(initial?.name ?? "");
    setEmoji(initial?.emoji ?? "");
    setColor(initial?.color ?? "");
    setParent(initial?.parent_id ?? null);
    setError("");
  }, [visible, initial]);

  const parents = useMemo(() => parentChoices(notebooks, initial?.id), [notebooks, initial?.id]);

  const save = async () => {
    if (!name.trim()) {
      setError("Deftere bir ad verin.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const payload = { name: name.trim(), emoji: emoji.trim() || null, color: color || null, parent_id: parent };
      const item = editing ? await updateNotebook(initial!.id!, payload) : await createNotebook(payload);
      onSaved(item, editing);
    } catch (err) {
      setError(errorText(err, "Defter kaydedilemedi."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={editing ? "Defteri düzenle" : "Yeni defter"}
      snap="content"
      footer={
        <View style={styles.footer}>
          {editing ? <Button label="Sil" icon="trash-outline" variant="danger" size="md" onPress={() => onDeleted(initial as Notebook)} /> : null}
          <View style={styles.grow} />
          <Button label="Kaydet" onPress={() => void save()} loading={busy} haptic="success" />
        </View>
      }
    >
      <View style={styles.stack}>
        <View style={styles.nameRow}>
          <TextInput
            value={emoji}
            onChangeText={(text) => setEmoji(Array.from(text).slice(-2).join(""))}
            placeholder="Simge"
            placeholderTextColor={colors.textTertiary}
            style={styles.emojiInput}
            accessibilityLabel="Defter simgesi (emoji)"
            maxLength={8}
          />
          <View style={styles.grow}>
            <Input value={name} onChangeText={setName} placeholder="Defter adı (ör. Toplantılar, Lig 2026)" maxLength={80} autoFocus={!editing} accessibilityLabel="Defter adı" />
          </View>
        </View>
        {parents.length ? (
          <View style={styles.stack}>
            <SheetLabel>Üst defter</SheetLabel>
            <ChipGroup contentPadding={0}>
              <Chip label="Yok" size="sm" selected={parent == null} onPress={() => setParent(null)} />
              {parents.map((nb) => (
                <Chip key={nb.id} label={`${"· ".repeat(nb.depth)}${nb.name}`} size="sm" selected={parent === nb.id} onPress={() => setParent(nb.id)} icon="folder-outline" />
              ))}
            </ChipGroup>
          </View>
        ) : null}
        <View style={styles.stack}>
          <SheetLabel>Renk</SheetLabel>
          <NoteColorPicker value={color} onChange={setColor} />
        </View>
        <ErrorLine text={error} />
      </View>
    </BottomSheet>
  );
}

/** Not için defter seçici (düzenleyici ve toplu "Deftere taşı"). */
export function NotebookPicker({
  visible,
  notebooks,
  value,
  onClose,
  onPick,
  onCreate,
}: {
  visible: boolean;
  notebooks: Notebook[];
  value?: number | null;
  onClose: () => void;
  onPick: (id: number | null) => void;
  onCreate?: () => void;
}) {
  const tree = useMemo(() => notebookTree(notebooks), [notebooks]);
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Deftere taşı" snap="half">
      <View style={styles.stack}>
        <PickRow icon="document-outline" label="Defter yok" selected={value == null} onPress={() => onPick(null)} />
        {tree.map((nb) => (
          <PickRow
            key={nb.id}
            icon="folder-outline"
            emoji={nb.emoji}
            label={nb.name}
            indent={nb.depth}
            tint={nb.color}
            selected={value === nb.id}
            onPress={() => onPick(nb.id)}
          />
        ))}
        {onCreate ? <Button label="Yeni defter" icon="add" variant="secondary" size="md" onPress={onCreate} /> : null}
      </View>
    </BottomSheet>
  );
}

function PickRow({
  icon,
  emoji,
  label,
  indent = 0,
  tint,
  selected,
  onPress,
  trailing,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  emoji?: string | null;
  label: string;
  indent?: number;
  tint?: string | null;
  selected?: boolean;
  onPress: () => void;
  trailing?: string;
}) {
  return (
    <Touchable
      feedback="row"
      haptic="selection"
      onPress={onPress}
      style={[styles.pickRow, { marginLeft: indent * space.lg }, selected ? { borderColor: APP.accent, backgroundColor: APP.accentSoft } : null]}
      accessibilityRole="radio"
      accessibilityState={{ selected: Boolean(selected) }}
      accessibilityLabel={label}
    >
      <View style={[styles.pickIcon, tint ? { backgroundColor: withAlpha(tint, 0.4) } : null]}>
        {emoji ? <Text style={styles.pickEmoji}>{emoji}</Text> : <Ionicons name={icon} size={18} color={APP.accent} />}
      </View>
      <Text style={styles.pickLabel} numberOfLines={1} {...textScale.dense}>
        {label}
      </Text>
      {trailing ? (
        <Text style={styles.pickTrail} {...textScale.dense}>
          {trailing}
        </Text>
      ) : null}
      {selected ? <Ionicons name="checkmark-circle" size={20} color={APP.accent} /> : null}
    </Touchable>
  );
}

/* ═══════════════════════════ PAYLAŞIM ═══════════════════════════ */

const SHARE_ROLES: { key: "viewer" | "editor"; label: string }[] = [
  { key: "viewer", label: "Görüntüler" },
  { key: "editor", label: "Düzenler" },
];

export function ShareSheet({
  visible,
  note,
  onClose,
  onSaved,
}: {
  visible: boolean;
  note: ToolNote | null;
  onClose: () => void;
  onSaved: (shares: NoteShare[]) => void;
}) {
  const toast = useToast();
  const [shares, setShares] = useState<NoteShare[]>([]);
  const [initial, setInitial] = useState<NoteShare[]>([]);
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [newRole, setNewRole] = useState<"viewer" | "editor">("editor");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = note?.id ?? 0;

  const detail = useQuery({ queryKey: [...toolKeys.notesAll(), "detail", id], queryFn: () => getNote(id), enabled: visible && id > 0 });
  useEffect(() => {
    if (!visible) return;
    setQuery("");
    setError("");
  }, [visible, id]);
  useEffect(() => {
    if (detail.data) {
      const list = detail.data.shares ?? [];
      setShares(list);
      setInitial(list);
    }
  }, [detail.data]);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 250);
    return () => clearTimeout(t);
  }, [query]);
  const candidates = useQuery({ queryKey: [...toolKeys.notesAll(), "candidates", debounced], queryFn: () => listNoteShareCandidates(debounced), enabled: visible });

  const chosen = new Set(shares.map((s) => Number(s.user_id)));
  const available = (candidates.data ?? []).filter((c) => !chosen.has(Number(c.id))).slice(0, 8);
  const key = (list: NoteShare[]) => JSON.stringify(list.map((s) => [s.user_id, s.role]));
  const changed = key(shares) !== key(initial);

  const save = async () => {
    if (!note) return;
    setBusy(true);
    setError("");
    try {
      const saved = await setNoteShares(note.id, shares.map((s) => ({ user_id: s.user_id, role: s.role })));
      onSaved(saved.length ? saved : shares);
      toast.show({ message: shares.length ? `Not ${shares.length} kişiyle paylaşılıyor.` : "Paylaşım kaldırıldı.", tone: "success" });
    } catch (err) {
      setError(errorText(err, "Paylaşım kaydedilemedi."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Notu paylaş"
      snap="full"
      footer={
        <View style={styles.footer}>
          <Text style={[styles.hint, styles.grow]} {...textScale.dense}>
            {shares.length ? `${shares.length} kişi` : "Paylaşılmıyor"}
          </Text>
          <Button label="Kaydet" onPress={() => void save()} loading={busy} disabled={!changed} haptic="success" />
        </View>
      }
    >
      <View style={styles.stack}>
        <Text style={styles.hint} {...textScale.long}>
          “{note?.title || "Başlıksız not"}” notunu yönetim ekibinden kişilerle paylaş. Görüntüleyen yalnız okur; düzenleyen başlığı, metni ve etiketleri değiştirebilir.
        </Text>
        {detail.isLoading ? (
          <Skeleton height={52} />
        ) : (
          shares.map((s) => (
            <View key={s.user_id} style={styles.personRow}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText} {...textScale.badge}>
                  {(s.name || "?").trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toLocaleUpperCase("tr-TR")}
                </Text>
              </View>
              <View style={styles.grow}>
                <Text style={styles.pickLabel} numberOfLines={1} {...textScale.dense}>
                  {s.name || "Kullanıcı"}
                </Text>
                <View style={styles.roleRow}>
                  {SHARE_ROLES.map((r) => (
                    <Chip
                      key={r.key}
                      label={r.label}
                      size="sm"
                      selected={s.role === r.key}
                      onPress={() => setShares((list) => list.map((x) => (x.user_id === s.user_id ? { ...x, role: r.key } : x)))}
                    />
                  ))}
                </View>
              </View>
              <Touchable feedback="icon" haptic="light" onPress={() => setShares((list) => list.filter((x) => x.user_id !== s.user_id))} style={styles.iconBtn} accessibilityLabel={`${s.name || "Kullanıcı"} paylaşımını kaldır`}>
                <Ionicons name="close" size={20} color={colors.textTertiary} />
              </Touchable>
            </View>
          ))
        )}
        <SheetLabel>Kişi ekle</SheetLabel>
        <Input variant="search" value={query} onChangeText={setQuery} placeholder="Yönetim kullanıcısı ara" leadingIcon="search" />
        <SegmentRow value={newRole} onChange={setNewRole} options={SHARE_ROLES} />
        {available.map((c) => (
          <Touchable
            key={c.id}
            feedback="row"
            haptic="selection"
            onPress={() => setShares((list) => [...list, { user_id: c.id, name: c.name, role: newRole, email: c.email }])}
            style={styles.pickRow}
            accessibilityRole="button"
            accessibilityLabel={`${c.name || "Kullanıcı"} ekle`}
          >
            <Ionicons name="person-add-outline" size={18} color={APP.accent} />
            <Text style={styles.pickLabel} numberOfLines={1} {...textScale.dense}>
              {c.name || c.email}
            </Text>
            <Text style={styles.pickTrail} {...textScale.dense}>
              {c.role || ""}
            </Text>
          </Touchable>
        ))}
        {!available.length && !candidates.isLoading ? <Text style={styles.hint} {...textScale.dense}>Eklenecek başka kullanıcı bulunamadı.</Text> : null}
        <ErrorLine text={error} />
      </View>
    </BottomSheet>
  );
}

function SegmentRow<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { key: T; label: string }[] }) {
  return (
    <View style={styles.segment} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Touchable
            key={o.key}
            feedback="chip"
            haptic="selection"
            onPress={() => onChange(o.key)}
            style={[styles.segmentBtn, on ? { backgroundColor: APP.accent } : null]}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
          >
            <Text style={[styles.segmentText, on ? { color: APP.onAccent } : null]} {...textScale.dense}>
              {o.label}
            </Text>
          </Touchable>
        );
      })}
    </View>
  );
}

/* ═══════════════════════════ SÜRÜM GEÇMİŞİ ═══════════════════════════ */

export function VersionsSheet({
  visible,
  note,
  onClose,
  onRestored,
}: {
  visible: boolean;
  note: ToolNote | null;
  onClose: () => void;
  onRestored: (item: ToolNote) => void;
}) {
  const [active, setActive] = useState<NoteVersion | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = note?.id ?? 0;
  const readOnly = note?.access === "viewer";
  const query = useQuery({ queryKey: [...toolKeys.notesAll(), "versions", id], queryFn: () => listNoteVersions(id), enabled: visible && id > 0 });
  useEffect(() => {
    if (query.data) setActive(query.data[0] ?? null);
  }, [query.data]);

  const body = (v: NoteVersion) => [plainText(v.body || ""), ...(v.checklist || []).map((c) => `${c.done ? "[x]" : "[ ]"} ${c.text}`)].filter(Boolean).join("\n");

  const restore = async () => {
    if (!active || !note) return;
    setBusy(true);
    setError("");
    try {
      onRestored(await restoreNoteVersion(note.id, active.id));
    } catch (err) {
      setError(errorText(err, "Sürüm geri yüklenemedi."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Sürüm geçmişi"
      snap="full"
      footer={
        readOnly ? undefined : (
          <View style={styles.footer}>
            <Text style={[styles.hint, styles.grow]} {...textScale.dense}>
              Geri yüklemeden önceki hâl de saklanır.
            </Text>
            <Button label="Geri yükle" icon="refresh" onPress={() => void restore()} loading={busy} disabled={!active} haptic="success" />
          </View>
        )
      }
    >
      <View style={styles.stack}>
        {query.isLoading ? (
          <>
            <Skeleton height={52} />
            <Skeleton height={52} />
          </>
        ) : query.data && query.data.length ? (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.versionStrip}>
              {query.data.map((v) => {
                const on = active?.id === v.id;
                return (
                  <Touchable
                    key={v.id}
                    feedback="card"
                    haptic="selection"
                    onPress={() => setActive(v)}
                    style={[styles.versionCard, on ? { borderColor: APP.accent, backgroundColor: APP.accentSoft } : null]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                  >
                    <Text style={styles.pickLabel} numberOfLines={1} {...textScale.dense}>
                      {formatDateTime(v.createdAt)}
                    </Text>
                    <Text style={styles.hint} numberOfLines={1} {...textScale.dense}>
                      {v.user_name || "—"} · {plainText(v.body || "").length} karakter
                    </Text>
                  </Touchable>
                );
              })}
            </ScrollView>
            <View style={styles.previewBox}>
              <Text style={styles.previewTitle} {...textScale.dense}>
                {active?.title || "Başlıksız not"}
              </Text>
              <Text style={styles.previewBody} {...textScale.long}>
                {active ? body(active) || "Bu sürüm boş." : ""}
              </Text>
            </View>
          </>
        ) : (
          <EmptyState variant="inline" compact icon="time-outline" title="Henüz önceki sürüm yok" body="Not düzenlendikçe (10 dakikada bir ya da başka biri düzenleyince) sürümler burada birikir." />
        )}
        <ErrorLine text={error} />
      </View>
    </BottomSheet>
  );
}

/* ═══════════════════════════ GÖREV / ETKİNLİK ═══════════════════════════ */

type When = "" | "today" | "tomorrow" | "pick";

const dueIso = (when: When, picked: string): string | null => {
  const base = new Date();
  if (when === "today") base.setHours(18, 0, 0, 0);
  else if (when === "tomorrow") {
    base.setDate(base.getDate() + 1);
    base.setHours(18, 0, 0, 0);
  } else if (when === "pick" && picked) return new Date(picked).toISOString();
  else return null;
  return base.toISOString();
};

export function TaskSheet({
  visible,
  note,
  selection,
  onClose,
  onDone,
}: {
  visible: boolean;
  note: ToolNote | null;
  /** Düzenleyicide seçili metin (varsa görev başlığı olur). */
  selection?: string;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState<When>("");
  const [picked, setPicked] = useState("");
  const [priority, setPriority] = useState<TodoPriority>("normal");
  const [pickOpen, setPickOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!visible || !note) return;
    setTitle(firstLine(selection || "") || note.title || "");
    setWhen("");
    setPicked("");
    setPriority("normal");
    setError("");
  }, [visible, note, selection]);

  const submit = async () => {
    if (!title.trim() || !note) {
      setError("Görev başlığı yazın.");
      return;
    }
    setBusy(true);
    try {
      const due = dueIso(when, picked);
      await createTodo({
        kind: due ? "reminder" : "task",
        title: title.trim(),
        body: `Not Defteri: ${note.title || "Başlıksız not"}${selection?.trim() ? `\n\n${selection.trim()}` : ""}`,
        due_at: due,
        priority,
      });
      void queryClient.invalidateQueries({ queryKey: todoKeys.all });
      onDone("Görev Yapılacaklar listesine eklendi.");
    } catch (err) {
      setError(errorText(err, "Görev oluşturulamadı."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Yapılacaklar'a görev ekle"
      snap="content"
      footer={<Button label="Görevi ekle" icon="checkmark" onPress={() => void submit()} loading={busy} fullWidth haptic="success" />}
    >
      <View style={styles.stack}>
        <Input value={title} onChangeText={setTitle} placeholder="Görev" maxLength={200} accessibilityLabel="Görev" />
        <SheetLabel>Ne zaman</SheetLabel>
        <ChipGroup contentPadding={0}>
          <Chip label="Tarihsiz" size="sm" selected={when === ""} onPress={() => setWhen("")} />
          <Chip label="Bugün" size="sm" selected={when === "today"} onPress={() => setWhen("today")} />
          <Chip label="Yarın" size="sm" selected={when === "tomorrow"} onPress={() => setWhen("tomorrow")} />
          <Chip
            label={when === "pick" && picked ? formatDateTime(picked) : "Tarih seç"}
            size="sm"
            icon="calendar-outline"
            selected={when === "pick"}
            onPress={() => setPickOpen(true)}
          />
        </ChipGroup>
        <SheetLabel>Öncelik</SheetLabel>
        <SegmentRow
          value={priority}
          onChange={setPriority}
          options={[
            { key: "low", label: "Düşük" },
            { key: "normal", label: "Normal" },
            { key: "high", label: "Yüksek" },
          ]}
        />
        <Text style={styles.hint} {...textScale.dense}>
          Görevin açıklamasına not adı{selection?.trim() ? " ve seçtiğin metin" : ""} eklenir.
        </Text>
        <ErrorLine text={error} />
      </View>
      <DateSheet
        visible={pickOpen}
        onClose={() => setPickOpen(false)}
        title="Son tarih"
        withTime
        value={picked || undefined}
        onSelect={(value) => {
          setPickOpen(false);
          if (value) {
            setPicked(value);
            setWhen("pick");
          }
        }}
      />
    </BottomSheet>
  );
}

const DURATIONS: { key: string; label: string; minutes: number }[] = [
  { key: "30", label: "30 dk", minutes: 30 },
  { key: "60", label: "1 saat", minutes: 60 },
  { key: "90", label: "90 dk", minutes: 90 },
  { key: "120", label: "2 saat", minutes: 120 },
];

const localInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;

export function EventSheet({
  visible,
  note,
  onClose,
  onDone,
}: {
  visible: boolean;
  note: ToolNote | null;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [start, setStart] = useState("");
  const [minutes, setMinutes] = useState("60");
  const [allDay, setAllDay] = useState(false);
  const [pickOpen, setPickOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!visible || !note) return;
    setTitle(note.title || "");
    const d = new Date();
    d.setHours(10, 0, 0, 0);
    setStart(localInput(d));
    setMinutes("60");
    setAllDay(false);
    setError("");
  }, [visible, note]);

  const submit = async () => {
    if (!title.trim() || !note) {
      setError("Etkinlik başlığı yazın.");
      return;
    }
    setBusy(true);
    try {
      const day = start.slice(0, 10);
      const startAt = new Date(`${day}T${allDay ? "00:00" : start.slice(11, 16)}`);
      const endAt = allDay ? new Date(`${day}T23:59`) : new Date(startAt.getTime() + Number(minutes) * 60000);
      await createEvent({
        title: title.trim(),
        description: `Not Defteri: ${note.title || "Başlıksız not"}\n\n${plainText(note.body || "").slice(0, 2000)}`,
        location: null,
        category: "general",
        color: null,
        all_day: allDay,
        start_at: startAt.toISOString(),
        end_at: endAt.toISOString(),
        recurrence: "none",
        repeat_until: null,
        remind_minutes: allDay ? null : 30,
      });
      void queryClient.invalidateQueries({ queryKey: toolKeys.eventsAll() });
      onDone("Etkinlik ajandaya eklendi.");
    } catch (err) {
      setError(errorText(err, "Etkinlik oluşturulamadı."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Ajandaya etkinlik ekle"
      snap="content"
      footer={<Button label="Etkinliği ekle" icon="calendar-outline" onPress={() => void submit()} loading={busy} fullWidth haptic="success" />}
    >
      <View style={styles.stack}>
        <Input value={title} onChangeText={setTitle} placeholder="Etkinlik başlığı" maxLength={200} accessibilityLabel="Etkinlik başlığı" />
        <SheetLabel>Başlangıç</SheetLabel>
        <Touchable feedback="card" onPress={() => setPickOpen(true)} style={styles.pickRow} accessibilityRole="button" accessibilityLabel="Başlangıç zamanını seç">
          <Ionicons name="calendar-outline" size={18} color={APP.accent} />
          <Text style={styles.pickLabel} {...textScale.dense}>
            {start ? (allDay ? new Date(start).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" }) : formatDateTime(start)) : "Seç"}
          </Text>
          <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
        </Touchable>
        <ChipGroup contentPadding={0}>
          <Chip label="Tüm gün" size="sm" icon="sunny-outline" selected={allDay} onPress={() => setAllDay((v) => !v)} />
          {allDay ? null : DURATIONS.map((d) => <Chip key={d.key} label={d.label} size="sm" selected={minutes === d.key} onPress={() => setMinutes(d.key)} />)}
        </ChipGroup>
        <ErrorLine text={error} />
      </View>
      <DateSheet
        visible={pickOpen}
        onClose={() => setPickOpen(false)}
        title="Etkinlik zamanı"
        withTime={!allDay}
        value={start || undefined}
        onSelect={(value) => {
          setPickOpen(false);
          if (value) setStart(value.length === 10 ? `${value}T10:00` : value);
        }}
      />
    </BottomSheet>
  );
}

/* ═══════════════════════════ PROJE VE KİŞİ BAĞLA ═══════════════════════════ */

export function LinksSheet({
  visible,
  note,
  onClose,
  onSave,
}: {
  visible: boolean;
  note: ToolNote | null;
  onClose: () => void;
  onSave: (values: { project_id: number | null; contact_ids: number[] }) => void;
}) {
  const [projectId, setProjectId] = useState<number | null>(null);
  const [ids, setIds] = useState<number[]>([]);
  const [q, setQ] = useState("");
  const projects = useQuery({ queryKey: ["admin", "tools", "notes", "link-projects"], queryFn: () => listProjects("0"), enabled: visible, staleTime: 60_000 });
  const contacts = useQuery({ queryKey: ["admin", "tools", "notes", "link-contacts"], queryFn: () => listContacts(), enabled: visible, staleTime: 60_000 });

  useEffect(() => {
    if (!visible || !note) return;
    setProjectId(note.project_id ?? null);
    setIds((note.contact_ids ?? []).map(Number));
    setQ("");
  }, [visible, note]);

  const people: PersonalContact[] = useMemo(
    () => (contacts.data?.items ?? []).filter((c) => !q || lowerTr(`${c.name} ${c.company || ""}`).includes(lowerTr(q))).slice(0, 60),
    [contacts.data, q]
  );
  const toggle = (id: number) => setIds((list) => (list.includes(id) ? list.filter((x) => x !== id) : list.length >= 20 ? list : [...list, id]));
  const projectList: Project[] = projects.data?.items ?? [];

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Proje ve kişi bağla"
      snap="full"
      footer={
        <View style={styles.footer}>
          <Text style={[styles.hint, styles.grow]} {...textScale.dense}>
            {ids.length} kişi seçili
          </Text>
          <Button label="Kaydet" onPress={() => onSave({ project_id: projectId, contact_ids: ids })} haptic="success" />
        </View>
      }
    >
      <View style={styles.stack}>
        <SheetLabel>Proje</SheetLabel>
        {projects.isLoading ? (
          <Skeleton height={44} />
        ) : (
          <ChipGroup contentPadding={0}>
            <Chip label="Proje yok" size="sm" selected={projectId == null} onPress={() => setProjectId(null)} />
            {projectList.map((p) => (
              <Chip key={p.id} label={p.name} size="sm" icon="briefcase-outline" selected={projectId === p.id} onPress={() => setProjectId(p.id)} />
            ))}
          </ChipGroup>
        )}
        <SheetLabel>Rehberden kişiler (en çok 20)</SheetLabel>
        <Input variant="search" value={q} onChangeText={setQ} placeholder="Kişi ara" leadingIcon="search" />
        {contacts.isLoading ? <Skeleton height={52} /> : null}
        {people.map((c) => {
          const on = ids.includes(Number(c.id));
          return (
            <PickRow key={c.id} icon="person-outline" label={c.company ? `${c.name} · ${c.company}` : c.name} selected={on} onPress={() => toggle(Number(c.id))} />
          );
        })}
        {!contacts.isLoading && !people.length ? <Text style={styles.hint} {...textScale.dense}>Rehberinde eşleşen kişi yok.</Text> : null}
      </View>
    </BottomSheet>
  );
}

/* ═══════════════════════════ TOPLU İŞLEM SEÇİCİLERİ ═══════════════════════════ */

export function ColorSheet({ visible, count, onClose, onPick }: { visible: boolean; count: number; onClose: () => void; onPick: (color: string) => void }) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title={`${count} nota renk ver`} snap="content">
      <View style={styles.stack}>
        <View style={styles.colorGrid}>
          {NOTE_COLORS.map((c) => (
            <Touchable
              key={c.key || "none"}
              feedback="card"
              haptic="selection"
              onPress={() => onPick(c.key)}
              style={[styles.colorCell, c.key ? { backgroundColor: withAlpha(c.key, 0.35), borderColor: c.key } : null]}
              accessibilityRole="button"
              accessibilityLabel={c.label}
            >
              <View style={[styles.colorDot, c.key ? { backgroundColor: c.key } : styles.colorDotNone]}>
                {!c.key ? <Ionicons name="ban-outline" size={16} color={colors.textTertiary} /> : null}
              </View>
              <Text style={styles.colorLabel} {...textScale.dense}>
                {c.label}
              </Text>
            </Touchable>
          ))}
        </View>
      </View>
    </BottomSheet>
  );
}

export function TagSheet({
  visible,
  count,
  suggestions,
  onClose,
  onAdd,
}: {
  visible: boolean;
  count: number;
  suggestions: string[];
  onClose: () => void;
  onAdd: (tag: string) => void;
}) {
  const [draft, setDraft] = useState("");
  useEffect(() => {
    if (visible) setDraft("");
  }, [visible]);
  const submit = (value: string) => {
    const tag = value.trim().replace(/^#/, "");
    if (tag) onAdd(tag);
  };
  return (
    <BottomSheet visible={visible} onClose={onClose} title={`${count} nota etiket ekle`} snap="content" footer={<Button label="Etiketi ekle" icon="pricetag-outline" onPress={() => submit(draft)} disabled={!draft.trim()} fullWidth />}>
      <View style={styles.stack}>
        <Input value={draft} onChangeText={setDraft} placeholder="Etiket (ör. toplantı)" autoCapitalize="none" maxLength={30} autoFocus onSubmitEditing={() => submit(draft)} />
        {suggestions.length ? (
          <ChipGroup contentPadding={0}>
            {suggestions.slice(0, 16).map((t) => (
              <Chip key={t} label={`#${t}`} size="sm" onPress={() => submit(t)} />
            ))}
          </ChipGroup>
        ) : null}
      </View>
    </BottomSheet>
  );
}

/** Defter silme onayı için ortak metin. */
export const notebookDeleteCopy = (nb: Notebook, notebooks: Notebook[]) => ({
  title: "Defter silinsin mi?",
  message: `“${notebookPath(notebooks, nb.id) || nb.name}” defteri silinir. İçindeki notlar silinmez, bir üst düzeye taşınır.`,
});

export { leaveNote };

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  grow: { flex: 1, minWidth: 0 },
  footer: { flexDirection: "row", alignItems: "center", gap: space.md },
  label: { ...type.label, color: colors.textSecondary, marginTop: space.xs },
  hint: { ...type.caption, color: colors.textSecondary },
  error: { ...type.caption, color: colors.danger },
  nameRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  emojiInput: {
    width: 56,
    height: 46,
    textAlign: "center",
    ...type.h2,
    color: colors.textPrimary,
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface1,
  },
  pickRow: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.md,
    borderRadius: radius.xl,
    borderWidth: hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface1,
  },
  pickIcon: { width: 32, height: 32, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: APP.accentSoft },
  pickEmoji: { ...type.h3 },
  pickLabel: { ...type.label, color: colors.textPrimary, flex: 1 },
  pickTrail: { ...type.caption, color: colors.textTertiary },
  personRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.md,
    borderRadius: radius.xl,
    borderWidth: hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface1,
  },
  avatar: { width: 36, height: 36, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: APP.accentSoft },
  avatarText: { ...type.labelSm, color: APP.accent },
  roleRow: { flexDirection: "row", gap: space.xs, marginTop: space.xs },
  iconBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  segment: { flexDirection: "row", padding: space.xxs, borderRadius: radius.pill, backgroundColor: colors.surface2, gap: space.xxs },
  segmentBtn: { flex: 1, minHeight: 40, alignItems: "center", justifyContent: "center", borderRadius: radius.pill },
  segmentText: { ...type.labelSm, color: colors.textPrimary },
  versionStrip: { gap: space.sm },
  versionCard: {
    width: 180,
    gap: space.xxs,
    padding: space.md,
    borderRadius: radius.xl,
    borderWidth: hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface1,
  },
  previewBox: { gap: space.sm, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  previewTitle: { ...type.h3, color: colors.textPrimary },
  previewBody: { ...type.body, color: colors.textPrimary },
  colorGrid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  colorCell: {
    width: "23%",
    flexGrow: 1,
    minHeight: 84,
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
    borderRadius: radius.xl,
    borderWidth: hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface1,
  },
  colorDot: { width: 28, height: 28, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  colorDotNone: { backgroundColor: colors.surface3 },
  colorLabel: { ...type.caption, color: colors.textPrimary },
});
