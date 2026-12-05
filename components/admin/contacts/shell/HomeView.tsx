/**
 * REHBER GİRİŞİ — özet: koyu sahne (bugünkü görüşmeler, favorilere ulaşım
 * halkası), dikkat şeridi (geciken geri aramalar, bugün aranacaklar, doğum
 * günleri, yinelenen kayıtlar), Geri aranacaklar, Son aranan, Favoriler ve
 * Son görüşmeler. Veri: kişisel kartlar (sunucu) + cihazdaki görüşme günlüğü.
 * Sayılar sayarak gelir, halka dolar; "hareketi azalt" açıksa son hâl.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import React, { useMemo } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { CountNumber } from "@/components/admin/tools/charts/CountText";
import { Ring } from "@/components/admin/tools/charts/Ring";
import { SwipeRow } from "@/components/admin/tools/SwipeRow";
import { STAGE_TONE } from "@/components/admin/tools/ToolKit";
import { Aurora, Avatar, Badge, EmptyState, ErrorState, Reveal, SkeletonCard, Touchable, useToast } from "@/components/ui";
import { timeAgo } from "@/lib/admin/format";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import type { PersonalContact } from "@/lib/api/admin/contacts";
import { colors, haptics, hairline, radius, space, textScale, type, upperTR } from "@/theme";

import { addDaysIso, callbackLabel, KIND_META, pendingCallbacks, recentContacted, todayIso, updateLog, useCallLog, type LogEntry, type LogWho } from "../callLog";
import { ContactButtons } from "../ContactButtons";
import { formatBirthday, upcomingBirthdays } from "../contactCore";
import { contactToPerson } from "../person";
import type { ContactActions, NoteTarget } from "../useContactActions";
import { Timeline } from "./Timeline";

const APP = TOOL_APPS.rehber;
type IconName = keyof typeof Ionicons.glyphMap;

export type HomeGo = "kisiler" | "favoriler" | "dogum" | "kopya" | "takimlar" | "uyeler";

const whoOfEntry = (e: LogEntry): LogWho => ({ key: e.key, name: e.name, sub: e.sub, phone: e.phone, route: e.route });

export function HomeView({
  contacts,
  loading,
  error,
  onRetry,
  actions,
  openNote,
  dupes,
  onGo,
  onCreate,
  memberAccess,
}: {
  contacts: PersonalContact[];
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  actions: ContactActions;
  openNote: (t: NoteTarget) => void;
  dupes: number;
  onGo: (to: HomeGo) => void;
  onCreate: () => void;
  memberAccess: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const log = useCallLog();
  const today = todayIso();

  const stats = useMemo(() => {
    const contactedToday = new Set(log.filter((e) => e.kind !== "note" && e.at.slice(0, 10) === today).map((e) => e.key));
    const weekAgo = Date.now() - 7 * 86400000;
    const favorites = contacts.filter((c) => c.favorite);
    const reached = new Set(log.filter((e) => e.kind !== "note" && Date.parse(e.at) >= weekAgo).map((e) => e.key));
    const favReached = favorites.filter((c) => reached.has(c.member_user_id ? `u${c.member_user_id}` : `c${c.id}`)).length;
    const pending = pendingCallbacks(log);
    const late = pending.filter((e) => String(e.callback) < today);
    const due = pending.filter((e) => e.callback === today);
    const birthdays = upcomingBirthdays(contacts, 14);
    return { todayCount: contactedToday.size, favorites, favReached, pending, late, due, birthdays, soon: birthdays.filter((b) => b.inDays <= 7) };
  }, [log, contacts, today]);

  const share = stats.favorites.length ? stats.favReached / stats.favorites.length : 0;
  const pct = Math.round(share * 100);
  const headline = stats.late.length
    ? `${stats.late.length} geri arama gecikti`
    : stats.due.length
      ? `Bugün ${stats.due.length} kişiyi geri ara`
      : stats.todayCount
        ? `Bugün ${stats.todayCount} kişiyle görüştün`
        : contacts.length
          ? "Bugün sakin, kimi arıyorsun?"
          : "Rehberin hazır";
  const caption = stats.favorites.length
    ? `Favorilerinin ${stats.favReached}/${stats.favorites.length} kadarına bu hafta ulaştın.`
    : "Sık aradığın kişileri yıldızla; burada tek dokunuşla ulaş.";

  const recent = useMemo(() => recentContacted(log, 12), [log]);
  const lastNotes = useMemo(() => log.slice(0, 6), [log]);

  const open = (route: string | null | undefined) => route && router.push(route as never);

  const complete = (e: LogEntry) => {
    haptics.success();
    updateLog(e.id, { done: true });
    toast.show({ message: `${e.name}: geri arama tamamlandı.`, tone: "success", action: { label: "Geri al", onPress: () => updateLog(e.id, { done: false }) } });
  };
  const postpone = (e: LogEntry) => {
    const prev = e.callback ?? null;
    updateLog(e.id, { callback: addDaysIso(1) });
    toast.show({ message: `${e.name}: yarına ertelendi.`, tone: "success", action: { label: "Geri al", onPress: () => updateLog(e.id, { callback: prev }) } });
  };

  type Alert = { key: string; icon: IconName; tint: string; soft: string; title: string; sub: string; onPress: () => void };
  const alerts: Alert[] = [];
  if (stats.late.length) {
    alerts.push({ key: "late", icon: "alert-circle", tint: colors.danger, soft: colors.dangerDim, title: `${stats.late.length} geciken geri arama`, sub: stats.late.slice(0, 2).map((e) => e.name).join(" · "), onPress: () => open(stats.late[0].route) });
  }
  if (stats.due.length) {
    alerts.push({ key: "due", icon: "call", tint: colors.warn, soft: colors.warnDim, title: `Bugün aranacak ${stats.due.length} kişi`, sub: stats.due.slice(0, 2).map((e) => e.name).join(" · "), onPress: () => open(stats.due[0].route) });
  }
  if (stats.soon.length) {
    const b = stats.soon[0];
    alerts.push({
      key: "bday",
      icon: "gift",
      tint: colors.brandAccent,
      soft: colors.brandDim,
      title: b.inDays === 0 ? `Bugün ${b.contact.name}'in doğum günü` : `${stats.soon.length} doğum günü bu hafta`,
      sub: b.inDays === 0 ? "Bir mesaj atmak için dokun" : `${b.contact.name} · ${b.inDays} gün sonra`,
      onPress: () => onGo("dogum"),
    });
  }
  if (dupes) {
    alerts.push({ key: "dupe", icon: "copy", tint: colors.info, soft: colors.infoDim, title: `${dupes} yinelenen kayıt grubu`, sub: "Aynı telefon, e-posta ya da ad; birleştirebilirsin", onPress: () => onGo("kopya") });
  }

  if (loading) {
    return (
      <>
        <SkeletonCard />
        <SkeletonCard />
      </>
    );
  }

  return (
    <>
      {error ? <ErrorState error={error} onRetry={onRetry} variant="inline" /> : null}
      <Reveal index={0}>
        <View style={styles.stage}>
          <LinearGradient colors={colors.gradientAdminStage} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
          <Aurora variant="stage" />
          <Text style={styles.overline} numberOfLines={1} {...textScale.badge}>
            {upperTR("Bu hafta favorilere ulaşım")}
          </Text>
          <View style={styles.head}>
            <Ring value={share} size={104} stroke={12} color={share >= 1 ? STAGE_TONE.win : STAGE_TONE.accent} track={colors.inkPill} replayKey="rehber-hero" accessibilityLabel={`Favorilere ulaşım yüzde ${pct}`}>
              <Text style={styles.ringValue} {...textScale.badge}>
                %{pct}
              </Text>
              <Text style={styles.ringLabel} {...textScale.badge}>
                FAVORİ
              </Text>
            </Ring>
            <View style={styles.flex}>
              <Text style={styles.headline} numberOfLines={2} {...textScale.dense}>
                {headline}
              </Text>
              <Text style={styles.caption} numberOfLines={3} {...textScale.dense}>
                {caption}
              </Text>
            </View>
          </View>
          <View style={styles.stats}>
            <HeroStat label="Kişi" value={contacts.length} onPress={() => onGo("kisiler")} />
            <HeroStat label="Favori" value={stats.favorites.length} onPress={() => onGo("favoriler")} divided />
            <HeroStat label="Bugün" value={stats.todayCount} color={stats.todayCount ? STAGE_TONE.win : undefined} onPress={() => onGo("kisiler")} divided />
            <HeroStat label="Geri ara" value={stats.pending.length} color={stats.late.length ? STAGE_TONE.danger : stats.pending.length ? STAGE_TONE.warn : undefined} divided />
          </View>
        </View>
      </Reveal>

      {alerts.length ? (
        <Reveal index={1}>
          <View style={[styles.card, stats.late.length ? styles.cardLate : null]}>
            {alerts.map((a, i) => (
              <Touchable
                key={a.key}
                feedback="row"
                haptic="selection"
                onPress={a.onPress}
                style={[styles.alert, i > 0 ? styles.alertDivided : null]}
                accessibilityRole="button"
                accessibilityLabel={`${a.title}. ${a.sub}`}
              >
                <View style={[styles.alertIcon, { backgroundColor: a.soft }]}>
                  <Ionicons name={a.icon} size={19} color={a.tint} />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.alertTitle} numberOfLines={1} {...textScale.dense}>
                    {a.title}
                  </Text>
                  <Text style={styles.alertSub} numberOfLines={1} {...textScale.dense}>
                    {a.sub}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
              </Touchable>
            ))}
          </View>
        </Reveal>
      ) : null}

      {!contacts.length && !log.length ? (
        <Reveal index={2}>
          <EmptyState
            variant="inline"
            icon="call-outline"
            title="Rehberin burada başlıyor"
            body={memberAccess ? "Takımlar ve Üyeler sekmelerinden kimseyi ara; aradıkların, notların ve geri aramaların burada toplanır. Kendi kişilerini de ekleyebilirsin." : "Hakem, sponsor, saha yetkilisi gibi kişileri ekle; aradıkların ve geri aramaların burada toplanır."}
            action={{ label: "Yeni kişi", onPress: onCreate }}
          />
        </Reveal>
      ) : (
        <>
          <Reveal index={2}>
            <SectionHead icon="call-outline" title="Geri aranacaklar" count={stats.pending.length} />
            {stats.pending.length ? (
              <View style={styles.list}>
                {stats.pending.map((e) => {
                  const cb = callbackLabel(e.callback);
                  return (
                    <SwipeRow
                      key={e.id}
                      rounded
                      right={{ label: "Tamamlandı", icon: "checkmark-circle-outline", color: colors.win, onTrigger: () => complete(e) }}
                      left={{ label: "Yarına", icon: "time-outline", color: colors.warn, onTrigger: () => postpone(e) }}
                    >
                      <Touchable feedback="card" onPress={() => open(e.route)} style={[styles.cbRow, cb.late ? styles.cbRowLate : null]} accessibilityRole="button" accessibilityLabel={`${e.name}, ${cb.text}${e.text ? `. ${e.text}` : ""}`}>
                        <Avatar name={e.name} size={44} />
                        <View style={styles.flex}>
                          <Text style={styles.rowName} numberOfLines={1} {...textScale.dense}>
                            {e.name}
                          </Text>
                          <Text style={styles.rowSub} numberOfLines={1} {...textScale.dense}>
                            {e.text || e.sub || KIND_META[e.kind].label}
                          </Text>
                          <View style={styles.rowTags}>
                            <Badge label={cb.text} tone={cb.late ? "danger" : cb.now ? "warn" : "neutral"} icon="call-outline" size="xs" />
                          </View>
                        </View>
                        {e.phone ? <ContactButtons name={e.name} phone={e.phone} actions={actions} only={["tel", "wa"]} who={whoOfEntry(e)} /> : null}
                        <Touchable feedback="icon" haptic="success" onPress={() => complete(e)} style={styles.done} accessibilityRole="button" accessibilityLabel={`${e.name} geri aramayı tamamla`}>
                          <Ionicons name="checkmark" size={20} color={colors.win} />
                        </Touchable>
                      </Touchable>
                    </SwipeRow>
                  );
                })}
              </View>
            ) : (
              <EmptyState compact variant="inline" icon="cafe-outline" title="Geri aranacak kimse yok" body="Bir görüşmeden sonra not ekleyip geri arama günü seçersen burada hatırlatılır." />
            )}
          </Reveal>

          <Reveal index={3}>
            <SectionHead icon="time-outline" title="Son aranan" count={recent.length} />
            {recent.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
                {recent.map((e) => (
                  <Touchable key={e.key} feedback="card" onPress={() => open(e.route)} style={styles.stripCard} accessibilityRole="button" accessibilityLabel={`${e.name}, ${KIND_META[e.kind].label} ${timeAgo(e.at)}`}>
                    <Avatar name={e.name} size={52} />
                    <Text style={styles.stripName} numberOfLines={1} {...textScale.dense}>
                      {e.name}
                    </Text>
                    <Text style={styles.stripSub} numberOfLines={1} {...textScale.dense}>
                      {timeAgo(e.at)}
                    </Text>
                    {e.phone ? <ContactButtons name={e.name} phone={e.phone} actions={actions} only={["tel", "wa"]} who={whoOfEntry(e)} /> : <View style={styles.stripGap} />}
                  </Touchable>
                ))}
              </ScrollView>
            ) : (
              <EmptyState compact variant="inline" icon="call-outline" title="Henüz arama yok" body="Ara ya da WhatsApp düğmesine bastığın kişiler burada sıralanır." />
            )}
          </Reveal>

          <Reveal index={4}>
            <SectionHead icon="star-outline" title="Favoriler" count={stats.favorites.length} action={stats.favorites.length ? { label: "Tümü", onPress: () => onGo("favoriler") } : undefined} />
            {stats.favorites.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
                {stats.favorites.slice(0, 16).map((c) => {
                  const p = contactToPerson(c);
                  return (
                    <Touchable key={c.id} feedback="card" onPress={() => open(p.route)} style={styles.stripCard} accessibilityRole="button" accessibilityLabel={`${p.name} favori`}>
                      <Avatar name={p.name} size={52} ring="brand" />
                      <Text style={styles.stripName} numberOfLines={1} {...textScale.dense}>
                        {p.name}
                      </Text>
                      <Text style={styles.stripSub} numberOfLines={1} {...textScale.dense}>
                        {p.sub || " "}
                      </Text>
                      {p.phone || p.userId ? (
                        <ContactButtons name={p.name} phone={p.phone} userId={p.userId} actions={actions} only={p.phone ? ["tel", "wa"] : ["chat"]} who={{ key: p.logKey, name: p.name, sub: p.sub, phone: p.phone, route: p.route }} />
                      ) : (
                        <View style={styles.stripGap} />
                      )}
                    </Touchable>
                  );
                })}
              </ScrollView>
            ) : (
              <EmptyState compact variant="inline" icon="star-outline" title="Henüz favori yok" body="Bir kişinin sayfasındaki yıldızla favorilere ekle." />
            )}
          </Reveal>

          {lastNotes.length ? (
            <Reveal index={5}>
              <SectionHead icon="chatbubbles-outline" title="Son görüşmeler" count={log.length} />
              <View style={styles.card}>
                <View style={styles.timelinePad}>
                  <Timeline entries={lastNotes} showName onPress={(e) => (e.text || e.callback ? openNote({ who: whoOfEntry(e), entry: e }) : open(e.route))} />
                </View>
              </View>
            </Reveal>
          ) : null}
        </>
      )}
    </>
  );
}

function HeroStat({ label, value, color, onPress, divided }: { label: string; value: number; color?: string; onPress?: () => void; divided?: boolean }) {
  if (!onPress) {
    return (
      <View style={[styles.stat, divided ? styles.statDivided : null]} accessible accessibilityLabel={`${label}: ${value}`}>
        <CountNumber value={value} style={[styles.statValue, color ? { color } : null]} />
        <Text style={styles.statLabel} numberOfLines={1} {...textScale.badge}>
          {upperTR(label)}
        </Text>
      </View>
    );
  }
  return (
    <Touchable feedback="chip" haptic="selection" onPress={onPress} style={[styles.stat, divided ? styles.statDivided : null]} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`}>
      <CountNumber value={value} style={[styles.statValue, color ? { color } : null]} />
      <Text style={styles.statLabel} numberOfLines={1} {...textScale.badge}>
        {upperTR(label)}
      </Text>
    </Touchable>
  );
}

function SectionHead({ icon, title, count, action }: { icon: IconName; title: string; count: number; action?: { label: string; onPress: () => void } }) {
  return (
    <View style={styles.sectionHead}>
      <Ionicons name={icon} size={15} color={APP.accent} />
      <Text style={styles.sectionTitle} {...textScale.dense}>
        {upperTR(title)}
      </Text>
      {count ? (
        <Text style={styles.sectionCount} {...textScale.badge}>
          {count}
        </Text>
      ) : null}
      <View style={styles.flex} />
      {action ? (
        <Touchable feedback="chip" onPress={action.onPress} style={styles.sectionAction} accessibilityRole="button">
          <Text style={styles.sectionActionText} {...textScale.dense}>
            {action.label}
          </Text>
        </Touchable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  stage: { borderRadius: radius.xxl, overflow: "hidden", backgroundColor: colors.adminBar, padding: space.lg, gap: space.md, borderWidth: hairline, borderColor: colors.inkTileBorder },
  overline: { ...type.overline, color: colors.onDarkMuted },
  head: { flexDirection: "row", alignItems: "center", gap: space.lg },
  ringValue: { ...type.scoreLg, color: colors.onDark },
  ringLabel: { ...type.nano, color: colors.onDarkMuted, marginTop: space.xxs },
  headline: { ...type.h1, color: colors.onDark },
  caption: { ...type.bodySm, color: colors.onDarkMuted, marginTop: space.xs },
  stats: { flexDirection: "row", borderRadius: radius.lg, backgroundColor: colors.inkTile, borderWidth: hairline, borderColor: colors.inkTileBorder },
  stat: { flex: 1, alignItems: "center", gap: space.xxs, paddingVertical: space.md, paddingHorizontal: space.xs, minHeight: 64 },
  statDivided: { borderLeftWidth: hairline, borderLeftColor: colors.inkTileBorder },
  statValue: { ...type.metricSm, color: colors.onDark },
  statLabel: { ...type.micro, color: colors.onDarkMuted },
  card: { borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border, overflow: "hidden" },
  cardLate: { borderColor: colors.danger },
  alert: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 60, paddingHorizontal: space.lg, paddingVertical: space.sm },
  alertDivided: { borderTopWidth: hairline, borderTopColor: colors.separator },
  alertIcon: { width: 36, height: 36, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  alertTitle: { ...type.h3, color: colors.textPrimary },
  alertSub: { ...type.caption, color: colors.textSecondary },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: space.sm, marginBottom: space.sm, minHeight: 32 },
  sectionTitle: { ...type.overline, color: colors.textSecondary },
  sectionCount: { ...type.numSmStrong, color: colors.textTertiary },
  sectionAction: { minHeight: 44, justifyContent: "center", paddingHorizontal: space.sm },
  sectionActionText: { ...type.label, color: APP.accent },
  list: { gap: space.sm },
  cbRow: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, minHeight: 72, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  cbRowLate: { borderColor: colors.danger },
  rowName: { ...type.h4, color: colors.textPrimary },
  rowSub: { ...type.bodySm, color: colors.textSecondary },
  rowTags: { flexDirection: "row", marginTop: space.xxs },
  done: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.winDim },
  strip: { gap: space.sm, paddingRight: space.lg },
  stripCard: { width: 112, alignItems: "center", gap: space.xs, padding: space.md, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  stripName: { ...type.h4, color: colors.textPrimary, textAlign: "center", alignSelf: "stretch" },
  stripSub: { ...type.caption, color: colors.textTertiary, textAlign: "center", alignSelf: "stretch" },
  stripGap: { height: 36 },
  timelinePad: { padding: space.md },
});
