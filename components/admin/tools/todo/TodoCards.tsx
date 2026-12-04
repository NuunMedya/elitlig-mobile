/**
 * YAPILACAKLAR KARTLARI — liste satırı ve pano kartı.
 *
 * LİSTE SATIRI (web TodoRows Row): solda tek dokunuşla bitirme kutusu,
 * sağda "Başla / Duraklat"; satıra dokununca ayrıntı açılır. Başkasına
 * atadığım kart salt izlenir (kutu yerine göz).
 *
 * PANO KARTI (web TodoBoard BoardCard): sürükle-bırak yerine "Taşı" menüsü
 * (ekranda ⋯): önceki/sonraki sütun, sütunda yukarı/aşağı, en üste.
 *
 * ANATOMİ (ikinci tur): kartın solunda 3 px ÖNCELİK ŞERİDİ (gecikmiş =
 * kırmızı, yüksek = altın, sürüyor = camgöbeği, diğerleri yok); bitirme
 * halkası önceliğin renginde; başlığın altında SON TARİH HAPI (ikonlu, gecikti
 * kırmızı / bugün altın / ileri nötr) ve tür/ilerleme hapları; sağ sütunda
 * ATANAN AVATARI ve Başla/Duraklat düğmesi. Bağlam (maç, oyuncu, takım)
 * ikonlu tek satır.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { memo, useEffect, useRef, useState } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";

import { SwipeRow } from "@/components/admin/tools/SwipeRow";
import { Badge, GradientBar, Touchable, useReduceMotion, withAlpha } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { initialsOf } from "@/lib/admin/format";
import { avatarTone, todoLabelHex } from "@/lib/admin/toolPalette";
import type { TodoStatus, TodoTask } from "@/lib/api/todos";
import { animateNextLayout, colors, easing, hairline, radius, space, spring, textScale, touchSlop, type } from "@/theme";

import { KIND_ICONS, SOURCES, dueOf, formatDue, isLate, personOf, progressOf } from "./boardUtils";

const APP = TOOL_APPS.gorevler;

export function PersonDot({ person, size = 20 }: { person: { id?: number; name?: string | null } | null | undefined; size?: number }) {
  if (!person) return null;
  return (
    <View style={[styles.ava, { width: size, height: size, backgroundColor: avatarTone(person) }]}>
      <Text style={styles.avaText} {...textScale.badge}>
        {initialsOf(person.name)}
      </Text>
    </View>
  );
}

export function LabelChips({ labels }: { labels: { text: string; color: string }[] }) {
  if (!labels?.length) return null;
  return (
    <View style={styles.labels}>
      {labels.map((label) => {
        const hex = todoLabelHex(label.color);
        return (
          <View key={label.text} style={[styles.label, { backgroundColor: withAlpha(hex, 0.18), borderColor: hex }]}>
            <Text style={styles.labelText} numberOfLines={1} {...textScale.badge}>
              {label.text}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

export function ProgressBar({ done, total }: { done: number; total: number }) {
  const share = total ? done / total : 0;
  return (
    <View style={styles.progressRow} accessibilityLabel={`${total} aşamadan ${done} tanesi tamam`}>
      <GradientBar value={share} height={5} gradient={done === total ? colors.tileTones.mint : undefined} style={styles.progress} />
      <Text style={styles.progressText} {...textScale.badge}>
        {done}/{total}
      </Text>
    </View>
  );
}

/** Kartın öncelik şeridi rengi (yoksa null). */
function stripeOf(task: TodoTask): string | null {
  if (task.status === "done") return null;
  if (isLate(task)) return colors.danger;
  if (task.priority === "high") return colors.warn;
  if (task.status === "in_progress") return colors.info;
  return null;
}

/** Son tarih hapının tonu: gecikti kırmızı, bugün altın, ileri nötr. */
function dueTone(task: TodoTask, iso: string): "danger" | "warn" | "neutral" {
  if (isLate(task)) return "danger";
  const d = new Date(iso);
  const n = new Date();
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate() ? "warn" : "neutral";
}

/* ═══════════════════════════ LİSTE SATIRI ═══════════════════════════ */

export const TodoRow = memo(function TodoRow({
  task,
  hidePerson,
  onOpen,
  onStatus,
  onMenu,
  onSnooze,
  selecting,
  selected,
  onToggleSelect,
  onStartSelect,
}: {
  task: TodoTask;
  hidePerson?: boolean;
  onOpen: (task: TodoTask) => void;
  onStatus: (task: TodoTask, status: TodoStatus) => void;
  /** "⋯": hızlı eylem menüsü (ertele, sabitle, sil…). */
  onMenu?: (task: TodoTask) => void;
  /** Sola kaydırınca: yarına ertele. */
  onSnooze?: (task: TodoTask) => void;
  /** Çoklu seçim açıkken satır seçim kutusuna döner. */
  selecting?: boolean;
  selected?: boolean;
  onToggleSelect?: (task: TodoTask) => void;
  /** Basılı tutunca çoklu seçim başlar. */
  onStartSelect?: (task: TodoTask) => void;
}) {
  const reduce = useReduceMotion();
  const canMove = Boolean(task.permissions?.canChangeStatus);
  const canEdit = Boolean(task.permissions?.canEdit);
  const done = task.status === "done";
  const late = isLate(task);
  const progress = progressOf(task);
  const due = dueOf(task);
  const person = hidePerson ? null : personOf(task);
  const high = task.priority === "high" && !done;
  const low = task.priority === "low" && !done;

  /* Tamamlama: halka dolar + onay işareti yaylanır, satır sağa kayarak solar, sonra durum değişir. */
  const [popped, setPopped] = useState(false);
  const pop = useRef(new Animated.Value(1)).current;
  const exit = useRef(new Animated.Value(0)).current;
  const busy = useRef(false);
  useEffect(() => {
    busy.current = false;
    setPopped(false);
    exit.setValue(0);
    pop.setValue(1);
  }, [task.status, exit, pop]);

  const complete = () => {
    if (busy.current) return;
    if (done) {
      onStatus(task, "open");
      return;
    }
    busy.current = true;
    setPopped(true);
    if (reduce) {
      onStatus(task, "done");
      return;
    }
    pop.setValue(0.6);
    Animated.spring(pop, { toValue: 1, ...spring.pop }).start();
    Animated.timing(exit, { toValue: 1, duration: 260, delay: 220, easing: easing.accelerate, useNativeDriver: true }).start(() => {
      animateNextLayout();
      onStatus(task, "done");
    });
  };

  const showDone = done || popped;
  const stripe = stripeOf(task);
  const ring = showDone ? colors.win : late ? colors.danger : high ? colors.warn : task.status === "in_progress" ? colors.info : colors.textTertiary;
  const ctx =
    task.match && task.kind !== "match_duty"
      ? { icon: "football-outline" as const, text: task.match.label }
      : task.kind === "match_duty" && task.match?.field
        ? { icon: "location-outline" as const, text: task.match.field }
        : task.player || task.team
          ? { icon: "people-outline" as const, text: [task.player?.name, task.team?.name].filter(Boolean).join(" · ") }
          : null;

  const card = (
    <View style={[styles.row, selected ? styles.rowSelected : null, showDone ? styles.rowDone : null]}>
      {stripe ? <View style={[styles.stripe, { backgroundColor: stripe }]} /> : null}
      {selecting ? (
        <View style={[styles.check, selected ? styles.checkSelected : { borderColor: colors.textTertiary }]} accessibilityElementsHidden>
          {selected ? <Ionicons name="checkmark" size={16} color={APP.onAccent} /> : null}
        </View>
      ) : canMove ? (
        <Touchable
          feedback="icon"
          haptic={done ? "light" : "success"}
          onPress={complete}
          hitSlop={touchSlop(26)}
          style={styles.checkHit}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: showDone }}
          accessibilityLabel={done ? `${task.title} yeniden aç` : `${task.title} tamamlandı`}
        >
          <Animated.View style={[styles.check, { borderColor: ring, transform: [{ scale: pop }] }, showDone ? styles.checkDone : null]}>
            {showDone ? <Ionicons name="checkmark" size={16} color={colors.onDark} /> : null}
          </Animated.View>
        </Touchable>
      ) : (
        <View style={[styles.check, styles.checkWatch]} accessibilityLabel={`${task.owner?.name} yürütüyor; sen izliyorsun`}>
          <Ionicons name={done ? "checkmark" : "eye-outline"} size={14} color={colors.textTertiary} />
        </View>
      )}

      <Touchable
        feedback="row"
        onPress={() => (selecting ? onToggleSelect?.(task) : onOpen(task))}
        onLongPress={!selecting && onStartSelect ? () => onStartSelect(task) : undefined}
        style={styles.rowMain}
        accessibilityRole="button"
        accessibilityLabel={selecting ? `${task.title} ${selected ? "seçimden çıkar" : "seç"}` : `${task.title} kartını aç`}
        accessibilityHint={!selecting && onStartSelect ? "Çoklu seçim için basılı tut" : undefined}
      >
        <View style={styles.titleRow}>
          {task.pinned ? <Ionicons name="pin" size={13} color={APP.accent} /> : null}
          <Text style={[styles.title, showDone ? styles.doneText : null]} numberOfLines={2} {...textScale.dense}>
            {task.title}
          </Text>
        </View>
        <View style={styles.meta}>
          {due ? (
            <Badge
              label={`${late ? (task.kind === "match_duty" ? "Maç saati geçti · " : "Gecikti · ") : ""}${formatDue(due)}`}
              tone={dueTone(task, due)}
              size="xs"
              icon={task.kind === "match_duty" ? "time-outline" : "calendar-outline"}
            />
          ) : null}
          {high ? <Badge label="Önemli" tone="warn" size="xs" icon="flag" /> : null}
          {low ? <Badge label="Düşük" size="xs" icon="arrow-down" /> : null}
          {task.status === "in_progress" ? <Badge label="Sürüyor" tone="info" size="xs" icon="play" /> : null}
          {task.kind !== "task" ? <Badge label={task.dutyLabel || task.kindLabel} size="xs" icon={KIND_ICONS[task.kind]} /> : null}
          {progress ? <Badge label={`${progress.done}/${progress.total}`} size="xs" icon="checkbox-outline" tone={progress.done === progress.total ? "win" : "neutral"} /> : null}
          {task.repeat ? <Ionicons name="repeat" size={14} color={colors.textTertiary} accessibilityLabel="Tekrar eden iş" /> : null}
          {task.body ? <Ionicons name="reorder-three-outline" size={14} color={colors.textTertiary} accessibilityLabel="Açıklama var" /> : null}
        </View>
        {ctx ? (
          <View style={styles.ctxRow}>
            <Ionicons name={ctx.icon} size={12} color={colors.textTertiary} />
            <Text style={styles.ctx} numberOfLines={1} {...textScale.dense}>
              {ctx.text}
            </Text>
          </View>
        ) : null}
        <LabelChips labels={task.labels} />
        {person ? (
          <Text style={styles.ctx} numberOfLines={1} {...textScale.dense}>
            {task.source === "assigned_by_me" ? `→ ${person.name} yürütüyor` : `${person.name} atadı`}
          </Text>
        ) : null}
      </Touchable>

      <View style={styles.side}>
        {person ? <PersonDot person={person} size={26} /> : null}
        {!canMove ? <Badge label={task.statusLabel} size="xs" tone={done ? "win" : task.status === "in_progress" ? "info" : "neutral"} /> : null}
        {onMenu && !selecting ? (
          <Touchable feedback="icon" haptic="light" onPress={() => onMenu(task)} hitSlop={touchSlop(32)} style={styles.more} accessibilityRole="button" accessibilityLabel={`${task.title}: hızlı eylemler`}>
            <Ionicons name="ellipsis-horizontal" size={18} color={colors.textSecondary} />
          </Touchable>
        ) : null}
      </View>
    </View>
  );

  const swipe = !selecting && !done;
  return (
    <Animated.View style={{ opacity: exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ translateX: exit.interpolate({ inputRange: [0, 1], outputRange: [0, 56] }) }] }}>
      {swipe && (canMove || (canEdit && onSnooze)) ? (
        <SwipeRow
          rounded
          right={canMove ? { label: "Tamamla", icon: "checkmark-circle", color: colors.win, onTrigger: complete } : undefined}
          left={canEdit && onSnooze ? { label: "Yarına ertele", icon: "arrow-redo", color: colors.warn, onTrigger: () => onSnooze(task) } : undefined}
        >
          {card}
        </SwipeRow>
      ) : (
        card
      )}
    </Animated.View>
  );
});

/* ═══════════════════════════ PANO KARTI ═══════════════════════════ */

export const BoardCard = memo(function BoardCard({
  task,
  onOpen,
  onMove,
}: {
  task: TodoTask;
  onOpen: (task: TodoTask) => void;
  onMove: (task: TodoTask) => void;
}) {
  const canMove = Boolean(task.permissions?.canChangeStatus);
  const progress = progressOf(task);
  const source = SOURCES[task.source] || SOURCES.own;
  const person = personOf(task);
  const late = isLate(task);
  return (
    <Touchable
      feedback="card"
      onPress={() => onOpen(task)}
      onLongPress={canMove ? () => onMove(task) : undefined}
      style={styles.card}
      accessibilityRole="button"
      accessibilityLabel={`${task.title} kartını aç`}
      accessibilityHint={canMove ? "Taşımak için basılı tut" : undefined}
    >
      {stripeOf(task) ? <View style={[styles.stripe, { backgroundColor: stripeOf(task) ?? undefined }]} /> : null}
      <View style={styles.cardTop}>
        <Badge label={source.short} tone={source.tone} size="xs" />
        <View style={styles.kind}>
          <Ionicons name={KIND_ICONS[task.kind] ?? "ellipse-outline"} size={12} color={colors.textTertiary} />
          <Text style={styles.kindText} numberOfLines={1} {...textScale.badge}>
            {task.dutyLabel || task.kindLabel}
          </Text>
        </View>
        {task.pinned ? <Ionicons name="pin" size={14} color={colors.brandAccent} /> : null}
        {canMove ? (
          <Touchable feedback="icon" onPress={() => onMove(task)} hitSlop={touchSlop(20)} accessibilityLabel="Kartı taşı">
            <Ionicons name="swap-horizontal" size={18} color={colors.textSecondary} />
          </Touchable>
        ) : null}
      </View>
      <LabelChips labels={task.labels} />
      <Text style={[styles.cardTitle, task.status === "done" ? styles.doneText : null]} numberOfLines={3} {...textScale.dense}>
        {task.title}
      </Text>
      {task.match ? (
        <Text style={styles.ctx} numberOfLines={1} {...textScale.dense}>
          {task.match.label}
          {task.match.startsAt ? ` · ${formatDue(task.match.startsAt)}` : ""}
        </Text>
      ) : null}
      <View style={styles.meta}>
        {task.dueAt && task.kind !== "match_duty" ? (
          <Badge label={formatDue(task.dueAt)} tone={late ? "danger" : "neutral"} size="xs" icon="calendar-outline" />
        ) : null}
        {task.kind === "match_duty" && late ? <Badge label="Maç saati geçti" tone="danger" size="xs" /> : null}
        {task.priority === "high" && task.kind !== "match_duty" ? <Badge label="Yüksek" tone="warn" size="xs" icon="flag" /> : null}
        {task.checklist?.length && !task.workflow ? (
          <Badge label={`${task.checklist.filter((i) => i.done).length}/${task.checklist.length}`} size="xs" icon="checkbox-outline" />
        ) : null}
        {task.body ? <Ionicons name="reorder-three-outline" size={14} color={colors.textTertiary} /> : null}
        <View style={styles.flex} />
        <PersonDot person={person} size={24} />
      </View>
      {progress && task.workflow ? <ProgressBar done={progress.done} total={progress.total} /> : null}
      {!canMove ? (
        <Text style={styles.readonly} {...textScale.dense}>
          {task.owner?.name} yürütüyor
        </Text>
      ) : null}
    </Touchable>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  ava: { borderRadius: radius.pill, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: colors.surface1 },
  avaText: { ...type.nano, color: colors.onDark },
  labels: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  label: { paddingHorizontal: space.s, paddingVertical: 1, borderRadius: radius.pill, borderWidth: hairline, maxWidth: 160 },
  labelText: { ...type.micro, color: colors.textPrimary },
  progressRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  progress: { flex: 1 },
  progressText: { ...type.numSm, color: colors.textTertiary },

  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.md,
    minHeight: 64,
    paddingVertical: space.md,
    paddingLeft: space.lg,
    paddingRight: space.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surface1,
    borderWidth: hairline,
    borderColor: colors.border,
    overflow: "hidden",
  },
  rowDone: { backgroundColor: colors.surface2 },
  rowSelected: { backgroundColor: APP.accentSoft, borderColor: APP.accent },
  checkHit: { marginTop: 1 },
  checkSelected: { backgroundColor: APP.accent, borderColor: APP.accent },
  more: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  stripe: { position: "absolute", left: 0, top: space.md, bottom: space.md, width: 3, borderTopRightRadius: radius.pill, borderBottomRightRadius: radius.pill },
  check: {
    width: 24,
    height: 24,
    borderRadius: radius.pill,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  checkDone: { backgroundColor: colors.win, borderColor: colors.win },
  checkWatch: { borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface3 },
  rowMain: { flex: 1, gap: space.s },
  titleRow: { flexDirection: "row", alignItems: "center", gap: space.xs },
  title: { flex: 1, ...type.h4, color: colors.textPrimary },
  doneText: { textDecorationLine: "line-through", color: colors.textTertiary },
  meta: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.xs },
  ctxRow: { flexDirection: "row", alignItems: "center", gap: space.xs },
  ctx: { ...type.caption, color: colors.textSecondary, flexShrink: 1 },
  side: { alignItems: "center", gap: space.sm },

  card: {
    gap: space.s,
    padding: space.md,
    paddingLeft: space.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.surface1,
    borderWidth: hairline,
    borderColor: colors.border,
    overflow: "hidden",
  },
  cardTop: { flexDirection: "row", alignItems: "center", gap: space.sm },
  kind: { flex: 1, flexDirection: "row", alignItems: "center", gap: space.xxs },
  kindText: { ...type.caption, color: colors.textTertiary },
  cardTitle: { ...type.h4, color: colors.textPrimary },
  readonly: { ...type.caption, color: colors.textTertiary },
});
