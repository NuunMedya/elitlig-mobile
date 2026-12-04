/**
 * SPONSORLAR → REKLAM ALANLARI · GOOGLE REKLAMLARI · İSTATİSTİKLER
 * (web: pages/management/sponsors/AdZonesAdmin.js).
 *
 *   AdZonesPanel  web sitesi ve uygulama reklam alanları: alan başına mod
 *                 (Sponsor → Google / Sponsor / Google / Kapalı), Google
 *                 reklam birimi, dönüş süresi, popup gecikmesi ve sıklığı.
 *   GooglePanel   AdSense yayıncı kimliği, otomatik reklamlar, kişiselleştirme,
 *                 AdMob uygulama kimlikleri.
 *   StatsPanel    sponsor başına gösterim / tıklama (7/30/90/365 gün), alan
 *                 kırılımı ve CSV paylaşımı.
 *
 * Ayar tek kayıttır (PUT ads-config) ve yalnız Türkiye geneli yetkili hesaplar
 * değiştirebilir; diğerleri salt okunur görür. Hata alt sayfada değil bu
 * panellerde satır içi gösterilir.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { ToggleField } from "@/components/admin";
import { shareCsv } from "@/components/admin/evaluations/shareCsv";
import { Badge, Button, Chip, ChipGroup, EmptyState, ErrorState, Input, SkeletonCard, Touchable, useToast } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import {
  AD_MODES,
  getAdsConfig,
  getSponsorStats,
  saveAdsConfig,
  type AdMode,
  type AdZoneConfig,
  type AdZoneDef,
  type AdsConfig,
  type GoogleAdsConfig,
  type Sponsor,
} from "@/lib/api/admin/broadcast";
import { toCsv } from "@/lib/api/admin/evaluations";
import { colors, hairline, layout, radius, space, textScale, type } from "@/theme";

const adsKey = ["admin", "sponsors", "ads-config"] as const;

function useAdsConfig(enabled: boolean) {
  return useQuery({ queryKey: adsKey, queryFn: getAdsConfig, enabled, staleTime: 15_000, retry: false });
}

function useSaveAds(done: string) {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (patch: Partial<AdsConfig>) => saveAdsConfig(patch),
    onSuccess: (r) => {
      qc.setQueryData(adsKey, (old: unknown) => (old ? { ...(old as object), config: r.config } : old));
      void qc.invalidateQueries({ queryKey: adsKey });
      toast.show({ message: done, tone: "success" });
    },
  });
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/* ═════════════════════════════ REKLAM ALANLARI ═════════════════════════════ */

function zoneStatus(zone: AdZoneDef, z: AdZoneConfig | undefined, liveCount: number, google?: GoogleAdsConfig): { tone: "neutral" | "win" | "warn" | "info"; text: string } {
  if (!z || z.mode === "off") return { tone: "neutral", text: "Kapalı" };
  const googleReady =
    Boolean(zone.google) && Boolean(google?.enabled) && (zone.surface === "web" ? Boolean(google?.publisherId && z.googleSlot) : Boolean(z.admobAndroid || z.admobIos));
  if (z.mode === "google") return googleReady ? { tone: "info", text: "Google reklamı" } : { tone: "warn", text: "Google birimi eksik — boş" };
  if (liveCount) return { tone: "win", text: `${liveCount} sponsor yayında` };
  if (z.mode === "auto" && googleReady) return { tone: "info", text: "Sponsor yok → Google" };
  return { tone: "neutral", text: "Sponsor yok — gizli" };
}

export function AdZonesPanel({ enabled, zones, sponsors }: { enabled: boolean; zones: AdZoneDef[]; sponsors: Sponsor[] }) {
  const ads = useAdsConfig(enabled);
  const save = useSaveAds("Reklam alanları kaydedildi. Sitede en geç birkaç dakika içinde görünür.");
  const [draft, setDraft] = useState<Record<string, AdZoneConfig> | null>(null);
  const [surface, setSurface] = useState<"web" | "app">("web");
  const [error, setError] = useState("");

  const config = ads.data?.config;
  const editable = Boolean(ads.data?.editable);
  useEffect(() => {
    if (config) setDraft(config.zones);
  }, [config]);
  const dirty = Boolean(draft && config && !sameJson(draft, config.zones));

  if (ads.isLoading) return <PanelSkeleton />;
  if (ads.isError || !draft || !config) return <ErrorState error={ads.error} onRetry={ads.refetch} />;
  if (!zones.length) return <EmptyState variant="inline" icon="grid-outline" title="Reklam alanı kataloğu alınamadı" body="Sponsor kataloğu yüklenemedi; ekranı yenileyin." />;

  const liveFor = (key: string) => sponsors.filter((s) => s.live && s.placements.includes(key)).length;
  const shown = zones.filter((z) => z.surface === surface);

  const submit = async () => {
    setError("");
    try {
      await save.mutateAsync({ zones: draft });
    } catch (e) {
      setError(errorText(e, "Reklam alanları kaydedilemedi."));
    }
  };

  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={styles.intro} {...textScale.long}>
          Her alanın ne göstereceğini seçin. Sponsor → Google: alana atanmış aktif sponsor varsa o, yoksa Google reklamı. Sponsorları alanlara sponsor düzenleyicisindeki "Nerelerde görünecek?" bölümünden atarsınız.
        </Text>
        {!config.google?.enabled ? <Note tone="warn" text="Google reklamları kapalı: tüm alanlar yalnızca sponsor gösterir. Açmak için Google reklamları sekmesine gidin." /> : null}
        {!editable ? <Note tone="warn" text={`Salt okunur: ${ads.data?.readOnlyReason || "Reklam ayarlarını yalnızca Türkiye geneli yetkili hesaplar değiştirebilir."}`} /> : null}

        <ChipGroup contentPadding={0}>
          <Chip label="Web sitesi" icon="desktop-outline" selected={surface === "web"} onPress={() => setSurface("web")} />
          <Chip label="Mobil uygulama" icon="phone-portrait-outline" selected={surface === "app"} onPress={() => setSurface("app")} />
        </ChipGroup>

        {shown.map((zone) => (
          <ZoneCard
            key={zone.key}
            zone={zone}
            value={draft[zone.key]}
            live={liveFor(zone.key)}
            google={config.google}
            editable={editable}
            onChange={(next) => setDraft((prev) => ({ ...(prev ?? {}), [zone.key]: next }))}
          />
        ))}
      </ScrollView>
      {editable ? (
        <View style={styles.bar}>
          {error ? (
            <Text style={styles.error} {...textScale.dense}>
              {error}
            </Text>
          ) : (
            <Text style={styles.muted} {...textScale.dense}>
              {dirty ? "Kaydedilmemiş değişiklikler var." : "Tüm değişiklikler kayıtlı."}
            </Text>
          )}
          <View style={styles.barButtons}>
            <Button label="Geri al" variant="ghost" size="md" disabled={!dirty || save.isPending} onPress={() => setDraft(config.zones)} style={styles.barButton} />
            <Button label="Alanları kaydet" size="md" icon="checkmark" loading={save.isPending} disabled={!dirty} onPress={() => void submit()} style={styles.barButton} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

function ZoneCard({
  zone,
  value,
  live,
  google,
  editable,
  onChange,
}: {
  zone: AdZoneDef;
  value?: AdZoneConfig;
  live: number;
  google?: GoogleAdsConfig;
  editable: boolean;
  onChange: (next: AdZoneConfig) => void;
}) {
  const z: AdZoneConfig = value ?? { mode: "sponsor" };
  const status = zoneStatus(zone, z, live, google);
  // Google karşılığı olmayan alanda (popup, logo şeridi) "sponsor öncelikli" = "yalnız sponsor".
  const modes: { key: AdMode; short: string }[] = zone.google ? AD_MODES : [{ key: "sponsor", short: "Açık" }, { key: "off", short: "Kapalı" }];
  const current: AdMode = !zone.google && z.mode === "auto" ? "sponsor" : z.mode;
  const set = (key: keyof AdZoneConfig, v: string | AdMode) => onChange({ ...z, [key]: v });
  const googleOn = Boolean(zone.google) && z.mode !== "off" && z.mode !== "sponsor";

  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <View style={styles.flex}>
          <Text style={styles.cardTitle} {...textScale.dense}>
            {zone.label}
          </Text>
          <Text style={styles.muted} {...textScale.dense}>
            {zone.where}
          </Text>
        </View>
        <Badge label={status.text} tone={status.tone} size="xs" />
      </View>
      <Text style={styles.muted} {...textScale.dense}>
        {zone.size} · {zone.google ? `${zone.surface === "web" ? "AdSense" : "AdMob"} destekli` : "Yalnızca sponsor"}
      </Text>

      <ChipGroup contentPadding={0}>
        {modes.map((m) => (
          <Chip key={m.key} label={m.short} selected={current === m.key} disabled={!editable} onPress={() => set("mode", m.key)} />
        ))}
      </ChipGroup>

      {googleOn && zone.surface === "web" ? (
        <Input label="AdSense reklam birimi (data-ad-slot)" value={z.googleSlot || ""} onChangeText={(v) => set("googleSlot", v)} placeholder="ör. 1234567890" keyboardType="number-pad" maxLength={20} editable={editable} />
      ) : null}
      {googleOn && zone.surface === "app" ? (
        <>
          <Input label="AdMob Android birimi" value={z.admobAndroid || ""} onChangeText={(v) => set("admobAndroid", v)} placeholder="ca-app-pub-…/…" autoCapitalize="none" maxLength={80} editable={editable} />
          <Input label="AdMob iOS birimi" value={z.admobIos || ""} onChangeText={(v) => set("admobIos", v)} placeholder="ca-app-pub-…/…" autoCapitalize="none" maxLength={80} editable={editable} />
        </>
      ) : null}
      {z.mode !== "off" && zone.kind !== "popup" && zone.kind !== "logos" ? (
        <Input label="Sponsor dönüş süresi (sn)" value={String(z.rotateSeconds ?? 9)} onChangeText={(v) => set("rotateSeconds", v.replace(/\D/g, ""))} keyboardType="number-pad" hint="4 – 120 sn" editable={editable} />
      ) : null}
      {z.mode !== "off" && zone.kind === "popup" ? (
        <>
          <Input label="Açılış gecikmesi (sn)" value={String(z.delaySeconds ?? 4)} onChangeText={(v) => set("delaySeconds", v.replace(/\D/g, ""))} keyboardType="number-pad" hint="0 – 60 sn" editable={editable} />
          <Input label="Aynı kişiye en sık (saat)" value={String(z.frequencyHours ?? 12)} onChangeText={(v) => set("frequencyHours", v.replace(/\D/g, ""))} keyboardType="number-pad" hint="0 = her ziyarette. Birden çok popup sponsoru sırayla gösterilir." editable={editable} />
        </>
      ) : null}
    </View>
  );
}

/* ═══════════════════════════════ GOOGLE REKLAMLARI ═══════════════════════════════ */

export function GooglePanel({ enabled }: { enabled: boolean }) {
  const ads = useAdsConfig(enabled);
  const save = useSaveAds("Google reklam ayarları kaydedildi.");
  const [form, setForm] = useState<GoogleAdsConfig | null>(null);
  const [error, setError] = useState("");
  const config = ads.data?.config;
  const editable = Boolean(ads.data?.editable);
  useEffect(() => {
    if (config) setForm(config.google);
  }, [config]);

  if (ads.isLoading) return <PanelSkeleton />;
  if (ads.isError || !form || !config) return <ErrorState error={ads.error} onRetry={ads.refetch} />;
  const dirty = !sameJson(form, config.google);
  const set = <K extends keyof GoogleAdsConfig>(key: K, value: GoogleAdsConfig[K]) => setForm((f) => (f ? { ...f, [key]: value } : f));

  const submit = async () => {
    setError("");
    try {
      await save.mutateAsync({ google: form });
    } catch (e) {
      setError(errorText(e, "Google ayarları kaydedilemedi."));
    }
  };

  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {!editable ? <Note tone="warn" text={`Salt okunur: ${ads.data?.readOnlyReason || "Reklam ayarlarını yalnızca Türkiye geneli yetkili hesaplar değiştirebilir."}`} /> : null}
        <ToggleField label={form.enabled ? "Google reklamları açık" : "Google reklamları kapalı"} value={form.enabled} onChange={(v) => set("enabled", v)} disabled={!editable} hint="Kapalıyken Google'a hiçbir istek gitmez; tüm alanlar yalnızca sponsor gösterir." />

        <Text style={styles.section} {...textScale.dense}>
          WEB SİTESİ — GOOGLE ADSENSE
        </Text>
        <Input label="AdSense yayıncı kimliği" value={form.publisherId || ""} onChangeText={(v) => set("publisherId", v)} placeholder="ca-pub-1234567890123456" autoCapitalize="none" maxLength={40} hint='AdSense → Hesap → Hesap bilgileri → "Yayıncı kimliği".' editable={editable} />
        <ToggleField label="Otomatik reklamlar" value={form.autoAds} onChange={(v) => set("autoAds", v)} disabled={!editable} hint="Google, alanlarınıza ek olarak sayfada uygun yerleri kendi seçer." />
        <ToggleField label="Kişiselleştirilmemiş reklam" value={form.nonPersonalized} onChange={(v) => set("nonPersonalized", v)} disabled={!editable} hint="Çerez izni toplamıyorsanız KVKK/GDPR için önerilir (gelir biraz düşebilir)." />
        <Note
          tone="info"
          text="Kurulum: AdSense'te siteyi ekleyip onaylatın, yayıncı kimliğini girip Google'ı açın (ads.txt kendiliğinden güncellenir). Her alan için AdSense'te reklam birimi oluşturup data-ad-slot numarasını Reklam alanları sekmesinde ilgili alana yazın; alan modunu Google ya da Sponsor → Google yapın."
        />

        <Text style={styles.section} {...textScale.dense}>
          MOBİL UYGULAMA — GOOGLE ADMOB
        </Text>
        <Input label="AdMob Android uygulama kimliği" value={form.admobAndroidAppId || ""} onChangeText={(v) => set("admobAndroidAppId", v)} placeholder="ca-app-pub-1234567890123456~1234567890" autoCapitalize="none" maxLength={80} editable={editable} />
        <Input label="AdMob iOS uygulama kimliği" value={form.admobIosAppId || ""} onChangeText={(v) => set("admobIosAppId", v)} placeholder="ca-app-pub-1234567890123456~1234567890" autoCapitalize="none" maxLength={80} editable={editable} />
        <Note tone="info" text="Uygulama kimlikleri mağaza sürümüne derleme sırasında gömülür; buradaki değerler kayıt içindir. Reklam birimleri (banner, geçiş reklamı) Reklam alanları → Mobil uygulama sekmesinden güncellendiğinde uygulama yeniden yayınlanmadan değişir." />
      </ScrollView>
      {editable ? (
        <View style={styles.bar}>
          {error ? (
            <Text style={styles.error} {...textScale.dense}>
              {error}
            </Text>
          ) : (
            <Text style={styles.muted} {...textScale.dense}>
              {dirty ? "Kaydedilmemiş değişiklikler var." : "Tüm değişiklikler kayıtlı."}
            </Text>
          )}
          <View style={styles.barButtons}>
            <Button label="Geri al" variant="ghost" size="md" disabled={!dirty || save.isPending} onPress={() => setForm(config.google)} style={styles.barButton} />
            <Button label="Kaydet" size="md" icon="checkmark" loading={save.isPending} disabled={!dirty} onPress={() => void submit()} style={styles.barButton} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

/* ═══════════════════════════════ İSTATİSTİKLER ═══════════════════════════════ */

const pct = (clicks: number, views: number) => (views ? `%${((clicks / views) * 100).toLocaleString("tr-TR", { maximumFractionDigits: 2 })}` : "—");
const num = (n: number) => Number(n || 0).toLocaleString("tr-TR");

export function StatsPanel({ enabled, sponsors, zones }: { enabled: boolean; sponsors: Sponsor[]; zones: AdZoneDef[] }) {
  const [days, setDays] = useState(30);
  const [open, setOpen] = useState<number | null>(null);
  const query = useQuery({ queryKey: ["admin", "sponsors", "stats", days], queryFn: () => getSponsorStats(days), enabled, staleTime: 30_000, retry: false });

  const zoneLabel = (key: string) => {
    const z = zones.find((item) => item.key === key);
    return z ? `${z.surface === "app" ? "Uygulama" : "Web"} · ${z.label}` : key;
  };
  const rows = useMemo(() => {
    const stats = query.data?.sponsors ?? {};
    return sponsors
      .map((s) => ({ sponsor: s, ...(stats[String(s.id)] ?? { views: 0, clicks: 0, zones: {} as Record<string, { views: number; clicks: number }> }) }))
      .sort((a, b) => b.views - a.views || a.sponsor.name.localeCompare(b.sponsor.name, "tr"));
  }, [query.data, sponsors]);
  const total = rows.reduce((acc, r) => ({ views: acc.views + r.views, clicks: acc.clicks + r.clicks }), { views: 0, clicks: 0 });

  const exportCsv = () => {
    const lines: (string | number)[][] = [];
    rows.forEach((r) =>
      Object.entries(r.zones).forEach(([zone, z]) => lines.push([r.sponsor.name, zoneLabel(zone), z.views, z.clicks, pct(z.clicks, z.views)])),
    );
    void shareCsv(`sponsor-raporu-${query.data?.from || ""}-${query.data?.to || ""}.csv`, toCsv(["Sponsor", "Alan", "Gösterim", "Tıklama", "Tıklama oranı"], lines));
  };

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.rowBetween}>
        <ChipGroup contentPadding={0}>
          {[7, 30, 90, 365].map((d) => (
            <Chip key={d} label={`Son ${d} gün`} selected={days === d} onPress={() => setDays(d)} />
          ))}
        </ChipGroup>
      </View>
      <Button label="Dışa aktar" icon="share-outline" variant="secondary" size="md" disabled={!total.views && !total.clicks} onPress={exportCsv} />
      <Text style={styles.muted} {...textScale.long}>
        Web sitesi ve uygulamadaki sponsor görsellerinin gösterim (ekranda en az yarısı görünür) ve tıklama sayıları. Canlı yayın grafikleri dahil değildir; Google reklamlarının raporu AdSense / AdMob panelindedir.
      </Text>
      {query.isLoading ? (
        <PanelSkeleton />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={query.refetch} variant="inline" />
      ) : (
        <>
          <View style={styles.tiles}>
            <Tile label="Gösterim" value={num(total.views)} />
            <Tile label="Tıklama" value={num(total.clicks)} />
            <Tile label="Oran" value={pct(total.clicks, total.views)} />
          </View>
          {rows.length === 0 ? <EmptyState variant="inline" icon="bar-chart-outline" title="Sponsor yok" body="Henüz sponsor eklenmedi." /> : null}
          {rows.map((r) => {
            const hasZones = Object.keys(r.zones).length > 0;
            const expanded = open === r.sponsor.id;
            return (
              <View key={r.sponsor.id} style={[styles.card, !r.views ? styles.zero : null]}>
                <Touchable feedback="row" disabled={!hasZones} onPress={() => setOpen(expanded ? null : r.sponsor.id)} accessibilityRole="button" accessibilityState={{ expanded }} accessibilityLabel={`${r.sponsor.name}, ${num(r.views)} gösterim`} style={styles.statRow}>
                  <View style={styles.flex}>
                    <Text style={styles.cardTitle} numberOfLines={1} {...textScale.dense}>
                      {r.sponsor.name}
                      {!r.sponsor.live ? " · pasif" : ""}
                    </Text>
                    <Text style={styles.muted} {...textScale.dense}>
                      {num(r.views)} gösterim · {num(r.clicks)} tıklama · {pct(r.clicks, r.views)}
                    </Text>
                  </View>
                  {hasZones ? <Text style={styles.link} {...textScale.dense}>{expanded ? "Gizle" : "Alanlar"}</Text> : null}
                </Touchable>
                {expanded
                  ? Object.entries(r.zones).map(([zone, z]) => (
                      <View key={zone} style={styles.subRow}>
                        <Text style={styles.subLabel} numberOfLines={1} {...textScale.dense}>
                          {zoneLabel(zone)}
                        </Text>
                        <Text style={styles.muted} {...textScale.dense}>
                          {num(z.views)} · {num(z.clicks)} · {pct(z.clicks, z.views)}
                        </Text>
                      </View>
                    ))
                  : null}
              </View>
            );
          })}
        </>
      )}
    </ScrollView>
  );
}

/* ───────────────────────────── ortak parçalar ───────────────────────────── */

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileValue} {...textScale.dense}>
        {value}
      </Text>
      <Text style={styles.muted} {...textScale.dense}>
        {label}
      </Text>
    </View>
  );
}

function Note({ tone, text }: { tone: "warn" | "info"; text: string }) {
  return (
    <View style={[styles.note, tone === "warn" ? styles.noteWarn : null]}>
      <Text style={styles.noteText} {...textScale.long}>
        {text}
      </Text>
    </View>
  );
}

function PanelSkeleton() {
  return (
    <View style={styles.scroll}>
      <SkeletonCard lines={3} />
      <SkeletonCard lines={3} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { padding: layout.screenPadding, gap: space.md, paddingBottom: space.giant * 2 },
  intro: { ...type.caption, color: colors.textSecondary },
  muted: { ...type.caption, color: colors.textTertiary },
  error: { ...type.caption, color: colors.danger },
  section: { ...type.labelSm, color: colors.textTertiary, marginTop: space.md },
  link: { ...type.labelSm, color: colors.brandAccent },
  card: { gap: space.sm, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  zero: { opacity: 0.65 },
  cardHead: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  cardTitle: { ...type.label, color: colors.textPrimary },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  tiles: { flexDirection: "row", gap: space.sm },
  tile: { flex: 1, alignItems: "center", gap: space.xxs, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  tileValue: { ...type.h3, color: colors.textPrimary },
  statRow: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 44 },
  subRow: { flexDirection: "row", justifyContent: "space-between", gap: space.sm, paddingTop: space.xs, borderTopWidth: hairline, borderTopColor: colors.border },
  subLabel: { ...type.caption, color: colors.textSecondary, flex: 1 },
  note: { padding: space.md, borderRadius: radius.lg, backgroundColor: colors.surface2, borderWidth: hairline, borderColor: colors.border },
  noteWarn: { borderColor: colors.warn },
  noteText: { ...type.caption, color: colors.textSecondary },
  bar: { gap: space.sm, padding: space.md, borderTopWidth: hairline, borderTopColor: colors.border, backgroundColor: colors.surface1 },
  barButtons: { flexDirection: "row", gap: space.sm },
  barButton: { flex: 1 },
});
