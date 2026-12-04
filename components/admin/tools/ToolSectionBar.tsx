/**
 * ARAÇ BÖLÜM MENÜSÜ — her aracın KENDİ alt menüsü (web ToolApp `sections`).
 *
 *   ToolSectionBar   aracın bölüm menüsü (rol: tablist). AdminScreen'in
 *                    `appTabs` yuvasında ekranın ALTINDAKİ araç çubuğu olarak
 *                    çizilir (ToolBottomBar: 4 bölüm + "Diğer"); seçili bölüm
 *                    aracın vurgu rengiyle dolar, rozet ve uyarı tonu
 *                    desteklenir. Yüzen düğmeler çubuğun üstünde durur.
 *   useToolSection   seçili bölümü yönetir: önce `?bolum=` derin bağlantısı,
 *                    yoksa cihazda saklanan son seçim, yoksa varsayılan.
 *                    Gizli (hidden) ya da artık olmayan bölüm seçiliyse
 *                    varsayılana döner.
 *
 * Kullanım:
 *   const sections = [{ key: "all", label: "Tümü", icon: "documents-outline", badge: 12 }, …];
 *   const [section, setSection] = useToolSection(sections, { storageKey: "notes.section" });
 *   <AdminScreen app="not-defteri" appTabs={<ToolSectionBar app="not-defteri" sections={sections} value={section} onChange={setSection} />} />
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import type Ionicons from "@expo/vector-icons/Ionicons";
import { useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { ToolAppKey } from "@/lib/admin/toolApps";

import { ToolTabs } from "./ToolApp";

export interface ToolSectionDef<K extends string = string> {
  key: K;
  label: string;
  /** Alt çubukta kısa ad. */
  short?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  /** Rozet sayısı (0 / boş: gösterilmez). */
  badge?: number;
  /** Rozet uyarı tonunda (gecikmiş iş, bekleyen talep). */
  alert?: boolean;
  /** true: bölüm menüde görünmez (yetki yok, veri yok). */
  hidden?: boolean;
}

export function ToolSectionBar<K extends string>({
  app,
  sections,
  value,
  onChange,
}: {
  app: ToolAppKey;
  sections: ToolSectionDef<K>[];
  value: K;
  onChange: (key: K) => void;
}) {
  const items = useMemo(
    () =>
      sections
        .filter((s) => !s.hidden || s.key === value)
        .map((s) => ({ key: s.key, label: s.label, short: s.short, icon: s.icon, count: s.badge || undefined, alert: s.alert })),
    [sections, value]
  );
  return <ToolTabs app={app} items={items} value={value} onChange={onChange} />;
}

export function useToolSection<K extends string>(
  sections: ToolSectionDef<K>[],
  { storageKey, fallback, remember = true }: { storageKey?: string; fallback?: K; remember?: boolean } = {}
): [K, (next: K) => void] {
  const params = useLocalSearchParams<{ bolum?: string }>();
  const visible = useMemo(() => sections.filter((s) => !s.hidden).map((s) => s.key), [sections]);
  const first = (fallback ?? visible[0] ?? sections[0]?.key) as K;
  const valid = useCallback((key: unknown): key is K => typeof key === "string" && visible.includes(key as K), [visible]);

  const [section, setSection] = useState<K>(valid(params.bolum) ? params.bolum : first);
  const touched = useRef(false);

  // Kayıtlı son seçim: yalnız kullanıcı henüz seçmediyse ve derin bağlantı yoksa uygulanır.
  useEffect(() => {
    if (!storageKey || !remember || params.bolum) return;
    void AsyncStorage.getItem(`elitlig:tool-section:${storageKey}`)
      .then((saved) => {
        if (!touched.current && valid(saved)) setSection(saved);
      })
      .catch(() => undefined);
    // yalnız açılışta
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Derin bağlantı sonradan değişirse (aynı ekranda ?bolum= yenilendi) izlenir.
  useEffect(() => {
    if (valid(params.bolum)) {
      touched.current = true;
      setSection(params.bolum);
    }
  }, [params.bolum, valid]);

  // Seçili bölüm gizlendiyse ilk görünür bölüme dön.
  const effective = visible.includes(section) ? section : first;

  const choose = useCallback(
    (next: K) => {
      touched.current = true;
      setSection(next);
      if (storageKey && remember) void AsyncStorage.setItem(`elitlig:tool-section:${storageKey}`, next).catch(() => undefined);
    },
    [storageKey, remember]
  );

  return [effective, choose];
}
