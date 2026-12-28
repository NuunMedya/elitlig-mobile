/**
 * ÇİZİM SAYFASI — tablet kalemi (ya da parmak) ile tam ekran çizim.
 *
 * YERLEŞİM: tablette araçlar solda dikey rayda (kalem tutan el sayfanın
 * tamamını kullanır), telefonda altta iki satır. Üstte kapat, kayıt durumu,
 * geri al / yinele ve seçenekler.
 * KALEM: ilk kalem dokunuşunda parmakla çizim kapanır; avuç çizgi bırakmaz,
 * parmak sayfayı kaydırır, iki parmak yakınlaştırır. Kalemin yan düğmesi ya
 * da silgi ucu siler.
 * KAYIT: useDrawingSave (önce cihaz, sonra sunucu).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, AppState, Modal, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

import { ActionSheet, confirmAction, type SheetAction } from "@/components/admin";
import { Chip, ErrorState, Touchable, withAlpha } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { getDrawing } from "@/lib/api/admin/tools";
import { DEFAULT_PREFS, PAPERS, PEN_COLORS, loadPrefs, readDraft, savePrefs, widthsOf, type DrawPrefs, type DrawToolKind, type DrawingTarget } from "@/lib/notes/drawing";
import { lockSwipes } from "@/lib/swipeGesture";
import { useLayout } from "@/lib/useLayout";
import { colors, elevate, hairline, radius, space, textScale, type } from "@/theme";

import { shareBinaryFile } from "../../../sheets/shareFile";
import type { CanvasHandle, CanvasMessage } from "./bridge";
import { DrawingCanvas } from "./DrawingCanvas";
import { useDrawingSave } from "./useDrawingSave";

const APP = TOOL_APPS["not-defteri"];
const RAIL = 72;
const FLUSH_TIMEOUT = 800;
type IconName = keyof typeof Ionicons.glyphMap;

const TOOLS: { kind: DrawToolKind; label: string; icon: IconName | null; turn?: boolean }[] = [
  { kind: "p", label: "Kalem", icon: "pencil" },
  { kind: "m", label: "Fosforlu kalem", icon: "brush" },
  { kind: "e", label: "Silgi", icon: null },
  { kind: "l", label: "Düz çizgi", icon: "remove-outline", turn: true },
  { kind: "a", label: "Ok", icon: "arrow-forward-outline", turn: true },
  { kind: "r", label: "Dikdörtgen", icon: "square-outline" },
  { kind: "o", label: "Daire", icon: "ellipse-outline" },
  { kind: "h", label: "Sayfayı kaydır", icon: "hand-left-outline" },
];

export function DrawingModal({
  noteId,
  noteTitle,
  target,
  readOnly,
  onClose,
  onSettled,
}: {
  noteId: number;
  noteTitle: string;
  target: DrawingTarget;
  readOnly: boolean;
  onClose: (drawn: boolean) => void;
  /** Son kayıt bittiğinde (başarılı ya da değil) liste tazelensin. */
  onSettled: (saved: boolean) => void;
}) {
  const insets = useSafeAreaInsets();
  const { tablet } = useLayout();
  const canvas = useRef<CanvasHandle>(null);
  const [prefs, setPrefs] = useState<DrawPrefs>(DEFAULT_PREFS);
  const [status, setStatus] = useState({ canUndo: false, canRedo: false, empty: true });
  const [paper, setPaper] = useState(DEFAULT_PREFS.paper);
  const [ready, setReady] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [canvasKey, setCanvasKey] = useState(0);
  const [menu, setMenu] = useState(false);
  const [papers, setPapers] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState("");
  const drawn = useRef(false);
  const closing = useRef(false);
  const flushDone = useRef<(() => void) | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const say = useCallback((text: string) => {
    setNotice(text);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(""), 4500);
  }, []);
  const saver = useDrawingSave(noteId, target, say);

  useEffect(() => lockSwipes(), []);
  useEffect(
    () => () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    },
    []
  );

  /* ───────────── açılış ───────────── */
  const start = saver.start;
  useEffect(() => {
    let live = true;
    const load = async () => {
      const [saved, draft] = await Promise.all([loadPrefs(), readOnly ? null : readDraft(noteId, target)]);
      const remote = !draft && "id" in target ? await getDrawing(noteId, target.id) : null;
      if (!live) return;
      const doc = draft?.doc ?? remote?.data ?? null;
      setPrefs(saved);
      setPaper(paperOf(doc) ?? saved.paper);
      if (draft) drawn.current = true;
      start({ doc, preview: draft?.preview ?? remote?.preview ?? null, version: draft?.version ?? remote?.version ?? 0, draft: Boolean(draft) });
      setLoaded(true);
    };
    setError(null);
    load().catch((e) => live && setError(e));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const activeColor = prefs.kind === "m" ? prefs.markerColor : prefs.color;
  const activeWidth = prefs.kind === "m" ? prefs.markerWidth : prefs.width;

  useEffect(() => {
    if (!ready || !loaded) return;
    canvas.current?.send({ type: "load", doc: saver.latest(), bg: paper, readOnly });
    // Yalnız tuval hazır olunca (ya da yeniden kurulunca) yüklenir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, loaded, canvasKey]);
  useEffect(() => {
    if (ready && loaded) canvas.current?.send({ type: "tool", kind: readOnly ? "h" : prefs.kind, color: activeColor, width: widthsOf(prefs.kind)[activeWidth] ?? widthsOf(prefs.kind)[1] });
  }, [ready, loaded, canvasKey, readOnly, prefs.kind, activeColor, activeWidth]);
  useEffect(() => {
    if (ready && loaded) canvas.current?.send({ type: "finger", on: prefs.finger });
  }, [ready, loaded, canvasKey, prefs.finger]);

  const choose = useCallback((patch: Partial<DrawPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefs(next);
      return next;
    });
  }, []);

  /* ───────────── köprü ───────────── */
  const onMessage = (message: CanvasMessage) => {
    switch (message.type) {
      case "ready":
        setReady(true);
        break;
      case "state":
        setStatus({ canUndo: message.canUndo, canRedo: message.canRedo, empty: message.empty });
        break;
      case "pen":
        choose({ finger: false });
        say("Kalem algılandı. Parmakların artık yalnız sayfayı kaydırır.");
        break;
      case "doc":
        if (!readOnly) {
          if (!message.empty) drawn.current = true;
          saver.record({ doc: message.doc, preview: message.preview, empty: message.empty });
        }
        if (message.flush) flushDone.current?.();
        break;
      case "png":
        void sharePng(message.data);
        break;
    }
  };

  const flush = useCallback(
    () =>
      new Promise<void>((resolve) => {
        const timeout = setTimeout(resolve, FLUSH_TIMEOUT);
        flushDone.current = () => {
          clearTimeout(timeout);
          resolve();
        };
        canvas.current?.send({ type: "flush" });
      }),
    []
  );

  /* Uygulama arka plana geçerken bekleyen çizim gönderilir. */
  const save = saver.save;
  useEffect(() => {
    if (readOnly) return undefined;
    const sub = AppState.addEventListener("change", (next) => {
      if (next !== "active") void flush().then(save);
    });
    return () => sub.remove();
  }, [readOnly, flush, save]);

  const close = async () => {
    if (closing.current) return;
    closing.current = true;
    if (readOnly || !loaded) return onClose(drawn.current);
    await flush();
    const saving = save();
    onClose(drawn.current);
    onSettled(await saving);
  };

  const sharePng = async (data: string) => {
    try {
      const raw = globalThis.atob(data.slice(data.indexOf(",") + 1));
      const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
      await shareBinaryFile(`${noteTitle || "Çizim"}.png`, bytes, "image/png", "public.png");
    } catch (e) {
      say(errorText(e, "Görsel paylaşılamadı."));
    } finally {
      setExporting(false);
    }
  };

  const clear = async () => {
    const ok = await confirmAction({ title: "Sayfa temizlensin mi?", message: "Bütün çizgiler silinir. Sayfayı kapatmadan “Geri al” ile dönebilirsin.", confirmLabel: "Temizle", destructive: true });
    if (ok) canvas.current?.send({ type: "clear" });
  };

  const menuActions: SheetAction[] = [
    { label: "Kâğıt", icon: "document-outline", hint: PAPERS.find((p) => p.key === paper)?.label, hidden: readOnly, onPress: () => setPapers(true) },
    {
      label: prefs.finger ? "Parmakla çizimi kapat" : "Parmakla çizimi aç",
      icon: "finger-print-outline",
      hint: prefs.finger ? "Parmak yalnız sayfayı kaydırır" : "Kalemin yoksa parmağınla çizersin",
      hidden: readOnly,
      onPress: () => choose({ finger: !prefs.finger }),
    },
    { label: "Sayfayı ekrana sığdır", icon: "scan-outline", onPress: () => canvas.current?.send({ type: "fit" }) },
    {
      label: "Görsel olarak paylaş",
      icon: "share-outline",
      disabled: status.empty,
      onPress: () => {
        setExporting(true);
        canvas.current?.send({ type: "export" });
      },
    },
    { label: "Sayfayı temizle", icon: "trash-outline", danger: true, hidden: readOnly, disabled: status.empty, onPress: () => void clear() },
  ];

  const saveText = readOnly
    ? "Salt okunur"
    : saver.state === "saving"
      ? "Kaydediliyor…"
      : saver.state === "dirty"
        ? "Çiziliyor…"
        : saver.state === "saved"
          ? "Kaydedildi"
          : typeof saver.state === "object"
            ? `Cihazda saklı. ${saver.state.error}`
            : "";

  const palette = prefs.kind === "e" || prefs.kind === "h" ? null : (
    <>
      {PEN_COLORS.map((c) => {
        const on = activeColor === c.key;
        return (
          <Touchable
            key={c.key}
            feedback="chip"
            haptic="selection"
            onPress={() => choose(prefs.kind === "m" ? { markerColor: c.key } : { color: c.key })}
            style={tablet ? styles.swatchHitRail : styles.swatchHit}
            accessibilityRole="radio"
            accessibilityLabel={`${c.label} renk`}
            accessibilityState={{ selected: on }}
          >
            <View style={[styles.swatchRing, on ? { borderColor: APP.accent } : null]}>
              <View style={[styles.swatch, { backgroundColor: c.key }]} />
            </View>
          </Touchable>
        );
      })}
    </>
  );
  const widths = prefs.kind === "e" || prefs.kind === "h" ? null : (
    <>
      {widthsOf(prefs.kind).map((w, i) => {
        const on = activeWidth === i;
        return (
          <Touchable
            key={w}
            feedback="chip"
            haptic="selection"
            onPress={() => choose(prefs.kind === "m" ? { markerWidth: i } : { width: i })}
            style={[tablet ? styles.widthHitRail : styles.swatchHit, on ? styles.on : null]}
            accessibilityRole="radio"
            accessibilityLabel={`${["İnce", "Orta", "Kalın", "Çok kalın"][i]} uç`}
            accessibilityState={{ selected: on }}
          >
            <View style={[styles.stroke, { height: 2 + i * 3, backgroundColor: on ? APP.accent : colors.textSecondary }]} />
          </Touchable>
        );
      })}
    </>
  );
  const tools = TOOLS.map((t) => {
    const on = prefs.kind === t.kind;
    const tint = on ? APP.accent : colors.textPrimary;
    return (
      <Touchable
        key={t.kind}
        feedback="chip"
        haptic="selection"
        onPress={() => choose({ kind: t.kind })}
        style={[styles.tool, on ? styles.on : null]}
        accessibilityRole="radio"
        accessibilityLabel={t.label}
        accessibilityState={{ selected: on }}
      >
        {t.icon ? <Ionicons name={t.icon} size={22} color={tint} style={t.turn ? styles.turned : null} /> : <Eraser color={tint} />}
      </Touchable>
    );
  });

  return (
    <Modal visible animationType="fade" onRequestClose={() => void close()} statusBarTranslucent supportedOrientations={["portrait", "portrait-upside-down", "landscape"]}>
      <View style={[styles.root, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]}>
        <View style={styles.bar}>
          <Touchable feedback="icon" haptic="light" onPress={() => void close()} style={styles.barBtn} accessibilityRole="button" accessibilityLabel="Çizimi kaydet ve kapat">
            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
          </Touchable>
          <View style={styles.barTitle}>
            <Text style={styles.title} numberOfLines={1} {...textScale.dense}>
              {noteTitle || "Çizim"}
            </Text>
            {saveText ? (
              <Text style={[styles.state, typeof saver.state === "object" && !readOnly ? styles.stateError : null]} numberOfLines={1} accessibilityLiveRegion="polite" {...textScale.dense}>
                {saveText}
              </Text>
            ) : null}
          </View>
          {readOnly ? null : (
            <>
              <BarButton icon="arrow-undo" label="Geri al" disabled={!status.canUndo} onPress={() => canvas.current?.send({ type: "undo" })} />
              <BarButton icon="arrow-redo" label="Yinele" disabled={!status.canRedo} onPress={() => canvas.current?.send({ type: "redo" })} />
            </>
          )}
          {exporting ? (
            <View style={styles.barBtn}>
              <ActivityIndicator color={APP.accent} />
            </View>
          ) : (
            <BarButton icon="ellipsis-horizontal" label="Çizim seçenekleri" onPress={() => setMenu(true)} />
          )}
        </View>

        <View style={styles.stage}>
          {tablet && !readOnly ? (
            <ScrollView style={styles.rail} contentContainerStyle={[styles.railContent, { paddingBottom: insets.bottom + space.md }]} showsVerticalScrollIndicator={false}>
              {tools}
              {widths ? <View style={styles.railRule} /> : null}
              {widths}
              {palette ? <View style={styles.railRule} /> : null}
              {palette ? <View style={styles.railColors}>{palette}</View> : null}
            </ScrollView>
          ) : null}
          <View style={styles.canvas}>
            {error ? (
              <ErrorState error={error} onRetry={() => setAttempt((n) => n + 1)} />
            ) : (
              <DrawingCanvas
                key={canvasKey}
                ref={canvas}
                onMessage={onMessage}
                onCrash={() => {
                  setReady(false);
                  setCanvasKey((n) => n + 1);
                }}
              />
            )}
            {!error && !(ready && loaded) ? (
              <View style={styles.loading}>
                <ActivityIndicator size="large" color={APP.accent} />
              </View>
            ) : null}
            {notice ? (
              <View style={[styles.notice, elevate(2)]} pointerEvents="none" accessibilityLiveRegion="polite">
                <Text style={styles.noticeText} {...textScale.dense}>
                  {notice}
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        {!tablet && !readOnly ? (
          <View style={[styles.dock, { paddingBottom: insets.bottom + space.xs }]}>
            {palette ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dockRow}>
                {widths}
                <View style={styles.dockRule} />
                {palette}
              </ScrollView>
            ) : null}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dockRow}>
              {tools}
            </ScrollView>
          </View>
        ) : null}
      </View>

      <ActionSheet visible={menu} onClose={() => setMenu(false)} title="Çizim" actions={menuActions} />
      <ActionSheet visible={papers} onClose={() => setPapers(false)} title="Kâğıt" actions={[]}>
        <View style={styles.papers}>
          {PAPERS.map((p) => (
            <Chip
              key={p.key}
              label={p.label}
              selected={paper === p.key}
              onPress={() => {
                setPaper(p.key);
                choose({ paper: p.key });
                canvas.current?.send({ type: "bg", bg: p.key });
                setPapers(false);
              }}
            />
          ))}
        </View>
      </ActionSheet>
    </Modal>
  );
}

function paperOf(doc: string | null) {
  if (!doc) return null;
  // Belge 1,5 MB olabilir; başlık alanları vuruşlardan önce yazılır, tamamını çözmek gerekmez.
  const key = doc.slice(0, 200).match(/"bg":"(\w+)"/)?.[1];
  return PAPERS.find((p) => p.key === key)?.key ?? null;
}

function BarButton({ icon, label, disabled, onPress }: { icon: IconName; label: string; disabled?: boolean; onPress: () => void }) {
  return (
    <Touchable feedback="icon" haptic="light" disabled={disabled} onPress={onPress} style={[styles.barBtn, disabled ? styles.dim : null]} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: Boolean(disabled) }}>
      <Ionicons name={icon} size={22} color={colors.textPrimary} />
    </Touchable>
  );
}

function Eraser({ color }: { color: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      <Path d="M8.5 20H20M14.2 4.6l5.2 5.2a2 2 0 0 1 0 2.8L12 20H8.2l-3.6-3.6a2 2 0 0 1 0-2.8l8.2-9a2 2 0 0 1 1.4 0ZM9 9l6.4 6.4" stroke={color} strokeWidth={1.8} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  bar: { flexDirection: "row", alignItems: "center", gap: space.xs, minHeight: 52, paddingHorizontal: space.sm, borderBottomWidth: hairline, borderBottomColor: colors.border },
  barBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  barTitle: { flex: 1, minWidth: 0 },
  title: { ...type.h3, color: colors.textPrimary },
  state: { ...type.caption, color: colors.textTertiary },
  stateError: { color: colors.danger },
  dim: { opacity: 0.35 },
  stage: { flex: 1, flexDirection: "row" },
  rail: { width: RAIL, flexGrow: 0, borderRightWidth: hairline, borderRightColor: colors.border, backgroundColor: colors.surface1 },
  railContent: { alignItems: "center", gap: space.xxs, paddingTop: space.sm },
  railRule: { width: 40, height: hairline, backgroundColor: colors.border, marginVertical: space.s },
  railColors: { width: RAIL, flexDirection: "row", flexWrap: "wrap", justifyContent: "center" },
  canvas: { flex: 1, backgroundColor: colors.surface3, overflow: "hidden" },
  loading: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface3 },
  tool: { width: 46, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  on: { backgroundColor: APP.accentSoft },
  turned: { transform: [{ rotate: "-45deg" }] },
  swatchHit: { width: 40, height: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.md },
  swatchHitRail: { width: 34, height: 38, alignItems: "center", justifyContent: "center" },
  widthHitRail: { width: 46, height: 32, alignItems: "center", justifyContent: "center", borderRadius: radius.md },
  swatchRing: { width: 30, height: 30, borderRadius: radius.pill, borderWidth: 2, borderColor: withAlpha(colors.bg, 0), alignItems: "center", justifyContent: "center" },
  swatch: { width: 20, height: 20, borderRadius: radius.pill, borderWidth: hairline, borderColor: colors.borderStrong },
  stroke: { width: 22, borderRadius: radius.pill },
  dock: { borderTopWidth: hairline, borderTopColor: colors.border, backgroundColor: colors.surface1, paddingTop: space.xs },
  dockRow: { flexGrow: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: space.sm },
  dockRule: { width: hairline, height: 24, backgroundColor: colors.border, marginHorizontal: space.xs },
  notice: { position: "absolute", top: space.md, alignSelf: "center", maxWidth: "88%", paddingHorizontal: space.lg, paddingVertical: space.sm, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  noticeText: { ...type.labelSm, color: colors.textPrimary, textAlign: "center" },
  papers: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, paddingBottom: space.md },
});
