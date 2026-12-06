/**
 * GELEN KUTUSU İYİMSER ÖNBELLEK — bir sohbete girilince satır ve rozetler
 * sunucuyu beklemeden güncellenir (okunmamış sayacı sıfırlanır, "Okunmamış"
 * rozeti düşer). Sunucu yanıtı ve `invalidateQueries` sonradan doğrular.
 */

import type { QueryClient } from "@tanstack/react-query";

import { patchConversationCache } from "@/hooks/useChat";
import type { AdminConversationsResponse, ChatConversation } from "@/lib/api/chat";
import { isUnread } from "@/lib/chatUtils";
import { queryKeys } from "@/lib/queryKeys";

/** Üye yazışmaları (yönetim ortak gelen kutusu) önbellek anahtarı. */
export const ADMIN_INBOX_KEY = ["chat", "admin", "conversations"] as const;

export function optimisticOpen(queryClient: QueryClient, conversation: ChatConversation, inbox: boolean): void {
  if (!isUnread(conversation)) return;
  const had = Number(conversation.unread) || 0;
  if (inbox) {
    queryClient.setQueriesData<AdminConversationsResponse>({ queryKey: ADMIN_INBOX_KEY }, (previous) =>
      previous
        ? { ...previous, conversations: previous.conversations.map((item) => (item.id === conversation.id ? { ...item, unread: 0, marked_unread: false } : item)) }
        : previous,
    );
    void queryClient.invalidateQueries({ queryKey: ["chat", "admin", "summary"] });
    return;
  }
  patchConversationCache(queryClient, conversation.id, { unread: 0, marked_unread: false });
  if (had > 0 && !conversation.muted) {
    queryClient.setQueryData<{ count: number }>(queryKeys.chatUnread(), (previous) => (previous ? { ...previous, count: Math.max(0, previous.count - had) } : previous));
  }
}

/** Sekme odaklanınca / çekip yenilenince: tüm sohbet önbelleğini doğrulat. */
export function refreshInbox(queryClient: QueryClient, includeAdmin: boolean): void {
  void queryClient.invalidateQueries({ queryKey: queryKeys.chatConversations() });
  void queryClient.invalidateQueries({ queryKey: queryKeys.chatUnread() });
  if (includeAdmin) void queryClient.invalidateQueries({ queryKey: ["chat", "admin"] });
}
