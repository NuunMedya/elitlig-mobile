/**
 * PİYASA DEĞERİ — web pages/management/marketValue/MarketValueAdmin.js.
 *
 * Para birimi Türk lirası (₺). Model "tl-v2" (sunucu
 * services/marketValue/valuation.js): tipik oyuncu tabanı × kriter çarpanları
 * (performans, oynanan maç, takım, lig, yaş, ödül, disiplin, aktiflik);
 * aktif oyuncu ortalaması hedef değere (varsayılan 5 Mn ₺) ayarlanır.
 *
 * Sekmeler (yetkiye göre):
 *   Genel      ortalama (hedefe göre), dağılım, en çok yükselen/düşenler,
 *              model durumu ve tam yeniden hesap (arka plan işi, ilerlemeli)
 *   Sıralama   değer sıralaması (arama, mevki, sıralama ölçütü); oyuncuya
 *              dokununca profil, uzun basınca tekil yeniden hesap
 *   Model      hedef ortalama, sınırlar, kriter ayarları, mevki ağırlıkları,
 *              lig seviyeleri (market_value.settings)
 *   Kayıtlar   formül sürümleri ve denetim kaydı
 *
 * Değerler olay bazlı otomatik güncellenir (maç yayını, haftanın enleri,
 * gece hesabı); ayar değişiklikleri sonraki hesaplamalarda uygulanır.
 */

import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import Ionicons from "@expo/vector-icons/Ionicons";

import {
  ActionSheet,
  AdminList,
  AdminScreen,
  confirmAction,
  useAdminMutation,
} from "@/components/admin";
import { CountStrip, DangerNote, GroupCard, ListLine, PositionAvatar } from "@/components/admin/team/ManageKit";
import { Button, Chip, ChipGroup, EmptyState, ErrorState, GradientBar, IconTile, Input, RankBadge, SegmentedControl, SkeletonCard, Touchable } from "@/components/ui";
import { hasPermission } from "@/lib/admin/access";
import { formatDateTime } from "@/lib/admin/format";
import {
  AUDIT_ACTION_LABELS,
  MONEY_PATHS,
  POSITION_GROUP_LABELS,
  RANKING_SORTS,
  VALUATION_GROUPS,
  WEIGHT_ROWS,
  activateFormulaVersion,
  formatTl,
  formatTlChange,
  formatTlCompact,
  getAuditLog,
  getFormulaVersions,
  getMarketSettings,
  getOverview,
  getRankings,
  getRecalculateAllStatus,
  parseNumberStrict,
  recalculateAll,
  recalculatePlayer,
  updateMarketSettings,
  type FullJob,
  type MoverRow,
  type RankingRow,
  type ValuationSettings,
} from "@/lib/api/admin/marketValue";
import { positionLabel } from "@/lib/api/admin/players";
import { useAuth } from "@/providers/AuthProvider";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

const PERMS = ["market_value.view", "market_value.recalculate", "market_value.settings"];
const KEY = ["admin", "market-value"] as const;
type Tab = "overview" | "ranking" | "model" | "audit";
const POSITIONS = ["GOALKEEPER", "DEFENDER", "MIDFIELDER", "FORWARD"];

export default function MarketValueScreen() {
  const auth = useAuth();
  const user = auth.user;
  const canRecalc = hasPermission(user, "market_value.recalculate");
  const canSettings = hasPermission(user, "market_value.settings");
  /* Derin bağlantı: /yonetim/piyasa-degeri?sekme=siralama (Sıralama sekmesi). */
  const params = useLocalSearchParams<{ sekme?: string }>();
  const [tab, setTab] = useState<Tab>(params.sekme === "siralama" ? "ranking" : "overview");

  const tabs = [
    { key: "overview" as Tab, label: "Genel" },
    { key: "ranking" as Tab, label: "Sıralama" },
    ...(canSettings
      ? [
          { key: "model" as Tab, label: "Model" },
          { key: "audit" as Tab, label: "Kayıtlar" },
        ]
      : []),
  ];

  return (
    <AdminScreen
      title="Piyasa değeri"
      permission={PERMS}
      scroll={tab !== "ranking"}
      bottom={<SegmentedControl<Tab> items={tabs} value={tab} onChange={setTab} stretch size="sm" />}
    >
      {tab === "overview" ? (
        <OverviewTab canRecalculateAll={canSettings} onOpenModel={canSettings ? () => setTab("model") : undefined} onOpenRanking={() => setTab("ranking")} />
      ) : tab === "ranking" ? (
        <RankingTab canRecalc={canRecalc} />
      ) : tab === "model" ? (
        <ModelTab />
      ) : (
        <AuditTab />
      )}
    </AdminScreen>
  );
}

/* ───────────────────────── Genel bakış ───────────────────────── */

/** Tam hesap işi: başlat + sürerken 2,5 sn'de bir durum sorgula. */
function useFullJob(initial: FullJob | null | undefined) {
  const client = useQueryClient();
  const status = useQuery({
    queryKey: [...KEY, "full-job"],
    queryFn: getRecalculateAllStatus,
    initialData: initial ?? undefined,
    refetchInterval: (q) => (q.state.data?.running ? 2500 : false),
  });
  const job = status.data ?? initial ?? null;
  const wasRunning = useRef(false);
  useEffect(() => {
    if (job?.running) wasRunning.current = true;
    else if (wasRunning.current) {
      wasRunning.current = false;
      void client.invalidateQueries({ queryKey: KEY });
    }
  }, [job?.running, client]);

  const start = useAdminMutation(() => recalculateAll(), {
    success: (r) => (r.started ? "Tam hesap başladı; ilerleme aşağıda." : "Zaten süren bir tam hesap var; ilerleme aşağıda."),
    invalidate: [[...KEY, "full-job"]],
  });
  return { job, start };
}

function OverviewTab({ canRecalculateAll, onOpenModel, onOpenRanking }: { canRecalculateAll: boolean; onOpenModel?: () => void; onOpenRanking: () => void }) {
  const router = useRouter();
  const overview = useQuery({ queryKey: [...KEY, "overview"], queryFn: getOverview });
  const { job, start } = useFullJob(overview.data?.job);

  if (overview.isLoading) return <SkeletonCard />;
  if (overview.error || !overview.data) return <ErrorState error={overview.error} onRetry={overview.refetch} variant="inline" />;
  const d = overview.data;
  const target = Number(d.targetAverage) || 5_000_000;
  const gap = d.averageValue ? Math.round(((d.averageValue - target) / target) * 100) : 0;
  const cal = d.calibration;
  const maxBucket = Math.max(1, ...d.distribution.map((b) => b.players));
  const progress = job?.total ? Math.min(1, (job.done ?? 0) / job.total) : 0;

  const askFull = async () => {
    const ok = await confirmAction({
      title: "Tüm değerler yeniden hesaplansın mı?",
      message: "Mevki ortalamaları ve 5 Mn ₺ hedef ölçeği yenilenir, ardından tüm oyuncuların değeri yazılır. İşlem arka planda birkaç dakika sürebilir.",
      confirmLabel: "Hesapla",
    });
    if (ok) start.mutate(undefined);
  };

  return (
    <>
      <CountStrip
        items={[
          { key: "players", label: "Oyuncu", value: d.players.toLocaleString("tr-TR"), icon: "people", hint: cal?.activePlayers != null ? `${cal.activePlayers} aktif` : null, onPress: onOpenRanking },
          { key: "avg", label: "Ortalama", value: formatTlCompact(d.averageValue), tone: Math.abs(gap) <= 10 ? "win" : "warn", icon: "analytics", hint: `hedef ${formatTlCompact(target)}` },
          { key: "top", label: "En yüksek", value: formatTlCompact(d.topValue), tone: "accent", icon: "trophy", hint: `en düşük ${formatTlCompact(d.bottomValue).replace(/ /g, "\u00a0")}` },
        ]}
      />

      <GroupCard title="Değer dağılımı" icon="bar-chart" tone="cyan">
        <Text style={styles.note} {...textScale.long}>
          Çoğu oyuncu ortalamanın biraz altında, az sayıda yıldız çok üstünde (log-normal). Toplam piyasa {formatTlCompact(d.totalValue)}.
        </Text>
        {d.distribution.map((b) => (
          <View key={b.label} style={styles.dist} accessible accessibilityLabel={`${b.label}: ${b.players} oyuncu`}>
            <Text style={styles.distLabel} numberOfLines={1} {...textScale.dense}>
              {b.label}
            </Text>
            <GradientBar value={b.players / maxBucket} height={6} style={styles.flex} />
            <Text style={styles.distCount} {...textScale.badge}>
              {b.players}
            </Text>
          </View>
        ))}
      </GroupCard>

      <GroupCard title="Model durumu" icon="settings" tone={cal ? "mint" : "gold"} action={onOpenModel ? { label: "Ayarlar", onPress: onOpenModel } : undefined}>
        {[
          ["Hedef ortalama", formatTl(target)],
          ["Hesapta gerçekleşen", cal?.achievedAverage ? formatTl(cal.achievedAverage) : "—"],
          ["Medyan (tipik oyuncu)", cal?.median ? formatTl(cal.median) : "—"],
          ["Yönetici düzeltmesi", d.manualCount ? `${d.manualCount} oyuncu` : "yok"],
          ["Son tam hesap", cal?.computedAt ? formatDateTime(cal.computedAt) : "—"],
          ["Son güncelleme", d.lastCalculatedAt ? formatDateTime(d.lastCalculatedAt) : "—"],
        ].map(([label, value]) => (
          <View key={label} style={styles.fact}>
            <Text style={styles.factLabel} {...textScale.dense}>
              {label}
            </Text>
            <Text style={styles.factValue} numberOfLines={1} {...textScale.dense}>
              {value}
            </Text>
          </View>
        ))}
        {job?.running ? (
          <View style={styles.job} accessibilityLiveRegion="polite" accessible accessibilityLabel={`Tam hesap sürüyor, ${job.done ?? 0} / ${job.total ?? 0}`}>
            <Text style={styles.note} {...textScale.dense}>
              {job.phase === "write" ? "Değerler yazılıyor" : "Maç verileri okunuyor"}… {job.done ?? 0}/{job.total || "?"}
            </Text>
            <GradientBar value={progress} height={6} />
          </View>
        ) : job?.error ? (
          <DangerNote tone="danger" title="Son tam hesap tamamlanamadı" body={job.error} />
        ) : job?.result?.processed != null ? (
          <Text style={styles.note} {...textScale.dense}>
            Son tam hesap: {job.result.processed.toLocaleString("tr-TR")} oyuncu · ortalama {formatTlCompact(job.result.achievedAverage)}
          </Text>
        ) : null}
        {canRecalculateAll ? (
          <Button
            label={job?.running ? "Hesaplanıyor…" : "Tüm değerleri yeniden hesapla"}
            icon="refresh"
            onPress={() => void askFull()}
            loading={start.isPending}
            disabled={Boolean(job?.running)}
            fullWidth
          />
        ) : null}
      </GroupCard>

      <MoverCard title="En çok yükselenler" icon="trending-up" tone="mint" items={d.risers} empty="Yükselen oyuncu yok" onOpen={(id) => router.push(`/yonetim/oyuncular/${id}`)} />
      <MoverCard title="En çok düşenler" icon="trending-down" tone="red" items={d.fallers} empty="Düşen oyuncu yok" onOpen={(id) => router.push(`/yonetim/oyuncular/${id}`)} />

      <DangerNote
        tone="info"
        title="Değer nasıl hesaplanır?"
        body="Tipik oyuncu tabanı × kriter çarpanları: performans (mevkiye göre, yakın maçlar daha ağır, az maçlı oyuncu ortalamaya çekilir), oynanan maç, takım başarısı, lig seviyesi, yaş, ödüller, disiplin ve aktiflik. Sonuç 50.000 ₺ adımlarına yuvarlanır; her oyuncunun profilinde kriter katkıları TL olarak görünür."
      />
    </>
  );
}

function MoverCard({
  title,
  icon,
  tone,
  items,
  empty,
  onOpen,
}: {
  title: string;
  icon: "trending-up" | "trending-down";
  tone: "mint" | "red";
  items: MoverRow[];
  empty: string;
  onOpen: (playerId: number) => void;
}) {
  return (
    <GroupCard title={title} icon={icon} tone={tone} padded={false}>
      {items.length ? (
        items.map((p, i) => (
          <ListLine
            key={p.playerId}
            last={i === items.length - 1}
            leading={<PositionAvatar name={p.playerName} image={p.playerImg} position={null} size={34} />}
            title={p.playerName}
            subtitle={`${POSITION_GROUP_LABELS[p.positionGroup ?? ""] ?? "—"} · ${formatTlCompact(p.currentValue)}`}
            trailing={
              <Text style={[styles.delta, { color: p.changeAmount >= 0 ? colors.win : colors.loss }]} {...textScale.badge}>
                {formatTlChange(p.changeAmount)}
              </Text>
            }
            onPress={() => onOpen(p.playerId)}
          />
        ))
      ) : (
        <Text style={[styles.note, styles.inset]}>{empty}</Text>
      )}
    </GroupCard>
  );
}

/* ───────────────────────── Sıralama ───────────────────────── */

function RankingTab({ canRecalc }: { canRecalc: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("marketValue");
  const [position, setPosition] = useState("");
  const [menu, setMenu] = useState<RankingRow | null>(null);

  const query = useInfiniteQuery({
    queryKey: [...KEY, "rankings", { q, sort, position }],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => getRankings({ offset: pageParam, sort, position, search: q }),
    getNextPageParam: (last, all) => {
      const loaded = all.reduce((n, p) => n + (p.items?.length ?? 0), 0);
      return loaded < (last.total ?? 0) && (last.items?.length ?? 0) > 0 ? loaded : undefined;
    },
  });
  const rows = useMemo(() => (query.data?.pages ?? []).flatMap((p) => p.items ?? []), [query.data]);
  const total = query.data?.pages[0]?.total ?? 0;

  const recalcOne = useAdminMutation((r: RankingRow) => recalculatePlayer(r.playerId), {
    success: (res, r) => (res?.newValue != null ? `${r.playerName}: ${formatTl(res.newValue)}` : res?.message || "Hesaplanacak veri bulunamadı."),
    invalidate: [KEY],
  });
  return (
    <>
      <AdminList
        columns={1}
        data={rows}
        loading={query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        refreshing={query.isRefetching && !query.isFetchingNextPage}
        onRefresh={query.refetch}
        onEndReached={() => void query.fetchNextPage()}
        hasMore={query.hasNextPage}
        loadingMore={query.isFetchingNextPage}
        search={q}
        onSearch={setQ}
        searchPlaceholder="Oyuncu ara"
        extraHeader={
          <View style={styles.stack}>
            {rows.length ? (
              <CountStrip
                items={[
                  { key: "total", label: "Oyuncu", value: total, icon: "people" },
                  { key: "top", label: "Zirve", value: formatTlCompact(rows[0]?.currentValue), tone: "accent", icon: "trophy", hint: rows[0]?.playerName },
                  { key: "up", label: "Yükselen", value: rows.filter((r) => r.previousValue != null && r.currentValue > r.previousValue).length, tone: "win", icon: "trending-up", hint: "bu sayfada" },
                ]}
              />
            ) : null}
            <ChipGroup scrollable contentPadding={0}>
              {[{ key: "", label: "Tüm mevkiler" }, ...Object.entries(POSITION_GROUP_LABELS).map(([k, label]) => ({ key: k, label }))].map((f) => (
                <Chip key={f.key || "all"} label={f.label} size="sm" selected={position === f.key} onPress={() => setPosition(f.key)} />
              ))}
            </ChipGroup>
            <ChipGroup scrollable contentPadding={0}>
              {RANKING_SORTS.map((s) => (
                <Chip key={s.key} label={s.label} size="sm" icon={sort === s.key ? "arrow-down" : undefined} selected={sort === s.key} onPress={() => setSort(s.key)} />
              ))}
            </ChipGroup>
          </View>
        }
        summary={query.data ? `${total.toLocaleString("tr-TR")} oyuncu${canRecalc ? " · tekil hesap için oyuncuya basılı tut" : ""}` : null}
        keyExtractor={(r) => String(r.playerId)}
        emptyIcon="trending-up-outline"
        emptyTitle="Piyasa değeri kaydı yok"
        renderItem={({ item, index }) => {
          const change = item.previousValue != null ? item.currentValue - item.previousValue : 0;
          const rank = item.globalRank ?? index + 1;
          return (
            <Touchable
              feedback="card"
              haptic="selection"
              onPress={() => router.push(`/yonetim/oyuncular/${item.playerId}`)}
              onLongPress={canRecalc ? () => setMenu(item) : undefined}
              style={[styles.rank, rank <= 3 ? styles.rankTop : null]}
              accessibilityRole="button"
              accessibilityLabel={`${rank}. ${item.playerName}, ${formatTl(item.currentValue)}${change ? `, ${change > 0 ? "arttı" : "azaldı"} ${formatTl(Math.abs(change))}` : ""}`}
            >
              {rank <= 3 ? (
                <RankBadge rank={rank} size={28} />
              ) : (
                <Text style={styles.rankNo} {...textScale.badge}>
                  {rank}
                </Text>
              )}
              <PositionAvatar name={item.playerName} image={item.playerImg} position={item.position} size={38} />
              <View style={styles.rankMain}>
                <Text style={styles.rankName} numberOfLines={1} {...textScale.dense}>
                  {item.playerName}
                </Text>
                <Text style={styles.rankMeta} numberOfLines={1} {...textScale.dense}>
                  {[item.teamName || null, positionLabel(item.position) || POSITION_GROUP_LABELS[item.positionGroup ?? ""] || null, `${item.totalMatches ?? 0} maç`, `${item.totalGoals ?? 0} gol`].filter(Boolean).join(" · ")}
                </Text>
                {item.marketScore != null ? (
                  <View style={styles.scoreRow}>
                    <GradientBar value={Number(item.marketScore) / 100} height={4} style={styles.flex} />
                    <Text style={styles.scoreText} {...textScale.badge}>
                      {Number(item.marketScore).toFixed(0)}
                    </Text>
                  </View>
                ) : null}
              </View>
              <View style={styles.rankValue}>
                <Text style={styles.value} numberOfLines={1} {...textScale.badge}>
                  {formatTlCompact(item.currentValue)}
                </Text>
                {change ? (
                  <Text style={[styles.delta, { color: change > 0 ? colors.win : colors.loss }]} numberOfLines={1} {...textScale.badge}>
                    {change > 0 ? "▲" : "▼"} {formatTlCompact(Math.abs(change)).replace(" ₺", "")}
                  </Text>
                ) : (
                  <Text style={styles.deltaFlat} {...textScale.badge}>
                    {item.isManual ? "elle" : "—"}
                  </Text>
                )}
              </View>
            </Touchable>
          );
        }}
      />
      <ActionSheet
        visible={menu != null}
        onClose={() => setMenu(null)}
        title={menu?.playerName}
        actions={
          menu
            ? [
                { label: "Yeniden hesapla", icon: "refresh", onPress: () => recalcOne.mutate(menu) },
                { label: "Oyuncu profili", hint: "Değer kırılımı ve düzeltme", icon: "person-outline", onPress: () => router.push(`/yonetim/oyuncular/${menu.playerId}`) },
              ]
            : []
        }
      />
    </>
  );
}

/* ───────────────────────── Model ayarları ───────────────────────── */

const getPath = (obj: unknown, path: string): unknown =>
  path.split(".").reduce<unknown>((o, k) => (o == null ? undefined : (o as Record<string, unknown>)[k]), obj);

function setPath(obj: Record<string, unknown>, path: string, value: unknown): Record<string, unknown> {
  const keys = path.split(".");
  const out: Record<string, unknown> = { ...obj };
  let cur = out;
  keys.slice(0, -1).forEach((k) => {
    cur[k] = { ...((cur[k] as Record<string, unknown>) ?? {}) };
    cur = cur[k] as Record<string, unknown>;
  });
  cur[keys[keys.length - 1]] = value;
  return out;
}

/** Oran → metin (ölçekli); TL alanları binlik ayracıyla. */
function display(value: unknown, scale = 1, money = false): string {
  if (value == null || value === "") return "";
  const n = Number(value) * scale;
  if (!Number.isFinite(n)) return "";
  if (money) return Math.round(n).toLocaleString("tr-TR");
  return (Math.round(n * 10000) / 10000).toLocaleString("tr-TR", { maximumFractionDigits: 4, useGrouping: false });
}

function NumberInput({ label, value, onChange, unit, hint }: { label: string; value: string; onChange: (v: string) => void; unit?: string; hint?: string }) {
  return (
    <Input
      label={unit ? `${label} (${unit})` : label}
      value={value}
      onChangeText={(t) => onChange(t.replace(/[^\d.,-]/g, ""))}
      keyboardType="numbers-and-punctuation"
      hint={hint}
      accessibilityLabel={label}
    />
  );
}

function ModelTab() {
  const settings = useQuery({ queryKey: [...KEY, "settings"], queryFn: getMarketSettings });
  const [form, setForm] = useState<Record<string, string>>({});
  const [weights, setWeights] = useState<Record<string, string>>({});
  const [levels, setLevels] = useState<Record<string, string>>({});
  const [position, setPosition] = useState("FORWARD");
  const [showArchived, setShowArchived] = useState(false);

  useEffect(() => {
    const v = (settings.data?.settings?.valuation ?? {}) as ValuationSettings;
    const next: Record<string, string> = {};
    VALUATION_GROUPS.forEach((g) => g.fields.forEach((f) => (next[f.path] = display(getPath(v, f.path), f.scale, MONEY_PATHS.includes(f.path)))));
    setForm(next);
    const w: Record<string, string> = {};
    POSITIONS.forEach((pos) => WEIGHT_ROWS.forEach((r) => (w[`${pos}.${r.key}`] = display(v.positionWeights?.[pos]?.[r.key]))));
    setWeights(w);
    const l: Record<string, string> = {};
    (settings.data?.leagues ?? []).forEach((league) => (l[String(league.id)] = display(v.leagueLevels?.[String(league.id)] ?? 1)));
    setLevels(l);
  }, [settings.data]);

  const invalid = useMemo(() => {
    const bad: string[] = [];
    VALUATION_GROUPS.forEach((g) => g.fields.forEach((f) => Number.isNaN(parseNumberStrict(form[f.path], { money: MONEY_PATHS.includes(f.path) })) && bad.push(f.label)));
    Object.entries(weights).forEach(([k, v]) => {
      const n = parseNumberStrict(v);
      if (Number.isNaN(n) || n < -10 || n > 10) bad.push(`Ağırlık ${k}`);
    });
    Object.entries(levels).forEach(([k, v]) => {
      const n = parseNumberStrict(v);
      if (Number.isNaN(n) || n < 0.3 || n > 3) bad.push(`Lig #${k}`);
    });
    return bad;
  }, [form, weights, levels]);

  const buildPayload = (): ValuationSettings => {
    let valuation: Record<string, unknown> = {};
    VALUATION_GROUPS.forEach((g) =>
      g.fields.forEach((f) => {
        valuation = setPath(valuation, f.path, parseNumberStrict(form[f.path], { money: MONEY_PATHS.includes(f.path) }) / (f.scale ?? 1));
      })
    );
    const positionWeights: Record<string, Record<string, number>> = {};
    POSITIONS.forEach((pos) => {
      positionWeights[pos] = {};
      WEIGHT_ROWS.forEach((r) => (positionWeights[pos][r.key] = parseNumberStrict(weights[`${pos}.${r.key}`])));
    });
    const leagueLevels: Record<string, number> = {};
    Object.entries(levels).forEach(([id, v]) => (leagueLevels[id] = parseNumberStrict(v)));
    return { ...valuation, positionWeights, leagueLevels };
  };

  const save = useAdminMutation(
    async (recalculate: boolean) => {
      if (invalid.length) throw new Error(`Geçersiz alanlar: ${invalid.slice(0, 4).join(", ")}${invalid.length > 4 ? "…" : ""}`);
      await updateMarketSettings({ valuation: buildPayload() });
      if (recalculate) await recalculateAll();
      return recalculate;
    },
    {
      success: (recalculated) =>
        recalculated
          ? "Ayarlar kaydedildi; tüm değerler arka planda yeniden hesaplanıyor. İlerleme Genel sekmesinde."
          : "Ayarlar kaydedildi. Yeni ayarlar sonraki hesaplamalarda uygulanır.",
      invalidate: [[...KEY, "settings"], [...KEY, "overview"], [...KEY, "full-job"]],
    }
  );

  if (settings.isLoading) return <SkeletonCard />;
  if (settings.error) return <ErrorState error={settings.error} onRetry={settings.refetch} variant="inline" />;
  const cal = settings.data?.calibration;
  const leagues = (settings.data?.leagues ?? []).filter((l) => showArchived || !l.archived || (levels[String(l.id)] && parseNumberStrict(levels[String(l.id)]) !== 1));
  const archivedCount = (settings.data?.leagues ?? []).filter((l) => l.archived).length;

  return (
    <>
      <CountStrip
        items={[
          { key: "target", label: "Hedef ort.", value: formatTlCompact(parseNumberStrict(form.targetAverage, { money: true })), tone: "accent", icon: "locate" },
          { key: "real", label: "Gerçek ort.", value: cal?.achievedAverage ? formatTlCompact(cal.achievedAverage) : "—", icon: "analytics" },
          { key: "model", label: "Model", value: settings.data?.modelVersion ?? "tl-v2", icon: "git-branch" },
        ]}
      />

      {VALUATION_GROUPS.map((g, i) => (
        <GroupCard key={g.key} title={g.title} step={i + 1}>
          {g.note ? (
            <Text style={styles.note} {...textScale.long}>
              {g.note}
            </Text>
          ) : null}
          {g.fields.map((f) => (
            <NumberInput key={f.path} label={f.label} unit={f.unit} hint={f.hint} value={form[f.path] ?? ""} onChange={(v) => setForm((x) => ({ ...x, [f.path]: v }))} />
          ))}
        </GroupCard>
      ))}

      <GroupCard title="Mevki ağırlıkları" step={VALUATION_GROUPS.length + 1}>
        <Text style={styles.note} {...textScale.long}>
          Maç başı katkı bu ağırlıklarla toplanır, sonra oyuncu kendi mevkisindeki oyuncularla kıyaslanır. Eksi ağırlık değeri düşürür.
        </Text>
        <ChipGroup scrollable contentPadding={0}>
          {POSITIONS.map((pos) => (
            <Chip key={pos} label={POSITION_GROUP_LABELS[pos]} size="sm" selected={position === pos} onPress={() => setPosition(pos)} />
          ))}
        </ChipGroup>
        {WEIGHT_ROWS.map((r) => (
          <NumberInput
            key={`${position}.${r.key}`}
            label={r.label}
            value={weights[`${position}.${r.key}`] ?? ""}
            onChange={(v) => setWeights((w) => ({ ...w, [`${position}.${r.key}`]: v }))}
          />
        ))}
      </GroupCard>

      <GroupCard title="Lig seviyeleri" step={VALUATION_GROUPS.length + 2}>
        <Text style={styles.note} {...textScale.long}>
          Lig çarpanı (0,3 – 3). 1 = etkisiz; üst ligler için 1'in üstü, alt ligler için altı.
        </Text>
        {leagues.length ? (
          leagues.map((l) => (
            <NumberInput
              key={l.id}
              label={`${l.name}${l.city ? ` · ${l.city}` : ""}${l.archived ? " (arşiv)" : ""}`}
              unit="×"
              value={levels[String(l.id)] ?? ""}
              onChange={(v) => setLevels((x) => ({ ...x, [String(l.id)]: v }))}
            />
          ))
        ) : (
          <Text style={styles.note}>Lig bulunamadı.</Text>
        )}
        {archivedCount > 0 ? (
          <Chip label={showArchived ? "Arşivdeki ligleri gizle" : `Arşivdeki ligleri göster (${archivedCount})`} size="sm" onPress={() => setShowArchived((v) => !v)} />
        ) : null}
      </GroupCard>

      {invalid.length ? <DangerNote tone="warn" title="Geçersiz alanlar" body={invalid.slice(0, 6).join(", ")} /> : null}
      <Button label="Kaydet" icon="save-outline" variant="secondary" onPress={() => save.mutate(false)} loading={save.isPending} disabled={invalid.length > 0} fullWidth />
      <Button
        label="Kaydet ve tümünü yeniden hesapla"
        icon="refresh"
        onPress={() =>
          void confirmAction({
            title: "Kaydedip yeniden hesaplansın mı?",
            message: "Ayarlar kaydedilir ve tüm oyuncuların değeri arka planda yeni ayarlarla güncellenir.",
            confirmLabel: "Kaydet ve hesapla",
          }).then((ok) => ok && save.mutate(true))
        }
        loading={save.isPending}
        disabled={invalid.length > 0}
        fullWidth
      />
    </>
  );
}

/* ───────────────────────── Kayıtlar ───────────────────────── */

function AuditTab() {
  const versions = useQuery({ queryKey: [...KEY, "versions"], queryFn: getFormulaVersions });
  const audit = useQuery({ queryKey: [...KEY, "audit"], queryFn: getAuditLog });
  const [open, setOpen] = useState<number | null>(null);

  const activate = useAdminMutation((id: number) => activateFormulaVersion(id), {
    success: "Formül sürümü etkinleştirildi.",
    invalidate: [[...KEY, "versions"], [...KEY, "settings"]],
  });

  return (
    <>
      <GroupCard title="Formül versiyonları" icon="git-branch" tone="violet" padded={false}>
        {versions.isLoading ? (
          <SkeletonCard />
        ) : versions.data?.length ? (
          versions.data.map((v, i) => (
            <ListLine
              key={v.id}
              last={i === versions.data!.length - 1}
              leading={<IconTile icon={v.is_active ? "checkmark-circle" : "git-commit-outline"} tone={v.is_active ? "mint" : "neutral"} size={34} glow={false} />}
              title={v.version}
              subtitle={v.name}
              selected={Boolean(v.is_active)}
              pills={[v.is_active && { label: "Aktif", tone: "win" }]}
              trailing={
                v.is_active ? undefined : (
                  <Button
                    label="Aktifleştir"
                    size="sm"
                    variant="secondary"
                    onPress={() =>
                      void confirmAction({
                        title: "Versiyon aktifleştirilsin mi?",
                        message: `${v.version} formülü sonraki hesaplamalarda kullanılacak.`,
                        confirmLabel: "Aktifleştir",
                      }).then((ok) => ok && activate.mutate(v.id))
                    }
                  />
                )
              }
            />
          ))
        ) : (
          <Text style={[styles.note, styles.inset]}>Kayıtlı formül versiyonu yok.</Text>
        )}
      </GroupCard>
      <GroupCard title={`Denetim kaydı${audit.data ? ` · son ${audit.data.items?.length ?? 0} / ${audit.data.total ?? 0}` : ""}`} icon="document-text" tone="neutral">
        {audit.isLoading ? (
          <SkeletonCard />
        ) : audit.error ? (
          <ErrorState error={audit.error} onRetry={audit.refetch} variant="inline" />
        ) : audit.data?.items?.length ? (
          audit.data.items.map((a) => (
            <View key={a.id} style={styles.audit}>
              <Touchable onPress={() => setOpen(open === a.id ? null : a.id)} style={styles.auditHead} accessibilityRole="button" accessibilityState={{ expanded: open === a.id }}>
                <View style={styles.auditDot} />
                <View style={styles.flex}>
                  <Text style={styles.auditTitle} numberOfLines={1} {...textScale.dense}>
                    {AUDIT_ACTION_LABELS[a.action] ?? a.action}
                  </Text>
                  <Text style={styles.rankMeta} numberOfLines={1} {...textScale.dense}>
                    {[a.user_name || (a.user_id ? `Kullanıcı #${a.user_id}` : "Sistem"), formatDateTime(a.createdAt)].join(" · ")}
                  </Text>
                </View>
                <Ionicons name={open === a.id ? "chevron-up" : "chevron-down"} size={14} color={colors.textTertiary} />
              </Touchable>
              {open === a.id ? (
                <Text style={styles.code} selectable {...textScale.long}>
                  {auditJson(a.new_data)}
                </Text>
              ) : null}
            </View>
          ))
        ) : (
          <Text style={styles.note}>Henüz kayıt yok.</Text>
        )}
      </GroupCard>
    </>
  );
}

/** Denetim kaydının yeni verisi — metin JSON ise çözülüp girintili yazılır. */
function auditJson(value: unknown): string {
  let data = value;
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      return data as string;
    }
  }
  return JSON.stringify(data, null, 2) ?? "—";
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  dist: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 24 },
  distLabel: { ...type.caption, color: colors.textSecondary, width: 92 },
  distCount: { ...type.numSmStrong, color: colors.textPrimary, width: 36, textAlign: "right" },
  fact: { flexDirection: "row", justifyContent: "space-between", gap: space.md, paddingVertical: space.xxs },
  factLabel: { ...type.bodySm, color: colors.textSecondary },
  factValue: { ...type.numSmStrong, color: colors.textPrimary, flexShrink: 1, textAlign: "right" },
  job: { gap: space.xs, padding: space.md, borderRadius: radius.lg, backgroundColor: colors.surface2 },
  flex: { flex: 1, minWidth: 0 },
  inset: { paddingHorizontal: space.lg, paddingBottom: space.md },
  note: { ...type.bodySm, color: colors.textSecondary },
  code: { ...type.caption, color: colors.textSecondary, padding: space.sm, borderRadius: radius.md, backgroundColor: colors.surface2 },
  rank: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: 68,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.xl,
    backgroundColor: colors.surface1,
    borderWidth: hairline,
    borderColor: colors.border,
  },
  rankTop: { borderColor: colors.brandBorder },
  rankNo: { ...type.tableNumStrong, color: colors.textTertiary, width: 28, textAlign: "center" },
  rankMain: { flex: 1, minWidth: 0, gap: 2 },
  rankName: { ...type.h4, color: colors.textPrimary },
  rankMeta: { ...type.caption, color: colors.textTertiary },
  scoreRow: { flexDirection: "row", alignItems: "center", gap: space.sm, marginTop: 2 },
  scoreText: { ...type.numSm, color: colors.textSecondary, width: 20, textAlign: "right" },
  rankValue: { alignItems: "flex-end", minWidth: 64 },
  value: { ...type.scoreSm, color: colors.textPrimary },
  delta: { ...type.numSmStrong },
  deltaFlat: { ...type.micro, color: colors.textTertiary },
  audit: { gap: space.xs, paddingVertical: space.xs },
  auditHead: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 44 },
  auditDot: { width: 8, height: 8, borderRadius: radius.pill, backgroundColor: colors.brandAccent },
  auditTitle: { ...type.label, color: colors.textPrimary },
});
