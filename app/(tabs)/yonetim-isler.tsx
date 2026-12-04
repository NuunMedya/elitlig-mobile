/**
 * YÖNETİM MODU ▸ İŞLER — alt menüdeki "İşler" sekmesi.
 *
 * Yapılacaklar tek bir arayüzdür (app/yonetim/gorevler.tsx: kendi başlığı, alt
 * çubuğu, hızlı ekle). Sekmeye dokunmak o ekranı tam ekran açar (_layout'taki
 * `tabPress`); bu rota yalnız doğrudan açılışta aynı ekrana yönlendirir.
 * Bildirim ve derin bağlantı parametreleri (?id=, ?list=, ?tab=) korunur.
 */

import { Redirect, useLocalSearchParams } from "expo-router";

export default function AdminTodosTab() {
  const params = useLocalSearchParams<Record<string, string>>();
  return <Redirect href={{ pathname: "/yonetim/gorevler", params } as never} />;
}
