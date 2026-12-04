/**
 * PANEL HAREKETLERİ (web /yonetim/admin/panel-hareketleri —
 * panelActivity/PanelActivity.js) — YALNIZCA admin rolü.
 *
 * Yönetim kullanıcılarının panelde hangi sayfaları gezdiği, ne kadar
 * kaldığı ve hangi işlemleri yaptığı. Dönem (bugün … 90 gün, tarih seç),
 * rol ve kapsam (yalnız panel / sitenin tümü) süzgeci; üç görünüm:
 * Kişiler · Sayfalar · İşlemler. Kişiye ya da sayfaya dokununca alttan
 * ayrıntı sayfası açılır (çalışma seansları ve adım adım hareketler /
 * sayfayı gezenler). Sunucu admin dışına 403 döner.
 */

import { useQuery } from "@tanstack/react-query";
import React, { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { AdminList, AdminScreen, DateField, Panel, RecordCard, StatRow } from "@/components/admin";
import { BottomSheet, Chip, ChipGroup, EmptyState, ErrorState, Skeleton, Tabs } from "@/components/ui";
import { formatDate, formatDateTime, formatTime, timeAgo } from "@/lib/admin/format";
import { ROLE_LABELS } from "@/lib/api/admin";
import {
  PANEL_PERIODS, getPanelOverview, getPanelPage, getPanelUser, periodRange, reportKeys, type PanelEvent, type PanelQuery, type PanelUser,
} from "@/lib/api/admin/reports";
import { colors, layout, space, textScale, type } from "@/theme";

const MANAGEMENT_ROLES = ["admin", "editor", "il_yoneticisi", "lig_yoneticisi", "mac_yoneticisi", "disiplin_kurulu", "sosyal_medya_yoneticisi"];
const nf = new Intl.NumberFormat("tr-TR");
const num = (v: unknown) => (v == null ? "—" : nf.format(Number(v) || 0));

function minutes(m: number | null | undefined): string {
  if (m == null) return "—";
  const v = Math.max(0, Math.round(m));
  if (v < 1) return "1 dk'dan az";
  const h = Math.floor(v / 60);
  const r = v % 60;
  return !h ? `${r} dk` : r ? `${h} sa ${r} dk` : `${h} sa`;
}
function seconds(s: number | null | undefined): string {
  if (s == null) return "—";
  const v = Math.max(0, Math.round(s));
  if (v < 60) return `${v} sn`;
  const m = Math.floor(v / 60);
  if (m < 60) return v % 60 ? `${m} dk ${v % 60} sn` : `${m} dk`;
  return minutes(m);
}
const SUB: Record<string, string> = { ":id": "ayrıntı", yeni: "yeni kayıt", ekle: "ekleme", duzenle: "düzenleme", canli: "canlı" };
/** "/yonetim/admin/maclar/12" → "maclar › ayrıntı" (kayıt defteri adları web ile ayrıdır; okunur ad üretilir). */
function pageName(route?: string | null): string {
  const clean = String(route ?? "").split("?")[0].replace(/\/+$/, "");
  const parts = clean.split("/").filter(Boolean).filter((p, i) => !(i === 0 && (p === "yonetim" || p === "editor")) && p !== "admin");
  if (!parts.length) return clean === "" || clean === "/" ? "Ana sayfa" : "Panel ana sayfası";
  return parts.map((p) => (/^\d+$/.test(p) ? "ayrıntı" : SUB[p] ?? p.replace(/-/g, " "))).join(" › ");
}
const who = (u?: { fullName?: string | null; username?: string | null; user_id?: number }) => u?.fullName || u?.username || (u?.user_id ? `#${u.user_id}` : "—");

type View3 = "people" | "pages" | "actions";
type Sort = "activeMinutes" | "pageViews" | "actions" | "lastSeen";
const SORTS: { key: Sort; label: string }[] = [
  { key: "activeMinutes", label: "Panelde geçen süre" },
  { key: "pageViews", label: "Sayfa" },
  { key: "actions", label: "İşlem" },
  { key: "lastSeen", label: "Son görülme" },
];

export default function PanelActivityScreen() {
  const [period, setPeriod] = useState("7");
  const [custom, setCustom] = useState(() => periodRange("7"));
  const [role, setRole] = useState("");
  const [scope, setScope] = useState<"panel" | "all">("panel");
  const [view, setView] = useState<View3>("people");
  const [sort, setSort] = useState<Sort>("activeMinutes");
  const [search, setSearch] = useState("");
  const [drawer, setDrawer] = useState<{ type: "user"; user: PanelUser } | { type: "page"; route: string } | null>(null);

  const query: PanelQuery = useMemo(() => ({ ...periodRange(period, custom), scope, ...(role ? { role } : {}) }), [period, custom, scope, role]);
  const overview = useQuery({ queryKey: [...reportKeys.panel, "overview", query], queryFn: () => getPanelOverview(query), retry: false });
  const d = overview.data;
  const online = (d?.users ?? []).filter((u) => u.online).length;
  const totalManagers = (d?.users.length ?? 0) + (d?.inactiveUsers.length ?? 0);

  const users = useMemo(() => {
    const f = search.toLocaleLowerCase("tr-TR");
    const list = (d?.users ?? []).filter((u) => !f || `${u.fullName ?? ""} ${u.username ?? ""} ${u.city ?? ""}`.toLocaleLowerCase("tr-TR").includes(f));
    return [...list].sort((a, b) => (sort === "lastSeen" ? String(b.lastSeen).localeCompare(String(a.lastSeen)) : (b[sort] || 0) - (a[sort] || 0)));
  }, [d, search, sort]);

  const header = (
    <View style={styles.head}>
      <ChipGroup scrollable contentPadding={0}>
        {PANEL_PERIODS.map((p) => <Chip key={p.key} label={p.label} size="sm" selected={period === p.key} onPress={() => setPeriod(p.key)} />)}
      </ChipGroup>
      {period === "custom" ? (
        <View style={styles.dates}>
          <View style={styles.flex}><DateField label="Başlangıç" value={custom.from} onChange={(v) => v && setCustom((c) => ({ ...c, from: v }))} /></View>
          <View style={styles.flex}><DateField label="Bitiş" value={custom.to} onChange={(v) => v && setCustom((c) => ({ ...c, to: v }))} /></View>
        </View>
      ) : null}
      <ChipGroup scrollable contentPadding={0}>
        <Chip label="Yalnız panel" icon="grid-outline" size="sm" selected={scope === "panel"} onPress={() => setScope("panel")} />
        <Chip label="Sitenin tümü" icon="globe-outline" size="sm" selected={scope === "all"} onPress={() => setScope("all")} />
        <Chip label="Tüm roller" size="sm" selected={!role} onPress={() => setRole("")} />
        {MANAGEMENT_ROLES.map((r) => <Chip key={r} label={ROLE_LABELS[r] ?? r} size="sm" selected={role === r} onPress={() => setRole(role === r ? "" : r)} />)}
      </ChipGroup>
      {d ? (
        <>
          <StatRow items={[
            { label: "Şu an panelde", value: online, tone: online ? "win" : "neutral" },
            { label: "Aktif kişi", value: `${num(d.totals.activeUsers)}${totalManagers ? ` / ${num(totalManagers)}` : ""}`, tone: "brand" },
            { label: "Panelde geçen", value: minutes(d.totals.activeMinutes) },
          ]} />
          <StatRow items={[
            { label: "Sayfa görüntüleme", value: num(d.totals.pageViews) },
            { label: "İşlem", value: num(d.totals.actions), tone: d.totals.deletes ? "warn" : "neutral" },
            { label: "Başarısız istek", value: num(d.totals.failed), tone: d.totals.failed ? "danger" : "neutral" },
          ]} />
          {d.truncated ? <Text style={styles.warn} {...textScale.dense}>Bu dönemde çok fazla kayıt var; hesaplar en yeni kayıtlarla yapıldı. Daha doğru sonuç için tarih aralığını daraltın.</Text> : null}
          <Tabs
            items={[{ key: "people", label: "Kişiler", badge: d.users.length }, { key: "pages", label: "Sayfalar", badge: d.topPages.length }, { key: "actions", label: "İşlemler", badge: d.topActions.length }]}
            value={view}
            onChange={(k) => setView(k as View3)}
            surface={colors.bg}
            distribute="equal"
          />
        </>
      ) : null}
      {view === "people" && d ? (
        <ChipGroup scrollable contentPadding={0}>
          {SORTS.map((s) => <Chip key={s.key} label={s.label} size="sm" selected={sort === s.key} onPress={() => setSort(s.key)} />)}
        </ChipGroup>
      ) : null}
    </View>
  );

  const common = {
    loading: overview.isLoading,
    error: overview.error,
    onRetry: () => void overview.refetch(),
    refreshing: overview.isRefetching,
    onRefresh: () => void overview.refetch(),
    extraHeader: header,
    contentStyle: styles.listPad,
  };

  return (
    <AdminScreen title="Panel hareketleri" subtitle="Yönetim kullanıcılarının panel kullanımı · yalnız admin" roles={["admin"]} scroll={false}>
      {view === "people" ? (
        <AdminList<PanelUser>
          {...common}
          data={d ? users : undefined}
          search={search}
          onSearch={setSearch}
          searchPlaceholder="Kişi ya da il ara"
          keyExtractor={(u) => String(u.user_id)}
          emptyIcon="person-outline"
          emptyTitle={search ? "Aramaya uyan kişi yok" : "Bu dönemde panelde hareket yok"}
          renderItem={({ item: u }) => (
            <RecordCard
              title={who(u)}
              subtitle={[u.role ? ROLE_LABELS[u.role] ?? u.role : null, u.city].filter(Boolean).join(" · ") || null}
              meta={`${minutes(u.activeMinutes)} · ${u.activeDays} gün · ${u.sessions} seans · ${num(u.pageViews)} sayfa · ${num(u.actions)} işlem`}
              avatar={{ name: who(u) }}
              badges={[
                u.online ? { label: "Şu an panelde", tone: "win" } : { label: timeAgo(u.lastSeen), tone: "neutral" },
                u.deletes ? { label: `${u.deletes} silme`, tone: "warn" } : u.failed ? { label: `${u.failed} hata`, tone: "danger" } : null,
              ]}
              onPress={() => setDrawer({ type: "user", user: u })}
            >
              {u.topPages[0] ? <Text style={styles.sub} numberOfLines={1} {...textScale.dense}>En çok: {pageName(u.topPages[0].route)} ({u.topPages[0].views})</Text> : null}
            </RecordCard>
          )}
          ListFooterComponent={d?.inactiveUsers.length ? <Inactive users={d.inactiveUsers} /> : null}
        />
      ) : view === "pages" ? (
        <AdminList
          {...common}
          data={d?.topPages}
          keyExtractor={(p) => p.route}
          emptyIcon="document-text-outline"
          emptyTitle="Bu dönemde sayfa ziyareti yok"
          renderItem={({ item: p }) => (
            <RecordCard
              title={pageName(p.route)}
              subtitle={p.route}
              meta={`${p.visitors} kişi · ort. ${seconds(p.avgSeconds)}`}
              icon="document-text-outline"
              value={`${num(p.views)}`}
              onPress={() => setDrawer({ type: "page", route: p.route })}
            />
          )}
        />
      ) : (
        <AdminList
          {...common}
          data={d?.topActions}
          keyExtractor={(a) => a.action}
          emptyIcon="create-outline"
          emptyTitle="Bu dönemde işlem yapılmadı"
          emptyBody="İşlemin kim tarafından, ne zaman ve hangi bilgilerle yapıldığını İşlem kayıtları ekranında görürsünüz."
          renderItem={({ item: a }) => (
            <RecordCard title={a.action} meta={`${a.users} kişi`} icon={a.deletes ? "trash-outline" : "create-outline"} iconTone={a.deletes ? "warn" : "neutral"} value={`${num(a.count)}`} />
          )}
        />
      )}

      <Detail drawer={drawer} query={query} onClose={() => setDrawer(null)} onOpenPage={(route) => setDrawer({ type: "page", route })} onOpenUser={(u) => setDrawer({ type: "user", user: u })} />
    </AdminScreen>
  );
}

function Inactive({ users }: { users: PanelUser[] }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.inactive}>
      <Chip label={`Bu dönemde panele hiç girmeyenler (${users.length})`} icon={open ? "chevron-up" : "chevron-down"} size="sm" onPress={() => setOpen((v) => !v)} />
      {open ? users.map((u) => <Text key={u.user_id} style={styles.sub} {...textScale.dense}>{who(u)} · {[u.role ? ROLE_LABELS[u.role] ?? u.role : null, u.city].filter(Boolean).join(" · ")}</Text>) : null}
    </View>
  );
}

function eventLine(e: PanelEvent): { title: string; sub: string } {
  if (e.kind === "page_view") return { title: pageName(e.route || e.url), sub: e.dwellSeconds != null ? `${seconds(e.dwellSeconds)} kaldı` : "son sayfa" };
  const method = String(e.method ?? "").toUpperCase();
  const label = e.kind === "auth" ? (/çıkış/i.test(e.action ?? "") ? "Çıkış" : "Giriş") : Number(e.status_code) >= 400 ? "Başarısız" : method === "DELETE" ? "Silme" : method === "POST" ? "Ekleme" : "Güncelleme";
  return { title: e.action ?? label, sub: [label, e.entity_id != null && `#${e.entity_id}`, Number(e.status_code) >= 400 && `hata ${e.status_code}`].filter(Boolean).join(" · ") };
}

function Detail({ drawer, query, onClose, onOpenPage, onOpenUser }: {
  drawer: { type: "user"; user: PanelUser } | { type: "page"; route: string } | null;
  query: PanelQuery;
  onClose: () => void;
  onOpenPage: (route: string) => void;
  onOpenUser: (u: PanelUser) => void;
}) {
  const userQ = useQuery({
    queryKey: [...reportKeys.panel, "user", drawer?.type === "user" ? drawer.user.user_id : null, query],
    queryFn: () => getPanelUser((drawer as { user: PanelUser }).user.user_id, query),
    enabled: drawer?.type === "user",
    retry: false,
  });
  const pageQ = useQuery({
    queryKey: [...reportKeys.panel, "page", drawer?.type === "page" ? drawer.route : null, query],
    queryFn: () => getPanelPage((drawer as { route: string }).route, query),
    enabled: drawer?.type === "page",
    retry: false,
  });
  const u = drawer?.type === "user" ? drawer.user : null;
  const title = u ? `${who(u)} hareketleri` : drawer?.type === "page" ? `${pageName(drawer.route)} ziyaretçileri` : "";
  return (
    <BottomSheet visible={Boolean(drawer)} onClose={onClose} title={title} snap="full">
      <View style={styles.sheetBody}>
        {u ? (
          userQ.isLoading ? <Skeleton height={160} /> : userQ.error || !userQ.data ? <ErrorState error={userQ.error} onRetry={() => userQ.refetch()} variant="inline" /> : (
            <>
              <StatRow items={[
                { label: "Panelde", value: minutes(userQ.data.totals.activeMinutes) },
                { label: "Sayfa", value: num(userQ.data.totals.pageViews) },
                { label: "İşlem", value: num(userQ.data.totals.actions) },
                { label: "Seans", value: num(userQ.data.totals.sessions) },
              ]} />
              <Panel title="En çok kullandığı sayfalar">
                {userQ.data.pages.length ? userQ.data.pages.slice(0, 8).map((p) => (
                  <RecordCard key={p.route} title={pageName(p.route)} meta={seconds(p.totalSeconds)} value={`${p.views}`} onPress={() => onOpenPage(p.route)} />
                )) : <Text style={styles.sub} {...textScale.dense}>Bu dönemde sayfa ziyareti yok.</Text>}
              </Panel>
              {userQ.data.sessions.length ? userQ.data.sessions.map((s) => (
                <Panel key={s.startAt} title={`${formatDate(s.startAt, false)} · ${formatTime(s.startAt)}–${formatTime(s.endAt)}`}>
                  <Text style={styles.sub} {...textScale.dense}>{minutes(s.minutes)} · {s.pageViews} sayfa{s.actions ? ` · ${s.actions} işlem` : ""}</Text>
                  {s.events.slice(0, 40).map((e) => {
                    const line = eventLine(e);
                    return (
                      <View key={String(e.id)} style={styles.step}>
                        <Text style={styles.stepTime} {...textScale.dense}>{formatTime(e.at)}</Text>
                        <View style={styles.flex}>
                          <Text style={styles.stepTitle} numberOfLines={1} {...textScale.dense}>{line.title}</Text>
                          <Text style={styles.sub} numberOfLines={1} {...textScale.dense}>{line.sub}</Text>
                        </View>
                      </View>
                    );
                  })}
                  {s.events.length > 40 ? <Text style={styles.sub} {...textScale.dense}>… ve {s.events.length - 40} hareket daha</Text> : null}
                </Panel>
              )) : <EmptyState icon="time-outline" title="Bu dönemde hareket yok" variant="inline" />}
            </>
          )
        ) : drawer?.type === "page" ? (
          pageQ.isLoading ? <Skeleton height={160} /> : pageQ.error || !pageQ.data ? <ErrorState error={pageQ.error} onRetry={() => pageQ.refetch()} variant="inline" /> : (
            <>
              <StatRow items={[
                { label: "Görüntüleme", value: num(pageQ.data.totals.views) },
                { label: "Kişi", value: num(pageQ.data.totals.visitors) },
                { label: "Ort. kalış", value: seconds(pageQ.data.totals.avgSeconds) },
                { label: "Toplam süre", value: seconds(pageQ.data.totals.totalSeconds) },
              ]} />
              <Panel title="Bu sayfayı kimler gezdi?">
                {pageQ.data.visitors.length ? pageQ.data.visitors.map((v) => (
                  <RecordCard
                    key={v.user_id}
                    title={who(v)}
                    subtitle={[v.role ? ROLE_LABELS[v.role] ?? v.role : null, v.city].filter(Boolean).join(" · ") || null}
                    meta={`son ${timeAgo(v.lastAt)}`}
                    avatar={{ name: who(v) }}
                    value={`${v.views}`}
                    onPress={() => onOpenUser({ user_id: v.user_id, fullName: v.fullName, username: v.username, role: v.role, city: v.city, activeMinutes: 0, activeDays: 0, sessions: 0, pageViews: v.views, distinctPages: 0, actions: 0, deletes: 0, failed: 0, topPages: [] })}
                  />
                )) : <Text style={styles.sub} {...textScale.dense}>Bu dönemde ziyaret yok.</Text>}
              </Panel>
              {pageQ.data.recent.length ? (
                <Panel title="Son ziyaretler">
                  {pageQ.data.recent.map((r) => (
                    <View key={String(r.id)} style={styles.step}>
                      <Text style={styles.stepTime} {...textScale.dense}>{formatDateTime(r.at).slice(0, 11)}</Text>
                      <View style={styles.flex}>
                        <Text style={styles.stepTitle} numberOfLines={1} {...textScale.dense}>{r.username || `#${r.user_id}`}</Text>
                        <Text style={styles.sub} {...textScale.dense}>{r.dwellSeconds != null ? seconds(r.dwellSeconds) : "son sayfa"}</Text>
                      </View>
                    </View>
                  ))}
                </Panel>
              ) : null}
            </>
          )
        ) : null}
        <Text style={styles.sub} {...textScale.dense}>Süre: kişinin bir sonraki hareketine kadar geçen süre; 30 dakikadan uzun ara yeni seans sayılır. Saatler Türkiye saatine göredir.</Text>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  head: { gap: space.sm },
  listPad: { paddingBottom: space.giant * 2 },
  dates: { flexDirection: "row", gap: space.sm },
  flex: { flex: 1 },
  warn: { ...type.caption, color: colors.warn },
  sub: { ...type.caption, color: colors.textTertiary },
  inactive: { gap: space.xs, paddingTop: space.md, paddingHorizontal: layout.screenPadding },
  sheetBody: { gap: space.md, paddingBottom: space.xl },
  step: { flexDirection: "row", gap: space.md, paddingVertical: space.xs, alignItems: "flex-start" },
  stepTime: { ...type.caption, color: colors.textSecondary, width: 48 },
  stepTitle: { ...type.h4, color: colors.textPrimary },
});
