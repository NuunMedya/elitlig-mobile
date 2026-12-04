/**
 * ÇAĞRI MERKEZİ → ÖNERİ ŞERİDİ ("Kimi arayalım?") — Talepler sekmesinin üstünde.
 * Web: editor_pages/venues/SuggestionFeed.js + SuggestionList.js.
 *
 * Sunucu önümüzdeki iki haftaya bakıp önerileri sıralar: rakip bekleyen
 * saatler, eşleştirmeye hazır havuzlar, taşınacak takımlar, rakip aranan
 * saatler, uzun süredir oynamayan takımlar, güçlü adayı olan boş saatler.
 *
 * TEK DOKUNUŞ: her kartın ana düğmesi öneriyi yapılacak kartına çevirir
 * ("Karta çevir"); "Gizle" öneriyi kaldırır. Kart gövdesine dokunmak ayrıntıyı
 * açar: gerekçeler, aranabilir takımlar (Ara / WhatsApp / "Saate ekle").
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import { Alert, FlatList, StyleSheet, Text, View } from "react-native";

import { Badge, BottomSheet, Button, Chip, ChipGroup, Touchable, toneColors, useToast, withAlpha, type Tone } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import {
  addToPool,
  callCenterExtraKeys,
  callCenterKeys,
  createTask,
  dismissSuggestion,
  getInsights,
  type SuggestionItem,
  type SuggestionPerson,
  type TaskInput,
} from "@/lib/api/admin/callCenter";
import { colors, hairline, layout, radius, space, textScale, type } from "@/theme";

import { useReachTeam } from "./useReachTeam";

interface TypeMeta {
  label: string;
  tone: Tone;
  icon: keyof typeof Ionicons.glyphMap;
}

export const SUGGESTION_TYPES: Record<string, TypeMeta> = {
  awaiting: { label: "Rakip bekliyor", tone: "warn", icon: "hourglass-outline" },
  ready_to_pair: { label: "Eşleştirmeye hazır", tone: "accent", icon: "git-compare-outline" },
  stranded: { label: "Taşınmalı", tone: "danger", icon: "warning-outline" },
  find_opponent: { label: "Rakip bul", tone: "info", icon: "people-outline" },
  idle_team: { label: "Uzun süredir oynamıyor", tone: "warn", icon: "bed-outline" },
  open_slot: { label: "Boş saat", tone: "win", icon: "enter-outline" },
};

const URGENT = new Set(["awaiting", "ready_to_pair", "stranded"]);
const LEVEL_LABELS: Record<string, string> = { high: "Çok uygun", medium: "Uygun", low: "Olası" };

const whenLabel = (days?: number) => (days == null ? "" : days <= 0 ? "Bugün" : days === 1 ? "Yarın" : `${days} gün sonra`);

const placeOf = (item: SuggestionItem) =>
  item.venue_public_id && item.date ? { venueId: item.venue_public_id, date: item.date, hour: Number(item.hour), minute: Number(item.minute || 0) } : null;

const mainTeamOf = (item: SuggestionItem) => item.team_id || item.holder?.team_id || item.pool?.[0]?.team_id || item.suggestions?.[0]?.team_id || null;

/** Öneriyi karta çevirir (web suggestionToTask ile aynı kural). */
export function suggestionToTask(item: SuggestionItem): TaskInput {
  const place = placeOf(item);
  const team = mainTeamOf(item);
  const kind: TaskInput["kind"] =
    ["awaiting", "ready_to_pair", "find_opponent"].includes(item.type) && team
      ? "match_request"
      : ["idle_team", "open_slot"].includes(item.type) && team
        ? "contact"
        : "personal";
  return {
    kind,
    title: item.title,
    note: [item.subtitle, item.label ? `${item.venue_name} · ${item.label}` : ""].filter(Boolean).join(" — ") || null,
    teamId: team,
    priority: URGENT.has(item.type) ? "high" : "normal",
    sourceKey: item.id,
    ...(kind === "match_request" && place ? { options: [place] } : {}),
    ...(kind === "contact" && place ? { venueId: place.venueId, date: place.date, hour: place.hour, minute: place.minute } : {}),
  };
}

export function SuggestionStrip({ enabled, canManage }: { enabled: boolean; canManage: boolean }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const reach = useReachTeam();
  const [type, setType] = useState<string>("");
  const [open, setOpen] = useState<SuggestionItem | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  const query = useQuery({
    queryKey: callCenterExtraKeys.insights(),
    queryFn: getInsights,
    enabled,
    staleTime: 60_000,
    retry: false,
  });
  const all = useMemo(() => (Array.isArray(query.data?.tasks) ? query.data!.tasks : []), [query.data]);
  const items = all.filter((i) => !type || i.type === type);
  const types = Object.entries(SUGGESTION_TYPES).filter(([key]) => all.some((i) => i.type === key));

  const done = useCallback(
    (message: string | undefined, fallback: string) => {
      void queryClient.invalidateQueries({ queryKey: callCenterExtraKeys.insights() });
      void queryClient.invalidateQueries({ queryKey: callCenterKeys.all });
      void queryClient.invalidateQueries({ queryKey: ["todos"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "venue-board"] });
      toast.show({ message: message || fallback, tone: "success" });
    },
    [queryClient, toast],
  );

  const toCard = useMutation({
    mutationFn: (item: SuggestionItem) => createTask(suggestionToTask(item)),
    onSuccess: (r) => {
      setOpen(null);
      done(r.message, "Öneri yapılacak kartına çevrildi.");
    },
    onError: (e) => Alert.alert("Kart açılamadı", errorText(e)),
  });
  const dismiss = useMutation({
    mutationFn: (item: SuggestionItem) => dismissSuggestion({ sourceKey: item.id, title: item.title }),
    onSuccess: (r) => {
      setOpen(null);
      done(r.message, "Öneri gizlendi.");
    },
    onError: (e) => Alert.alert("Gizlenemedi", errorText(e)),
  });
  const pool = useMutation({
    mutationFn: (v: { teamId: number; item: SuggestionItem }) => {
      const place = placeOf(v.item);
      if (!place) throw new Error("Bu önerinin saati yok.");
      return addToPool(place.venueId, { date: place.date, hour: place.hour, minute: place.minute, teamId: v.teamId });
    },
    onSuccess: (r) => done(r.message, "Takım saate eklendi."),
    onError: (e) => Alert.alert("Saate eklenemedi", errorText(e)),
  });

  if (query.isLoading) {
    return (
      <View style={styles.wrap}>
        <Text style={styles.muted} {...textScale.dense}>
          Öneriler hesaplanıyor…
        </Text>
      </View>
    );
  }
  // Öneri alınamadıysa Talepler akışı bozulmasın: şerit sessizce gizlenir ama yenilenebilir.
  if (query.isError && !query.data) {
    return (
      <View style={[styles.wrap, styles.rowBetween]}>
        <Text style={styles.muted} {...textScale.dense}>
          Öneriler alınamadı.
        </Text>
        <Touchable feedback="icon" onPress={() => void query.refetch()} accessibilityRole="button" accessibilityLabel="Önerileri yeniden dene" style={styles.small}>
          <Ionicons name="refresh" size={18} color={colors.textSecondary} />
        </Touchable>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.rowBetween}>
        <Touchable feedback="row" onPress={() => setCollapsed((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: !collapsed }} style={styles.headTitle}>
          <Ionicons name="bulb-outline" size={18} color={colors.brandAccent} />
          <Text style={styles.heading} {...textScale.dense}>
            Kimi arayalım? · {all.length}
          </Text>
          <Ionicons name={collapsed ? "chevron-down" : "chevron-up"} size={16} color={colors.textTertiary} />
        </Touchable>
        <Touchable feedback="icon" haptic="light" onPress={() => void query.refetch()} accessibilityRole="button" accessibilityLabel="Önerileri yenile" style={styles.small}>
          <Ionicons name="refresh" size={18} color={query.isFetching ? colors.textDisabled : colors.textSecondary} />
        </Touchable>
      </View>

      {collapsed ? null : all.length === 0 ? (
        <Text style={styles.muted} {...textScale.dense}>
          Şu an öneri yok.
        </Text>
      ) : (
        <>
          {types.length > 1 ? (
            <ChipGroup contentPadding={0}>
              <Chip label="Tümü" count={all.length} selected={type === ""} onPress={() => setType("")} />
              {types.map(([key, meta]) => (
                <Chip key={key} label={meta.label} tone={meta.tone} count={all.filter((i) => i.type === key).length} selected={type === key} onPress={() => setType(type === key ? "" : key)} />
              ))}
            </ChipGroup>
          ) : null}
          <FlatList
            horizontal
            data={items}
            keyExtractor={(i) => i.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.cards}
            ItemSeparatorComponent={() => <View style={{ width: space.sm }} />}
            renderItem={({ item }) => (
              <SuggestionCard
                item={item}
                canManage={canManage}
                busy={toCard.isPending || dismiss.isPending}
                onOpen={() => setOpen(item)}
                onCard={() => toCard.mutate(item)}
                onDismiss={() => dismiss.mutate(item)}
              />
            )}
          />
        </>
      )}

      <BottomSheet visible={open != null} onClose={() => setOpen(null)} title={open?.title} snap="full">
        {open ? (
          <SuggestionDetail
            item={open}
            canManage={canManage}
            busy={toCard.isPending || dismiss.isPending || pool.isPending}
            onCard={() => toCard.mutate(open)}
            onDismiss={() => dismiss.mutate(open)}
            onReach={(teamId, kind) => void reach(teamId, kind)}
            onPool={(teamId) => pool.mutate({ teamId, item: open })}
          />
        ) : null}
      </BottomSheet>
    </View>
  );
}

function SuggestionCard({
  item,
  canManage,
  busy,
  onOpen,
  onCard,
  onDismiss,
}: {
  item: SuggestionItem;
  canManage: boolean;
  busy: boolean;
  onOpen: () => void;
  onCard: () => void;
  onDismiss: () => void;
}) {
  const meta = SUGGESTION_TYPES[item.type] ?? { label: item.type, tone: "neutral" as Tone, icon: "ellipse-outline" as const };
  const tone = toneColors(meta.tone);
  const people = item.suggestions?.length ? item.suggestions : item.pool ?? [];
  const place = placeOf(item);
  return (
    <View style={[styles.card, { borderColor: withAlpha(tone.fg, 0.35) }]}>
      <Touchable feedback="row" onPress={onOpen} accessibilityRole="button" accessibilityLabel={`${meta.label}: ${item.title}. Ayrıntı`} style={styles.cardBody}>
        <View style={styles.rowBetween}>
          <Badge label={meta.label} tone={meta.tone} size="xs" icon={meta.icon} />
          <Touchable feedback="icon" disabled={busy || !canManage} onPress={onDismiss} accessibilityRole="button" accessibilityLabel={`${item.title}: gizle`} style={styles.small}>
            <Ionicons name="close" size={18} color={colors.textTertiary} />
          </Touchable>
        </View>
        <Text style={styles.cardTitle} numberOfLines={2} {...textScale.dense}>
          {item.title}
        </Text>
        {place ? (
          <Text style={styles.cardMeta} numberOfLines={2} {...textScale.dense}>
            {whenLabel(item.days_until)} · {item.venue_name} · {item.label}
          </Text>
        ) : null}
        {people.length ? (
          <Text style={styles.cardMeta} numberOfLines={1} {...textScale.dense}>
            {item.suggestions?.length ? "Aranabilir: " : ""}
            {people.slice(0, 3).map((p) => p.team_name).join(", ")}
            {people.length > 3 ? ` +${people.length - 3}` : ""}
          </Text>
        ) : null}
      </Touchable>
      {canManage ? (
        <Button label="Karta çevir" icon="add" size="md" variant="secondary" disabled={busy} onPress={onCard} fullWidth />
      ) : null}
    </View>
  );
}

function PersonRow({
  person,
  hasPlace,
  canManage,
  busy,
  onReach,
  onPool,
}: {
  person: SuggestionPerson;
  hasPlace: boolean;
  canManage: boolean;
  busy: boolean;
  onReach: (kind: "call" | "wa") => void;
  onPool: () => void;
}) {
  return (
    <View style={styles.person}>
      <View style={styles.rowBetween}>
        <Text style={styles.personName} numberOfLines={1} {...textScale.dense}>
          {person.team_name}
        </Text>
        {person.level ? <Badge label={LEVEL_LABELS[person.level] ?? "Olası"} tone={person.level === "high" ? "win" : person.level === "medium" ? "info" : "neutral"} size="xs" /> : null}
      </View>
      {person.reasons?.map((r) => (
        <Text key={r} style={styles.reason} {...textScale.dense}>
          · {r}
        </Text>
      ))}
      {person.warnings?.map((w) => (
        <Text key={w} style={[styles.reason, { color: colors.warn }]} {...textScale.dense}>
          ! {w}
        </Text>
      ))}
      <View style={styles.actions}>
        <Button label="Ara" icon="call" variant="secondary" size="md" onPress={() => onReach("call")} style={styles.act} />
        <Button label="WhatsApp" icon="logo-whatsapp" variant="secondary" size="md" onPress={() => onReach("wa")} style={styles.act} />
        {canManage && hasPlace ? <Button label="Saate ekle" icon="person-add" size="md" disabled={busy} onPress={onPool} style={styles.act} /> : null}
      </View>
    </View>
  );
}

function SuggestionDetail({
  item,
  canManage,
  busy,
  onCard,
  onDismiss,
  onReach,
  onPool,
}: {
  item: SuggestionItem;
  canManage: boolean;
  busy: boolean;
  onCard: () => void;
  onDismiss: () => void;
  onReach: (teamId: number, kind: "call" | "wa") => void;
  onPool: (teamId: number) => void;
}) {
  const meta = SUGGESTION_TYPES[item.type];
  const place = placeOf(item);
  const team = mainTeamOf(item);
  const people = item.suggestions?.length ? item.suggestions : item.pool ?? [];
  return (
    <View style={styles.detail}>
      <View style={styles.rowBetween}>
        {meta ? <Badge label={meta.label} tone={meta.tone} size="xs" icon={meta.icon} /> : <View />}
      </View>
      {item.subtitle ? (
        <Text style={styles.cardMeta} {...textScale.long}>
          {item.subtitle}
        </Text>
      ) : null}
      {place ? (
        <Text style={styles.cardMeta} {...textScale.dense}>
          {whenLabel(item.days_until)} · {item.venue_name} · {item.label}
        </Text>
      ) : null}
      {item.reasons?.map((r) => (
        <Text key={r} style={styles.reason} {...textScale.dense}>
          · {r}
        </Text>
      ))}
      {team && !item.suggestions?.length && !item.pool?.length ? (
        <View style={styles.actions}>
          <Button label="Ara" icon="call" variant="secondary" size="md" onPress={() => onReach(team, "call")} style={styles.act} />
          <Button label="WhatsApp" icon="logo-whatsapp" variant="secondary" size="md" onPress={() => onReach(team, "wa")} style={styles.act} />
          {item.type === "idle_team" && place && canManage ? <Button label="Saate ekle" icon="person-add" size="md" disabled={busy} onPress={() => onPool(team)} style={styles.act} /> : null}
        </View>
      ) : null}
      {people.map((p) => (
        <PersonRow
          key={p.team_id}
          person={p}
          hasPlace={Boolean(place) && Boolean(item.suggestions?.length)}
          canManage={canManage}
          busy={busy}
          onReach={(kind) => onReach(p.team_id, kind)}
          onPool={() => onPool(p.team_id)}
        />
      ))}
      {canManage ? (
        <View style={styles.actions}>
          <Button label="Gizle" variant="ghost" icon="close" disabled={busy} onPress={onDismiss} style={styles.act} />
          <Button label="Karta çevir" icon="add" disabled={busy} onPress={onCard} style={styles.act} />
        </View>
      ) : null}
    </View>
  );
}

const CARD_WIDTH = 276;

const styles = StyleSheet.create({
  wrap: { gap: space.sm, marginBottom: space.md },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  headTitle: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 44, flexShrink: 1 },
  heading: { ...type.label, color: colors.textPrimary },
  muted: { ...type.caption, color: colors.textTertiary },
  small: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  cards: { paddingRight: layout.screenPadding },
  card: {
    width: CARD_WIDTH,
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surface1,
    borderWidth: hairline,
  },
  cardBody: { gap: space.xs },
  cardTitle: { ...type.label, color: colors.textPrimary },
  cardMeta: { ...type.caption, color: colors.textSecondary },
  detail: { gap: space.md, paddingBottom: space.xl },
  person: { gap: space.xs, padding: space.md, borderRadius: radius.lg, backgroundColor: colors.surface2, borderWidth: hairline, borderColor: colors.border },
  personName: { ...type.label, color: colors.textPrimary, flex: 1 },
  reason: { ...type.caption, color: colors.textSecondary },
  actions: { flexDirection: "row", gap: space.sm, flexWrap: "wrap" },
  act: { flexGrow: 1, flexBasis: 96 },
});
