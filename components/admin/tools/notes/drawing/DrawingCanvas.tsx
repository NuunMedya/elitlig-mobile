/**
 * ÇİZİM TUVALİ — `webviews/not-cizim.js` motorunu çalıştıran ince kabuk.
 *
 * Kalem türü, basınç ve ara örnekler WebView'in Pointer Events'inden gelir;
 * neden WebView olduğu motorun dosya başında yazar. Köprü sözleşmesi de orada.
 */

import React, { forwardRef, useImperativeHandle, useMemo, useRef } from "react";
import { StyleSheet } from "react-native";
import { WebView } from "react-native-webview";

import { colors } from "@/theme";

import { DRAWING_HTML } from "./canvas.generated";
import type { CanvasCommand, CanvasHandle, CanvasMessage } from "./bridge";

export const DrawingCanvas = forwardRef<CanvasHandle, { onMessage: (message: CanvasMessage) => void; onCrash: () => void }>(function DrawingCanvas({ onMessage, onCrash }, ref) {
  const web = useRef<WebView>(null);
  // Kaynak nesnesi sabit kalmalı: her render'da yeni nesne WebView'i baştan yükler.
  const source = useMemo(() => ({ html: DRAWING_HTML }), []);

  useImperativeHandle(ref, () => ({
    send: (command: CanvasCommand) => web.current?.injectJavaScript(`window.DrawCmd && window.DrawCmd(${JSON.stringify(command)});true;`),
  }));

  return (
    <WebView
      ref={web}
      source={source}
      originWhitelist={["*"]}
      onMessage={(event) => {
        try {
          onMessage(JSON.parse(event.nativeEvent.data) as CanvasMessage);
        } catch {
          // köprü dışı mesaj
        }
      }}
      // Bellek darlığında sistem WebView sürecini öldürebilir: sayfa son kayıttan yeniden kurulur.
      onRenderProcessGone={onCrash}
      onContentProcessDidTerminate={onCrash}
      style={styles.web}
      scrollEnabled={false}
      bounces={false}
      overScrollMode="never"
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
      hideKeyboardAccessoryView
      allowsLinkPreview={false}
      textInteractionEnabled={false}
      domStorageEnabled={false}
      setSupportMultipleWindows={false}
      textZoom={100}
      androidLayerType="hardware"
      accessibilityLabel="Çizim alanı"
    />
  );
});

const styles = StyleSheet.create({ web: { flex: 1, backgroundColor: colors.surface3 } });
