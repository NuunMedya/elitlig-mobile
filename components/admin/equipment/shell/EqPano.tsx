/**
 * EKİPMAN PANOSU — koyu sahne (Hero), dikkat şeridi ve animasyonlu grafikler.
 *
 * Toplam kalem, zimmette, bakımda ve arızalı sayarak gelir; halka envanterin
 * sağlam payını (bakımda ya da arızalı olmayanlar) doldurur. Dikkat şeridi
 * geciken iade, bakım zamanı, açık arıza, düşük stok ve garanti / sigorta
 * uyarılarını tek dokunuşla ilgili ekrana taşır. Aşağıda durum halkası, değer
 * çubukları, kategori / konum dağılımı ve kısa listeler bulunur. "Hareketi
 * azalt" açıksa her şey doğrudan son hâlini gösterir.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Panel } from "@/components/admin";
import { CountFormatted, CountNumber } from "@/components/admin/tools/charts/CountText";
import { Donut, sliceColor } from "@/components/admin/tools/charts/Donut";
import { GrowBar } from "@/components/admin/tools/charts/MiniTrend";
import { Ring } from "@/components/admin/tools/charts/Ring";
import { STAGE_TONE } from "@/components/admin/tools/ToolKit";
import { Aurora, EmptyState, ErrorState, Reveal, Touchable } from "@/components/ui";
import { formatDate, formatDateTime } from "@/lib/admin/format";
import { STATUS_META, daysLabel, eqKeys, eqMoney, eqNum, getEqDashboard, listMyEqAssignments, seedEqCategories, type EqDashboard, type EqStatus } from "@/lib/api/admin/equipment";
import { colors, hairline, radius, space, textScale, type, upperTR } from "@/theme";
import { useAdminMutation } from "@/components/admin";

import { useEq } from "../EqKit";
import { useEqRefresh } from "../EqSheets";
import { EqHead, EqLoading, EqScroll, MiniRow, eqStyles } from "./parts";

type IconName = keyof typeof Ionicons.glyphMap;

/* --------------------------------- Hero --------------------------------- */

function EqHero({ t, onStat }: { t: Record<string, number>; onStat: (key: "all" | "held" | "maintenance" | "broken") => void }) {
  const total = t.items ?? 0;
  const held = (t.assigned ?? 0) + (t.in_use ?? 0);
  const maint = t.maintenance ?? 0;
  const broken = t.broken ?? 0;
  const healthy = total ? Math.max(0, total - maint - broken) / total : 0;
  const pct = Math.round(healthy * 100);
  const headline = `${eqNum(total)} kalem`;
  const caption = [`${eqNum(t.units ?? total)} birim`, t.holders ? `${t.holders} kişide zimmet` : null, t.book_value ? `güncel değer ${eqMoney(t.book_value)}` : null].filter(Boolean).join(" · ");
  return (
    <View style={styles.stage}>
      <LinearGradient colors={colors.gradientAdminStage} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <Aurora variant="stage" />
      <Text style={styles.overline} numberOfLines={1} {...textScale.badge}>
        {upperTR("Envanter durumu")}
      </Text>
      <View style={styles.head}>
        <Ring value={healthy} size={108} stroke={12} color={broken ? STAGE_TONE.warn : STAGE_TONE.win} track={colors.inkPill} replayKey="eq-hero" accessibilityLabel={`Envanterin yüzde ${pct} kadarı sağlam`}>
          <Text style={styles.ringValue} {...textScale.badge}>
            %{pct}
          </Text>
          <Text style={styles.ringLabel} {...textScale.badge}>
            SAĞLAM
          </Text>
        </Ring>
        <View style={styles.flex}>
          <Text style={styles.headline} numberOfLines={2} {...textScale.dense}>
            {headline}
          </Text>
          <Text style={styles.caption} numberOfLines={3} {...textScale.dense}>
            {caption || "Henüz değer girilmemiş"}
          </Text>
        </View>
      </View>
      <View style={styles.stats}>
        <HeroStat label="Toplam" value={total} onPress={() => onStat("all")} />
        <HeroStat label="Zimmette" value={held} color={STAGE_TONE.accent} onPress={() => onStat("held")} divided />
        <HeroStat label="Bakımda" value={maint} color={maint ? STAGE_TONE.warn : undefined} onPress={() => onStat("maintenance")} divided />
        <HeroStat label="Arızalı" value={broken} color={broken ? STAGE_TONE.danger : undefined} onPress={() => onStat("broken")} divided />
      </View>
    </View>
  );
}

function HeroStat({ label, value, color, onPress, divided }: { label: string; value: number; color?: string; onPress: () => void; divided?: boolean }) {
  return (
    <Touchable feedback="chip" haptic="selection" onPress={onPress} style={[styles.stat, divided ? styles.statDivided : null]} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`}>
      <CountNumber value={value} style={[styles.statValue, color ? { color } : null]} />
      <Text style={styles.statLabel} numberOfLines={1} {...textScale.badge}>
        {upperTR(label)}
      </Text>
    </Touchable>
  );
}

/* ----------------------------- dikkat şeridi ----------------------------- */

interface AttentionRow {
  key: string;
  icon: IconName;
  tint: string;
  soft: string;
  title: string;
  sub: string;
  onPress: () => void;
}

function EqAttention({ rows: all }: { rows: AttentionRow[] }) {
  let rows = all;
  if (!rows.length) return null;
  rows = rows.slice(0, 4);
  const danger = rows.some((r) => r.tint === colors.danger);
  return (
    <View style={[styles.card, danger ? styles.cardLate : null]}>
      {rows.map((row, index) => (
        <Touchable key={row.key} feedback="row" haptic="selection" onPress={row.onPress} style={[styles.row, index > 0 ? styles.rowDivided : null]} accessibilityRole="button" accessibilityLabel={`${row.title}. ${row.sub}`}>
          <View style={[styles.icon, { backgroundColor: row.soft }]}>
            <Ionicons name={row.icon} size={18} color={row.tint} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.rowTitle} numberOfLines={1} {...textScale.dense}>
              {row.title}
            </Text>
            <Text style={styles.rowSub} numberOfLines={1} {...textScale.dense}>
              {row.sub}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
        </Touchable>
      ))}
    </View>
  );
}

/* -------------------------------- grafikler -------------------------------- */

const STATUS_ORDER: EqStatus[] = ["in_stock", "assigned", "in_use", "maintenance", "broken"];

function EqCharts({ t, d, onStatus, onCategory, onLocation }: { t: Record<string, number>; d: EqDashboard; onStatus: (s: EqStatus) => void; onCategory: (key: string | number) => void; onLocation: (key: string | number) => void }) {
  const [selected, setSelected] = useState<number | null>(null);
  const slices = STATUS_ORDER.map((k) => ({ key: k, name: STATUS_META[k].label, value: t[k] ?? 0 })).filter((s) => s.value > 0);
  const sel = selected != null ? slices[selected] : null;
  const purchase = t.purchase_value ?? 0;
  const book = t.book_value ?? 0;
  const catMax = Math.max(1, ...d.by_category.map((r) => r.value));
  const locMax = Math.max(1, ...d.by_location.map((r) => r.count));
  return (
    <View style={styles.gap}>
      {slices.length ? (
        <View style={styles.chartCard}>
          <View style={styles.flex}>
            <Text style={styles.chartTitle} {...textScale.dense}>
              Durum dağılımı
            </Text>
            <Text style={styles.rowSub} numberOfLines={1} {...textScale.dense}>
              Halkaya dokunarak durum seç
            </Text>
          </View>
          <View style={styles.donutRow}>
            <Donut slices={slices} selected={selected} onSelect={(i) => setSelected(selected === i ? null : i)} centerTop={sel ? sel.name : "Kalem"} centerBottom={String(sel ? sel.value : slices.reduce((s, x) => s + x.value, 0))} replayKey={`eq-donut-${slices.length}`} size={150} stroke={20} />
            <View style={styles.legend}>
              {slices.map((s, i) => (
                <Touchable key={s.key} feedback="chip" haptic="selection" onPress={() => setSelected(selected === i ? null : i)} style={styles.legendRow} accessibilityRole="button" accessibilityLabel={`${s.name}: ${s.value}`}>
                  <View style={[styles.swatch, { backgroundColor: sliceColor(i) }]} />
                  <Text style={[styles.legendText, selected === i ? styles.legendOn : null]} numberOfLines={1} {...textScale.dense}>
                    {s.name}
                  </Text>
                  <Text style={styles.legendNum} {...textScale.badge}>
                    {s.value}
                  </Text>
                </Touchable>
              ))}
            </View>
          </View>
          {sel ? (
            <Touchable feedback="chip" haptic="light" onPress={() => onStatus(sel.key)} style={styles.openBtn} accessibilityRole="button" accessibilityLabel={`${sel.name} kalemlerini envanterde aç`}>
              <Text style={styles.openText} {...textScale.dense}>
                {sel.name} kalemlerini aç
              </Text>
              <Ionicons name="arrow-forward" size={14} color={colors.brandAccent} />
            </Touchable>
          ) : null}
        </View>
      ) : null}

      {purchase || book ? (
        <View style={styles.chartCard}>
          <View style={styles.valueHead}>
            <View style={styles.flex}>
              <Text style={styles.valueLabel} {...textScale.badge}>
                {upperTR("Güncel değer")}
              </Text>
              <CountFormatted value={book} format={(v) => eqMoney(v)} style={styles.valueBig} />
            </View>
            <View style={styles.valueSide}>
              <Text style={styles.valueLabel} {...textScale.badge}>
                {upperTR("Alış değeri")}
              </Text>
              <Text style={styles.valueSmall} numberOfLines={1} {...textScale.badge}>
                {eqMoney(purchase)}
              </Text>
            </View>
          </View>
          <GrowBar ratio={purchase ? book / purchase : 0} color={colors.brand} height={10} replayKey={`eq-value-${book}-${purchase}`} />
          <Text style={styles.rowSub} {...textScale.dense}>
            Amortisman {eqMoney(t.depreciation)} · bu yıl bakım gideri {eqMoney(t.maintenance_cost_year)}
          </Text>
        </View>
      ) : null}

      {d.by_category.length ? (
        <View style={styles.chartCard}>
          <Text style={styles.chartTitle} {...textScale.dense}>
            Kategoriye göre değer
          </Text>
          <View style={styles.bars}>
            {d.by_category.slice(0, 6).map((r, i) => (
              <Touchable key={String(r.key)} feedback="row" haptic="selection" onPress={() => onCategory(r.key)} style={styles.barRow} accessibilityRole="button" accessibilityLabel={`${r.label}: ${r.count} kalem, ${eqMoney(r.value)}`}>
                <View style={styles.barHead}>
                  <Text style={styles.barName} numberOfLines={1} {...textScale.dense}>
                    {r.label}
                  </Text>
                  <Text style={styles.barPct} {...textScale.badge}>
                    {r.count} · {eqMoney(r.value)}
                  </Text>
                </View>
                <GrowBar ratio={r.value / catMax} color={sliceColor(i)} height={8} delay={150 + i * 80} replayKey={`eq-cat-${r.key}-${r.value}`} />
              </Touchable>
            ))}
          </View>
        </View>
      ) : null}

      {d.by_location.length ? (
        <View style={styles.chartCard}>
          <Text style={styles.chartTitle} {...textScale.dense}>
            Konuma göre dağılım
          </Text>
          <View style={styles.bars}>
            {d.by_location.slice(0, 6).map((r, i) => (
              <Touchable key={String(r.key)} feedback="row" haptic="selection" onPress={() => onLocation(r.key)} style={styles.barRow} accessibilityRole="button" accessibilityLabel={`${r.label}: ${r.count} kalem`}>
                <View style={styles.barHead}>
                  <Text style={styles.barName} numberOfLines={1} {...textScale.dense}>
                    {r.label}
                  </Text>
                  <Text style={styles.barPct} {...textScale.badge}>
                    {r.count} kalem
                  </Text>
                </View>
                <GrowBar ratio={r.count / locMax} color={colors.accent} height={8} delay={150 + i * 80} replayKey={`eq-loc-${r.key}-${r.count}`} />
              </Touchable>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/* ---------------------------------- pano ---------------------------------- */

export function EqDashboardSection() {
  const eq = useEq();
  const refresh = useEqRefresh();
  const dash = useQuery({ queryKey: [...eqKeys.all, "dashboard"], queryFn: getEqDashboard });
  const mine = useQuery({ queryKey: [...eqKeys.all, "mine"], queryFn: listMyEqAssignments });
  const seed = useAdminMutation((_: void) => seedEqCategories(), {
    success: (r) => (r.added ? `${r.added} kategori eklendi.` : "Önerilen kategoriler zaten var."),
    onSuccess: () => void refresh(),
  });
  const d = dash.data;
  const t = d?.totals ?? {};
  const reload = () => {
    void dash.refetch();
    void mine.refetch();
  };

  const attention: AttentionRow[] = [];
  if (d) {
    const late = d.alerts.overdue_returns;
    if (t.overdue_returns) {
      attention.push({ key: "late", icon: "alert-circle", tint: colors.danger, soft: colors.dangerDim, title: `${t.overdue_returns} iade gecikti`, sub: late[0] ? `${late[0].item_name} · ${late[0].holder_name} · ${late[0].days_late} gün` : "Kimde ne var listesinde gecikenler", onPress: () => eq.go("zimmet") });
    }
    if (t.maintenance_due || t.maintenance_overdue) {
      const first = d.alerts.maintenance[0];
      attention.push({
        key: "maint", icon: "construct", tint: t.maintenance_overdue ? colors.danger : colors.warn, soft: t.maintenance_overdue ? colors.dangerDim : colors.warnDim,
        title: t.maintenance_overdue ? `${t.maintenance_overdue} bakım gecikti` : `${t.maintenance_due} bakım zamanı yaklaştı`,
        sub: first ? `${first.name} · ${daysLabel(first.days_left)}` : "Bakım takvimini aç", onPress: () => eq.go("bakim"),
      });
    }
    if (t.open_faults) {
      const f = d.alerts.faults[0];
      attention.push({ key: "fault", icon: "warning", tint: colors.danger, soft: colors.dangerDim, title: `${t.open_faults} açık arıza / servis`, sub: f ? `${f.item_name} · ${f.title}` : "Bakım ekranında", onPress: () => eq.go("bakim") });
    }
    if (t.low_stock) {
      const s = d.alerts.low_stock[0];
      attention.push({ key: "stock", icon: "layers", tint: colors.warn, soft: colors.warnDim, title: `${t.low_stock} üründe stok düşük`, sub: s ? `${s.name} · ${eqNum(s.available)} ${s.unit ?? ""} kaldı` : "Minimum stok altında", onPress: () => eq.goInventory({ alert: "low_stock" }) });
    }
    if (t.warranty_soon || t.insurance_soon) {
      attention.push({ key: "warr", icon: "shield-checkmark", tint: colors.warn, soft: colors.warnDim, title: `${t.warranty_soon ?? 0} garanti · ${t.insurance_soon ?? 0} sigorta bitiyor`, sub: "30 gün içinde", onPress: () => eq.goInventory({ alert: t.warranty_soon ? "warranty" : "insurance" }) });
    }
  }

  return (
    <EqScroll onRefresh={reload} refreshing={dash.isRefetching}>
      {dash.isLoading ? (
        <EqLoading hero />
      ) : dash.error && !d ? (
        <ErrorState error={dash.error} onRetry={() => dash.refetch()} variant="inline" />
      ) : d ? (
        !t.items && !t.retired && !t.lost ? (
          <EmptyState
            icon="cube-outline"
            title="Envanter henüz boş"
            body="Organizasyonun tüm ekipmanını tek yerde izleyin: nerede, kimde, ne kadar değerli, bakımı ne zaman. Önce kategorileri hazırlayıp ilk ekipmanı ekleyin."
            action={eq.perms.manage ? { label: "Yeni ekipman", onPress: () => eq.edit(null) } : undefined}
            secondaryAction={eq.perms.manage && !eq.meta.categories.length ? { label: "Önerilen kategorileri ekle", onPress: () => seed.mutate() } : undefined}
            variant="inline"
          />
        ) : (
          <>
            <Reveal index={0}>
              <EqHero
                t={t}
                onStat={(key) =>
                  eq.goInventory(key === "all" ? {} : key === "held" ? { holder: "any" } : key === "maintenance" ? { status: ["maintenance"] } : { status: ["broken"] })
                }
              />
            </Reveal>
            <Reveal index={1}>
              <EqAttention rows={attention} />
            </Reveal>
            {mine.data?.length ? (
              <Reveal index={2}>
                <Panel title={`Benim üzerimdeki ekipman (${mine.data.length})`} action={{ label: "Tutanak", onPress: () => eq.receipt(mine.data ?? []) }}>
                  {mine.data.map((a) => (
                    <MiniRow key={a.id} title={a.item_name} sub={`${a.asset_tag} · ${a.kind_label ?? ""}${a.item_tracking === "bulk" ? ` · ${eqNum(a.quantity)} ${a.item_unit ?? ""}` : ""}`} when={a.due_at ? `iade ${formatDate(a.due_at, false)}` : "süresiz"} late={a.overdue} onPress={() => eq.openItem(a.item_id)} />
                  ))}
                </Panel>
              </Reveal>
            ) : null}
            <Reveal index={3}>
              <EqCharts
                t={t}
                d={d}
                onStatus={(s) => eq.goInventory({ status: [s] })}
                onCategory={(key) => eq.goInventory({ category_id: key && key !== "none" ? String(key) : "none" })}
                onLocation={(key) => eq.goInventory({ location_id: key && key !== "none" ? String(key) : "none" })}
              />
            </Reveal>

            <EqHead title="Bakım takvimi" action={{ label: "Tümü", onPress: () => eq.go("bakim") }} />
            <Panel>
              {d.alerts.maintenance.length ? d.alerts.maintenance.slice(0, 4).map((m) => (
                <MiniRow key={m.id} title={m.name} sub={`${m.asset_tag}${m.location_path ? ` · ${m.location_path}` : ""}`} when={daysLabel(m.days_left)} late={m.state === "overdue"} onPress={() => eq.openItem(m.id)} />
              )) : <Text style={eqStyles.muted} {...textScale.dense}>Yaklaşan bakım yok.</Text>}
            </Panel>
            <EqHead title="Yaklaşan rezervasyonlar" action={{ label: "Tümü", onPress: () => eq.go("rezervasyon") }} />
            <Panel>
              {d.reservations.length ? d.reservations.slice(0, 4).map((r) => (
                <MiniRow key={r.id} title={r.title} sub={r.item_name} when={formatDate(r.start_at, false)} onPress={() => eq.openItem(r.item_id)} />
              )) : <Text style={eqStyles.muted} {...textScale.dense}>Rezervasyon yok.</Text>}
            </Panel>
            {d.alerts.warranty.length || d.alerts.insurance.length ? (
              <>
                <EqHead title="Garanti ve sigorta" />
                <Panel>
                  {d.alerts.warranty.slice(0, 3).map((w) => <MiniRow key={`w${w.id}`} title={w.name} sub={`${w.asset_tag} · garanti`} when={daysLabel(w.days_left)} onPress={() => eq.openItem(w.id)} />)}
                  {d.alerts.insurance.slice(0, 3).map((w) => <MiniRow key={`i${w.id}`} title={w.name} sub={`${w.asset_tag} · sigorta`} when={daysLabel(w.days_left)} late={w.state === "expired"} onPress={() => eq.openItem(w.id)} />)}
                </Panel>
              </>
            ) : null}
            {d.alerts.low_stock.length ? (
              <>
                <EqHead title="Düşük stok" />
                <Panel>
                  {d.alerts.low_stock.slice(0, 4).map((s) => (
                    <MiniRow key={s.id} title={s.name} sub={`${s.asset_tag} · minimum ${eqNum(s.min_quantity)} ${s.unit ?? ""}`} when={`${eqNum(s.available)} kaldı`} late onPress={() => eq.openItem(s.id)} />
                  ))}
                </Panel>
              </>
            ) : null}
            <EqHead title="Son hareketler" action={{ label: "Tümü", onPress: () => eq.go("gecmis") }} />
            <Panel>
              {d.recent.length ? d.recent.slice(0, 5).map((e) => (
                <MiniRow key={e.id} title={e.item_name ?? ""} sub={`${e.summary} · ${e.user_name ?? ""}`} when={formatDateTime(e.created_at).slice(0, 11)} onPress={e.item_id ? () => eq.openItem(e.item_id as number) : undefined} />
              )) : <Text style={eqStyles.muted} {...textScale.dense}>Henüz hareket yok.</Text>}
            </Panel>
          </>
        )
      ) : null}
    </EqScroll>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.md },
  flex: { flex: 1, minWidth: 0, gap: space.xs },
  stage: { borderRadius: radius.xxl, overflow: "hidden", backgroundColor: colors.adminBar, padding: space.lg, gap: space.md, borderWidth: hairline, borderColor: colors.inkTileBorder },
  overline: { ...type.overline, color: colors.onDarkMuted },
  head: { flexDirection: "row", alignItems: "center", gap: space.lg },
  ringValue: { ...type.scoreLg, color: colors.onDark },
  ringLabel: { ...type.nano, color: colors.onDarkMuted, marginTop: space.xxs },
  headline: { ...type.h1, color: colors.onDark },
  caption: { ...type.bodySm, color: colors.onDarkMuted },
  stats: { flexDirection: "row", borderRadius: radius.lg, backgroundColor: colors.inkTile, borderWidth: hairline, borderColor: colors.inkTileBorder },
  stat: { flex: 1, alignItems: "center", gap: space.xxs, paddingVertical: space.md, paddingHorizontal: space.xs, minHeight: 64 },
  statDivided: { borderLeftWidth: hairline, borderLeftColor: colors.inkTileBorder },
  statValue: { ...type.metricSm, color: colors.onDark },
  statLabel: { ...type.micro, color: colors.onDarkMuted },
  card: { borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border, overflow: "hidden" },
  cardLate: { borderColor: colors.danger },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 60, paddingHorizontal: space.lg, paddingVertical: space.sm },
  rowDivided: { borderTopWidth: hairline, borderTopColor: colors.separator },
  icon: { width: 36, height: 36, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  rowTitle: { ...type.h3, color: colors.textPrimary },
  rowSub: { ...type.caption, color: colors.textSecondary },
  chartCard: { gap: space.md, padding: space.lg, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  chartTitle: { ...type.h3, color: colors.textPrimary },
  donutRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  legend: { flex: 1, gap: space.xxs },
  legendRow: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 36 },
  swatch: { width: 10, height: 10, borderRadius: radius.pill },
  legendText: { ...type.bodySm, color: colors.textSecondary, flex: 1 },
  legendOn: { color: colors.textPrimary },
  legendNum: { ...type.tableNumStrong, color: colors.textPrimary },
  openBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.xs, minHeight: 44, borderRadius: radius.lg, backgroundColor: colors.brandDim },
  openText: { ...type.label, color: colors.brandAccent },
  valueHead: { flexDirection: "row", alignItems: "flex-end", gap: space.md },
  valueLabel: { ...type.micro, color: colors.textTertiary },
  valueBig: { ...type.metric, color: colors.textPrimary },
  valueSide: { alignItems: "flex-end", gap: space.xxs },
  valueSmall: { ...type.tableNumStrong, color: colors.textSecondary },
  bars: { gap: space.xs },
  barRow: { gap: space.xs, minHeight: 44, justifyContent: "center" },
  barHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
  barName: { ...type.label, color: colors.textPrimary, flex: 1 },
  barPct: { ...type.tableNumStrong, color: colors.textSecondary },
});
