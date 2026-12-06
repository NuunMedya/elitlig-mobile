/**
 * KÜNYE DÜZENLEYİCİ (web BriefEditor.js ile aynı bölümler ve metinler).
 *
 * Tam ekran sayfa: üstte doluluk göstergesi (taslağa göre CANLI güncellenir),
 * altında bölüm gezgini (Kimlik … Kapanış; eksik bölümde sayı, tamamda
 * onay işareti), ortada seçili bölümün alanları, altta SABİT kayıt çubuğu.
 *
 * Kaydedilmemiş değişiklik varken kapatma (X, geri tuşu, Vazgeç) önce
 * onay sorar; Alert yerine sayfa içi kart kullanılır, çünkü Alert web'de
 * çalışmaz. Alanların "?" düğmeleri ortak sözlükten gelir
 * (lib/admin/projectGlossary.ts).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FormFields, type FieldDef, type FormValues } from "@/components/admin";
import { GrowBar } from "@/components/admin/tools/charts/MiniTrend";
import { Avatar, Button, Chip, ChipGroup, Input, Touchable, withAlpha } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { BRIEF_SECTIONS, RISK_LABELS, RISK_STATUS_LABELS, money, sectionOfField, uid, type BriefSection } from "@/lib/admin/lifecycleUtils";
import type { GlossaryKey } from "@/lib/admin/projectGlossary";
import type { Brief, BriefView, Kpi, KeyDate, Risk, Stakeholder } from "@/lib/api/admin/projectLifecycle";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { colors, elevate, hairline, radius, space, textScale, type } from "@/theme";

import { useProject } from "./ProjectContext";
import { Help, LabelWithHelp, ListEditor } from "./ui";

/* ------------------------------ taslak <-> gövde ------------------------------ */

const blank = (v: unknown) => (v === "" || v == null ? null : v);
const numOrNull = (v: unknown) => {
  const n = blank(v);
  return n == null ? null : Number(String(n).replace(",", "."));
};

interface Draft {
  summary: string;
  start_date: string;
  end_date: string;
  event_date: string;
  key_dates: KeyDate[];
  organizer: string;
  venue: string;
  city: string;
  audience: string;
  segments: string[];
  age_min: string;
  age_max: string;
  expected_count: string;
  expected_teams: string;
  kpis: { id: string; name: string; target: string; actual: string; unit: string }[];
  success_criteria: string[];
  budget_limit: string;
  revenue_target: string;
  sponsorship_target: string;
  stakeholders: Stakeholder[];
  risks: Risk[];
  review: string;
}

const s = (v: unknown) => (v == null ? "" : String(v));
const toDraft = (b: Brief): Draft => ({
  summary: b.summary || "",
  start_date: b.start_date || "",
  end_date: b.end_date || "",
  // Dönemlerden türetilen değer elle girilmiş sayılmaz: geri gönderilmez.
  event_date: b.event_date_source === "periods" ? "" : b.event_date || "",
  key_dates: (b.key_dates || []).filter((k) => k.source !== "periods").map((k) => ({ ...k })),
  organizer: b.organizer || "",
  venue: b.venue || "",
  city: b.city || "",
  audience: b.audience || "",
  segments: [...(b.segments || [])],
  age_min: s(b.age_min),
  age_max: s(b.age_max),
  expected_count: s(b.expected_count),
  expected_teams: s(b.expected_teams),
  kpis: (b.kpis || []).map((k: Kpi) => ({ id: k.id, name: k.name, target: s(k.target), actual: s(k.actual), unit: k.unit || "" })),
  success_criteria: [...(b.success_criteria || [])],
  budget_limit: s(b.budget_limit),
  revenue_target: s(b.revenue_target),
  sponsorship_target: s(b.sponsorship_target),
  stakeholders: (b.stakeholders || []).map((p) => ({ ...p })),
  risks: (b.risks || []).map((r) => ({ ...r })),
  review: b.review || "",
});
const toBody = (d: Draft) => ({
  ...d,
  age_min: numOrNull(d.age_min),
  age_max: numOrNull(d.age_max),
  expected_count: numOrNull(d.expected_count),
  expected_teams: numOrNull(d.expected_teams),
  budget_limit: numOrNull(d.budget_limit),
  revenue_target: numOrNull(d.revenue_target),
  sponsorship_target: numOrNull(d.sponsorship_target),
  start_date: d.start_date || null,
  end_date: d.end_date || null,
  event_date: d.event_date || null,
  organizer: d.organizer.trim() || null,
  kpis: d.kpis.filter((k) => k.name.trim()).map((k) => ({ ...k, target: numOrNull(k.target), actual: numOrNull(k.actual) })),
  key_dates: d.key_dates.filter((k) => String(k.label || "").trim()).map((k) => ({ ...k, date: k.date || null })),
  stakeholders: d.stakeholders.filter((p) => String(p.name || "").trim()),
  risks: d.risks.filter((r) => String(r.title || "").trim()),
});

/** Künye alanı → taslakta dolu mu? (sunucunun eksik anahtarlarıyla aynı adlar) */
const filledOf = (d: Draft, view: BriefView): Record<string, boolean> => {
  const pd = view.period_dates;
  return {
    summary: Boolean(d.summary.trim()),
    start_date: Boolean(d.start_date || pd?.start_date),
    end_date: Boolean(d.end_date || pd?.end_date),
    event_date: Boolean(d.event_date || pd?.event_date),
    venue: Boolean(d.venue.trim()),
    city: Boolean(d.city.trim()),
    audience: Boolean(d.audience.trim()),
    segments: d.segments.length > 0,
    age_range: Boolean(d.age_min || d.age_max),
    expected_count: Boolean(d.expected_count),
    expected_teams: Boolean(d.expected_teams),
    kpis: d.kpis.some((k) => k.name.trim()),
    success_criteria: d.success_criteria.length > 0,
    budget_limit: Boolean(d.budget_limit),
    revenue_target: Boolean(d.revenue_target),
    sponsorship_target: Boolean(d.sponsorship_target),
    stakeholders: d.stakeholders.some((p) => String(p.name || "").trim()),
    risks: d.risks.some((r) => String(r.title || "").trim()),
    review: Boolean(d.review.trim()),
  };
};

const SECTION_INFO: Record<BriefSection, string> = {
  identity: "Projenin amacı ve organizatörü.",
  dates: "Sürecin ilk ve son günü, ana gün ve kritik tarihler.",
  place: "Etkinliğin yapılacağı tesis ve şehir.",
  audience: "Kime ulaşılacak, kaç kişi ya da takım beklenecek.",
  goals: "Başarıyı sayıyla ve koşullarla tanımla.",
  budget: "Harcama sınırı ve gelir hedefleri.",
  team: "Ekip üyeleri ve projede rolü olan dış kişiler.",
  risks: "Projeyi aksatabilecek durumlar ve önlemleri.",
  closing: "Proje bittikten sonra öğrenilenler.",
};

/* ================================== bileşen ================================== */

export function BriefSheet({
  view,
  section,
  onClose,
  onSection,
  onSave,
}: {
  view: BriefView;
  section: BriefSection | null;
  onClose: () => void;
  onSection: (s: BriefSection) => void;
  onSave: (body: Record<string, unknown>) => Promise<void>;
}) {
  const { canEdit, nav, data, personName } = useProject();
  const insets = useSafeAreaInsets();
  const app = TOOL_APPS.projeler;
  const ro = !canEdit;
  const visible = section != null;

  const [draft, setDraft] = useState<Draft>(() => toDraft(view.brief));
  const [initial, setInitial] = useState(() => JSON.stringify(toDraft(view.brief)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmLeave, setConfirmLeave] = useState(false);
  const scroller = useRef<ScrollView>(null);
  const tabScroller = useRef<ScrollView>(null);
  const tabX = useRef<Record<string, number>>({});

  // Sayfa her açılışta güncel künyeyle başlar.
  const openKey = useRef<BriefSection | null>(null);
  if (visible && openKey.current == null) {
    openKey.current = section;
    const fresh = toDraft(view.brief);
    setDraft(fresh);
    setInitial(JSON.stringify(fresh));
    setError("");
    setConfirmLeave(false);
  }
  if (!visible && openKey.current != null) openKey.current = null;

  const key: BriefSection = section || "identity";
  const index = BRIEF_SECTIONS.findIndex((x) => x.key === key);
  const dirty = JSON.stringify(draft) !== initial;

  useEffect(() => {
    scroller.current?.scrollTo({ y: 0, animated: false });
    const x = tabX.current[key];
    if (x != null) tabScroller.current?.scrollTo({ x: Math.max(0, x - space.lg), animated: true });
  }, [key]);

  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const linked = (field: string) => (view.questions?.[field] ? (view.questions[field].status === "open" ? "Soru açık" : "Soru cevaplandı") : undefined);

  /* canlı doluluk */
  const live = useMemo(() => {
    const serverMissing = (view.completeness?.missing || []).map((m) => m.key);
    const serverPct = view.completeness?.percent ?? 0;
    const filled = filledOf(draft, view);
    const known = Object.keys(filled);
    const total = serverMissing.length > 0 && serverPct < 100 ? Math.round(serverMissing.length / (1 - serverPct / 100)) : known.length;
    const missing = new Set(serverMissing.filter((k) => !(k in filled && filled[k])));
    // Tüm künye alanları sayılıyorsa, taslakta boşaltılanlar da eksik olur.
    if (total === known.length) known.forEach((k) => !filled[k] && missing.add(k));
    const percent = ro || !dirty ? serverPct : Math.max(0, Math.min(100, Math.round(((total - missing.size) / Math.max(1, total)) * 100)));
    const perSection: Partial<Record<BriefSection, number>> = {};
    missing.forEach((k) => {
      const sec = sectionOfField(k);
      perSection[sec] = (perSection[sec] || 0) + 1;
    });
    return { percent, missingCount: missing.size, perSection };
  }, [draft, view, dirty, ro]);

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      await onSave(toBody(draft));
      onClose();
    } catch (err) {
      setError(errorText(err, "Künye kaydedilemedi."));
    } finally {
      setBusy(false);
    }
  };
  const requestClose = () => {
    if (busy) return;
    if (dirty && !ro) setConfirmLeave(true);
    else onClose();
  };
  const go = (next: number) => {
    const t = BRIEF_SECTIONS[Math.max(0, Math.min(BRIEF_SECTIONS.length - 1, next))];
    if (t) onSection(t.key);
  };

  const values = draft as unknown as FormValues;
  const apply = (next: FormValues) => set(next as Partial<Draft>);
  const fieldsFor = (k: BriefSection): FieldDef[] => {
    const d = ro;
    switch (k) {
      case "identity":
        return [
          { key: "summary", label: "Amaç / özet", kind: "multiline", placeholder: "Bu proje neden var, ne yapacağız, sonunda ne olacak?", hint: linked("summary"), disabled: d, help: <Help k="summary" /> },
          { key: "organizer", label: "Organizatör / marka", kind: "text", placeholder: "ör. ElitLig", hint: "Projeler takviminde proje adının altında görünür", disabled: d, help: <Help k="organizer" /> },
        ];
      case "dates":
        return [
          { key: "start_date", label: "Başlangıç", kind: "date", clearable: true, hint: linked("start_date"), disabled: d, help: <Help k="period_dates" /> },
          { key: "event_date", label: "Etkinlik / ana gün", kind: "date", clearable: true, hint: linked("event_date") || (view.brief.event_date_source === "periods" && view.brief.event_date ? "Boş bırakılırsa Tarihler'den gelir" : undefined), disabled: d, help: <Help k="event_date" /> },
          { key: "end_date", label: "Bitiş", kind: "date", clearable: true, hint: linked("end_date"), disabled: d, help: <Help k="period_dates" /> },
        ];
      case "place":
        return [
          { key: "venue", label: "Mekân / tesis", kind: "text", placeholder: "ör. Yıldız Halı Saha", hint: linked("venue"), disabled: d, help: <Help k="venue" /> },
          { key: "city", label: "Şehir", kind: "text", placeholder: "ör. Ankara", hint: linked("city"), disabled: d, help: <Help k="city" /> },
        ];
      case "audience":
        return [
          { key: "audience", label: "Hedef kitle", kind: "multiline", placeholder: "Kime ulaşıyoruz? Kim katılacak, kim izleyecek?", hint: linked("audience"), disabled: d, help: <Help k="audience" /> },
          { key: "age_min", label: "Yaş (en az)", kind: "number", hint: linked("age_range"), disabled: d, help: <Help k="age" /> },
          { key: "age_max", label: "Yaş (en çok)", kind: "number", disabled: d },
          { key: "expected_count", label: "Beklenen katılımcı", kind: "number", hint: linked("expected_count") || "Maliyet hesabında katılımcı başı kalemlerin çarpanı", disabled: d, help: <Help k="expected" /> },
          { key: "expected_teams", label: "Beklenen takım", kind: "number", hint: linked("expected_teams"), disabled: d, help: <Help k="expected" /> },
        ];
      case "budget":
        return [
          { key: "budget_limit", label: "Bütçe tavanı (₺)", kind: "money", hint: linked("budget_limit"), disabled: d, help: <Help k="budget_limit" /> },
          { key: "revenue_target", label: "Gelir hedefi (₺)", kind: "money", hint: linked("revenue_target"), disabled: d, help: <Help k="revenue_target" /> },
          { key: "sponsorship_target", label: "Sponsorluk hedefi (₺)", kind: "money", hint: linked("sponsorship_target"), disabled: d, help: <Help k="sponsorship_target" /> },
        ];
      case "closing":
        return [{ key: "review", label: "Değerlendirme", kind: "multiline", placeholder: "Ne iyi gitti, ne aksadı, bir dahaki sefere ne yapacağız?", hint: linked("review"), disabled: d, help: <Help k="review" /> }];
      default:
        return [];
    }
  };
  const fields = fieldsFor(key);
  const team = [{ user_id: data.item.owner_id, role: "owner" as const }, ...data.members];
  const secDef = BRIEF_SECTIONS[index];
  const block = (label: string, help: GlossaryKey, field: string, children: React.ReactNode) => (
    <View style={styles.block}>
      <LabelWithHelp label={label} help={help} note={linked(field)} />
      {children}
    </View>
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={requestClose} statusBarTranslucent>
      <KeyboardAvoidingView style={[styles.root, { paddingTop: insets.top }]} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {/* üst: başlık + doluluk */}
        <LinearGradient colors={[withAlpha(app.accent, 0.16), withAlpha(app.accent, 0)]} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={styles.head}>
          <View style={styles.headRow}>
            <View style={styles.flex}>
              <Text style={styles.eyebrow} {...textScale.badge}>
                PROJE KÜNYESİ
              </Text>
              <Text style={styles.title} numberOfLines={1} accessibilityRole="header" {...textScale.dense}>
                {data.item.name}
              </Text>
            </View>
            <Touchable feedback="icon" onPress={requestClose} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel={dirty && !ro ? "Kapat (kaydedilmemiş değişiklik var)" : "Kapat"}>
              <Ionicons name="close" size={22} color={colors.textPrimary} />
            </Touchable>
          </View>
          <View style={styles.meter} accessible accessibilityRole="progressbar" accessibilityLabel={`Doluluk %${live.percent}`} accessibilityValue={{ min: 0, max: 100, now: live.percent }}>
            <View style={styles.meterTop}>
              <View style={styles.meterLabel}>
                <Text style={styles.meterTitle} {...textScale.dense}>
                  Doluluk
                </Text>
                <Help k="completeness" />
              </View>
              <Text style={[styles.meterPct, { color: app.accent }]} {...textScale.badge}>
                %{live.percent}
              </Text>
            </View>
            <GrowBar ratio={live.percent / 100} color={app.accent} height={8} replayKey={`brief-meter-${live.percent}`} delay={0} />
            <Text style={styles.meterNote} {...textScale.dense}>
              {live.missingCount ? `${live.missingCount} alan eksik. Bölüm adındaki sayı o bölümde kaç alanın boş olduğunu gösterir.` : "Künye tamam, tüm alanlar dolu."}
            </Text>
          </View>
        </LinearGradient>

        {/* bölüm gezgini */}
        <ScrollView ref={tabScroller} horizontal showsHorizontalScrollIndicator={false} style={styles.tabsScroll} contentContainerStyle={styles.tabs} keyboardShouldPersistTaps="handled">
          {BRIEF_SECTIONS.map((sec, i) => {
            const on = sec.key === key;
            const miss = live.perSection[sec.key] || 0;
            return (
              <Touchable
                key={sec.key}
                feedback="chip"
                haptic="selection"
                onPress={() => onSection(sec.key)}
                onLayout={(e) => {
                  tabX.current[sec.key] = e.nativeEvent.layout.x;
                }}
                style={[styles.tab, on ? { backgroundColor: app.accent, borderColor: app.accent } : null]}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${i + 1}. ${sec.label}${miss ? `, ${miss} alan eksik` : ", tamam"}`}
              >
                <Ionicons name={sec.icon} size={16} color={on ? app.onAccent : colors.textSecondary} />
                <Text style={[styles.tabText, on ? { color: app.onAccent } : null]} numberOfLines={1} {...textScale.dense}>
                  {sec.label}
                </Text>
                {miss ? (
                  <View style={[styles.tabBadge, { backgroundColor: on ? withAlpha(app.onAccent, 0.22) : colors.warnDim }]}>
                    <Text style={[styles.tabBadgeText, { color: on ? app.onAccent : colors.warn }]} {...textScale.badge}>
                      {miss}
                    </Text>
                  </View>
                ) : (
                  <Ionicons name="checkmark-circle" size={15} color={on ? app.onAccent : colors.win} />
                )}
              </Touchable>
            );
          })}
        </ScrollView>

        {/* seçili bölüm */}
        <ScrollView ref={scroller} style={styles.flex} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          <View style={styles.secHead}>
            <View style={[styles.secIcon, { backgroundColor: app.accentSoft }]}>
              <Ionicons name={secDef.icon} size={22} color={app.accent} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.secTitle} accessibilityRole="header" {...textScale.dense}>
                {secDef.label}
              </Text>
              <Text style={styles.secInfo} {...textScale.dense}>
                {SECTION_INFO[key]}
              </Text>
            </View>
            <Text style={styles.secCount} {...textScale.badge}>
              {index + 1}/{BRIEF_SECTIONS.length}
            </Text>
          </View>

          {fields.length ? <FormFields fields={fields} values={values} onChange={apply} /> : null}

          {key === "dates"
            ? block(
                "Önemli tarihler",
                "key_dates",
                "key_dates",
                <RowList
                  rows={draft.key_dates}
                  disabled={ro}
                  onChange={(rows) => set({ key_dates: rows })}
                  addLabel="Önemli tarih ekle"
                  make={() => ({ id: uid("d"), label: "", date: "", done: false })}
                  render={(r, patch) => (
                    <View style={styles.rowFields}>
                      <Input size="sm" value={r.label} onChangeText={(t) => patch({ label: t })} placeholder="ör. Kayıtların kapanışı" editable={!ro} />
                      <FormFields fields={[{ key: "date", label: "Tarih", kind: "date", clearable: true, disabled: ro }]} values={{ date: r.date || "" }} onChange={(v) => patch({ date: String(v.date || "") })} />
                      <Chip label="Geçti" icon="checkmark" size="sm" selected={Boolean(r.done)} onPress={() => !ro && patch({ done: !r.done })} />
                    </View>
                  )}
                />,
              )
            : null}

          {key === "audience"
            ? block(
                "Kitle segmentleri",
                "segments",
                "segments",
                <>
                  <Text style={styles.blockHint} {...textScale.dense}>
                    Hedef kitleyi ayrı ele alacağın gruplara böl; her grubu ayrı bir satır olarak ekle.
                  </Text>
                  <ListEditor items={draft.segments} onChange={(v) => set({ segments: v })} disabled={ro} placeholder="Segment ekle…" />
                </>,
              )
            : null}

          {key === "goals" ? (
            <>
              {block(
                "Hedefler ve KPI'lar",
                "kpi",
                "kpis",
                <>
                  <Text style={styles.blockHint} {...textScale.dense}>
                    KPI, başarıyı sayıyla ölçtüğün hedeftir: ad, hedef değer ve birim yazarsın; proje bitince gerçekleşeni girersin.
                  </Text>
                  <RowList
                    rows={draft.kpis}
                    disabled={ro}
                    onChange={(rows) => set({ kpis: rows })}
                    addLabel="KPI ekle"
                    make={() => ({ id: uid("k"), name: "", target: "", actual: "", unit: "" })}
                    render={(r, patch) => (
                      <View style={styles.rowFields}>
                        <Input size="sm" value={r.name} onChangeText={(t) => patch({ name: t })} placeholder="ör. Katılımcı sayısı" editable={!ro} />
                        <View style={styles.row3}>
                          <View style={styles.flex}>
                            <Text style={styles.kpiLabel} {...textScale.badge}>Hedef</Text>
                            <Input size="sm" value={r.target} onChangeText={(t) => patch({ target: t })} placeholder="Hedef" keyboardType="decimal-pad" editable={!ro} />
                          </View>
                          <View style={styles.flex}>
                            <Text style={styles.kpiLabel} {...textScale.badge}>Gerçekleşen</Text>
                            <Input size="sm" value={r.actual} onChangeText={(t) => patch({ actual: t })} placeholder="Gerçekleşen" keyboardType="decimal-pad" editable={!ro} />
                          </View>
                          <View style={styles.flex}>
                            <Text style={styles.kpiLabel} {...textScale.badge}>Birim</Text>
                            <Input size="sm" value={r.unit} onChangeText={(t) => patch({ unit: t })} placeholder="Birim" editable={!ro} />
                          </View>
                        </View>
                      </View>
                    )}
                  />
                </>,
              )}
              {block("Başarı ölçütleri", "success", "success_criteria", <ListEditor items={draft.success_criteria} onChange={(v) => set({ success_criteria: v })} disabled={ro} placeholder="Ölçüt ekle…" />)}
            </>
          ) : null}

          {key === "budget" ? (
            <View style={[styles.block, styles.sum]}>
              <View style={styles.sumRow}>
                <Text style={styles.sumLabel} {...textScale.dense}>
                  Maliyet hesabına göre planlanan
                </Text>
                <Text style={styles.sumValue} {...textScale.badge}>
                  {money(view.costs?.cost?.total)}
                </Text>
              </View>
              <View style={styles.sumRow}>
                <Text style={styles.sumLabel} {...textScale.dense}>
                  Planlanan gelir
                </Text>
                <Text style={styles.sumValue} {...textScale.badge}>
                  {money(view.costs?.revenue?.total)}
                </Text>
              </View>
              <Button
                label="Maliyet hesabını aç"
                variant="secondary"
                size="sm"
                icon="calculator-outline"
                onPress={() => {
                  onClose();
                  nav.go("maliyet");
                }}
              />
            </View>
          ) : null}

          {key === "team" ? (
            <>
              <View style={styles.block}>
                <Text style={styles.blockTitle} {...textScale.dense}>
                  Proje ekibi
                </Text>
                {team.map((m) => (
                  <View key={m.user_id} style={styles.person}>
                    <Avatar name={personName(m.user_id)} size={28} />
                    <Text style={[styles.personName, styles.flex]} numberOfLines={1} {...textScale.dense}>
                      {personName(m.user_id)}
                    </Text>
                    <Text style={styles.muted} {...textScale.badge}>
                      {m.role === "owner" ? "Sahip" : m.role === "viewer" ? "İzleyici" : "Düzenleyici"}
                    </Text>
                  </View>
                ))}
                <Button
                  label="Üyeleri Ayarlar'dan yönet"
                  variant="ghost"
                  size="sm"
                  icon="options-outline"
                  onPress={() => {
                    onClose();
                    nav.go("ayarlar");
                  }}
                />
              </View>
              {block(
                "Paydaşlar",
                "stakeholders",
                "stakeholders",
                <RowList
                  rows={draft.stakeholders}
                  disabled={ro}
                  onChange={(rows) => set({ stakeholders: rows })}
                  addLabel="Paydaş ekle"
                  make={() => ({ id: uid("p"), name: "", role: "", contact: "" })}
                  render={(r, patch) => (
                    <View style={styles.rowFields}>
                      <Input size="sm" value={r.name} onChangeText={(t) => patch({ name: t })} placeholder="Kurum / kişi" editable={!ro} />
                      <View style={styles.row3}>
                        <View style={styles.flex}>
                          <Input size="sm" value={r.role || ""} onChangeText={(t) => patch({ role: t })} placeholder="Rol (ör. Ana sponsor)" editable={!ro} />
                        </View>
                        <View style={styles.flex}>
                          <Input size="sm" value={r.contact || ""} onChangeText={(t) => patch({ contact: t })} placeholder="İletişim" editable={!ro} />
                        </View>
                      </View>
                    </View>
                  )}
                />,
              )}
            </>
          ) : null}

          {key === "risks"
            ? block(
                "Riskler",
                "risks",
                "risks",
                <RowList
                  rows={draft.risks}
                  disabled={ro}
                  onChange={(rows) => set({ risks: rows })}
                  addLabel="Risk ekle"
                  make={() => ({ id: uid("r"), title: "", level: "medium" as const, mitigation: "", owner: "", status: "open" as const })}
                  render={(r, patch) => (
                    <View style={styles.rowFields}>
                      <Input size="sm" value={r.title} onChangeText={(t) => patch({ title: t })} placeholder="Risk (ör. Kötü hava)" editable={!ro} />
                      <ChipGroup contentPadding={0}>
                        {(["low", "medium", "high"] as const).map((lv) => (
                          <Chip key={lv} label={RISK_LABELS[lv]} size="sm" selected={(r.level || "medium") === lv} onPress={() => !ro && patch({ level: lv })} />
                        ))}
                        {(["open", "watching", "closed"] as const).map((st) => (
                          <Chip key={st} label={RISK_STATUS_LABELS[st]} size="sm" tone="neutral" selected={(r.status || "open") === st} onPress={() => !ro && patch({ status: st })} />
                        ))}
                      </ChipGroup>
                      <Input size="sm" value={r.mitigation || ""} onChangeText={(t) => patch({ mitigation: t })} placeholder="Önlem / B planı" editable={!ro} />
                      <View style={styles.ownerRow}>
                        <View style={styles.flex}>
                          <Input size="sm" value={r.owner || ""} onChangeText={(t) => patch({ owner: t })} placeholder="Sorumlu" editable={!ro} />
                        </View>
                        <Help k="owner" />
                      </View>
                    </View>
                  )}
                />,
              )
            : null}
        </ScrollView>

        {/* sabit kayıt çubuğu */}
        <View style={[styles.foot, { paddingBottom: Math.max(insets.bottom, space.md) }]}>
          {error ? (
            <Text style={styles.error} accessibilityLiveRegion="polite" {...textScale.dense}>
              {error}
            </Text>
          ) : null}
          <View style={styles.footRow}>
            <Touchable feedback="icon" disabled={index <= 0} onPress={() => go(index - 1)} style={[styles.navBtn, index <= 0 ? styles.navOff : null]} accessibilityRole="button" accessibilityLabel="Önceki bölüm">
              <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
            </Touchable>
            <Touchable feedback="icon" disabled={index >= BRIEF_SECTIONS.length - 1} onPress={() => go(index + 1)} style={[styles.navBtn, index >= BRIEF_SECTIONS.length - 1 ? styles.navOff : null]} accessibilityRole="button" accessibilityLabel="Sonraki bölüm">
              <Ionicons name="chevron-forward" size={20} color={colors.textPrimary} />
            </Touchable>
            <View style={styles.flex}>
              {ro ? (
                <Text style={styles.status} numberOfLines={1} {...textScale.dense}>
                  Salt okunur
                </Text>
              ) : (
                <View style={styles.statusRow}>
                  <View style={[styles.statusDot, { backgroundColor: dirty ? colors.warn : colors.win }]} />
                  <Text style={styles.status} numberOfLines={2} {...textScale.dense}>
                    {dirty ? "Değişiklik var" : "Güncel"}
                  </Text>
                </View>
              )}
            </View>
            <Button label={ro ? "Kapat" : "Vazgeç"} variant="secondary" size="sm" onPress={requestClose} />
            {!ro ? <Button label="Kaydet" icon="checkmark" size="sm" onPress={() => void submit()} loading={busy} disabled={!dirty} haptic="success" /> : null}
          </View>
        </View>

        {/* kaydedilmemiş değişiklik onayı */}
        {confirmLeave ? (
          <View style={styles.confirmRoot} accessibilityViewIsModal>
            <Touchable feedback="none" style={styles.confirmScrim} onPress={() => setConfirmLeave(false)} accessibilityRole="button" accessibilityLabel="Düzenlemeye dön" />
            <View style={[styles.confirmCard, elevate(3)]}>
              <View style={[styles.confirmIcon, { backgroundColor: colors.warnDim }]}>
                <Ionicons name="alert-circle" size={26} color={colors.warn} />
              </View>
              <Text style={styles.confirmTitle} accessibilityRole="header" {...textScale.dense}>
                Kaydedilmemiş değişiklikler var
              </Text>
              <Text style={styles.confirmBody} {...textScale.long}>
                Şimdi çıkarsan künyede yaptığın değişiklikler kaybolur.
              </Text>
              <Button label="Kaydet ve çık" icon="checkmark" fullWidth loading={busy} onPress={() => void submit()} haptic="success" />
              <Button label="Düzenlemeye dön" variant="secondary" fullWidth onPress={() => setConfirmLeave(false)} />
              <Button
                label="Kaydetmeden çık"
                variant="ghost"
                fullWidth
                onPress={() => {
                  setConfirmLeave(false);
                  onClose();
                }}
              />
            </View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

/* ------------------------------- satır listesi ------------------------------- */

function RowList<T extends { id?: string }>({
  rows,
  onChange,
  render,
  make,
  addLabel,
  disabled,
}: {
  rows: T[];
  onChange: (rows: T[]) => void;
  render: (row: T, patch: (p: Partial<T>) => void) => React.ReactNode;
  make: () => T;
  addLabel: string;
  disabled?: boolean;
}) {
  return (
    <View style={styles.rowList}>
      {rows.map((r, i) => (
        <View key={r.id || i} style={styles.rowItem}>
          <View style={styles.flex}>{render(r, (p) => onChange(rows.map((x, j) => (j === i ? { ...x, ...p } : x))))}</View>
          {!disabled ? (
            <Touchable feedback="icon" haptic="warning" onPress={() => onChange(rows.filter((_, j) => j !== i))} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Satırı sil">
              <Ionicons name="trash-outline" size={18} color={colors.danger} />
            </Touchable>
          ) : null}
        </View>
      ))}
      {!disabled ? <Button label={addLabel} icon="add" variant="secondary" size="sm" onPress={() => onChange([...rows, make()])} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  root: { flex: 1, backgroundColor: colors.bg },
  head: { gap: space.md, paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.sm },
  headRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  eyebrow: { ...type.overline, color: colors.textTertiary },
  title: { ...type.h1, color: colors.textPrimary },
  closeBtn: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  meter: { gap: space.xs, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  meterTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  meterLabel: { flexDirection: "row", alignItems: "center", gap: space.sm },
  meterTitle: { ...type.h3, color: colors.textPrimary },
  meterPct: { ...type.metric },
  meterNote: { ...type.caption, color: colors.textSecondary },
  tabsScroll: { flexGrow: 0, borderBottomWidth: hairline, borderBottomColor: colors.border },
  tabs: { gap: space.sm, paddingHorizontal: space.lg, paddingVertical: space.sm },
  tab: { flexDirection: "row", alignItems: "center", gap: space.xs, minHeight: 40, paddingHorizontal: space.md, borderRadius: radius.pill, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  tabText: { ...type.label, color: colors.textSecondary },
  tabBadge: { minWidth: 18, height: 18, paddingHorizontal: space.xxs, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  tabBadgeText: { ...type.labelXs },
  body: { gap: space.md, padding: space.lg, paddingBottom: space.xxl },
  secHead: { flexDirection: "row", alignItems: "center", gap: space.md },
  secIcon: { width: 44, height: 44, borderRadius: radius.lg, alignItems: "center", justifyContent: "center" },
  secTitle: { ...type.h2, color: colors.textPrimary },
  secInfo: { ...type.caption, color: colors.textSecondary },
  secCount: { ...type.tableNumStrong, color: colors.textTertiary },
  block: { gap: space.sm, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  blockTitle: { ...type.h3, color: colors.textPrimary },
  blockHint: { ...type.caption, color: colors.textSecondary },
  kpiLabel: { ...type.caption, color: colors.textSecondary, marginBottom: space.xs },
  sum: { gap: space.sm },
  sumRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  sumLabel: { ...type.bodySm, color: colors.textSecondary, flexShrink: 1 },
  sumValue: { ...type.tableNumStrong, color: colors.textPrimary },
  person: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 44 },
  personName: { ...type.h4, color: colors.textPrimary },
  muted: { ...type.caption, color: colors.textSecondary },
  rowList: { gap: space.sm },
  rowItem: { flexDirection: "row", alignItems: "flex-start", gap: space.xs, padding: space.sm, borderRadius: radius.lg, backgroundColor: colors.surface2 },
  rowFields: { gap: space.sm },
  row3: { flexDirection: "row", gap: space.sm },
  ownerRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  iconBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  foot: { gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.md, borderTopWidth: hairline, borderTopColor: colors.border, backgroundColor: colors.surface1 },
  footRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  navBtn: { width: 40, height: 40, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  navOff: { opacity: 0.35 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: space.xs },
  statusDot: { width: 8, height: 8, borderRadius: radius.pill },
  status: { ...type.caption, color: colors.textSecondary, flexShrink: 1 },
  error: { ...type.bodySm, color: colors.danger },
  confirmRoot: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", padding: space.xl },
  confirmScrim: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.overlay },
  confirmCard: { width: "100%", maxWidth: 380, gap: space.sm, padding: space.lg, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border, alignItems: "stretch" },
  confirmIcon: { width: 48, height: 48, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", alignSelf: "center" },
  confirmTitle: { ...type.h2, color: colors.textPrimary, textAlign: "center" },
  confirmBody: { ...type.body, color: colors.textSecondary, textAlign: "center", marginBottom: space.xs },
});
