/**
 * ELİT LİRA RAPORLARI (web /yonetim/admin/elit-lira — cityEconomy/*)
 *
 * Kulüp Şehri 2.0'ın oyun parası Elit Lira'nın yönetim görünümü. Yönetim
 * uygulama DIŞINDA kampanyalar yürütür ("20.000 EL toplayana forma"):
 *   Kampanya  tarih aralığında X EL kazananlar, iletişim bilgisiyle; CSV paylaş
 *   Ekonomi   günlük EL akışı, toplamlar, aktif şehirler, yıldızlar
 *   Akademi   oyuncu satışı, teklifler, en çok satanlar
 *   Şüpheli   hile / tutarsızlık sebepleri; "EL düzelt" ile müdahale
 * Yetki: career.view (kapıda). Bakiye düzeltme / bonus: career.manage —
 * düğme yetkisizde gizlenir, sunucu da denetler. Düzeltme sebep yazılarak
 * ve onaylanarak yapılır; işlem kaydına geçer.
 */

import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useMemo, useState } from "react";
import { Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";

import { AdminList, AdminScreen, DateField, FormSheet, InfoLine, Panel, RecordCard, StatRow, confirmAction, type FieldDef } from "@/components/admin";
import { shareCsv } from "@/components/admin/evaluations/shareCsv";
import { Button, Chip, ChipGroup, ErrorState, Input, Skeleton, Tabs, refreshControlProps, useToast } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { hasPermission } from "@/lib/admin/access";
import { formatDate, formatDateTime } from "@/lib/admin/format";
import {
  CAMPAIGN_SORTS, CITY_TABS, KIND_LABELS, MEMBER_KINDS, RANGE_PRESETS, SEVERITY, THRESHOLD_PRESETS, adjustEl, fmtEl, fmtNum, fmtSigned, getAcademy, getCampaign, getCampaignCsv,
  getEconomy, getElMember, getSuspicious, presetRange, reportKeys, type CampaignRow, type CityTab,
} from "@/lib/api/admin/reports";
import { useAuth } from "@/providers/AuthProvider";
import { frame, colors, layout, space, textScale, type } from "@/theme";

const DEFAULT_RANGE: Record<CityTab, string> = { kampanya: "month", ekonomi: "last30", akademi: "last30", supheli: "last7" };
const PAGE = 50;

interface AdjustTarget {
  user_id: number;
  name?: string;
  balance?: number;
}

export default function CityEconomyScreen() {
  const auth = useAuth();
  const manage = hasPermission(auth.user, "career.manage");
  const client = useQueryClient();
  const [tab, setTab] = useState<CityTab>("kampanya");
  const [preset, setPreset] = useState<Record<CityTab, string>>(DEFAULT_RANGE);
  const [custom, setCustom] = useState(() => presetRange("last30"));
  const [adjust, setAdjust] = useState<AdjustTarget | null>(null);

  const key = preset[tab];
  const range = key === "custom" ? custom : presetRange(key);
  const invalid = key === "custom" && (!custom.from || !custom.to || custom.from > custom.to);
  const reload = () => void client.invalidateQueries({ queryKey: reportKeys.city });

  const header = (
    <View style={styles.head}>
      <ChipGroup scrollable contentPadding={0}>
        {RANGE_PRESETS.map((p) => <Chip key={p.key} label={p.label} size="sm" selected={key === p.key} onPress={() => setPreset((s) => ({ ...s, [tab]: p.key }))} />)}
      </ChipGroup>
      {key === "custom" ? (
        <View style={styles.dates}>
          <View style={styles.flex}><DateField label="Başlangıç" value={custom.from} onChange={(v) => v && setCustom((c) => ({ ...c, from: v }))} /></View>
          <View style={styles.flex}><DateField label="Bitiş" value={custom.to} onChange={(v) => v && setCustom((c) => ({ ...c, to: v }))} /></View>
        </View>
      ) : null}
      {invalid ? <Text style={styles.warn} {...textScale.dense}>Başlangıç, bitişten önce olmalıdır.</Text> : <Text style={styles.sub} {...textScale.dense}>{formatDate(range.from)} – {formatDate(range.to)} · günler Türkiye saatiyle</Text>}
    </View>
  );

  return (
    <AdminScreen
      title="Elit Lira raporları"
      subtitle="Kampanya, ekonomi, akademi ve şüpheli hareketler"
      permission={["career.view"]}
      scroll={false}
      bottom={<Tabs items={CITY_TABS.map((t) => ({ key: t.key, label: t.label }))} value={tab} onChange={(k) => setTab(k as CityTab)} distribute="equal" />}
    >
      {tab === "kampanya" ? <CampaignTab header={header} range={range} invalid={invalid} manage={manage} onAdjust={setAdjust} /> : null}
      {tab === "ekonomi" ? <EconomyTab header={header} range={range} invalid={invalid} /> : null}
      {tab === "akademi" ? <AcademyTab header={header} range={range} invalid={invalid} /> : null}
      {tab === "supheli" ? <SuspiciousTab header={header} range={range} invalid={invalid} manage={manage} onAdjust={setAdjust} /> : null}
      <AdjustSheet target={manage ? adjust : null} onClose={() => setAdjust(null)} onDone={reload} />
    </AdminScreen>
  );
}

type Range = { from: string; to: string };
interface TabProps {
  header: React.ReactNode;
  range: Range;
  invalid: boolean;
}

/* ═════════════════════════════════ KAMPANYA ═════════════════════════════════ */

function CampaignTab({ header, range, invalid, manage, onAdjust }: TabProps & { manage: boolean; onAdjust: (t: AdjustTarget) => void }) {
  const toast = useToast();
  const [min, setMin] = useState(0);
  const [minText, setMinText] = useState("");
  const [kind, setKind] = useState("");
  const [city, setCity] = useState("");
  const [sort, setSort] = useState("earned");
  const [q, setQ] = useState("");
  const [exporting, setExporting] = useState(false);
  const dir = sort === "first_reached" || sort === "name" ? "asc" : "desc";
  const filters = useMemo(() => ({ from: range.from, to: range.to, min, sort, dir, ...(kind ? { kind } : {}), ...(city ? { city } : {}), ...(q ? { q } : {}) }), [range, min, sort, dir, kind, city, q]);
  const query = useInfiniteQuery({
    queryKey: [...reportKeys.city, "campaign", filters],
    queryFn: ({ pageParam }) => getCampaign({ ...filters, page: pageParam, limit: PAGE }),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (pages.length < (last.pages ?? 1) ? pages.length + 1 : undefined),
    enabled: !invalid,
    retry: false,
  });
  const rows = useMemo(() => query.data?.pages.flatMap((p) => p.rows) ?? [], [query.data]);
  const first = query.data?.pages[0];
  const s = first?.summary;

  const applyMin = (value: string) => {
    const n = Math.max(0, Math.floor(Number(value.replace(/\D/g, "")) || 0));
    setMin(n);
    setMinText(n ? String(n) : "");
  };
  const exportCsv = async () => {
    setExporting(true);
    try {
      const csv = await getCampaignCsv(filters);
      const text = typeof csv === "string" ? csv : String(csv ?? "");
      if (!text) throw new Error("Sunucu boş CSV döndürdü.");
      await shareCsv(`elit-lira-kampanya-${range.from}_${range.to}.csv`, text);
      toast.show({ message: "CSV hazırlandı; indirme işlem kaydına yazıldı.", tone: "success" });
    } catch (e) {
      toast.show({ message: errorText(e, "CSV hazırlanamadı."), tone: "danger" });
    } finally {
      setExporting(false);
    }
  };

  return (
    <AdminList<CampaignRow>
        columns={1}
      data={invalid ? [] : rows}
      loading={query.isLoading && !invalid}
      error={query.error}
      onRetry={() => void query.refetch()}
      refreshing={query.isRefetching && !query.isFetchingNextPage}
      onRefresh={() => void query.refetch()}
      onEndReached={() => void query.fetchNextPage()}
      hasMore={query.hasNextPage}
      loadingMore={query.isFetchingNextPage}
      search={q}
      onSearch={setQ}
      searchPlaceholder="Ad, üye no, telefon, takım…"
      extraHeader={
        <View style={styles.head}>
          {header}
          <Input label="En az (EL) kazananlar" value={minText} onChangeText={setMinText} onEndEditing={() => applyMin(minText)} onSubmitEditing={() => applyMin(minText)} keyboardType="number-pad" placeholder="0" returnKeyType="done" />
          <ChipGroup scrollable contentPadding={0}>
            {THRESHOLD_PRESETS.map((v) => <Chip key={v} label={fmtNum(v)} size="sm" selected={min === v} onPress={() => (min === v ? applyMin("0") : applyMin(String(v)))} />)}
          </ChipGroup>
          <ChipGroup scrollable contentPadding={0}>
            {MEMBER_KINDS.map((k) => <Chip key={k.key || "all"} label={k.label} size="sm" selected={kind === k.key} onPress={() => setKind(k.key)} />)}
          </ChipGroup>
          {first?.cities?.length ? (
            <ChipGroup scrollable contentPadding={0}>
              <Chip label="Türkiye geneli" size="sm" selected={!city} onPress={() => setCity("")} />
              {first.cities.map((c) => <Chip key={c} label={c} size="sm" selected={city === c} onPress={() => setCity(city === c ? "" : c)} />)}
            </ChipGroup>
          ) : null}
          <ChipGroup scrollable contentPadding={0}>
            {CAMPAIGN_SORTS.map((o) => <Chip key={o.key} label={o.label} icon="swap-vertical" size="sm" selected={sort === o.key} onPress={() => setSort(o.key)} />)}
          </ChipGroup>
          {s ? (
            <StatRow items={[
              { label: min ? `${fmtNum(min)}+ EL kazanan` : "EL kazanan üye", value: fmtNum(s.members), tone: "brand" },
              { label: "Aralıkta kazanılan", value: fmtNum(s.earned) },
              { label: "Telefonu kayıtlı", value: fmtNum(s.with_phone), tone: "win" },
            ]} />
          ) : null}
          <Button label={exporting ? "Hazırlanıyor…" : "CSV paylaş"} icon="share-outline" size="sm" variant="secondary" loading={exporting} disabled={!first?.total || invalid} onPress={() => void exportCsv()} />
          <Text style={styles.sub} {...textScale.dense}>Kazanç = üretim + bonus + oyuncu satışı. Giderler, yükseltme harcamaları ve yönetici düzeltmeleri sayılmaz. Ödüller uygulama dışında verilir.</Text>
        </View>
      }
      summary={first ? `${fmtNum(first.total)} üye${first.note ? ` · ${first.note}` : ""}` : null}
      keyExtractor={(r) => String(r.user_id)}
      emptyIcon="gift-outline"
      emptyTitle={min ? `Bu aralıkta ${fmtNum(min)} EL ve üstü kazanan üye yok` : "Bu aralıkta EL kazanan üye yok"}
      contentStyle={styles.listPad}
      renderItem={({ item: r, index }) => (
        <RecordCard
          title={`${sort === "first_reached" ? r.reach_rank ?? "—" : index + 1}. ${r.name}`}
          subtitle={`${r.username ? `@${r.username}` : `#${r.user_id}`}${r.team_name ? ` · ${r.team_name}` : ""}${r.city ? ` · ${r.city}` : ""}`}
          meta={`üretim ${fmtNum(r.production)}${r.transfer ? ` · satış ${fmtNum(r.transfer)}` : ""}${r.bonus ? ` · bonus ${fmtNum(r.bonus)}` : ""} · bakiye ${fmtNum(r.balance)}${r.step ? ` · ${r.step.label}` : ""}`}
          avatar={{ name: r.name }}
          badges={[r.reached_day ? { label: `Eşik ${formatDate(r.reached_day, false)}`, tone: "win" } : null, r.last_active_at ? { label: `Son ${formatDate(r.last_active_at, false)}`, tone: "neutral" } : null]}
          value={fmtNum(r.earned)}
        >
          <View style={styles.row}>
            {r.phone ? <Button label={r.phone} icon="call-outline" size="sm" variant="secondary" onPress={() => void Linking.openURL(`tel:${r.phone}`)} /> : <Text style={styles.sub} {...textScale.dense}>Telefon yok</Text>}
            {manage ? <Button label="EL düzelt" icon="cash-outline" size="sm" variant="ghost" onPress={() => onAdjust({ user_id: r.user_id, name: r.name, balance: r.balance })} /> : null}
          </View>
        </RecordCard>
      )}
    />
  );
}

/* ═════════════════════════════════ EKONOMİ ═════════════════════════════════ */

function Body({ header, children, refreshing, onRefresh }: { header: React.ReactNode; children: React.ReactNode; refreshing: boolean; onRefresh: () => void }) {
  return (
    <ScrollView contentContainerStyle={styles.scroll} refreshControl={<RefreshControl {...refreshControlProps(refreshing, onRefresh)} />}>
      {header}
      {children}
    </ScrollView>
  );
}

function EconomyTab({ header, range, invalid }: TabProps) {
  const query = useQuery({ queryKey: [...reportKeys.city, "economy", range], queryFn: () => getEconomy(range), enabled: !invalid, retry: false });
  const d = query.data;
  const t = d?.totals ?? {};
  return (
    <Body header={header} refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      {query.isLoading ? <Skeleton height={160} /> : query.error ? <ErrorState error={query.error} onRetry={() => query.refetch()} variant="inline" /> : d ? (
        <>
          <StatRow items={[{ label: "Üretilen EL", value: fmtNum(t.production), tone: "win" }, { label: "Oyuncu satışı", value: fmtNum(t.transfer) }, { label: "Bonus", value: fmtNum(t.bonus) }]} />
          <StatRow items={[{ label: "Gider", value: fmtNum(-(t.expense || 0)), tone: "warn" }, { label: "Yükseltme", value: fmtNum(-(t.spend || 0)), tone: "warn" }, { label: "Net", value: fmtSigned(t.net), tone: (t.net ?? 0) >= 0 ? "brand" : "danger" }]} />
          <Panel title="Şehirler">
            <InfoLine label="Aktif şehir" value={fmtNum(d.cities?.active)} />
            <InfoLine label="EL'si açık şehir" value={`${fmtNum(d.cities?.el_started)} / ${fmtNum(d.cities?.total)}`} />
            <InfoLine label="Toplayan" value={fmtNum(d.cities?.collectors)} />
            <InfoLine label="Satış yapan" value={fmtNum(d.cities?.sellers)} />
            <InfoLine label="Yükseltme alan" value={fmtNum(d.cities?.spenders)} />
            <InfoLine label="Aktif gün başına kazanç" value={fmtEl(d.averages?.earned_per_active_day)} />
            <InfoLine label="Şehir başına kazanç" value={fmtEl(d.averages?.earned_per_city)} />
          </Panel>
          {d.buildings?.length ? (
            <Panel title="Bina bina üretim">
              {d.buildings.map((b) => <InfoLine key={b.key} label={b.title} value={`${fmtEl(b.amount)} · ${fmtNum(b.users)} şehir`} />)}
            </Panel>
          ) : null}
          {d.stars ? (
            <Panel title="Yıldız">
              {Object.entries(d.stars.range ?? {}).filter(([, v]) => typeof v === "number").map(([k, v]) => <InfoLine key={k} label={k.replace(/_/g, " ")} value={fmtNum(v)} />)}
            </Panel>
          ) : null}
          <Panel title="Gün gün döküm">
            {d.daily.length ? d.daily.map((r) => (
              <RecordCard
                key={r.day}
                title={formatDate(r.day)}
                meta={`üretim ${fmtNum(r.production)} · satış ${fmtNum(r.transfer)} · bonus ${fmtNum(r.bonus)} · gider ${fmtNum(r.expense)} · yükseltme ${fmtNum(r.spend)}${r.admin ? ` · düzeltme ${fmtNum(r.admin)}` : ""} · ${fmtNum(r.users)} aktif şehir`}
                value={fmtSigned(r.net)}
                valueTone={r.net < 0 ? "danger" : "win"}
              />
            )) : <Text style={styles.sub} {...textScale.dense}>Bu aralıkta hareket yok.</Text>}
          </Panel>
        </>
      ) : null}
    </Body>
  );
}

/* ═════════════════════════════════ AKADEMİ ═════════════════════════════════ */

function AcademyTab({ header, range, invalid }: TabProps) {
  const query = useQuery({ queryKey: [...reportKeys.city, "academy", range], queryFn: () => getAcademy(range), enabled: !invalid, retry: false });
  const d = query.data;
  return (
    <Body header={header} refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      {query.isLoading ? <Skeleton height={160} /> : query.error ? <ErrorState error={query.error} onRetry={() => query.refetch()} variant="inline" /> : d ? (
        <>
          <StatRow items={[{ label: "Aralıkta satış", value: fmtNum(d.range.sales), tone: "brand" }, { label: "Transfer EL", value: fmtNum(d.range.transfer_el) }, { label: "Satış yapan", value: fmtNum(d.range.sellers) }]} />
          <Panel title="Satışlar">
            <InfoLine label="Ortalama satış" value={fmtEl(d.range.avg_sale)} />
            <InfoLine label="En yüksek satış" value={fmtEl(d.range.max_sale)} />
            <InfoLine label={`Günlük sınır (${fmtNum(d.daily_sale_cap)} satış)`} value={`${fmtNum(d.range.daily_cap_hits)} üye-gün`} />
            <InfoLine label="Adı kullanılmasın diyen" value={`${fmtNum(d.privacy?.opt_out)} · silinen hesap ${fmtNum(d.privacy?.deleted)}`} />
          </Panel>
          <Panel title="Teklifler">
            <InfoLine label="Kabul" value={fmtNum(d.offers?.accepted)} />
            <InfoLine label="Ret" value={fmtNum(d.offers?.rejected)} />
            <InfoLine label="Süre doldu" value={fmtNum(d.offers?.expired)} />
            <InfoLine label="Bekleyen (şu an)" value={fmtNum(d.offers?.pending_now)} />
          </Panel>
          <Panel title="Şu an ve tüm zamanlar">
            <InfoLine label="Akademi" value={fmtNum(d.now?.academies)} />
            <InfoLine label="Kadro / A takım" value={`${fmtNum(d.now?.squad)} / ${fmtNum(d.now?.a_team)}`} />
            <InfoLine label="Satışta / sakat" value={`${fmtNum(d.now?.listed)} / ${fmtNum(d.now?.injured)}`} />
            <InfoLine label="Üretilen oyuncu" value={fmtNum(d.totals_all_time?.generated)} />
            <InfoLine label="Satılan" value={fmtNum(d.totals_all_time?.sold)} />
            <InfoLine label="A takıma çıkan" value={fmtNum(d.totals_all_time?.promoted)} />
            <InfoLine label="Serbest / emekli" value={`${fmtNum(d.totals_all_time?.released)} / ${fmtNum(d.totals_all_time?.retired)}`} />
            <InfoLine label="Toplam transfer geliri" value={fmtEl(d.totals_all_time?.transfer_el)} />
            <InfoLine label="En yüksek satış" value={fmtEl(d.totals_all_time?.best_sale)} />
          </Panel>
          <Panel title="En çok satanlar">
            {d.top_sellers?.length ? d.top_sellers.map((r, i) => (
              <RecordCard key={r.user_id} title={`${i + 1}. ${r.name}`} subtitle={[r.team_name, r.city].filter(Boolean).join(" · ") || null} meta={`${fmtNum(r.sales)} satış${r.best ? ` · en iyi ${fmtNum(r.best)} EL` : ""}`} value={fmtEl(r.amount)} />
            )) : <Text style={styles.sub} {...textScale.dense}>Bu aralıkta satış yok.</Text>}
          </Panel>
          {d.offers?.note ? <Text style={styles.sub} {...textScale.dense}>{d.offers.note}</Text> : null}
        </>
      ) : null}
    </Body>
  );
}

/* ═════════════════════════════════ ŞÜPHELİ ═════════════════════════════════ */

function SuspiciousTab({ header, range, invalid, manage, onAdjust }: TabProps & { manage: boolean; onAdjust: (t: AdjustTarget) => void }) {
  const [daily, setDaily] = useState(5000);
  const [collects, setCollects] = useState(6);
  const [info, setInfo] = useState(false);
  const [code, setCode] = useState("");
  const [dailyText, setDailyText] = useState("5000");
  const [collectsText, setCollectsText] = useState("6");
  const params = useMemo(() => ({ ...range, daily, collects, ...(info ? { info: 1 } : {}) }), [range, daily, collects, info]);
  const query = useQuery({ queryKey: [...reportKeys.city, "suspicious", params], queryFn: () => getSuspicious(params), enabled: !invalid, retry: false });
  const d = query.data;
  const rows = useMemo(() => (d?.rows ?? []).filter((r) => !code || r.codes?.includes(code)), [d, code]);
  const apply = () => {
    setDaily(Math.max(1, Math.floor(Number(dailyText) || 5000)));
    setCollects(Math.max(1, Math.floor(Number(collectsText) || 6)));
  };
  return (
    <AdminList
      data={invalid ? [] : d ? rows : undefined}
      loading={query.isLoading && !invalid}
      error={query.error}
      onRetry={() => void query.refetch()}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
      extraHeader={
        <View style={styles.head}>
          {header}
          <View style={styles.dates}>
            <View style={styles.flex}><Input label="Günlük kazanç eşiği (EL)" value={dailyText} onChangeText={setDailyText} onEndEditing={apply} keyboardType="number-pad" /></View>
            <View style={styles.flex}><Input label="Saatte en çok toplama" value={collectsText} onChangeText={setCollectsText} onEndEditing={apply} keyboardType="number-pad" /></View>
          </View>
          <ChipGroup scrollable contentPadding={0}>
            <Chip label="Uygula" icon="checkmark" size="sm" onPress={apply} />
            <Chip label="Bilgi amaçlı kayıtlar da" size="sm" selected={info} onPress={() => setInfo((v) => !v)} />
          </ChipGroup>
          {d ? (
            <>
              <StatRow items={[{ label: "İşaretlenen üye", value: fmtNum(d.total), tone: d.total ? "warn" : "neutral" }, { label: "Yüksek önem", value: fmtNum(d.rows.filter((r) => r.severity >= 3).length), tone: "danger" }, { label: "Kasa–defter", value: fmtNum(d.checked_balances) }]} />
              <ChipGroup scrollable contentPadding={0}>
                <Chip label={`Hepsi ${fmtNum(d.total)}`} size="sm" selected={!code} onPress={() => setCode("")} />
                {Object.entries(d.by_code ?? {}).sort((a, b) => b[1] - a[1]).map(([k, n]) => <Chip key={k} label={`${k} ${fmtNum(n)}`} size="sm" selected={code === k} onPress={() => setCode(code === k ? "" : k)} />)}
              </ChipGroup>
            </>
          ) : null}
          <Text style={styles.sub} {...textScale.dense}>Kasa–defter karşılaştırması tüm zamanlar içindir; diğer sebepler seçilen aralıktadır. {d?.notes?.[0] ?? ""}</Text>
        </View>
      }
      summary={d ? `${rows.length} üye` : null}
      keyExtractor={(r) => String(r.user_id)}
      emptyIcon="shield-checkmark-outline"
      emptyTitle="Bu aralıkta şüpheli hareket bulunmadı"
      contentStyle={styles.listPad}
      renderItem={({ item: r }) => {
        const sev = SEVERITY[r.severity] ?? SEVERITY[0];
        return (
          <RecordCard
            title={r.name || r.username || `Üye #${r.user_id}`}
            subtitle={`${r.username ? `@${r.username}` : `#${r.user_id}`}${r.team_name ? ` · ${r.team_name}` : ""}${r.city ? ` · ${r.city}` : ""}`}
            meta={`bakiye ${fmtEl(r.balance)}${r.step ? ` · ${r.step.label}` : ""}`}
            icon="warning-outline"
            iconTone={sev.tone}
            badges={[{ label: sev.label, tone: sev.tone }]}
          >
            {r.reasons.map((x, i) => (
              <View key={`${x.code}-${i}`} style={styles.reason}>
                <Text style={styles.reasonCode} {...textScale.dense}>{x.code}</Text>
                <Text style={styles.reasonText} {...textScale.dense}>{x.label}{x.day ? ` · ${formatDate(x.day, false)}` : ""}{x.value != null ? ` · ${fmtNum(x.value)}${x.limit != null ? ` / sınır ${fmtNum(x.limit)}` : ""}` : ""}{x.diff != null ? ` · fark ${fmtSigned(x.diff)}` : ""}</Text>
              </View>
            ))}
            {r.more ? <Text style={styles.sub} {...textScale.dense}>+{fmtNum(r.more)} kayıt daha</Text> : null}
            {manage ? <View style={styles.row}><Button label="EL düzelt" icon="cash-outline" size="sm" variant="secondary" onPress={() => onAdjust({ user_id: r.user_id, name: r.name || r.username, balance: r.balance })} /></View> : null}
          </RecordCard>
        );
      }}
    />
  );
}

/* ═══════════════════════════════ BAKİYE DÜZELTME ═══════════════════════════════ */

function AdjustSheet({ target, onClose, onDone }: { target: AdjustTarget | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const detail = useQuery({ queryKey: [...reportKeys.city, "member", target?.user_id], queryFn: () => getElMember(target!.user_id), enabled: Boolean(target), retry: false });
  const balance = detail.data?.el?.balance ?? target?.balance ?? 0;
  const fields: FieldDef[] = [
    { key: "kind", label: "Tür", kind: "segment", options: [{ value: "bonus", label: "Bonus (kazanca sayılır)" }, { value: "admin", label: "Düzeltme" }], group: "Düzeltme" },
    { key: "direction", label: "Yön", kind: "segment", options: [{ value: "add", label: "Ekle" }, { value: "remove", label: "Düş" }], hidden: (v) => v.kind !== "admin", hint: "Bonus yalnız eklenir." },
    { key: "amount", label: "Tutar (EL)", kind: "number", required: true, hint: "1 ile 1.000.000 arasında tam sayı." },
    { key: "reason", label: "Sebep", kind: "multiline", required: true, maxLength: 200, placeholder: "Ör. Kampanya hatası telafisi", hint: "3–200 karakter; deftere ve işlem kaydına yazılır." },
  ];
  return (
    <FormSheet
      visible={Boolean(target)}
      onClose={onClose}
      title={`EL ekle / düş · ${target?.name ?? ""}`}
      intro={`Üye #${target?.user_id ?? ""} · Bakiye ${fmtEl(balance)}${detail.data ? ` · toplam kazanç ${fmtEl(detail.data.el.earned_total)}` : ""}. Bakiye eksiye inmez; sunucu gerçekten uygulanan tutarı bildirir.`}
      fields={fields}
      initial={{ kind: "bonus", direction: "add", amount: "", reason: "" }}
      submitLabel="Devam"
      onSubmit={async (v) => {
        if (!target) return;
        const value = Number(v.amount);
        const reason = String(v.reason ?? "").trim();
        if (!Number.isInteger(value) || value < 1 || value > 1_000_000) throw new Error("Tutar 1 ile 1.000.000 arasında bir tam sayı olmalı.");
        if (reason.length < 3 || reason.length > 200) throw new Error("Sebep 3–200 karakter olmalı.");
        const kind = v.kind === "admin" ? "admin" : "bonus";
        const signed = kind === "admin" && v.direction === "remove" ? -value : value;
        const ok = await confirmAction({
          title: "Onayla",
          message: `${target.name ?? `Üye #${target.user_id}`} kasasına ${fmtSigned(signed)} EL ${kind === "bonus" ? "bonus (kampanya kazancına sayılır)" : "düzeltme (kazanca sayılmaz)"} yazılacak.${signed < 0 && -signed > balance ? ` Bakiye ${fmtNum(balance)} EL; en çok bu kadar düşülür.` : ""}\n\nSebep: "${reason}". İşlem kaydına ve EL defterine yazılır; geri almak için ters yönde yeni bir düzeltme yapın.`,
          confirmLabel: "Yaz",
          destructive: signed < 0,
        });
        if (!ok) throw new Error("Vazgeçildi.");
        const out = await adjustEl({ user_id: target.user_id, amount: signed, kind, reason });
        toast.show({ message: `${fmtSigned(out.amount)} EL yazıldı. Yeni bakiye ${fmtEl(out.balance)}${out.amount !== out.requested ? ` (istenen ${fmtSigned(out.requested)}; bakiye eksiye inmez)` : ""}.`, tone: "success" });
        onDone();
      }}
    >
      {detail.data?.ledger?.length ? (
        <Panel title="Son defter hareketleri">
          {detail.data.ledger.map((row) => (
            <InfoLine key={row.id} label={`${formatDateTime(row.at)} · ${KIND_LABELS[row.kind] ?? row.kind}${row.building_title ? ` · ${row.building_title}` : ""}${row.data?.note ? ` · ${row.data.note}` : ""}`} value={`${fmtSigned(row.amount)} → ${fmtNum(row.balance_after)}`} />
          ))}
        </Panel>
      ) : null}
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  head: { gap: space.sm },
  scroll: { ...frame.page, paddingHorizontal: layout.screenPadding, paddingTop: space.md, paddingBottom: space.giant * 2, gap: space.md },
  listPad: { paddingBottom: space.giant * 2 },
  dates: { flexDirection: "row", gap: space.sm },
  flex: { flex: 1 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, paddingTop: space.xs, alignItems: "center" },
  sub: { ...type.caption, color: colors.textTertiary },
  warn: { ...type.caption, color: colors.warn },
  reason: { flexDirection: "row", gap: space.sm, paddingTop: space.xxs },
  reasonCode: { ...type.labelXs, color: colors.warn, width: 120 },
  reasonText: { ...type.caption, color: colors.textSecondary, flex: 1 },
});
