/**
 * KADRO KURUCU — sekiz oyuncuyu mevkilerine göre sahaya diz, paylaşılabilir görsel üret.
 *
 * WEB: /kadro (pages/KadroBuilder.js). Uygulamadaki `/kadro` rotası eski Lig Yolu
 * oyununa yönlenir (app/kadro.tsx) ve DEĞİŞMEDİ; bu araç `/kadro-kurucu`dadır.
 * Site adresi elitlig.com/kadro uygulamada buraya çevrilir (lib/webPaths.ts).
 *
 * AKIŞ: takım seç (başlık ve amblem kendiliğinden gelir) → sekiz yuvaya dokunup
 * oyuncu ve mevki seç → "Görseli oluştur" paylaşım stüdyosunu açar (boy, stil,
 * Kaydet/Paylaş: diğer görsellerle aynı yol, components/share/ShareStudio).
 *
 * Veri: oyuncu araması `GET /api/players?search=`; takım seçiliyse takımın
 * oyuncuları öne çıkar. Listede olmayan oyuncu elle yazılabilir (web ile aynı).
 * Giriş gerekmez; hiçbir şey sunucuya kaydedilmez.
 */

import { useQuery } from "@tanstack/react-query";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ShareStudio } from "@/components/share/ShareStudio";
import { kadroTemplates } from "@/components/share/templates/kadro";
import {
  Avatar,
  BottomSheet,
  Button,
  Chip,
  ChipGroup,
  EmptyState,
  ErrorState,
  Input,
  ListRow,
  ScreenHeader,
  SectionHeader,
  SkeletonListRow,
  TeamLogo,
  useHeaderScroll,
} from "@/components/ui";
import { getPlayersByCity, searchPlayers } from "@/lib/api/players";
import { getTeams } from "@/lib/api/teams";
import { mediaUrl } from "@/lib/format";
import {
  KADRO_POSITIONS,
  KADRO_SIZE,
  autoTitle,
  defaultEntries,
  positionLabel,
  type KadroEntry,
} from "@/lib/kadro/layout";
import type { ApiPlayer, ApiTeam } from "@/lib/types";
import { frame, colors, hairline, layout, radius, space, type, displayName } from "@/theme";

type PickRow = { id: number | null; name: string; team: string; image: string | null };

const norm = (text = "") =>
  text
    .toLocaleLowerCase("tr-TR")
    .replace(/ç/g, "c")
    .replace(/ğ/g, "g")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ş/g, "s")
    .replace(/ü/g, "u");

export default function KadroKurucuScreen() {
  const { scrollY, scrollProps } = useHeaderScroll();

  const [entries, setEntries] = useState<KadroEntry[]>(defaultEntries);
  const [team, setTeam] = useState<ApiTeam | null>(null);
  const [title, setTitle] = useState(autoTitle(null));
  const [manualTitle, setManualTitle] = useState(false);
  const [teamSheet, setTeamSheet] = useState(false);
  const [teamSearch, setTeamSearch] = useState("");
  const [slot, setSlot] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [studio, setStudio] = useState(false);

  useEffect(() => {
    if (!manualTitle) setTitle(autoTitle(team?.team_name));
  }, [team, manualTitle]);

  useEffect(() => {
    const id = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(id);
  }, [search]);

  const teamsQuery = useQuery({ queryKey: ["teams", "all"] as const, queryFn: getTeams, staleTime: 10 * 60_000 });
  const teams = useMemo(() => {
    const list = teamsQuery.data ?? [];
    const q = norm(teamSearch.trim());
    return (q ? list.filter((t) => norm(t.team_name).includes(q)) : list).slice(0, 40);
  }, [teamsQuery.data, teamSearch]);

  const rosterQuery = useQuery({
    queryKey: ["players", "by-city", team?.city ?? ""] as const,
    queryFn: () => getPlayersByCity(team?.city ?? ""),
    enabled: slot != null && Boolean(team?.city),
    staleTime: 10 * 60_000,
  });
  const searchQuery = useQuery({
    queryKey: ["players", "search", debounced] as const,
    queryFn: () => searchPlayers(debounced, 30),
    enabled: slot != null && debounced.length >= 2,
    staleTime: 60_000,
  });

  const rows = useMemo<PickRow[]>(() => {
    const toRow = (p: ApiPlayer & { team_name?: string | null }): PickRow => ({
      id: p.id,
      name: p.player_name,
      team: p.team_name ?? (p.team_id != null && p.team_id === team?.id ? team?.team_name ?? "" : ""),
      image: p.player_img ?? null,
    });
    if (debounced.length >= 2) return (searchQuery.data ?? []).map(toRow);
    return (rosterQuery.data ?? [])
      .filter((p) => p.team_id === team?.id)
      .map(toRow)
      .sort((a, b) => a.name.localeCompare(b.name, "tr-TR"));
  }, [debounced, searchQuery.data, rosterQuery.data, team]);

  const patch = useCallback(
    (index: number, next: Partial<KadroEntry>) => setEntries((list) => list.map((e, i) => (i === index ? { ...e, ...next } : e))),
    []
  );

  const closePicker = useCallback(() => {
    setSlot(null);
    setSearch("");
    setDebounced("");
  }, []);

  const pick = useCallback(
    (row: PickRow) => {
      if (slot == null) return;
      patch(slot, { name: row.name, team: row.team || team?.team_name || "", image: row.image, playerId: row.id });
      closePicker();
    },
    [slot, patch, team, closePicker]
  );

  const clearSlot = useCallback(() => {
    if (slot == null) return;
    patch(slot, { name: "", team: "", image: null, playerId: null });
    closePicker();
  }, [slot, patch, closePicker]);

  const filled = entries.filter((e) => e.name.trim()).length;
  const slotEntry = slot != null ? entries[slot] : null;

  const templates = useMemo(
    () =>
      kadroTemplates({
        title: title.trim() || autoTitle(team?.team_name),
        teamName: team?.team_name ?? null,
        teamLogo: team?.logo ?? null,
        entries,
      }),
    [title, team, entries]
  );

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScreenHeader title="Kadro kurucu" overline="PAYLAŞILABİLİR DİZİLİŞ" subtitle={`${filled}/${KADRO_SIZE} oyuncu`} back scrollY={scrollY} />

      <ScrollView {...scrollProps} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Text style={styles.lead}>Takımını seç, sekiz oyuncuyu mevkilerine diz; görseli paylaş. Aynı mevkiden birden çok oyuncu sahada otomatik açılır.</Text>

        <View>
          <SectionHeader title="Takım ve başlık" inset="flush" />
          <View style={styles.stack}>
            <ListRow
              title={displayName(team?.team_name ?? "Takım seç")}
              subtitle={team ? "Başlık ve amblem takımdan gelir" : "İsteğe bağlı"}
              leading={team ? <TeamLogo name={team.team_name} logo={mediaUrl(team.logo)} size={32} /> : { icon: "shield-outline" }}
              onPress={() => setTeamSheet(true)}
              position="single"
            />
            <Input
              label="Görsel başlığı"
              value={title}
              onChangeText={(v) => {
                setTitle(v);
                setManualTitle(true);
              }}
              maxLength={48}
              autoCapitalize="characters"
            />
            {manualTitle ? <Button label="Başlığı takımdan al" variant="ghost" size="sm" onPress={() => setManualTitle(false)} /> : null}
          </View>
        </View>

        <View>
          <SectionHeader title="Oyuncular" meta={`${filled}/${KADRO_SIZE}`} inset="flush" />
          <View style={styles.card}>
            {entries.map((entry, index) => (
              <ListRow
                key={entry.slot}
                title={entry.name || "Oyuncu seç"}
                subtitle={[positionLabel(entry.position), entry.team].filter(Boolean).join(" · ")}
                leading={<Avatar name={entry.name || "?"} image={mediaUrl(entry.image)} size={36} />}
                onPress={() => setSlot(index)}
                position={index === 0 ? "first" : index === entries.length - 1 ? "last" : "middle"}
              />
            ))}
          </View>
        </View>
      </ScrollView>

      <View style={styles.bar}>
        <Button
          label="Görseli oluştur"
          icon="image-outline"
          fullWidth
          disabled={filled === 0}
          onPress={() => setStudio(true)}
          accessibilityHint={filled === 0 ? "Önce en az bir oyuncu seç" : undefined}
        />
      </View>

      {/* Takım seçici */}
      <BottomSheet visible={teamSheet} onClose={() => setTeamSheet(false)} title="Takım seç" snap="full">
        <View style={styles.sheetBody}>
          <Input variant="search" placeholder="Takım ara" value={teamSearch} onChangeText={setTeamSearch} autoCorrect={false} />
          {team ? (
            <ListRow
              title="Takımı kaldır"
              leading={{ icon: "close-circle-outline" }}
              onPress={() => {
                setTeam(null);
                setTeamSheet(false);
              }}
              position="single"
            />
          ) : null}
          {teamsQuery.isLoading ? (
            <SkeletonListRow count={6} />
          ) : teamsQuery.isError ? (
            <ErrorState error={teamsQuery.error} onRetry={teamsQuery.refetch} variant="banner" />
          ) : teams.length === 0 ? (
            <EmptyState icon="shield-outline" title="Takım bulunamadı" body="Başka bir ad dene." variant="inline" />
          ) : (
            teams.map((t, index) => (
              <ListRow
                key={t.id}
                title={displayName(t.team_name)}
                subtitle={t.city}
                leading={<TeamLogo name={t.team_name} logo={mediaUrl(t.logo)} size={32} />}
                onPress={() => {
                  setTeam(t);
                  setTeamSheet(false);
                }}
                highlighted={t.id === team?.id}
                position={teams.length === 1 ? "single" : index === 0 ? "first" : index === teams.length - 1 ? "last" : "middle"}
              />
            ))
          )}
        </View>
      </BottomSheet>

      {/* Oyuncu ve mevki seçici */}
      <BottomSheet visible={slot != null} onClose={closePicker} title={`${(slot ?? 0) + 1}. oyuncu`} snap="full">
        <View style={styles.sheetBody}>
          <Text style={styles.label}>MEVKİ</Text>
          <ChipGroup contentPadding={0}>
            {KADRO_POSITIONS.map((p) => (
              <Chip
                key={p.value}
                label={p.label}
                selected={slotEntry?.position === p.value}
                onPress={() => slot != null && patch(slot, { position: p.value })}
              />
            ))}
          </ChipGroup>

          <Text style={styles.label}>OYUNCU</Text>
          <Input variant="search" placeholder="Oyuncu ara (en az 2 harf)" value={search} onChangeText={setSearch} autoCorrect={false} />

          {debounced.length >= 2 ? (
            <ListRow
              title={`"${debounced}" adını kullan`}
              subtitle="Listede yoksa elle yaz"
              leading={{ icon: "create-outline" }}
              onPress={() => pick({ id: null, name: debounced, team: team?.team_name ?? "", image: null })}
              position="single"
            />
          ) : null}

          {(debounced.length >= 2 && searchQuery.isLoading) || (debounced.length < 2 && team?.city && rosterQuery.isLoading) ? (
            <SkeletonListRow count={4} />
          ) : searchQuery.isError && debounced.length >= 2 ? (
            <ErrorState error={searchQuery.error} onRetry={searchQuery.refetch} variant="banner" />
          ) : rows.length === 0 ? (
            <EmptyState
              icon="people-outline"
              title={debounced.length >= 2 ? "Oyuncu bulunamadı" : team ? "Takım oyuncusu yok" : "Oyuncu ara"}
              body={debounced.length >= 2 ? "Adı elle yazabilir ya da başka bir yazım deneyebilirsin." : "Bir ad yaz ya da önce takım seç; takımın oyuncuları burada listelenir."}
              variant="inline"
            />
          ) : (
            rows.slice(0, 60).map((row, index, list) => (
              <ListRow
                key={`${row.id ?? row.name}-${index}`}
                title={row.name}
                subtitle={row.team || undefined}
                leading={<Avatar name={row.name} image={mediaUrl(row.image)} size={36} />}
                onPress={() => pick(row)}
                highlighted={row.id != null && row.id === slotEntry?.playerId}
                position={list.length === 1 ? "single" : index === 0 ? "first" : index === list.length - 1 ? "last" : "middle"}
              />
            ))
          )}

          {slotEntry?.name ? <Button label="Yuvayı boşalt" variant="danger" icon="trash-outline" onPress={clearSlot} fullWidth /> : null}
        </View>
      </BottomSheet>

      <ShareStudio
        visible={studio}
        onClose={() => setStudio(false)}
        title="Kadro görseli"
        subtitle={team?.team_name ?? null}
        templates={templates}
        fileParts={["kadro", team?.team_name ?? "dizilis"]}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { ...frame.page, padding: layout.screenPadding, gap: layout.sectionGap, paddingBottom: space.xxl },
  lead: { ...type.bodySm, color: colors.textSecondary },
  card: {
    backgroundColor: colors.surface1,
    borderRadius: radius.xl,
    borderWidth: hairline,
    borderColor: colors.border,
    overflow: "hidden",
  },
  stack: { gap: space.sm },
  bar: {
    padding: layout.screenPadding,
    backgroundColor: colors.surface1,
    borderTopWidth: hairline,
    borderTopColor: colors.border,
  },
  sheetBody: { gap: space.md, paddingBottom: space.lg },
  label: { ...type.overline, color: colors.textTertiary },
});
