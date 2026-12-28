/**
 * GÖREV VE XP RAPORU + GÖREV TANIMLAMA (web /yonetim/admin/gorev-raporu —
 * career/CareerReport.js, CareerUserDrawer.js, CareerQuestManager.js)
 *
 * Elit Seviye sisteminin yönetim görünümü: kim hangi görevi ne kadar yaptı,
 * haftalık görev ve XP durumu, ödül dağıtımı için üye üye döküm (CSV).
 *   Özet · Üyeler · Görevler · Görev yönetimi
 * Yetki: career.view (kapıda). Görev ekleme / düzenleme / kapatma ve
 * "defterleri eşitle" yazma uçlarıdır: career.manage (sunucu denetler;
 * düğmeler yetkisizde gizlenir). Görev değişiklikleri bir sonraki hafta
 * (Pazartesi 00:00) geçerli olur.
 * Kulüp Şehri ve oyun rekorları tabloları bu ekranda yok (bkz. rapor).
 */

import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useMemo, useState } from "react";
import { Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";

import { AdminList, AdminScreen, FormSheet, InfoLine, Panel, RecordCard, StatRow, confirmAction, useAdminMutation, type FieldDef } from "@/components/admin";
import { shareCsv } from "@/components/admin/evaluations/shareCsv";
import { BottomSheet, Button, Chip, ChipGroup, ErrorState, Skeleton, Tabs, Toggle, refreshControlProps, useToast } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { formatDateTime, formatDate } from "@/lib/admin/format";
import { hasPermission } from "@/lib/admin/access";
import {
  CAREER_KINDS, LAYER_LABELS, MIN_QUESTS, TIER_LABELS, careerUsersCsv, createQuest, getCareerOverview, getCareerQuests, getCareerUser, getCareerUsers, getQuestPool, reportKeys,
  revertQuest, syncCareerLedgers, updateQuest, type CareerQuestItem, type CareerUserRow, type CareerWeek, type QuestPoolRow,
} from "@/lib/api/admin/reports";
import { useAuth } from "@/providers/AuthProvider";
import { frame, colors, layout, space, textScale, type } from "@/theme";

const nf = new Intl.NumberFormat("tr-TR");
const num = (v: unknown) => (v == null ? "—" : nf.format(Number(v) || 0));
const xp = (v: unknown) => (v == null ? "—" : `${num(v)} XP`);
const dayFmt = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", timeZone: "Europe/Istanbul" });
const weekShort = (w?: CareerWeek) => (w ? `${dayFmt.format(new Date(w.starts_at))} – ${dayFmt.format(new Date(new Date(w.ends_at).getTime() - 1000))}` : "");

type TabKey = "ozet" | "uyeler" | "gorevler" | "yonetim";
const PAGE = 50;

export default function CareerReportScreen() {
  const auth = useAuth();
  const manage = hasPermission(auth.user, "career.manage");
  const client = useQueryClient();
  const toast = useToast();
  const [tab, setTab] = useState<TabKey>("ozet");
  const [week, setWeek] = useState("");
  const [cityId, setCityId] = useState("");
  const [kind, setKind] = useState("");
  const [withManagement, setWithManagement] = useState(false);
  const [filterSheet, setFilterSheet] = useState(false);
  const [openUser, setOpenUser] = useState<number | null>(null);
  const [sync, setSync] = useState<{ running?: boolean; done?: boolean; total: number; processed: number; synced: number; failed: number; error?: string } | null>(null);

  const scope = useMemo(
    () => ({ ...(week ? { week } : {}), ...(cityId ? { cityId } : {}), ...(kind ? { kind } : {}), ...(withManagement ? { management: 1 } : {}) }),
    [week, cityId, kind, withManagement]
  );
  const overview = useQuery({ queryKey: [...reportKeys.career, "overview", scope], queryFn: () => getCareerOverview(scope), retry: false });
  const ov = overview.data;
  const reload = () => void client.invalidateQueries({ queryKey: reportKeys.career });

  const runSync = async () => {
    if (sync?.running) return;
    setSync({ running: true, total: 0, processed: 0, synced: 0, failed: 0 });
    try {
      const totals = await syncCareerLedgers((p) => setSync({ running: true, ...p }));
      setSync({ running: false, done: true, ...totals });
      reload();
    } catch (e) {
      setSync((c) => ({ total: 0, processed: 0, synced: 0, failed: 0, ...(c ?? {}), running: false, error: errorText(e) }));
    }
  };

  const filterCount = (week ? 1 : 0) + (cityId ? 1 : 0) + (kind ? 1 : 0) + (withManagement ? 1 : 0);
  const exportCsv = async () => {
    try {
      const data = await getCareerUsers({ ...scope, sort: "week_xp", dir: "desc", active: 1, page: 1, limit: 5000 });
      await shareCsv(`gorev-xp-raporu-${data.week?.key ?? "hafta"}.csv`, careerUsersCsv(data.rows));
    } catch (e) {
      toast.show({ message: errorText(e, "CSV hazırlanamadı."), tone: "danger" });
    }
  };

  return (
    <AdminScreen
      title="Görev ve XP raporu"
      subtitle={ov?.week ? `${weekShort(ov.week)}${ov.week.finished ? " · tamamlandı" : " · sürüyor"}` : "Elit Seviye · haftalık görevler"}
      permission={["career.view"]}
      scroll={false}
      actions={[
        { icon: "options-outline", onPress: () => setFilterSheet(true), accessibilityLabel: "Süzgeçler" },
        ...(tab === "uyeler" ? [{ icon: "share-outline" as const, onPress: () => void exportCsv(), accessibilityLabel: "Ödül listesini CSV olarak paylaş" }] : []),
      ]}
      bottom={
        <Tabs
          items={[{ key: "ozet", label: "Özet" }, { key: "uyeler", label: "Üyeler" }, { key: "gorevler", label: "Görevler" }, { key: "yonetim", label: "Yönetim" }]}
          value={tab}
          onChange={(k) => setTab(k as TabKey)}
          distribute="equal"
        />
      }
    >
      {tab === "ozet" ? (
        <ScrollView contentContainerStyle={styles.scroll} refreshControl={<RefreshControl {...refreshControlProps(overview.isRefetching, () => void overview.refetch())} />}>
          {filterCount ? <ChipGroup scrollable contentPadding={0}><Chip label={`${filterCount} süzgeç etkin · temizle`} icon="close" size="sm" selected onPress={() => { setWeek(""); setCityId(""); setKind(""); setWithManagement(false); }} /></ChipGroup> : null}
          {manage ? (
            <Panel title="XP defteri">
              <Text style={styles.sub} {...textScale.dense}>
                {sync?.error ? `Eşitleme yarıda kaldı: ${sync.error}` : sync?.done ? `Eşitleme bitti: ${num(sync.synced)} üye güncellendi${sync.failed ? `, ${num(sync.failed)} üyede hata` : ""}.` : `XP defteri üye uygulamayı açtıkça güncellenir. Son kayıt: ${ov?.last_sync_at ? formatDateTime(ov.last_sync_at) : "—"}. Ödül dağıtmadan önce herkesi güncelleyin.`}
              </Text>
              <Button label={sync?.running ? `Eşitleniyor ${num(sync.processed)} / ${num(sync.total)}` : "Defterleri eşitle"} icon="sync-outline" size="sm" variant="secondary" loading={sync?.running} onPress={() => void runSync()} />
            </Panel>
          ) : null}
          {overview.isLoading ? <Skeleton height={140} /> : overview.error && !ov ? <ErrorState error={overview.error} onRetry={() => overview.refetch()} variant="inline" /> : ov ? <Overview ov={ov} onOpenUser={setOpenUser} /> : null}
        </ScrollView>
      ) : null}
      {tab === "uyeler" ? <MembersTab scope={scope} onOpenUser={setOpenUser} /> : null}
      {tab === "gorevler" ? <QuestsTab scope={scope} onOpenUser={setOpenUser} /> : null}
      {tab === "yonetim" ? <PoolTab manage={manage} /> : null}

      <BottomSheet
        visible={filterSheet}
        onClose={() => setFilterSheet(false)}
        title="Süzgeçler"
        snap="half"
        footer={<View style={styles.footer}><Button label="Uygula" onPress={() => setFilterSheet(false)} fullWidth /></View>}
      >
        <View style={styles.sheetBody}>
          <Text style={styles.label} {...textScale.dense}>Hafta</Text>
          <ChipGroup scrollable contentPadding={0}>
            {(ov?.weeks ?? []).slice(0, 12).map((w, i) => (
              <Chip key={w.key} label={`${weekShort(w)}${w.current ? " · bu hafta" : ""}`} size="sm" selected={(week || ov?.weeks[0]?.key) === w.key} onPress={() => setWeek(i === 0 ? "" : w.key)} />
            ))}
          </ChipGroup>
          <Text style={styles.label} {...textScale.dense}>Üye türü</Text>
          <ChipGroup scrollable={false} contentPadding={0} style={styles.wrap}>
            {CAREER_KINDS.map((k) => <Chip key={k.key || "all"} label={k.label} size="sm" selected={kind === k.key} onPress={() => setKind(k.key)} />)}
          </ChipGroup>
          <Text style={styles.label} {...textScale.dense}>İl</Text>
          <ChipGroup scrollable contentPadding={0}>
            <Chip label="Türkiye geneli" size="sm" selected={!cityId} onPress={() => setCityId("")} />
            {(ov?.cities ?? []).map((c) => <Chip key={c.id} label={c.name} size="sm" selected={cityId === String(c.id)} onPress={() => setCityId(String(c.id))} />)}
          </ChipGroup>
          <View style={styles.toggleRow}>
            <Text style={styles.toggleLabel} {...textScale.dense}>Yönetim hesaplarını da say</Text>
            <Toggle value={withManagement} onValueChange={setWithManagement} accessibilityLabel="Yönetim hesaplarını da say" />
          </View>
        </View>
      </BottomSheet>
      <UserSheet userId={openUser} week={ov?.week?.key} onClose={() => setOpenUser(null)} />
    </AdminScreen>
  );
}

/* ═══════════════════════════════════ ÖZET ═══════════════════════════════════ */

function Overview({ ov, onOpenUser }: { ov: NonNullable<ReturnType<typeof useQuery<Awaited<ReturnType<typeof getCareerOverview>>>>["data"]>; onOpenUser: (id: number) => void }) {
  const k = ov.kpis;
  const bonusLevels = Object.keys(k.bonuses ?? {}).map(Number).sort((a, b) => a - b);
  const leaders: [string, string, string][] = [
    ["week_xp", "Haftanın XP liderleri", "XP"], ["quests", "En çok görev tamamlayanlar", "görev"], ["total_xp", "Tüm zamanlar", "XP"],
    ["saha", "Saha liderleri", "XP"], ["tribun", "Seyirci liderleri", "XP"], ["arena", "Oyunlar liderleri", "XP"],
  ];
  const layerTotal = Object.values(ov.layers ?? {}).reduce((a, b) => a + b, 0);
  return (
    <>
      <StatRow items={[{ label: "Aktif üye", value: num(k.active), tone: "brand" }, { label: "Haftalık XP", value: num(k.week_xp) }, { label: "Üye başına XP", value: num(k.avg_xp) }]} />
      <StatRow items={[{ label: "Görev yapan üye", value: num(k.questers) }, { label: "Tamamlanan görev", value: num(k.quests_done), tone: "win" }, { label: "Görev XP'si", value: num(k.quest_xp) }]} />
      <StatRow items={[{ label: "Takım görevi", value: num(k.team_quests) }, { label: "Açılan rozet", value: num(k.achievements) }, { label: "XP defterli üye", value: num(k.members) }]} />
      <Panel title="XP nereden geldi">
        {Object.entries(ov.layers ?? {}).map(([key, value]) => (
          <InfoLine key={key} label={LAYER_LABELS[key] ?? key} value={`${num(value)} XP${layerTotal ? ` · %${Math.round((value / layerTotal) * 100)}` : ""}`} />
        ))}
        {(ov.sources ?? []).slice(0, 9).map((s) => <InfoLine key={s.key} label={s.label} value={`${num(s.xp)} XP · ${num(s.users)} üye`} />)}
      </Panel>
      {bonusLevels.length ? (
        <Panel title="Bonus eşiklerine ulaşanlar">
          {bonusLevels.map((at) => <InfoLine key={at} label={`${at} görev · +${num(ov.rules?.quest_bonus?.[at])} XP`} value={`${num(k.bonuses?.[at])} üye`} />)}
        </Panel>
      ) : null}
      <Panel title="Görev tamamlama dağılımı">
        {(ov.quest_distribution ?? []).length ? (ov.quest_distribution ?? []).slice(0, 8).map((i) => <InfoLine key={i.key} label={i.label} value={`${num(i.count)} üye`} />) : <Text style={styles.sub} {...textScale.dense}>Veri yok.</Text>}
      </Panel>
      <Panel title="Seviye dağılımı">
        {(ov.level_distribution ?? []).slice(0, 6).map((i) => <InfoLine key={i.key} label={i.label} value={`${num(i.count)} üye`} />)}
      </Panel>
      {leaders.map(([key, title, unit]) => (
        <Panel key={key} title={title}>
          {ov.leaders?.[key]?.length ? ov.leaders[key].map((row, i) => (
            <RecordCard key={row.user_id} title={`${i + 1}. ${row.name}`} subtitle={[row.team_name, row.city].filter(Boolean).join(" · ") || null} value={`${num(row.value)} ${unit}`} onPress={() => onOpenUser(row.user_id)} />
          )) : <Text style={styles.sub} {...textScale.dense}>Bu hafta henüz kayıt yok.</Text>}
        </Panel>
      ))}
    </>
  );
}

/* ═══════════════════════════════════ ÜYELER ═══════════════════════════════════ */

const SORT_KEYS: { key: string; label: string }[] = [
  { key: "week_xp", label: "Hafta XP" }, { key: "quests", label: "Görev" }, { key: "total_xp", label: "Toplam XP" }, { key: "saha", label: "Saha" },
  { key: "tribun", label: "Seyirci" }, { key: "arena", label: "Oyunlar" }, { key: "active_days", label: "Aktif gün" }, { key: "level", label: "Seviye" }, { key: "name", label: "Ad" },
];

function MembersTab({ scope, onOpenUser }: { scope: Record<string, string | number>; onOpenUser: (id: number) => void }) {
  const [q, setQ] = useState("");
  const [minQuests, setMinQuests] = useState(0);
  const [onlyActive, setOnlyActive] = useState(true);
  const [sort, setSort] = useState("week_xp");
  const params = useMemo(() => ({ ...scope, ...(q ? { q } : {}), ...(minQuests ? { minQuests } : {}), ...(onlyActive ? { active: 1 } : {}), sort, dir: sort === "name" ? "asc" : "desc" }), [scope, q, minQuests, onlyActive, sort]);
  const query = useInfiniteQuery({
    queryKey: [...reportKeys.career, "users", params],
    queryFn: ({ pageParam }) => getCareerUsers({ ...params, page: pageParam, limit: PAGE }),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (pages.flatMap((p) => p.rows).length < last.total ? pages.length + 1 : undefined),
    retry: false,
  });
  const rows = useMemo(() => query.data?.pages.flatMap((p) => p.rows) ?? [], [query.data]);
  const total = query.data?.pages[0]?.total ?? 0;
  return (
    <AdminList<CareerUserRow>
      data={rows}
      loading={query.isLoading}
      error={query.error}
      onRetry={() => void query.refetch()}
      refreshing={query.isRefetching && !query.isFetchingNextPage}
      onRefresh={() => void query.refetch()}
      onEndReached={() => void query.fetchNextPage()}
      hasMore={query.hasNextPage}
      loadingMore={query.isFetchingNextPage}
      search={q}
      onSearch={setQ}
      searchPlaceholder="Ad, kullanıcı adı, takım, telefon…"
      extraHeader={
        <View style={styles.head}>
          <ChipGroup scrollable contentPadding={0}>
            <Chip label="Yalnız bu hafta aktif" size="sm" selected={onlyActive} onPress={() => setOnlyActive((v) => !v)} />
            {MIN_QUESTS.slice(1).map((n) => <Chip key={n} label={`≥ ${n} görev`} size="sm" selected={minQuests === n} onPress={() => setMinQuests(minQuests === n ? 0 : n)} />)}
          </ChipGroup>
          <ChipGroup scrollable contentPadding={0}>
            {SORT_KEYS.map((s) => <Chip key={s.key} label={s.label} icon="swap-vertical" size="sm" selected={sort === s.key} onPress={() => setSort(s.key)} />)}
          </ChipGroup>
        </View>
      }
      summary={query.data ? `${num(total)} üye · sağ üstteki paylaş düğmesi ödül listesini CSV verir` : null}
      keyExtractor={(r) => String(r.user_id)}
      emptyIcon="people-outline"
      emptyTitle="Bu süzgeçlere uyan üye yok"
      contentStyle={styles.listPad}
      renderItem={({ item: r }) => (
        <RecordCard
          title={`${r.week_rank ? `${r.week_rank}. ` : ""}${r.name}`}
          subtitle={`@${r.username ?? ""}${r.team_name ? ` · ${r.team_name}` : ""}${r.city ? ` · ${r.city}` : ""}`}
          meta={`Görev ${r.week.quests_done}${r.week.bonuses.length ? ` · bonus ${Math.max(...r.week.bonuses)}` : ""} · Saha ${num(r.week.layers.saha)} · Seyirci ${num(r.week.layers.tribun)} · Oyun ${num(r.week.layers.arena)} · ${r.week.active_days} aktif gün`}
          avatar={{ name: r.name }}
          badges={[{ label: r.is_player ? "Oyuncu" : "Taraftar", tone: "neutral" }, r.is_president ? { label: "Başkan", tone: "brand" } : null, r.is_management ? { label: "Yönetim", tone: "warn" } : null, { label: `Sv. ${r.level}`, tone: "info" }]}
          value={`${num(r.week.xp)} XP`}
          onPress={() => onOpenUser(r.user_id)}
        >
          <Text style={styles.sub} {...textScale.dense}>Toplam {xp(r.total_xp)}{r.total_rank ? ` · #${r.total_rank}` : ""}</Text>
        </RecordCard>
      )}
    />
  );
}

/* ═══════════════════════════════════ GÖREVLER ═══════════════════════════════════ */

function QuestsTab({ scope, onOpenUser }: { scope: Record<string, string | number>; onOpenUser: (id: number) => void }) {
  const [code, setCode] = useState("");
  const query = useQuery({ queryKey: [...reportKeys.career, "quests", scope, code], queryFn: () => getCareerQuests({ ...scope, ...(code ? { code } : {}) }), retry: false });
  const d = query.data;
  const selected = d?.rows.find((r) => r.code === code);
  return (
    <AdminList
      data={d?.rows}
      loading={query.isLoading}
      error={query.error}
      onRetry={() => void query.refetch()}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
      extraHeader={d ? <StatRow items={[...d.categories.slice(0, 2).map((c) => ({ label: c.label, value: num(c.completions) })), { label: "Görev yapan üye", value: num(d.questers), tone: "brand" as const }]} /> : undefined}
      summary={d ? `Havuzda ${num(d.pool)} görev · dokununca tamamlayanlar` : null}
      keyExtractor={(r) => r.code}
      emptyIcon="list-outline"
      emptyTitle="Bu haftada tamamlanan görev kaydı yok"
      contentStyle={styles.listPad}
      renderItem={({ item: r }) => (
        <RecordCard
          title={r.title}
          subtitle={r.description || null}
          meta={`${r.category_label} · %${Math.round(r.share * 100)} görev yapanların`}
          icon="checkbox-outline"
          badges={[r.tier ? { label: TIER_LABELS[r.tier], tone: r.tier === 3 ? "danger" : r.tier === 2 ? "warn" : "win" } : null, r.xp != null ? { label: xp(r.xp), tone: "info" } : null]}
          value={num(r.completions)}
          onPress={() => setCode(code === r.code ? "" : r.code)}
        >
          {selected?.code === r.code ? (
            selected.users?.length ? selected.users.map((u) => (
              <RecordCard key={u.user_id} title={u.name} subtitle={[u.team_name, u.city].filter(Boolean).join(" · ") || null} value={`${num(u.week_xp)} XP`} onPress={() => onOpenUser(u.user_id)} />
            )) : <Skeleton height={48} />
          ) : null}
        </RecordCard>
      )}
    />
  );
}

/* ═══════════════════════════════ GÖREV YÖNETİMİ ═══════════════════════════════ */

const STATES = [
  { key: "", label: "Hepsi" }, { key: "on", label: "Açık" }, { key: "off", label: "Kapalı" }, { key: "pending", label: "Bekleyen" }, { key: "custom", label: "Eklediklerim" },
];
function PoolTab({ manage }: { manage: boolean }) {
  const client = useQueryClient();
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [state, setState] = useState("");
  const [form, setForm] = useState<{ mode: "create" | "edit"; row?: QuestPoolRow } | null>(null);
  const query = useQuery({ queryKey: [...reportKeys.career, "pool"], queryFn: getQuestPool, retry: false });
  const d = query.data;
  const put = (next: unknown) => client.setQueryData([...reportKeys.career, "pool"], next);
  const toggle = useAdminMutation((r: QuestPoolRow) => updateQuest(r.code, { enabled: !r.enabled_next }), { onSuccess: put });
  const revert = useAdminMutation((r: QuestPoolRow) => revertQuest(r.code), { success: "Bekleyen değişiklik geri alındı.", onSuccess: put });

  const rows = useMemo(() => {
    const words = q.toLocaleLowerCase("tr-TR").split(/\s+/).filter(Boolean);
    return (d?.rows ?? []).filter((row) => {
      if (category && row.category !== category) return false;
      if (state === "on" && !row.enabled_next) return false;
      if (state === "off" && row.enabled_next) return false;
      if (state === "pending" && !row.pending) return false;
      if (state === "custom" && !row.custom) return false;
      const shown = row.next ?? row.current ?? row.base;
      return !words.length || words.every((w) => `${shown?.title} ${shown?.description} ${row.category_label} ${row.audience}`.toLocaleLowerCase("tr-TR").includes(w));
    });
  }, [d, q, category, state]);

  const fields: FieldDef[] = useMemo(() => {
    const create = form?.mode === "create";
    return [
      ...(create ? [{ key: "template_code", label: "Neyi ölçsün?", kind: "select" as const, required: true, hint: "Yeni görev, seçilen şablonun saydığı şeyi sayar; hedefi siz belirlersiniz.", options: (d?.templates ?? []).map((t) => ({ value: t.code, label: t.title, hint: `${t.category_label} · hedef ${t.target}` })) }] : []),
      { key: "title", label: "Başlık", kind: "text", required: true, maxLength: 80 },
      { key: "description", label: "Açıklama", kind: "multiline", maxLength: 160 },
      { key: "target", label: "Hedef", kind: "number", required: true, hint: "Görevin tamamlanması için ulaşılacak sayı." },
      { key: "tier", label: "Zorluk", kind: "segment", options: [1, 2, 3].map((t) => ({ value: String(t), label: `${TIER_LABELS[t]} · ${d?.tier_xp?.[t] ?? ""} XP` })) },
      { key: "xp", label: "Özel XP", kind: "number", hint: "Boş bırakılırsa zorluğun XP'si (5–1000)." },
    ];
  }, [form, d]);
  const initial = useMemo(() => {
    const r = form?.row;
    const v = r?.next ?? r?.current;
    return { template_code: null, title: v?.title ?? "", description: v?.description ?? "", target: v?.target != null ? String(v.target) : "", tier: String(v?.tier ?? 1), xp: r?.next?.xp_custom ? String(r.next.xp) : "" };
  }, [form]);

  return (
    <>
      <AdminList<QuestPoolRow>
        data={d ? rows : undefined}
        loading={query.isLoading}
        error={query.error}
        onRetry={() => void query.refetch()}
        refreshing={query.isRefetching}
        onRefresh={() => void query.refetch()}
        search={q}
        onSearch={setQ}
        searchPlaceholder="Görev ara"
        extraHeader={
          d ? (
            <View style={styles.head}>
              <Text style={styles.note} {...textScale.dense}>
                Her değişiklik {weekShort(d.next_week)} haftasından itibaren geçerlidir; bu haftaki ({weekShort(d.current_week)}) liste değişmez. Uygulama güncellemesi gerekmez.{d.pending_count ? ` Şu an ${d.pending_count} bekleyen değişiklik var.` : ""}
              </Text>
              <StatRow items={[...d.counts.slice(0, 3).map((c) => ({ label: c.label, value: num(c.quests), tone: c.low ? ("warn" as const) : ("neutral" as const) })), { label: "Gelecek hafta açık", value: num(d.rows.filter((r) => r.enabled_next).length), tone: "brand" as const }]} />
              <ChipGroup scrollable contentPadding={0}>{STATES.map((s) => <Chip key={s.key || "all"} label={s.label} size="sm" selected={state === s.key} onPress={() => setState(s.key)} />)}</ChipGroup>
              <ChipGroup scrollable contentPadding={0}>
                <Chip label="Tüm kategoriler" size="sm" selected={!category} onPress={() => setCategory("")} />
                {d.counts.map((c) => <Chip key={c.key} label={c.label} size="sm" selected={category === c.key} onPress={() => setCategory(c.key)} />)}
              </ChipGroup>
              {manage ? <Button label="Yeni görev" icon="add" size="sm" onPress={() => setForm({ mode: "create" })} /> : null}
              {!manage ? <Text style={styles.note} {...textScale.dense}>Görevleri düzenlemek için "Haftalık görevleri düzenleme" (career.manage) yetkisi gerekir.</Text> : null}
            </View>
          ) : undefined
        }
        summary={d ? `${rows.length} görev` : null}
        keyExtractor={(r) => r.code}
        emptyIcon="list-outline"
        emptyTitle="Bu süzgeçlere uyan görev yok"
        contentStyle={styles.listPad}
        renderItem={({ item: r }) => {
          const shown = r.next ?? r.current ?? r.base;
          return (
            <RecordCard
              title={shown?.title ?? r.code}
              subtitle={shown?.description || null}
              meta={`${r.category_label} · ${r.audience} · hedef ${num(shown?.target)} · bu hafta ${r.enabled_now ? "açık" : "yok"}`}
              icon="checkbox-outline"
              muted={!r.enabled_next}
              badges={[
                shown?.tier ? { label: `${TIER_LABELS[shown.tier]} · ${num(shown.xp)} XP`, tone: shown.tier === 3 ? "danger" : shown.tier === 2 ? "warn" : "win" } : null,
                r.custom ? { label: "Eklenen", tone: "info" } : null,
                r.pending ? { label: "Bekleyen değişiklik", tone: "warn" } : null,
                { label: r.enabled_next ? "Gelecek hafta açık" : "Gelecek hafta kapalı", tone: r.enabled_next ? "win" : "neutral" },
              ]}
            >
              {manage ? (
                <View style={styles.row}>
                  <Button label={r.enabled_next ? "Kapat" : "Aç"} size="sm" variant="secondary" loading={toggle.isPending && toggle.variables?.code === r.code} onPress={() => toggle.mutate(r)} />
                  <Button label="Düzenle" size="sm" variant="ghost" icon="create-outline" onPress={() => setForm({ mode: "edit", row: r })} />
                  {r.pending ? <Button label="Geri al" size="sm" variant="ghost" icon="arrow-undo-outline" onPress={async () => { if (await confirmAction({ title: "Bekleyen değişiklik geri alınsın mı?", confirmLabel: "Geri al" })) revert.mutate(r); }} /> : null}
                </View>
              ) : null}
            </RecordCard>
          );
        }}
      />
      <FormSheet
        visible={Boolean(form) && manage}
        onClose={() => setForm(null)}
        title={form?.mode === "create" ? "Yeni görev" : "Görevi düzenle"}
        intro={form?.mode === "create" ? "Gelecek haftadan itibaren havuza girer." : `${form?.row?.category_label ?? ""} · ${form?.row?.audience ?? ""} · gelecek haftadan itibaren geçerli`}
        fields={fields}
        initial={initial}
        onSubmit={async (v) => {
          const body = { ...(form?.mode === "create" ? { template_code: v.template_code } : {}), title: String(v.title).trim(), description: String(v.description ?? "").trim(), target: Number(v.target), tier: Number(v.tier), xp: v.xp === "" || v.xp == null ? null : Number(v.xp) };
          put(form?.mode === "create" ? await createQuest(body) : await updateQuest(form!.row!.code, body));
        }}
      />
    </>
  );
}

/* ═══════════════════════════════ ÜYE DÖKÜMÜ ═══════════════════════════════ */

function QuestLine({ quest, done }: { quest: CareerQuestItem; done?: boolean }) {
  const pct = quest.target ? Math.min(100, Math.round(((quest.progress ?? 0) / quest.target) * 100)) : 0;
  return (
    <RecordCard
      title={quest.title}
      subtitle={quest.description || null}
      meta={`${quest.category_label}${quest.tier ? ` · ${TIER_LABELS[quest.tier]}` : ""}${quest.completed_at ? ` · ${formatDateTime(quest.completed_at)}` : ""}${!done && quest.target != null ? ` · ${num(quest.progress)} / ${num(quest.target)} (%${pct})` : ""}`}
      icon={done ? "checkmark-circle" : "ellipse-outline"}
      iconTone={done ? "win" : "neutral"}
      value={xp(quest.xp)}
    />
  );
}

function UserSheet({ userId, week, onClose }: { userId: number | null; week?: string; onClose: () => void }) {
  const query = useQuery({ queryKey: [...reportKeys.career, "user", userId, week], queryFn: () => getCareerUser(userId as number, week), enabled: userId != null, retry: false });
  const d = query.data;
  const u = d?.user;
  return (
    <BottomSheet visible={userId != null} onClose={onClose} title={u?.name ?? "Üye dökümü"} snap="full">
      <View style={styles.sheetBody}>
        {query.isLoading ? <Skeleton height={200} /> : query.error || !d ? <ErrorState error={query.error} onRetry={() => query.refetch()} variant="inline" /> : (
          <>
            <Panel title="İletişim">
              <InfoLine label="Kullanıcı" value={`@${u?.username ?? ""}${u?.team_name ? ` · ${u.team_name}` : ""}${u?.city ? ` · ${u.city}` : ""}${u?.player?.position ? ` · ${u.player.position}` : ""}`} />
              <View style={styles.row}>
                {u?.phone ? <Button label={u.phone} icon="call-outline" size="sm" variant="secondary" onPress={() => void Linking.openURL(`tel:${u.phone}`)} /> : <Text style={styles.sub} {...textScale.dense}>Telefon yok</Text>}
                {u?.email ? <Button label="E-posta" icon="mail-outline" size="sm" variant="ghost" onPress={() => void Linking.openURL(`mailto:${u.email}`)} /> : null}
              </View>
            </Panel>
            <StatRow items={[
              { label: "Elit Seviye", value: d.level.level, tone: "brand" },
              { label: "Bu hafta XP", value: num(d.week_stats.xp) },
              { label: "Görev", value: d.weekly_quests ? `${d.weekly_quests.done_count} / ${d.weekly_quests.total}` : num(d.week_stats.quests_done), tone: "win" },
            ]} />
            <Panel title={`Haftalık XP · ${weekShort(d.week)}`}>
              {Object.keys(LAYER_LABELS).map((key) => <InfoLine key={key} label={LAYER_LABELS[key]} value={`${num(d.week_stats.layers[key] || 0)} (toplam ${num(d.layers[key] || 0)})`} />)}
              <InfoLine label="Görev XP (bonus dahil)" value={xp(d.week_stats.quest_xp + d.week_stats.bonus_xp)} />
              <InfoLine label="Bonus eşiği" value={d.week_stats.bonuses.length ? d.week_stats.bonuses.join(" · ") : "—"} />
              <InfoLine label="Aktif gün" value={String(d.week_stats.active_days)} />
              <InfoLine label="Toplam XP" value={xp(d.total_xp)} />
              {d.week_stats.sources.map((s) => <InfoLine key={s.key} label={s.label} value={`${num(s.count)} · ${num(s.xp)} XP`} />)}
            </Panel>
            {d.sync_error ? <Text style={styles.warn} {...textScale.dense}>Defter eşitlenemedi; son kayıtlı durum gösteriliyor. ({d.sync_error})</Text> : null}
            {d.weekly_quests ? (
              <>
                <Panel title={`Haftalık görevler · ${d.weekly_quests.done_count} tamamlandı, ${d.weekly_quests.active.length} açık`}>
                  {d.weekly_quests.bonuses.map((b) => <InfoLine key={b.at} label={`${b.at} görev · +${num(b.xp)} XP`} value={b.earned ? "Kazanıldı" : "Kilitli"} tone={b.earned ? "win" : undefined} />)}
                  {d.weekly_quests.categories?.map((c) => <InfoLine key={c.key} label={c.label} value={`${c.done}/${c.total}`} />)}
                </Panel>
                {d.weekly_quests.completed.map((qq) => <QuestLine key={qq.code} quest={qq} done />)}
                {[...d.weekly_quests.active].sort((a, b) => (b.progress ?? 0) / (b.target || 1) - (a.progress ?? 0) / (a.target || 1)).map((qq) => <QuestLine key={qq.code} quest={qq} />)}
              </>
            ) : (
              <Panel title={`Tamamlanan görevler (${d.completed_quests.length})`}>
                {d.completed_quests.length ? d.completed_quests.map((qq) => <QuestLine key={qq.code} quest={qq} done />) : <Text style={styles.sub} {...textScale.dense}>Bu haftada tamamlanan görev kaydı yok. Geçmiş haftada yarım kalan görevlerin ilerlemesi saklanmaz.</Text>}
              </Panel>
            )}
            <Panel title={`XP hareketleri (${d.ledger.length})`}>
              {d.ledger.length ? d.ledger.map((r, i) => (
                <InfoLine key={r.id ?? i} label={`${formatDate(r.earned_at, false)} · ${r.source_label}${r.label ? ` ${r.label}` : ""}`} value={`+${num(r.xp)} · ${LAYER_LABELS[r.layer] ?? r.layer}`} />
              )) : <Text style={styles.sub} {...textScale.dense}>Bu haftada XP hareketi yok.</Text>}
            </Panel>
            {d.history.length ? (
              <Panel title="Hafta hafta geçmiş">
                {d.history.map((h) => <InfoLine key={h.key} label={h.key} value={`${num(h.xp)} XP · ${h.quests_done} görev`} />)}
              </Panel>
            ) : null}
            {d.achievements.length ? <Panel title={`Rozetler (${d.achievements.length})`}><Text style={styles.sub} {...textScale.dense}>{d.achievements.map((a) => a.title).join(" · ")}</Text></Panel> : null}
          </>
        )}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  scroll: { ...frame.page, paddingHorizontal: layout.screenPadding, paddingTop: space.md, paddingBottom: space.giant * 2, gap: space.md },
  head: { gap: space.sm },
  listPad: { paddingBottom: space.giant * 2 },
  sub: { ...type.caption, color: colors.textTertiary },
  note: { ...type.bodySm, color: colors.textSecondary },
  warn: { ...type.caption, color: colors.warn },
  label: { ...type.label, color: colors.textSecondary },
  wrap: { flexWrap: "wrap" },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, paddingTop: space.xs },
  sheetBody: { gap: space.md, paddingBottom: space.xl },
  footer: { paddingHorizontal: layout.screenPadding, paddingVertical: space.md },
  toggleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 44 },
  toggleLabel: { ...type.h4, color: colors.textPrimary, flex: 1 },
});
