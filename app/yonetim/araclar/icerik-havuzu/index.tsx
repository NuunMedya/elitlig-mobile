/**
 * İÇERİK HAVUZU — telefonda sosyal medya görseli (Araçlar → İçerik havuzu).
 *
 * Alt çubuk: Bugün · Tasarla · Toplu · Kayıtlar (?sekme=). Maç, tablo ve hafta
 * görselleri telefonun kendi çizimiyle (components/share), diğer türler,
 * projeler ve hazır içerikler uygulama içi stüdyoda (studyo.tsx) hazırlanır.
 */

import { useLocalSearchParams } from "expo-router";
import React, { useEffect, useState } from "react";

import { AdminScreen } from "@/components/admin";
import { BatchTab } from "@/components/admin/contentPool/BatchTab";
import { LibraryTab } from "@/components/admin/contentPool/LibraryTab";
import type { PoolJob } from "@/components/admin/contentPool/poolJobs";
import { PoolShareHost } from "@/components/admin/contentPool/PoolShareHost";
import { TodayTab, useSuggestions } from "@/components/admin/contentPool/TodayTab";
import { TypesTab } from "@/components/admin/contentPool/TypesTab";
import { ToolTabs, type ToolTabItem } from "@/components/admin/tools/ToolApp";

type Tab = "bugun" | "tasarla" | "toplu" | "kayitlar";
/** Eski ekranın sekme adları da kabul edilir. */
const ALIASES: Record<string, Tab> = { bugun: "bugun", tasarla: "tasarla", toplu: "toplu", kayitlar: "kayitlar", projeler: "kayitlar", klasorler: "kayitlar" };

export default function ContentPoolScreen() {
  const params = useLocalSearchParams<{ sekme?: string }>();
  const [tab, setTab] = useState<Tab>("bugun");
  const [job, setJob] = useState<PoolJob | null>(null);
  const today = useSuggestions();

  useEffect(() => {
    const next = ALIASES[String(params.sekme ?? "")];
    if (next) setTab(next);
  }, [params.sekme]);

  const tabs: ToolTabItem<Tab>[] = [
    { key: "bugun", label: "Bugün", icon: "today-outline", count: today.waiting || undefined },
    { key: "tasarla", label: "Tasarla", icon: "color-palette-outline" },
    { key: "toplu", label: "Toplu", icon: "albums-outline" },
    { key: "kayitlar", label: "Kayıtlar", icon: "folder-outline" },
  ];

  return (
    <AdminScreen
      app="icerik-havuzu"
      title="İçerik havuzu"
      permission={["content.pool"]}
      appTabs={<ToolTabs app="icerik-havuzu" items={tabs} value={tab} onChange={setTab} />}
      scroll={tab === "bugun"}
      onRefresh={tab === "bugun" ? today.refetch : undefined}
      refreshing={today.window.isRefetching}
    >
      {tab === "bugun" ? <TodayTab state={today} onOpen={setJob} onBatch={() => setTab("toplu")} /> : null}
      {tab === "tasarla" ? <TypesTab onOpen={setJob} /> : null}
      {tab === "toplu" ? <BatchTab /> : null}
      {tab === "kayitlar" ? <LibraryTab initialSection={params.sekme === "klasorler" ? "klasorler" : "projeler"} /> : null}
      <PoolShareHost key={job ? JSON.stringify(job) : "none"} job={job} onClose={() => setJob(null)} />
    </AdminScreen>
  );
}
