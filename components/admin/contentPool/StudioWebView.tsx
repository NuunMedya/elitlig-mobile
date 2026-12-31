/**
 * STÜDYO PENCERESİ — web stüdyosunun uygulama içi kipi (?app=1).
 *
 * Güvenlik kuralları lib/admin/contentPool/studioBridge.ts başında yazar.
 * Buradaki karşılıkları:
 *   · Gezinme: üst çerçeve yalnız stüdyo adresinde kalır; gerisi açılmaz
 *     (tarayıcıya da gönderilmez).
 *   · Mesaj: gönderen sayfanın adresi stüdyo değilse okunmaz.
 *   · Oturum: sayfa "studio:hello" deyince, uygulamanın uzun ömürlü jetonu
 *     DEĞİL sunucudan alınan 24 saatlik web jetonu enjekte edilir. Adrese,
 *     çereze ve depoya yazılmaz; hiçbir yere kaydedilmez.
 */

import React, { forwardRef, useImperativeHandle, useMemo, useRef } from "react";
import { StyleSheet } from "react-native";
import { WebView } from "react-native-webview";

import { createReceiver, isStudioUrl, parseStudioMessage, studioCommand, type ReceivedImage } from "@/lib/admin/contentPool/studioBridge";
import type { StudioSession } from "@/lib/admin/contentPool/studioSession";
import { WEB_BASE_URL } from "@/lib/config";
import { colors } from "@/theme";

export type StudioState = "ready" | "session" | "left" | "load" | "crash";
export interface StudioHandle {
  reload: () => void;
}
export interface StudioWebViewProps {
  url: string;
  /** Ekran boyunca tek web oturumu; ekran kapanınca sonlandırılır. */
  session: StudioSession;
  onState: (state: StudioState) => void;
  onDirty: (dirty: boolean) => void;
  onFile: (file: ReceivedImage) => void;
}

const MAX_RENEWALS = 2;

export const StudioWebView = forwardRef<StudioHandle, StudioWebViewProps>(function StudioWebView({ url, session, onState, onDirty, onFile }, ref) {
  const web = useRef<WebView>(null);
  const receive = useRef(createReceiver());
  const renewals = useRef(0);
  // Sabit kaynak: her çizimde yeni nesne sayfayı baştan yükler.
  const source = useMemo(() => ({ uri: url }), [url]);
  const send = (command: Record<string, unknown>) => web.current?.injectJavaScript(studioCommand(command, WEB_BASE_URL));

  useImperativeHandle(ref, () => ({ reload: () => web.current?.reload() }));

  const giveSession = async () => {
    try {
      send({ type: "session", token: await session.token() });
    } catch {
      onState("session");
    }
  };

  return (
    <WebView
      ref={web}
      source={source}
      // Eşleşmeyen adresi kütüphane tarayıcıda açar; karar aşağıda verildiği için hepsi buraya gelir.
      originWhitelist={["*"]}
      onShouldStartLoadWithRequest={(request) => isStudioUrl(request.url, WEB_BASE_URL) || (request.isTopFrame === false && request.url === "about:blank")}
      onNavigationStateChange={(nav) => {
        // Sayfa içi yönlendirme (ör. giriş sayfası) gezinme isteği üretmez.
        if (nav.url && nav.url !== "about:blank" && !isStudioUrl(nav.url, WEB_BASE_URL)) onState("left");
      }}
      onMessage={(event) => {
        if (!isStudioUrl(event.nativeEvent.url, WEB_BASE_URL)) return;
        const message = parseStudioMessage(event.nativeEvent.data);
        if (!message) return;
        if (message.type === "studio:hello") void giveSession();
        else if (message.type === "studio:ready") onState("ready");
        else if (message.type === "studio:dirty") onDirty(message.dirty);
        else if (message.type === "studio:expired") {
          renewals.current += 1;
          session.renew();
          if (renewals.current > MAX_RENEWALS) onState("session");
          else web.current?.reload();
        } else {
          const result = receive.current(message);
          if (!result) return;
          send(result.reply);
          if (result.file) onFile(result.file);
        }
      }}
      onError={() => onState("load")}
      onHttpError={(event) => {
        if (isStudioUrl(event.nativeEvent.url, WEB_BASE_URL)) onState("load");
      }}
      onRenderProcessGone={() => onState("crash")}
      onContentProcessDidTerminate={() => onState("crash")}
      style={styles.web}
      bounces={false}
      overScrollMode="never"
      allowsLinkPreview={false}
      allowsBackForwardNavigationGestures={false}
      setSupportMultipleWindows={false}
      allowFileAccess={false}
      mixedContentMode="never"
      sharedCookiesEnabled={false}
      thirdPartyCookiesEnabled={false}
      hideKeyboardAccessoryView
      textZoom={100}
      accessibilityLabel="İçerik stüdyosu"
    />
  );
});

const styles = StyleSheet.create({ web: { flex: 1, backgroundColor: colors.bg } });
