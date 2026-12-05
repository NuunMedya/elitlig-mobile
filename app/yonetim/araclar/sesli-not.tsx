/**
 * Araçlar → SESLİ HIZLI NOT (Not Defteri'nin bir parçası).
 *
 * WhatsApp'tan gelen maç talebini araba sürerken bile tek sesli komutla
 * kaydetmek için: "Hey Siri, maç talebi" → söylenen metin uygulama AÇILMADAN
 * Not Defteri'nin "Maç talepleri" defterine düşer, Siri "Kaydedildi" der.
 *
 * Ekran Not Defteri diliyle çizilir: koyu durum sahnesi (anahtar etkin mi,
 * kaç not geldi, son not ne zaman), numaralı kurulum adımları ve kopyalanabilir
 * kod kutuları. Anahtar kişiseldir ve yalnız not ekleyebilir; düz hâli yalnız
 * üretildiği an görünür (sunucu özetini saklar). Sunucu: lib/api/admin/quickCapture.ts.
 *
 * Not Defteri'nden: Menü → "Sesli hızlı not (Siri)" ve başlıktaki mikrofon.
 * Buradan: "Maç talepleri defterini aç" (?defter=) ve "Not Defteri'ne dön".
 */
import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { AdminScreen, confirmAction } from "@/components/admin";
import { CountNumber } from "@/components/admin/tools/charts/CountText";
import { STAGE_TONE } from "@/components/admin/tools/ToolKit";
import { Aurora, Button, Reveal, Skeleton, Touchable, useToast } from "@/components/ui";
import {
  QUICK_CAPTURE_URL,
  createQuickCaptureKey,
  getQuickCaptureStatus,
  revokeQuickCaptureKey,
  testQuickCapture,
} from "@/lib/api/admin/quickCapture";
import { errorText } from "@/lib/admin/errors";
import { TOOL_APPS } from "@/lib/admin/toolApps";
import { colors, hairline, radius, space, textScale, type, upperTR } from "@/theme";

const APP = TOOL_APPS["not-defteri"];
const STATUS_KEY = ["quick-capture", "status"] as const;

const dateText = (iso?: string | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleString("tr-TR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
};

export default function QuickCaptureScreen() {
  const toast = useToast();
  const router = useRouter();
  const queryClient = useQueryClient();
  const status = useQuery({ queryKey: STATUS_KEY, queryFn: getQuickCaptureStatus });
  /** Düz anahtar yalnız bu oturumda, üretildiği an bilinir. */
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState<"create" | "revoke" | "test" | null>(null);

  const copy = async (value: string, what: string) => {
    await Clipboard.setStringAsync(value);
    toast.show({ message: `${what} panoya kopyalandı.`, tone: "success" });
  };

  const create = async () => {
    if (status.data?.active) {
      const ok = await confirmAction({
        title: "Yeni anahtar üretilsin mi?",
        message: "Eski anahtar hemen geçersiz olur; kestirmedeki anahtarı yenisiyle değiştirmen gerekir.",
        confirmLabel: "Yeni anahtar üret",
      });
      if (!ok) return;
    }
    setBusy("create");
    try {
      const result = await createQuickCaptureKey();
      setKey(result.key);
      queryClient.setQueryData(STATUS_KEY, result);
    } catch (error) {
      toast.show({ message: errorText(error), tone: "danger" });
    } finally {
      setBusy(null);
    }
  };

  const revoke = async () => {
    const ok = await confirmAction({
      title: "Anahtar iptal edilsin mi?",
      message: "Kestirme bir daha not kaydedemez. İstediğin zaman yeni anahtar üretebilirsin.",
      confirmLabel: "İptal et",
      destructive: true,
    });
    if (!ok) return;
    setBusy("revoke");
    try {
      queryClient.setQueryData(STATUS_KEY, await revokeQuickCaptureKey());
      setKey(null);
    } catch (error) {
      toast.show({ message: errorText(error), tone: "danger" });
    } finally {
      setBusy(null);
    }
  };

  const test = async () => {
    if (!key) return;
    setBusy("test");
    try {
      const message = await testQuickCapture(key, "Deneme: sesli hızlı not çalışıyor");
      toast.show({ message, tone: "success" });
      void queryClient.invalidateQueries({ queryKey: STATUS_KEY });
    } catch (error) {
      toast.show({ message: errorText(error), tone: "danger" });
    } finally {
      setBusy(null);
    }
  };

  const data = status.data;
  const active = Boolean(data?.active || key);
  const lastUsed = dateText(data?.last_used_at);
  const uses = data?.use_count ?? 0;

  return (
    <AdminScreen app="not-defteri" title="Sesli hızlı not" subtitle="Siri ile maç talebi kaydet" onRefresh={() => void status.refetch()} refreshing={status.isRefetching}>
      <Reveal index={0}>
        <View style={styles.stage}>
          <LinearGradient colors={colors.gradientAdminStage} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
          <Aurora variant="stage" />
          <Text style={styles.overline} numberOfLines={1} {...textScale.badge}>
            {upperTR("Siri kestirmesi")}
          </Text>
          <View style={styles.head}>
            <View style={[styles.mic, { backgroundColor: active ? STAGE_TONE.win : colors.inkPill }]}>
              <Ionicons name="mic" size={34} color={active ? colors.inkBlock : colors.onDarkMuted} />
            </View>
            <View style={styles.flex}>
              {status.isLoading ? (
                <Skeleton height={26} />
              ) : (
                <Text style={styles.headline} numberOfLines={2} {...textScale.dense}>
                  {active ? "Anahtarın etkin" : "Kurulum bekliyor"}
                </Text>
              )}
              <Text style={styles.caption} numberOfLines={3} {...textScale.dense}>
                {active ? (lastUsed ? `Son not: ${lastUsed}` : "Henüz sesli not gelmedi.") : "“Hey Siri, maç talebi” demeden önce anahtarı üret ve kestirmeyi kur."}
              </Text>
            </View>
          </View>
          <View style={styles.stats}>
            <View style={styles.stat}>
              <CountNumber value={uses} style={styles.statValue} />
              <Text style={styles.statLabel} {...textScale.badge}>
                {upperTR("Sesli not")}
              </Text>
            </View>
            <View style={[styles.stat, styles.statDivided]}>
              <Text style={[styles.statValue, { color: active ? STAGE_TONE.win : STAGE_TONE.warn }]} {...textScale.badge}>
                {active ? "Hazır" : "Yok"}
              </Text>
              <Text style={styles.statLabel} {...textScale.badge}>
                {upperTR("Anahtar")}
              </Text>
            </View>
            <View style={[styles.stat, styles.statDivided]}>
              <Text style={styles.statValue} {...textScale.badge}>
                7
              </Text>
              <Text style={styles.statLabel} {...textScale.badge}>
                {upperTR("Kurulum adımı")}
              </Text>
            </View>
          </View>
        </View>
      </Reveal>

      <Reveal index={1}>
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <View style={styles.cardIcon}>
              <Ionicons name="chatbubble-ellipses-outline" size={20} color={APP.accent} />
            </View>
            <Text style={styles.cardTitle} {...textScale.dense}>
              Nasıl çalışır?
            </Text>
          </View>
          <Text style={styles.body} {...textScale.long}>
            “Hey Siri, maç talebi” de, talebi söyle. Not uygulama açılmadan Not Defteri’nin <Text style={styles.strong}>Maç talepleri</Text> defterine düşer, Siri “Kaydedildi” der. Telefon kilitliyken ve CarPlay’de de çalışır.
          </Text>
          <View style={styles.linkRow}>
            <Button label="Maç talepleri defterini aç" icon="folder-open-outline" variant="secondary" size="sm" onPress={() => router.push({ pathname: "/yonetim/araclar/not-defteri", params: { defter: "Maç talepleri" } })} />
            <Button label="Not Defteri" icon="document-text-outline" variant="ghost" size="sm" onPress={() => router.push("/yonetim/araclar/not-defteri")} />
          </View>
        </View>
      </Reveal>

      <Reveal index={2}>
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <View style={styles.cardIcon}>
              <Ionicons name="key-outline" size={20} color={APP.accent} />
            </View>
            <Text style={styles.cardTitle} {...textScale.dense}>
              1 · Hızlı not anahtarı
            </Text>
          </View>
          {status.isLoading ? (
            <Skeleton height={48} />
          ) : key ? (
            <>
              <Text style={styles.body} {...textScale.long}>
                Anahtarın hazır. Bunu yalnız şimdi görebilirsin: kopyala ve 2. adımda kestirmeye yapıştır.
              </Text>
              <CodeBox text={`Bearer ${key}`} onCopy={() => void copy(`Bearer ${key}`, "Anahtar")} label="Anahtarı kopyala" />
              <Button label="Dene: deneme notu gönder" icon="paper-plane-outline" variant="secondary" onPress={() => void test()} loading={busy === "test"} fullWidth />
            </>
          ) : data?.active ? (
            <Text style={styles.body} {...textScale.long}>
              Anahtarın etkin ({data.hint}).{lastUsed ? ` Son not: ${lastUsed}, toplam ${uses}.` : " Henüz not gelmedi."} Anahtarı kaybettiysen ya da yeni bir telefona kuracaksan yeni anahtar üret.
            </Text>
          ) : (
            <Text style={styles.body} {...textScale.long}>
              Henüz anahtarın yok. Anahtar yalnız senin Not Defteri’ne not ekleyebilir; başka hiçbir şeye erişemez.
            </Text>
          )}
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button
                label={active ? "Yeni anahtar üret" : "Anahtar oluştur"}
                icon="key-outline"
                onPress={() => void create()}
                loading={busy === "create"}
                variant={active ? "secondary" : "primary"}
                fullWidth
              />
            </View>
            {data?.active ? <Button label="İptal et" variant="danger" onPress={() => void revoke()} loading={busy === "revoke"} /> : null}
          </View>
        </View>
      </Reveal>

      <Reveal index={3}>
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <View style={styles.cardIcon}>
              <Ionicons name="git-branch-outline" size={20} color={APP.accent} />
            </View>
            <Text style={styles.cardTitle} {...textScale.dense}>
              2 · Kestirmeyi kur (bir kez)
            </Text>
          </View>
          <Step n={1} text="Kestirmeler uygulamasını aç, sağ üstte + ile yeni kestirme oluştur." />
          <Step n={2} text="“Metni Dikte Et” eylemini ekle. Dil: Türkçe. Dinlemeyi durdur: Duraklamadan sonra." />
          <Step n={3} text="“URL’nin İçeriğini Al” eylemini ekle ve URL olarak şunu yapıştır:" />
          <CodeBox text={QUICK_CAPTURE_URL} onCopy={() => void copy(QUICK_CAPTURE_URL, "Adres")} label="Adresi kopyala" />
          <Step n={4} text="Aynı eylemde ok işaretine dokun: Yöntem POST. Başlıklar → Yeni başlık: ad Authorization, değer 1. adımda kopyaladığın “Bearer elq_…”." />
          <Step n={5} text="İstek Gövdesi: JSON. Yeni alan → Metin: anahtar text, değer olarak “Dikte Edilen Metin” değişkenini seç." />
          <Step n={6} text="“Sonucu Göster” eylemini ekle (girdi: URL’nin İçeriği). Siri bunu sesli okur." />
          <Step n={7} text="Kestirmenin adını “Maç talebi” yap. Artık “Hey Siri, maç talebi” demen yeterli." />
        </View>
      </Reveal>

      <Reveal index={4}>
        <View style={styles.tip}>
          <Ionicons name="bulb-outline" size={20} color={APP.accent} />
          <View style={styles.flex}>
            <Text style={styles.cardTitle} {...textScale.dense}>
              İpucu
            </Text>
            <Text style={styles.body} {...textScale.long}>
              Takım adını, günü, saati, sahayı ve arayanın adını tek seferde söyle: “Kartallar FK cumartesi akşam sekizde Batıkent sahasında maç istiyor, kaptan Mehmet.” İlk cümle notun başlığı olur.
            </Text>
          </View>
        </View>
      </Reveal>
    </AdminScreen>
  );
}

function CodeBox({ text, onCopy, label }: { text: string; onCopy: () => void; label: string }) {
  return (
    <Touchable feedback="card" haptic="light" onPress={onCopy} style={styles.codeBox} accessibilityRole="button" accessibilityLabel={label}>
      <Text style={styles.code} selectable {...textScale.dense}>
        {text}
      </Text>
      <Ionicons name="copy-outline" size={20} color={APP.accent} />
    </Touchable>
  );
}

function Step({ n, text }: { n: number; text: string }) {
  return (
    <View style={styles.step}>
      <View style={styles.stepNo}>
        <Text style={styles.stepNoText} {...textScale.badge}>
          {n}
        </Text>
      </View>
      <Text style={[styles.body, styles.flex]} {...textScale.long}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: space.xs },
  stage: { borderRadius: radius.xxl, overflow: "hidden", backgroundColor: colors.adminBar, padding: space.lg, gap: space.md, borderWidth: hairline, borderColor: colors.inkTileBorder },
  overline: { ...type.overline, color: colors.onDarkMuted },
  head: { flexDirection: "row", alignItems: "center", gap: space.lg },
  mic: { width: 72, height: 72, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  headline: { ...type.h1, color: colors.onDark },
  caption: { ...type.bodySm, color: colors.onDarkMuted },
  stats: { flexDirection: "row", borderRadius: radius.lg, backgroundColor: colors.inkTile, borderWidth: hairline, borderColor: colors.inkTileBorder },
  stat: { flex: 1, alignItems: "center", gap: space.xxs, paddingVertical: space.md, paddingHorizontal: space.xs },
  statDivided: { borderLeftWidth: hairline, borderLeftColor: colors.inkTileBorder },
  statValue: { ...type.metricSm, color: colors.onDark },
  statLabel: { ...type.micro, color: colors.onDarkMuted },
  card: { gap: space.md, padding: space.lg, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  cardHead: { flexDirection: "row", alignItems: "center", gap: space.md },
  cardIcon: { width: 36, height: 36, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: APP.accentSoft },
  cardTitle: { ...type.h3, color: colors.textPrimary },
  body: { ...type.body, color: colors.textPrimary },
  strong: { fontFamily: type.label.fontFamily },
  linkRow: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  codeBox: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 52, padding: space.md, borderRadius: radius.lg, borderWidth: hairline, borderColor: colors.border, backgroundColor: APP.accentSoft },
  code: { ...type.bodySm, flex: 1, color: colors.textPrimary, fontFamily: "Courier" },
  step: { flexDirection: "row", gap: space.md, alignItems: "flex-start" },
  stepNo: { width: 26, height: 26, borderRadius: radius.pill, backgroundColor: APP.accentSoft, alignItems: "center", justifyContent: "center" },
  stepNoText: { ...type.labelSm, color: APP.accent },
  tip: { flexDirection: "row", gap: space.md, padding: space.lg, borderRadius: radius.xl, backgroundColor: colors.surface2 },
});
