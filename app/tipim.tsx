/**
 * TİPİM — oyuncu kendi gerçekçi portresini oluşturur (faz 1: yüz, ten, saç,
 * kaş, göz, burun, ağız, sakal, bıyık, kulak, ayrıntı; hepsi ücretsiz).
 * Her sekmede şekil seçenekleri + ince ayar kaydırıcıları (göz aralığı,
 * burun genişliği, çene…) var; kişi kendi yüzüne benzetebilsin.
 * Faz 2'de aynı ekrana forma ve aksesuar sekmeleri (yıldız / EL ile) gelir.
 *
 * Çizim lib/look/look.ts, kayıt GET/PUT /api/puzzle/look (lib/look/api.ts).
 */
import Ionicons from "@expo/vector-icons/Ionicons";
import { useQueryClient } from "@tanstack/react-query";
import { Redirect, useNavigation, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Image, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Plate, ToonButton, ToonPanel, ToonText } from "@/components/game3d/Toon";
import { AdjSlider } from "@/components/look/AdjSlider";
import { LookAvatar } from "@/components/look/LookAvatar";
import { Touchable, useToast } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { ART3D, TOON } from "@/lib/game/toon";
import { lookKeys, saveMyLook, useMyLook } from "@/lib/look/api";
import { LOOK_ADJ, LOOK_FRAMES, LOOK_KEYS, LOOK_PARTS, LOOK_TABS, TAB_FRAME, isColorPart, randomLook, type Look, type LookAdjKey, type LookPartKey } from "@/lib/look/look";
import { useAuth } from "@/providers/AuthProvider";
import { fonts, space, type } from "@/theme";

const adjKey = (l: Look) => LOOK_ADJ.map((a) => l.adj?.[a.key] ?? 0).join(",");
const sameLook = (a: Look, b: Look) => LOOK_KEYS.every((k) => a[k] === b[k]) && adjKey(a) === adjKey(b);
const [, , BUST_W, BUST_H] = LOOK_FRAMES.bust.split(" ").map(Number);

function RoundBtn({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return (
    <Touchable onPress={onPress} haptic="selection" feedback="icon" accessibilityRole="button" accessibilityLabel={label}>
      <ToonPanel tone={TOON.blue} rounded={14} depth={3} inner={styles.round}>
        <Ionicons name={icon} size={24} color={TOON.white} />
      </ToonPanel>
    </Touchable>
  );
}

export default function TipimScreen() {
  const auth = useAuth();
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const toast = useToast();
  const queryClient = useQueryClient();
  const mine = useMyLook();

  const [look, setLook] = useState<Look>(mine.look);
  const [saved, setSaved] = useState<Look>(mine.look);
  const [tab, setTab] = useState<LookPartKey>("face");
  const [busy, setBusy] = useState(false);
  const loaded = useRef(false);
  const rolls = useRef(0);

  // sunucudan gelen tip (ilk yükleme) düzenleyiciye bir kez aktarılır
  useEffect(() => {
    if (loaded.current || mine.isLoading) return;
    loaded.current = true;
    setLook(mine.look);
    setSaved(mine.look);
  }, [mine.isLoading, mine.look]);

  const dirty = !sameLook(look, saved) || (!mine.saved && !mine.isLoading);

  // kaydedilmemiş değişiklikle çıkışta sor
  useEffect(() => {
    const sub = navigation.addListener("beforeRemove", (e) => {
      if (!dirty || busy || sameLook(look, saved)) return;
      e.preventDefault();
      Alert.alert("Tipin kaydedilmedi", "Yaptığın değişiklikler kaybolacak.", [
        { text: "Kal", style: "cancel" },
        { text: "Çık", style: "destructive", onPress: () => navigation.dispatch(e.data.action) },
      ]);
    });
    return sub;
  }, [navigation, dirty, busy, look, saved]);

  const pick = useCallback((key: LookPartKey, id: string) => setLook((cur) => (cur[key] === id ? cur : { ...cur, [key]: id })), []);

  const tune = useCallback(
    (key: LookAdjKey, v: number) =>
      setLook((cur) => {
        if ((cur.adj?.[key] ?? 0) === v) return cur;
        const adj = { ...cur.adj };
        if (v) adj[key] = v;
        else delete adj[key];
        return { ...cur, adj };
      }),
    [],
  );

  const shuffle = useCallback(() => {
    rolls.current += 1;
    setLook(randomLook(`zar:${auth.user?.id ?? 0}:${Date.now()}:${rolls.current}`));
  }, [auth.user?.id]);

  const save = useCallback(async () => {
    setBusy(true);
    try {
      const res = await saveMyLook(look);
      queryClient.setQueryData(lookKeys.me(), res);
      setSaved(look);
      toast.show({ message: "Tipin kaydedildi.", tone: "success" });
    } catch (error) {
      toast.show({ message: errorText(error), tone: "danger" });
    } finally {
      setBusy(false);
    }
  }, [look, queryClient, toast]);

  // seçenek küçük resimleri: yalnız bu sekmenin DIŞINDAKİ parçalar değişince yeniden çizilir
  const baseKey =
    LOOK_KEYS.filter((k) => k !== tab)
      .map((k) => look[k])
      .join("|") +
    "|" +
    adjKey(look);
  const sliders = LOOK_ADJ.filter((a) => a.tab === tab);
  const options = LOOK_PARTS[tab];
  const thumbs = useMemo(
    () => options.map((opt) => ({ opt, look: { ...look, [tab]: opt.id } as Look })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tab, baseKey],
  );

  if (!auth.user) return <Redirect href="/giris" />;

  const previewH = Math.min(260, Math.max(170, height * 0.3));
  const previewW = (previewH * BUST_W) / BUST_H;
  const panelW = width - space.md * 2;
  const color = isColorPart(tab);
  const cols = 4;
  const gap = 10;
  const cell = Math.floor((panelW - space.md * 2 - gap * (cols - 1)) / cols);

  return (
    <View style={styles.screen}>
      <Image source={ART3D.stadium} style={StyleSheet.absoluteFill} resizeMode="cover" />
      <View style={styles.veil} pointerEvents="none" />

      <View style={[styles.head, { paddingTop: insets.top + space.sm }]}>
        <RoundBtn icon="chevron-back" label="Geri" onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/oyunlar"))} />
        <ToonText size={28}>TİPİM</ToonText>
        <RoundBtn icon="dice-outline" label="Rastgele tip" onPress={shuffle} />
      </View>

      <View style={[styles.preview, { height: previewH + 12 }]}>
        <View style={styles.plate}>
          <Plate size={previewH * 0.92} kind="blue" />
        </View>
        <LookAvatar look={look} width={previewW} />
      </View>

      <ToonPanel tone={TOON.cream} rounded={22} depth={5} style={[styles.panel, { width: panelW }]} inner={styles.panelInner}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
          {LOOK_TABS.map((t) => {
            const on = t.key === tab;
            return (
              <Touchable
                key={t.key}
                onPress={() => setTab(t.key)}
                haptic="selection"
                feedback="icon"
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={t.title}
                style={[styles.tab, on && styles.tabOn]}
              >
                <Text style={[styles.tabText, on && styles.tabTextOn]}>{t.title}</Text>
              </Touchable>
            );
          })}
        </ScrollView>

        <ScrollView style={styles.grid} contentContainerStyle={[styles.gridInner, { gap }]} showsVerticalScrollIndicator={false}>
          {sliders.length ? (
            <View style={styles.sliders}>
              {sliders.map((a) => (
                <AdjSlider key={a.key} label={a.label} value={look.adj?.[a.key] ?? 0} onChange={(v) => tune(a.key, v)} />
              ))}
            </View>
          ) : null}
          {thumbs.map(({ opt, look: l }) => {
            const on = look[tab] === opt.id;
            return (
              <Touchable
                key={opt.id}
                onPress={() => pick(tab, opt.id)}
                haptic="selection"
                feedback="card"
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={opt.label}
                style={{ width: cell }}
              >
                <View style={[styles.card, { height: color ? cell : cell * 1.12 }, on && styles.cardOn]}>
                  {color ? (
                    <View style={[styles.swatch, { width: cell * 0.66, height: cell * 0.66, borderRadius: cell, backgroundColor: opt.color }]} />
                  ) : (
                    <LookAvatar look={l} width={cell - 8} frame={TAB_FRAME[tab]} />
                  )}
                  {on ? (
                    <View style={styles.check}>
                      <Ionicons name="checkmark" size={14} color={TOON.white} />
                    </View>
                  ) : null}
                </View>
                <Text style={[styles.label, on && styles.labelOn]} numberOfLines={1}>
                  {opt.label}
                </Text>
              </Touchable>
            );
          })}
        </ScrollView>
      </ToonPanel>

      <View style={[styles.foot, { paddingBottom: insets.bottom + space.sm }]}>
        <ToonButton
          label={mine.saved && !dirty ? "KAYDEDİLDİ" : mine.saved ? "KAYDET" : "TİPİMİ KAYDET"}
          tone={TOON.green}
          height={62}
          onPress={save}
          disabled={!dirty || busy || mine.isLoading}
          busy={busy}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: TOON.navy.grad[1] },
  veil: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(14,22,58,0.55)" },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space.md },
  round: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  preview: { alignItems: "center", justifyContent: "flex-end", marginTop: space.xs },
  plate: { position: "absolute", bottom: 0, alignItems: "center" },
  panel: { flex: 1, alignSelf: "center", marginTop: space.sm },
  panelInner: { flex: 1, paddingTop: space.sm },
  tabs: { paddingHorizontal: space.md, gap: 8, paddingBottom: space.sm },
  tab: { paddingHorizontal: 14, height: 36, borderRadius: 18, justifyContent: "center", backgroundColor: "rgba(27,42,85,0.08)" },
  tabOn: { backgroundColor: TOON.blue.lip },
  tabText: { ...type.label, color: TOON.outline },
  tabTextOn: { color: TOON.white },
  grid: { flex: 1 },
  sliders: { width: "100%", backgroundColor: TOON.white, borderRadius: 14, paddingHorizontal: space.sm, paddingTop: space.sm, paddingBottom: 2 },
  gridInner: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: space.md, paddingBottom: space.lg },
  card: { borderRadius: 14, backgroundColor: TOON.white, alignItems: "center", justifyContent: "center", overflow: "hidden", borderWidth: 3, borderColor: "transparent" },
  cardOn: { borderColor: TOON.yellow.grad[1] },
  swatch: { borderWidth: 2, borderColor: "rgba(27,22,72,0.35)" },
  check: { position: "absolute", top: 4, right: 4, width: 20, height: 20, borderRadius: 10, backgroundColor: TOON.green.grad[1], alignItems: "center", justifyContent: "center" },
  label: { ...type.caption, marginTop: 4, color: TOON.outline, textAlign: "center" },
  labelOn: { fontFamily: fonts.semibold },
  foot: { paddingHorizontal: space.md, paddingTop: space.sm },
});
