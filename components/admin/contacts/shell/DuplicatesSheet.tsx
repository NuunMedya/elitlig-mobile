/**
 * YİNELENEN KİŞİLER — aynı telefon, e-posta ya da ad taşıyan kartlar gruplanır
 * (web "Yinelenenleri bul"). Her grupta en dolu kart "kalacak" önerilir;
 * "Birleştir" diğerlerini ona katar (telefon, e-posta, etiket, not birleşir,
 * POST /api/tools/contacts/merge). Birleştirme geri alınamaz; onay istenir.
 */

import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { confirmAction, useAdminMutation } from "@/components/admin";
import { Avatar, BottomSheet, Button, EmptyState } from "@/components/ui";
import { mergeContacts, prettyPhone } from "@/lib/api/admin/contacts";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import type { DuplicateGroup } from "../contactCore";

export function DuplicatesSheet({ visible, onClose, groups }: { visible: boolean; onClose: () => void; groups: DuplicateGroup[] }) {
  const merge = useAdminMutation((g: DuplicateGroup) => mergeContacts({ keep_id: g.keep.id, merge_ids: g.others.map((c) => c.id) }), {
    success: (r) => `${r.merged} kayıt birleştirildi.`,
    invalidate: [["admin", "contacts"]],
  });

  const run = async (g: DuplicateGroup) => {
    const ok = await confirmAction({
      title: "Kayıtlar birleştirilsin mi?",
      message: `${g.others.map((c) => c.name).join(", ")} kaydı "${g.keep.name}" kartına katılacak. Bu işlem geri alınamaz.`,
      confirmLabel: "Birleştir",
      destructive: true,
    });
    if (ok) merge.mutate(g);
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Yinelenen kişiler" snap="full">
      {groups.length === 0 ? (
        <EmptyState variant="inline" icon="checkmark-done-outline" title="Yinelenen kayıt yok" body="Aynı telefon, e-posta ya da ada sahip kartlar burada çıkar." />
      ) : (
        groups.map((g) => (
          <View key={g.keep.id} style={styles.group}>
            <Text style={styles.why} {...textScale.dense}>
              Ortak: {g.reasons.join(", ")}
            </Text>
            {[g.keep, ...g.others].map((c, i) => (
              <View key={c.id} style={styles.row}>
                <Avatar name={c.name} size={36} />
                <View style={styles.flex}>
                  <Text style={styles.name} numberOfLines={1} {...textScale.dense}>
                    {c.name}
                    {i === 0 ? "  · kalacak" : ""}
                  </Text>
                  <Text style={styles.sub} numberOfLines={1} {...textScale.dense}>
                    {[c.phone ? prettyPhone(c.phone) : null, c.email, c.company].filter(Boolean).join(" · ") || "Bilgi yok"}
                  </Text>
                </View>
              </View>
            ))}
            <Button label={`${g.others.length + 1} kaydı birleştir`} icon="git-merge-outline" variant="secondary" size="sm" onPress={() => void run(g)} loading={merge.isPending && merge.variables === g} />
          </View>
        ))
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  group: { gap: space.sm, padding: space.md, marginBottom: space.md, borderRadius: radius.xl, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface1 },
  why: { ...type.overline, color: colors.textTertiary },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 44 },
  name: { ...type.h4, color: colors.textPrimary },
  sub: { ...type.caption, color: colors.textSecondary },
});
