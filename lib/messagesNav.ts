/**
 * MESAJLAR GERİ YOLU — Mesajlar sekmesine hangi ana sekmeden gelindi?
 *
 * Mesajlar odaktayken genel sekme çubuğu gizlenir ve yerini Mesajlar'a özel
 * alt çubuk alır (`components/chat/MessagesTabBar.tsx`). Çubuğun "Geri"
 * düğmesi kullanıcıyı geldiği sekmeye döndürür. `app/(tabs)/_layout.tsx`
 * Mesajlar dışındaki her odaklanmada sekme adını buraya yazar.
 */

let lastTab: string | null = null;

/** Mesajlar dışındaki ana sekme odaklanınca çağrılır. */
export function rememberMainTab(name: string | undefined): void {
  if (!name || name === "mesajlar" || name === "index") return;
  lastTab = name;
}

/** Geri'nin döneceği sekme adı (yoksa null: mod ana ekranı). */
export function messagesReturnTab(): string | null {
  return lastTab;
}
