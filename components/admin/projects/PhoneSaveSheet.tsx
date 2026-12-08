/**
 * Kişiler → "Telefon rehberine kaydet" (toplu).
 *
 * Listedeki telefonu dolu herkes adının başında bir önekle ("CCLCUP Ali
 * Yılmaz") telefon rehberine yazılır; numarası rehberde zaten olanlar ve
 * listede tekrar edenler atlanır. Önek son kullanılan değerle gelir.
 * Eski derlemede (yerel modül yok) tek bir vCard dosyası açılır.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { BottomSheet, Button, GradientBar, Input } from "@/components/ui";
import type { Lead } from "@/lib/api/admin/projects";
import { colors, fonts, haptics, space, textScale, type } from "@/theme";

import { useProject } from "./ProjectContext";
import { canBulkSaveNatively, phoneLeads, saveLeadsToPhone } from "./saveToPhone";

const PREFIX_KEY = "projects.phonePrefix";
const DEFAULT_PREFIX = "CCLCUP";

export function PhoneSaveSheet({ visible, onClose, leads, scope }: { visible: boolean; onClose: () => void; leads: Lead[]; scope: string }) {
  const { data, notify } = useProject();
  const [prefix, setPrefix] = useState(DEFAULT_PREFIX);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const native = canBulkSaveNatively();

  useEffect(() => {
    if (!visible) return;
    setProgress(null);
    void AsyncStorage.getItem(PREFIX_KEY).then((v) => {
      if (v != null) setPrefix(v);
    });
  }, [visible]);

  const { list, duplicate } = useMemo(() => phoneLeads(leads), [leads]);
  const noPhone = leads.length - list.length - duplicate;
  const sample = list[0] ? `${prefix.trim() ? `${prefix.trim()} ` : ""}${list[0].name || list[0].company}` : "";

  const run = async () => {
    setBusy(true);
    const p = prefix.trim();
    void AsyncStorage.setItem(PREFIX_KEY, p);
    try {
      const res = await saveLeadsToPhone(leads, {
        prefix: p,
        note: `ElitLig · ${data.item.name}`,
        fileName: `${p || data.item.name} kişiler`,
        onProgress: (done, total) => setProgress({ done, total }),
      });
      if (res === "denied") notify("Rehbere kaydetmek için kişiler iznini verin (Ayarlar → ElitLig → Kişiler).", "danger");
      else if (res === "nophone") notify("Listede telefonu olan kişi yok.", "neutral");
      else if (res === "error") notify("Rehbere kaydedilemedi.", "danger");
      else if (res.mode === "vcard") {
        notify(`${res.saved} kişilik kart açıldı: "Tümünü ekle / İçe aktar" ile kaydedin.`);
        onClose();
      } else {
        haptics.success();
        const parts = [
          `${res.saved} kişi rehbere kaydedildi`,
          res.existing ? `${res.existing} zaten rehberde` : "",
          res.duplicate ? `${res.duplicate} tekrar eden numara` : "",
          res.failed ? `${res.failed} kaydedilemedi` : "",
        ].filter(Boolean);
        notify(`${parts.join(", ")}.${res.limited ? " (Kişilere sınırlı erişim verildiği için bazı kayıtlı kişiler görülemedi.)" : ""}`, res.failed ? "danger" : "success");
        onClose();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={busy ? () => undefined : onClose}
      title="Telefon rehberine kaydet"
      footer={
        <View style={styles.footer}>
          {busy && progress && progress.total ? <GradientBar value={progress.done / progress.total} height={6} /> : null}
          <Button
            label={busy ? (progress?.total ? `Kaydediliyor… ${progress.done}/${progress.total}` : "Rehber okunuyor…") : `${list.length} kişiyi rehbere kaydet`}
            icon="person-add-outline"
            onPress={() => void run()}
            loading={busy}
            disabled={!list.length}
            haptic="success"
          />
        </View>
      }
    >
      <View style={styles.body}>
        <Text style={styles.lead} {...textScale.long}>
          {scope} {leads.length} kişiden <Text style={styles.strong}>{list.length}</Text> kişinin telefonu var.
          {duplicate ? ` ${duplicate} numara listede tekrar ediyor, bir kez kaydedilir.` : ""}
          {noPhone > 0 ? ` ${noPhone} kişinin telefonu yok.` : ""}
        </Text>
        <Input label="Adın başına eklenecek" value={prefix} onChangeText={setPrefix} autoCapitalize="characters" autoCorrect={false} editable={!busy} placeholder="ör. CCLCUP" />
        {sample ? (
          <Text style={styles.small} {...textScale.dense}>
            Rehberde ve WhatsApp'ta şöyle görünür: <Text style={styles.strong}>{sample}</Text>
          </Text>
        ) : null}
        <Text style={styles.small} {...textScale.long}>
          {native
            ? "Numarası rehberinizde zaten kayıtlı olanlar atlanır; yalnız yeni kişiler eklenir."
            : "Bu sürümde kişiler tek bir kişi kartı dosyası olarak açılır; \"Tümünü ekle\" ile kaydedilir. Rehberde kayıtlı olanları atlamak için uygulamayı güncelleyin."}
        </Text>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.md, paddingBottom: space.md },
  footer: { gap: space.sm },
  lead: { ...type.body, color: colors.textPrimary },
  strong: { fontFamily: fonts.semibold, color: colors.textPrimary },
  small: { ...type.meta, color: colors.textSecondary },
});
