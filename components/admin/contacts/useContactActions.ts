/**
 * Rehberin tek dokunuşla iletişim eylemleri: ara (tel:), WhatsApp
 * (https://wa.me/…), SMS, e-posta, panoya kopyala ve uygulama içi mesaj.
 *
 * NEDEN HOOK: mesaj açma sunucuya gider (yönetim sohbeti) ve sonra sohbet
 * ekranına geçer; hem toast hem yönlendirme gerektiği için düz yardımcı
 * değil hook. Bağlantı açılamazsa (cihazda SMS yok gibi) kullanıcıya söylenir.
 */

import * as Clipboard from "expo-clipboard";
import { useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Linking, Platform } from "react-native";

import { useToast } from "@/components/ui";
import { errorText } from "@/lib/admin/errors";
import { dialNumber } from "@/lib/admin/dial";
import { waNumber } from "@/lib/api/admin/contacts";
import { adminChat, type OpenConversationInput } from "@/lib/api/chat";

import { addLog, type LogEntry, type LogKind, type LogWho } from "./callLog";

/** Görüşme notu sayfasının hedefi: kişi + (varsa) az önce düşen kayıt. */
export interface NoteTarget {
  who: LogWho;
  entry?: LogEntry;
}

export interface ContactActionOptions {
  /** Görüşme notu sayfasını açar (arama kaydındaki "Not ekle" ve "Not" düğmesi). */
  onNote?: (target: NoteTarget) => void;
}

export function useContactActions(options: ContactActionOptions = {}) {
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  const open = useCallback(
    async (url: string, failure: string) => {
      try {
        await Linking.openURL(url);
      } catch {
        toast.show({ message: failure, tone: "danger" });
      }
    },
    [toast]
  );

  const onNote = options.onNote;
  /** Kişi bilgisi verilmişse günlüğe düşer; arama ve WhatsApp'ta "Not ekle" kısayolu çıkar. */
  const record = useCallback(
    (who: LogWho | undefined, kind: LogKind) => {
      if (!who) return;
      const entry = addLog(who, kind);
      if (onNote && (kind === "call" || kind === "wa")) {
        toast.show({
          message: `${who.name}: ${kind === "call" ? "arama" : "WhatsApp"} kaydedildi.`,
          tone: "success",
          duration: 5200,
          action: { label: "Not ekle", onPress: () => onNote({ who, entry }) },
        });
      }
    },
    [onNote, toast]
  );

  const call = useCallback(
    async (phone: string, who?: LogWho) => {
      await open(`tel:${dialNumber(phone)}`, "Arama başlatılamadı.");
      record(who, "call");
    },
    [open, record]
  );
  const whatsapp = useCallback(
    async (phone: string, who?: LogWho) => {
      await open(`https://wa.me/${waNumber(phone)}`, "WhatsApp açılamadı.");
      record(who, "wa");
    },
    [open, record]
  );
  const sms = useCallback(
    async (phone: string, who?: LogWho) => {
      await open(`sms:${dialNumber(phone)}`, "SMS uygulaması açılamadı.");
      record(who, "sms");
    },
    [open, record]
  );
  const email = useCallback(
    async (address: string, who?: LogWho) => {
      await open(`mailto:${address.trim()}`, "E-posta uygulaması açılamadı.");
      record(who, "mail");
    },
    [open, record]
  );

  /** Birden çok alıcıya SMS (toplu). */
  const smsMany = useCallback(
    (phones: string[]) => {
      const list = phones.map(dialNumber).filter(Boolean);
      if (!list.length) return Promise.resolve();
      return open(Platform.OS === "ios" ? `sms:/open?addresses=${list.join(",")}` : `sms:${list.join(",")}`, "SMS uygulaması açılamadı.");
    },
    [open]
  );
  /** Birden çok alıcıya e-posta: adresler gizli kopya (bcc) olur, alıcılar birbirini görmez. */
  const emailMany = useCallback(
    (addresses: string[]) => {
      const list = addresses.map((a) => a.trim()).filter(Boolean);
      if (!list.length) return Promise.resolve();
      return open(`mailto:?bcc=${list.map(encodeURIComponent).join(",")}`, "E-posta uygulaması açılamadı.");
    },
    [open]
  );

  const copy = useCallback(
    async (text: string, label = "Panoya kopyalandı.") => {
      try {
        await Clipboard.setStringAsync(text);
        toast.show({ message: label, tone: "success" });
      } catch {
        toast.show({ message: "Panoya kopyalanamadı.", tone: "danger" });
      }
    },
    [toast]
  );

  /** Yönetim sohbetini açar ve sohbet ekranına geçer. */
  const openChat = useCallback(
    async (input: OpenConversationInput, key: string, who?: LogWho) => {
      setBusy(key);
      try {
        const { conversation } = await adminChat.openConversation(input);
        if (conversation.skipped_members?.length) {
          toast.show({
            message: `Mesaj tercihi nedeniyle eklenemeyenler: ${conversation.skipped_members.map((m) => m.name).join(", ")}`,
            tone: "warn",
          });
        }
        record(who, "msg");
        router.push(`/yonetim/sohbet/${conversation.id}` as never);
      } catch (error) {
        toast.show({ message: errorText(error), tone: "danger" });
      } finally {
        setBusy(null);
      }
    },
    [record, router, toast]
  );

  /** Üyeye mesaj: yönetim hesabıysa ekip sohbeti (direct), değilse üye sohbeti. */
  const message = useCallback(
    (userId: number, staff = false, who?: LogWho) =>
      openChat(staff ? { type: "direct", user_id: userId } : { type: "member", user_id: userId }, `msg-${userId}`, who),
    [openChat]
  );

  const group = useCallback(
    (title: string, userIds: number[]) => openChat({ type: "group", title, user_ids: userIds }, "group"),
    [openChat]
  );

  return { call, whatsapp, sms, email, smsMany, emailMany, copy, message, group, busy, note: (who: LogWho) => onNote?.({ who }), canNote: Boolean(onNote) };
}

export type ContactActions = ReturnType<typeof useContactActions>;
