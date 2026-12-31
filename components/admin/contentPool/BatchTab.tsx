/**
 * TOPLU — bir haftanın maç sonuçları ya da maç günü görselleri tek seferde.
 * Hafta, tasarım, stil ve boylar seçilir; görseller sırayla çizilir ve tek
 * ekranda, ortak metinle paylaşılmaya hazır gelir.
 *
 * ÇİZİM: her maç, tek maç paylaşımıyla AYNI veri ve şablondan (usePoolMatchSource,
 * matchTemplates) gerçek boyda, perdenin arkasında çizilir. Logolar ve
 * fotoğraflar önce indirilir; yüklenmeden yakalanan boş arma olmasın.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Image, Modal, PixelRatio, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { poolMatchRow, usePoolMatchSource } from "@/components/admin/broadcast/PoolMatchShare";
import { matchShareData, type MatchShareSource } from "@/components/share/MatchShare";
import { makeFrame } from "@/components/share/canvas/types";
import { matchTemplates } from "@/components/share/templates/match";
import { BottomSheet, Button, Chip, ChipGroup, EmptyState, ErrorState, SectionHeader, SkeletonListRow, Touchable } from "@/components/ui";
import { fixturesPost, postDay, type PostMatch } from "@/lib/admin/contentPool/posts";
import { markShared, type PoolFormat, type PoolTheme } from "@/lib/admin/contentPool/poolMemory";
import { addDays, weekStart } from "@/lib/admin/contentPool/suggestions";
import { rangeLabel } from "@/lib/api/weeklyAwards";
import { mediaUrl } from "@/lib/format";
import { SHARE_FORMATS } from "@/lib/share/canvas";
import { captureToFile } from "@/lib/share/capture";
import { SHARE_THEMES, shareTheme } from "@/lib/share/palette";
import { shareFileName } from "@/lib/share/shareFileName";
import { colors, layout, space, textScale, type } from "@/theme";

import { matchSharedKey, toSuggestMatch } from "./poolJobs";
import { ReadyImages, type ReadyImage } from "./ReadyImages";
import { usePoolWindow } from "./TodayTab";
import { updatePoolMemory, usePoolMemory } from "./usePoolMemory";

type Mode = "result" | "match-day";
const FORMATS: { key: PoolFormat; label: string }[] = [
  { key: "post", label: "Gönderi 4:5" },
  { key: "story", label: "Hikâye 9:16" },
  { key: "square", label: "Kare 1:1" },
];
/** Tek maçlık şablonların anahtarları (components/share/templates/match). */
const DESIGNS: Record<Mode, { key: string; label: string }[]> = {
  result: [
    { key: "sade", label: "Skor" },
    { key: "kazanan", label: "Kazanan" },
    { key: "golculer", label: "Golcüler" },
    { key: "kunye", label: "Künye" },
  ],
  "match-day": [
    { key: "afis", label: "Afiş" },
    { key: "karsi", label: "Karşı karşıya" },
    { key: "geri-sayim", label: "Geri sayım" },
  ],
};

/** Metne giren maç: görselle aynı kayıttan. */
type BatchRow = PostMatch & { league: string | null };

interface BatchItem {
  id: number;
  label: string;
}

export function BatchTab() {
  const { memory } = usePoolMemory();
  const window = usePoolWindow(memory.allLeagues);
  const { scope, today } = window;
  const thisWeek = weekStart(today);
  const [mode, setMode] = useState<Mode>("result");
  const [week, setWeek] = useState(thisWeek);
  const [off, setOff] = useState<Set<number>>(new Set());
  const [formats, setFormats] = useState<PoolFormat[]>([memory.format]);
  const [designs, setDesigns] = useState<Record<Mode, string>>({ result: "sade", "match-day": "afis" });
  const [running, setRunning] = useState<BatchItem[] | null>(null);
  const [images, setImages] = useState<ReadyImage[] | null>(null);
  const [failed, setFailed] = useState(0);
  const [text, setText] = useState("");

  const list = useMemo(() => {
    const end = addDays(week, 6);
    return (window.data ?? [])
      .map(toSuggestMatch)
      .filter((m) => m.day >= week && m.day <= end && (mode === "result" ? m.state === "finished" && m.homeScore != null && m.awayScore != null : m.state === "upcoming" && m.day >= today))
      .sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time));
  }, [window.data, week, mode, today]);
  const changeMode = (next: Mode) => {
    setMode(next);
    setWeek(thisWeek);
  };
  const picked = list.filter((m) => !off.has(m.id));
  const total = picked.length * formats.length;

  const weeks = [addDays(thisWeek, -7), thisWeek, addDays(thisWeek, 7)];
  const weekName = (start: string) => (start === thisWeek ? "Bu hafta" : start < thisWeek ? "Geçen hafta" : "Gelecek hafta");
  const toggle = (id: number) =>
    setOff((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  /** Metin, görsellerin çizildiği taze kayıtlardan yazılır. */
  const postText = (rows: BatchRow[]) => {
    const leagues = new Set(rows.map((r) => r.league));
    return fixturesPost(
      rangeLabel(week, addDays(week, 6)),
      rows.map((r) => (mode === "result" ? { ...r, time: null, venue: null } : { ...r, time: postDay(r.date), venue: [String(r.time ?? "").slice(0, 5), r.venue].filter(Boolean).join(" · ") })),
      { league: leagues.size === 1 ? rows[0]?.league : null, city: scope.cityLabel },
    );
  };
  const start = () => {
    setFailed(0);
    setRunning(picked.map((m) => ({ id: m.id, label: `${m.home} – ${m.away}` })));
  };

  return (
    <>
      <ScrollView contentContainerStyle={styles.scroll}>
        <ChipGroup style={styles.chips}>
          <Chip label="Maç sonuçları" selected={mode === "result"} onPress={() => changeMode("result")} />
          <Chip label="Maç günü" selected={mode === "match-day"} onPress={() => changeMode("match-day")} />
        </ChipGroup>
        <ChipGroup style={styles.chips}>
          {weeks.filter((w) => (mode === "result" ? w <= thisWeek : w >= thisWeek)).map((w) => (
            <Chip key={w} label={weekName(w)} selected={week === w} onPress={() => setWeek(w)} />
          ))}
        </ChipGroup>
        <Text style={styles.range} {...textScale.dense}>
          {rangeLabel(week, addDays(week, 6))}
        </Text>
        <ChipGroup style={styles.chips}>
          <Chip icon="trophy-outline" label={memory.allLeagues ? `${scope.cityLabel || "İl"} · bütün ligler` : scope.leagueLabel || "Lig seç"} onPress={() => updatePoolMemory((m) => ({ ...m, allLeagues: !m.allLeagues }))} />
          {memory.allLeagues ? null : <Chip label="Ligi değiştir" onPress={() => scope.openScopeSheet("league")} />}
        </ChipGroup>

        <SectionHeader title="Boylar" inset="flush" />
        <ChipGroup style={styles.chips}>
          {FORMATS.map((f) => (
            <Chip key={f.key} label={f.label} selected={formats.includes(f.key)} onPress={() => setFormats((prev) => (prev.includes(f.key) ? (prev.length > 1 ? prev.filter((k) => k !== f.key) : prev) : [...prev, f.key]))} />
          ))}
        </ChipGroup>
        <SectionHeader title="Tasarım" inset="flush" />
        <ChipGroup style={styles.chips}>
          {DESIGNS[mode].map((d) => (
            <Chip key={d.key} label={d.label} selected={designs[mode] === d.key} onPress={() => setDesigns((prev) => ({ ...prev, [mode]: d.key }))} />
          ))}
        </ChipGroup>
        <ChipGroup style={styles.chips}>
          {SHARE_THEMES.map((t) => (
            <Chip key={t.key} label={t.label} selected={memory.theme === t.key} onPress={() => updatePoolMemory((m) => ({ ...m, theme: t.key as PoolTheme }))} />
          ))}
        </ChipGroup>

        <SectionHeader title="Maçlar" meta={list.length ? `${picked.length} / ${list.length} seçili` : undefined} inset="flush" action={list.length > 1 ? { label: picked.length ? "Hiçbiri" : "Tümü", onPress: () => setOff(picked.length ? new Set(list.map((m) => m.id)) : new Set()) } : undefined} />
        {window.isError ? (
          <ErrorState variant="inline" error={window.error} onRetry={window.refetch} />
        ) : window.isLoading || scope.loading ? (
          <View>
            <SkeletonListRow />
            <SkeletonListRow />
          </View>
        ) : list.length ? (
          <View>
            {list.map((m) => {
              const shared = Boolean(memory.shared[matchSharedKey(m.id, mode === "result")]);
              return (
                <PickRow
                  key={m.id}
                  checked={!off.has(m.id)}
                  onPress={() => toggle(m.id)}
                  title={mode === "result" ? `${m.home} ${m.homeScore} – ${m.awayScore} ${m.away}` : `${m.home} – ${m.away}`}
                  meta={[postDay(m.day), m.time.slice(0, 5), memory.allLeagues ? m.leagueName : null, shared ? "Paylaşıldı" : null].filter(Boolean).join(" · ")}
                />
              );
            })}
          </View>
        ) : (
          <EmptyState variant="inline" compact icon="football-outline" title={mode === "result" ? "Bu haftada biten maç yok" : "Bu haftada oynanacak maç yok"} body="Başka bir hafta ya da lig seç." />
        )}
      </ScrollView>
      <View style={styles.dock}>
        <Button label={total ? `${total} görsel hazırla` : "Maç seç"} icon="images-outline" size="lg" fullWidth disabled={!total || window.isLoading} onPress={start} />
      </View>

      {running ? (
        <BatchRunner
          items={running}
          formats={formats}
          design={designs[mode]}
          theme={memory.theme}
          mode={mode}
          onCancel={() => setRunning(null)}
          onDone={(done, missing, rows) => {
            setRunning(null);
            setText(postText(rows));
            setFailed(missing);
            // Modal kapanmadan yeni sayfa açılırsa iOS göstermez.
            setTimeout(() => setImages(done), 350);
          }}
        />
      ) : null}
      <BottomSheet visible={images != null} onClose={() => setImages(null)} title={images?.length ? `${images.length} görsel hazır` : "Görsel hazırlanamadı"} snap="full">
        {images?.length ? (
          <>
            {failed ? (
              <Text style={styles.warn} {...textScale.dense}>
                {failed} görsel hazırlanamadı: güncel skor alınamadı ya da maçın durumu değişti. Yeniden dene.
              </Text>
            ) : null}
            <ReadyImages images={images} text={text} onText={setText} onShared={(image) => image.sharedKey && updatePoolMemory((m) => markShared(m, image.sharedKey!))} />
          </>
        ) : (
          <EmptyState variant="inline" icon="cloud-offline-outline" title="Görseller hazırlanamadı" body="Güncel skor alınamadı ya da maçların durumu değişti. Bağlantını kontrol edip yeniden dene." />
        )}
      </BottomSheet>
    </>
  );
}

function PickRow({ checked, onPress, title, meta }: { checked: boolean; onPress: () => void; title: string; meta: string }) {
  return (
    <Touchable feedback="row" haptic="selection" onPress={onPress} style={styles.row} accessibilityRole="checkbox" accessibilityState={{ checked }} accessibilityLabel={`${title}. ${meta}`}>
      <Ionicons name={checked ? "checkbox" : "square-outline"} size={24} color={checked ? colors.brand : colors.textTertiary} />
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={2} {...textScale.dense}>
          {title}
        </Text>
        <Text style={styles.rowMeta} numberOfLines={1} {...textScale.dense}>
          {meta}
        </Text>
      </View>
    </Touchable>
  );
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Perdenin arkasında maçları tek tek çizer ve dosyaya alır. */
function BatchRunner({ items, formats, design, theme, mode, onCancel, onDone }: { items: BatchItem[]; formats: PoolFormat[]; design: string; theme: PoolTheme; mode: Mode; onCancel: () => void; onDone: (images: ReadyImage[], failed: number, rows: BatchRow[]) => void }) {
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  // Anahtara göre tekil: aynı maç ve boy iki kez üretilse de tek görsel kalır.
  const made = useRef(new Map<string, ReadyImage>());
  const rows = useRef<BatchRow[]>([]);
  const missing = useRef(0);
  const item = items[index];

  const next = (images: ReadyImage[], failed: number, row: BatchRow | null) => {
    for (const image of images) made.current.set(image.key, image);
    if (row && images.length) rows.current.push(row);
    missing.current += failed;
    if (index + 1 < items.length) setIndex(index + 1);
    // Boya göre dizilir: önce bütün gönderiler, sonra hikâyeler.
    else onDone(formats.flatMap((f) => [...made.current.values()].filter((image) => image.key.endsWith(`:${f}`))), missing.current, rows.current);
  };

  return (
    <Modal visible animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <View style={styles.root}>
        <BatchShot key={item.id} item={item} formats={formats} design={design} theme={theme} mode={mode} onDone={next} />
        <View style={[styles.cover, { paddingTop: insets.top, paddingBottom: insets.bottom + space.lg }]} accessibilityLiveRegion="polite">
          <ActivityIndicator size="large" color={colors.brand} />
          <Text style={styles.title} {...textScale.dense}>
            {index + 1} / {items.length} maç hazırlanıyor
          </Text>
          <Text style={styles.meta} numberOfLines={2} {...textScale.dense}>
            {item.label}
          </Text>
          <Button label="Vazgeç" variant="secondary" onPress={onCancel} style={styles.center} />
        </View>
      </View>
    </Modal>
  );
}

function BatchShot({ item, formats, design, theme: themeKey, mode, onDone }: { item: BatchItem; formats: PoolFormat[]; design: string; theme: PoolTheme; mode: Mode; onDone: (images: ReadyImage[], failed: number, row: BatchRow | null) => void }) {
  const { source: live, settled, error } = usePoolMatchSource(item.id);
  const shot = useRef<View>(null);
  const finish = useRef(onDone);
  finish.current = onDone;
  const [step, setStep] = useState(-1);
  const made = useRef(new Map<string, ReadyImage>());
  /* Taze veri gelince dondurulur: bütün boylar ve metin AYNI skordan çıkar. */
  const frozen = useRef<MatchShareSource | null>(null);
  if (!frozen.current && settled && live) frozen.current = live;
  const source = frozen.current;
  // Listelendiğinden beri durumu değişen maç (skor geri alındı, maç bitti) bu sete girmez.
  const unfit = source != null && (mode === "result" ? !source.finished || source.homeScore == null || source.awayScore == null : source.finished);
  const sent = useRef(false);
  const done = (images: ReadyImage[], failed: number) => {
    if (sent.current) return;
    sent.current = true;
    finish.current(images, failed, frozen.current ? poolMatchRow(frozen.current) : null);
  };
  const doneRef = useRef(done);
  doneRef.current = done;
  const theme = shareTheme(themeKey);
  const template = useMemo(() => {
    if (!source || unfit) return null;
    const templates = matchTemplates(matchShareData(source));
    // Golcüsü girilmemiş maçta "bilgi yok" yazan görsel çıkmasın: sade skora düşer.
    const wanted = design === "golculer" && !source.scorers.home.length && !source.scorers.away.length ? "sade" : design;
    return templates.find((t) => t.key === wanted) ?? templates[0] ?? null;
  }, [source, unfit, design]);

  // 1. Görseller önbelleğe alınır (en çok 6 sn; gelmeyen yer tutucuyla çizilir).
  useEffect(() => {
    if (!source || unfit) return undefined;
    let live = true;
    const uris = [source.homeLogo, source.awayLogo, ...source.bestPlayers.slice(0, 3).map((p) => p.image)].map((u) => mediaUrl(u)).filter((u): u is string => Boolean(u));
    void Promise.race([Promise.allSettled(uris.map((u) => Image.prefetch(u))), wait(6000)]).then(() => live && setStep(0));
    return () => {
      live = false;
    };
  }, [source, unfit]);

  // Güncel skor alınamadı ya da maç artık uygun değil: sıradakine geç, sonunda söylenir.
  useEffect(() => {
    if (error || unfit) doneRef.current([], formats.length);
  }, [error, unfit, formats.length]);

  // 2. Her boy çizilir, yerleşim otursun diye kısa beklenir, yakalanır.
  useEffect(() => {
    if (step < 0 || !template) return undefined;
    let live = true;
    const format = formats[step];
    void (async () => {
      await wait(450);
      if (!live) return;
      const name = shareFileName(mode === "result" ? "mac-sonucu" : "mac-gunu", item.id, item.label, format);
      try {
        const uri = await captureToFile(shot, format, name);
        const [w, h] = SHARE_FORMATS[format].px;
        if (!live) return;
        made.current.set(`${item.id}:${format}`, { key: `${item.id}:${format}`, uri, name, label: item.label, ratio: w / h, sharedKey: matchSharedKey(item.id, mode === "result") });
      } catch {
        // Eksik görsel sayısı sonunda söylenir; diğerleri sürer.
      }
      if (!live) return;
      if (step + 1 < formats.length) setStep(step + 1);
      else doneRef.current([...made.current.values()], formats.length - made.current.size);
    })();
    return () => {
      live = false;
    };
  }, [step, template, formats, item, mode]);

  if (step < 0 || !template) return null;
  const format = formats[step];
  const frame = makeFrame(format, SHARE_FORMATS[format].px[0] / PixelRatio.get(), theme);
  return (
    <View style={styles.captureHost} pointerEvents="none" importantForAccessibility="no-hide-descendants">
      <View ref={shot} collapsable={false} style={{ width: frame.W, height: frame.H, overflow: "hidden", backgroundColor: theme.bgBottom }}>
        {template.render(frame)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { marginHorizontal: -layout.screenPadding },
  scroll: { padding: layout.screenPadding, gap: space.md, paddingBottom: space.xxl },
  dock: { paddingHorizontal: layout.screenPadding, paddingVertical: space.sm, backgroundColor: colors.bg },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 60, paddingVertical: space.sm },
  rowText: { flex: 1, minWidth: 0, gap: space.xxs },
  rowTitle: { ...type.label, color: colors.textPrimary },
  rowMeta: { ...type.caption, color: colors.textTertiary },
  root: { flex: 1, backgroundColor: colors.bg },
  captureHost: { position: "absolute", left: 0, top: 0 },
  cover: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center", gap: space.md, paddingHorizontal: space.xl },
  center: { alignSelf: "center" },
  range: { ...type.caption, color: colors.textTertiary },
  title: { ...type.h3, color: colors.textPrimary },
  meta: { ...type.bodySm, color: colors.textSecondary, textAlign: "center" },
  warn: { ...type.bodySm, color: colors.warn, marginBottom: space.sm },
});
