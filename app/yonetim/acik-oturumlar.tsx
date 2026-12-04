/**
 * AÇIK OTURUMLAR / UZAKTAN ÇIKIŞ (web /yonetim/admin/acik-oturumlar —
 * sessions/ActiveSessions.js) — YALNIZCA admin rolü.
 *
 * Yönetim kullanıcılarının hangi cihazda (tarayıcı, mobil uygulama, Mac)
 * oturumunun açık olduğunu gösterir; seçilen cihazlardan ya da bir
 * kullanıcının tüm cihazlarından çıkış yaptırılır. Çıkış yaptırılan cihaz
 * bir sonraki işleminde giriş ekranına düşer. Sunucu admin dışına 403
 * (ADMIN_ONLY) döner; ekran kapısı da aynı kuralı uygular.
 *
 * Telefon: kullanıcı başına kart, cihaz satırında tek dokunuşla seçim,
 * seçim çubuğunda toplu "Çıkış yaptır"; süzgeçler alttan açılan sayfada.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import React, { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { AdminList, AdminScreen, Panel, StatRow, confirmAction, useAdminMutation } from "@/components/admin";
import { Avatar, Badge, BottomSheet, Button, Chip, ChipGroup, Tabs, Touchable } from "@/components/ui";
import { formatDateTime, timeAgo } from "@/lib/admin/format";
import { ROLE_LABELS } from "@/lib/api/admin";
import {
  SESSION_CLIENTS, clientLabel, endReasonLabel, getSessionSummary, getSessions, groupSessionsByUser, isRevocable, reportKeys, revokeSessions, revokeUserSessions, sessionUserName,
  type AdminSession, type SessionFilters, type SessionUser,
} from "@/lib/api/admin/reports";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

const ROLES = ["admin"] as const;
const MANAGEMENT_ROLES = ["admin", "editor", "il_yoneticisi", "lig_yoneticisi", "mac_yoneticisi", "disiplin_kurulu", "sosyal_medya_yoneticisi"];

const deviceIcon = (s: AdminSession): keyof typeof Ionicons.glyphMap =>
  s.client === "desktop" ? "laptop-outline" : s.device_type === "mobile" ? "phone-portrait-outline" : s.device_type === "tablet" ? "tablet-portrait-outline" : s.client === "mobile" ? "phone-portrait-outline" : "desktop-outline";

type Status = "active" | "ended";

export default function ActiveSessionsScreen() {
  const client = useQueryClient();
  const [status, setStatus] = useState<Status>("active");
  const [filters, setFilters] = useState<SessionFilters>({});
  const [selected, setSelected] = useState<string[]>([]);
  const [sheet, setSheet] = useState(false);

  const summary = useQuery({ queryKey: [...reportKeys.sessions, "summary"], queryFn: getSessionSummary, retry: false });
  const query = useInfiniteQuery({
    queryKey: [...reportKeys.sessions, "list", status, filters],
    queryFn: ({ pageParam }) => getSessions(status, filters, pageParam),
    initialPageParam: null as string | number | null,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    retry: false,
  });
  const items = useMemo(() => query.data?.pages.flatMap((p) => p.items) ?? [], [query.data]);
  const groups = useMemo(() => groupSessionsByUser(items), [items]);
  const revocable = items.filter(isRevocable);
  const hasFilters = Boolean(filters.q || filters.client || filters.role || filters.userId);

  const done = (message: string) => {
    setSelected([]);
    void client.invalidateQueries({ queryKey: reportKeys.sessions });
    return message;
  };
  const revoke = useAdminMutation((sids: string[]) => revokeSessions(sids), { success: (r, sids) => done(`${r?.revoked ?? sids.length} oturum sonlandırıldı.`) });
  const revokeUser = useAdminMutation((u: SessionUser) => revokeUserSessions(u.id), {
    success: (r, u) => done(`${sessionUserName(u)}: ${r?.revoked ?? 0} oturum sonlandırıldı${r?.allTokensInvalidated ? "; tüm cihazlardaki girişler geçersiz kılındı" : ""}.`),
  });

  const askRevoke = async (sids: string[], label: string) => {
    if (!sids.length) return;
    const ok = await confirmAction({ title: "Çıkış yaptır", message: `${label} Bu cihazlar bir sonraki işlemlerinde giriş ekranına düşer. Devam edilsin mi?`, confirmLabel: "Çıkış yaptır", destructive: true });
    if (ok) revoke.mutate(sids);
  };
  const askRevokeUser = async (user: SessionUser, hasCurrent: boolean) => {
    const name = sessionUserName(user);
    const ok = await confirmAction({
      title: hasCurrent ? "Diğer cihazlardan çıkış" : "Tüm cihazlardan çıkış",
      message: hasCurrent ? `${name} hesabının bu cihaz dışındaki tüm oturumları kapatılsın mı?` : `${name} tüm cihazlardan çıkış yaptırılsın mı? Listede görünmeyen eski oturumları da kapanır.`,
      confirmLabel: "Çıkış yaptır",
      destructive: true,
    });
    if (ok) revokeUser.mutate(user);
  };
  const toggle = (sid: string) => setSelected((s) => (s.includes(sid) ? s.filter((x) => x !== sid) : [...s, sid]));
  const s = summary.data;

  return (
    <AdminScreen
      title="Açık oturumlar"
      subtitle="Yönetim kullanıcılarının cihazları · yalnız admin"
      roles={ROLES}
      scroll={false}
      bottom={
        <Tabs
          items={[{ key: "active", label: "Açık oturumlar", badge: s?.active }, { key: "ended", label: "Sona erenler" }]}
          value={status}
          onChange={(key) => { setStatus(key as Status); setSelected([]); }}
          distribute="equal"
        />
      }
    >
      <AdminList
        data={groups}
        loading={query.isLoading}
        error={query.error}
        onRetry={() => void query.refetch()}
        refreshing={query.isRefetching && !query.isFetchingNextPage}
        onRefresh={() => { void query.refetch(); void summary.refetch(); }}
        onEndReached={() => void query.fetchNextPage()}
        hasMore={query.hasNextPage}
        loadingMore={query.isFetchingNextPage}
        search={filters.q ?? ""}
        onSearch={(q) => setFilters((f) => ({ ...f, q }))}
        searchPlaceholder="Ad, kullanıcı adı, cihaz ya da IP ara"
        extraHeader={
          <View style={styles.head}>
            {s ? (
              <StatRow items={[
                { label: "Açık oturum", value: s.active, tone: "win" },
                { label: "Kullanıcı", value: s.users, tone: "brand" },
                ...SESSION_CLIENTS.map((c) => ({ label: c.short, value: s.byClient?.[c.key] ?? 0, onPress: () => setFilters((f) => ({ ...f, client: f.client === c.key ? undefined : c.key })) })),
              ]} />
            ) : null}
            <ChipGroup scrollable contentPadding={0}>
              <Chip label="Süzgeçler" icon="options-outline" size="sm" selected={Boolean(filters.client || filters.role)} onPress={() => setSheet(true)} />
              {filters.client ? <Chip label={clientLabel(filters.client)} size="sm" selected onDismiss={() => setFilters((f) => ({ ...f, client: undefined }))} /> : null}
              {filters.role ? <Chip label={ROLE_LABELS[filters.role] ?? filters.role} size="sm" selected onDismiss={() => setFilters((f) => ({ ...f, role: undefined }))} /> : null}
              {filters.userId ? <Chip label="Tek kullanıcı" size="sm" selected onDismiss={() => setFilters((f) => ({ ...f, userId: undefined }))} /> : null}
              {hasFilters ? <Chip label="Temizle" icon="close" size="sm" onPress={() => setFilters({})} /> : null}
            </ChipGroup>
            {status === "active" && revocable.length ? (
              <View style={[styles.bulk, selected.length ? styles.bulkOn : null]}>
                <Touchable
                  onPress={() => setSelected(selected.length === revocable.length ? [] : revocable.map((x) => x.sid))}
                  style={styles.bulkPick}
                  accessibilityRole="button"
                  accessibilityLabel="Listelenen tüm oturumları seç"
                >
                  <Ionicons name={selected.length && selected.length === revocable.length ? "checkbox" : "square-outline"} size={22} color={colors.brandAccent} />
                  <Text style={styles.bulkText} {...textScale.dense}>{selected.length ? `${selected.length} oturum seçildi` : "Tümünü seç"}</Text>
                </Touchable>
                <Button label="Çıkış yaptır" size="sm" variant="danger" icon="log-out-outline" disabled={!selected.length || revoke.isPending} onPress={() => void askRevoke(selected, `Seçilen ${selected.length} oturum kapatılacak.`)} />
              </View>
            ) : null}
          </View>
        }
        summary={items.length ? `${items.length} oturum · ${groups.length} kullanıcı` : null}
        keyExtractor={(g) => String(g.user.id)}
        emptyIcon="laptop-outline"
        emptyTitle={hasFilters ? "Süzgeçlere uyan oturum yok" : status === "active" ? "Açık oturum yok" : "Sona eren oturum yok"}
        emptyBody={hasFilters ? "Süzgeçleri temizleyip tekrar deneyin." : "Bu güncellemeden önce açılmış oturumlar, o cihaz panelde bir işlem yaptığı anda listeye eklenir."}
        contentStyle={styles.listPad}
        renderItem={({ item: g }) => {
          const groupRevocable = g.sessions.filter(isRevocable);
          const hasCurrent = g.sessions.some((x) => x.is_current);
          return (
            <Panel padded={false}>
              <View style={styles.userHead}>
                <Avatar name={sessionUserName(g.user)} size={40} />
                <View style={styles.userText}>
                  <Text style={styles.userName} numberOfLines={1} {...textScale.dense}>{sessionUserName(g.user)}</Text>
                  <Text style={styles.sub} numberOfLines={1} {...textScale.dense}>
                    {[g.user.username && `@${g.user.username}`, g.user.role ? ROLE_LABELS[g.user.role] ?? g.user.role : null, g.user.city].filter(Boolean).join(" · ")}
                  </Text>
                </View>
                <Badge label={`${g.sessions.length} cihaz`} tone="neutral" />
              </View>
              {g.sessions.map((session) => {
                const can = isRevocable(session) && status === "active";
                const checked = selected.includes(session.sid);
                return (
                  <Touchable
                    key={session.sid}
                    disabled={!can}
                    onPress={() => toggle(session.sid)}
                    style={[styles.sess, checked ? styles.sessOn : null]}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked, disabled: !can }}
                    accessibilityLabel={`${session.device_name || "Cihaz"}, ${clientLabel(session.client)}`}
                  >
                    <Ionicons name={can ? (checked ? "checkbox" : "square-outline") : deviceIcon(session)} size={22} color={can ? colors.brandAccent : colors.textTertiary} />
                    <View style={styles.userText}>
                      <Text style={styles.devName} numberOfLines={1} {...textScale.dense}>
                        {session.device_name || "Bilinmeyen cihaz"}{session.is_current ? " · Bu cihaz" : ""}
                      </Text>
                      <Text style={styles.sub} numberOfLines={1} {...textScale.dense}>
                        {clientLabel(session.client)}{session.last_ip || session.ip ? ` · IP ${session.last_ip || session.ip}` : ""}
                      </Text>
                      <Text style={styles.sub} numberOfLines={2} {...textScale.dense}>
                        {session.state === "active"
                          ? `Son etkinlik ${timeAgo(session.last_seen_at || session.created_at)} · giriş ${formatDateTime(session.created_at)}`
                          : `${endReasonLabel(session.end_reason)} · ${formatDateTime(session.revoked_at || session.expires_at)}`}
                      </Text>
                    </View>
                    {can ? <Button label="Çıkış" size="sm" variant="ghost" onPress={() => void askRevoke([session.sid], `${sessionUserName(g.user)} · ${session.device_name || "cihaz"} oturumu kapatılacak.`)} /> : null}
                  </Touchable>
                );
              })}
              <View style={styles.userFoot}>
                {String(filters.userId) !== String(g.user.id) && g.user.id != null ? (
                  <Button label="Yalnız bu kullanıcı" size="sm" variant="ghost" icon="filter-outline" onPress={() => setFilters((f) => ({ ...f, userId: String(g.user.id) }))} />
                ) : null}
                {status === "active" && g.user.id != null && (groupRevocable.length > 0 || !hasCurrent) ? (
                  <Button label={hasCurrent ? "Diğer cihazlardan çıkış" : "Tüm cihazlardan çıkış"} size="sm" variant="danger" icon="power-outline" disabled={revokeUser.isPending} onPress={() => void askRevokeUser(g.user, hasCurrent)} />
                ) : null}
              </View>
            </Panel>
          );
        }}
      />

      <BottomSheet visible={sheet} onClose={() => setSheet(false)} title="Süzgeçler" snap="half">
        <View style={styles.sheetBody}>
          <Text style={styles.label} {...textScale.dense}>Cihaz türü</Text>
          <ChipGroup scrollable={false} contentPadding={0} style={styles.wrap}>
            {SESSION_CLIENTS.map((c) => (
              <Chip key={c.key} label={c.label} size="sm" selected={filters.client === c.key} onPress={() => setFilters((f) => ({ ...f, client: f.client === c.key ? undefined : c.key }))} />
            ))}
          </ChipGroup>
          <Text style={styles.label} {...textScale.dense}>Yönetim rolü</Text>
          <ChipGroup scrollable={false} contentPadding={0} style={styles.wrap}>
            {MANAGEMENT_ROLES.map((r) => (
              <Chip key={r} label={ROLE_LABELS[r] ?? r} size="sm" selected={filters.role === r} onPress={() => setFilters((f) => ({ ...f, role: f.role === r ? undefined : r }))} />
            ))}
          </ChipGroup>
          <Button label="Tamam" onPress={() => setSheet(false)} fullWidth />
        </View>
      </BottomSheet>
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  head: { gap: space.sm },
  listPad: { paddingBottom: space.giant * 2 },
  bulk: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm, padding: space.sm, borderRadius: radius.lg, backgroundColor: colors.surface2 },
  bulkOn: { backgroundColor: colors.dangerDim },
  bulkPick: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 44, flex: 1 },
  bulkText: { ...type.h4, color: colors.textPrimary },
  userHead: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md },
  userText: { flex: 1, gap: 1 },
  userName: { ...type.h3, color: colors.textPrimary },
  sub: { ...type.caption, color: colors.textTertiary },
  devName: { ...type.h4, color: colors.textPrimary },
  sess: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 56, paddingVertical: space.sm, paddingHorizontal: space.md, borderTopWidth: hairline, borderTopColor: colors.separator },
  sessOn: { backgroundColor: colors.brandDim },
  userFoot: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: space.sm, padding: space.md, borderTopWidth: hairline, borderTopColor: colors.separator },
  sheetBody: { gap: space.md, paddingBottom: space.xl },
  label: { ...type.label, color: colors.textSecondary },
  wrap: { flexWrap: "wrap" },
});
