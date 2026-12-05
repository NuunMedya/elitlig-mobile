/**
 * HESAP ARAÇLARI BÖLÜMLERİ — her hesaplayıcı: büyük giriş, sayarak gelen
 * sonuç sahnesi (kopyala · paylaş · kaydet), dokununca kopyalanan ayrıntı
 * satırları ve bu hesaplayıcının kaydedilenleri. Hesaplar calcUtils.ts'te
 * (web calcUtils.js ile aynı).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";

import { DateField, SegmentField } from "@/components/admin";
import { MiniTrend } from "@/components/admin/tools/charts/MiniTrend";
import {
  addDaysIso,
  dateDiff,
  discountChain,
  evaluate,
  installment,
  installmentPlan,
  num,
  percentChange,
  percentOf,
  ratioPercent,
  splitCost,
  vat,
} from "@/components/admin/tools/calcUtils";
import { Reveal, Touchable } from "@/components/ui";
import { haptics } from "@/lib/haptics";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { formatMoney, formatNumber } from "@/lib/admin/format";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { BigField, CalcCard, CalcLogList, PresetRow, ResultHero, ResultLine, ResultLines, SplitBar, useCalcActions, useCopy } from "./calcKit";

const APP = TOOL_APPS["hesap-araclari"];

export interface PanelProps {
  values: Record<string, string>;
  set: (key: string, value: string) => void;
  bind: (key: string) => { value: string; onChangeText: (t: string) => void };
  onHistory: () => void;
}

/** Panoya düz sayı (Türkçe ondalık): "1234,5". */
const plain = (n: number) => String(Math.round((Number(n) || 0) * 100) / 100).replace(".", ",");
const pct = (n: number) => `%${formatNumber(n)}`;

/* ═══════════════════════════ KDV ═══════════════════════════ */

export function VatPanel({ values, set, bind, onHistory }: PanelProps) {
  const mode = values.vatMode === "include" ? "include" : "exclude";
  const v = vat(values.vatAmount, values.vatRate, mode);
  const rate = num(values.vatRate);
  const preset = ["1", "10", "20"].includes(String(values.vatRate).trim());
  const heroNet = mode === "include";
  const hero = heroNet ? v.net : v.gross;
  const summary = `${formatMoney(num(values.vatAmount))} ${mode === "include" ? "KDV dahil" : "+"} %${formatNumber(rate)} KDV`;
  const share = `KDV hesabı: ${summary}\nMatrah ${formatMoney(v.net)} · KDV ${formatMoney(v.vat)} · Toplam ${formatMoney(v.gross)}`;
  return (
    <>
      <Reveal index={0}>
        <ResultHero
          icon="receipt-outline"
          overline={`KDV · %${formatNumber(rate)}`}
          label={heroNet ? "Matrah (KDV hariç)" : "Toplam (KDV dahil)"}
          value={hero}
          format={(x) => formatMoney(x)}
          caption={`KDV ${formatMoney(v.vat)}`}
          entry={{ kind: "vat", summary, result: formatMoney(hero) }}
          copyText={plain(hero)}
          shareText={share}
          tone="accent"
        >
          <SplitBar ratio={v.gross ? v.vat / v.gross : 0} color={APP.accent} label={`Toplamın yüzde ${formatNumber(v.gross ? (v.vat / v.gross) * 100 : 0)} kadarı KDV`} />
        </ResultHero>
      </Reveal>
      <Reveal index={1}>
        <CalcCard title="KDV hesaplama" subtitle="Tutarın KDV'sini ekleyin ya da içinden ayırın">
          <SegmentField
            value={mode}
            onChange={(m) => set("vatMode", m)}
            options={[
              { key: "exclude", label: "Hariç → dahil" },
              { key: "include", label: "Dahil → hariç" },
            ]}
          />
          <BigField label={mode === "include" ? "KDV dahil tutar" : "KDV hariç tutar"} suffix="₺" {...bind("vatAmount")} />
          <PresetRow
            label="Hazır KDV oranları"
            value={String(values.vatRate)}
            onPick={(r) => set("vatRate", r)}
            items={[
              { key: "1", label: "%1" },
              { key: "10", label: "%10" },
              { key: "20", label: "%20" },
            ]}
          />
          <BigField label="Özel oran" suffix="%" value={preset ? "" : values.vatRate} placeholder="—" onChangeText={(t) => set("vatRate", t)} />
        </CalcCard>
      </Reveal>
      <Reveal index={2}>
        <ResultLines>
          <ResultLine first label="Matrah (KDV hariç)" value={formatMoney(v.net)} copyText={plain(v.net)} />
          <ResultLine label={`KDV (%${formatNumber(rate)})`} value={formatMoney(v.vat)} copyText={plain(v.vat)} />
          <ResultLine label="Toplam (KDV dahil)" value={formatMoney(v.gross)} copyText={plain(v.gross)} />
        </ResultLines>
      </Reveal>
      <Reveal index={3}>
        <CalcLogList kind="vat" onMore={onHistory} />
      </Reveal>
    </>
  );
}

/* ═══════════════════════════ BÖLÜŞTÜR ═══════════════════════════ */

export function SplitPanel({ values, set, bind, onHistory }: PanelProps) {
  const split = splitCost(values.sTotal, values.sPeople, values.sRound);
  const people = Math.max(0, Math.floor(num(values.sPeople)));
  const total = num(values.sTotal);
  const summary = `${formatMoney(total)} · ${people} kişi${num(values.sRound) > 0 ? ` · ${formatMoney(num(values.sRound))} yukarı yuvarla` : ""}`;
  const share = `Masraf bölüştürme: ${summary}\nKişi başı ${formatMoney(split.perPerson)} · Toplanacak ${formatMoney(split.collected)}`;
  const dots = Math.min(people, 30);
  return (
    <>
      <Reveal index={0}>
        <ResultHero
          icon="people-outline"
          overline={`Masraf bölüştürme · ${people} kişi`}
          label="Kişi başı"
          value={split.perPerson}
          format={(x) => formatMoney(x)}
          caption={split.exact != null && split.exact !== split.perPerson ? `Tam pay ${formatMoney(split.exact)}` : people ? "Tam bölünüyor" : "Kişi sayısını girin"}
          entry={{ kind: "split", summary, result: formatMoney(split.perPerson) }}
          copyText={plain(split.perPerson)}
          shareText={share}
        >
          {dots ? (
            <View style={styles.dots} accessibilityLabel={`${people} kişi`}>
              {Array.from({ length: dots }, (_, i) => (
                <View key={i} style={styles.dot} />
              ))}
            </View>
          ) : null}
        </ResultHero>
      </Reveal>
      <Reveal index={1}>
        <CalcCard title="Masraf / aidat bölüştürme" subtitle="Saha, hakem, forma… kişi başı düşen pay">
          <BigField label="Toplam masraf" suffix="₺" {...bind("sTotal")} />
          <View style={styles.row}>
            <BigField label="Kişi sayısı" integer flex {...bind("sPeople")} />
            <BigField label="Yukarı yuvarla" suffix="₺" flex {...bind("sRound")} />
          </View>
          <PresetRow
            label="Hazır kişi sayıları"
            value={String(values.sPeople)}
            onPick={(n) => set("sPeople", n)}
            items={[10, 12, 14, 16, 18, 22].map((n) => ({ key: String(n), label: `${n} kişi` }))}
          />
        </CalcCard>
      </Reveal>
      <Reveal index={2}>
        <ResultLines>
          <ResultLine first label="Kişi başı" value={formatMoney(split.perPerson)} copyText={plain(split.perPerson)} />
          <ResultLine label="Toplanacak" value={formatMoney(split.collected)} copyText={plain(split.collected)} />
          <ResultLine label={split.surplus >= 0 ? "Kasada kalan" : "Eksik"} value={formatMoney(Math.abs(split.surplus))} tone={split.surplus < 0 ? "danger" : undefined} />
        </ResultLines>
      </Reveal>
      <Reveal index={3}>
        <CalcLogList kind="split" onMore={onHistory} />
      </Reveal>
    </>
  );
}

/* ═══════════════════════════ YÜZDE ═══════════════════════════ */

type PercentMode = "of" | "ratio" | "change";

export function PercentPanel({ values, set, bind, onHistory }: PanelProps) {
  const mode: PercentMode = values.pMode === "ratio" || values.pMode === "change" ? values.pMode : "of";
  const of = percentOf(values.pA, values.pB);
  const ratio = ratioPercent(values.rPart, values.rWhole);
  const change = percentChange(values.cFrom, values.cTo);

  let hero: { label: string; value: number; format: (x: number) => string; summary: string; result: string; copy: string; tone?: "win" | "danger"; caption: string; overline: string };
  if (mode === "of") {
    const summary = `${formatNumber(num(values.pB))} sayısının %${formatNumber(num(values.pA))} kadarı`;
    hero = { label: "Sonuç", value: of, format: (x) => formatNumber(Math.round(x * 100) / 100), summary, result: formatNumber(of), copy: plain(of), caption: summary, overline: "Bir sayının yüzdesi" };
  } else if (mode === "ratio") {
    const summary = `${formatNumber(num(values.rPart))} sayısı ${formatNumber(num(values.rWhole))} sayısının yüzde kaçı`;
    hero = { label: "Yüzde", value: ratio, format: (x) => pct(Math.round(x * 100) / 100), summary, result: pct(ratio), copy: plain(ratio), caption: summary, overline: "Kaçta kaçı" };
  } else {
    const summary = `${formatNumber(num(values.cFrom))} → ${formatNumber(num(values.cTo))} değişim`;
    hero = {
      label: change >= 0 ? "Artış" : "Azalış",
      value: change,
      format: (x) => `${x >= 0 ? "+" : "−"}%${formatNumber(Math.abs(Math.round(x * 100) / 100))}`,
      summary,
      result: `${change >= 0 ? "+" : "−"}%${formatNumber(Math.abs(change))}`,
      copy: plain(change),
      tone: change >= 0 ? "win" : "danger",
      caption: summary,
      overline: "Yüzde değişim",
    };
  }

  return (
    <>
      <Reveal index={0}>
        <ResultHero
          icon="pie-chart-outline"
          overline={hero.overline}
          label={hero.label}
          value={hero.value}
          format={hero.format}
          caption={hero.caption}
          entry={{ kind: "percent", summary: hero.summary, result: hero.result }}
          copyText={hero.copy}
          shareText={`Yüzde hesabı: ${hero.summary} = ${hero.result}`}
          tone={hero.tone}
        />
      </Reveal>
      <Reveal index={1}>
        <CalcCard title="Yüzde hesapları" subtitle="Üç sık soru; birini seçin">
          <SegmentField
            value={mode}
            onChange={(m) => set("pMode", m)}
            options={[
              { key: "of", label: "Yüzdesi" },
              { key: "ratio", label: "Yüzde kaçı" },
              { key: "change", label: "Değişim" },
            ]}
          />
          {mode === "of" ? (
            <View style={styles.row}>
              <BigField label="Sayı" flex {...bind("pB")} />
              <BigField label="Yüzde" suffix="%" flex {...bind("pA")} />
            </View>
          ) : null}
          {mode === "ratio" ? (
            <View style={styles.row}>
              <BigField label="Parça" flex {...bind("rPart")} />
              <BigField label="Bütün" flex {...bind("rWhole")} />
            </View>
          ) : null}
          {mode === "change" ? (
            <View style={styles.row}>
              <BigField label="Eski değer" flex {...bind("cFrom")} />
              <BigField label="Yeni değer" flex {...bind("cTo")} />
            </View>
          ) : null}
        </CalcCard>
      </Reveal>
      <Reveal index={2}>
        <ResultLines>
          <ResultLine first label={`${formatNumber(num(values.pB))} sayısının %${formatNumber(num(values.pA))} kadarı`} value={formatNumber(of)} copyText={plain(of)} />
          <ResultLine label={`${formatNumber(num(values.rPart))} / ${formatNumber(num(values.rWhole))} yüzde kaçı`} value={pct(ratio)} copyText={plain(ratio)} />
          <ResultLine
            label={`${formatNumber(num(values.cFrom))} → ${formatNumber(num(values.cTo))} değişim`}
            value={`${change >= 0 ? "+" : "−"}%${formatNumber(Math.abs(change))}`}
            copyText={plain(change)}
            tone={change >= 0 ? "win" : "danger"}
          />
        </ResultLines>
      </Reveal>
      <Reveal index={3}>
        <CalcLogList kind="percent" onMore={onHistory} />
      </Reveal>
    </>
  );
}

/* ═══════════════════════════ İSKONTO / ZAM ═══════════════════════════ */

export function DiscountPanel({ values, set, bind, onHistory }: PanelProps) {
  const mode = values.dMode === "markup" ? "markup" : "discount";
  const rates = [values.d1, values.d2].filter((x) => String(x ?? "").trim() !== "");
  const disc = discountChain(values.dPrice, rates, mode);
  const price = num(values.dPrice);
  const label = mode === "markup" ? "Zamlı fiyat" : "İndirimli fiyat";
  const rateText = rates.map((r) => `%${formatNumber(num(r))}`).join(" + ");
  const summary = `${formatMoney(price)} ${mode === "markup" ? "zam" : "iskonto"} ${rateText || "—"}`;
  const share = `${mode === "markup" ? "Zam" : "İskonto"} hesabı: ${summary}\n${label} ${formatMoney(disc.final)} · Fark ${formatMoney(Math.abs(disc.difference))}`;
  const max = Math.max(price, disc.final, 1);
  return (
    <>
      <Reveal index={0}>
        <ResultHero
          icon="pricetags-outline"
          overline={mode === "markup" ? "Zam" : "İskonto"}
          label={label}
          value={disc.final}
          format={(x) => formatMoney(x)}
          caption={`${mode === "markup" ? "+" : "−"}${formatMoney(Math.abs(disc.difference))} · toplam %${formatNumber(Math.abs(disc.effectiveRate))}`}
          entry={{ kind: "discount", summary, result: formatMoney(disc.final) }}
          copyText={plain(disc.final)}
          shareText={share}
          tone={mode === "markup" ? "danger" : "win"}
        >
          <View style={styles.compare}>
            <CompareBar label="Önce" ratio={price / max} color={colors.onDarkMuted} text={formatMoney(price)} />
            <CompareBar label="Sonra" ratio={disc.final / max} color={mode === "markup" ? colors.danger : colors.win} text={formatMoney(disc.final)} />
          </View>
        </ResultHero>
      </Reveal>
      <Reveal index={1}>
        <CalcCard title="İskonto ve zam" subtitle="Art arda iki orana kadar">
          <SegmentField
            value={mode}
            onChange={(v) => set("dMode", v)}
            options={[
              { key: "discount", label: "İskonto" },
              { key: "markup", label: "Zam" },
            ]}
          />
          <BigField label="Fiyat" suffix="₺" {...bind("dPrice")} />
          <View style={styles.row}>
            <BigField label="1. oran" suffix="%" flex {...bind("d1")} />
            <BigField label="2. oran" suffix="%" placeholder="—" flex {...bind("d2")} />
          </View>
        </CalcCard>
      </Reveal>
      <Reveal index={2}>
        <ResultLines>
          <ResultLine first label={label} value={formatMoney(disc.final)} copyText={plain(disc.final)} />
          <ResultLine label="Fark" value={formatMoney(Math.abs(disc.difference))} copyText={plain(Math.abs(disc.difference))} />
          <ResultLine label="Toplam oran" value={`%${formatNumber(Math.abs(disc.effectiveRate))}`} copyText={plain(Math.abs(disc.effectiveRate))} />
        </ResultLines>
      </Reveal>
      <Reveal index={3}>
        <CalcLogList kind="discount" onMore={onHistory} />
      </Reveal>
    </>
  );
}

function CompareBar({ label, ratio, color, text }: { label: string; ratio: number; color: string; text: string }) {
  return (
    <View style={styles.cmpRow} accessible accessibilityLabel={`${label}: ${text}`}>
      <Text style={styles.cmpLabel} {...textScale.badge}>
        {label}
      </Text>
      <View style={styles.cmpTrack}>
        <View style={[styles.cmpFill, { width: `${Math.max(2, Math.min(100, ratio * 100))}%`, backgroundColor: color }]} />
      </View>
      <Text style={styles.cmpText} numberOfLines={1} {...textScale.badge}>
        {text}
      </Text>
    </View>
  );
}

/* ═══════════════════════════ TAKSİT ═══════════════════════════ */

export function InstallmentPanel({ values, set, bind, onHistory }: PanelProps) {
  const [all, setAll] = useState(false);
  const [trendWidth, setTrendWidth] = useState(0);
  const inst = installment(values.iPrincipal, values.iMonths, values.iRate);
  const plan = installmentPlan(values.iPrincipal, values.iMonths, values.iRate);
  const copy = useCopy();
  const months = Math.max(0, Math.floor(num(values.iMonths)));
  const rate = num(values.iRate);
  const summary = `${formatMoney(num(values.iPrincipal))} · ${months} taksit${rate ? ` · aylık %${formatNumber(rate)}` : " · faizsiz"}`;
  const share = `Taksit hesabı: ${summary}\nAylık ${formatMoney(inst.monthly)} · Toplam ${formatMoney(inst.total)} · Faiz ${formatMoney(inst.interest)}`;
  const shown = all ? plan : plan.slice(0, 12);
  return (
    <>
      <Reveal index={0}>
        <ResultHero
          icon="card-outline"
          overline={`Taksit · ${months} ay`}
          label="Aylık taksit"
          value={inst.monthly}
          format={(x) => formatMoney(x)}
          caption={`Toplam ${formatMoney(inst.total)}${inst.interest ? ` · faiz ${formatMoney(inst.interest)}` : " · faizsiz"}`}
          entry={{ kind: "installment", summary, result: formatMoney(inst.monthly) }}
          copyText={plain(inst.monthly)}
          shareText={share}
        />
      </Reveal>
      <Reveal index={1}>
        <CalcCard title="Taksit hesaplama" subtitle="Eşit taksit; faiz 0 ise faizsiz bölünür">
          <BigField label="Tutar" suffix="₺" {...bind("iPrincipal")} />
          <View style={styles.row}>
            <BigField label="Taksit" suffix="ay" integer flex {...bind("iMonths")} />
            <BigField label="Aylık faiz" suffix="%" flex {...bind("iRate")} />
          </View>
          <PresetRow label="Hazır taksit sayıları" value={String(values.iMonths)} onPick={(n) => set("iMonths", n)} items={[2, 3, 6, 9, 12].map((n) => ({ key: String(n), label: `${n} ay` }))} />
        </CalcCard>
      </Reveal>
      <Reveal index={2}>
        <ResultLines>
          <ResultLine first label="Aylık taksit" value={formatMoney(inst.monthly)} copyText={plain(inst.monthly)} />
          <ResultLine label="Toplam ödeme" value={formatMoney(inst.total)} copyText={plain(inst.total)} />
          <ResultLine label="Faiz yükü" value={formatMoney(inst.interest)} copyText={plain(inst.interest)} />
        </ResultLines>
      </Reveal>
      <Reveal index={3}>
        <CalcCard title="Ödeme planı" subtitle={plan.length ? `${plan.length} taksit · kalan borç aşağıda` : undefined}>
          {plan.length ? (
            <>
              <View onLayout={(e) => setTrendWidth(Math.round(e.nativeEvent.layout.width))} accessible accessibilityLabel="Kalan borcun aylara göre azalışı">
                <MiniTrend values={[num(values.iPrincipal), ...plan.map((r) => r.balance)]} color={APP.accent} width={trendWidth} height={56} replayKey={`${values.iPrincipal}-${plan.length}`} />
              </View>
              <View style={styles.planHead}>
                <Text style={[styles.planCell, styles.planN, styles.planHeadText]} {...textScale.badge}>
                  AY
                </Text>
                <Text style={[styles.planCell, styles.planHeadText, styles.num]} {...textScale.badge}>
                  TAKSİT
                </Text>
                <Text style={[styles.planCell, styles.planHeadText, styles.num]} {...textScale.badge}>
                  FAİZ
                </Text>
                <Text style={[styles.planCell, styles.planHeadText, styles.num]} {...textScale.badge}>
                  KALAN
                </Text>
              </View>
              {shown.map((row) => (
                <Touchable
                  key={row.n}
                  feedback="row"
                  onPress={() => void copy(plain(row.payment), `${row.n}. taksit panoya alındı.`)}
                  style={styles.planRow}
                  accessibilityRole="button"
                  accessibilityLabel={`${row.n}. ay taksit ${formatMoney(row.payment)}, faiz ${formatMoney(row.interest)}, kalan ${formatMoney(row.balance)}`}
                >
                  <Text style={[styles.planCell, styles.planN, styles.planText]} {...textScale.badge}>
                    {row.n}
                  </Text>
                  <Text style={[styles.planCell, styles.planText, styles.num]} numberOfLines={1} {...textScale.badge}>
                    {formatMoney(row.payment)}
                  </Text>
                  <Text style={[styles.planCell, styles.planMuted, styles.num]} numberOfLines={1} {...textScale.badge}>
                    {formatMoney(row.interest)}
                  </Text>
                  <Text style={[styles.planCell, styles.planMuted, styles.num]} numberOfLines={1} {...textScale.badge}>
                    {formatMoney(row.balance)}
                  </Text>
                </Touchable>
              ))}
              {plan.length > 12 ? (
                <Touchable feedback="row" haptic="selection" onPress={() => setAll((v) => !v)} style={styles.more} accessibilityRole="button">
                  <Text style={styles.link} {...textScale.dense}>
                    {all ? "Daha az göster" : `Tüm ${plan.length} taksiti göster`}
                  </Text>
                  <Ionicons name={all ? "chevron-up" : "chevron-down"} size={16} color={colors.brandAccent} />
                </Touchable>
              ) : null}
            </>
          ) : (
            <Text style={styles.muted} {...textScale.long}>
              Tutar ve taksit sayısını girin; ödeme planı burada listelenir.
            </Text>
          )}
        </CalcCard>
      </Reveal>
      <Reveal index={4}>
        <CalcLogList kind="installment" onMore={onHistory} />
      </Reveal>
    </>
  );
}

/* ═══════════════════════════ TARİH ═══════════════════════════ */

export function DatePanel({ values, set, bind, onHistory }: PanelProps) {
  const mode = values.dtMode === "add" ? "add" : "between";
  const diff = dateDiff(values.dtFrom, values.dtTo);
  const added = addDaysIso(values.dtBase, values.dtAdd);
  const addedText = added ? new Date(`${added}T12:00:00`).toLocaleDateString("tr-TR", { weekday: "short", day: "numeric", month: "long", year: "numeric" }) : "—";
  const fmt = (iso: string) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "short", year: "numeric" }) : "—");
  const days = num(values.dtAdd);
  const betweenSummary = `${fmt(values.dtFrom)} → ${fmt(values.dtTo)}`;
  const addSummary = `${fmt(values.dtBase)} tarihine ${formatNumber(days)} gün`;
  return (
    <>
      <Reveal index={0}>
        {mode === "between" ? (
          <ResultHero
            icon="calendar-outline"
            overline="İki tarih arası"
            label="Gün"
            value={diff?.days ?? 0}
            format={(x) => `${formatNumber(Math.round(x))} gün`}
            caption={diff ? `${formatNumber(diff.weeks)} hafta · ${formatNumber(diff.workdays)} iş günü` : "İki tarihi de seçin"}
            entry={{ kind: "date", summary: betweenSummary, result: `${formatNumber(diff?.days ?? 0)} gün` }}
            copyText={String(diff?.days ?? 0)}
            shareText={`Tarih hesabı: ${betweenSummary}\n${diff ? `${formatNumber(diff.days)} gün · ${formatNumber(diff.weeks)} hafta · ${formatNumber(diff.workdays)} iş günü` : "—"}`}
          />
        ) : (
          <ResultHero
            icon="calendar-outline"
            overline="Tarihe gün ekle"
            label="Sonuç tarihi"
            value={0}
            format={() => ""}
            text={addedText}
            caption={addSummary}
            entry={{ kind: "date", summary: addSummary, result: addedText }}
            shareText={`Tarih hesabı: ${addSummary} = ${addedText}`}
          />
        )}
      </Reveal>
      <Reveal index={1}>
        <CalcCard title="Tarih hesapları" subtitle="Sezon, vade, ceza süresi…">
          <SegmentField
            value={mode}
            onChange={(m) => set("dtMode", m)}
            options={[
              { key: "between", label: "İki tarih arası" },
              { key: "add", label: "Gün ekle" },
            ]}
          />
          {mode === "between" ? (
            <>
              <DateField label="Başlangıç" value={values.dtFrom} onChange={(v) => v && set("dtFrom", v)} />
              <DateField label="Bitiş" value={values.dtTo} onChange={(v) => v && set("dtTo", v)} />
            </>
          ) : (
            <>
              <DateField label="Tarih" value={values.dtBase} onChange={(v) => v && set("dtBase", v)} />
              <BigField label="Gün (eksi de olur)" integer allowNegative {...bind("dtAdd")} />
              <PresetRow label="Hazır süreler" value={String(values.dtAdd)} onPick={(n) => set("dtAdd", n)} items={[7, 14, 21, 30, 90].map((n) => ({ key: String(n), label: `${n} gün` }))} />
            </>
          )}
        </CalcCard>
      </Reveal>
      <Reveal index={2}>
        <ResultLines>
          {mode === "between" ? (
            <>
              <ResultLine first label="Gün" value={diff ? formatNumber(diff.days) : "—"} copyText={diff ? String(diff.days) : "—"} />
              <ResultLine label="Hafta" value={diff ? formatNumber(diff.weeks) : "—"} />
              <ResultLine label="İş günü" value={diff ? formatNumber(diff.workdays) : "—"} copyText={diff ? String(diff.workdays) : "—"} />
            </>
          ) : (
            <ResultLine first label={`${fmt(values.dtBase)} + ${formatNumber(days)} gün`} value={addedText} />
          )}
        </ResultLines>
      </Reveal>
      <Reveal index={3}>
        <CalcLogList kind="date" onMore={onHistory} />
      </Reveal>
    </>
  );
}

/* ═══════════════════════════ HESAP MAKİNESİ ═══════════════════════════ */

const KEYS = ["C", "(", ")", "÷", "7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "%", "0", ",", "="];

export function MachinePanel({ onHistory }: { onHistory: () => void }) {
  const actions = useCalcActions();
  const [expr, setExpr] = useState("");
  const preview = evaluate(expr);
  const resultText = preview != null ? formatNumber(preview) : "";
  const plainResult = preview != null ? String(preview).replace(".", ",") : "";

  const press = (key: string) => {
    if (key === "C") {
      setExpr("");
      return;
    }
    if (key === "=") {
      if (preview == null || !expr) return;
      actions.save({ kind: "calc", title: "Hesap makinesi", summary: expr, result: resultText });
      setExpr(plainResult);
      haptics.success();
      return;
    }
    setExpr((value) => value + key);
  };

  return (
    <>
      <Reveal index={0}>
        <ResultHero
          icon="calculator-outline"
          overline="Hesap makinesi"
          label="Sonuç"
          value={preview ?? 0}
          format={(x) => formatNumber(x)}
          entry={{ kind: "calc", summary: expr || "—", result: resultText || "—" }}
          copyText={plainResult}
          shareText={`${expr} = ${resultText}`}
          body={
            <View style={styles.display}>
              <View style={styles.exprRow}>
                <TextInput
                  value={expr}
                  onChangeText={(t) => setExpr(t.replace(/[^0-9+\-*/().,%×÷−\s]/g, ""))}
                  placeholder="0"
                  placeholderTextColor={colors.onDarkMuted}
                  style={styles.expr}
                  showSoftInputOnFocus={false}
                  onSubmitEditing={() => press("=")}
                  accessibilityLabel="İfade"
                />
                <Touchable
                  feedback="icon"
                  onPress={() => setExpr((v) => v.slice(0, -1))}
                  onLongPress={() => setExpr("")}
                  disabled={!expr}
                  style={styles.back}
                  accessibilityLabel="Son karakteri sil; basılı tutarak temizle"
                >
                  <Ionicons name="backspace-outline" size={24} color={colors.onDarkMuted} />
                </Touchable>
              </View>
              <MachineResult expr={expr} preview={preview} />
            </View>
          }
        />
      </Reveal>
      <Reveal index={1}>
        <View style={styles.keys}>
          {KEYS.map((key) => {
            const op = /[÷×−+]/.test(key);
            return (
              <Touchable
                key={key}
                feedback="button"
                haptic="selection"
                onPress={() => press(key)}
                style={[styles.key, op ? styles.keyOp : null, key === "=" ? styles.keyEq : null, key === "C" ? styles.keyClear : null]}
                accessibilityRole="button"
                accessibilityLabel={key === "C" ? "Temizle" : key === "=" ? "Hesapla" : key}
              >
                {key === "=" ? <LinearGradient colors={colors.gradientSignature} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, styles.keyFill]} /> : null}
                <Text style={[styles.keyText, key === "=" ? styles.keyEqText : null, op ? styles.keyOpText : null, key === "C" ? styles.keyClearText : null]} {...textScale.badge}>
                  {key}
                </Text>
              </Touchable>
            );
          })}
        </View>
      </Reveal>
      <Reveal index={2}>
        <CalcLogList kind="calc" limit={5} onMore={onHistory} />
      </Reveal>
    </>
  );
}

function MachineResult({ expr, preview }: { expr: string; preview: number | null }) {
  return (
    <Text style={[styles.machineValue, preview == null && expr ? styles.machineMuted : null]} numberOfLines={1} adjustsFontSizeToFit accessibilityLiveRegion="polite" {...textScale.badge}>
      {!expr ? " " : preview != null ? `= ${formatNumber(preview)}` : "…"}
    </Text>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: "row", gap: space.sm, alignItems: "flex-start" },
  dots: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  dot: { width: 12, height: 12, borderRadius: radius.pill, backgroundColor: colors.tileTones.cyan[0] },
  compare: { gap: space.sm },
  cmpRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  cmpLabel: { width: 44, ...type.micro, color: colors.onDarkMuted },
  cmpTrack: { flex: 1, height: 10, borderRadius: radius.pill, backgroundColor: colors.inkTile, overflow: "hidden" },
  cmpFill: { height: 10, borderRadius: radius.pill },
  cmpText: { minWidth: 84, textAlign: "right", ...type.tableNumStrong, color: colors.onDark },
  link: { ...type.label, color: colors.brandAccent },
  muted: { ...type.caption, color: colors.textTertiary },

  planHead: { flexDirection: "row", paddingBottom: space.xs, borderBottomWidth: hairline, borderBottomColor: colors.separator },
  planRow: { minHeight: 44, flexDirection: "row", alignItems: "center", borderBottomWidth: hairline, borderBottomColor: colors.separator },
  planCell: { flex: 1.4 },
  planN: { flex: 0.6 },
  num: { textAlign: "right" },
  planHeadText: { ...type.nano, color: colors.textTertiary },
  planText: { ...type.tableNumStrong, color: colors.textPrimary },
  planMuted: { ...type.numSm, color: colors.textTertiary },
  more: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.xs },

  display: { gap: space.xs },
  exprRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  expr: { flex: 1, minWidth: 0, minHeight: 52, padding: 0, ...type.scoreHero, color: colors.onDark, textAlign: "right" },
  back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  machineValue: { ...type.scoreLg, color: colors.tileTones.cyan[0], textAlign: "right" },
  machineMuted: { color: colors.onDarkMuted },

  keys: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: space.sm },
  key: {
    width: "23%",
    height: 62,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface1,
    borderWidth: hairline,
    borderColor: colors.border,
    overflow: "hidden",
  },
  keyFill: { borderRadius: radius.lg },
  keyOp: { backgroundColor: colors.brandDim },
  keyEq: { backgroundColor: colors.brand, borderColor: colors.brand },
  keyClear: { backgroundColor: colors.dangerDim },
  keyText: { ...type.scoreLg, color: colors.textPrimary },
  keyOpText: { color: colors.brandAccent },
  keyEqText: { color: colors.onDark },
  keyClearText: { color: colors.danger },
});
