/**
 * HIZLI EKLE — Muhasebe alt çubuğundaki (+) sayfası.
 *
 * Tek ekranda: büyük tutar + sayı tuşları, Gelir | Gider | Virman anahtarı
 * (renk yeşil / kırmızı / mor kayar), en çok kullanılan kategori çipleri,
 * Bugün / Dün / Seç tarih çipleri, hesap çipleri ve tek dokunuşluk Kaydet.
 * Varsayılanlar: ödendi, KDV %0, yöntem hesabın bağlı yöntemi (yoksa nakit).
 * "Ayrıntı ekle" açılınca açıklama, cari, KDV, bekleyen + vade, belge no ve not
 * görünür (LedgerEntrySheet ile aynı gövde alanları).
 *
 * Kaydet = createLedgerEntry (gelir/gider) ya da createTransfer (virman);
 * ilgili sorgular tazelenir, başarıda yeşil tik oynar ve "Geri al" eylemli
 * toast açılır. Yeni uç nokta yoktur.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { DateSheet } from "@/components/admin";
import { BottomSheet, Input, SegmentedControl, Touchable, useReduceMotion, useToast } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { formatDate } from "@/lib/admin/format";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import {
  LEDGER_METHODS,
  LEDGER_STATUS_BY_TYPE,
  PRESET_CATEGORIES,
  VAT_RATES,
  addDays,
  canManageAccount,
  canPostAccount,
  createLedgerEntry,
  createTransfer,
  getLedger,
  ledgerPeriodRange,
  listAccounts,
  money,
  removeLedgerEntry,
  removeTransfer,
  todayKey,
  type FinanceAccount,
  type LedgerStatus,
} from "@/lib/api/admin/accounting";
import { colors, hairline, radius, space, spring, textScale, type } from "@/theme";

import type { QuickAddOptions, QuickKind } from "./QuickAddContext";

const APP = TOOL_APPS.muhasebe;
const LAST_ACCOUNT_KEY = "muhasebe:quickadd:account";
const MAX_INT_DIGITS = 9;

const KINDS: { key: QuickKind; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: "income", label: "Gelir", icon: "arrow-down" },
  { key: "expense", label: "Gider", icon: "arrow-up" },
  { key: "transfer", label: "Virman", icon: "swap-horizontal" },
];

/** Türün imza rengi: dolgu (düğme, anahtar), sönük zemin ve metin. */
const kindTone = (kind: QuickKind) =>
  kind === "income"
    ? { fill: APP.accent, dim: colors.winDim, text: colors.win }
    : kind === "expense"
      ? { fill: colors.danger, dim: colors.dangerDim, text: colors.danger }
      : { fill: colors.brand, dim: colors.brandDim, text: colors.brand };

/** "1250,5" → "1.250,5" (yazım sırasında virgül ve ondalık korunur). */
function displayAmount(raw: string): string {
  if (!raw) return "0";
  const [int, dec] = raw.split(",");
  const grouped = (int || "0").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return dec === undefined ? grouped : `${grouped},${dec}`;
}
const amountOf = (raw: string) => {
  const n = Number(raw.replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
};

function pressKey(raw: string, key: string): string {
  if (key === "back") return raw.slice(0, -1);
  if (key === "clear") return "";
  if (key === ",") return raw.includes(",") ? raw : `${raw || "0"},`;
  const [int, dec] = raw.split(",");
  if (dec !== undefined) return dec.length >= 2 ? raw : `${raw}${key}`;
  if ((int || "").length >= MAX_INT_DIGITS) return raw;
  return int === "0" || int === "" ? key : `${raw}${key}`;
}

interface Props {
  visible: boolean;
  nonce: number;
  options: QuickAddOptions;
  onClose: () => void;
}

export function QuickAddSheet({ visible, nonce, options, onClose }: Props) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Yeni kayıt" snap="full" scrollable={false}>
      {/* İçerik her açılışta sıfırdan kurulur (tutar, seçimler). */}
      <QuickAddBody key={nonce} open={visible} options={options} onClose={onClose} />
    </BottomSheet>
  );
}

function QuickAddBody({ open, options, onClose }: { open: boolean; options: QuickAddOptions; onClose: () => void }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const reduce = useReduceMotion();

  const [kind, setKind] = useState<QuickKind>(options.kind || "expense");
  const [raw, setRaw] = useState("");
  const [category, setCategory] = useState("");
  const [dayChoice, setDayChoice] = useState<"today" | "yesterday" | "custom">("today");
  const [customDay, setCustomDay] = useState<string | null>(null);
  const [datePicker, setDatePicker] = useState(false);
  const [accountId, setAccountId] = useState<number | null | undefined>(options.accountId);
  const [toId, setToId] = useState<number | null>(null);
  const [details, setDetails] = useState(false);
  const [typing, setTyping] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const toggleY = useRef(0);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [description, setDescription] = useState("");
  const [party, setParty] = useState("");
  const [vat, setVat] = useState("0");
  const [status, setStatus] = useState<LedgerStatus>("paid");
  const [dueDay, setDueDay] = useState<string | null>(null);
  const [duePicker, setDuePicker] = useState(false);
  const [method, setMethod] = useState<string | null>(null);
  const [documentNo, setDocumentNo] = useState("");
  const [note, setNote] = useState("");

  const range = useMemo(() => ledgerPeriodRange("this_month", new Date()), []);
  const ledger = useQuery({
    queryKey: ["admin", "ledger", range.from, range.to],
    queryFn: () => getLedger({ from: range.from || undefined, to: range.to || undefined }),
    enabled: open,
    staleTime: 60_000,
  });
  const accountsQuery = useQuery({
    queryKey: ["admin", "finance", "accounts", "postable"],
    queryFn: () => listAccounts({ postable: true }),
    enabled: open,
    retry: false,
    staleTime: 60_000,
  });
  const postable = useMemo(() => (accountsQuery.data?.items || []).filter((a) => !a.archived && canPostAccount(a)), [accountsQuery.data]);
  const manageable = useMemo(() => postable.filter(canManageAccount), [postable]);

  /* Hesap varsayılanı: son kullanılan, yoksa ilk kişisel/ilk hesap. */
  const defaulted = useRef(options.accountId != null);
  useEffect(() => {
    if (defaulted.current || !postable.length) return;
    defaulted.current = true;
    AsyncStorage.getItem(LAST_ACCOUNT_KEY)
      .then((v) => {
        const found = v ? postable.find((a) => String(a.id) === v) : null;
        setAccountId((found || postable.find((a) => a.scope === "personal") || postable[0]).id);
      })
      .catch(() => setAccountId(postable[0].id));
  }, [postable]);

  /* Virman: kaynak / hedef varsayılanları. */
  const from = kind === "transfer" ? (manageable.find((a) => a.id === accountId) || manageable[0]) : undefined;
  const to = kind === "transfer" ? manageable.find((a) => a.id === toId && a.id !== from?.id) || manageable.find((a) => a.id !== from?.id) : undefined;

  /* Kategori çipleri: bu ayki kullanım sayısına göre, eksik kalanı hazır kategorilerle doldur. */
  const categories = useMemo(() => {
    if (kind === "transfer") return [];
    const used = (ledger.data?.summary?.categories || []).filter((c) => c.type === kind && c.name).sort((a, b) => b.count - a.count).map((c) => c.name);
    return [...new Set([...used, ...PRESET_CATEGORIES[kind]])].slice(0, 8);
  }, [ledger.data, kind]);

  const day = dayChoice === "today" ? todayKey() : dayChoice === "yesterday" ? addDays(todayKey(), -1) : customDay || todayKey();
  const amount = amountOf(raw);
  const tone = kindTone(kind);
  const transferOk = kind !== "transfer" || Boolean(from && to);
  const canSave = amount > 0 && transferOk && !busy && !done;

  /* Tutar her tuşta hafifçe "atlar"; hesap seçimi türe göre sıfırlanır. */
  const bump = useRef(new Animated.Value(1)).current;
  const tap = (key: string) => {
    setRaw((r) => pressKey(r, key));
    if (!reduce) {
      bump.setValue(1.06);
      Animated.spring(bump, { toValue: 1, ...spring.press }).start();
    }
  };

  const shake = useRef(new Animated.Value(0)).current;
  const reject = (message: string) => {
    toast.show({ message, tone: "warn" });
    if (reduce) return;
    Animated.sequence([-8, 8, -5, 5, 0].map((x) => Animated.timing(shake, { toValue: x, duration: 50, useNativeDriver: true }))).start();
  };

  const tick = useRef(new Animated.Value(0)).current;
  const finish = (message: string, undo: () => Promise<unknown>) => {
    setDone(true);
    tick.setValue(0);
    if (reduce) tick.setValue(1);
    else Animated.spring(tick, { toValue: 1, ...spring.pop }).start();
    setTimeout(() => {
      onClose();
      toast.show({
        message,
        tone: "success",
        icon: "checkmark-circle",
        duration: 5000,
        action: {
          label: "Geri al",
          onPress: () => {
            undo()
              .then(() => invalidate())
              .catch((e) => toast.show({ message: errorText(e), tone: "danger" }));
          },
        },
      });
    }, reduce ? 150 : 800);
  };
  const invalidate = () => {
    for (const key of [["admin", "ledger"], ["admin", "finance"], ["admin", "tools"]]) void queryClient.invalidateQueries({ queryKey: key });
  };

  const save = async () => {
    if (busy || done) return;
    if (!(amount > 0)) return reject("Önce tutarı girin.");
    setBusy(true);
    try {
      if (kind === "transfer") {
        if (!from || !to) return reject("Virman için iki farklı hesap seçin.");
        const res = await createTransfer({ from_account_id: from.id, to_account_id: to.id, amount, date: day, note: note.trim() || description.trim() || null });
        invalidate();
        finish(`${money(amount)} virman: ${from.name} → ${to.name}`, () => removeTransfer(res.item.id));
      } else {
        const picked = postable.find((a) => a.id === accountId);
        const linked = picked?.linked_method && LEDGER_METHODS.some((m) => m.key === picked.linked_method) ? picked.linked_method : "cash";
        const res = await createLedgerEntry({
          type: kind,
          amount,
          vat_rate: Number(vat) || 0,
          category,
          party: party.trim(),
          description: description.trim(),
          entry_date: day,
          due_date: status === "pending" ? dueDay : null,
          status,
          method: method || linked,
          document_no: documentNo.trim(),
          note: note.trim(),
          account_id: picked ? picked.id : null,
        });
        if (picked) AsyncStorage.setItem(LAST_ACCOUNT_KEY, String(picked.id)).catch(() => undefined);
        invalidate();
        const label = kind === "income" ? "gelir" : "gider";
        finish(`${money(amount)} ${label} kaydedildi${category ? `: ${category}` : ""}.`, () => removeLedgerEntry(res.item.id));
      }
    } catch (e) {
      toast.show({ message: errorText(e), tone: "danger" });
    } finally {
      setBusy(false);
    }
  };

  const switchKind = (next: QuickKind) => {
    if (next === kind) return;
    setKind(next);
    setCategory("");
    if (next !== "income" && next !== "expense") return;
    setStatus("paid");
  };

  const statusLabels = LEDGER_STATUS_BY_TYPE[kind === "income" ? "income" : "expense"];

  return (
    <View style={styles.fill}>
      <ScrollView ref={scrollRef} style={styles.fill} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <KindSwitch kind={kind} onChange={switchKind} />

        <Animated.View style={[styles.amountBox, { backgroundColor: tone.dim, transform: [{ translateX: shake }] }]}>
          <Text style={[styles.amountLabel, { color: tone.text }]} {...textScale.badge}>
            {kind === "income" ? "GELİR TUTARI" : kind === "expense" ? "GİDER TUTARI" : "VİRMAN TUTARI"}
          </Text>
          <Animated.View style={[styles.amountRow, { transform: [{ scale: bump }] }]}>
            <Text
              style={[styles.amount, { color: raw ? tone.text : colors.textTertiary }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              accessibilityLabel={`Tutar ${displayAmount(raw)} lira`}
              {...textScale.badge}
            >
              {displayAmount(raw)}
            </Text>
            <Text style={[styles.currency, { color: raw ? tone.text : colors.textTertiary }]} {...textScale.badge}>
              ₺
            </Text>
          </Animated.View>
        </Animated.View>

        {kind === "transfer" ? (
          <>
            <Group label="Kaynak hesap" scroll>
              {manageable.map((a) => (
                <Pill key={a.id} label={a.name} selected={from?.id === a.id} tone={tone} onPress={() => setAccountId(a.id)} />
              ))}
            </Group>
            <View style={styles.arrow}>
              <Ionicons name="arrow-down" size={18} color={tone.text} />
            </View>
            <Group label="Hedef hesap" scroll>
              {manageable.filter((a) => a.id !== from?.id).map((a) => (
                <Pill key={a.id} label={a.name} selected={to?.id === a.id} tone={tone} onPress={() => setToId(a.id)} />
              ))}
            </Group>
            {manageable.length < 2 ? <Text style={styles.warn} {...textScale.long}>Virman için yönetebildiğiniz en az iki hesap gerekir.</Text> : null}
          </>
        ) : (
          <Group label="Kategori" scroll>
            {categories.map((c) => (
              <Pill key={c} label={c} selected={category === c} tone={tone} onPress={() => setCategory(category === c ? "" : c)} />
            ))}
          </Group>
        )}

        <Group label="Tarih">
          <Pill label="Bugün" selected={dayChoice === "today"} tone={tone} onPress={() => setDayChoice("today")} />
          <Pill label="Dün" selected={dayChoice === "yesterday"} tone={tone} onPress={() => setDayChoice("yesterday")} />
          <Pill
            label={dayChoice === "custom" && customDay ? formatDate(customDay) : "Seç"}
            icon="calendar-outline"
            selected={dayChoice === "custom"}
            tone={tone}
            onPress={() => setDatePicker(true)}
          />
        </Group>

        {kind !== "transfer" ? (
          <Group label="Hesap" scroll>
            {postable.map((a) => (
              <Pill key={a.id} label={a.name} selected={accountId === a.id} tone={tone} onPress={() => setAccountId(a.id)} />
            ))}
            <Pill label="Hesapsız" selected={accountId === null} tone={tone} onPress={() => setAccountId(null)} />
          </Group>
        ) : null}

        <Touchable
          feedback="row"
          haptic="selection"
          onPress={() => {
            setDetails((v) => !v);
            // Açılınca alanlar görünür olsun: "Ayrıntı" satırı üste kayar.
            if (!details) setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, toggleY.current - space.sm), animated: true }), 60);
          }}
          onLayout={(e) => {
            toggleY.current = e.nativeEvent.layout.y;
          }}
          style={styles.detailsToggle}
          accessibilityRole="button"
          accessibilityState={{ expanded: details }}
          accessibilityLabel="Ayrıntı ekle"
        >
          <Ionicons name={details ? "chevron-up" : "chevron-down"} size={18} color={APP.accent} />
          <Text style={[styles.detailsText, { color: APP.accent }]} {...textScale.dense}>
            {details ? "Ayrıntıyı gizle" : "Ayrıntı ekle"}
          </Text>
          <Text style={styles.detailsHint} numberOfLines={1} {...textScale.dense}>
            {kind === "transfer" ? "not" : "açıklama, cari, KDV, vade…"}
          </Text>
        </Touchable>

        {details ? (
          <View style={styles.details}>
            {kind === "transfer" ? (
              <Input label="Not" value={note} onChangeText={setNote} placeholder="Ör. Kasım il payı merkeze" maxLength={255} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} />
            ) : (
              <>
                <Input label="Açıklama" value={description} onChangeText={setDescription} placeholder={kind === "income" ? "Ör. Ekim ayı saha kirası tahsilatı" : "Ör. 12. hafta hakem ödemesi"} maxLength={255} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} />
                <Input label="Cari (kişi / firma)" value={party} onChangeText={setParty} placeholder="Ör. Örnek Spor Kulübü" maxLength={120} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} />
                <View style={styles.field}>
                  <Text style={styles.groupLabel} {...textScale.badge}>KDV</Text>
                  <SegmentedControl items={VAT_RATES.map((r) => ({ key: String(r), label: `%${r}` }))} value={vat} onChange={setVat} />
                </View>
                <View style={styles.field}>
                  <Text style={styles.groupLabel} {...textScale.badge}>DURUM</Text>
                  <SegmentedControl
                    items={[{ key: "paid", label: statusLabels.paid }, { key: "pending", label: statusLabels.pending }]}
                    value={status}
                    onChange={(k) => setStatus(k as LedgerStatus)}
                  />
                </View>
                {status === "pending" ? (
                  <Touchable feedback="row" onPress={() => setDuePicker(true)} style={styles.dueRow} accessibilityRole="button" accessibilityLabel="Vade tarihi seç">
                    <Ionicons name="calendar-outline" size={18} color={colors.textSecondary} />
                    <Text style={styles.dueText} {...textScale.dense}>
                      {dueDay ? `Vade ${formatDate(dueDay)}` : "Vade tarihi seç"}
                    </Text>
                  </Touchable>
                ) : null}
                <View style={styles.field}>
                  <Text style={styles.groupLabel} {...textScale.badge}>ÖDEME YÖNTEMİ</Text>
                  <View style={styles.wrap}>
                    {LEDGER_METHODS.map((m) => {
                      const picked = postable.find((a) => a.id === accountId);
                      const effective = method || (picked?.linked_method && LEDGER_METHODS.some((x) => x.key === picked.linked_method) ? picked.linked_method : "cash");
                      return <Pill key={m.key} label={m.label} selected={effective === m.key} tone={tone} onPress={() => setMethod(m.key)} />;
                    })}
                  </View>
                </View>
                <Input label="Belge / fatura no" value={documentNo} onChangeText={setDocumentNo} maxLength={60} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} />
                <Input label="Not" value={note} onChangeText={setNote} multiline onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} />
              </>
            )}
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        {!(details && typing) ? <Keypad onKey={tap} /> : null}
        <Touchable
          feedback="button"
          haptic="success"
          onPress={() => (canSave ? void save() : amount > 0 ? undefined : reject("Önce tutarı girin."))}
          disabled={busy || done}
          style={[styles.save, { backgroundColor: tone.fill }, !canSave ? styles.saveOff : null]}
          accessibilityRole="button"
          accessibilityLabel={kind === "transfer" ? "Aktar" : "Kaydet"}
          accessibilityState={{ disabled: !canSave }}
        >
          <Ionicons name={kind === "transfer" ? "swap-horizontal" : "checkmark"} size={20} color={APP.onAccent} />
          <Text style={[styles.saveText, { color: APP.onAccent }]} {...textScale.dense}>
            {busy ? "Kaydediliyor…" : kind === "transfer" ? "Aktar" : "Kaydet"}
          </Text>
        </Touchable>
      </View>

      {done ? (
        <View style={styles.doneVeil} pointerEvents="none">
          <Animated.View
            style={[
              styles.doneBadge,
              { backgroundColor: tone.fill, opacity: tick, transform: [{ scale: tick.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] },
            ]}
          >
            <Ionicons name="checkmark" size={56} color={APP.onAccent} />
          </Animated.View>
        </View>
      ) : null}

      <DateSheet
        visible={datePicker}
        onClose={() => setDatePicker(false)}
        title="İşlem tarihi"
        value={customDay || todayKey()}
        onSelect={(v) => {
          if (v) {
            setCustomDay(v.slice(0, 10));
            setDayChoice("custom");
          }
        }}
      />
      <DateSheet visible={duePicker} onClose={() => setDuePicker(false)} title="Vade tarihi" value={dueDay} clearable onSelect={(v) => setDueDay(v ? v.slice(0, 10) : null)} />
    </View>
  );
}

/* ───────────────────────── parçalar ───────────────────────── */

/** Gelir | Gider | Virman: renkli başparmak yaylanarak kayar. */
function KindSwitch({ kind, onChange }: { kind: QuickKind; onChange: (k: QuickKind) => void }) {
  const reduce = useReduceMotion();
  const [width, setWidth] = useState(0);
  const index = KINDS.findIndex((k) => k.key === kind);
  const x = useRef(new Animated.Value(0)).current;
  const cell = width > 0 ? (width - SWITCH_PAD * 2) / KINDS.length : 0;
  useEffect(() => {
    if (!cell) return;
    if (reduce) x.setValue(index * cell);
    else Animated.spring(x, { toValue: index * cell, ...spring.slide }).start();
  }, [index, cell, reduce, x]);
  const tone = kindTone(kind);
  return (
    <View style={styles.switch} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessibilityRole="tablist">
      {cell ? <Animated.View style={[styles.thumb, { width: cell, backgroundColor: tone.fill, transform: [{ translateX: x }] }]} /> : null}
      {KINDS.map((k) => {
        const on = k.key === kind;
        return (
          <Touchable
            key={k.key}
            feedback="none"
            haptic="selection"
            onPress={() => onChange(k.key)}
            style={styles.switchItem}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={k.label}
          >
            <Ionicons name={k.icon} size={16} color={on ? APP.onAccent : colors.textSecondary} />
            <Text style={[styles.switchText, { color: on ? APP.onAccent : colors.textSecondary }]} {...textScale.dense}>
              {k.label}
            </Text>
          </Touchable>
        );
      })}
    </View>
  );
}
const SWITCH_PAD = space.xs;

/** Çip grubu: `scroll` ile tek satır yatay kayar (dikey alanı korur), yoksa sarar. */
function Group({ label, children, scroll }: { label: string; children: React.ReactNode; scroll?: boolean }) {
  return (
    <View style={styles.field}>
      <Text style={styles.groupLabel} {...textScale.badge}>
        {label.toLocaleUpperCase("tr-TR")}
      </Text>
      {scroll ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.scrollRow} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={styles.wrap}>{children}</View>
      )}
    </View>
  );
}

function Pill({ label, selected, tone, onPress, icon }: { label: string; selected: boolean; tone: ReturnType<typeof kindTone>; onPress: () => void; icon?: keyof typeof Ionicons.glyphMap }) {
  const style: StyleProp<ViewStyle> = [styles.pill, selected ? { backgroundColor: tone.dim, borderColor: tone.text } : null];
  return (
    <Touchable
      feedback="chip"
      haptic="selection"
      onPress={onPress}
      hitSlop={space.xs}
      style={style}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
    >
      {icon ? <Ionicons name={icon} size={15} color={selected ? tone.text : colors.textSecondary} /> : null}
      <Text style={[styles.pillText, { color: selected ? tone.text : colors.textPrimary }]} numberOfLines={1} {...textScale.dense}>
        {label}
      </Text>
    </Touchable>
  );
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "back"] as const;

function Keypad({ onKey }: { onKey: (key: string) => void }) {
  return (
    <View style={styles.keypad}>
      {KEYS.map((k) => (
        <Touchable
          key={k}
          feedback="row"
          haptic="selection"
          onPress={() => onKey(k)}
          onLongPress={k === "back" ? () => onKey("clear") : undefined}
          style={styles.key}
          accessibilityRole="button"
          accessibilityLabel={k === "back" ? "Sil" : k === "," ? "Virgül" : k}
        >
          {k === "back" ? <Ionicons name="backspace-outline" size={24} color={colors.textPrimary} /> : <Text style={styles.keyText} {...textScale.badge}>{k}</Text>}
        </Touchable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: space.lg, paddingTop: space.xs, paddingBottom: space.md, gap: space.m },
  switch: { flexDirection: "row", padding: SWITCH_PAD, borderRadius: radius.pill, backgroundColor: colors.surface2, borderWidth: hairline, borderColor: colors.border },
  thumb: { position: "absolute", top: SWITCH_PAD, bottom: SWITCH_PAD, left: SWITCH_PAD, borderRadius: radius.pill },
  switchItem: { flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.xs },
  switchText: { ...type.h4 },
  amountBox: { alignItems: "center", gap: space.xxs, paddingVertical: space.lg, paddingHorizontal: space.lg, borderRadius: radius.xxl },
  amountLabel: { ...type.micro },
  amountRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "center", gap: space.sm, maxWidth: "100%" },
  amount: { ...type.scoreHero, flexShrink: 1 },
  currency: { ...type.metric },
  field: { gap: space.xs },
  groupLabel: { ...type.overline, color: colors.textTertiary },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  bleed: { marginHorizontal: -space.lg },
  scrollRow: { flexDirection: "row", gap: space.sm, paddingHorizontal: space.lg },
  pill: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: hairline,
    borderColor: colors.border,
    backgroundColor: colors.surface1,
  },
  pillText: { ...type.label },
  arrow: { alignItems: "center", marginVertical: -space.xs },
  warn: { ...type.caption, color: colors.warn },
  detailsToggle: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.xs },
  detailsText: { ...type.label },
  detailsHint: { ...type.caption, color: colors.textTertiary, flex: 1 },
  details: { gap: space.lg },
  dueRow: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.md, borderRadius: radius.md, backgroundColor: colors.surface2, borderWidth: hairline, borderColor: colors.border },
  dueText: { ...type.body, color: colors.textPrimary },
  footer: { gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.sm, borderTopWidth: hairline, borderTopColor: colors.separator, backgroundColor: colors.surface1 },
  keypad: { flexDirection: "row", flexWrap: "wrap", gap: space.xs, paddingBottom: space.xs },
  key: { flexBasis: "30%", flexGrow: 1, height: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.lg, backgroundColor: colors.surface2 },
  keyText: { ...type.metric, color: colors.textPrimary },
  save: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm, borderRadius: radius.pill },
  saveOff: { opacity: 0.4 },
  saveText: { ...type.h3 },
  doneVeil: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", backgroundColor: colors.overlay },
  doneBadge: { width: 112, height: 112, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
});
