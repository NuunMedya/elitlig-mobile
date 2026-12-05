/**
 * HESAP ARAÇLARI — sunucuya bir şey göndermeyen hızlı hesaplar
 * (web: /yonetim/araclar/hesap-araclari).
 *
 * Yedi hesaplayıcı: hesap makinesi, KDV, yüzde, iskonto / zam, masraf / aidat
 * bölüştürme, taksit (ödeme planıyla) ve tarih. Her biri büyük girişler,
 * yazdıkça sayarak değişen sonuç sahnesi ve tek dokunuşla Kopyala · Paylaş ·
 * Kaydet sunar; kaydedilenler Geçmiş'te durur.
 *
 * ALT ÇUBUK: en sık kullanılan üç hesaplayıcı + Menü (yedisi de büyük
 * kartlarla); ortadaki düğme açık sonucu kopyalar ve geçmişe yazar. Sıra,
 * kullanım sayısına göre ekran açılırken belirlenir (çubuk gezinirken
 * oynamaz; seçili olan her zaman çubukta kalır).
 *
 * DERİN BAĞLANTI: ?bolum=makine|kdv|yuzde|iskonto|bolustur|taksit|tarih (web ile aynı).
 * Girdiler, seçili bölüm, kullanım sayıları ve geçmiş cihazda hatırlanır.
 * Hesaplar components/admin/tools/calcUtils.ts'te (web calcUtils.js ile aynı).
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";

import { AdminScreen } from "@/components/admin";
import { PillTabBar, type PillTab } from "@/components/admin/tools/PillTabBar";
import { isoDate } from "@/components/admin/tools/agendaUtils";
import { addDaysIso } from "@/components/admin/tools/calcUtils";
import { CalcActionsContext, type CalcActions } from "@/components/admin/tools/calc/calcKit";
import { CALC_LOG_KEY, cleanLog, pushLog, type CalcKind, type CalcLogEntry } from "@/components/admin/tools/calc/calcLog";
import { CALC_SECTIONS, CalcHistorySheet, CalcMenu } from "@/components/admin/tools/calc/CalcMenu";
import { DatePanel, DiscountPanel, InstallmentPanel, MachinePanel, PercentPanel, SplitPanel, VatPanel } from "@/components/admin/tools/calc/panels";
import { Skeleton, useToast } from "@/components/ui";
import { haptics } from "@/lib/haptics";
import { colors, space } from "@/theme";

const STORE_KEY = "tools:calc:values";
const SECTION_KEY = "tools:calc:section";
const USAGE_KEY = "tools:calc:usage";
/** Eski sürümün hesap makinesi geçmişi; bir kez yeni geçmişe taşınır. */
const OLD_HISTORY_KEY = "tools:calc:history";

/** Web adresindeki ?bolum= → bölüm. */
const SLUGS: Record<string, CalcKind> = {
  makine: "calc",
  kdv: "vat",
  yuzde: "percent",
  iskonto: "discount",
  bolustur: "split",
  taksit: "installment",
  tarih: "date",
};
const KINDS = CALC_SECTIONS.map((s) => s.key);
const DEFAULT_BAR: CalcKind[] = ["calc", "vat", "percent"];
const BAR_SLOTS = 3;

const today = isoDate(new Date());
const DEFAULTS: Record<string, string> = {
  vatAmount: "1000", vatRate: "20", vatMode: "exclude",
  pA: "15", pB: "2400", rPart: "350", rWhole: "1400", cFrom: "1200", cTo: "1500", pMode: "of",
  dPrice: "5000", d1: "10", d2: "", dMode: "discount",
  sTotal: "4200", sPeople: "14", sRound: "5",
  iPrincipal: "60000", iMonths: "6", iRate: "0",
  dtFrom: today, dtTo: addDaysIso(today, 30), dtBase: today, dtAdd: "21", dtMode: "between",
};

/** Çubukta görünecek bölümler: kullanım sırasındaki ilk üçü; seçili olan dışarıdaysa son yuvaya girer. */
function barKinds(order: CalcKind[], current: CalcKind): CalcKind[] {
  const head = order.slice(0, BAR_SLOTS);
  if (head.includes(current)) return head;
  return [...head.slice(0, BAR_SLOTS - 1), current];
}

export default function CalculatorsScreen() {
  const toast = useToast();
  const params = useLocalSearchParams<{ bolum?: string }>();
  const [section, setSection] = useState<CalcKind>("calc");
  const [values, setValues] = useState<Record<string, string>>(DEFAULTS);
  const [order, setOrder] = useState<CalcKind[]>(DEFAULT_BAR);
  const [log, setLog] = useState<CalcLogEntry[]>([]);
  const [ready, setReady] = useState(false);
  const [menu, setMenu] = useState(false);
  const [history, setHistory] = useState(false);
  const usage = useRef<Record<string, number>>({});
  const loaded = useRef(false);
  const primary = useRef<(() => void) | null>(null);

  // Cihazdaki girdiler, bölüm, kullanım sayıları ve geçmiş.
  useEffect(() => {
    void (async () => {
      try {
        const [rawValues, rawSection, rawUsage, rawLog, rawOld] = await Promise.all([
          AsyncStorage.getItem(STORE_KEY),
          AsyncStorage.getItem(SECTION_KEY),
          AsyncStorage.getItem(USAGE_KEY),
          AsyncStorage.getItem(CALC_LOG_KEY),
          AsyncStorage.getItem(OLD_HISTORY_KEY),
        ]);
        if (rawValues) setValues((v) => ({ ...v, ...JSON.parse(rawValues) }));
        usage.current = rawUsage ? JSON.parse(rawUsage) : {};
        const ranked = [...KINDS].sort((a, b) => (usage.current[b] ?? 0) - (usage.current[a] ?? 0) || KINDS.indexOf(a) - KINDS.indexOf(b));
        if (Object.keys(usage.current).length) setOrder(ranked);
        let next = rawLog ? cleanLog(JSON.parse(rawLog)) : [];
        if (rawOld && !next.length) {
          const old = (JSON.parse(rawOld) as { expr: string; result: number }[]).slice(0, 8).reverse();
          for (const item of old) next = pushLog(next, { kind: "calc", title: "Hesap makinesi", summary: String(item.expr), result: String(item.result).replace(".", ",") });
        }
        if (rawOld) void AsyncStorage.removeItem(OLD_HISTORY_KEY).catch(() => undefined);
        setLog(next);
        const slug = typeof params.bolum === "string" ? SLUGS[params.bolum] ?? (KINDS.includes(params.bolum as CalcKind) ? (params.bolum as CalcKind) : null) : null;
        const saved = rawSection && KINDS.includes(rawSection as CalcKind) ? (rawSection as CalcKind) : null;
        setSection(slug ?? saved ?? "calc");
      } catch {
        /* bozuk kayıt — varsayılanlar */
      }
      loaded.current = true;
      setReady(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Açıkken adres değişirse (?bolum=) o bölüme geç.
  useEffect(() => {
    if (!loaded.current || typeof params.bolum !== "string") return;
    const target = SLUGS[params.bolum] ?? (KINDS.includes(params.bolum as CalcKind) ? (params.bolum as CalcKind) : null);
    if (target) setSection(target);
  }, [params.bolum]);

  useEffect(() => {
    if (loaded.current) void AsyncStorage.setItem(STORE_KEY, JSON.stringify(values)).catch(() => undefined);
  }, [values]);
  useEffect(() => {
    if (loaded.current) void AsyncStorage.setItem(CALC_LOG_KEY, JSON.stringify(log)).catch(() => undefined);
  }, [log]);

  const choose = useCallback((key: CalcKind) => {
    setSection(key);
    usage.current = { ...usage.current, [key]: (usage.current[key] ?? 0) + 1 };
    void AsyncStorage.setItem(SECTION_KEY, key).catch(() => undefined);
    void AsyncStorage.setItem(USAGE_KEY, JSON.stringify(usage.current)).catch(() => undefined);
  }, []);

  const set = useCallback((key: string, value: string) => setValues((prev) => ({ ...prev, [key]: value })), []);
  const bind = useCallback(
    (key: string) => ({ value: values[key] ?? "", onChangeText: (text: string) => set(key, text.replace(/[^\d.,-]/g, "")) }),
    [values, set]
  );

  const actions = useMemo<CalcActions>(
    () => ({
      log,
      primary,
      save: (entry) => {
        if (!entry.result.trim() || entry.result === "—") return;
        setLog((list) => pushLog(list, entry));
        toast.show({ message: "Geçmişe kaydedildi.", tone: "success", icon: "bookmark" });
      },
      removeLog: (id) => {
        const prev = log;
        setLog((list) => list.filter((e) => e.id !== id));
        haptics.light();
        toast.show({ message: "Kayıt silindi.", action: { label: "Geri al", onPress: () => setLog(prev) } });
      },
      clearLog: () => {
        const prev = log;
        setLog([]);
        haptics.warning();
        toast.show({ message: "Geçmiş temizlendi.", action: { label: "Geri al", onPress: () => setLog(prev) } });
      },
    }),
    [log, toast]
  );

  const resetValues = () => {
    const before = values;
    setValues({ ...DEFAULTS });
    setMenu(false);
    toast.show({ message: "Örnek değerlere dönüldü.", action: { label: "Geri al", onPress: () => setValues(before) } });
  };

  const barSet = barKinds(order, section);
  const tab = (kind: CalcKind): PillTab<CalcKind | "menu"> => {
    const s = CALC_SECTIONS.find((x) => x.key === kind)!;
    return { key: kind, label: s.short, icon: s.icon, iconOn: s.iconOn };
  };
  const left = barSet.slice(0, 2).map(tab);
  const right: PillTab<CalcKind | "menu">[] = [...barSet.slice(2).map(tab), { key: "menu", label: "Menü", icon: "grid-outline", iconOn: "grid" }];

  const panelProps = { values, set, bind, onHistory: () => setHistory(true) };
  const current = CALC_SECTIONS.find((s) => s.key === section)!;

  return (
    <CalcActionsContext.Provider value={actions}>
      <View style={styles.root}>
        <AdminScreen app="hesap-araclari" title="Hesap araçları" subtitle={`${current.label} · anında, kayıt gerektirmeden`}>
          {!ready ? (
            <View style={styles.skeleton}>
              <Skeleton height={220} radius="xl" />
              <Skeleton height={190} radius="xl" />
              <Skeleton height={150} radius="xl" />
            </View>
          ) : (
            <>
              {section === "calc" ? <MachinePanel onHistory={panelProps.onHistory} /> : null}
              {section === "vat" ? <VatPanel {...panelProps} /> : null}
              {section === "split" ? <SplitPanel {...panelProps} /> : null}
              {section === "percent" ? <PercentPanel {...panelProps} /> : null}
              {section === "discount" ? <DiscountPanel {...panelProps} /> : null}
              {section === "installment" ? <InstallmentPanel {...panelProps} /> : null}
              {section === "date" ? <DatePanel {...panelProps} /> : null}
            </>
          )}
        </AdminScreen>

        <PillTabBar<CalcKind | "menu">
          app="hesap-araclari"
          left={left}
          right={right}
          value={menu ? "menu" : section}
          onSelect={(key) => {
            if (key === "menu") setMenu(true);
            else choose(key);
          }}
          onAdd={() => primary.current?.()}
          addLabel="Sonucu kopyala ve geçmişe kaydet"
          addIcon="copy-outline"
        />

        <CalcMenu
          visible={menu}
          onClose={() => setMenu(false)}
          current={section}
          log={log}
          onPick={(key) => {
            setMenu(false);
            choose(key);
          }}
          onHistory={() => {
            setMenu(false);
            setHistory(true);
          }}
          onReset={resetValues}
          onClear={() => {
            setMenu(false);
            actions.clearLog();
          }}
        />
        <CalcHistorySheet visible={history} onClose={() => setHistory(false)} log={log} onRemove={actions.removeLog} onClear={actions.clearLog} />
      </View>
    </CalcActionsContext.Provider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  skeleton: { gap: space.md },
});
