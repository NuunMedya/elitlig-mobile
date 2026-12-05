/**
 * Çoklu seçim yardımcıları — Süreç, Kişiler, Maliyet ve Teklifler ortak kullanır.
 *
 * `useSelection`  basılı tutunca seçim açılır; dokunmak seçimi değiştirir; boşalırsa kapanır.
 * `useBulkBar`    seçim açıkken ayrıntı ekranının alt çubuğunun yerine toplu işlem
 *                 çubuğunu koyar. Eylem işlevleri en güncel hâliyle çağrılır (ref),
 *                 çubuk yalnız sayı / eylem anahtarları değişince yeniden kurulur.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";

import { TOOL_APPS } from "@/lib/admin/toolApps";
import { colors, haptics, radius } from "@/theme";

import { useProject } from "../ProjectContext";
import type { BulkBarSpec } from "./BulkBar";

const APP = TOOL_APPS.projeler;

export function useSelection<T extends number | string = number>() {
  const [sel, setSel] = useState<Set<T> | null>(null);
  const start = useCallback((id: T) => {
    haptics.medium();
    setSel(new Set([id]));
  }, []);
  const toggle = useCallback((id: T) => {
    setSel((cur) => {
      if (!cur) return cur;
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next.size ? next : null;
    });
  }, []);
  const clear = useCallback(() => setSel(null), []);
  const setAll = useCallback((ids: T[]) => setSel(ids.length ? new Set(ids) : null), []);
  return { sel, active: sel != null, has: (id: T) => Boolean(sel?.has(id)), start, toggle, clear, setAll };
}

export function useBulkBar(spec: BulkBarSpec | null) {
  const { setBulk } = useProject();
  const ref = useRef(spec);
  ref.current = spec;
  const sig = spec ? `${spec.count}|${spec.busy ? 1 : 0}|${spec.actions.map((a) => a.key).join(",")}` : "";
  useEffect(() => {
    const cur = ref.current;
    if (!cur) {
      setBulk(null);
      return;
    }
    setBulk({
      count: cur.count,
      busy: cur.busy,
      onClose: () => ref.current?.onClose(),
      onAll: () => ref.current?.onAll(),
      actions: cur.actions.map((a) => ({ ...a, onPress: () => ref.current?.actions.find((x) => x.key === a.key)?.onPress() })),
    });
  }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => setBulk(null), []); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Seçim modunda satırın solundaki işaret. */
export function SelectMark({ on }: { on: boolean }) {
  return (
    <View style={[styles.mark, on ? { backgroundColor: APP.accent, borderColor: APP.accent } : null]} accessibilityElementsHidden importantForAccessibility="no">
      {on ? <Ionicons name="checkmark" size={16} color={APP.onAccent} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { width: 26, height: 26, borderRadius: radius.pill, borderWidth: 2, borderColor: colors.textTertiary, alignItems: "center", justifyContent: "center" },
});
