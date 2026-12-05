/**
 * HARF ATLAMALI LİSTE — satırlar harf başlıkları altında; sağ kenardaki harf
 * şeridine dokunarak ya da parmağı sürükleyerek o harfe atlanır (rehber
 * uygulamalarındaki gibi). Şerit yalnız listede bulunan harfleri gösterir.
 * "Hareketi azalt" açıksa atlama animasyonsuz olur.
 */

import React, { useCallback, useMemo, useRef, useState } from "react";
import { FlatList, PanResponder, StyleSheet, Text, View, type FlatListProps } from "react-native";

import { useReduceMotion } from "@/components/ui";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { colors, haptics, radius, space, textScale, type } from "@/theme";

import { ALPHABET, letterOf } from "../contactCore";

const APP = TOOL_APPS.rehber;

type Row<T> = { kind: "letter"; key: string; letter: string; count: number } | { kind: "item"; key: string; item: T };

export function LetterList<T>({
  data,
  nameOf,
  keyOf,
  renderItem,
  rail = true,
  bottomInset = 0,
  ...rest
}: {
  data: T[];
  nameOf: (item: T) => string;
  keyOf: (item: T) => string;
  renderItem: (item: T, index: number) => React.ReactElement;
  /** Harf başlıkları ve şerit (sıralama ada göre değilse kapatılır). */
  rail?: boolean;
  bottomInset?: number;
} & Omit<FlatListProps<Row<T>>, "data" | "renderItem" | "keyExtractor">) {
  const reduce = useReduceMotion();
  const listRef = useRef<FlatList<Row<T>>>(null);
  const [active, setActive] = useState<string | null>(null);
  const railHeight = useRef(0);

  const { rows, letters } = useMemo(() => {
    if (!rail) return { rows: data.map((item): Row<T> => ({ kind: "item", key: keyOf(item), item })), letters: [] as string[] };
    const groups = new Map<string, T[]>();
    for (const item of data) {
      const l = letterOf(nameOf(item));
      const list = groups.get(l);
      if (list) list.push(item);
      else groups.set(l, [item]);
    }
    const order = ALPHABET.filter((l) => groups.has(l));
    const out: Row<T>[] = [];
    for (const l of order) {
      const list = groups.get(l) ?? [];
      out.push({ kind: "letter", key: `L-${l}`, letter: l, count: list.length });
      list.forEach((item) => out.push({ kind: "item", key: keyOf(item), item }));
    }
    return { rows: out, letters: order };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, rail]);

  const jump = useCallback(
    (letter: string) => {
      const index = rows.findIndex((r) => r.kind === "letter" && r.letter === letter);
      if (index < 0) return;
      setActive((prev) => {
        if (prev !== letter) haptics.select();
        return letter;
      });
      listRef.current?.scrollToIndex({ index, animated: !reduce, viewPosition: 0 });
    },
    [rows, reduce]
  );

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (e) => at(e.nativeEvent.locationY),
        onPanResponderMove: (e) => at(e.nativeEvent.locationY),
        onPanResponderRelease: () => setTimeout(() => setActive(null), 500),
        onPanResponderTerminate: () => setActive(null),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [letters, jump]
  );
  function at(y: number) {
    if (!letters.length || railHeight.current <= 0) return;
    const i = Math.max(0, Math.min(letters.length - 1, Math.floor((y / railHeight.current) * letters.length)));
    jump(letters[i]);
  }

  return (
    <View style={styles.fill}>
      <FlatList<Row<T>>
        ref={listRef}
        {...rest}
        data={rows}
        keyExtractor={(r) => r.key}
        renderItem={({ item, index }) =>
          item.kind === "letter" ? (
            <View style={styles.letterRow} accessibilityRole="header">
              <Text style={styles.letter} {...textScale.dense}>
                {item.letter}
              </Text>
              <View style={styles.letterLine} />
              <Text style={styles.letterCount} {...textScale.badge}>
                {item.count}
              </Text>
            </View>
          ) : (
            <View style={styles.item}>{renderItem(item.item, index)}</View>
          )
        }
        onScrollToIndexFailed={(info) => {
          listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
          setTimeout(() => listRef.current?.scrollToIndex({ index: info.index, animated: !reduce }), 80);
        }}
        contentContainerStyle={[styles.content, { paddingBottom: bottomInset + space.xxl }, rest.contentContainerStyle]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      />
      {rail && letters.length > 3 ? (
        <>
          {active ? (
            <View style={styles.bubble} pointerEvents="none" accessibilityElementsHidden>
              <Text style={styles.bubbleText} {...textScale.dense}>
                {active}
              </Text>
            </View>
          ) : null}
          <View
            style={styles.rail}
            onLayout={(e) => (railHeight.current = e.nativeEvent.layout.height)}
            {...responder.panHandlers}
            accessibilityRole="adjustable"
            accessibilityLabel="Harfe atla"
            accessibilityValue={{ text: active ?? letters[0] }}
            accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
            onAccessibilityAction={(e) => {
              const i = Math.max(0, letters.indexOf(active ?? letters[0]));
              jump(letters[Math.max(0, Math.min(letters.length - 1, i + (e.nativeEvent.actionName === "increment" ? 1 : -1)))]);
            }}
          >
            {letters.map((l) => (
              <Text key={l} style={[styles.railLetter, active === l ? styles.railOn : null]} {...textScale.badge}>
                {l}
              </Text>
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.sm },
  item: { paddingRight: space.lg },
  letterRow: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingTop: space.md, paddingRight: space.lg },
  letter: { ...type.h2, color: APP.accent, minWidth: 20 },
  letterLine: { flex: 1, height: 1, backgroundColor: colors.separator },
  letterCount: { ...type.numSmStrong, color: colors.textTertiary },
  rail: { position: "absolute", right: 0, top: space.xl, bottom: space.xl, width: 28, alignItems: "center", justifyContent: "space-between", paddingVertical: space.xs },
  railLetter: { ...type.nano, color: colors.textSecondary },
  railOn: { color: APP.accent },
  bubble: { position: "absolute", right: 44, top: "40%", width: 56, height: 56, borderRadius: radius.xl, alignItems: "center", justifyContent: "center", backgroundColor: APP.accent },
  bubbleText: { ...type.display, color: APP.onAccent },
});
