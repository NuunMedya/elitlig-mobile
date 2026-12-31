/** Tarayıcı sürümünde gömülü pencere yoktur; stüdyo yalnız telefonda uygulama içinde açılır. */

import React, { forwardRef, useImperativeHandle } from "react";

import { EmptyState } from "@/components/ui";

import type { StudioHandle, StudioWebViewProps } from "./StudioWebView";

export const StudioWebView = forwardRef<StudioHandle, StudioWebViewProps>(function StudioWebView(_props, ref) {
  useImperativeHandle(ref, () => ({ reload: () => undefined }));
  return <EmptyState icon="phone-portrait-outline" title="Stüdyo telefonda açılır" body="Bu bölüm yalnız mobil uygulamada çalışır." />;
});
