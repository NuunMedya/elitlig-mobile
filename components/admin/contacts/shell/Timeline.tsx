/**
 * SON GÖRÜŞMELER — kişi / takım ayrıntısında dikey zaman çizelgesi (en yeni
 * üstte): arama, WhatsApp, SMS, mesaj ve notlar; geri arama günü ve not
 * metniyle. Kayda dokununca düzenlenir. `showName` açıkken (giriş özeti)
 * satırda kişi adı da görünür ve dokununca kişiye gidilir.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { Touchable } from "@/components/ui";
import { formatDateTime, timeAgo } from "@/lib/admin/format";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { callbackLabel, KIND_META, type LogEntry } from "../callLog";

const APP = TOOL_APPS.rehber;

const tint = (kind: LogEntry["kind"]) => (kind === "wa" ? colors.win : kind === "note" ? colors.warn : kind === "msg" ? colors.brandAccent : APP.accent);

export function Timeline({ entries, onPress, showName = false }: { entries: LogEntry[]; onPress: (e: LogEntry) => void; showName?: boolean }) {
  return (
    <View>
      {entries.map((e, i) => {
        const meta = KIND_META[e.kind];
        const cb = e.callback && !e.done ? callbackLabel(e.callback) : null;
        return (
          <Touchable
            key={e.id}
            feedback="row"
            onPress={() => onPress(e)}
            style={styles.row}
            accessibilityRole="button"
            accessibilityLabel={`${showName ? `${e.name}, ` : ""}${meta.label}, ${formatDateTime(e.at)}${e.text ? `. ${e.text}` : ""}`}
          >
            <View style={styles.rail}>
              <View style={[styles.dot, { backgroundColor: tint(e.kind) }]}>
                <Ionicons name={meta.icon} size={13} color={colors.onDark} />
              </View>
              {i < entries.length - 1 ? <View style={styles.line} /> : null}
            </View>
            <View style={styles.body}>
              <View style={styles.head}>
                <Text style={styles.title} numberOfLines={1} {...textScale.dense}>
                  {showName ? e.name : meta.label}
                </Text>
                <Text style={styles.when} {...textScale.dense}>
                  {timeAgo(e.at)}
                </Text>
              </View>
              {showName ? (
                <Text style={styles.sub} numberOfLines={1} {...textScale.dense}>
                  {meta.label}
                  {e.sub ? ` · ${e.sub}` : ""}
                </Text>
              ) : (
                <Text style={styles.sub} {...textScale.dense}>
                  {formatDateTime(e.at)}
                </Text>
              )}
              {e.text ? (
                <Text style={styles.text} numberOfLines={showName ? 2 : undefined} {...textScale.long}>
                  {e.text}
                </Text>
              ) : null}
              {cb ? (
                <View style={[styles.cb, cb.late ? styles.cbLate : null]}>
                  <Ionicons name="call-outline" size={12} color={cb.late ? colors.danger : colors.warn} />
                  <Text style={[styles.cbText, { color: cb.late ? colors.danger : colors.warn }]} {...textScale.badge}>
                    {cb.text}
                  </Text>
                </View>
              ) : null}
            </View>
          </Touchable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: space.md, minHeight: 56, paddingVertical: space.xs },
  rail: { width: 28, alignItems: "center" },
  dot: { width: 28, height: 28, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  line: { flex: 1, width: 2, marginTop: space.xxs, backgroundColor: colors.separator },
  body: { flex: 1, minWidth: 0, gap: 2, paddingBottom: space.sm },
  head: { flexDirection: "row", alignItems: "center", gap: space.sm },
  title: { ...type.h4, color: colors.textPrimary, flex: 1 },
  when: { ...type.caption, color: colors.textTertiary },
  sub: { ...type.caption, color: colors.textSecondary },
  text: { ...type.body, color: colors.textPrimary, marginTop: space.xxs },
  cb: { flexDirection: "row", alignItems: "center", gap: space.xs, alignSelf: "flex-start", marginTop: space.xs, paddingVertical: space.xxs, paddingHorizontal: space.sm, borderRadius: radius.pill, backgroundColor: colors.warnDim, borderWidth: hairline, borderColor: colors.border },
  cbLate: { backgroundColor: colors.dangerDim },
  cbText: { ...type.labelXs },
});
