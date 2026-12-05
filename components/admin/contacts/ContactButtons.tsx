/**
 * ContactButtons — kişinin iletişim düğmeleri şeridi.
 *
 * İki yoğunluk:
 *   · "compact": liste satırında yalnız ikon (32px daire). Satıra dokunmak
 *     kartı açar; düğmeler kendi eylemini yapar (olay satıra taşmaz).
 *   · "large"  : kartın üstünde ikon + etiket; başparmakla rahat dokunulur.
 * Telefon yoksa ara/WhatsApp/SMS, e-posta yoksa e-posta, hesap yoksa mesaj
 * düğmesi hiç çizilmez — pasif düğme göstermek yerine yok sayılır.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { Touchable } from "@/components/ui";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

import type { LogWho } from "./callLog";
import type { ContactActions } from "./useContactActions";

export interface ContactButtonsProps {
  name: string;
  phone?: string | null;
  email?: string | null;
  /** Uygulama içi mesaj için kullanıcı kimliği (hesabı varsa). */
  userId?: number | null;
  /** Yönetim hesabı mı (ekip sohbeti açılır). */
  staff?: boolean;
  actions: ContactActions;
  size?: "compact" | "large";
  /** Kopyala düğmesi (yalnız large). */
  copyable?: boolean;
  /** Yalnız bu düğmeler (liste satırında yer dar). */
  only?: ContactButtonKey[];
  /** Verilirse arama / WhatsApp / mesaj görüşme günlüğüne düşer; "Not" düğmesi çıkar. */
  who?: LogWho;
}

export type ContactButtonKey = "tel" | "wa" | "sms" | "mail" | "chat" | "copy" | "note";

type Item = { key: string; icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; tone?: "wa" | "brand" | "call" | "note"; busy?: boolean };

export function ContactButtons({ name, phone, email, userId, staff, actions, size = "compact", copyable, only, who }: ContactButtonsProps) {
  let items: Item[] = [];
  if (phone) {
    items.push({ key: "tel", icon: "call", label: "Ara", onPress: () => void actions.call(phone, who), tone: "call" });
    items.push({ key: "wa", icon: "logo-whatsapp", label: "WhatsApp", onPress: () => void actions.whatsapp(phone, who), tone: "wa" });
    items.push({ key: "sms", icon: "chatbox-ellipses-outline", label: "SMS", onPress: () => void actions.sms(phone, who) });
  }
  if (email) items.push({ key: "mail", icon: "mail-outline", label: "E-posta", onPress: () => void actions.email(email, who) });
  if (userId) {
    items.push({
      key: "chat",
      icon: "paper-plane-outline",
      label: "Mesaj",
      onPress: () => void actions.message(userId, staff, who),
      tone: "brand",
      busy: actions.busy === `msg-${userId}`,
    });
  }
  if (who && actions.canNote) items.push({ key: "note", icon: "create-outline", label: "Not", onPress: () => actions.note(who), tone: "note" });
  if (copyable && size === "large" && (phone || email)) {
    items.push({ key: "copy", icon: "copy-outline", label: "Kopyala", onPress: () => actions.copy([phone, email].filter(Boolean).join("\n"), "İletişim bilgisi kopyalandı.") });
  }
  if (only) items = items.filter((item) => only.includes(item.key as ContactButtonKey));
  if (!items.length) {
    return size === "large" ? (
      <Text style={styles.none} {...textScale.dense}>
        İletişim bilgisi girilmemiş.
      </Text>
    ) : null;
  }

  return (
    <View style={[styles.row, size === "large" ? styles.rowLarge : null]}>
      {items.map((item) => {
        // Ara: imza moru dolgu (birincil eylem); WhatsApp yeşil; diğerleri cam.
        const fg = item.tone === "call" ? colors.textOnBrand : item.tone === "wa" ? colors.win : item.tone === "brand" ? colors.brandAccent : item.tone === "note" ? colors.warn : colors.textSecondary;
        const bg = item.tone === "call" ? colors.brand : item.tone === "wa" ? colors.winDim : item.tone === "brand" ? colors.brandDim : item.tone === "note" ? colors.warnDim : colors.surface3;
        return (
          <Touchable
            key={item.key}
            onPress={item.onPress}
            disabled={item.busy}
            accessibilityRole="button"
            accessibilityLabel={`${name}: ${item.label}`}
            hitSlop={size === "compact" ? 4 : undefined}
            style={size === "large" ? styles.large : null}
          >
            <View style={[size === "large" ? styles.iconLarge : styles.icon, { backgroundColor: bg }]}>
              {item.busy ? <ActivityIndicator size="small" color={fg} /> : <Ionicons name={item.icon} size={size === "large" ? 20 : 16} color={fg} />}
            </View>
            {size === "large" ? (
              <Text style={styles.label} numberOfLines={1} {...textScale.badge}>
                {item.label}
              </Text>
            ) : null}
          </Touchable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.s },
  rowLarge: { justifyContent: "center", flexWrap: "wrap", gap: space.md },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: hairline,
    borderColor: colors.border,
  },
  large: { alignItems: "center", gap: space.xs, minWidth: 56 },
  iconLarge: { width: 52, height: 52, borderRadius: radius.lg, alignItems: "center", justifyContent: "center" },
  label: { ...type.micro, color: colors.textSecondary },
  none: { ...type.bodySm, color: colors.textTertiary, textAlign: "center" },
});
