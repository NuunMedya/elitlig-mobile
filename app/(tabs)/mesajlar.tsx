/**
 * MESAJLAR — yalnız WhatsApp benzeri doğrudan mesajlaşma.
 *
 * TEK MESAJLAŞMA KURALI (web Mesajlar ile aynı): bu sekmede yalnız gerçek
 * yazışmalar vardır — ElitLig Yönetimi sohbeti, takım grubu, birebir
 * sohbetler, kurulan gruplar ve (yönetimde) üyelerin yönetime yazdıkları.
 * Transfer, disiplin, maç, istek ve hesap BİLDİRİMLERİ sohbete düşmez; her
 * ekranın başlığındaki zilden açılan /bildirimler ekranındadır. Yönetim
 * talepleri (onay merkezi) Yönetim ▸ Talepler'dedir.
 *
 * GÖRÜNÜM: büyük başlık, arama, hızlı erişim şeridi ve TEK sohbet akışı
 * `ChatInbox` içindedir; bu ekran yalnız güvenli alanı, bildirim zilini ve eski
 * rota yönlendirmelerini taşır. Süzgeçler Mesajlar'a özel ALT ÇUBUKTADIR
 * (Geri · Tümü · Okunmamış · (+) · Gruplar · Daha); Mesajlar odaktayken genel
 * sekme çubuğu `app/(tabs)/_layout.tsx` içinde gizlenir.
 *
 * YÖNETİM KULLANICISI: üye yazışmaları (messages.view) kişisel sohbetlerle aynı
 * listede en yeni üstte akar; yanıt yönetim adına gider (/api/admin/chat).
 * Arama kayıtları (messages.calls_view) "Daha" sayfasından açılır.
 *
 * DERİN BAĞLANTILAR: `?kutu=sohbetler` ve `?kutu=uye` Tümü'ne iner (üye
 * yazışmaları artık aynı akıştadır); `?bolum=bekleyen` ya da `?kutu=bekleyen`
 * "Yanıt bekleyenler"e (Daha'dan seçilmiş gibi) iner. `?gorunum=` doğrudan
 * görünümü seçer: okunmamis · gruplar · sabit · arsiv · bekleyen. Eski bildirim
 * kutuları (`istekler`, `transfer`, `disiplin`, `mac`, `diger`, `bildirimler`,
 * `ozet`) ve başvuru kutusu (`yonetim`) /bildirimler'e yönlenir. /gelen-kutusu
 * ve /mesajlarim da buraya ya da oraya gider.
 */

import { Redirect, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ChatInbox, type OpenChatTarget } from "@/components/chat/ChatInbox";
import { ChatRoom } from "@/components/chat/ChatRoom";
import type { MessagesView } from "@/components/chat/MessagesTabBar";
import type { InboxHeaderAction } from "@/components/chat/InboxChrome";
import { EmptyState } from "@/components/chat/kit";
import { useNotificationBell } from "@/hooks/useNotificationBell";
import { useScreenFocused } from "@/hooks/useScreenFocused";
import { hasAnyPermission } from "@/lib/admin/access";
import { useAuth } from "@/providers/AuthProvider";
import { colors } from "@/lib/chatPalette";
import { useLayout } from "@/lib/useLayout";
import { hairline } from "@/theme";

const VIEW_PARAM: Record<string, MessagesView> = {
  okunmamis: "unread",
  gruplar: "groups",
  sabit: "pinned",
  arsiv: "archive",
  bekleyen: "awaiting",
  tumu: "all",
};

/** Eski bildirim kutuları → Bildirimler ekranındaki süzgeç. */
const LEGACY_BOX_FILTER: Record<string, string> = {
  istekler: "istek",
  transfer: "transfer",
  disiplin: "disiplin",
  mac: "mac",
  diger: "diger",
  bildirimler: "tumu",
  ozet: "tumu",
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default function MessagesScreen() {
  const auth = useAuth();
  const bell = useNotificationBell();
  const { wide } = useLayout();
  const focused = useScreenFocused();
  const [chat, setChat] = useState<OpenChatTarget | null>(null);
  const closeChat = useCallback(() => setChat(null), []);
  const params = useLocalSearchParams<{
    kutu?: string | string[];
    bolum?: string | string[];
    filtre?: string | string[];
    gorunum?: string | string[];
    durum?: string | string[];
    yeni?: string | string[];
  }>();

  const kutu = first(params.kutu);
  const canMemberMessages = auth.isManagement && hasAnyPermission(auth.user, ["messages.view"]);
  const requested = first(params.bolum) ?? kutu;
  // Üye yazışmaları artık tek akıştadır: `uye` Tümü'ne, `bekleyen` Yanıt bekleyenler'e iner.
  const view: MessagesView = VIEW_PARAM[first(params.gorunum) ?? ""] ?? (requested === "bekleyen" ? "awaiting" : "all");
  const startView: MessagesView = view === "awaiting" && !canMemberMessages ? "all" : view;

  const actions = useMemo<InboxHeaderAction[]>(
    () => (bell ? [{ icon: bell.icon, onPress: bell.onPress, accessibilityLabel: bell.accessibilityLabel, badge: bell.badge }] : []),
    [bell],
  );

  // Eski bildirim / başvuru kutuları artık Bildirimler ekranında.
  if (kutu && LEGACY_BOX_FILTER[kutu]) {
    const filtre = first(params.filtre);
    return (
      <Redirect
        href={{ pathname: "/bildirimler", params: { filtre: filtre && kutu === "bildirimler" ? filtre : LEGACY_BOX_FILTER[kutu] } }}
      />
    );
  }
  if (kutu === "yonetim" || kutu === "basvurular") {
    const durum = first(params.durum);
    const yeni = first(params.yeni);
    return (
      <Redirect
        href={{ pathname: "/bildirimler", params: { bolum: "basvurular", ...(durum ? { durum } : {}), ...(yeni ? { yeni } : {}) } }}
      />
    );
  }

  /* YATAY TABLET: liste solda durur, seçilen sohbet sağda açılır. */
  if (wide && auth.user) {
    return (
      <View style={styles.split}>
        <SafeAreaView style={styles.listPane} edges={["top"]}>
          <ChatInbox view={startView} embedded headerActions={actions} onOpenChat={setChat} activeChat={chat} />
        </SafeAreaView>
        <View style={styles.roomPane}>
          {/* Sekme odakta değilken oda sökülür: kimse bakmazken mesajlar okundu
              sayılmasın, bildirimleri susturulmasın. Yazılan taslak saklanır. */}
          {chat && focused ? (
            <ChatRoom
              key={`${chat.admin}-${chat.id}-${chat.message ?? 0}`}
              conversationId={chat.id}
              admin={chat.admin}
              jumpTo={chat.message ?? null}
              onClose={closeChat}
            />
          ) : (
            <EmptyState icon="chatbubbles-outline" title="Bir sohbet seç" body="Soldaki listeden dokunduğun sohbet burada açılır." />
          )}
        </View>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ChatInbox view={startView} embedded headerActions={actions} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  split: { flex: 1, flexDirection: "row", backgroundColor: colors.bg },
  listPane: { width: 380 },
  roomPane: { flex: 1, justifyContent: "center", borderLeftWidth: hairline, borderLeftColor: colors.border },
});
