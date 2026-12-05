/**
 * Rehber ekranlarının ortak eylem kancası: tek dokunuşla iletişim eylemleri
 * (görüşme günlüğüne yazan) + görüşme notu sayfası. Ekran `noteSheet`i bir
 * kez render eder; ContactButtons'taki "Not" ve arama sonrası "Not ekle"
 * kısayolu bu sayfayı açar.
 */

import React, { useCallback, useState } from "react";

import { CallNoteSheet } from "./CallNoteSheet";
import { useContactActions, type NoteTarget } from "../useContactActions";

export function useRehberActions() {
  const [target, setTarget] = useState<NoteTarget | null>(null);
  const onNote = useCallback((t: NoteTarget) => setTarget(t), []);
  const actions = useContactActions({ onNote });
  const noteSheet = <CallNoteSheet target={target} onClose={() => setTarget(null)} />;
  return { actions, noteSheet, openNote: onNote };
}
