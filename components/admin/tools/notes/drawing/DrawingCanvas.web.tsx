/** Web önizlemesi: react-native-webview web'de çalışmaz, aynı motor iframe'de açılır. */

import React, { createElement, forwardRef, useImperativeHandle, useRef } from "react";

import { DRAWING_HTML } from "./canvas.generated";
import type { CanvasCommand, CanvasHandle, CanvasMessage } from "./bridge";

type DrawWindow = { DrawCmd?: (command: CanvasCommand) => void; onDrawMessage?: (message: CanvasMessage) => void };

export const DrawingCanvas = forwardRef<CanvasHandle, { onMessage: (message: CanvasMessage) => void; onCrash: () => void }>(function DrawingCanvas({ onMessage }, ref) {
  const frame = useRef<{ contentWindow: DrawWindow | null } | null>(null);
  const handler = useRef(onMessage);
  handler.current = onMessage;
  useImperativeHandle(ref, () => ({ send: (command: CanvasCommand) => frame.current?.contentWindow?.DrawCmd?.(command) }));
  return createElement("iframe", {
    ref: frame,
    srcDoc: DRAWING_HTML,
    title: "Çizim alanı",
    style: { flex: 1, border: 0, width: "100%", height: "100%" },
    onLoad: () => {
      const win = frame.current?.contentWindow;
      if (!win) return;
      win.onDrawMessage = (message) => handler.current(message);
      handler.current({ type: "ready" });
    },
  });
});
