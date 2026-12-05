/**
 * FormulaBar — ızgaranın ALTINDA duran ad kutusu + formül çubuğu (başparmak erişimi).
 *
 * Seçili hücrenin içeriği tek satırda görünür; dokununca büyük giriş açılır
 * (44 px yüksek, klavyenin hemen üstünde). Düzenlerken sık işlevler çip olarak
 * hazırdır (TOPLA, ORTALAMA, EĞER, DÜŞEYARA …); yazdıkça öneriler onların
 * yerini alır.
 *
 * Telefonda hücre içi düzenleme parmak altında kalıyordu; bu yüzden TÜM
 * düzenleme bu çubukta yapılır (web'deki formül çubuğu gibi). Düzenlerken:
 *   · Formül yazılıyorsa işlev önerileri (TOPLA, EĞER, DÜŞEYARA …) çip
 *     olarak çıkar; dokununca "AD(" eklenir ve kullanım ipucu görünür.
 *   · Telefon klavyesinde zor bulunan işaretler için hızlı tuş şeridi
 *     (= ( ) ; : + − * / & $ " < >).
 *   · Izgarada bir hücreye dokunmak, formülde başvuru beklenen yerde o
 *     hücrenin adresini ekler (web'deki "tıklayarak başvuru ekleme").
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { forwardRef } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { Touchable } from "@/components/ui";
import { FUNCTION_LIST, functionMatches, wordAt } from "@/lib/admin/sheetEngine";
import { colors, fonts, hairline, radius, space, textScale, type } from "@/theme";

const QUICK_KEYS = ["=", "(", ")", ";", ":", "+", "-", "*", "/", "&", "$", '"', "<", ">", "%"];
/** Sık kullanılan işlevler: formüle tek dokunuşla eklenir. */
const COMMON = ["TOPLA", "ORTALAMA", "EĞER", "DÜŞEYARA", "SAY", "BAĞ_DEĞ_SAY", "MAK", "MİN", "YUVARLA", "EĞERSAY", "TOPLA.EĞER", "BİRLEŞTİR", "BUGÜN"];
const COMMON_FUNCTIONS = COMMON.filter((name) => FUNCTION_LIST.some((f) => f.tr === name));

export interface FormulaBarProps {
  label: string;
  text: string;
  editing: boolean;
  readOnly: boolean;
  caret: number;
  /** Programla konan imleç (başvuru / işlev eklendikten sonra); yoksa serbest. */
  selection?: { start: number; end: number } | null;
  hint?: string | null;
  /** Düzenlenmeyen formül hücresinin hesaplanmış değeri. */
  result?: string | null;
  onFocus: () => void;
  onChange: (text: string) => void;
  onSelection: (selection: { start: number; end: number }) => void;
  onSubmit: () => void;
  onCancel: () => void;
  onNameBox: () => void;
  /** Öneri kabul edildiğinde: sözcüğün başı ve eklenecek ad. */
  onAcceptFunction: (start: number, name: string) => void;
  /** Sık işlev çipi: imlece "AD(" ekler (formül değilse "=AD(" başlatır). */
  onPickFunction: (name: string) => void;
  onInsert: (text: string) => void;
}

export const FormulaBar = forwardRef<TextInput, FormulaBarProps>(function FormulaBar(
  { label, text, editing, readOnly, caret, selection, hint, result, onFocus, onChange, onSelection, onSubmit, onCancel, onNameBox, onAcceptFunction, onPickFunction, onInsert },
  ref
) {
  const word = editing ? wordAt(text, caret) : null;
  const suggestions = word ? functionMatches(word.word, 8) : [];
  const formula = text.startsWith("=");
  const showCommon = editing && !suggestions.length && (text === "" || formula);

  return (
    <View style={styles.wrap}>
      {editing ? (
        <>
          {suggestions.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={styles.strip}>
              {suggestions.map((f) => (
                <Touchable key={f.en} onPress={() => onAcceptFunction(word!.start, f.insert)} style={styles.suggest} feedback="chip" accessibilityLabel={`${f.insert} işlevi`}>
                  <Text style={styles.suggestName} {...textScale.badge}>
                    {f.insert}
                  </Text>
                </Touchable>
              ))}
            </ScrollView>
          ) : null}
          {showCommon ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={styles.strip}>
              <Text style={styles.stripLabel} {...textScale.badge}>
                fx
              </Text>
              {COMMON_FUNCTIONS.map((name) => (
                <Touchable key={name} onPress={() => onPickFunction(name)} style={styles.suggest} feedback="chip" accessibilityLabel={`${name} işlevini ekle`}>
                  <Text style={styles.suggestName} {...textScale.badge}>
                    {name}
                  </Text>
                </Touchable>
              ))}
            </ScrollView>
          ) : null}
          {hint || suggestions[0] ? (
            <Text style={styles.hint} numberOfLines={2} {...textScale.dense}>
              {hint ?? suggestions[0]?.hint}
            </Text>
          ) : null}
        </>
      ) : null}

      <View style={styles.bar}>
        <Touchable onPress={onNameBox} style={styles.name} feedback="button" accessibilityLabel={`Ad kutusu: ${label}. Hücreye git`}>
          <Text style={styles.nameText} numberOfLines={1} {...textScale.badge}>
            {label}
          </Text>
        </Touchable>
        {!editing ? (
          <Text style={styles.fx} {...textScale.badge}>
            fx
          </Text>
        ) : null}
        <TextInput
          ref={ref}
          value={text}
          editable={!readOnly}
          onFocus={onFocus}
          onChangeText={onChange}
          selection={editing && selection ? selection : undefined}
          onSelectionChange={(e) => onSelection(e.nativeEvent.selection)}
          onSubmitEditing={onSubmit}
          placeholder={readOnly ? "Yalnız görüntüleme" : "Değer ya da =TOPLA(A1:A5)"}
          placeholderTextColor={colors.textTertiary}
          style={[styles.input, editing ? styles.inputBig : null, formula ? styles.formula : null]}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          returnKeyType="done"
          blurOnSubmit={false}
          accessibilityLabel="Formül çubuğu"
        />
        {!editing && result ? (
          <Text style={styles.result} numberOfLines={1} {...textScale.badge}>
            {result}
          </Text>
        ) : null}
        {editing ? (
          <>
            <Touchable onPress={onCancel} hitSlop={6} feedback="icon" accessibilityLabel="Vazgeç" style={styles.iconBtn}>
              <Ionicons name="close" size={22} color={colors.danger} />
            </Touchable>
            <Touchable onPress={onSubmit} hitSlop={6} feedback="icon" accessibilityLabel="Hücreye yaz" style={[styles.iconBtn, styles.okBtn]}>
              <Ionicons name="checkmark" size={24} color={colors.win} />
            </Touchable>
          </>
        ) : null}
      </View>

      {editing ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={styles.strip}>
          {QUICK_KEYS.map((k) => (
            <Touchable key={k} onPress={() => onInsert(k)} style={styles.key} feedback="chip" accessibilityLabel={`${k} ekle`}>
              <Text style={styles.keyText} {...textScale.badge}>
                {k}
              </Text>
            </Touchable>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.surface1, borderTopWidth: hairline, borderTopColor: colors.glassLine, paddingVertical: space.s, gap: space.xs },
  bar: { flexDirection: "row", alignItems: "center", gap: space.xs, paddingHorizontal: space.sm },
  name: {
    minWidth: 52,
    maxWidth: 84,
    height: 40,
    paddingHorizontal: space.sm,
    borderRadius: radius.md,
    backgroundColor: colors.brandDim,
    borderWidth: hairline,
    borderColor: colors.brandBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  nameText: { ...type.numSmStrong, color: colors.brandAccent },
  fx: { ...type.labelXs, color: colors.brandAccent, paddingHorizontal: space.xxs, fontStyle: "italic" },
  input: {
    flex: 1,
    minWidth: 0,
    height: 40,
    paddingHorizontal: space.sm,
    borderRadius: radius.md,
    borderWidth: hairline,
    borderColor: colors.glassLine,
    backgroundColor: colors.surface2,
    color: colors.textPrimary,
    ...type.body,
  },
  inputBig: { height: 48, borderColor: colors.brandAccent, borderWidth: 2, backgroundColor: colors.surface1, ...type.h3 },
  formula: { fontFamily: fonts.display },
  result: { ...type.tableNumStrong, color: colors.textSecondary, maxWidth: 110 },
  iconBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  okBtn: { borderRadius: radius.pill, backgroundColor: colors.winDim },
  strip: { gap: space.xs, paddingHorizontal: space.sm, alignItems: "center" },
  stripLabel: { ...type.labelXs, color: colors.brandAccent, fontStyle: "italic", paddingHorizontal: space.xxs },
  suggest: { minHeight: 36, justifyContent: "center", paddingHorizontal: space.md, borderRadius: radius.pill, backgroundColor: colors.brandDim },
  suggestName: { ...type.labelSm, color: colors.brandAccent },
  hint: { ...type.caption, color: colors.textSecondary, paddingHorizontal: space.sm },
  key: {
    minWidth: 40,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
    backgroundColor: colors.surface3,
    borderWidth: hairline,
    borderColor: colors.border,
  },
  keyText: { ...type.tableNumStrong, color: colors.textPrimary },
});
