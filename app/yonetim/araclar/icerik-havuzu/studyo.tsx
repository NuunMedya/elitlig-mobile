/**
 * UYGULAMA İÇİ STÜDYO — hızlı çizimi olmayan türler, projeler ve hazır
 * içerikler. Seçili il / lig ve varsa maç adresle verilir, tasarım dolu açılır;
 * "Paylaş" denince görsel köprüyle buraya gelir ve paylaşım sayfası açılır.
 *
 * Site bu kipi tanımıyorsa (eski sürüm) sayfa "hazırım" demez: süre dolunca
 * hata gösterilir ve tarayıcı yolu önerilir.
 */

import { usePreventRemove } from "@react-navigation/native";
import { File, Paths } from "expo-file-system";
import { useLocalSearchParams, useNavigation } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { AdminScreen, confirmAction } from "@/components/admin";
import { ReadyImages, type ReadyImage } from "@/components/admin/contentPool/ReadyImages";
import { StudioWebView, type StudioHandle, type StudioState } from "@/components/admin/contentPool/StudioWebView";
import { updatePoolMemory, usePoolMemory } from "@/components/admin/contentPool/usePoolMemory";
import { BottomSheet, EmptyState, useToast } from "@/components/ui";
import { markShared } from "@/lib/admin/contentPool/poolMemory";
import { studioPost } from "@/lib/admin/contentPool/posts";
import { createStudioSession } from "@/lib/admin/contentPool/studioSession";
import { closeStudioSession, openStudioSession } from "@/lib/api/admin/studioSession";
import type { ReceivedImage } from "@/lib/admin/contentPool/studioBridge";
import { studioWebUrl, templateById } from "@/lib/api/admin/contentPool";
import { openLink } from "@/lib/links";
import { useScope } from "@/providers/ScopeProvider";
import { colors, space, textScale, type } from "@/theme";

const READY_TIMEOUT_MS = 40000;
const SIZE_IDS = { post: "portrait", story: "story", square: "square" } as const;
const digits = (value: unknown) => (/^\d{1,12}$/.test(String(value ?? "")) ? String(value) : undefined);

const ERRORS: Record<Exclude<StudioState, "ready">, { title: string; body: string }> = {
  session: { title: "Oturum açılamadı", body: "Stüdyo için oturum alınamadı. Yeniden dene; sürerse uygulamadan çıkıp tekrar giriş yap." },
  left: { title: "Stüdyo kapandı", body: "Sayfa stüdyodan ayrıldı. Yeniden aç." },
  load: { title: "Stüdyo açılamadı", body: "Bağlantını kontrol edip yeniden dene." },
  crash: { title: "Stüdyo durdu", body: "Telefonun belleği doldu. Yeniden açınca kaydedilmemiş değişiklikler gelmeyebilir." },
};

export default function StudioScreen() {
  const params = useLocalSearchParams<{ sablon?: string; hazir?: string; project?: string; mac?: string; isaret?: string }>();
  const scope = useScope();
  const toast = useToast();
  const navigation = useNavigation();
  const { memory, ready: memoryReady } = usePoolMemory();
  const web = useRef<StudioHandle>(null);
  const [state, setState] = useState<StudioState | "loading">("loading");
  const [attempt, setAttempt] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [images, setImages] = useState<ReadyImage[] | null>(null);
  const [text, setText] = useState("");
  const batch = useRef<ReadyImage[]>([]);
  const [session] = useState(() => createStudioSession(openStudioSession, closeStudioSession));
  useEffect(() => () => session.end(), [session]);

  const template = params.sablon ? templateById(params.sablon) : null;
  // Adres bir kez kurulur: hafıza ya da kapsam değişince sayfa baştan yüklenmesin.
  const url = useRef<string | null>(null);
  if (!url.current && memoryReady && !scope.loading) {
    const size = SIZE_IDS[memory.format];
    url.current = studioWebUrl({
      app: 1,
      sablon: template?.id,
      hazir: digits(params.hazir),
      project: digits(params.project),
      il: digits(scope.cityId),
      lig: digits(scope.leagueId),
      mac: digits(params.mac),
      boyut: !params.project && !params.hazir && template?.sizes.includes(size) ? size : undefined,
    });
  }

  useEffect(() => {
    if (state !== "loading") return undefined;
    const timer = setTimeout(() => setState("load"), READY_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [state, attempt]);

  usePreventRemove(dirty && state === "ready", ({ data }) => {
    void confirmAction({ title: "Stüdyodan çıkılsın mı?", message: "Kaydetmediğin değişiklikler silinir.", confirmLabel: "Çık", destructive: true }).then((yes) => {
      if (yes) navigation.dispatch(data.action);
    });
  });

  const retry = () => {
    setDirty(false);
    setState("loading");
    setAttempt((n) => n + 1);
  };

  const onFile = (file: ReceivedImage) => {
    try {
      if (file.index === 0) batch.current = [];
      const name = file.count > 1 ? `${file.name}-${file.index + 1}` : file.name;
      const target = new File(Paths.cache, `${name}-${Date.now().toString(36)}.${file.ext}`);
      target.create({ overwrite: true });
      target.write(file.bytes);
      batch.current.push({ key: `${name}:${file.index}`, uri: target.uri, name, ext: file.ext, label: file.count > 1 ? `${file.index + 1}. sayfa` : template?.name ?? "Tasarım", ratio: imageRatio(file), sharedKey: params.isaret });
      if (file.index + 1 < file.count) return;
      setText(studioPost(file.meta?.name || template?.name || "", file.meta?.values ?? {}));
      setImages(batch.current);
    } catch {
      toast.show({ message: "Görsel telefona kaydedilemedi. Boş yer olduğundan emin ol.", tone: "danger" });
    }
  };

  const error = state !== "loading" && state !== "ready" ? ERRORS[state] : null;
  const title = useMemo(() => template?.name ?? (params.project ? "Proje" : "Stüdyo"), [template, params.project]);

  return (
    <AdminScreen app="icerik-havuzu" title={title} permission={["content.pool"]} scroll={false}>
      <View style={styles.root}>
        {error ? (
          <EmptyState
            icon="cloud-offline-outline"
            title={error.title}
            body={error.body}
            action={{ label: "Yeniden dene", onPress: retry }}
            secondaryAction={{ label: "Tarayıcıda aç", onPress: () => void openLink(studioWebUrl({ sablon: template?.id, hazir: digits(params.hazir), project: digits(params.project) })) }}
          />
        ) : (
          <>
            {url.current ? <StudioWebView key={attempt} ref={web} url={url.current} session={session} onState={setState} onDirty={setDirty} onFile={onFile} /> : null}
            {state === "loading" ? (
              <View style={styles.loading} accessibilityLiveRegion="polite">
                <ActivityIndicator size="large" color={colors.brand} />
                <Text style={styles.loadingText} {...textScale.dense}>
                  Stüdyo hazırlanıyor
                </Text>
              </View>
            ) : null}
          </>
        )}
      </View>
      <BottomSheet visible={images != null} onClose={() => setImages(null)} title={images && images.length > 1 ? `${images.length} görsel hazır` : "Görsel hazır"} snap="full">
        {images ? <ReadyImages images={images} text={text} onText={setText} onShared={(image) => image.sharedKey && updatePoolMemory((m) => markShared(m, image.sharedKey!))} /> : null}
      </BottomSheet>
    </AdminScreen>
  );
}

/** PNG başlığındaki en ve boy; JPEG'de gönderi oranı varsayılır. */
function imageRatio({ bytes, ext }: ReceivedImage): number {
  if (ext !== "png" || bytes.length < 24) return 0.8;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const height = view.getUint32(20);
  return height ? view.getUint32(16) / height : 0.8;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  loading: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center", gap: space.md },
  loadingText: { ...type.bodySm, color: colors.textSecondary },
});
