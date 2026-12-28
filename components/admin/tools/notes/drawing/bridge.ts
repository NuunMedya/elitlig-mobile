/** Çizim tuvali köprüsü (webviews/not-cizim.js ile aynı sözleşme). */

import type { DrawToolKind, PaperKind } from "@/lib/notes/drawing";

export type CanvasCommand =
  | { type: "load"; doc: string | null; bg: PaperKind; readOnly: boolean }
  | { type: "tool"; kind: DrawToolKind; color: string; width: number }
  | { type: "finger"; on: boolean }
  | { type: "bg"; bg: PaperKind }
  | { type: "undo" | "redo" | "clear" | "fit" | "flush" | "export" };

export type CanvasMessage =
  | { type: "ready" }
  | { type: "state"; canUndo: boolean; canRedo: boolean; empty: boolean }
  /** Kalem ilk kez değdi: parmakla çizim kendiliğinden kapandı. */
  | { type: "pen" }
  | { type: "doc"; doc: string; preview: string | null; empty: boolean; flush: boolean }
  | { type: "png"; data: string; ratio: number };

export interface CanvasHandle {
  send: (command: CanvasCommand) => void;
}
