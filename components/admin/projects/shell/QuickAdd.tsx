/**
 * HIZLI EKLE — alt çubuğun ortasındaki (+). Bulunulan sekmeye göre doğrudan
 * ilgili formu açar (Süreç: adım, Kişiler: kişi…); Genel bakış gibi
 * yerlerde "Ne eklemek istersiniz?" kartları çıkar. Adım / kişi / soru / not
 * burada eklenir; bütçe, maliyet, gönderi, teklif, paket gibi kalanlar
 * kendi sekmesine geçip orada kendi formunu açar (compose isteği).
 */

import React, { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";

import { FormSheet, type FieldDef } from "@/components/admin";
import { BottomSheet, IconTile, Touchable, type IconTileTone } from "@/components/ui";
import { PRIORITY_META, stagesOf, type ProjectTab } from "@/lib/admin/projectUtils";
import type Ionicons from "@expo/vector-icons/Ionicons";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import { useProject } from "../ProjectContext";

type IconName = keyof typeof Ionicons.glyphMap;

export interface AddKind {
  key: string;
  label: string;
  hint: string;
  icon: IconName;
  tone: IconTileTone;
  /** Hedef sekme (satır içi formu olmayanlar). */
  tab?: ProjectTab;
  write?: boolean;
}

export const ADD_KINDS: AddKind[] = [
  { key: "step", label: "Adım", hint: "Süreçte yapılacak iş", icon: "git-commit-outline", tone: "cyan" },
  { key: "lead", label: "Kişi", hint: "Müşteri ya da tedarik adayı", icon: "person-add-outline", tone: "mint" },
  { key: "question", label: "Soru", hint: "Cevap bekleyen konu", icon: "help-circle-outline", tone: "gold" },
  { key: "note", label: "Not", hint: "İletişim geçmişine kayıt", icon: "create-outline", tone: "violet" },
  { key: "entry", label: "Gelir / gider", hint: "Bütçe kaydı", icon: "cash-outline", tone: "mint", tab: "butce" },
  { key: "cost", label: "Maliyet", hint: "Hesaplı gider ya da gelir", icon: "calculator-outline", tone: "gold", tab: "maliyet" },
  { key: "post", label: "Akış gönderisi", hint: "Duyuru, güncelleme, not", icon: "chatbubbles-outline", tone: "pink", tab: "akis" },
  { key: "proposal", label: "Teklif", hint: "KDV'li numaralı teklif", icon: "document-text-outline", tone: "signature", tab: "teklifler" },
  { key: "package", label: "Paket", hint: "Fiyat, kota, haklar", icon: "ribbon-outline", tone: "red", tab: "sponsorluk" },
];

/** Sekmeye göre (+) doğrudan hangi türü açar. */
export const TAB_DEFAULT_ADD: Partial<Record<ProjectTab, string>> = {
  surec: "step",
  kisiler: "lead",
  sorular: "question",
  iletisim: "note",
  butce: "entry",
  maliyet: "cost",
  akis: "post",
  teklifler: "proposal",
  sponsorluk: "package",
};

export function QuickAdd({ chooser, kind, onKind, onClose, onRoute }: { chooser: boolean; kind: string | null; onKind: (k: string | null) => void; onClose: () => void; onRoute: (k: AddKind) => void }) {
  const { data, ops, notify, settings, nav } = useProject();
  const phaseOptions = useMemo(() => data.phases.map((p) => ({ value: p.id, label: p.name })), [data.phases]);

  const pick = (k: AddKind) => {
    if (k.tab) {
      onRoute(k);
    } else {
      onKind(k.key);
    }
  };

  const stepFields: FieldDef[] = [
    { key: "title", label: "Adım", kind: "text", required: true },
    { key: "phase_id", label: "Aşama", kind: "select", clearable: true, options: phaseOptions },
    { key: "due_date", label: "Son tarih", kind: "date", clearable: true },
    { key: "priority", label: "Öncelik", kind: "segment", options: (Object.keys(PRIORITY_META) as (keyof typeof PRIORITY_META)[]).map((k) => ({ value: k, label: PRIORITY_META[k].label })) },
  ];
  const leadFields: FieldDef[] = [
    { key: "kind", label: "Tür", kind: "segment", options: [{ value: "customer", label: "Müşteri" }, { value: "supplier", label: "Tedarik" }] },
    { key: "name", label: "Ad soyad", kind: "text", required: true },
    { key: "company", label: "Kurum", kind: "text" },
    { key: "phone", label: "Telefon", kind: "phone" },
    { key: "email", label: "E-posta", kind: "email" },
    { key: "stage", label: "Aşama", kind: "select", options: stagesOf(settings, "customer").map((s) => ({ value: s.key, label: s.label })), hidden: (v) => v.kind === "supplier" },
    { key: "value", label: "Tahmini değer", kind: "money" },
  ];

  return (
    <>
      <BottomSheet visible={chooser && !kind} onClose={onClose} title="Ne eklemek istersiniz?" snap="content">
        <View style={styles.grid}>
          {ADD_KINDS.map((k) => (
            <Touchable key={k.key} feedback="card" haptic="light" onPress={() => pick(k)} style={styles.card} accessibilityRole="button" accessibilityLabel={`${k.label}. ${k.hint}`}>
              <IconTile icon={k.icon} tone={k.tone} size={40} />
              <Text style={styles.title} numberOfLines={1} {...textScale.dense}>
                {k.label}
              </Text>
              <Text style={styles.hint} numberOfLines={2} {...textScale.dense}>
                {k.hint}
              </Text>
            </Touchable>
          ))}
        </View>
      </BottomSheet>

      <FormSheet
        visible={kind === "step"}
        onClose={() => onKind(null)}
        title="Yeni adım"
        snap="content"
        fields={stepFields}
        initial={{ priority: "normal" }}
        onSubmit={async (v) => {
          const item = await ops.addStep({ title: String(v.title).trim(), phase_id: (v.phase_id as number | null) ?? null, due_date: (v.due_date as string | null) || null, priority: (v.priority as never) || "normal" });
          if (!item) throw new Error("Adım eklenemedi.");
          notify("Adım eklendi.");
        }}
      />
      <FormSheet
        visible={kind === "lead"}
        onClose={() => onKind(null)}
        title="Yeni kişi"
        snap="full"
        fields={leadFields}
        initial={{ kind: nav.params.tur === "tedarik" ? "supplier" : "customer", stage: settings.lead_stages[0]?.key }}
        onSubmit={async (v) => {
          const supplier = v.kind === "supplier";
          const item = await ops.addLead({
            kind: supplier ? "supplier" : "customer",
            name: String(v.name).trim(),
            company: String(v.company || ""),
            phone: String(v.phone || ""),
            email: String(v.email || ""),
            value: (v.value as number | null) ?? null,
            ...(supplier ? {} : { stage: String(v.stage || settings.lead_stages[0]?.key || "") }),
          });
          if (!item) throw new Error("Kişi eklenemedi.");
          notify("Kişi eklendi.");
        }}
      />
      <FormSheet
        visible={kind === "question"}
        onClose={() => onKind(null)}
        title="Yeni soru"
        snap="content"
        fields={[
          { key: "question", label: "Soru ya da ihtiyaç", kind: "multiline", required: true },
          { key: "priority", label: "Öncelik", kind: "segment", options: (Object.keys(PRIORITY_META) as (keyof typeof PRIORITY_META)[]).map((k) => ({ value: k, label: PRIORITY_META[k].label })) },
          { key: "due_date", label: "Yanıt tarihi", kind: "date", clearable: true },
        ]}
        initial={{ priority: "normal" }}
        onSubmit={async (v) => {
          const item = await ops.addQuestion({ question: String(v.question).trim(), priority: (v.priority as never) || "normal", due_date: (v.due_date as string | null) || null });
          if (!item) throw new Error("Soru eklenemedi.");
          notify("Soru eklendi.");
        }}
      />
      <FormSheet
        visible={kind === "note"}
        onClose={() => onKind(null)}
        title="Yeni not"
        snap="content"
        fields={[{ key: "note", label: "Not", kind: "multiline", required: true }]}
        onSubmit={async (v) => {
          const res = await ops.logActivity({ type: "note", note: String(v.note).trim() });
          if (!res) throw new Error("Not eklenemedi.");
          notify("Not eklendi.");
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, paddingBottom: space.lg },
  card: { width: "31%", flexGrow: 1, minHeight: 116, gap: space.xs, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  title: { ...type.h4, color: colors.textPrimary },
  hint: { ...type.caption, color: colors.textSecondary },
});
