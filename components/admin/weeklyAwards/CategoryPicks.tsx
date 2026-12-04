/**
 * Hafta düzenleyicide TEK KATEGORİ kutusu — web: weeklyAwards/CategoryCard.js.
 *
 * Kutunun başında kategori adı, türü ve "1/3 seçildi" sayacı; altında
 * seçimler ve o haftanın maç verisinden gelen öneri çipleri (tek dokunuşla
 * eklenir). Türüne göre ekleme:
 *   oyuncu     → aramalı oyuncu seçici (saha dizilişinde mevki çipleri + sıra)
 *   takım      → takım seçici
 *   teknik dir.→ ad soyad + takım (öneriler o haftanın en iyi takımları)
 *   hakem      → personel listesindeki hakemler ya da elle ad
 *   serbest    → başlık, kısa metin, görsel ve bağlantı (ör. gol videosu)
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { SelectField } from "@/components/admin";
import { Avatar, Button, Chip, ChipGroup, Input, TeamLogo, Touchable } from "@/components/ui";
import {
  entryFilled,
  entryFromSuggestion,
  KIND_LABELS,
  lineupFormation,
  newKey,
  POS_GROUPS,
  GROUP_ORDER,
  type AwardCategory,
  type PickEntry,
  type StaffOption,
  type Suggestion,
} from "@/lib/api/admin/weeklyAwards";
import { iconOf } from "@/lib/api/weeklyAwards";
import { mediaUrl } from "@/lib/format";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

const NOUN: Record<string, string> = { PLAYER: "oyuncu", TEAM: "takım", STAFF: "kişi", REFEREE: "hakem", FREE: "içerik" };

export function pickSummary(c: AwardCategory) {
  if (c.display === "LINEUP") return `${c.pick_count} kişilik diziliş`;
  return c.pick_count > 1 ? `${c.pick_count} ${NOUN[c.kind]}` : `1 ${NOUN[c.kind]}`;
}

export function CategoryPicks({
  category: c,
  entries,
  onChange,
  suggestions,
  staff,
  editable,
  onPickPlayer,
  onPickTeam,
}: {
  category: AwardCategory;
  entries: PickEntry[];
  onChange: (next: PickEntry[]) => void;
  suggestions: Suggestion[];
  staff: StaffOption[];
  editable: boolean;
  /** Oyuncu seçiciyi aç (seçilen oyuncu `add` ile eklenir). */
  onPickPlayer: (add: (e: PickEntry) => void, exclude: number[]) => void;
  onPickTeam: (add: (e: PickEntry) => void) => void;
}) {
  const lineup = c.display === "LINEUP";
  const filled = entries.filter((e) => entryFilled(e, c.kind)).length;
  const full = entries.length >= c.pick_count;
  const [extraOpen, setExtraOpen] = useState<Record<string, boolean>>({});

  const pickedPlayers = new Set(entries.map((e) => Number(e.player_id)).filter(Boolean));
  const pickedTeams = new Set(entries.map((e) => Number(e.team_id)).filter(Boolean));
  const pickedStaff = new Set(entries.map((e) => Number(e.staff_id)).filter(Boolean));
  const fresh = suggestions.filter((s) => {
    if (c.kind === "PLAYER") return s.player_id && !pickedPlayers.has(Number(s.player_id));
    if (c.kind === "REFEREE") return s.staff_id && !pickedStaff.has(Number(s.staff_id));
    if (c.kind === "TEAM") return s.team_id && !pickedTeams.has(Number(s.team_id));
    return true;
  });

  const sortLineup = (list: PickEntry[]) =>
    lineup ? [...list].sort((a, b) => GROUP_ORDER.indexOf(a.group || "MIDFIELDER") - GROUP_ORDER.indexOf(b.group || "MIDFIELDER")) : list;
  const add = (e: PickEntry) => {
    if (entries.length >= c.pick_count) return;
    onChange(sortLineup([...entries, e]));
  };
  const patch = (key: string, p: Partial<PickEntry>) => onChange(entries.map((e) => (e.key === key ? { ...e, ...p } : e)));
  const remove = (key: string) => onChange(entries.filter((e) => e.key !== key));
  const move = (i: number, d: number) => {
    const t = i + d;
    if (t < 0 || t >= entries.length) return;
    const next = [...entries];
    [next[i], next[t]] = [next[t], next[i]];
    onChange(next);
  };
  const fillLineup = () => {
    const next = [...entries];
    for (const s of fresh) {
      if (next.length >= c.pick_count) break;
      next.push(entryFromSuggestion(s, c));
    }
    onChange(sortLineup(next));
  };

  const staffOptions = staff.filter((s) => !pickedStaff.has(Number(s.staffId)));

  return (
    <View style={[styles.card, filled > 0 ? styles.cardOn : null]} accessibilityLabel={`${c.name}: ${filled} / ${c.pick_count} seçildi`}>
      <View style={styles.head}>
        <View style={[styles.icon, filled > 0 ? styles.iconOn : null]}>
          <Ionicons name={iconOf(c.icon)} size={16} color={filled > 0 ? colors.onDark : colors.textTertiary} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.title} numberOfLines={2} {...textScale.dense}>
            {c.name}
            {c.is_required ? <Text style={styles.req}> · zorunlu</Text> : null}
            {!c.is_active ? <Text style={styles.muted}> · pasif</Text> : null}
          </Text>
          <Text style={styles.sub} numberOfLines={1} {...textScale.dense}>
            {KIND_LABELS[c.kind].split(" (")[0]} · {pickSummary(c)}
            {lineup && entries.length ? ` · Diziliş ${lineupFormation(entries)}` : ""}
          </Text>
        </View>
        <View style={[styles.count, full ? styles.countFull : null]}>
          <Text style={[styles.countText, full ? styles.countTextFull : null]} {...textScale.badge}>
            {filled}/{c.pick_count}
          </Text>
        </View>
      </View>

      {entries.map((e, i) => {
        const name = e.view?.name || e.person_name || e.title || "";
        const label = name || NOUN[c.kind];
        const showExtra = extraOpen[e.key] || Boolean(e.note || e.link_url);
        return (
          <View key={e.key} style={styles.entry}>
            <View style={styles.entryRow}>
              {lineup ? (
                <View style={styles.order}>
                  <Touchable onPress={() => move(i, -1)} disabled={i === 0 || !editable} accessibilityRole="button" accessibilityLabel={`${label}: yukarı taşı`} hitSlop={6}>
                    <Ionicons name="chevron-up" size={16} color={i === 0 ? colors.textDisabled : colors.textSecondary} />
                  </Touchable>
                  <Touchable onPress={() => move(i, 1)} disabled={i === entries.length - 1 || !editable} accessibilityRole="button" accessibilityLabel={`${label}: aşağı taşı`} hitSlop={6}>
                    <Ionicons name="chevron-down" size={16} color={i === entries.length - 1 ? colors.textDisabled : colors.textSecondary} />
                  </Touchable>
                </View>
              ) : null}
              {c.kind === "TEAM" ? (
                <TeamLogo name={name || "?"} logo={mediaUrl(e.view?.img)} size={36} />
              ) : c.kind === "PLAYER" || c.kind === "STAFF" ? (
                <Avatar name={name || "?"} image={mediaUrl(e.view?.img || e.image_url)} size={36} />
              ) : (
                <View style={styles.ph}>
                  <Ionicons name={c.kind === "REFEREE" ? "megaphone-outline" : "document-text-outline"} size={16} color={colors.textTertiary} />
                </View>
              )}
              <View style={styles.flex}>
                {c.kind === "PLAYER" || c.kind === "TEAM" || (c.kind === "REFEREE" && e.staff_id) ? (
                  <>
                    <Text style={styles.name} numberOfLines={1} {...textScale.dense}>
                      {name || "—"}
                    </Text>
                    {e.view?.sub ? (
                      <Text style={styles.sub} numberOfLines={1} {...textScale.dense}>
                        {e.view.sub}
                      </Text>
                    ) : null}
                  </>
                ) : (
                  <Text style={styles.sub} {...textScale.dense}>
                    {c.kind === "STAFF" ? (e.view?.sub ? `Takımı: ${e.view.sub}` : "Adını yazın") : c.kind === "REFEREE" ? "Hakemin adını yazın" : "Başlık, metin ya da görsel"}
                  </Text>
                )}
              </View>
              {editable ? (
                <Touchable onPress={() => remove(e.key)} accessibilityRole="button" accessibilityLabel={`${label}: ${c.name} seçimini kaldır`} hitSlop={8}>
                  <Ionicons name="close-circle-outline" size={22} color={colors.danger} />
                </Touchable>
              ) : null}
            </View>

            {lineup ? (
              <ChipGroup scrollable contentPadding={0}>
                {POS_GROUPS.map((g) => (
                  <Chip key={g.value} size="sm" label={g.label} selected={(e.group || "MIDFIELDER") === g.value} disabled={!editable} onPress={() => onChange(sortLineup(entries.map((x) => (x.key === e.key ? { ...x, group: g.value } : x))))} />
                ))}
              </ChipGroup>
            ) : null}

            {c.kind === "STAFF" ? (
              <>
                <Input label="Ad soyad" value={e.person_name ?? ""} onChangeText={(t) => patch(e.key, { person_name: t, view: { ...e.view, name: t } })} editable={editable} placeholder="Ör. Hakan Yılmaz" />
                <Input label="Fotoğraf bağlantısı (isteğe bağlı)" value={e.image_url ?? ""} onChangeText={(t) => patch(e.key, { image_url: t })} editable={editable} autoCapitalize="none" keyboardType="url" />
                {editable ? (
                  <Button
                    label={e.team_id ? `Takım: ${e.view?.sub || `#${e.team_id}`} · değiştir` : "Takımını seç"}
                    icon="shield-outline"
                    size="sm"
                    variant="ghost"
                    onPress={() => onPickTeam((t) => patch(e.key, { team_id: t.team_id, view: { ...e.view, sub: t.view.name } }))}
                  />
                ) : null}
              </>
            ) : null}
            {c.kind === "REFEREE" && !e.staff_id ? (
              <Input label="Hakemin adı" value={e.person_name ?? ""} onChangeText={(t) => patch(e.key, { person_name: t, view: { name: t, sub: "Hakem" } })} editable={editable} />
            ) : null}
            {c.kind === "FREE" ? (
              <>
                <Input label="Başlık" value={e.title ?? ""} onChangeText={(t) => patch(e.key, { title: t })} editable={editable} placeholder="Ör. Haftanın golü: 35 metreden vole" />
                <Input label="Kısa metin" value={e.text ?? ""} onChangeText={(t) => patch(e.key, { text: t })} editable={editable} multiline />
                <Input label="Görsel bağlantısı" value={e.image_url ?? ""} onChangeText={(t) => patch(e.key, { image_url: t })} editable={editable} autoCapitalize="none" keyboardType="url" />
                <Input label="Bağlantı (ör. video)" value={e.link_url ?? ""} onChangeText={(t) => patch(e.key, { link_url: t })} editable={editable} autoCapitalize="none" keyboardType="url" />
              </>
            ) : null}

            {c.kind !== "FREE" && !lineup ? (
              showExtra ? (
                <>
                  <Input label="Kısa not (sitede görünür)" value={e.note ?? ""} onChangeText={(t) => patch(e.key, { note: t })} editable={editable} placeholder="Ör. 3 gol, 1 asist" />
                  <Input label="Bağlantı (ör. gol videosu)" value={e.link_url ?? ""} onChangeText={(t) => patch(e.key, { link_url: t })} editable={editable} autoCapitalize="none" keyboardType="url" />
                </>
              ) : editable ? (
                <Touchable onPress={() => setExtraOpen((p) => ({ ...p, [e.key]: true }))} accessibilityRole="button" accessibilityLabel={`${label} için not ya da bağlantı ekle`}>
                  <Text style={styles.link} {...textScale.dense}>
                    + Not / bağlantı ekle
                  </Text>
                </Touchable>
              ) : null
            ) : null}
          </View>
        );
      })}

      {editable && !full ? (
        <View style={styles.add}>
          {fresh.length ? (
            <View style={styles.suggest}>
              <Text style={styles.over} {...textScale.badge}>
                BU HAFTANIN VERİSİNDEN ÖNERİLER
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.suggestList} keyboardShouldPersistTaps="handled">
                {fresh.slice(0, lineup ? 8 : 5).map((s) => (
                  <Touchable
                    key={`${s.kind}-${s.player_id ?? s.team_id ?? s.staff_id}`}
                    style={styles.chip}
                    feedback="row"
                    onPress={() => add(entryFromSuggestion(s, c))}
                    accessibilityRole="button"
                    accessibilityLabel={`${s.name}, ${s.reason}. ${c.name} olarak ekle`}
                  >
                    {s.kind === "TEAM" || c.kind === "STAFF" ? <TeamLogo name={s.name} logo={mediaUrl(s.logo)} size={26} /> : <Avatar name={s.name} image={mediaUrl(s.img)} size={26} />}
                    <View>
                      <Text style={styles.chipName} numberOfLines={1} {...textScale.dense}>
                        {s.name}
                      </Text>
                      <Text style={styles.chipReason} numberOfLines={1} {...textScale.dense}>
                        {s.reason}
                      </Text>
                    </View>
                  </Touchable>
                ))}
              </ScrollView>
            </View>
          ) : null}
          <View style={styles.addRow}>
            {lineup && fresh.length ? <Button label="Boş yerleri önerilerle doldur" icon="sparkles-outline" size="sm" variant="ghost" onPress={fillLineup} /> : null}
            {c.kind === "PLAYER" ? (
              <Button
                label={c.pick_count > 1 ? `Oyuncu ara (${entries.length}/${c.pick_count})` : "Oyuncu ara"}
                icon="search"
                size="sm"
                variant="secondary"
                onPress={() => onPickPlayer(add, [...pickedPlayers])}
              />
            ) : null}
            {c.kind === "TEAM" ? <Button label="Takım ara" icon="search" size="sm" variant="secondary" onPress={() => onPickTeam(add)} /> : null}
            {c.kind === "STAFF" ? <Button label="Kişi ekle" icon="add" size="sm" variant="secondary" onPress={() => add({ key: newKey(), person_name: "", view: { name: "" } })} /> : null}
            {c.kind === "REFEREE" ? <Button label="Elle yaz" icon="create-outline" size="sm" variant="ghost" onPress={() => add({ key: newKey(), person_name: "", view: { name: "", sub: "Hakem" } })} /> : null}
            {c.kind === "FREE" ? <Button label="İçerik ekle" icon="add" size="sm" variant="secondary" onPress={() => add({ key: newKey(), title: "", text: "", view: {} })} /> : null}
          </View>
          {c.kind === "REFEREE" && staffOptions.length ? (
            <SelectField<number>
              label="Personel listesinden hakem"
              value={null}
              options={staffOptions.map((s) => ({ value: s.staffId, label: s.name }))}
              placeholder="Hakem seç"
              onChange={(v) => {
                const s = staffOptions.find((o) => o.staffId === v);
                if (s) add({ key: newKey(), staff_id: s.staffId, person_name: s.name, view: { name: s.name, sub: "Hakem" } });
              }}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 2 },
  card: {
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surface1,
    borderWidth: hairline,
    borderColor: colors.border,
  },
  cardOn: { borderColor: colors.brandBorder },
  head: { flexDirection: "row", alignItems: "center", gap: space.sm },
  icon: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface3,
  },
  iconOn: { backgroundColor: colors.brand },
  title: { ...type.h4, color: colors.textPrimary },
  req: { ...type.caption, color: colors.warn },
  muted: { ...type.caption, color: colors.textTertiary },
  sub: { ...type.caption, color: colors.textTertiary },
  count: { paddingHorizontal: space.sm, paddingVertical: space.xxs, borderRadius: radius.pill, backgroundColor: colors.surface3 },
  countFull: { backgroundColor: colors.brandDim },
  countText: { ...type.numSmStrong, color: colors.textSecondary },
  countTextFull: { color: colors.brandAccent },
  entry: { gap: space.sm, paddingTop: space.sm, borderTopWidth: hairline, borderTopColor: colors.separator },
  entryRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  order: { gap: 2 },
  ph: { width: 36, height: 36, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface3 },
  name: { ...type.h4, color: colors.textPrimary },
  link: { ...type.caption, color: colors.brandAccent },
  add: { gap: space.sm },
  addRow: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  suggest: { gap: space.xs },
  over: { ...type.overline, color: colors.textTertiary },
  suggestList: { gap: space.sm },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.xs,
    paddingHorizontal: space.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surface2,
    borderWidth: hairline,
    borderColor: colors.border,
    maxWidth: 230,
  },
  chipName: { ...type.label, color: colors.textPrimary },
  chipReason: { ...type.caption, color: colors.textTertiary },
});
