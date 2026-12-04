import type Ionicons from "@expo/vector-icons/Ionicons";

import { isDark } from "../theme";
import { hasAnyPermission } from "./admin/access";
import { TOOL_APPS, type ToolApp } from "./admin/toolApps";
import type { AuthUser } from "./types";

/**
 * YÖNETİM UYGULAMALARI — yönetim modunun "uygulama çekmecesi".
 *
 * NE: yönetim modunda her araç telefonda ayrı bir uygulama gibi açılır.
 * Bu dosya çekmecede (alt menünün ortasındaki düğme) ve yönetim ana ekranının
 * başlatıcısında görünen uygulamaların sırasını ve kimliğini verir.
 *
 * Çalışma araçlarının kimliği lib/admin/toolApps.ts içindedir; burada onlara
 * iki "operasyon uygulaması" eklenir: LİG YÖNETİMİ (app/yonetim/lig) ve YAYIN
 * STÜDYOSU (app/yonetim/studyo). Renkler tema rengi değil uygulama KİMLİĞİ
 * verisidir, bu yüzden lib/ altında durur (app/ ve components/ altında çıplak
 * hex yasaktır).
 */

export interface AdminApp {
  key: string;
  title: string;
  shortTitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  route: string;
  accent: string;
  accentSoft: string;
  onAccent: string;
  tagline: string;
  /** Bunlardan birine sahip olan görür; boşsa her yönetim kullanıcısı. */
  permission?: string[];
}

const on = isDark ? "#14091F" : "#FFFFFF";

const LEAGUE_APP: AdminApp = {
  key: "lig",
  title: "Lig yönetimi",
  shortTitle: "Lig",
  icon: "trophy-outline",
  route: "/yonetim/lig",
  tagline: "Maçlar, ligler, sezonlar, takımlar, oyuncular ve disiplin",
  accent: isDark ? "#C4B5FD" : "#6D28D9",
  accentSoft: isDark ? "#2E1F5E" : "#EDE9FE",
  onAccent: on,
};

const STUDIO_APP: AdminApp = {
  key: "studyo",
  title: "Yayın stüdyosu",
  shortTitle: "Stüdyo",
  icon: "videocam-outline",
  route: "/yonetim/studyo",
  tagline: "Telefondan maç yayını: skorbord, tekrar, altyazı ve reji",
  accent: isDark ? "#FCA5A5" : "#DC2626",
  accentSoft: isDark ? "#4C1616" : "#FEE2E2",
  onAccent: on,
  permission: ["matches.live"],
};

const MATCHES_APP: AdminApp = {
  key: "maclar",
  title: "Maç yönetimi",
  shortTitle: "Maçlar",
  icon: "football-outline",
  route: "/yonetim/maclar",
  tagline: "Maç öncesi, kadro, canlı olay girişi ve maç sonu",
  accent: isDark ? "#86EFAC" : "#15803D",
  accentSoft: isDark ? "#123B22" : "#DCFCE7",
  onAccent: on,
  permission: ["matches.view", "matches.create", "matches.update", "matches.live", "matches.lineup", "matches.stats"],
};

const VENUES_APP: AdminApp = {
  key: "sahalar",
  title: "Çağrı merkezi",
  shortTitle: "Çağrı merkezi",
  icon: "headset-outline",
  route: "/yonetim/sahalar",
  tagline: "Görüşmeler, maç talepleri ve haftalık saha programı",
  accent: isDark ? "#5EEAD4" : "#0F766E",
  accentSoft: isDark ? "#0D3B37" : "#CCFBF1",
  onAccent: on,
  permission: ["venues.view", "venues.manage"],
};

const fromTool = (tool: ToolApp): AdminApp => ({ ...tool });

/**
 * ÖNE ÇIKAN ALTI — sahibin "çok pratik ulaşmak istiyorum" dediği uygulamalar:
 * muhasebe, yapılacaklar, projeler, mesajlar, lig yönetimi, yayın stüdyosu.
 * Yönetim ana ekranının en üstünde büyük karolar olarak durur.
 */
export const FEATURED_ADMIN_APPS: AdminApp[] = [
  fromTool(TOOL_APPS.muhasebe),
  fromTool(TOOL_APPS.gorevler),
  fromTool(TOOL_APPS.projeler),
  fromTool(TOOL_APPS.mesajlar),
  LEAGUE_APP,
  STUDIO_APP,
];

/** Çekmecenin ikinci bölümü: operasyon ve diğer araçlar. */
export const MORE_ADMIN_APPS: AdminApp[] = [
  fromTool(TOOL_APPS.talepler),
  MATCHES_APP,
  VENUES_APP,
  fromTool(TOOL_APPS.ajanda),
  fromTool(TOOL_APPS["not-defteri"]),
  fromTool(TOOL_APPS.tablolar),
  fromTool(TOOL_APPS.rehber),
  fromTool(TOOL_APPS["hesap-araclari"]),
  fromTool(TOOL_APPS["odak-sayaci"]),
];

/* ───────── Yönetim ve Raporlar bölümleri (çekmecenin son iki bölümü) ───────── */

interface AppPalette {
  accent: string;
  accentSoft: string;
}

const MANAGEMENT_PALETTE: AppPalette = {
  accent: isDark ? "#FDBA74" : "#C2410C",
  accentSoft: isDark ? "#4A2410" : "#FFEDD5",
};

const REPORT_PALETTE: AppPalette = {
  accent: isDark ? "#7DD3FC" : "#0369A1",
  accentSoft: isDark ? "#0C3A57" : "#E0F2FE",
};

const makeApp = (
  palette: AppPalette,
  key: string,
  title: string,
  shortTitle: string,
  icon: AdminApp["icon"],
  route: string,
  tagline: string,
  permission?: string[],
): AdminApp => ({ key, title, shortTitle, icon, route, tagline, permission, ...palette, onAccent: on });

/** "Yönetim" bölümü: hesaplar, yetkiler, şehirler ve sistem kayıtları (web: Yönetim ve ayarlar). */
export const MANAGEMENT_ADMIN_APPS: AdminApp[] = [
  makeApp(MANAGEMENT_PALETTE, "yonetim-kullanicilari", "Yönetim kullanıcıları", "Kullanıcılar", "id-card-outline", "/yonetim/yonetim-kullanicilari", "Yönetim hesapları ve roller", ["management_users.view"]),
  makeApp(MANAGEMENT_PALETTE, "yetkilendirme", "Yetkilendirme", "Yetkiler", "key-outline", "/yonetim/yetkilendirme", "Rol ve kişi bazlı yetkiler", ["permissions.view", "permissions.manage"]),
  makeApp(MANAGEMENT_PALETTE, "sehirler", "Şehirler", "Şehirler", "map-outline", "/yonetim/sehirler", "Sisteme il ekle, il sayfaları", ["city_pages.manage"]),
  makeApp(MANAGEMENT_PALETTE, "sehir-iletisim", "Şehir iletişim", "İl iletişim", "mail-outline", "/yonetim/sehir-iletisim", "İl iletişim bilgileri ve sosyal medya", ["city_pages.contacts"]),
  makeApp(MANAGEMENT_PALETTE, "cop-kutusu", "Çöp kutusu", "Çöp kutusu", "trash-outline", "/yonetim/cop-kutusu", "Silinen kayıtları geri al", ["trash.view"]),
  makeApp(MANAGEMENT_PALETTE, "acik-oturumlar", "Açık oturumlar", "Oturumlar", "laptop-outline", "/yonetim/acik-oturumlar", "Cihazlar ve uzaktan çıkış (admin)", ["__admin_only"]),
  makeApp(MANAGEMENT_PALETTE, "kayitlar", "Kayıtlar", "Kayıtlar", "recording-outline", "/yonetim/kayitlar", "Yönetimle yapılan sesli aramaların kayıtları", ["messages.calls_view"]),
];

/**
 * "Raporlar" bölümü. Rapor merkezi, Görev raporu, Elit Lira raporları, Panel
 * hareketleri ve Açık oturumlar ekranları başka bir çalışmada yazılıyor; rotaları
 * (app/yonetim altında) oluştuğunda buraya satır eklenir:
 *   /yonetim/raporlar · /yonetim/gorev-raporu · /yonetim/elit-lira ·
 *   /yonetim/panel-hareketleri · /yonetim/acik-oturumlar
 */
export const REPORT_ADMIN_APPS: AdminApp[] = [
  makeApp(REPORT_PALETTE, "rapor-merkezi", "Rapor merkezi", "Raporlar", "bar-chart-outline", "/yonetim/raporlar", "Tüm raporlar tek yerde", ["analytics.view", "activity_logs.view", "career.view"]),
  makeApp(REPORT_PALETTE, "ziyaretci-analizi", "Ziyaretçi analizi", "Ziyaretçi", "analytics-outline", "/yonetim/ziyaretci-analizi", "Site trafiği ve kaynaklar", ["analytics.view"]),
  makeApp(REPORT_PALETTE, "uygulama-analizi", "Uygulama analizi", "Uygulama", "phone-portrait-outline", "/yonetim/uygulama-analizi", "Mobilde geçen süre, ekranlar ve oyunlar", ["analytics.view"]),
  makeApp(REPORT_PALETTE, "wrapped-analizi", "Wrapped analizi", "Wrapped", "sparkles-outline", "/yonetim/wrapped-analizi", "Yılın Özeti: gören, izleyen, paylaşan", ["analytics.view"]),
  makeApp(REPORT_PALETTE, "gorev-raporu", "Görev ve XP raporu", "Görevler", "trophy-outline", "/yonetim/gorev-raporu", "Görev tamamlama ve XP", ["career.view"]),
  makeApp(REPORT_PALETTE, "elit-lira", "Elit Lira raporları", "Elit Lira", "cash-outline", "/yonetim/elit-lira", "Ekonomi, kampanya, şüpheli hareketler", ["career.view"]),
  makeApp(REPORT_PALETTE, "panel-hareketleri", "Panel hareketleri", "Panel", "trending-up-outline", "/yonetim/panel-hareketleri", "Yönetim kullanımı (admin)", ["__admin_only"]),
  makeApp(REPORT_PALETTE, "islem-kayitlari", "İşlem kayıtları", "İşlemler", "list-outline", "/yonetim/islem-kayitlari", "Kim, ne zaman, ne yaptı", ["activity_logs.view"]),
];

export const ADMIN_APP_KEYS = { league: LEAGUE_APP.key, studio: STUDIO_APP.key } as const;

/** Yetkiye göre süz (yalnız görünürlük; asıl denetim sunucuda). */
export function visibleAdminApps(user: AuthUser | null | undefined, apps: AdminApp[]): AdminApp[] {
  if (!user) return [];
  return apps.filter((app) => hasAnyPermission(user, app.permission));
}
