/**
 * NOT KARTI VE AKICI IZGARA — renkli not kartı (ızgara ve liste düzeni) ve iki
 * sütuna dengeli dağıtan "duvar" yerleşimi.
 *
 * Kart: renk saydam bir ton olarak zemine verilir (not renkleri VERİDİR,
 * lib/admin/toolPalette.ts). İşaretlenebilir maddeler (liste notu ya da
 * metindeki `- [ ]` satırları) karttan TEK dokunuşla işaretlenir. Basılı
 * tutmak çoklu seçimi başlatır; seçim açıkken dokunmak seçer.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { memo, useMemo } from "react";
import { Image, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { Touchable, withAlpha } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import type { Notebook, NoteDrawingPreview, ToolNote } from "@/lib/api/admin/tools";
import { colors, hairline, radius, space, textScale, touchSlop, type } from "@/theme";

import { highlight, lastEdited, notebookPath, plainText, previewOf, taskStats } from "./noteUtils";

const APP = TOOL_APPS["not-defteri"];
const DRAWING_HEIGHT = 120;
const TASK_LINE = /^(\s*)[-*+]\s+\[([ xX])\]\s?(.*)$/;

export interface TileTask {
  text: string;
  done: boolean;
  /** Metin notunda satır numarası; liste notunda madde sırası. */
  index: number;
}

/** Kartta gösterilecek görevler ve görevsiz metin. */
export function splitNote(note: ToolNote): { text: string; tasks: TileTask[]; checklist: boolean } {
  if (note.kind === "checklist" || (note.checklist?.length ?? 0) > 0) {
    return {
      text: plainText(note.body || ""),
      tasks: note.checklist.map((c, index) => ({ text: c.text, done: c.done, index })),
      checklist: true,
    };
  }
  const lines = String(note.body || "").split("\n");
  const tasks: TileTask[] = [];
  const rest: string[] = [];
  lines.forEach((line, index) => {
    const m = line.match(TASK_LINE);
    if (m) tasks.push({ text: m[3], done: m[2] !== " ", index });
    else rest.push(line);
  });
  return { text: plainText(rest.join("\n")), tasks, checklist: false };
}

function Marked({ text, query, style, lines }: { text: string; query?: string; style: object; lines?: number }) {
  const parts = useMemo(() => (query ? highlight(text, query) : null), [text, query]);
  return (
    <Text style={style} numberOfLines={lines} {...textScale.dense}>
      {parts
        ? parts.map((p, i) =>
            p.hit ? (
              <Text key={i} style={styles.mark}>
                {p.text}
              </Text>
            ) : (
              p.text
            )
          )
        : text}
    </Text>
  );
}

export interface NoteTileProps {
  note: ToolNote;
  layout: "grid" | "list";
  query?: string;
  snippet?: string | null;
  notebooks: Notebook[];
  /** Notun ilk çizim sayfası. */
  drawing?: NoteDrawingPreview;
  selecting?: boolean;
  selected?: boolean;
  onOpen: (note: ToolNote) => void;
  onSelect: (note: ToolNote) => void;
  onToggleTask: (note: ToolNote, task: TileTask, checklist: boolean) => void;
  onTogglePin?: (note: ToolNote) => void;
  onMore: (note: ToolNote) => void;
  onTag: (tag: string) => void;
}

export const NoteTile = memo(function NoteTile({
  note,
  layout,
  query,
  snippet,
  notebooks,
  drawing,
  selecting,
  selected,
  onOpen,
  onSelect,
  onToggleTask,
  onTogglePin,
  onMore,
  onTag,
}: NoteTileProps) {
  const split = useMemo(() => splitNote(note), [note]);
  const stats = useMemo(() => taskStats(note), [note]);
  const editable = note.access !== "viewer" && !note.deleted_at;
  const limit = layout === "grid" ? 4 : 3;
  const bodyText = snippet || (split.tasks.length ? split.text.replace(/\s*\n+\s*/g, " · ").replace(/\s+/g, " ") : previewOf(note, layout === "grid" ? 220 : 140));
  const empty = !note.title && !bodyText && !split.tasks.length && !drawing;
  const notebook = note.notebook_id != null ? notebooks.find((n) => Number(n.id) === Number(note.notebook_id)) : null;
  const tint = note.color ? { backgroundColor: withAlpha(note.color, 0.2), borderColor: withAlpha(note.color, 0.7) } : null;
  const shared = (note.access != null && note.access !== "owner") || (note.share_count ?? 0) > 0;
  const allDone = stats.total > 0 && stats.open === 0;
  const label = [note.title || "Başlıksız not", stats.total ? `${stats.done} / ${stats.total} görev tamam` : null, drawing ? `${drawing.count} çizim` : null, note.pinned ? "sabit" : null].filter(Boolean).join(", ");

  return (
    <Touchable
      feedback="card"
      onPress={() => (selecting ? onSelect(note) : onOpen(note))}
      onLongPress={() => (selecting ? onMore(note) : onSelect(note))}
      style={[styles.card, tint, selected ? styles.cardSelected : null]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: Boolean(selected) }}
      accessibilityHint={selecting ? "Seçmek ya da bırakmak için dokun" : "Açmak için dokun, çoklu seçim için basılı tut"}
    >
      <View style={styles.head}>
        {note.emoji ? <Text style={styles.emoji}>{note.emoji}</Text> : null}
        <View style={styles.grow}>
          <Marked text={note.title || (empty ? "Boş not" : drawing && !bodyText ? "Çizim notu" : "Başlıksız not")} query={query} style={[styles.title, note.title ? null : styles.muted]} lines={2} />
        </View>
        {selecting ? (
          <View style={[styles.check, selected ? styles.checkOn : null]}>{selected ? <Ionicons name="checkmark" size={16} color={APP.onAccent} /> : null}</View>
        ) : onTogglePin && editable && (!note.access || note.access === "owner") ? (
          <Touchable
            feedback="icon"
            haptic="light"
            onPress={() => onTogglePin(note)}
            hitSlop={touchSlop(22)}
            accessibilityLabel={note.pinned ? "Sabitlemeyi kaldır" : "Sabitle"}
            accessibilityState={{ selected: note.pinned }}
          >
            <Ionicons name={note.pinned ? "pin" : "pin-outline"} size={18} color={note.pinned ? APP.accent : colors.textTertiary} />
          </Touchable>
        ) : note.pinned ? (
          <Ionicons name="pin" size={16} color={APP.accent} />
        ) : null}
      </View>

      {drawing?.preview ? (
        <View style={[styles.drawing, layout === "list" ? styles.drawingList : null]}>
          <Image source={{ uri: drawing.preview }} style={styles.drawingImage} resizeMode="cover" />
          {drawing.count > 1 ? (
            <View style={styles.drawingCount}>
              <Text style={styles.pillText} {...textScale.badge}>
                {drawing.count} sayfa
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {bodyText ? <Marked text={bodyText} query={query} style={styles.body} lines={layout === "grid" ? 5 : 2} /> : null}

      {split.tasks.length ? (
        <View style={styles.tasks}>
          {split.tasks.slice(0, limit).map((task) => (
            <Touchable
              key={`${task.index}`}
              feedback="none"
              haptic="selection"
              disabled={!editable || selecting}
              onPress={() => onToggleTask(note, task, split.checklist)}
              hitSlop={touchSlop(44)}
              style={styles.task}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: task.done, disabled: !editable }}
              accessibilityLabel={task.text}
            >
              <Ionicons name={task.done ? "checkbox" : "square-outline"} size={18} color={task.done ? APP.accent : colors.textTertiary} />
              <Text style={[styles.taskText, task.done ? styles.done : null]} numberOfLines={1} {...textScale.dense}>
                {task.text}
              </Text>
            </Touchable>
          ))}
          {split.tasks.length > limit ? (
            <Text style={styles.meta} {...textScale.dense}>
              +{split.tasks.length - limit} madde
            </Text>
          ) : null}
        </View>
      ) : null}

      {stats.total > 0 ? (
        <View style={styles.progressRow} accessible accessibilityLabel={`${stats.total} görevden ${stats.done} tanesi tamam`}>
          <View style={styles.progress}>
            <View style={[styles.progressFill, { width: `${(stats.done / stats.total) * 100}%`, backgroundColor: allDone ? colors.win : APP.accent }]} />
          </View>
          <Text style={[styles.progressText, allDone ? { color: colors.win } : null]} {...textScale.badge}>
            {stats.done}/{stats.total}
          </Text>
        </View>
      ) : null}

      <View style={styles.foot}>
        <View style={[styles.footMeta, styles.grow]}>
          <Text style={styles.meta} numberOfLines={1} {...textScale.dense}>
            {lastEdited(note.updatedAt)}
          </Text>
          {notebook ? (
            <View style={styles.pill}>
              {notebook.emoji ? <Text style={styles.pillEmoji}>{notebook.emoji}</Text> : <Ionicons name="folder-outline" size={11} color={colors.textSecondary} />}
              <Text style={styles.pillText} numberOfLines={1} {...textScale.badge}>
                {notebookPath(notebooks, notebook.id).split(" › ").pop()}
              </Text>
            </View>
          ) : null}
          {shared ? <Ionicons name="people-outline" size={14} color={colors.textSecondary} /> : null}
          {note.tags.slice(0, layout === "grid" ? 2 : 3).map((tag) => (
            <Touchable key={tag} feedback="chip" onPress={() => onTag(tag)} disabled={selecting} hitSlop={touchSlop(32)} accessibilityLabel={`${tag} etiketine göre süz`}>
              <Text style={styles.tag} numberOfLines={1} {...textScale.badge}>
                #{tag}
              </Text>
            </Touchable>
          ))}
        </View>
        {selecting ? null : (
          <Touchable feedback="icon" onPress={() => onMore(note)} hitSlop={touchSlop(26)} accessibilityLabel="Not seçenekleri">
            <Ionicons name="ellipsis-horizontal" size={20} color={colors.textSecondary} />
          </Touchable>
        )}
      </View>
    </Touchable>
  );
});

/* ═══════════════════════════ DUVAR YERLEŞİMİ ═══════════════════════════ */

/** Kartın yaklaşık yüksekliği: sütunları dengelemek için (ölçmeden). */
function estimate(note: ToolNote, layout: "grid" | "list", drawn = false): number {
  const split = splitNote(note);
  const textLines = Math.min(layout === "grid" ? 5 : 2, Math.ceil((previewOf(note, 220).length || 0) / 26));
  return 92 + (drawn ? DRAWING_HEIGHT + space.sm : 0) + textLines * 20 + Math.min(split.tasks.length, layout === "grid" ? 4 : 3) * 30 + (note.tags.length ? 6 : 0);
}

/** `available`: liste bölmesinin genişliği (geniş tablette pencereden dardır). */
export function useColumns(available?: number): number {
  const window = useWindowDimensions();
  const width = available ?? window.width;
  return width >= 900 ? 4 : width >= 600 ? 3 : 2;
}

/** Notları sütunlara dağıtır; her sütun yüksekliği en kısa olana ekler. */
export function Masonry<T extends { note: ToolNote }>({ items, columns, drawn, render }: { items: T[]; columns: number; drawn?: (note: ToolNote) => boolean; render: (item: T, index: number) => React.ReactNode }) {
  const cols = useMemo(() => {
    const out: { item: T; index: number }[][] = Array.from({ length: columns }, () => []);
    const heights = new Array<number>(columns).fill(0);
    items.forEach((item, index) => {
      let at = 0;
      for (let i = 1; i < columns; i += 1) if (heights[i] < heights[at]) at = i;
      out[at].push({ item, index });
      heights[at] += estimate(item.note, "grid", drawn?.(item.note));
    });
    return out;
  }, [items, columns, drawn]);
  return (
    <View style={styles.masonry}>
      {cols.map((col, i) => (
        <View key={i} style={styles.column}>
          {col.map(({ item, index }) => render(item, index))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  card: {
    padding: space.md,
    gap: space.sm,
    borderRadius: radius.xl,
    backgroundColor: colors.surface1,
    borderWidth: hairline,
    borderColor: colors.border,
  },
  cardSelected: { borderWidth: 2, borderColor: APP.accent },
  head: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  emoji: { ...type.h3 },
  title: { ...type.h3, color: colors.textPrimary },
  muted: { color: colors.textSecondary },
  body: { ...type.bodySm, color: colors.textSecondary },
  mark: { backgroundColor: APP.accentSoft, color: colors.textPrimary },
  drawing: { height: DRAWING_HEIGHT, borderRadius: radius.md, overflow: "hidden", backgroundColor: colors.surface3 },
  drawingList: { height: 92 },
  drawingImage: { width: "100%", height: "100%" },
  drawingCount: { position: "absolute", right: space.xs, bottom: space.xs, paddingHorizontal: space.sm, paddingVertical: space.xxs, borderRadius: radius.pill, backgroundColor: colors.surface1 },
  check: { width: 22, height: 22, borderRadius: radius.pill, borderWidth: 2, borderColor: colors.textTertiary, alignItems: "center", justifyContent: "center" },
  checkOn: { backgroundColor: APP.accent, borderColor: APP.accent },
  tasks: { gap: space.xxs },
  task: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 28 },
  taskText: { flex: 1, ...type.bodySm, color: colors.textPrimary },
  done: { textDecorationLine: "line-through", color: colors.textTertiary },
  progressRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  progress: { flex: 1, height: 4, borderRadius: radius.pill, backgroundColor: colors.surface3, overflow: "hidden" },
  progressFill: { height: 4, borderRadius: radius.pill },
  progressText: { ...type.numSmStrong, color: colors.textTertiary },
  foot: { flexDirection: "row", alignItems: "center", gap: space.sm },
  footMeta: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: space.xs },
  meta: { ...type.caption, color: colors.textTertiary },
  pill: { flexDirection: "row", alignItems: "center", gap: space.xxs, maxWidth: 110, paddingHorizontal: space.xs, paddingVertical: space.xxs, borderRadius: radius.pill, backgroundColor: colors.surface3 },
  pillEmoji: { ...type.caption },
  pillText: { ...type.caption, color: colors.textSecondary, flexShrink: 1 },
  tag: { ...type.caption, color: APP.accent },
  masonry: { flexDirection: "row", gap: space.sm, alignItems: "flex-start" },
  column: { flex: 1, gap: space.sm },
});
