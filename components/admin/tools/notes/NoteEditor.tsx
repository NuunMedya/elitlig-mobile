/**
 * NOT DÜZENLEYİCİ — tam ekran alt sayfada tek not (web NoteEditor.js).
 *
 * YAZI: Markdown benzeri metin; biçim çubuğu (başlık, kalın, italik, yapılacak,
 * madde, numara, alıntı, kod, bağlantı, [[not bağlantısı]]), Enter ile liste
 * sürdürme ve "Yaz / Önizleme" geçişi. Önizlemede onay kutusuna dokunmak
 * metindeki işareti çevirir. Liste notunda maddeler ayrı düzenlenir.
 * KAYIT: yazarken 700 ms sonra kendiliğinden; "Bitti" bekleyeni hemen yazar. Sıra ve
 * sürüm denetimi noteSave.ts'te. Not başka yerde değiştiyse kayıt durur, kullanıcı seçer.
 * ÜST BİLGİ: simge, başlık, sabitleme; defter, etiketler, renk, proje ve kişi
 * bağlantıları, geri bağlantılar, sözcük sayısı.
 * "⋯" MENÜSÜ: sürüm geçmişi, paylaş, bağla, göreve çevir, ajandaya ekle,
 * çoğalt, Markdown / metin paylaş, arşivle, çöpe taşı, paylaşımdan ayrıl.
 * ÇİZİMLER: tablet kalemiyle çizim sayfaları (drawing/NoteDrawings.tsx).
 * İKİ KABUK: telefonda tam ekran alt sayfa; geniş tablette (`pane`) listenin
 * yanında duran bölme. Aynı bileşen örneği kalır: ekran döndürülünce yazılan
 * metin kaybolmaz.
 * Salt okunur (görüntüleyici ya da çöpteki) notta yalnız önizleme açılır.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ActionSheet, type SheetAction } from "@/components/admin";
import { BottomSheet, Button, Chip, ChipGroup, Input, Touchable, withAlpha } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { formatDateTime } from "@/lib/admin/format";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { listContacts } from "@/lib/api/admin/contacts";
import { listProjects } from "@/lib/api/admin/projects";
import type { Notebook, NoteInput, ToolNote } from "@/lib/api/admin/tools";
import { colors, hairline, radius, space, textScale, touchSlop, type } from "@/theme";

import { ChecklistEditor, NoteColorPicker, TagInput } from "../NoteParts";
import { NoteDrawings } from "./drawing/NoteDrawings";
import { NoteMarkdown } from "./NoteMarkdown";
import { NotebookPicker } from "./NoteSheets";
import type { NoteSaver } from "./noteSave";
import { useNoteSaveStatus } from "./useNoteSaver";
import {
  applyFormat,
  backlinks,
  continueList,
  insertedNewlineAt,
  lowerTr,
  notebookPath,
  taskStats,
  textStats,
  toggleTaskLine,
  type FormatKind,
} from "./noteUtils";

const APP = TOOL_APPS["not-defteri"];

export type EditorAction =
  | "versions"
  | "share"
  | "links"
  | "task"
  | "event"
  | "duplicate"
  | "markdown"
  | "copy"
  | "archive"
  | "trash"
  | "restore"
  | "destroy"
  | "leave";

interface Draft {
  /** Taslağın ait olduğu not: kayıt her zaman buna yazılır. */
  id: number;
  kind: "text" | "checklist";
  title: string;
  body: string;
  checklist: { text: string; done: boolean }[];
  tags: string[];
  color: string;
  emoji: string;
  pinned: boolean;
  notebook_id: number | null;
}

const draftOf = (note: ToolNote): Draft => ({
  id: note.id,
  kind: note.kind,
  title: note.title || "",
  body: note.body || "",
  checklist: note.checklist ?? [],
  tags: note.tags ?? [],
  color: note.color || "",
  emoji: note.emoji || "",
  pinned: note.pinned,
  notebook_id: note.notebook_id ?? null,
});

const payloadOf = (d: Draft): NoteInput => ({
  kind: d.kind,
  title: d.title,
  body: d.body,
  checklist: d.checklist,
  tags: d.tags,
  color: d.color || null,
  emoji: d.emoji || null,
  notebook_id: d.notebook_id,
  pinned: d.pinned,
});

const TOOLBAR: { kind: FormatKind; icon: keyof typeof Ionicons.glyphMap; label: string }[] = [
  { kind: "h2", icon: "text-outline", label: "Başlık" },
  { kind: "bold", icon: "text", label: "Kalın" },
  { kind: "italic", icon: "logo-closed-captioning", label: "İtalik" },
  { kind: "task", icon: "checkbox-outline", label: "Yapılacak" },
  { kind: "bullet", icon: "list-outline", label: "Madde listesi" },
  { kind: "number", icon: "reorder-four-outline", label: "Numaralı liste" },
  { kind: "quote", icon: "chatbox-outline", label: "Alıntı" },
  { kind: "code", icon: "code-slash-outline", label: "Kod" },
  { kind: "link", icon: "link-outline", label: "Bağlantı" },
];

export function NoteEditor({
  visible,
  pane = false,
  note,
  notes,
  notebooks,
  tagSuggestions,
  drawNew,
  onDrawOpened,
  onClose,
  onLeave,
  saver,
  applyRef,
  onKeepMine,
  onTakeTheirs,
  onAction,
  onOpenTitle,
  onCreateNotebook,
}: {
  visible: boolean;
  /** Geniş tablet: alt sayfa yerine ekranın sağ bölmesi. */
  pane?: boolean;
  note: ToolNote | null;
  notes: ToolNote[];
  notebooks: Notebook[];
  tagSuggestions: string[];
  /** Not çizim için açıldı: tuval hemen gelir. */
  drawNew?: boolean;
  onDrawOpened?: () => void;
  /** `empty`: not hiçbir içerik taşımıyor (yeni açılmış, boş). */
  onClose: (empty: boolean) => void;
  /** Bölmede başka nota geçildi. */
  onLeave?: (id: number, empty: boolean) => void;
  saver: NoteSaver;
  /** Açık nota karttan yapılan değişiklik düzenleyicideki metne uygulanır. */
  applyRef: React.MutableRefObject<((id: number, make: (d: ToolNote) => NoteInput | null) => boolean) | null>;
  /** Çakışma: seçimler (kopyalama ve yeni not ekranın işidir). */
  onKeepMine: (mine: ToolNote, theirs: ToolNote) => Promise<void>;
  onTakeTheirs: (mine: ToolNote, keep: "note" | "clipboard") => Promise<void>;
  onAction: (kind: EditorAction, note: ToolNote, extra?: string) => void;
  onOpenTitle: (title: string) => void;
  onCreateNotebook: () => void;
}) {
  const [draft, setDraft] = useState<Draft | null>(note ? draftOf(saver.latest(note)) : null);
  const status = useNoteSaveStatus(saver, note?.id ?? null);
  const [choosing, setChoosing] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [mode, setMode] = useState<"write" | "preview">("write");
  const [menu, setMenu] = useState(false);
  const [pickNotebook, setPickNotebook] = useState(false);
  const [pickLink, setPickLink] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [linkQuery, setLinkQuery] = useState("");
  const [forced, setForced] = useState<{ start: number; end: number } | undefined>(undefined);
  const latest = useRef<Draft | null>(draft);
  latest.current = draft;
  const sel = useRef({ start: 0, end: 0 });
  /** Yalnız çizim taşıyan not boş sayılmaz. */
  const drawnId = useRef<number | null>(null);
  const insets = useSafeAreaInsets();
  const callbacks = useRef({ onLeave, pane });
  callbacks.current = { onLeave, pane };

  const readOnly = !note || note.access === "viewer" || Boolean(note.deleted_at);
  const owner = !note?.access || note.access === "owner";

  const isEmpty = (d: Draft | null) => !d || (!d.title.trim() && !d.body.trim() && d.checklist.length === 0 && drawnId.current !== d.id);

  /** Nottan çıkılırken bekleyen yazı KENDİ notuna kaydedilir. */
  const leave = useCallback(() => {
    const value = latest.current;
    if (!value) return;
    void saver.flush(value.id);
    if (callbacks.current.pane) callbacks.current.onLeave?.(value.id, isEmpty(value));
  }, [saver]);

  /* Not değişince ya da sayfa açılınca taslak yeniden kurulur (kayıt dönüşü taslağı ezmez). */
  const noteId = visible && note ? note.id : null;
  const opened = useRef<number | null>(null);
  useEffect(() => {
    if (opened.current === noteId) {
      if (!note || noteId == null) return;
      // Başka yerde yazılan yeni metin (bekleyen yazı yoksa) ve dokunulmamış etiket, renk… alınır.
      const newer = saver.track(note);
      const unsaved = saver.unsaved(note.id);
      const fresh = draftOf(saver.latest(note));
      setDraft((prev) => {
        if (!prev || prev.id !== note.id) return prev;
        const next = newer ? fresh : { ...prev };
        for (const key of ["tags", "color", "emoji", "pinned", "notebook_id"] as const) if (!(key in unsaved)) Object.assign(next, { [key]: fresh[key] });
        return JSON.stringify(next) === JSON.stringify(prev) ? prev : next;
      });
      return;
    }
    if (opened.current != null) leave();
    opened.current = noteId;
    if (!note || noteId == null) {
      latest.current = null;
      setDraft(null);
      return;
    }
    saver.track(note);
    const next = draftOf(saver.latest(note));
    latest.current = next;
    setDraft(next);
    void saver.flush(note.id); // önceki denemede kaydedilemeyen yazı
    setMode(note.access === "viewer" || note.deleted_at ? "preview" : "write");
    sel.current = { start: next.body.length, end: next.body.length };
  }, [noteId, note, leave, saver, status]); // status: çakışma çözülünce liste zaten yeni metni taşıyor olabilir

  useEffect(
    () => () => {
      if (opened.current != null) leave();
      opened.current = null;
    },
    [leave]
  );

  const base = useRef(note);
  base.current = note;
  const change = useCallback(
    (patch: Partial<Draft>) => {
      const target = base.current;
      if (readOnly || !target || latest.current?.id !== target.id) return;
      const next = { ...latest.current, ...patch };
      latest.current = next;
      setDraft(next);
      const all = payloadOf(next);
      saver.edit(target, Object.fromEntries(Object.keys(patch).map((k) => [k, all[k as keyof NoteInput]])));
    },
    [readOnly, saver]
  );
  useEffect(() => {
    applyRef.current = (id, make) => {
      const value = latest.current;
      if (!value || value.id !== id || opened.current !== id || !base.current) return false;
      const patch = make({ ...base.current, ...payloadOf(value) } as ToolNote);
      if (patch) change(patch as Partial<Draft>);
      return true;
    };
    return () => {
      applyRef.current = null;
    };
  }, [applyRef, change]);

  const close = () => {
    if (latest.current) void saver.flush(latest.current.id);
    onClose(isEmpty(latest.current));
  };

  /** Seçim ayarı: bir kare zorlanır, sonra kullanıcıya geri bırakılır. */
  const place = (start: number, end: number) => {
    sel.current = { start, end };
    setForced({ start, end });
    setTimeout(() => setForced(undefined), 80);
  };

  const onBodyChange = (next: string) => {
    const prev = latest.current?.body ?? "";
    const at = insertedNewlineAt(prev, next);
    if (at > 0) {
      const edit = continueList(prev, at - 1);
      if (edit) {
        change({ body: edit.value });
        place(edit.start, edit.end);
        return;
      }
    }
    change({ body: next });
  };

  const format = (kind: FormatKind) => {
    if (!draft) return;
    const edit = applyFormat(draft.body, sel.current.start, sel.current.end, kind);
    change({ body: edit.value });
    place(edit.start, edit.end);
  };

  const insertLink = (title: string) => {
    if (!draft) return;
    const { start, end } = sel.current;
    const text = `[[${title}]]`;
    change({ body: draft.body.slice(0, start) + text + draft.body.slice(end) });
    place(start + text.length, start + text.length);
    setPickLink(false);
    setLinkQuery("");
  };

  const toggleKind = () => {
    if (!draft) return;
    if (draft.kind === "text") {
      const lines = draft.body
        .split("\n")
        .map((line) => line.replace(/^\s*(?:[-*•]\s*(?:\[[ xX]\]\s*)?|\d+[.)]\s+)/, "").trim())
        .filter(Boolean);
      change({ kind: "checklist", checklist: [...draft.checklist, ...lines.map((text) => ({ text, done: false }))], body: "" });
    } else {
      change({ kind: "text", body: [draft.body, ...draft.checklist.map((item) => `- [${item.done ? "x" : " "}] ${item.text}`)].filter(Boolean).join("\n"), checklist: [] });
    }
  };

  /* Proje ve kişi adları (bağlantı çipleri). */
  const hasLinks = Boolean(note?.project_id) || (note?.contact_ids?.length ?? 0) > 0;
  const projects = useQuery({ queryKey: ["admin", "tools", "notes", "link-projects"], queryFn: () => listProjects("0"), enabled: visible && hasLinks, staleTime: 60_000 });
  const contacts = useQuery({ queryKey: ["admin", "tools", "notes", "link-contacts"], queryFn: () => listContacts(), enabled: visible && hasLinks, staleTime: 60_000 });
  const project = projects.data?.items.find((p) => Number(p.id) === Number(note?.project_id));
  const linked = (note?.contact_ids ?? []).map((id) => contacts.data?.items.find((c) => Number(c.id) === Number(id))).filter(Boolean);

  const incoming = useMemo(() => (note && draft ? backlinks(notes, { id: note.id, title: draft.title }) : []), [notes, note, draft]);
  const linkChoices = useMemo(
    () =>
      notes
        .filter((n) => n.id !== note?.id && !n.deleted_at && (!linkQuery || lowerTr(n.title).includes(lowerTr(linkQuery))))
        .slice(0, 30),
    [notes, note, linkQuery]
  );

  if (!note || !draft || draft.id !== note.id) {
    return pane ? null : <BottomSheet visible={false} onClose={() => undefined}>{null}</BottomSheet>;
  }

  const current = { ...note, ...payloadOf(draft), color: draft.color || null, emoji: draft.emoji || null } as ToolNote;
  const stats = textStats({ title: draft.title, body: draft.body, checklist: draft.checklist });
  const tasks = taskStats({ body: draft.body, checklist: draft.checklist });
  const act = (kind: EditorAction, extra?: string) => {
    void saver.flush(note.id);
    setMenu(false);
    onAction(kind, current, extra);
  };

  const selectedText = draft.body.slice(sel.current.start, sel.current.end);
  const menuActions: SheetAction[] = [
    { label: "Sürüm geçmişi", icon: "time-outline", hint: "Önceki hâllere dön", onPress: () => act("versions") },
    { label: note.share_count ? `Paylaşım (${note.share_count} kişi)` : "Paylaş…", icon: "person-add-outline", hidden: !owner || Boolean(note.deleted_at), onPress: () => act("share") },
    { label: "Proje / kişi bağla…", icon: "link-outline", hidden: readOnly, onPress: () => act("links") },
    { label: "Yapılacaklar'a görev ekle", icon: "checkmark-circle-outline", hint: selectedText ? "Seçili metin göreve eklenir" : undefined, hidden: Boolean(note.deleted_at), onPress: () => act("task", selectedText) },
    { label: "Ajandaya etkinlik ekle", icon: "calendar-outline", hidden: Boolean(note.deleted_at), onPress: () => act("event") },
    { label: "Çoğalt", icon: "duplicate-outline", hidden: !owner || Boolean(note.deleted_at), onPress: () => act("duplicate") },
    { label: "Markdown olarak paylaş", icon: "share-outline", onPress: () => act("markdown") },
    { label: "Metni kopyala", icon: "copy-outline", onPress: () => act("copy") },
    { label: draft.kind === "text" ? "Listeye çevir" : "Metne çevir", icon: draft.kind === "text" ? "list-outline" : "reorder-four-outline", hidden: readOnly, onPress: () => { setMenu(false); toggleKind(); } },
    { label: note.archived ? "Arşivden çıkar" : "Arşivle", icon: note.archived ? "arrow-undo-outline" : "archive-outline", hidden: !owner || Boolean(note.deleted_at), onPress: () => act("archive") },
    { label: "Çöpe taşı", icon: "trash-outline", danger: true, hidden: !owner || Boolean(note.deleted_at), onPress: () => act("trash") },
    { label: "Paylaşımdan ayrıl", icon: "log-out-outline", danger: true, hidden: owner, onPress: () => act("leave") },
    { label: "Kalıcı sil", icon: "close-circle-outline", danger: true, hidden: !note.deleted_at, onPress: () => act("destroy") },
  ];

  const failed = status.kind === "error" || status.kind === "conflict";
  const stateText = status.kind === "saving" ? "Kaydediliyor…" : status.kind === "dirty" ? "Yazılıyor…" : status.kind === "saved" ? "Kaydedildi" : status.kind === "error" ? errorText(status.error, "Kaydedilemedi.") : "Kaydedilmedi";
  const theirs = status.kind === "conflict" ? status.theirs : null;
  const settle = async (run: () => Promise<void>) => {
    setChoosing(false);
    setResolving(true);
    try {
      await run();
    } finally {
      setResolving(false);
    }
  };
  const showPreview = readOnly || mode === "preview";
  const bodyForPreview = [draft.body, ...(draft.kind === "checklist" ? draft.checklist.map((c) => `- [${c.done ? "x" : " "}] ${c.text}`) : [])].filter(Boolean).join("\n");

  const title = note.deleted_at ? "Çöpteki not" : readOnly ? "Not (salt okunur)" : "Not";
  const footer = (
        <View style={styles.footer}>
          <Touchable feedback="icon" haptic="light" onPress={() => setMenu(true)} style={styles.footIcon} accessibilityRole="button" accessibilityLabel="Not işlemleri">
            <Ionicons name="ellipsis-horizontal-circle-outline" size={26} color={colors.textPrimary} />
          </Touchable>
          <Text style={[styles.state, failed ? styles.stateError : null]} numberOfLines={2} accessibilityLiveRegion="polite" {...textScale.dense}>
            {readOnly ? "" : stateText}
          </Text>
          {note.deleted_at ? <Button label="Geri al" icon="arrow-undo" onPress={() => act("restore")} size="md" /> : <Button label="Bitti" onPress={close} size="md" />}
        </View>
  );
  const content = (
    <>
      {note.deleted_at ? (
        <Banner icon="trash-outline" text="Bu not çöp kutusunda; 30 gün sonra kalıcı silinir." />
      ) : note.access === "viewer" ? (
        <Banner icon="eye-outline" text={`${note.owner?.name || "Not sahibi"} bu notu seninle görüntüleyici olarak paylaştı.`} />
      ) : note.access === "editor" ? (
        <Banner icon="create-outline" text={`${note.owner?.name || "Not sahibi"} ile ortak not. Düzenleyebilirsin.`} />
      ) : null}

      {theirs ? (
        <View style={styles.conflict} accessibilityRole="alert">
          <Text style={styles.conflictText} {...textScale.dense}>
            {`Bu not ${theirs.updated_by_name ? `${theirs.updated_by_name} tarafından` : "başka bir cihazda"} değiştirildi. Seçene kadar kayıt durur; yazdıkların bu cihazda.`}
          </Text>
          <View style={styles.conflictRow}>
            <Button label="Benimkini kaydet" variant="secondary" size="sm" disabled={resolving} onPress={() => void settle(() => onKeepMine(current, theirs))} />
            <Button label="Yenisini al" size="sm" disabled={resolving} onPress={() => setChoosing(true)} />
          </View>
        </View>
      ) : null}

      <View style={[styles.editor, draft.color ? { backgroundColor: withAlpha(draft.color, 0.18), borderColor: draft.color } : null]}>
        <View style={styles.top}>
          <Touchable
            feedback="icon"
            haptic="light"
            disabled={readOnly}
            onPress={() => setEmojiOpen(true)}
            style={styles.emojiBtn}
            accessibilityRole="button"
            accessibilityLabel={draft.emoji ? "Not simgesini değiştir" : "Not simgesi ekle"}
          >
            {draft.emoji ? <Text style={styles.emoji}>{draft.emoji}</Text> : <Ionicons name="happy-outline" size={22} color={colors.textTertiary} />}
          </Touchable>
          <TextInput
            value={draft.title}
            onChangeText={(title) => change({ title })}
            placeholder="Başlık"
            placeholderTextColor={colors.textTertiary}
            style={styles.title}
            maxLength={200}
            editable={!readOnly}
            accessibilityLabel="Başlık"
          />
          {owner && !note.deleted_at ? (
            <Touchable
              feedback="icon"
              haptic="light"
              onPress={() => change({ pinned: !draft.pinned })}
              hitSlop={touchSlop(44)}
              accessibilityLabel={draft.pinned ? "Sabitlemeyi kaldır" : "Sabitle"}
              accessibilityState={{ selected: draft.pinned }}
            >
              <Ionicons name={draft.pinned ? "pin" : "pin-outline"} size={22} color={draft.pinned ? APP.accent : colors.textSecondary} />
            </Touchable>
          ) : null}
        </View>

        {draft.kind === "text" && !readOnly ? (
          <View style={styles.modeRow}>
            <Chip label="Yaz" icon="create-outline" size="sm" selected={mode === "write"} onPress={() => setMode("write")} />
            <Chip label="Önizleme" icon="eye-outline" size="sm" selected={mode === "preview"} onPress={() => setMode("preview")} />
          </View>
        ) : null}

        {showPreview ? (
          <NoteMarkdown
            text={draft.kind === "checklist" ? bodyForPreview : draft.body}
            empty="Bu not boş."
            onWiki={onOpenTitle}
            onToggleTask={
              readOnly
                ? undefined
                : (line) => {
                    if (draft.kind === "checklist") {
                      const body = draft.body ? draft.body.split("\n").length : 0;
                      const index = line - body;
                      if (index >= 0 && index < draft.checklist.length) change({ checklist: draft.checklist.map((c, i) => (i === index ? { ...c, done: !c.done } : c)) });
                    } else change({ body: toggleTaskLine(draft.body, line) });
                  }
            }
          />
        ) : draft.kind === "text" ? (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={styles.toolbar}>
              {TOOLBAR.map((t) => (
                <Touchable key={t.kind} feedback="chip" onPress={() => format(t.kind)} style={styles.tool} accessibilityRole="button" accessibilityLabel={t.label}>
                  <Ionicons name={t.icon} size={20} color={colors.textPrimary} />
                </Touchable>
              ))}
              <Touchable feedback="chip" onPress={() => setPickLink(true)} style={styles.tool} accessibilityRole="button" accessibilityLabel="Başka bir nota bağlantı ekle">
                <Ionicons name="git-network-outline" size={20} color={colors.textPrimary} />
              </Touchable>
            </ScrollView>
            <TextInput
              value={draft.body}
              onChangeText={onBodyChange}
              onSelectionChange={(e) => {
                sel.current = e.nativeEvent.selection;
              }}
              selection={forced}
              placeholder="Notunuzu yazın…  Liste için “- ”, yapılacak için “- [ ] ” ile başla."
              placeholderTextColor={colors.textTertiary}
              style={styles.body}
              multiline
              textAlignVertical="top"
              accessibilityLabel="Not"
              scrollEnabled={false}
            />
          </>
        ) : (
          <ChecklistEditor items={draft.checklist} onChange={(checklist) => change({ checklist })} />
        )}
      </View>

      <NoteDrawings
        key={note.id}
        noteId={note.id}
        noteTitle={draft.title}
        readOnly={readOnly}
        openNew={drawNew}
        onOpenedNew={onDrawOpened}
        onHas={() => {
          drawnId.current = note.id;
        }}
      />

      {tasks.total > 0 ? (
        <Text style={styles.meta} {...textScale.dense}>
          {tasks.done}/{tasks.total} görev tamam
        </Text>
      ) : null}

      <View style={styles.section}>
        <Text style={styles.label} {...textScale.dense}>
          Defter
        </Text>
        <Touchable
          feedback="card"
          haptic="selection"
          disabled={readOnly}
          onPress={() => setPickNotebook(true)}
          style={styles.row}
          accessibilityRole="button"
          accessibilityLabel={`Defter: ${notebookPath(notebooks, draft.notebook_id) || "yok"}`}
        >
          <Ionicons name="folder-outline" size={18} color={APP.accent} />
          <Text style={styles.rowText} numberOfLines={1} {...textScale.dense}>
            {notebookPath(notebooks, draft.notebook_id) || "Defter yok"}
          </Text>
          {readOnly ? null : <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />}
        </Touchable>
      </View>

      <View style={styles.section}>
        <Text style={styles.label} {...textScale.dense}>
          Etiketler
        </Text>
        {readOnly ? (
          <ChipGroup contentPadding={0}>
            {draft.tags.map((t) => (
              <Chip key={t} label={`#${t}`} size="sm" />
            ))}
          </ChipGroup>
        ) : (
          <TagInput tags={draft.tags} onChange={(tags) => change({ tags })} suggestions={tagSuggestions} />
        )}
      </View>

      {readOnly ? null : (
        <View style={styles.section}>
          <Text style={styles.label} {...textScale.dense}>
            Renk
          </Text>
          <NoteColorPicker value={draft.color} onChange={(color) => change({ color })} />
        </View>
      )}

      {hasLinks || !readOnly ? (
        <View style={styles.section}>
          <Text style={styles.label} {...textScale.dense}>
            Bağlantılar
          </Text>
          <ChipGroup contentPadding={0}>
            {project ? <Chip label={project.name} icon="briefcase-outline" size="sm" selected /> : null}
            {linked.map((c) => (c ? <Chip key={c.id} label={c.name} icon="person-outline" size="sm" selected /> : null))}
            {!readOnly ? <Chip label={hasLinks ? "Değiştir" : "Proje / kişi bağla"} icon="link-outline" size="sm" onPress={() => act("links")} /> : null}
          </ChipGroup>
        </View>
      ) : null}

      {incoming.length ? (
        <View style={styles.section}>
          <Text style={styles.label} {...textScale.dense}>
            Bu nota bağlantı verenler
          </Text>
          {incoming.map((b) => (
            <Touchable key={b.note.id} feedback="row" onPress={() => onOpenTitle(b.note.title || "")} style={styles.row} accessibilityRole="button" accessibilityLabel={`${b.note.title || "Başlıksız not"} notunu aç`}>
              <Ionicons name="arrow-undo-outline" size={16} color={APP.accent} />
              <View style={styles.grow}>
                <Text style={styles.rowText} numberOfLines={1} {...textScale.dense}>
                  {b.note.title || "Başlıksız not"}
                </Text>
                <Text style={styles.meta} numberOfLines={1} {...textScale.dense}>
                  {b.line}
                </Text>
              </View>
            </Touchable>
          ))}
        </View>
      ) : null}

      <Text style={styles.meta} {...textScale.dense}>
        {stats.words} sözcük · ~{stats.minutes} dk okuma · Son düzenleme: {formatDateTime(note.updatedAt)}
      </Text>

      <ActionSheet
        visible={choosing && theirs != null}
        onClose={() => setChoosing(false)}
        title="Senin yazdıkların ne olsun?"
        actions={[
          { label: "Yeni nota al", icon: "document-text-outline", hint: "İki metin de kalır", onPress: () => void settle(() => onTakeTheirs(current, "note")) },
          { label: "Panoya kopyala", icon: "copy-outline", hint: "Not, diğer cihazdaki hâline döner", onPress: () => void settle(() => onTakeTheirs(current, "clipboard")) },
        ]}
      />
      <ActionSheet visible={menu} onClose={() => setMenu(false)} title={draft.title || "Not"} actions={menuActions} />

      <NotebookPicker
        visible={pickNotebook}
        notebooks={notebooks}
        value={draft.notebook_id}
        onClose={() => setPickNotebook(false)}
        onPick={(id) => {
          change({ notebook_id: id });
          setPickNotebook(false);
        }}
        onCreate={() => {
          setPickNotebook(false);
          onCreateNotebook();
        }}
      />

      <BottomSheet visible={pickLink} onClose={() => setPickLink(false)} title="Nota bağlantı ekle" snap="half">
        <View style={styles.pickStack}>
          <Input variant="search" value={linkQuery} onChangeText={setLinkQuery} placeholder="Not ara" leadingIcon="search" />
          {linkChoices.map((n) => (
            <Touchable key={n.id} feedback="row" haptic="selection" onPress={() => insertLink(n.title || "Başlıksız not")} style={styles.row} accessibilityRole="button">
              <Ionicons name="document-text-outline" size={18} color={APP.accent} />
              <Text style={styles.rowText} numberOfLines={1} {...textScale.dense}>
                {n.title || "Başlıksız not"}
              </Text>
            </Touchable>
          ))}
          {linkQuery.trim() ? (
            <Button label={`“${linkQuery.trim()}” için yeni bağlantı`} icon="add" variant="secondary" size="md" onPress={() => insertLink(linkQuery.trim())} />
          ) : null}
        </View>
      </BottomSheet>

      <BottomSheet
        visible={emojiOpen}
        onClose={() => setEmojiOpen(false)}
        title="Not simgesi"
        snap="content"
        footer={
          <View style={styles.footer}>
            {draft.emoji ? <Button label="Kaldır" variant="secondary" onPress={() => { change({ emoji: "" }); setEmojiOpen(false); }} /> : null}
            <View style={styles.grow} />
            <Button label="Tamam" onPress={() => setEmojiOpen(false)} />
          </View>
        }
      >
        <View style={styles.pickStack}>
          <Text style={styles.meta} {...textScale.dense}>
            Klavyenin emoji bölümünden bir simge seç; kartta ve başlıkta görünür.
          </Text>
          <TextInput
            value={draft.emoji}
            onChangeText={(text) => change({ emoji: Array.from(text).slice(-1).join("") })}
            style={styles.emojiField}
            placeholder="Simge"
            placeholderTextColor={colors.textTertiary}
            maxLength={8}
            autoFocus
            accessibilityLabel="Simge"
          />
        </View>
      </BottomSheet>
    </>
  );

  if (pane) {
    return (
      <View style={styles.pane}>
        <ScrollView key={note.id} style={styles.grow} contentContainerStyle={[styles.paneContent, { paddingTop: insets.top + space.lg }]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          {content}
        </ScrollView>
        <View style={[styles.paneFooter, { paddingBottom: insets.bottom + space.sm }]}>{footer}</View>
      </View>
    );
  }
  return (
    <BottomSheet visible={visible} onClose={close} title={title} snap="full" footer={footer}>
      {content}
    </BottomSheet>
  );
}

function Banner({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={styles.banner}>
      <Ionicons name={icon} size={16} color={APP.accent} />
      <Text style={styles.bannerText} {...textScale.dense}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  pane: { flex: 1, minWidth: 0, backgroundColor: colors.bg, borderLeftWidth: hairline, borderLeftColor: colors.border },
  paneContent: { width: "100%", maxWidth: 860, alignSelf: "center", paddingHorizontal: space.xl, paddingBottom: space.xxxl },
  paneFooter: { paddingHorizontal: space.xl, paddingTop: space.sm, borderTopWidth: hairline, borderTopColor: colors.border, backgroundColor: colors.surface1 },
  footer: { flexDirection: "row", alignItems: "center", gap: space.md },
  footIcon: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  state: { flex: 1, ...type.caption, color: colors.textTertiary, textAlign: "right" },
  stateError: { color: colors.danger },
  banner: { flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.md, marginBottom: space.md, borderRadius: radius.lg, backgroundColor: APP.accentSoft },
  conflict: { gap: space.sm, padding: space.md, marginBottom: space.md, borderRadius: radius.lg, backgroundColor: colors.warnDim },
  conflictText: { ...type.bodySm, color: colors.textPrimary },
  conflictRow: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  bannerText: { ...type.caption, color: colors.textPrimary, flex: 1 },
  editor: { padding: space.md, gap: space.sm, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  top: { flexDirection: "row", alignItems: "center", gap: space.sm },
  emojiBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.lg, backgroundColor: colors.surface2 },
  emoji: { ...type.h2 },
  title: { flex: 1, ...type.h2, color: colors.textPrimary, paddingVertical: space.xs },
  modeRow: { flexDirection: "row", gap: space.xs },
  toolbar: { gap: space.xs, paddingVertical: space.xs },
  tool: { width: 44, height: 44, borderRadius: radius.lg, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  body: { ...type.bodyLg, color: colors.textPrimary, minHeight: 220 },
  section: { gap: space.sm, marginTop: space.lg },
  label: { ...type.label, color: colors.textSecondary },
  row: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.md, borderRadius: radius.lg, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  rowText: { ...type.label, color: colors.textPrimary, flex: 1 },
  meta: { ...type.caption, color: colors.textTertiary, marginTop: space.sm },
  pickStack: { gap: space.sm },
  emojiField: { ...type.h1, textAlign: "center", color: colors.textPrimary, minHeight: 64, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
});
