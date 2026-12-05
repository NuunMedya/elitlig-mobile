/**
 * ÜYE MESAJLARI YARDIMCILARI — web chat/messenger/messengerUtils.js ile aynı
 * kurallar: "yanıt bekliyor" rozeti, gönderen satırı, sıralama ve yönetim
 * adına hazır yanıtlar.
 */

import type { ChatConversation } from "@/lib/api/chat";
import { byRecency } from "@/lib/chatUtils";

/** Üye yazışması yanıt bekliyor mu? (son mesaj üyeden, yönetim henüz yazmadı) */
export const isAwaiting = (c: ChatConversation | null | undefined) => Boolean(c?.awaiting_reply);

function ago(iso: string, now: number): string {
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (minutes < 60) return `${minutes || 1} dk`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} sa`;
  return `${Math.round(hours / 24)} gün`;
}

/** "Yanıt bekliyor · 3 sa" (kısa: "3 sa"). */
export function awaitingLabel(c: ChatConversation | null | undefined, { short = false, now = Date.now() } = {}): string {
  const since = c?.awaiting_since ? ago(c.awaiting_since, now) : "";
  if (short) return since ? `Bekliyor · ${since}` : "Bekliyor";
  return since ? `Yanıt bekliyor · ${since}` : "Yanıt bekliyor";
}

/** "Takım Başkanı · Ahmet Yılmaz · Ankara" / "Oyuncu · Anka FC · İzmir". */
export function memberLine(c: ChatConversation | null | undefined): string {
  const info = c?.member;
  if (!info) return "";
  const parts: (string | null | undefined)[] = [info.role_label];
  if (info.kind === "team" && info.person_name && info.person_name !== info.name) parts.push(info.person_name);
  else if (info.team_name && info.team_name !== info.name) parts.push(info.team_name);
  if (info.city) parts.push(info.city);
  return parts.filter(Boolean).join(" · ");
}

/** Üye mesajları: yalnız son mesaj zamanı, en yeni üstte (okunmamış / bekleyen sırayı değiştirmez, renkle gösterilir). */
export function sortMemberThreads(list: ChatConversation[]): ChatConversation[] {
  return [...list].sort(byRecency);
}

export interface QuickReply {
  key: string;
  label: string;
  text: string;
}

/** Yönetim adına hazır yanıtlar; selamlama üyenin adıyla kişiselleşir. */
export function adminQuickReplies(c: ChatConversation | null | undefined): QuickReply[] {
  const source = c?.member?.kind === "team" ? c?.member?.person_name || "" : c?.title || "";
  const name = String(source).split(" ")[0];
  const hello = name ? `Merhaba ${name},` : "Merhaba,";
  return [
    { key: "ack", label: "Aldık, dönüş yapacağız", text: `${hello} mesajınızı aldık. En kısa sürede size dönüş yapacağız.` },
    { key: "forward", label: "İlgili birime ilettik", text: `${hello} talebinizi ilgili birime ilettik; sonuçlanınca buradan bilgi vereceğiz.` },
    { key: "done", label: "İşlem tamam", text: `${hello} işleminiz tamamlandı. Başka bir konuda yardımcı olabileceğimiz bir şey olursa yazabilirsiniz.` },
    { key: "call", label: "Sizi arayacağız", text: `${hello} konuyu daha iyi anlamak için sizi telefonla arayacağız.` },
    { key: "detail", label: "Detay iste", text: `${hello} konuyu netleştirebilmemiz için biraz daha detay paylaşabilir misiniz? (takım, maç, tarih vb.)` },
  ];
}
