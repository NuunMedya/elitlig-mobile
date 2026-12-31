/**
 * ÇAĞRI MERKEZİ — telefonda maç satışı (Araçlar → Çağrı merkezi).
 *
 * Alt çubuk: Ara · Vitrin · Teyit · Adaylar · Özet (?sekme=). Görüşmeler,
 * talepler, takımlar, saha programı ve kayıtlar eski yerindedir
 * (/yonetim/sahalar?tab=…); başlıktaki "Diğer"den ve Özet'ten açılır.
 *
 * İKİ SUNUCU: satış masası (/sales) varsa sıra, adaylar ve hedefler oradan;
 * yoksa (404) arama sırası bugünkü call-desk'ten gelir, Adaylar kapalı durur.
 *
 * ARAMA AKIŞI: Ara → telefon uygulaması → dönünce sonuç sayfası bir kez
 * kendiliğinden açılır (useCallReturn) → kaydet → sıradaki kart. Sonuç, arama
 * anındaki sunucu biçimiyle yazılır. Sonuçlar giden kutusundan geçer;
 * bekleyenler sırada tekrar gösterilmez. Yalnız görüntüleme yetkisinde arama
 * yapılır, sonuç sorulmaz.
 *
 * İL: il yetkilisi kendi ilinde çalışır; ülke geneli yetkili "Diğer"den il
 * seçer (varsayılan Ankara, seçim telefonda kalır).
 */

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ActionSheet, AdminScreen, OptionSheet, confirmAction } from "@/components/admin";
import { CallTab } from "@/components/admin/callCenter/desk/CallTab";
import { CancelSheet, ConfirmReturnSheet, ConfirmTab, confirmKey, type ConfirmCall } from "@/components/admin/callCenter/desk/ConfirmTab";
import { OutcomeSheet, type SavedResult } from "@/components/admin/callCenter/desk/OutcomeSheet";
import { ProspectsTab } from "@/components/admin/callCenter/desk/ProspectsTab";
import { ShowcaseTab } from "@/components/admin/callCenter/desk/ShowcaseTab";
import { SummaryTab, type DeskLink } from "@/components/admin/callCenter/desk/SummaryTab";
import { NoteStrip, TabScroll, type DeskEnv } from "@/components/admin/callCenter/desk/deskParts";
import { useCallReturn } from "@/components/admin/callCenter/desk/useCallReturn";
import { useDeskPrefs } from "@/components/admin/callCenter/desk/useDeskPrefs";
import { ToolTabs, type ToolTabItem } from "@/components/admin/tools/ToolApp";
import { ErrorState, Skeleton, useToast } from "@/components/ui";
import { hasAnyPermission } from "@/lib/admin/access";
import type { ActiveCall } from "@/lib/admin/activeCalls";
import { bareItem, fromDeskQueue, fromSalesQueue, isNight, splitQueue, visibleQueue, type DeskItem } from "@/lib/admin/callDesk";
import { callOutbox, useCallOutbox } from "@/lib/admin/callOutbox";
import { errorText } from "@/lib/admin/errors";
import { deskKeys, getDeskControl, getDeskQueue, type DeskControl } from "@/lib/api/admin/callDesk";
import type { OutboxEntry } from "@/lib/admin/outboxCore";
import { getSalesCampaigns, getSalesDesk, salesKeys, salesMeta } from "@/lib/api/admin/sales";
import { ApiError } from "@/lib/http";
import { useAuth } from "@/providers/AuthProvider";
import { useScope } from "@/providers/ScopeProvider";

type Tab = "ara" | "vitrin" | "teyit" | "adaylar" | "ozet";
const TABS: ToolTabItem<Tab>[] = [
  { key: "ara", label: "Ara", icon: "call-outline" },
  { key: "vitrin", label: "Vitrin", icon: "calendar-outline" },
  { key: "teyit", label: "Teyit", icon: "checkmark-done-outline" },
  { key: "adaylar", label: "Adaylar", icon: "person-add-outline" },
  { key: "ozet", label: "Özet", icon: "stats-chart-outline" },
];
const PERMISSION = ["venues.view", "venues.manage"];

interface SheetState {
  /** Sayfanın kimliği: aynı arama yeniden açılınca yazılan not durur. */
  id: string;
  item: DeskItem;
  seconds: number;
  sales: boolean;
  city: number | undefined;
  callId: string | null;
  fix: OutboxEntry | null;
}
const NO_CAMPAIGNS: never[] = [];

/** Bir sayfa kapanmadan öbürü açılırsa iOS ikincisini göstermez (ActionSheet ile aynı bekleme). */
const afterClose = (fn: () => void) => setTimeout(fn, 300);

const toMatch = (c: ConfirmCall): NonNullable<ActiveCall["match"]> => ({ teamId: c.teamId, name: c.teamName, venueId: c.slot.venue_public_id, venueName: c.slot.venue_name, date: c.slot.date, hour: c.slot.hour, minute: c.slot.minute, night: isNight(c.slot), canCancel: c.canCancel });
/** Saklanan arama teyit kartına döner; önceki yanıt güncel listeden okunur. */
function toCall(m: NonNullable<ActiveCall["match"]>, control: DeskControl | undefined): ConfirmCall {
  const call: ConfirmCall = { slot: { venue_public_id: m.venueId, venue_name: m.venueName, date: m.date, hour: m.hour, minute: m.minute, night: m.night }, canCancel: m.canCancel, teamId: m.teamId, teamName: m.name };
  const team = control?.matches.flatMap((x) => x.teams.map((t) => ({ t, key: confirmKey({ slot: x.slot, teamId: t.team_id }) }))).find((x) => x.key === confirmKey(call))?.t;
  return { ...call, before: team?.confirmation ? { status: team.confirmation.status, note: team.confirmation.note } : undefined };
}

export default function CallCenterScreen() {
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const auth = useAuth();
  const scope = useScope();
  const params = useLocalSearchParams<{ sekme?: string }>();
  const [tab, setTab] = useState<Tab>("ara");
  const [more, setMore] = useState(false);
  const [talkOpen, setTalkOpen] = useState(false);
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [confirmReturn, setConfirmReturn] = useState<ActiveCall | null>(null);
  /** Dönülen arama; il ve sunucu biçimi öğrenilince sayfası açılır. */
  const [returned, setReturned] = useState<ActiveCall | null>(null);
  const [cityOpen, setCityOpen] = useState(false);
  const [cancelling, setCancelling] = useState<ConfirmCall | null>(null);
  const [pinned, setPinned] = useState<DeskItem | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  /** Sonucu yazılan kayıt, sıra yenilenene kadar yeniden görünmesin. */
  const [done, setDone] = useState<Record<string, number>>({});
  /** Aranan kayıtların bellekteki tam hâli; cihaza telefon yazılmaz. */
  const seen = useRef(new Map<string, DeskItem>());
  const manual = useRef(0);
  const [last, setLast] = useState<SavedResult | null>(null);

  useEffect(() => {
    if (TABS.some((t) => t.key === params.sekme)) setTab(params.sekme as Tab);
  }, [params.sekme]);

  const allowed = Boolean(auth.user && auth.isManagement && hasAnyPermission(auth.user, PERMISSION));
  const userId = auth.user ? Number(auth.user.id) : null;

  const { prefs, ready, save: savePrefs } = useDeskPrefs(userId);
  const meta = useQuery({ queryKey: salesKeys.meta(prefs.cityId ?? undefined), queryFn: () => salesMeta(prefs.cityId ?? undefined), enabled: allowed && ready, staleTime: 300_000 });
  // Saklanan il artık seçilemiyorsa varsayılana (Ankara) dönülür.
  useEffect(() => {
    if (prefs.cityId && meta.error instanceof ApiError && meta.error.code === "CITY_NOT_FOUND") savePrefs({ cityId: null, campaignId: null });
  }, [meta.error, prefs.cityId, savePrefs]);
  const cities = meta.data?.cities ?? [];
  const city = cities.length ? meta.data?.city?.id : undefined;
  const sales = Boolean(meta.data);
  const known = meta.data !== undefined;
  const campaignList = useQuery({ queryKey: salesKeys.campaigns(city), queryFn: () => getSalesCampaigns(city), enabled: allowed && sales, staleTime: 120_000 });
  const campaigns = campaignList.data?.items ?? NO_CAMPAIGNS;
  // Biten kampanya seçili kalmaz.
  const campaignId = prefs.campaignId != null && (!campaignList.data || campaigns.some((c) => c.id === prefs.campaignId)) ? prefs.campaignId : null;
  const salesDesk = useQuery({ queryKey: salesKeys.desk(city, campaignId), queryFn: () => getSalesDesk(city, campaignId), enabled: allowed && sales && (campaignId == null || Boolean(campaignList.data)), refetchInterval: 120_000 });
  const deskQueue = useQuery({ queryKey: deskKeys.queue(), queryFn: getDeskQueue, enabled: allowed && known && !sales, refetchInterval: 120_000 });
  const control = useQuery({ queryKey: deskKeys.control(), queryFn: getDeskControl, enabled: allowed && (tab === "teyit" || tab === "ara") });
  const queue = sales ? salesDesk : deskQueue;

  const env = useMemo<DeskEnv>(
    () => ({
      sales,
      meta: meta.data ?? null,
      canManage: hasAnyPermission(auth.user, ["venues.manage"]) && meta.data?.can?.manage !== false,
      userId: userId ?? 0,
      agentName: auth.user?.fullName || auth.user?.username || "",
      cityName: meta.data?.city?.name ?? (scope.cityLabel || null),
      cityId: meta.data?.city?.id ?? scope.cityId,
      city,
      campaigns,
    }),
    [sales, meta.data, auth.user, userId, scope.cityLabel, scope.cityId, city, campaigns]
  );

  const outbox = useCallOutbox();
  const waiting = outbox.filter((e) => e.state === "waiting" && e.parked && !e.cancelled && !e.superseded);
  const failed = outbox.find((e) => e.state === "failed");

  const items = useMemo(() => {
    const all = sales ? fromSalesQueue(salesDesk.data?.queue) : fromDeskQueue(deskQueue.data);
    const updated = queue.dataUpdatedAt;
    const hidden = new Set([...outbox.filter((e) => !e.cancelled && !e.undoFailed && !e.expired).map((e) => e.itemKey), ...Object.keys(done).filter((key) => done[key] >= updated)]);
    return visibleQueue(all, { hidden, skipped, pinned });
  }, [sales, salesDesk.data, deskQueue.data, queue.dataUpdatedAt, outbox, done, skipped, pinned]);

  const activeCall = useCallReturn(userId, setReturned);
  const itemOf = (key: string) => seen.current.get(key) ?? items.find((i) => i.key === key);
  const openSheet = (next: SheetState) => {
    setSheet(next);
    setSheetOpen(true);
  };
  const openForCall = (call: ActiveCall) => {
    if (call.match) return setConfirmReturn(call);
    if (!call.person) return;
    const bare = bareItem(call.person);
    // Kampanya ve liste aramanın başındaki değerdir; kart sonradan değişmiş olabilir.
    const item = { ...(itemOf(bare.key) ?? bare), campaignId: bare.campaignId, listId: bare.listId };
    openSheet({ id: `call:${call.id}`, item, seconds: call.seconds ?? 0, sales: call.sales, city: call.sales ? (call.cityId ?? undefined) : undefined, callId: call.id, fix: null });
  };
  const anySheet = sheetOpen || Boolean(confirmReturn) || Boolean(cancelling);
  // Dönüşte sayfa bir kez kendiliğinden açılır; açık sayfaya ve yazılanlara dokunulmaz.
  useEffect(() => {
    if (!returned || !known || !env.canManage) return undefined;
    if (anySheet) {
      setReturned(null);
      return undefined;
    }
    setTab(returned.match ? "teyit" : "ara");
    setTalkOpen(false);
    const timer = afterClose(() => {
      setReturned(null);
      openForCall(returned);
    });
    return () => clearTimeout(timer);
    // openForCall her çizimde yenilenir; yalnız yeni dönüş açar.
  }, [returned, known, env.canManage, anySheet]); // eslint-disable-line react-hooks/exhaustive-deps

  const openCalls = env.canManage ? activeCall.open : [];
  const waitingDesk = openCalls.find((c) => c.person) ?? null;
  const waitingMatch = openCalls.find((c) => c.match) ?? null;
  const waitingCall = waitingDesk?.person ? (itemOf(`${waitingDesk.person.kind}:${waitingDesk.person.id}`) ?? bareItem(waitingDesk.person)) : null;
  const { ready: cards, later } = splitQueue(items, pinned?.key);

  const refresh = useCallback(() => Promise.all([meta.refetch(), queue.refetch(), control.refetch()]), [meta, queue, control]);

  // Bildirim balonu Ara düğmesini örter; sonuç ve "Geri al" kartın üstündeki şeritte durur.
  const onSaved = (result: SavedResult) => {
    const { key } = result.item;
    setDone((d) => ({ ...d, [key]: Date.now() }));
    // Sunucu kaydı hemen yeniden sıraya koyarsa (ör. cevap yok) sona gider.
    setSkipped((list) => [...list.filter((k) => k !== key), key]);
    setPinned((p) => (p?.key === key ? null : p));
    if (sheet?.callId) activeCall.end(sheet.callId);
    setSheetOpen(false);
    setLast(result);
  };

  const undo = async (result: SavedResult) => {
    setLast(null);
    try {
      await callOutbox.cancel(result.entry);
      setDone(({ [result.item.key]: _gone, ...rest }) => rest);
      setPinned(itemOf(result.item.key) ?? result.item);
    } catch (error) {
      setLast(result);
      toast.show({ message: `Geri alınamadı. ${errorText(error)}`, tone: "danger" });
    } finally {
      void queryClient.invalidateQueries({ queryKey: salesKeys.all });
      void queryClient.invalidateQueries({ queryKey: deskKeys.all });
    }
  };

  const pick = (item: DeskItem) => {
    seen.current.set(item.key, item);
    setDone(({ [item.key]: _gone, ...rest }) => rest);
    setPinned(item);
    setTab("ara");
  };
  const changeCity = (cityId: number) => {
    if (cityId === meta.data?.city?.id) return;
    savePrefs({ cityId, campaignId: null });
    setPinned(null);
    setSkipped([]);
    setLast(null);
  };

  const goto = (target: string) => router.push(`/yonetim/sahalar?tab=${target}` as never);
  const links: DeskLink[] = [
    { label: "Görüşmeler", hint: "Takımlarla süren görüşmeler", icon: "chatbubbles-outline", onPress: () => goto("gorusmeler") },
    { label: "Talepler", hint: "Uygulamadan gelen maç istekleri", icon: "mail-unread-outline", onPress: () => goto("talepler") },
    { label: "Takımlar", hint: "Takım listeleri", icon: "people-outline", onPress: () => goto("takimlar") },
    { label: "Program", hint: "Sahaların haftalık saatleri", icon: "calendar-outline", onPress: () => goto("sahalar") },
    { label: "Kayıtlar", hint: "Geçmiş arama kayıtları", icon: "time-outline", onPress: () => goto("kayitlar") },
  ];

  const sendWaiting = async () => {
    const before = waiting.length;
    const sent = await callOutbox.flush();
    if (sent < before) toast.show({ message: "Henüz gönderilemedi. Bağlantı gelince kendiliğinden gönderilecek.", tone: "warn" });
    void queryClient.invalidateQueries({ queryKey: salesKeys.all });
    void queryClient.invalidateQueries({ queryKey: deskKeys.all });
  };

  const solve = async (entry: OutboxEntry) => {
    // Sunucu kesin reddettiyse aynı alanlarla düzeltilir. Ulaşıp ulaşmadığı
    // bilinmeyen kayıt değiştirilmez, aynen yeniden gönderilir.
    if (entry.type !== "confirm" && !entry.uncertain) {
      const [kind, id] = entry.itemKey.split(":");
      const bare = bareItem({ kind: kind === "prospect" ? "prospect" : "team", id: Number(id), name: entry.title, campaignId: Number(entry.body.campaign_id) || null, listId: String(entry.body.listId ?? "") });
      openSheet({ id: `fix:${entry.id}`, item: bare, seconds: 0, sales: entry.type === "sales", city: (entry.body.city_id as number | undefined) ?? undefined, callId: null, fix: entry });
      return;
    }
    const again = await confirmAction({ title: `${entry.title}: ${entry.label}`, message: `${entry.error || "Sunucu kaydı kabul etmedi."}\n\nYeniden gönderilsin mi? Vazgeçerseniz kaydı silmek isteyip istemediğiniz sorulur.`, confirmLabel: "Yeniden gönder" });
    if (again) {
      await callOutbox.retry(entry.id);
      void sendWaiting();
      return;
    }
    const remove = await confirmAction({ title: "Bekleyen kayıt silinsin mi?", message: `${entry.title} için yazılan “${entry.label}” sonucu gönderilmeden silinir.`, confirmLabel: "Sil", cancelLabel: "Kalsın", destructive: true });
    if (remove) await callOutbox.remove(entry.id);
  };
  const failedStrip = !failed || sheetOpen ? null : failed.expired ? (
    <NoteStrip icon="time-outline" tone="warn" text={`${failed.title}: ${failed.label} sonucu 7 gün gönderilemediği için silindi. Gerekiyorsa yeniden yazın.`} action={{ label: "Tamam", onPress: () => void callOutbox.remove(failed.id) }} />
  ) : failed.undoFailed ? (
    <NoteStrip icon="alert-circle-outline" tone="danger" text={`${failed.title}: ${failed.label} geri alınamadı. ${failed.error || ""}`} action={{ label: "Tamam", onPress: () => void callOutbox.remove(failed.id) }} />
  ) : (
    <NoteStrip icon="alert-circle-outline" tone="danger" text={`${failed.title}: ${failed.label} gönderilemedi. ${failed.error || ""}`} action={env.canManage ? { label: "Çöz", onPress: () => void solve(failed) } : undefined} />
  );
  const waitingStrip = waiting.length && !sheetOpen ? (
    <NoteStrip icon="cloud-upload-outline" tone="warn" text={waiting.length === 1 ? "1 sonuç gönderilmeyi bekliyor." : `${waiting.length} sonuç gönderilmeyi bekliyor.`} action={{ label: "Gönder", onPress: () => void sendWaiting() }} />
  ) : null;
  const notice = (
    <>
      {failedStrip}
      {waitingStrip}
    </>
  );
  const callNotice = (
    <>
      {notice}
      {waitingCall && pinned && pinned.key !== waitingCall.key ? <NoteStrip icon="information-circle-outline" tone="warn" text={`Önce ${waitingCall.name} aramasının sonucunu yazın; sonra ${pinned.name} gelir.`} /> : null}
      {last && failed?.id !== last.entry.id ? <NoteStrip icon="checkmark-circle-outline" tone="win" text={`${last.item.name}: ${last.label}${last.message ? `. ${last.message}` : ""}`} action={{ label: "Geri al", onPress: () => void undo(last) }} /> : null}
    </>
  );

  const confirmNotice = (
    <>
      {notice}
      {waitingMatch?.match && !confirmReturn ? <NoteStrip icon="call-outline" tone="warn" text={`${waitingMatch.match.name} aramasının sonucu bekliyor.`} action={{ label: "Yaz", onPress: () => setConfirmReturn(waitingMatch) }} /> : null}
    </>
  );

  // Teyit uçları il almaz; ülke geneli yetkilide seçili ilin sahaları gösterilir.
  const venues = city && meta.data?.venues ? new Set(meta.data.venues.map((v) => v.public_id)) : null;
  const cityControl = control.data && venues ? { ...control.data, matches: control.data.matches.filter((m) => venues.has(m.slot.venue_public_id)) } : control.data;
  const openConfirms = (cityControl?.matches ?? []).reduce((n, m) => n + m.teams.filter((t) => t.confirmation?.status !== "confirmed").length, 0);
  const tabs = TABS.map((t) => (t.key === "teyit" && openConfirms ? { ...t, count: openConfirms } : t));

  const loadError = meta.error && !known ? meta.error : queue.error && !queue.data ? queue.error : null;
  const today = salesDesk.data?.today ?? null;

  let body: React.ReactNode;
  if (!known && !(tab === "teyit" && meta.error)) {
    body = (
      <TabScroll onRefresh={refresh}>
        {loadError ? <ErrorState error={loadError} onRetry={() => void refresh()} /> : [0, 1, 2].map((i) => <Skeleton key={i} height={i === 0 ? 44 : 160} radius="xl" />)}
      </TabScroll>
    );
  } else if (tab === "ara") {
    body =
      loadError && !waitingCall && !pinned ? (
        <TabScroll onRefresh={refresh}>
          {callNotice}
          <ErrorState error={loadError} onRetry={() => void refresh()} />
        </TabScroll>
      ) : (
        <CallTab
          env={env}
          items={cards}
          later={later}
          campaignId={campaignId}
          onCampaign={(id) => savePrefs({ campaignId: id })}
          onPick={pick}
          loading={queue.isLoading}
          today={today}
          callWindow={salesDesk.data?.call_window}
          waitingCall={waitingCall}
          notice={callNotice}
          onRefresh={refresh}
          onBegin={(item) => {
            setLast(null);
            seen.current.set(item.key, item);
            activeCall.begin({ sales, cityId: city ?? null, person: { kind: item.kind, id: item.id, name: item.name, campaignId: item.campaignId, listId: item.listId }, match: null });
          }}
          onOutcome={(item) => {
            if (waitingDesk && waitingCall?.key === item.key) return openForCall(waitingDesk);
            manual.current += 1;
            openSheet({ id: `hand:${manual.current}`, item, seconds: 0, sales, city, callId: null, fix: null });
          }}
          onSkip={(item) => {
            setPinned((p) => (p?.key === item.key ? null : p));
            setSkipped((list) => [...list.filter((k) => k !== item.key), item.key]);
          }}
          talkOpen={talkOpen}
          setTalkOpen={setTalkOpen}
        />
      );
  } else if (tab === "vitrin") {
    body = <ShowcaseTab env={env} person={waitingCall} onOpenProgram={() => goto("sahalar")} />;
  } else if (tab === "teyit") {
    body = <ConfirmTab env={env} query={control} data={cityControl} notice={confirmNotice} onBegin={(call) => activeCall.begin({ sales, cityId: null, person: null, match: toMatch(call) })} onCancel={setCancelling} />;
  } else if (tab === "adaylar") {
    body = (
      <ProspectsTab
        env={env}
        onCall={pick}
      />
    );
  } else {
    body = <SummaryTab env={env} today={today} links={links} />;
  }

  return (
    <AdminScreen
      app="cagri-merkezi"
      title="Çağrı merkezi"
      subtitle={sales ? env.cityName ?? undefined : undefined}
      permission={PERMISSION}
      actions={[{ icon: "ellipsis-horizontal", accessibilityLabel: "Diğer bölümler", onPress: () => setMore(true) }]}
      appTabs={<ToolTabs app="cagri-merkezi" items={tabs} value={tab} onChange={setTab} />}
      scroll={false}
    >
      {body}
      <OutcomeSheet
        key={`result-${sheet?.id ?? 0}`}
        item={sheet?.item ?? null}
        seconds={sheet?.seconds ?? 0}
        sales={sheet?.sales ?? sales}
        city={sheet?.city}
        fix={sheet?.fix}
        env={env}
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onNotCalled={() => {
          setSheetOpen(false);
          if (sheet?.callId) activeCall.end(sheet.callId);
        }}
        onStillTalking={() => {
          setSheetOpen(false);
          afterClose(() => setTalkOpen(true));
        }}
        onSaved={onSaved}
      />
      <ConfirmReturnSheet
        call={confirmReturn?.match ? toCall(confirmReturn.match, control.data) : null}
        seconds={confirmReturn?.seconds ?? 0}
        sales={confirmReturn?.sales ?? sales}
        onClose={() => setConfirmReturn(null)}
        onDone={() => {
          if (confirmReturn) activeCall.end(confirmReturn.id);
          setConfirmReturn(null);
        }}
        onCancel={(call) => {
          if (confirmReturn) activeCall.end(confirmReturn.id);
          setConfirmReturn(null);
          afterClose(() => setCancelling(call));
        }}
      />
      <CancelSheet key={cancelling ? `cancel-${cancelling.teamId}-${cancelling.slot.date}-${cancelling.slot.hour}` : "cancel"} call={cancelling} reasons={control.data?.reasons.cancelled ?? []} onClose={() => setCancelling(null)} onOpenProgram={() => goto("sahalar")} />
      <ActionSheet visible={more} onClose={() => setMore(false)} title="Diğer bölümler" actions={cities.length > 1 ? [{ label: "İl seç", hint: `Şu an ${env.cityName}`, icon: "location-outline", onPress: () => afterClose(() => setCityOpen(true)) }, ...links] : links} />
      <OptionSheet<number>
        visible={cityOpen}
        onClose={() => setCityOpen(false)}
        title="Çalışılan il"
        value={meta.data?.city?.id}
        options={cities.map((c) => ({ value: c.id, label: c.name }))}
        onSelect={(value) => typeof value === "number" && changeCity(value)}
      />
    </AdminScreen>
  );
}
