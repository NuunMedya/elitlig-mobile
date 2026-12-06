/**
 * PROJE KÜNYESİ VE YAŞAM DÖNGÜSÜ (web Overview.js + BriefEditor.js).
 *
 * Genel bakışın üst bölümü: künye özeti ve doluluk, evre çizelgesi (Fikir →
 * Planlama → Hazırlık → Uygulama → Kapanış) ve seçilen evrenin ölçütleri (tek
 * dokunuşla işaretle, "Tamamla" bağlantısı, kendi maddeni ekle, evre değiştir),
 * tarih şeridi ve geri sayım, kartlar (Tarih, Maliyet, Hedef kitle, Hedefler ve
 * KPI, Ekip, Riskler), eksik alanlar ("Ekibe soru olarak sor") ve proje özeti
 * paylaşımı. Düzenleme alttan açılan tek sayfada, bölüm bölüm.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { useQuery } from "@tanstack/react-query";
import React, { useEffect, useMemo, useState } from "react";
import { ScrollView, Share, StyleSheet, Text, View } from "react-native";

import { Panel } from "@/components/admin";
import { GrowBar } from "@/components/admin/tools/charts/MiniTrend";
import { Avatar, Button, EmptyState, Input, SkeletonCard, Touchable, withAlpha } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import {
  BRIEF_SECTIONS,
  RISK_COLORS,
  RISK_LABELS,
  RISK_STATUS_LABELS,
  STAGE_COLORS,
  countdownText,
  daysFrom,
  formatDay,
  kpiProgress,
  money,
  num,
  sectionOfField,
  shortDay,
  targetOf,
  timeline,
  timelineLayout,
  uid,
  type BriefSection,
} from "@/lib/admin/lifecycleUtils";
import { periodDatesFrom } from "@/lib/admin/projectTimeline";
import { listPeriods, timelineKeys } from "@/lib/api/admin/projectTimeline";
import { askBriefQuestions, type Brief, type BriefView, type Kpi, type KeyDate, type LifecycleCriterion, type LifecycleStage, type Risk, type Stakeholder } from "@/lib/api/admin/projectLifecycle";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { useProject } from "./ProjectContext";
import { useBrief } from "./useLifecycle";
import { BriefSheet } from "./BriefEditor";
import { Help } from "./ui";
import type { GlossaryKey } from "@/lib/admin/projectGlossary";
import { TOOL_APPS } from "@/lib/admin/toolApps";

const ROLE_TEXT = { owner: "Sahip", editor: "Düzenleyici", viewer: "İzleyici" } as const;

/* ============================== üst bölüm ============================== */

export function BriefSection() {
  const { data, ops, canEdit, nav, notify, personName, compose } = useProject();
  const pid = data.item.id;
  const { view, loading, error, reload, save } = useBrief(pid, { onSaved: () => void ops.reload() });
  const [editing, setEditing] = useState<BriefSection | null>(null);
  const needFallback = view != null && !view.period_dates;
  const periodsQ = useQuery({ queryKey: timelineKeys.periods(pid), queryFn: () => listPeriods(pid), enabled: pid > 0 && needFallback, staleTime: 60_000 });
  const fallbackDates = useMemo(() => (periodsQ.data ? periodDatesFrom(periodsQ.data.items) : null), [periodsQ.data]);
  const [stageKey, setStageKey] = useState<string | null>(null);
  useEffect(() => {
    if (compose?.kind === "brief" && canEdit) setEditing(BRIEF_SECTIONS[0].key);
  }, [compose?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const team = useMemo(() => {
    const roleNames = (data.item.settings?.roles || []).filter((r) => r.user_id);
    const roleOf = (uidNum: number) => roleNames.filter((r) => Number(r.user_id) === Number(uidNum)).map((r) => r.name).join(", ");
    return [{ user_id: data.item.owner_id, role: "owner" as const }, ...data.members].map((m) => ({ ...m, name: personName(m.user_id), title: roleOf(m.user_id) }));
  }, [data.item, data.members, personName]);

  if (!view) {
    if (loading) return <SkeletonCard />;
    return (
      <EmptyState
        compact
        variant="inline"
        icon="id-card-outline"
        title="Künye açılamadı"
        body={error ? errorText(error, "Künye yüklenemedi.") : "Künye bilgisi beklenen biçimde gelmedi."}
        action={{ label: "Yeniden dene", onPress: () => void reload() }}
      />
    );
  }

  const b = view.brief;
  // Tarihler'den: elle girilen değer önce gelir; boşsa dönemlerden türetilen gösterilir.
  const pd = view.period_dates ?? fallbackDates ?? null;
  const startShown = b.start_date || pd?.start_date || null;
  const endShown = b.end_date || pd?.end_date || null;
  const eventFromPeriods = !b.event_date || b.event_date_source === "periods";
  const eventShown = b.event_date || pd?.event_date || null;
  const keyShown: KeyDate[] = (() => {
    const manual = (b.key_dates || []).filter((k) => k.source !== "periods");
    const derived = (b.key_dates || []).filter((k) => k.source === "periods");
    if (manual.length || derived.length) return [...manual, ...derived];
    return (pd?.key_dates || []).map((k) => ({ id: `period:${k.period_id}`, label: k.label, date: k.date, source: "periods" as const }));
  })();
  const c = view.costs;
  const lc = view.lifecycle;
  const selected = lc.stages.find((s) => s.key === (stageKey || lc.stage)) || lc.stages[0];
  const missingKeys = new Set(view.completeness.missing.map((m) => m.key));
  const isMissing = (...keys: string[]) => keys.every((k) => missingKeys.has(k));

  const run = async (body: Record<string, unknown>, message?: string) => {
    try {
      await save(body);
      if (message) notify(message);
    } catch (err) {
      notify(errorText(err, "Kaydedilemedi."), "danger");
    }
  };
  const toggle = (crit: LifecycleCriterion) => {
    if (crit.custom) {
      void run({ lifecycle: { custom: b.lifecycle.custom.map((x) => (x.id === crit.key ? { ...x, done: !x.done } : x)) } });
      return;
    }
    void run({ lifecycle: { checks: { ...b.lifecycle.checks, [crit.key]: !crit.manual } } });
  };
  const addCustom = (stage: string, text: string) => run({ lifecycle: { custom: [...b.lifecycle.custom, { stage, text, done: false }] } });
  const removeCustom = (crit: LifecycleCriterion) => run({ lifecycle: { custom: b.lifecycle.custom.filter((x) => x.id !== crit.key) } });
  const setStage = (key: string) => {
    void run({ stage: key }, `Evre: ${lc.stages.find((s) => s.key === key)?.label}`);
    setStageKey(null);
  };
  const goTarget = (t: { type: string; key: string }) => {
    if (t.type === "brief") setEditing(t.key as BriefSection);
    else nav.go(t.key as never);
  };
  const askQuestions = async () => {
    try {
      const res = await askBriefQuestions(pid);
      notify(res.created ? `${res.created} künye sorusu açıldı (Sorular).` : "Eksik alanların hepsinin zaten bir sorusu var.");
      if (res.created) {
        void ops.reload();
        void reload();
      }
    } catch (err) {
      notify(errorText(err, "Sorular açılamadı."), "danger");
    }
  };
  const shareSummary = () => {
    const lines = [
      `${data.item.name} · Proje özeti`,
      b.summary || data.item.description || "",
      `Evre: ${lc.stages.find((s) => s.state === "current")?.label || "-"} · genel ilerleme %${lc.progress}`,
      b.start_date || b.end_date || b.event_date ? `Tarih: ${[b.start_date && `başlangıç ${formatDay(b.start_date)}`, b.event_date && `etkinlik ${formatDay(b.event_date)}`, b.end_date && `bitiş ${formatDay(b.end_date)}`].filter(Boolean).join(" · ")}` : "",
      b.venue || b.city ? `Mekân: ${[b.venue, b.city].filter(Boolean).join(", ")}` : "",
      b.expected_count != null || b.expected_teams != null ? `Beklenen: ${b.expected_count != null ? `${num(b.expected_count)} katılımcı` : ""} ${b.expected_teams != null ? `${num(b.expected_teams)} takım` : ""}`.trim() : "",
      c.cost.total ? `Maliyet: planlanan ${money(c.cost.total)} · gerçekleşen ${money(c.actual.cost)} · gelir ${money(c.revenue.total)} · kâr/zarar ${money(c.profit)}` : "",
      b.kpis.length ? `Hedefler: ${b.kpis.map((k) => `${k.name} ${k.actual != null ? num(k.actual) : "-"}/${k.target != null ? num(k.target) : "-"} ${k.unit || ""}`.trim()).join("; ")}` : "",
      b.risks.length ? `Riskler: ${b.risks.map((r) => `${r.title} (${RISK_LABELS[r.level]})`).join("; ")}` : "",
      `Ekip: ${team.map((m) => m.name).join(", ")}`,
    ].filter(Boolean);
    void Share.share({ title: `${data.item.name} · Proje özeti`, message: lines.join("\n") });
  };

  const cd = view.countdown;
  const days = cd ? daysFrom(cd.date) : null;
  const budgetPct = c.budget.used_pct;
  const open = (section: BriefSection) => setEditing(section);
  const accent = TOOL_APPS.projeler.accent;

  return (
    <View style={styles.wrap}>
      {/* künye özeti */}
      <View style={styles.card}>
        <LinearGradient pointerEvents="none" colors={[withAlpha(accent, 0.14), withAlpha(accent, 0)]} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={styles.cardWash} />
        <View style={styles.eyebrowRow}>
          <Ionicons name="id-card-outline" size={14} color={colors.textTertiary} />
          <Text style={styles.eyebrow} {...textScale.badge}>
            PROJE KÜNYESİ ·{" "}
            <Text style={{ color: STAGE_COLORS[lc.stage] }}>{lc.stages.find((s) => s.state === "current")?.label} evresi</Text>
          </Text>
        </View>
        <View style={styles.heroRow}>
          <View style={styles.flex}>
            {b.summary ? (
              <Text style={styles.summary} {...textScale.long}>
                {b.summary}
              </Text>
            ) : (
              <Touchable onPress={() => open("identity")} style={styles.emptyCta} accessibilityRole="button">
                <Ionicons name="create-outline" size={16} color={colors.brandAccent} />
                <Text style={styles.emptyCtaText} {...textScale.dense}>
                  Projenin amacını ve özetini yazın
                </Text>
              </Touchable>
            )}
          </View>
          <View style={[styles.count, days != null && days < 0 ? styles.countPast : null]} accessibilityLabel={cd ? `${cd.label}: ${countdownText(days)}` : "Tarih belirlenmemiş"}>
            {cd ? (
              <>
                <Text style={styles.countNum} {...textScale.badge}>
                  {days === 0 ? "Bugün" : Math.abs(days ?? 0)}
                </Text>
                <Text style={styles.countLabel} numberOfLines={2} {...textScale.badge}>
                  {days === 0 ? cd.label : days != null && days > 0 ? `gün · ${cd.label}` : `gün önce · ${cd.label}`}
                </Text>
              </>
            ) : (
              <Touchable onPress={() => open("dates")} style={styles.noDate} accessibilityRole="button" accessibilityLabel="Tarih belirle">
                <Ionicons name="calendar-outline" size={20} color={colors.brandAccent} />
                <Text style={styles.countLabel} {...textScale.badge}>
                  Tarih belirle
                </Text>
              </Touchable>
            )}
          </View>
        </View>
        <View style={styles.chips}>
          {b.venue || b.city ? <InfoChip icon="location-outline" text={[b.venue, b.city].filter(Boolean).join(", ")} /> : null}
          {b.expected_count != null ? <InfoChip icon="people-outline" text={`${num(b.expected_count)} katılımcı`} /> : null}
          {b.expected_teams != null ? <InfoChip icon="shirt-outline" text={`${num(b.expected_teams)} takım`} /> : null}
          {c.cost.total > 0 ? <InfoChip icon="cash-outline" text={`${money(c.cost.total)} maliyet`} /> : null}
        </View>
        <View style={styles.completeRow}>
          <View style={styles.flex}>
            <GrowBar ratio={view.completeness.percent / 100} color={accent} height={8} replayKey={`complete-${view.completeness.percent}`} />
          </View>
          <Text style={[styles.completeText, { color: accent }]} {...textScale.badge}>
            %{view.completeness.percent} dolu
          </Text>
          <Help k="completeness" />
        </View>
        <View style={styles.btnRow}>
          <Button label={canEdit ? "Künyeyi düzenle" : "Künyeyi gör"} icon={canEdit ? "create-outline" : "eye-outline"} size="sm" onPress={() => open("identity")} />
          <Button label="Özeti paylaş" icon="share-outline" size="sm" variant="secondary" onPress={shareSummary} />
        </View>
      </View>

      {/* yaşam döngüsü */}
      <Panel title="Yaşam döngüsü" titleAccessory={<Help k="stage" />}>
        <Text style={styles.muted} {...textScale.dense}>
          Genel ilerleme %{lc.progress}
        </Text>
        <Stepper lifecycle={lc} selected={selected.key} onSelect={setStageKey} />
        <StagePanel stage={selected} lifecycle={lc} canEdit={canEdit} onToggle={toggle} onTarget={(t) => goTarget(t)} onAddCustom={addCustom} onRemoveCustom={removeCustom} onSetStage={setStage} />
      </Panel>

      {/* kartlar */}
      <Panel title="Tarih ve takvim" titleAccessory={<Help k="period_dates" />} action={{ label: canEdit ? "Düzenle" : "Ayrıntı", onPress: () => open("dates") }}>
        <TimelineStrip brief={b} />
        <View style={styles.dl}>
          <Dl label="Başlangıç" value={startShown ? formatDay(startShown) : null} note={!b.start_date && startShown ? FROM_PERIODS : undefined} onFill={() => open("dates")} />
          <Dl help="event_date" label="Etkinlik" value={eventShown ? `${formatDay(eventShown)} · ${countdownText(daysFrom(eventShown))}` : null} note={eventFromPeriods && eventShown ? FROM_PERIODS : undefined} onFill={() => open("dates")} />
          <Dl label="Bitiş" value={endShown ? formatDay(endShown) : null} note={!b.end_date && endShown ? FROM_PERIODS : undefined} onFill={() => open("dates")} />
        </View>
        {keyShown.slice(0, 6).map((k) => (
          <View key={k.id} style={styles.keyDate}>
            <Ionicons name={k.done ? "checkmark-circle" : "ellipse-outline"} size={16} color={k.done ? colors.win : colors.textTertiary} />
            <Text style={styles.keyDateWhen} {...textScale.badge}>
              {k.date ? shortDay(k.date) : "—"}
            </Text>
            <Text style={[styles.keyDateText, k.done ? styles.done : null]} numberOfLines={1} {...textScale.dense}>
              {k.label}
            </Text>
            {k.source === "periods" ? <Text style={styles.fromPeriods} {...textScale.badge}>{FROM_PERIODS}</Text> : null}
          </View>
        ))}
        <Button label="Dönemler ve tarihler" icon="calendar-outline" size="sm" variant="secondary" onPress={() => nav.go("tarihler")} />
        {isMissing("start_date", "end_date", "event_date") && !(startShown && endShown && eventShown) ? <Missing /> : null}
      </Panel>

      <Panel title="Maliyet" action={{ label: "Maliyet hesabı", onPress: () => nav.go("maliyet") }}>
        {!c.count.cost && !c.count.revenue ? (
          <View style={styles.emptyBox}>
            <Text style={styles.muted} {...textScale.long}>
              Henüz maliyet kalemi yok. Kalem bazlı hesapla planlanan ve gerçekleşen maliyeti, katılımcı başı maliyeti ve başabaş noktasını görün.
            </Text>
            <Button label="Maliyet hesabını başlat" icon="calculator-outline" size="sm" variant="secondary" onPress={() => nav.go("maliyet")} />
          </View>
        ) : (
          <>
            <View style={styles.moneyRow}>
              <Money label="Planlanan" value={money(c.cost.total)} />
              <Money label="Gerçekleşen" value={money(c.actual.cost)} />
              <Money label="Kalan ödeme" value={money(c.remaining_to_pay)} />
            </View>
            {c.budget.limit != null ? (
              <View style={styles.budget}>
                <GrowBar ratio={Math.min(100, budgetPct || 0) / 100} color={(budgetPct || 0) > 100 ? colors.danger : (budgetPct || 0) > 85 ? colors.warn : colors.win} height={8} replayKey={`budget-${budgetPct}`} />
                <Text style={styles.muted} {...textScale.dense}>
                  Bütçe tavanı {money(c.budget.limit)} · {(c.budget.left ?? 0) >= 0 ? `${money(c.budget.left)} pay kaldı` : `${money(-(c.budget.left ?? 0))} aşım`}
                </Text>
              </View>
            ) : null}
            <View style={styles.dl}>
              <Dl label="Katılımcı başı" value={c.per_participant != null ? money(c.per_participant) : "—"} />
              <Dl label="Takım başı" value={c.per_team != null ? money(c.per_team) : "—"} />
              <Dl label="Planlanan gelir" value={money(c.revenue.total)} />
              <Dl label="Kâr / zarar" value={money(c.profit)} tone={c.profit < 0 ? "danger" : "win"} />
            </View>
          </>
        )}
      </Panel>

      <Panel title="Hedef kitle" titleAccessory={<Help k="audience" />} action={{ label: canEdit ? "Düzenle" : "Ayrıntı", onPress: () => open("audience") }}>
        {b.audience ? (
          <Text style={styles.body} {...textScale.long}>
            {b.audience}
          </Text>
        ) : (
          <Fill label="Hedef kitleyi tanımlayın" onPress={() => open("audience")} />
        )}
        {b.segments.length ? (
          <View style={styles.segBlock}>
            <View style={styles.subLabel}>
              <Text style={styles.dlLabel} {...textScale.badge}>
                KİTLE SEGMENTLERİ
              </Text>
              <Help k="segments" />
            </View>
            <View style={styles.chips}>
              {b.segments.map((s) => (
                <InfoChip key={s} text={s} />
              ))}
            </View>
          </View>
        ) : null}
        <View style={styles.dl}>
          <Dl help="age" label="Yaş" value={b.age_min != null || b.age_max != null ? `${b.age_min ?? "…"}–${b.age_max ?? "…"}` : "—"} />
          <Dl help="expected" label="Katılımcı" value={b.expected_count != null ? num(b.expected_count) : "—"} />
          <Dl label="Takım" value={b.expected_teams != null ? num(b.expected_teams) : "—"} />
        </View>
      </Panel>

      <Panel title="Hedefler ve KPI" titleAccessory={<Help k="kpi" />} action={{ label: canEdit ? "Düzenle" : "Ayrıntı", onPress: () => open("goals") }}>
        {!b.kpis.length ? (
          <Fill label="Ölçülebilir hedef ekleyin" onPress={() => open("goals")} />
        ) : (
          b.kpis.map((k, i) => (
            <View key={k.id} style={styles.kpi}>
              <View style={styles.kpiHead}>
                <Text style={styles.kpiName} numberOfLines={1} {...textScale.dense}>
                  {k.name}
                </Text>
                <Text style={styles.kpiVal} {...textScale.badge}>
                  {k.actual != null ? num(k.actual) : "—"} / {k.target != null ? num(k.target) : "—"} {k.unit || ""}
                </Text>
              </View>
              <GrowBar ratio={kpiProgress(k) / 100} color={colors.brandAccent} height={6} delay={120 + i * 70} replayKey={`kpi-${k.id}-${kpiProgress(k)}`} />
            </View>
          ))
        )}
        {b.success_criteria.map((s) => (
          <View key={s} style={styles.bullet}>
            <Ionicons name="checkmark" size={14} color={colors.win} />
            <Text style={styles.bulletText} {...textScale.dense}>
              {s}
            </Text>
          </View>
        ))}
        {b.revenue_target != null || b.sponsorship_target != null ? (
          <View style={styles.dl}>
            {b.revenue_target != null ? <Dl help="revenue_target" label="Gelir hedefi" value={money(b.revenue_target)} /> : null}
            {b.sponsorship_target != null ? <Dl help="sponsorship_target" label="Sponsorluk hedefi" value={money(b.sponsorship_target)} /> : null}
            {c.budget.revenue_gap != null ? <Dl label="Hedefe kalan" value={money(Math.max(0, c.budget.revenue_gap))} tone={c.budget.revenue_gap > 0 ? "warn" : "win"} /> : null}
          </View>
        ) : null}
      </Panel>

      <Panel title="Ekip" titleAccessory={<Help k="stakeholders" />} action={{ label: "Paydaşlar", onPress: () => open("team") }}>
        {team.map((m) => (
          <View key={m.user_id} style={styles.person}>
            <Avatar name={m.name} size={32} />
            <View style={styles.flex}>
              <Text style={styles.personName} numberOfLines={1} {...textScale.dense}>
                {m.name}
              </Text>
              <Text style={styles.muted} numberOfLines={1} {...textScale.dense}>
                {m.title || ROLE_TEXT[m.role]}
              </Text>
            </View>
          </View>
        ))}
        {b.stakeholders.map((p) => (
          <View key={p.id} style={styles.bullet}>
            <Ionicons name="hand-left-outline" size={14} color={colors.textTertiary} />
            <Text style={styles.bulletText} {...textScale.dense}>
              {p.name}
              {p.role ? ` · ${p.role}` : ""}
            </Text>
          </View>
        ))}
        {team.length === 1 && canEdit ? <Fill label="Ekibe üye ekleyin" onPress={() => nav.go("ayarlar")} /> : null}
      </Panel>

      <Panel title="Riskler" titleAccessory={<Help k="risks" />} action={{ label: canEdit ? "Düzenle" : "Ayrıntı", onPress: () => open("risks") }}>
        {!b.risks.length ? (
          <Fill label="Riskleri değerlendirin" onPress={() => open("risks")} />
        ) : (
          b.risks.map((r) => (
            <View key={r.id} style={[styles.risk, { borderLeftColor: RISK_COLORS[r.level] }, r.status === "closed" ? styles.riskClosed : null]}>
              <View style={styles.flex}>
                <Text style={styles.personName} {...textScale.dense}>
                  {r.title}
                </Text>
                {r.mitigation ? (
                  <Text style={styles.muted} {...textScale.dense}>
                    Önlem: {r.mitigation}
                  </Text>
                ) : null}
              </View>
              <Text style={[styles.riskLevel, { color: RISK_COLORS[r.level] }]} {...textScale.badge}>
                {RISK_LABELS[r.level]}
              </Text>
              <Text style={styles.muted} {...textScale.badge}>
                {RISK_STATUS_LABELS[r.status]}
              </Text>
            </View>
          ))
        )}
      </Panel>

      {view.completeness.missing.length ? (
        <Panel title={`Künyede eksikler · ${view.completeness.missing.length}`}>
          {view.completeness.missing.map((m) => (
            <View key={m.key} style={styles.missRow}>
              <Text style={styles.missText} numberOfLines={2} {...textScale.dense}>
                {m.label}
              </Text>
              {m.question_id ? (
                <Touchable onPress={() => nav.go("sorular", { soru: m.question_id as number })} style={styles.linkBtn} accessibilityRole="button" accessibilityLabel={`${m.label} sorusunu aç`}>
                  <Text style={styles.link} {...textScale.dense}>
                    Soru
                  </Text>
                </Touchable>
              ) : null}
              <Button label="Tamamla" size="sm" variant="secondary" onPress={() => open(sectionOfField(m.key))} />
            </View>
          ))}
          {canEdit ? <Button label="Ekibe soru olarak sor" icon="help-circle-outline" size="sm" variant="ghost" onPress={() => void askQuestions()} /> : null}
        </Panel>
      ) : null}

      {view.notes.length ? (
        <Panel title="Künye notları">
          {view.notes.map((n) => (
            <View key={n.question_id} style={styles.note}>
              <Touchable onPress={() => nav.go("sorular", { soru: n.question_id })} accessibilityRole="button" style={styles.linkBtn}>
                <Text style={styles.link} {...textScale.dense}>
                  {n.question}
                </Text>
              </Touchable>
              <Text style={styles.body} {...textScale.long}>
                {n.answer}
              </Text>
            </View>
          ))}
        </Panel>
      ) : null}

      <BriefSheet view={view} section={editing} onClose={() => setEditing(null)} onSection={setEditing} onSave={async (body) => { await save(body); notify("Künye kaydedildi."); }} />
    </View>
  );
}

/* ------------------------------ yaşam döngüsü ------------------------------ */

function Stepper({ lifecycle, selected, onSelect }: { lifecycle: BriefView["lifecycle"]; selected: string; onSelect: (key: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stepper}>
      {lifecycle.stages.map((s) => {
        const on = selected === s.key;
        const tint = STAGE_COLORS[s.key] || colors.brand;
        const done = s.state === "past" || s.progress === 100;
        return (
          <Touchable
            key={s.key}
            feedback="chip"
            haptic="selection"
            onPress={() => onSelect(s.key)}
            style={[styles.stage, on ? { backgroundColor: withAlpha(tint, 0.14), borderColor: tint } : null]}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${s.label}: ${s.met}/${s.total} ölçüt${s.state === "current" ? " (geçerli evre)" : ""}`}
          >
            <View style={[styles.stageDot, { backgroundColor: done || s.state === "current" ? tint : "transparent", borderColor: tint }]}>
              {done ? <Ionicons name="checkmark" size={14} color={colors.onDark} /> : <Text style={[styles.stageNum, { color: s.state === "current" ? colors.onDark : tint }]} {...textScale.badge}>{s.index + 1}</Text>}
            </View>
            <View>
              <Text style={styles.stageName} {...textScale.dense}>
                {s.label}
              </Text>
              <Text style={styles.muted} {...textScale.badge}>
                {s.state === "current" ? "Şu an" : s.hint} · {s.met}/{s.total}
              </Text>
            </View>
          </Touchable>
        );
      })}
    </ScrollView>
  );
}

function StagePanel({
  stage,
  lifecycle,
  canEdit,
  onToggle,
  onTarget,
  onAddCustom,
  onRemoveCustom,
  onSetStage,
}: {
  stage: LifecycleStage;
  lifecycle: BriefView["lifecycle"];
  canEdit: boolean;
  onToggle: (c: LifecycleCriterion) => void;
  onTarget: (t: { type: string; key: string }) => void;
  onAddCustom: (stage: string, text: string) => Promise<void>;
  onRemoveCustom: (c: LifecycleCriterion) => Promise<void>;
  onSetStage: (key: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const isCurrent = lifecycle.stage === stage.key;
  const suggested = isCurrent && lifecycle.suggested_stage ? lifecycle.stages.find((s) => s.key === lifecycle.suggested_stage) : null;
  const tint = STAGE_COLORS[stage.key] || colors.brand;
  return (
    <View style={styles.stagePanel}>
      <View style={styles.stageHead}>
        <View style={styles.flex}>
          <Text style={styles.personName} {...textScale.dense}>
            {stage.label} <Text style={styles.muted}>· {stage.hint}</Text>
          </Text>
          <GrowBar ratio={stage.progress / 100} color={tint} height={6} replayKey={`stage-${stage.key}-${stage.progress}`} />
        </View>
      </View>
      {canEdit && !isCurrent ? <Button label="Bu evreye geç" size="sm" variant="secondary" icon="arrow-forward" onPress={() => onSetStage(stage.key)} /> : null}
      {canEdit && suggested ? <Button label={`${suggested.label} evresine geç`} size="sm" icon="play-forward" onPress={() => onSetStage(suggested.key)} /> : null}
      {stage.criteria.map((c) => {
        const target = targetOf(c.target);
        const locked = !canEdit || Boolean(c.auto && !c.custom);
        return (
          <View key={c.key} style={styles.crit}>
            <Touchable
              feedback="row"
              haptic="success"
              disabled={locked}
              onPress={() => onToggle(c)}
              style={styles.critMain}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: c.met, disabled: locked }}
              accessibilityLabel={c.label}
            >
              <Ionicons name={c.met ? "checkmark-circle" : "ellipse-outline"} size={24} color={c.met ? colors.win : colors.textTertiary} />
              <View style={styles.flex}>
                <Text style={[styles.critText, c.met ? styles.done : null]} {...textScale.dense}>
                  {c.label}
                </Text>
                {c.auto && !c.custom ? (
                  <Text style={styles.muted} {...textScale.badge}>
                    otomatik hesaplandı
                  </Text>
                ) : c.manual && !c.custom ? (
                  <Text style={styles.muted} {...textScale.badge}>
                    elle işaretlendi
                  </Text>
                ) : null}
              </View>
            </Touchable>
            {!c.met && target ? (
              <Touchable onPress={() => onTarget(target)} style={styles.linkBtn} accessibilityRole="button" accessibilityLabel={`${c.label}: tamamla`}>
                <Text style={styles.link} {...textScale.dense}>
                  Tamamla
                </Text>
              </Touchable>
            ) : null}
            {c.custom && canEdit ? (
              <Touchable feedback="icon" onPress={() => void onRemoveCustom(c)} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel={`${c.label} maddesini sil`}>
                <Ionicons name="trash-outline" size={18} color={colors.textTertiary} />
              </Touchable>
            ) : null}
          </View>
        );
      })}
      {canEdit ? (
        <Input
          size="sm"
          value={draft}
          onChangeText={setDraft}
          placeholder={`${stage.label} evresine madde ekle…`}
          leadingIcon="add"
          returnKeyType="done"
          blurOnSubmit={false}
          onSubmitEditing={() => {
            if (!draft.trim()) return;
            void onAddCustom(stage.key, draft.trim());
            setDraft("");
          }}
        />
      ) : null}
    </View>
  );
}

function TimelineStrip({ brief }: { brief: Brief }) {
  const layout = useMemo(() => timelineLayout(timeline(brief)), [brief]);
  if (!layout.points.length) return null;
  return (
    <View style={styles.tl} accessible accessibilityLabel={`Tarih şeridi: ${layout.points.length} tarih`}>
      <View style={styles.tlBar}>
        {layout.today != null ? <View style={[styles.tlToday, { left: `${layout.today}%` }]} /> : null}
        {layout.points.map((p) => (
          <View
            key={p.key}
            style={[
              styles.tlPt,
              { left: `${Math.min(97, Math.max(0, p.at - 1.5))}%` },
              p.kind === "event" ? styles.tlEvent : p.kind === "milestone" ? styles.tlMile : null,
              p.done ? styles.tlDone : null,
            ]}
          />
        ))}
      </View>
      <View style={styles.tlEnds}>
        <Text style={styles.muted} {...textScale.badge}>
          {shortDay(layout.points[0].date)}
        </Text>
        <Text style={styles.muted} {...textScale.badge}>
          {layout.points.length} tarih
        </Text>
        <Text style={styles.muted} {...textScale.badge}>
          {shortDay(layout.points[layout.points.length - 1].date)}
        </Text>
      </View>
    </View>
  );
}

/* -------------------------------- küçük parçalar -------------------------------- */

function InfoChip({ icon, text }: { icon?: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={styles.infoChip}>
      {icon ? <Ionicons name={icon} size={13} color={colors.textSecondary} /> : null}
      <Text style={styles.infoChipText} numberOfLines={1} {...textScale.badge}>
        {text}
      </Text>
    </View>
  );
}
const FROM_PERIODS = "Tarihler'den";
function Dl({ label, value, onFill, tone, note, help }: { label: string; value: string | null; onFill?: () => void; tone?: "win" | "danger" | "warn"; note?: string; help?: GlossaryKey }) {
  const tint = tone === "danger" ? colors.danger : tone === "warn" ? colors.warn : tone === "win" ? colors.win : colors.textPrimary;
  return (
    <View style={styles.dlItem}>
      <View style={styles.subLabel}>
        <Text style={styles.dlLabel} {...textScale.badge}>
          {label.toLocaleUpperCase("tr-TR")}
        </Text>
        {help ? <Help k={help} /> : null}
      </View>
      {value == null ? (
        <Touchable onPress={onFill} accessibilityRole="button" accessibilityLabel={`${label}: belirle`} style={styles.fillInline}>
          <Ionicons name="add" size={14} color={colors.brandAccent} />
          <Text style={styles.link} {...textScale.dense}>
            Belirle
          </Text>
        </Touchable>
      ) : (
        <>
          <Text style={[styles.dlValue, { color: tint }]} {...textScale.dense}>
            {value}
          </Text>
          {note ? <Text style={styles.fromPeriods} {...textScale.badge}>{note}</Text> : null}
        </>
      )}
    </View>
  );
}
function Money({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.moneyItem}>
      <Text style={styles.dlLabel} {...textScale.badge}>
        {label.toLocaleUpperCase("tr-TR")}
      </Text>
      <Text style={styles.moneyValue} numberOfLines={1} adjustsFontSizeToFit {...textScale.badge}>
        {value}
      </Text>
    </View>
  );
}
function Fill({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Touchable onPress={onPress} style={styles.emptyCta} accessibilityRole="button">
      <Ionicons name="add-circle-outline" size={18} color={colors.brandAccent} />
      <Text style={styles.emptyCtaText} {...textScale.dense}>
        {label}
      </Text>
    </Touchable>
  );
}
function Missing() {
  return (
    <View style={styles.missing}>
      <Ionicons name="alert-circle-outline" size={14} color={colors.warn} />
      <Text style={styles.muted} {...textScale.badge}>
        Tarihler eksik
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  wrap: { gap: space.md },
  card: { gap: space.md, padding: space.lg, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border, overflow: "hidden" },
  cardWash: { position: "absolute", top: 0, left: 0, right: 0, height: 120 },
  segBlock: { gap: space.xs },
  subLabel: { flexDirection: "row", alignItems: "center", gap: space.xs },
  eyebrowRow: { flexDirection: "row", alignItems: "center", gap: space.xs },
  eyebrow: { ...type.overline, color: colors.textTertiary },
  heroRow: { flexDirection: "row", alignItems: "flex-start", gap: space.md },
  summary: { ...type.body, color: colors.textPrimary },
  emptyCta: { flexDirection: "row", alignItems: "center", gap: space.xs, minHeight: 44 },
  emptyCtaText: { ...type.label, color: colors.brandAccent, flexShrink: 1 },
  count: { minWidth: 84, alignItems: "center", justifyContent: "center", gap: space.xxs, padding: space.sm, borderRadius: radius.lg, backgroundColor: colors.brandDim },
  countPast: { backgroundColor: colors.surface2 },
  countNum: { ...type.metric, color: colors.textPrimary },
  countLabel: { ...type.micro, color: colors.textSecondary, textAlign: "center" },
  noDate: { alignItems: "center", gap: space.xxs, minHeight: 44, justifyContent: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  infoChip: { flexDirection: "row", alignItems: "center", gap: space.xxs, paddingHorizontal: space.sm, paddingVertical: space.xxs + 1, borderRadius: radius.pill, backgroundColor: colors.surface2, maxWidth: "100%" },
  infoChipText: { ...type.labelXs, color: colors.textSecondary, flexShrink: 1 },
  completeRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  completeText: { ...type.tableNumStrong, color: colors.textSecondary },
  btnRow: { flexDirection: "row", gap: space.sm, flexWrap: "wrap" },
  muted: { ...type.caption, color: colors.textSecondary },
  body: { ...type.body, color: colors.textPrimary },
  link: { ...type.label, color: colors.brandAccent },
  linkBtn: { minHeight: 44, justifyContent: "center", paddingHorizontal: space.sm },
  iconBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  done: { textDecorationLine: "line-through", color: colors.textTertiary },
  stepper: { gap: space.sm, paddingVertical: space.sm },
  stage: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 52, paddingHorizontal: space.md, borderRadius: radius.lg, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface2 },
  stageDot: { width: 28, height: 28, borderRadius: radius.pill, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  stageNum: { ...type.labelSm },
  stageName: { ...type.h4, color: colors.textPrimary },
  stagePanel: { gap: space.sm, paddingTop: space.xs },
  stageHead: { flexDirection: "row", alignItems: "center", gap: space.md },
  crit: { flexDirection: "row", alignItems: "center", minHeight: 48 },
  critMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 48 },
  critText: { ...type.body, color: colors.textPrimary },
  dl: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  dlItem: { flexBasis: "30%", flexGrow: 1, gap: space.xxs, padding: space.sm, borderRadius: radius.md, backgroundColor: colors.surface2 },
  dlLabel: { ...type.nano, color: colors.textTertiary },
  dlValue: { ...type.label },
  fillInline: { flexDirection: "row", alignItems: "center", gap: space.xxs, minHeight: 28 },
  keyDate: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 32 },
  keyDateWhen: { ...type.tableNumStrong, color: colors.textSecondary, width: 60 },
  keyDateText: { ...type.bodySm, color: colors.textPrimary, flex: 1 },
  emptyBox: { gap: space.sm },
  moneyRow: { flexDirection: "row", gap: space.sm },
  moneyItem: { flex: 1, gap: space.xxs, padding: space.sm, borderRadius: radius.md, backgroundColor: colors.surface2 },
  moneyValue: { ...type.metricSm, color: colors.textPrimary },
  budget: { gap: space.xs },
  kpi: { gap: space.xs },
  kpiHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
  kpiName: { ...type.label, color: colors.textPrimary, flex: 1 },
  kpiVal: { ...type.tableNumStrong, color: colors.textSecondary },
  bullet: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 28 },
  bulletText: { ...type.bodySm, color: colors.textPrimary, flex: 1 },
  person: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 44 },
  personName: { ...type.h4, color: colors.textPrimary },
  risk: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingLeft: space.sm, borderLeftWidth: 3, minHeight: 44 },
  riskClosed: { opacity: 0.55 },
  riskLevel: { ...type.labelXs },
  missRow: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 48 },
  missText: { ...type.bodySm, color: colors.textPrimary, flex: 1 },
  missing: { flexDirection: "row", alignItems: "center", gap: space.xs },
  note: { gap: space.xxs },
  tl: { gap: space.xs },
  tlBar: { height: 16, justifyContent: "center", borderRadius: radius.pill },
  tlToday: { position: "absolute", top: 0, bottom: 0, width: 2, borderRadius: radius.pill, backgroundColor: colors.danger },
  tlPt: { position: "absolute", top: 3, width: 10, height: 10, borderRadius: radius.pill, backgroundColor: colors.brandAccent },
  tlEvent: { top: 1, width: 14, height: 14, backgroundColor: colors.warn },
  tlMile: { backgroundColor: colors.textTertiary },
  tlDone: { backgroundColor: colors.win },
  fromPeriods: { ...type.nano, color: colors.brandAccent },
  tlEnds: { flexDirection: "row", justifyContent: "space-between" },
});
