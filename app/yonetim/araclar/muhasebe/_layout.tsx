/**
 * MUHASEBE KABUĞU — bölümler için ortak alt çubuk ve hızlı ekle sayfası.
 *
 * Özet · Hareketler · (+) · Türkiye/Maçlar/Hesaplar · Menü (bütün bölümler) ekranları bu yığının içinde
 * durur; çubuk hesap ayrıntısında da görünür. (+) `useQuickAdd().open()` ile
 * her ekrandan da açılabilir. Sekme geçişleri solma ile yapılır (kayma yok):
 * alt çubuktaki bir hedefe geçmek ileri bir sayfa değil, yan geçiştir.
 */

import { Stack } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";

import { MuhasebeTabBar } from "@/components/admin/accounting/shell/MuhasebeTabBar";
import { QuickAddContext, type QuickAddApi, type QuickAddOptions } from "@/components/admin/accounting/shell/QuickAddContext";
import { QuickAddSheet } from "@/components/admin/accounting/shell/QuickAddSheet";
import { colors } from "@/theme";

export default function MuhasebeLayout() {
  const [sheet, setSheet] = useState<{ open: boolean; nonce: number; options: QuickAddOptions }>({ open: false, nonce: 0, options: {} });
  const open = useCallback((options: QuickAddOptions = {}) => setSheet({ open: true, nonce: Date.now(), options }), []);
  const close = useCallback(() => setSheet((s) => ({ ...s, open: false })), []);
  const api = useMemo<QuickAddApi>(() => ({ open }), [open]);

  return (
    <QuickAddContext.Provider value={api}>
      <View style={styles.root}>
        <View style={styles.body}>
          <Stack screenOptions={{ headerShown: false, animation: "fade", fullScreenGestureEnabled: false, gestureResponseDistance: { start: 0, end: 24 }, contentStyle: { backgroundColor: colors.bg } }}>
            <Stack.Screen name="hesap/[id]" options={{ animation: "slide_from_right" }} />
          </Stack>
        </View>
        <MuhasebeTabBar onAdd={() => open()} />
        <QuickAddSheet visible={sheet.open} nonce={sheet.nonce} options={sheet.options} onClose={close} />
      </View>
    </QuickAddContext.Provider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { flex: 1 },
});
