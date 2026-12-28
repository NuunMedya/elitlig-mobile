/**
 * NOTUN ÇİZİMLERİ — düzenleyicideki "Çizimler" bölümü.
 *
 * Küçük resme dokunmak sayfayı açar, basılı tutmak siler. Sunucuya hiç
 * gitmemiş sayfalar (bağlantı yoktu, uygulama kapandı) "Kaydedilmedi" diye
 * durur; açılınca kaldığı yerden sürer ve yeniden gönderilir.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";

import { confirmAction } from "@/components/admin";
import { Touchable, useToast } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { deleteDrawing, listDrawingPreviews, listDrawings, toolKeys, type NoteDrawing } from "@/lib/api/admin/tools";
import { listNewDrafts, newTarget, removeDraft, type DrawingTarget } from "@/lib/notes/drawing";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { DrawingModal } from "./DrawingModal";

const APP = TOOL_APPS["not-defteri"];
const MAX_DRAWINGS = 20;

/** Kart önizlemeleri; `null` = sunucu çizimi henüz tanımıyor, özellik gizlenir. */
export const useDrawingPreviews = (enabled = true) => useQuery({ queryKey: toolKeys.noteDrawingPreviews(), queryFn: listDrawingPreviews, staleTime: 60_000, enabled });

export function NoteDrawings({
  noteId,
  noteTitle,
  readOnly,
  openNew,
  onOpenedNew,
  onHas,
}: {
  noteId: number;
  noteTitle: string;
  readOnly: boolean;
  /** Not "çizim notu" olarak açıldı: tuval hemen gelir. */
  openNew?: boolean;
  onOpenedNew?: () => void;
  /** Notta çizim var (yalnız çizim taşıyan not boş sayılmaz). */
  onHas: () => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const supported = useDrawingPreviews().data !== null;
  const [open, setOpen] = useState<DrawingTarget | null>(null);
  const [drafts, setDrafts] = useState<{ target: DrawingTarget; preview: string | null }[]>([]);
  const list = useQuery({ queryKey: toolKeys.noteDrawings(noteId), queryFn: () => listDrawings(noteId), enabled: supported });
  const items = list.data ?? [];
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const readDrafts = useCallback(() => {
    if (readOnly) return;
    void listNewDrafts(noteId)
      .then((found) => alive.current && setDrafts(found))
      .catch(() => undefined);
  }, [noteId, readOnly]);
  useEffect(readDrafts, [readDrafts]);

  useEffect(() => {
    if (!openNew || readOnly) return;
    onOpenedNew?.();
    setOpen(newTarget());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openNew]);

  const any = items.length > 0 || drafts.length > 0;
  useEffect(() => {
    if (any) onHas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [any]);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: toolKeys.noteDrawingsAll() });
    void queryClient.invalidateQueries({ queryKey: toolKeys.notesAll() });
  };

  const remove = async (target: DrawingTarget) => {
    const ok = await confirmAction({ title: "Çizim silinsin mi?", message: "Bu çizim sayfası kalıcı olarak silinir.", confirmLabel: "Sil", destructive: true });
    if (!ok) return;
    try {
      if ("id" in target) {
        await deleteDrawing(noteId, target.id);
        queryClient.setQueryData<NoteDrawing[]>(toolKeys.noteDrawings(noteId), (d) => d?.filter((x) => x.id !== target.id));
        refresh();
      }
      await removeDraft(noteId, target);
      readDrafts();
    } catch (error) {
      toast.show({ message: errorText(error, "Çizim silinemedi."), tone: "danger" });
    }
  };

  if (!supported || (readOnly && !list.isLoading && !list.isError && !items.length)) return null;
  const full = items.length + drafts.length >= MAX_DRAWINGS;

  return (
    <View style={styles.section}>
      <Text style={styles.label} {...textScale.dense}>
        Çizimler
      </Text>
      <View style={styles.grid}>
        {items.map((d, i) => (
          <Thumb key={d.id} uri={d.preview} label={`${i + 1}. çizim`} onPress={() => setOpen({ id: d.id })} onLongPress={readOnly ? undefined : () => void remove({ id: d.id })} />
        ))}
        {drafts.map((d) => (
          <Thumb key={"draft" in d.target ? d.target.draft : "d"} uri={d.preview} label="Kaydedilmemiş çizim" badge="Kaydedilmedi" onPress={() => setOpen(d.target)} onLongPress={() => void remove(d.target)} />
        ))}
        {readOnly || full ? null : (
          <Touchable feedback="card" haptic="light" onPress={() => setOpen(newTarget())} style={[styles.thumb, styles.add]} accessibilityRole="button" accessibilityLabel="Çizim ekle">
            <Ionicons name="brush-outline" size={26} color={APP.accent} />
            <Text style={styles.addText} {...textScale.dense}>
              Çizim ekle
            </Text>
          </Touchable>
        )}
      </View>
      {list.isError ? (
        <Touchable feedback="none" onPress={() => void list.refetch()} accessibilityRole="button">
          <Text style={styles.error} {...textScale.dense}>
            Çizimler yüklenemedi. Yeniden denemek için dokun.
          </Text>
        </Touchable>
      ) : any && !readOnly ? (
        <Text style={styles.hint} {...textScale.dense}>
          Silmek için çizime basılı tut.
        </Text>
      ) : null}

      {open ? (
        <DrawingModal
          key={"id" in open ? open.id : open.draft}
          noteId={noteId}
          noteTitle={noteTitle}
          target={open}
          readOnly={readOnly}
          onClose={(drawn) => {
            if (drawn) onHas();
            setOpen(null);
          }}
          onSettled={(saved) => {
            refresh();
            readDrafts();
            if (!saved) toast.show({ message: "Çizim cihazda saklandı ama sunucuya gönderilemedi. Çizimi yeniden açınca tekrar denenir.", tone: "warn" });
          }}
        />
      ) : null}
    </View>
  );
}

function Thumb({ uri, label, badge, onPress, onLongPress }: { uri: string | null; label: string; badge?: string; onPress: () => void; onLongPress?: () => void }) {
  return (
    <Touchable
      feedback="card"
      onPress={onPress}
      onLongPress={onLongPress}
      style={styles.thumb}
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge}` : label}
      accessibilityHint={onLongPress ? "Açmak için dokun, silmek için basılı tut" : "Açmak için dokun"}
    >
      {uri ? <Image source={{ uri }} style={styles.image} resizeMode="cover" /> : <Ionicons name="brush-outline" size={26} color={colors.textTertiary} />}
      {badge ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText} {...textScale.badge}>
            {badge}
          </Text>
        </View>
      ) : null}
    </Touchable>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm, marginTop: space.lg },
  label: { ...type.label, color: colors.textSecondary },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  thumb: { width: 104, height: 138, borderRadius: radius.lg, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface2, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  image: { width: "100%", height: "100%" },
  add: { gap: space.xs, borderStyle: "dashed", borderWidth: 1, borderColor: APP.accent, backgroundColor: APP.accentSoft },
  addText: { ...type.labelSm, color: APP.accent },
  badge: { position: "absolute", left: 0, right: 0, bottom: 0, paddingVertical: space.xxs, alignItems: "center", backgroundColor: colors.warn },
  badgeText: { ...type.caption, color: colors.bg },
  hint: { ...type.caption, color: colors.textTertiary },
  error: { ...type.caption, color: colors.danger },
});
