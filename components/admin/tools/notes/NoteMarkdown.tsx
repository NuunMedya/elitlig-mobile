/**
 * NOT ÖNİZLEMESİ — Markdown benzeri metni okunur biçimde çizer (web MarkdownView).
 *
 * Başlık, kalın / italik / üstü çizili, ==vurgu==, kod, alıntı, bilgi kutusu
 * (> [!info]), açılır bölüm (> [+]), madde / numaralı / onay
 * kutulu liste, tablo, ayraç, bağlantı ve [[not bağlantısı]]. Onay kutusuna
 * dokunmak metindeki `[ ]` işaretini çevirir (`onToggleTask`); [[bağlantı]]
 * dokunuşu ilgili notu açar (yoksa oluşturur).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useMemo, useState } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";

import { Touchable } from "@/components/ui";
import { withAlpha } from "@/components/ui/Badge";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { todoLabelHex } from "@/lib/admin/toolPalette";
import { colors, fonts, hairline, radius, space, textScale, touchSlop, type } from "@/theme";

import { parseBlocks, type Block, type CalloutTone, type Inline, type MarkColor } from "./noteUtils";

const APP = TOOL_APPS["not-defteri"];

function Inlines({ tokens, onWiki }: { tokens: Inline[]; onWiki?: (title: string) => void }) {
  return (
    <>
      {tokens.map((t, i) => {
        if (t.type === "text") return t.text;
        if (t.type === "code")
          return (
            <Text key={i} style={styles.inlineCode}>
              {t.text}
            </Text>
          );
        if (t.type === "wiki")
          return (
            <Text key={i} style={styles.link} onPress={onWiki ? () => onWiki(t.title) : undefined} accessibilityRole="link">
              {t.text}
            </Text>
          );
        if (t.type === "link")
          return (
            <Text key={i} style={styles.link} onPress={() => void Linking.openURL(t.href).catch(() => undefined)} accessibilityRole="link">
              <Inlines tokens={t.children} onWiki={onWiki} />
            </Text>
          );
        if (t.type === "mark")
          return (
            <Text key={i} style={{ backgroundColor: withAlpha(MARKS[t.color], 0.28) }}>
              <Inlines tokens={t.children} onWiki={onWiki} />
            </Text>
          );
        const style = t.type === "bold" ? styles.bold : t.type === "italic" ? styles.italic : styles.strike;
        return (
          <Text key={i} style={style}>
            <Inlines tokens={t.children} onWiki={onWiki} />
          </Text>
        );
      })}
    </>
  );
}

const MARKS: Record<MarkColor, string> = { y: colors.yellowCard, g: colors.win, b: todoLabelHex("blue"), p: colors.info, r: colors.danger, o: colors.warn };
const BOXES: Record<CalloutTone, string> = { info: colors.infoDim, ok: colors.winDim, warn: colors.warnDim, danger: colors.dangerDim, plain: colors.surface2 };

/** Açılır bölüm: kapalı başlar, metne bir şey yazmaz. */
function Fold({ block, onWiki }: { block: Extract<Block, { type: "toggle" }>; onWiki?: (title: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.stack}>
      <Touchable feedback="row" haptic="selection" onPress={() => setOpen((v) => !v)} style={styles.foldHead} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={block.label || "Bölüm"}>
        <Ionicons name={open ? "chevron-down" : "chevron-forward"} size={16} color={colors.textSecondary} />
        <Text style={[styles.paragraph, styles.itemText, styles.bold]} {...textScale.long}>
          <Inlines tokens={block.title} onWiki={onWiki} />
        </Text>
      </Touchable>
      {open ? (
        <View style={styles.foldBody}>
          <Blocks blocks={block.children} onWiki={onWiki} />
        </View>
      ) : null}
    </View>
  );
}

const HEADINGS = [type.h1, type.h1, type.h2, type.h3, type.h3, type.h3];

function Blocks({ blocks, onToggleTask, onWiki }: { blocks: Block[]; onToggleTask?: (line: number) => void; onWiki?: (title: string) => void }) {
  return (
    <View style={styles.stack}>
      {blocks.map((b, i) => {
        if (b.type === "heading")
          return (
            <Text key={i} style={[HEADINGS[b.level - 1], styles.heading]} accessibilityRole="header" {...textScale.dense}>
              <Inlines tokens={b.inline} onWiki={onWiki} />
            </Text>
          );
        if (b.type === "paragraph")
          return (
            <Text key={i} style={styles.paragraph} {...textScale.long}>
              {b.lines.map((line, j) => (
                <Text key={j}>
                  {j > 0 ? "\n" : ""}
                  <Inlines tokens={line} onWiki={onWiki} />
                </Text>
              ))}
            </Text>
          );
        if (b.type === "hr") return <View key={i} style={styles.hr} />;
        if (b.type === "code")
          return (
            <View key={i} style={styles.codeBlock}>
              <Text style={styles.codeText} selectable>
                {b.text}
              </Text>
            </View>
          );
        if (b.type === "quote")
          return (
            <View key={i} style={styles.quote}>
              {/* İç satır numaraları nottakiyle aynı değildir: alıntı ve kutu içindeki görev buradan işaretlenmez (web ile aynı). */}
              <Blocks blocks={b.children} onWiki={onWiki} />
            </View>
          );
        if (b.type === "callout")
          return (
            <View key={i} style={[styles.callout, { backgroundColor: BOXES[b.tone] }]}>
              <Text style={styles.calloutIcon} accessibilityElementsHidden importantForAccessibility="no" {...textScale.dense}>
                {b.icon}
              </Text>
              <View style={[styles.stack, styles.itemText]}>
                {b.title.length ? (
                  <Text style={styles.paragraph} {...textScale.long}>
                    <Inlines tokens={b.title} onWiki={onWiki} />
                  </Text>
                ) : null}
                {b.children.length ? <Blocks blocks={b.children} onWiki={onWiki} /> : null}
              </View>
            </View>
          );
        if (b.type === "toggle") return <Fold key={i} block={b} onWiki={onWiki} />;
        if (b.type === "table")
          return (
            <View key={i} style={styles.table}>
              <View style={[styles.tr, styles.trHead]}>
                {b.header.map((cell, c) => (
                  <Text key={c} style={[styles.td, styles.th]} {...textScale.dense}>
                    <Inlines tokens={cell} onWiki={onWiki} />
                  </Text>
                ))}
              </View>
              {b.rows.map((row, r) => (
                <View key={r} style={styles.tr}>
                  {row.map((cell, c) => (
                    <Text key={c} style={styles.td} {...textScale.dense}>
                      <Inlines tokens={cell} onWiki={onWiki} />
                    </Text>
                  ))}
                </View>
              ))}
            </View>
          );
        return (
          <View key={i} style={styles.list}>
            {b.items.map((item, j) => (
              <View key={j} style={[styles.item, { paddingLeft: item.depth * space.lg }]}>
                {item.task ? (
                  <Touchable
                    feedback="none"
                    haptic="selection"
                    disabled={!onToggleTask}
                    onPress={() => onToggleTask?.(item.line)}
                    hitSlop={touchSlop(44)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: Boolean(item.checked), disabled: !onToggleTask }}
                    accessibilityLabel={item.text}
                  >
                    <Ionicons name={item.checked ? "checkbox" : "square-outline"} size={20} color={item.checked ? APP.accent : colors.textTertiary} />
                  </Touchable>
                ) : (
                  <Text style={styles.bullet} {...textScale.dense}>
                    {b.ordered ? `${item.number ?? j + 1}.` : "•"}
                  </Text>
                )}
                <Text style={[styles.paragraph, styles.itemText, item.checked ? styles.done : null]} {...textScale.long}>
                  <Inlines tokens={item.inline} onWiki={onWiki} />
                </Text>
              </View>
            ))}
          </View>
        );
      })}
    </View>
  );
}

export function NoteMarkdown({ text, onToggleTask, onWiki, empty }: { text: string; onToggleTask?: (line: number) => void; onWiki?: (title: string) => void; empty?: string }) {
  const blocks = useMemo(() => parseBlocks(text), [text]);
  if (!blocks.length)
    return (
      <Text style={styles.empty} {...textScale.dense}>
        {empty ?? "Önizlenecek bir şey yok."}
      </Text>
    );
  return <Blocks blocks={blocks} onToggleTask={onToggleTask} onWiki={onWiki} />;
}

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  heading: { color: colors.textPrimary, marginTop: space.xs },
  paragraph: { ...type.body, color: colors.textPrimary },
  bold: { fontFamily: fonts.heading },
  italic: { fontStyle: "italic" },
  strike: { textDecorationLine: "line-through", color: colors.textSecondary },
  link: { color: APP.accent, textDecorationLine: "underline" },
  inlineCode: { fontFamily: "Courier", backgroundColor: colors.surface3, color: colors.textPrimary },
  hr: { height: hairline, backgroundColor: colors.border, marginVertical: space.xs },
  codeBlock: { padding: space.md, borderRadius: radius.lg, backgroundColor: colors.surface3 },
  codeText: { ...type.bodySm, fontFamily: "Courier", color: colors.textPrimary },
  quote: { paddingLeft: space.md, borderLeftWidth: 3, borderLeftColor: APP.accent },
  callout: { flexDirection: "row", alignItems: "flex-start", gap: space.sm, padding: space.md, borderRadius: radius.lg },
  calloutIcon: { ...type.body },
  foldHead: { flexDirection: "row", alignItems: "center", gap: space.xs, minHeight: 44 },
  foldBody: { paddingLeft: space.lg },
  list: { gap: space.xs },
  item: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  itemText: { flex: 1 },
  bullet: { ...type.body, color: colors.textSecondary, width: 20, textAlign: "center" },
  done: { textDecorationLine: "line-through", color: colors.textTertiary },
  table: { borderRadius: radius.lg, borderWidth: hairline, borderColor: colors.border, overflow: "hidden" },
  tr: { flexDirection: "row", borderTopWidth: hairline, borderTopColor: colors.border },
  trHead: { backgroundColor: colors.surface2, borderTopWidth: 0 },
  td: { flex: 1, padding: space.sm, ...type.bodySm, color: colors.textPrimary },
  th: { fontFamily: fonts.heading },
  empty: { ...type.body, color: colors.textTertiary },
});
