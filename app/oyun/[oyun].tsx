/**
 * SONSUZ / BİLGİ OYUNU ANA SAYFASI — /oyun/<oyun> (sözleşme §6)
 *
 * Slalom, Top Sektir, Gol Düellosu, Kim Bu?, Kim Kazandı? ve Günün Testi'nin
 * evi, bölümlü oyunlarla aynı dilde (v3): renkli HUD kapsülleri, oyuna özel
 * kahraman sahnesi (ArenaScene: sokakta top süren futbolcu, meydanda top
 * sektiren futbolcu, TV stüdyosu, takvim sahnesi) ve oyun renginde başlık
 * kurdelesi; solda günlük ödüller rafı, sağda Sıralama · Diğer; OYNA'nın
 * üstünde iki bilgi kartı (Rekor · Bugünkü yıldız) ve tek odak yeşil OYNA.
 * OYNA asıl oyun ekranını açar; canı biten oyuncuya can penceresi açılır
 * (her tur 1 can, sözleşme §4). Günün Testi'nin canı yoktur.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { useWindowDimensions } from "react-native";

import { type ArenaStat } from "@/components/gamehome/ArenaScene";
import { Showcase } from "@/components/game3d/HomeParts";
import { GameHome } from "@/components/gamehome/GameHome";
import { fmtShort } from "@/components/gamehome/GameHomeKit";
import { getMyArenaSummary } from "@/lib/api/arena";
import { scoreGame } from "@/lib/game/gameCatalog";
import { cityKeys, getCity } from "@/lib/puzzle/api";
import { useGameSave } from "@/lib/puzzle/saves";
import { useAuth } from "@/providers/AuthProvider";

/** Bilgi + arcade oyunlarının günlük şehir yıldızı tavanı (sunucu ARENA_STARS_PER_DAY). */
const ARENA_DAILY_CAP = 30;

export default function ScoreGameHome() {
  const router = useRouter();
  const auth = useAuth();
  const signedIn = Boolean(auth.user);
  const params = useLocalSearchParams<{ oyun?: string }>();
  const def = scoreGame(params.oyun);

  const summary = useQuery({ queryKey: ["arena", "me", "summary"], queryFn: getMyArenaSummary, enabled: signedIn, staleTime: 60_000, retry: false });
  const city = useQuery({ queryKey: cityKeys.me(), queryFn: getCity, enabled: signedIn, staleTime: 60_000, retry: false }).data?.city;
  const bests = useGameSave("bests");
  const { width, height } = useWindowDimensions();

  // Günün Testi: bugün oynandı mı (app/gunun.tsx ile aynı UTC gün anahtarı).
  const [today, setToday] = useState<{ correct: number } | null>(null);
  const [insets, setInsets] = useState({ top: 100, bottom: 150, side: 80 });
  const onInsets = useCallback((top: number, bottom: number, side: number) => {
    setInsets((cur) => (Math.abs(cur.top - top) < 2 && Math.abs(cur.bottom - bottom) < 2 && cur.side === side ? cur : { top, bottom, side }));
  }, []);
  useFocusEffect(
    useCallback(() => {
      if (def?.key !== "gunun") return;
      const day = new Date().toISOString().slice(0, 10);
      void AsyncStorage.getItem(`elitlig.gunun.${day}.v1`)
        .then((raw) => {
          const v = raw ? (JSON.parse(raw) as { correct?: number }) : null;
          setToday(v && Number.isFinite(Number(v.correct)) ? { correct: Number(v.correct) } : null);
        })
        .catch(() => setToday(null));
    }, [def?.key]),
  );

  if (!def) return <Redirect href="/(tabs)/oyunlar" />;

  const device = (bests.data as Record<string, number> | undefined)?.[def.key] ?? null;
  const server = summary.data?.games?.[def.key]?.best ?? null;
  const best = device == null ? server : server == null ? device : Math.max(device, server);
  const gameStars = city?.stars.arena_by_game?.[def.key] ?? null;
  const daily = def.kind === "daily";
  const stats = ([
    daily
      ? { kind: "daily", label: "Bugünkü test", value: today ? `${today.correct}/10` : "–/10" }
      : { kind: "best", label: "Rekor", value: best != null ? fmtShort(best) : "–" },
    !daily && signedIn && city
      ? { kind: "stars", label: "Bugünkü yıldız", value: `${fmtShort(Math.min(city.stars.arena_today ?? 0, ARENA_DAILY_CAP))}/${ARENA_DAILY_CAP}` }
      : gameStars != null
        ? { kind: "stars", label: "Toplam yıldız", value: fmtShort(gameStars) }
        : null,
  ] as (ArenaStat | null)[]).filter((x): x is ArenaStat => x != null);

  return (
    <GameHome
      title={def.title}
      livesGame={def.lives}
      game={def.key}
      onInsets={onInsets}
      center={
        <Showcase
          game={def.key}
          title={def.title}
          tagline={def.tagline}
          stats={stats.map((x) => ({ art: x.kind === "best" ? "trophy" : x.kind === "stars" ? "star" : "hourglass", label: x.label, value: x.value }))}
          size={Math.round(Math.max(110, Math.min(width - insets.side * 2 - 8, 220, height - insets.top - insets.bottom - 190)))}
        />
      }
      play={{
        title: daily && today ? "Sonucun" : "Oyna",
        sub: daily ? (today ? "Yarın yeni test" : "Bugünün 10 sorusu hazır") : best != null ? "Rekorunu geç" : "İlk rekorunu kur",
        onPress: () => router.push(def.route),
        accessibilityLabel: `${def.title} oyna${best != null ? `, rekorun ${best}` : ""}`,
      }}
      rules={def.rules}
      starLine={daily ? "Doğru sayına göre en çok 5 yıldız (günde bir)." : `Rekor yıldızı: rekorunu geçince yeni eşiklerin yıldızı; rekor kırılmayan iyi turda küçük katılım yıldızı (günde sınırlı).`}
      onBoard={() => router.push({ pathname: "/siralama", params: { game: def.key } })}
    />
  );
}
