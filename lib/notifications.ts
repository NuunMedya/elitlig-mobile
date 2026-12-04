/**
 * ElitLig Bildirim Altyapısı
 *
 * EAS Build (TestFlight/Production) sonrası aktif olur.
 * Expo Go'da push token çalışmaz; in-app bildirimler çalışır.
 *
 * ANDROID KANALLARI:
 * Uzak bildirimin hangi kanala düşeceği GÖNDERİM anında belirlenir; istemci
 * sonradan değiştiremez (arka planda gelen push'u expo-notifications native
 * tarafta karşılayıp gösterir, JS hiç çalışmaz). Bu yüzden kanal kimlikleri
 * sunucuyla BİREBİR aynı olmak zorundadır:
 * elitlig-server/services/NotificationService.js → channelFor(notification)
 *   match_goal                → "goal"
 *   diğer match_* (başladı, devre, sonuç, fikstür, hatırlatma) → "match"
 *   daily_quiz / arena        → "game"
 *   NEWS* türleri             → "news"
 *   diğer panel bildirimleri  → "panel"
 *   tanınmayan                → "default"
 * Bir kimlik burada yaratılmazsa o bildirim expo'nun İngilizce yedek kanalına
 * (expo_notifications_fallback_notification_channel) düşer — bu yüzden altı
 * kanalın hepsi açılır, "default" dahil.
 *
 * NEDEN GOL AYRI KANAL: kanal ayarları (ses, titreşim, "rahatsız etme"
 * istisnası) Android'de kullanıcının elindedir ve kanal yaratıldıktan sonra
 * kod değiştiremez. Ayrı kanal, üyeye "sadece golleri aç, gerisini sustur"
 * hakkını verir; tek kanalda bu ayrım mümkün değildi.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { PUSH_ASKED_KEY } from "@/lib/storage";
// Yalnız tip: dinamik import edilen expo-notifications modülünü açılışta yüklemez.
import type { AndroidImportance } from "expo-notifications";

/**
 * Android bildirim kanalları — kimlikler sunucudaki channelFor() ile aynı.
 *
 * `importance` expo-notifications `AndroidImportance` ölçeğidir:
 * NONE 2 · MIN 3 · LOW 4 · DEFAULT 5 · HIGH 6 · MAX 7.
 * Gol MAX: kullanıcının anında görmek istediği tek tür. Oyun ve haber LOW:
 * bildirim gölgesinde birikir ama titreşimle bölmez.
 */
export const CHANNELS = {
  GOAL:    { id: "goal",    name: "Goller",              importance: 7, vibration: [0, 120, 80, 120, 80, 240], silent: false },
  MATCH:   { id: "match",   name: "Maç Bildirimleri",    importance: 6, vibration: [0, 250, 250, 250],         silent: false },
  PANEL:   { id: "panel",   name: "Panel Bildirimleri",  importance: 5, vibration: [0, 200, 150, 200],         silent: false },
  /* Oyun ve haber SESSİZDİR: bildirim gölgesinde birikir, kullanıcıyı bölmez.
     Aynı kural ön planda `shouldPlaySoundFor` ile uygulanır. */
  GAME:    { id: "game",    name: "Oyun Hatırlatmaları", importance: 4, vibration: [0, 180],                   silent: true  },
  NEWS:    { id: "news",    name: "Haberler",            importance: 4, vibration: [0, 180],                   silent: true  },
  /* Sunucu tanımadığı bir tür için bu kanala düşer; yaratılmazsa o bildirim
     expo'nun İngilizce yedek kanalına gider. */
  DEFAULT: { id: "default", name: "Diğer Bildirimler",   importance: 5, vibration: [0, 250, 250, 250],         silent: false },
} as const;


/**
 * Bildirim türü. Ön plandaki ses kararı için kullanılır; Android kanalı
 * DEĞİLDİR (kanal gönderim anında sunucuda seçilir, bkz. dosya başlığı).
 */
export type NotifCategory = "GOAL" | "MATCH" | "PANEL" | "GAME" | "NEWS";

/* =============================================================================
   BİLDİRİMDEN ROTAYA
   -----------------------------------------------------------------------------
   Sunucu üç ayrı payload biçimi gönderir:

     1) Maç push'ları     services/matchNotifications.js
        { kind, match_id, team_id?, event_id?, minute?, home_score?, away_score? }
     2) Zamanlanmış işler services/scheduledNotifications.js
        { kind: "daily_quiz", date }
     3) Panel bildirimleri models/PanelNotification.js (afterCreate kancası)
        { notification_id, type, entity_type, entity_public_id }

   Çözümleme sırası: kind → entity_type → type öneki. entity_type, type'tan
   önce gelir çünkü daha dar bir sözleşmedir: TRANSFER_OFFER_NEEDS_APPROVAL ile
   TRANSFER_OFFER_RECEIVED aynı entity'ye işaret eder, ikisi de aynı ekranı açar.
   ========================================================================== */

/** expo-router `router.push()` bunu doğrudan kabul eder. */
export type NotifTarget = {
  pathname: string;
  params?: Record<string, string>;
};

/**
 * HEDEFLER — TEK MESAJLAŞMA KURALI (web ile aynı).
 *
 * Mesajlar sekmesi yalnız doğrudan yazışmadır (sohbet bildirimleri oraya).
 * Diğer bütün bildirimler üst çubuktaki zilin açtığı /bildirimler ekranına,
 * yönetime yapılan başvurular onun "Başvurularım" bölümüne, yönetim talepleri
 * Yönetim ▸ Talepler'e gider. Eski rotalar (/gelen-kutusu, /mesajlarim)
 * derin bağlantılar için yerinde duruyor; uygulama hedefe doğrudan gider.
 */
const INBOX_PATH = "/(tabs)/mesajlar";
const NOTIFICATIONS_BOX: NotifTarget = { pathname: "/bildirimler" };
const MANAGEMENT_BOX: NotifTarget = { pathname: "/bildirimler", params: { bolum: "basvurular" } };
const CHATS_BOX: NotifTarget = { pathname: INBOX_PATH, params: { bolum: "sohbetler" } };

/** Rotayı etkileyen oturum bağlamı. Maç talebi rolüne göre iki farklı ekrana gider. */
export interface NotifContext {
  isManagement?: boolean;
}

/** Boş/geçersiz kimlikleri eler. Number(null) === 0 tuzağına düşmez. */
function asId(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!text || text === "null" || text === "undefined" || text === "0") return null;
  return text;
}

/** services/matchNotifications.js'in ürettiği bütün kind değerleri. */
const MATCH_KINDS = new Set([
  "match_fixture",
  "match_reminder",
  "match_start",
  "match_goal",
  "match_card",
  "match_halftime",
  "match_result",
  "match_schedule",
]);

/** Canlı akış bildirimleri maç detayını doğrudan "Canlı" sekmesinde açar. */
const LIVE_MATCH_KINDS = new Set(["match_start", "match_goal", "match_card", "match_halftime"]);

/** Panel bildiriminin entity_type'ı — kanonik biçim büyük harf. */
function targetFromEntity(
  entityType: string,
  entityId: string | null,
  ctx: NotifContext
): NotifTarget | null {
  switch (entityType) {
    // Yönetim görevleri (services/todoNotifications.js): kart açık başlar.
    case "TODO":
      return entityId ? { pathname: "/yonetim/gorevler", params: { id: entityId } } : { pathname: "/yonetim/gorevler" };

    case "TRANSFER_OFFER":
      return entityId
        ? { pathname: "/teklif/[id]", params: { id: entityId } }
        : { pathname: "/tekliflerim" };

    case "CONTRACT":
      return entityId
        ? { pathname: "/sozlesme/[id]", params: { id: entityId } }
        : { pathname: "/sozlesmelerim" };

    // Takım itirazı (ceza dosyasından bağımsız başvuru): kurul değerlendirme
    // kutusuna, takım yetkilisi kendi başvuru ekranına gider.
    case "DISCIPLINE_APPEAL":
      return ctx.isManagement ? { pathname: "/yonetim/itirazlar" } : { pathname: "/takimim/itiraz" };

    // Maç / konu incelemesi: kurul inceleme ekranına, taraf savunma yazacağı
    // dosyalarım ekranına gider.
    case "DISCIPLINE_INQUIRY":
      return ctx.isManagement ? { pathname: "/yonetim/incelemeler" } : { pathname: "/cezalarim" };

    case "PENALTY":
      return entityId
        ? { pathname: "/ceza/[id]", params: { id: entityId } }
        : { pathname: "/cezalarim" };

    case "PANEL_MESSAGE":
      // entity_public_id burada thread id'sidir (String(root.thread_id || root.id)).
      return entityId
        ? { pathname: "/mesaj/[id]", params: { id: entityId } }
        : MANAGEMENT_BOX;

    case "MATCH_REQUEST":
      /* Aynı bildirim hem yönetime hem takım başkanına gider; ekran role göre
         ayrışır. BAŞKAN TARAFI DÜZELTİLDİ: hedef eskiden /takimim/mac-merkezi
         idi, ama maç talepleri orada DEĞİL — Maç Al ekranının "Taleplerim"
         sekmesinde yaşıyor. Bildirime dokunan başkan, talebiyle ilgisi olmayan
         bir maç listesine düşüyordu. */
      /* YÖNETİM TARAFI DÜZELTİLDİ: maç talepleri /yonetim/maclar'da değil,
         Saha Yönetimi'nin "Talepler" segmentinde yaşıyor. */
      return ctx.isManagement
        ? { pathname: "/yonetim/sahalar", params: { tab: "talepler" } }
        : {
            pathname: "/takimim/mac-al",
            params: { tab: "taleplerim", ...(entityId ? { request: entityId } : {}) },
          };

    // Sunucuda entity_type henüz yazılmıyor (teamJoinRequestService.js); eklendiğinde
    // burası çalışmaya başlar, eklenene dek type öneki devreye girer.
    case "TEAM_JOIN_REQUEST":
      return { pathname: "/davetler" };

    // "Maçınız oluşturuldu / kadro gir" ve "kadro bildirildi": takım yöneticisi
    // maç kadrosu ekranına, yönetim maç listesine düşer.
    case "MATCH":
      return ctx.isManagement
        ? { pathname: "/yonetim/maclar" }
        : entityId
          ? { pathname: "/takimim/mac/[matchId]", params: { matchId: entityId } }
          : { pathname: "/takimim/mac-merkezi", params: { tab: "yaklasan" } };

    case "SEASON":
      return { pathname: "/takimim/kadro", params: { gorunum: "sezon" } };

    /* Transfer ilanı (services/transfer/listingService.js → TRANSFER_LISTING_CREATED):
       kimlik bir OYUNCU kimliğidir, teklif değil. Eskiden TRANSFER_ öneki bunu
       /teklif/<oyuncu> diye açıyor, ekran hiç yüklenmiyordu. */
    case "PLAYER":
      return entityId ? { pathname: "/oyuncu/[id]", params: { id: entityId } } : null;

    /* Gecikmiş ekipman iadesi (services/equipment/notify.js → TODO_EQUIPMENT_OVERDUE):
       kimlik ekipman kalemidir, görev kartı değil. Uygulamada ekipman ekranı
       olmadığından görev panosu kimliksiz açılır (yanlış kartı açmaz). */
    case "EQUIPMENT":
      return { pathname: "/yonetim/gorevler" };

    default:
      return null;
  }
}

/**
 * Panel bildirim türü önekleri.
 *
 * Sıra önemlidir: ilk eşleşen kazanır. Önek eşlemesi, sunucuya yeni bir
 * TRANSFER_ veya PENALTY_ türü eklendiğinde bu dosyanın güncellenmesini
 * gerektirmez — constants/notificationPreferences.js'deki
 * NOTIFICATION_TYPE_PREFIXES ile aynı mantık.
 */
const TYPE_PREFIX_TARGETS: ReadonlyArray<
  readonly [string, (entityId: string | null, ctx: NotifContext) => NotifTarget]
> = [
  ["TODO_", (id) => (id ? { pathname: "/yonetim/gorevler", params: { id } } : { pathname: "/yonetim/gorevler" })],
  ["TRANSFER_", (id) => (id ? { pathname: "/teklif/[id]", params: { id } } : { pathname: "/tekliflerim" })],
  ["OFFER_", (id) => (id ? { pathname: "/teklif/[id]", params: { id } } : { pathname: "/tekliflerim" })],
  ["CONTRACT_", (id) => (id ? { pathname: "/sozlesme/[id]", params: { id } } : { pathname: "/sozlesmelerim" })],
  // Tam ad önekten önce: itirazın id'si bir ceza dosyası değildir.
  ["DISCIPLINE_INQUIRY_", (_id, ctx) => (ctx.isManagement ? { pathname: "/yonetim/incelemeler" } : { pathname: "/cezalarim" })],
  ["PENALTY_APPEAL_", (_id, ctx) => (ctx.isManagement ? { pathname: "/yonetim/itirazlar" } : { pathname: "/takimim/itiraz" })],
  ["PENALTY_", (id) => (id ? { pathname: "/ceza/[id]", params: { id } } : { pathname: "/cezalarim" })],
  ["PANEL_MESSAGE", (id) => (id ? { pathname: "/mesaj/[id]", params: { id } } : MANAGEMENT_BOX)],
  ["TEAM_INVITE", () => ({ pathname: "/davetler" })],
  ["TEAM_APPLICATION", () => ({ pathname: "/davetler" })],
  ["MATCH_REQUEST", (id, ctx) => targetFromEntity("MATCH_REQUEST", id, ctx) ?? NOTIFICATIONS_BOX],
  ["MATCH_", (id, ctx) => targetFromEntity("MATCH", id, ctx) ?? NOTIFICATIONS_BOX],
  ["ROSTER_RULES_", () => ({ pathname: "/takimim/kadro", params: { gorunum: "sezon" } })],
  // Müsaitlik: hatırlatma her zaman takımın kendi haftalık takvimine; diğer
  // kartlar yönetimde takım müsaitliği ekranına, takımda kendi takvimine.
  ["TEAM_AVAILABILITY_REMINDER", () => ({ pathname: "/takimim/musaitlik" })],
  ["TEAM_AVAILABILITY_", (_id, ctx) =>
    ctx.isManagement ? { pathname: "/yonetim/musaitlik" } : { pathname: "/takimim/musaitlik" }],
  // Haftanın enleri yayınlandı: seçili ligin ödül ekranı.
  ["WEEKLY_AWARD_SET", () => ({ pathname: "/haftanin-enleri" })],
  // Şifre sıfırlama talebi yönetime gider; kodu verilecek üye Kullanıcılar
  // modülünde. Yönetim dışı bir hesaba düşerse kilit ekranı yerine gelen kutusu.
  ["PASSWORD_RESET", (_id, ctx) =>
    ctx.isManagement
      ? { pathname: "/yonetim/uyeler" }
      : NOTIFICATIONS_BOX],
  // Hesap/üyelik akışları kendi ekranına sahip değil; bildirim merkezinde okunur.
  ["MEMBERSHIP_", () => (NOTIFICATIONS_BOX)],
  ["ACCOUNT_REQUEST_", () => (NOTIFICATIONS_BOX)],
  ["TEAM_TRANSFER", () => (NOTIFICATIONS_BOX)],
] as const;

/**
 * Bildirime dokunulunca gidilecek hedef.
 *
 * Hiçbir zaman hata fırlatmaz: tanınmayan bir payload yüzünden uygulama
 * açılışta çökmemeli. Çözümlenemeyen bildirimde null döner ve uygulama normal
 * açılışını yapar.
 */
export function routeFromNotif(
  data: Record<string, unknown> | null | undefined,
  ctx: NotifContext = {}
): NotifTarget | null {
  if (!data || typeof data !== "object") return null;

  /* ---------- 1) Maç kaynaklı push'lar ---------- */
  const kind = String(data.kind ?? "").trim().toLowerCase();

  if (MATCH_KINDS.has(kind)) {
    const matchId = asId(data.match_id ?? data.id);
    // Maç kimliği yoksa Maçlar sekmesi. `/(tabs)` artık Genel Bakış'a
    // düşüyor; maç bildirimi maç listesine gitmeli, özete değil.
    if (!matchId) return { pathname: "/(tabs)/skorlar" };
    return {
      pathname: "/mac/[id]",
      params: { id: matchId, tab: LIVE_MATCH_KINDS.has(kind) ? "canli" : "ozet" },
    };
  }

  /* ---------- 2) Oyun ve zamanlanmış push'lar ---------- */
  if (kind === "daily_quiz" || kind === "daily_challenge") return { pathname: "/gunun" };
  if (kind === "arena_reminder") return { pathname: "/arena" };
  if (kind === "kimbu_reminder") return { pathname: "/kimbu" };
  if (kind === "slalom_reminder") return { pathname: "/slalom" };
  if (kind === "sektir_reminder") return { pathname: "/sektir" };
  if (kind === "game" || kind === "game_reminder") return { pathname: "/(tabs)/oyunlar" };
  if (kind === "leaderboard") return { pathname: "/siralama" };

  /* ---------- 3) Takip: takım transferi (services/followNotifications.js) ---------- */
  if (kind === "team_transfer") {
    const playerId = asId(data.player_id);
    if (playerId) return { pathname: "/oyuncu/[id]", params: { id: playerId } };
    const teamId = asId(data.team_id);
    return teamId ? { pathname: "/takim/[id]", params: { id: teamId } } : NOTIFICATIONS_BOX;
  }

  /* ---------- 3b) Haber push'u ---------- */
  if (kind === "news") {
    const newsId = asId(data.news_id ?? data.news_public_id ?? data.entity_public_id ?? data.id);
    return newsId
      ? { pathname: "/haber/[id]", params: { id: newsId } }
      : { pathname: "/(tabs)/ligler", params: { tab: "haberler" } };
  }

  /* ---------- 4) Sohbet push'ları (services/chat) ---------- */
  const pushType = String(data.type ?? "").trim().toUpperCase();

  /* Penaltı düellosu (services/duel/duelService.js): davet, kabul, ret. */
  if (pushType.startsWith("DUEL_")) {
    const duelId = asId(data.duel_id);
    return duelId ? { pathname: "/duello/[id]", params: { id: duelId } } : { pathname: "/duello" };
  }
  if (pushType === "CHAT_MESSAGE" || pushType === "CALL_INCOMING") {
    const conversationId = asId(data.conversation_id);
    return conversationId
      ? { pathname: "/sohbet/[id]", params: { id: conversationId } }
      : CHATS_BOX;
  }

  /* ---------- 5) Panel bildirimleri ---------- */
  const entityType = String(data.entity_type ?? "").trim().toUpperCase();
  const entityId = asId(data.entity_public_id);

  /* Yönetim talepleri (services/chat/managementInbox.js → management_requests):
     artık sohbette değil Talepler onay merkezinde. Üye ekranına (ör. /teklif)
     değil Yönetim ▸ Talepler'e gidilir. */
  if (String(data.audience ?? "").toLowerCase() === "management") {
    return { pathname: "/yonetim/talepler" };
  }

  /* Serbest kalma izni: kart oyuncunun MEVCUT takımına gelir. O takım teklif
     belgesini göremez (sunucu 403 — teklif başka takımın), bu yüzden belgeye
     değil izin ekranına gidilir. */
  const panelType = String(data.type ?? "").trim().toUpperCase();
  if (panelType === "TRANSFER_RELEASE_REQUESTED" && entityId) {
    return { pathname: "/transfer-izni/[id]", params: { id: entityId } };
  }

  const byEntity = targetFromEntity(entityType, entityId, ctx);
  if (byEntity) return byEntity;

  const type = String(data.type ?? "").trim().toUpperCase();
  if (type) {
    const match = TYPE_PREFIX_TARGETS.find(([prefix]) => type.startsWith(prefix));
    if (match) return match[1](entityId, ctx);
    // Tanınmayan panel türü: bildirim merkezi her zaman geçerli bir liman.
    return NOTIFICATIONS_BOX;
  }

  return null;
}

/* ---------- yardımcılar ---------- */

/** Giriş zorunlu rotalar. Misafir bir bildirime dokunursa önce /giris'e uğrar. */
const AUTH_REQUIRED_PREFIXES = [
  "/sohbet",
  "/tekliflerim",
  "/teklif",
  "/sozlesmelerim",
  "/sozlesme",
  "/transfer-izni",
  "/cezalarim",
  "/ceza",
  "/mesajlarim",
  INBOX_PATH,
  "/mesaj",
  "/davetler",
  "/bildirimler",
  "/bildirim-tercihleri",
  "/takimim",
  "/yonetim",
  "/hesabim",
  "/oyuncum",
  "/duello",
];

export function requiresAuth(target: NotifTarget): boolean {
  return AUTH_REQUIRED_PREFIXES.some(
    (prefix) => target.pathname === prefix || target.pathname.startsWith(`${prefix}/`)
  );
}

/**
 * Bildirime DOKUNULUNCA gidilecek hedef — oturum durumu dahil.
 *
 * Misafir (oturumu kapalı) kullanıcı korumalı bir hedefe giden bildirime
 * dokunursa doğrudan o ekrana değil giriş ekranına gider; korumalı ekran
 * oturumsuz açıldığında boş / hata durumunda kalıyordu.
 */
export function tapTargetFromNotif(
  data: Record<string, unknown> | null | undefined,
  ctx: NotifContext & { signedIn: boolean }
): NotifTarget | null {
  const target = routeFromNotif(data, ctx);
  if (!target) return null;
  if (!ctx.signedIn && requiresAuth(target)) return { pathname: "/giris" };
  return target;
}

/** Okundu işaretlemek için: panel bildirimlerinde notification_id bulunur. */
export function notificationIdFromNotif(
  data: Record<string, unknown> | null | undefined
): number | null {
  const raw = Number(data?.notification_id);
  return Number.isInteger(raw) && raw > 0 ? raw : null;
}

/**
 * Bildirimin türünü payload'dan çıkarır.
 *
 * Yalnızca uygulama ÖN PLANDAYKEN ses çalınıp çalınmayacağına karar vermek için
 * kullanılır. Android kanalını belirlemez; sunucu kategori bazlı channelId
 * göndermeye başlarsa eşleme buradan birebir kopyalanmalıdır (bkz. dosya başlığı).
 */
export function categoryForNotif(data: Record<string, unknown> | null | undefined): NotifCategory {
  const kind = String(data?.kind ?? "").toLowerCase();
  // Gol önce bakılır: kendi türü var, MATCH'e düşmemeli.
  if (kind === "match_goal") return "GOAL";
  if (MATCH_KINDS.has(kind)) return "MATCH";
  if (kind === "news") return "NEWS";
  if (kind) return "GAME";
  /* `kind` YOKSA bu bir PANEL bildirimidir (mesaj, teklif, sözleşme, ceza,
     davet). Panel yükü `kind` değil `type`/`entity_type` taşır; bu dalın
     "PANEL" dönmesi kaza değil, sözleşmenin kendisidir. */
  return "PANEL";
}

/**
 * BU BİLDİRİM SES ÇIKARMALI MI — tek karar yeri.
 *
 * NEDEN AYRI FONKSİYON: bu kararı iki yer veriyordu ve İKİSİ AYNI FİKİRDE
 * DEĞİLDİ. Ön plan handler'ı `categoryForNotif`e bakıp GAME/NEWS dışındaki
 * her şeyi sesli çalıyordu; yerel köprü ise (hooks/useNotificationBridge.ts)
 * `categoryForNotif({ type: item.type }) === "GOAL"` yazıyordu.
 *
 * O İFADE HİÇBİR ZAMAN DOĞRU OLAMAZDI: `categoryForNotif` yalnız `kind`
 * okur, köprü ise `type` veriyordu. `kind` daima undefined kaldığı için
 * fonksiyon her seferinde "PANEL" dönüyor, karşılaştırma her seferinde false
 * oluyordu — yani KÖPRÜDEN GEÇEN HER BİLDİRİM SESSİZDİ. Panel bildirimleri
 * (mesajlar dahil) bu köprüden geçtiği için kullanıcı mesaj geldiğinde hiçbir
 * ses duymuyordu.
 *
 * KURAL: sessiz olan yalnız OYUN ve HABER'dir. Gol, maç olayı ve panel
 * bildirimi (mesaj, teklif, sözleşme, ceza) kullanıcının o an bilmesi
 * gereken şeylerdir ve ses çıkarır.
 */
export function shouldPlaySoundFor(data: Record<string, unknown> | null | undefined): boolean {
  const category = categoryForNotif(data);
  return category !== "GAME" && category !== "NEWS";
}

/** Bildirim izni iste + token al (EAS Build sonrası çalışır) */
/**
 * Push kaydının SONUCU — neden çalışmadığı ekranda gösterilebilsin diye.
 *
 * Eskiden bu fonksiyon her hatayı yutup `null` dönüyordu; "bildirim gelmiyor"
 * şikâyetinde izin mi reddedildi, Expo Go'da mı çalışılıyor, token mu alınamadı,
 * sunucuya mı yazılamadı ayırt edilemiyordu. Artık her durum adlandırılmıştır ve
 * Bildirim Tercihleri ekranı bunu kullanıcıya gösterir.
 */
export type PushRegistrationState =
  | "hazir"           // token alındı
  | "izin-yok"        // kullanıcı bildirimlere izin vermedi
  | "simulator"       // gerçek cihaz değil (emülatör/simülatör)
  | "expo-go"         // Expo Go: uzak bildirim desteklenmiyor, derleme gerekir
  | "proje-yok"       // EAS projectId okunamadı
  | "fcm-yok"         // Android derlemesinde Firebase (google-services.json) yok
  | "hata";           // beklenmeyen hata

export interface PushRegistration {
  state: PushRegistrationState;
  token: string | null;
  /** Kullanıcıya gösterilecek Türkçe açıklama. */
  message: string;
  /** Geliştirici için ham hata metni. */
  detail?: string;
}

/**
 * Expo Go'da uzak bildirim SDK 53'ten beri desteklenmiyor: token istendiğinde
 * modül hata fırlatır. Bunu "kurulum hatası" gibi göstermek yanıltıcı olurdu.
 */
/**
 * Android'de token Firebase üzerinden alınır. Derlemeye google-services.json
 * girmediyse (app.config.js → android.googleServicesFile) hata metni Firebase'i
 * anar. Bu bir ağ sorunu DEĞİLDİR, tekrar denemek düzeltmez: derleme eksiktir.
 * Eskiden bu durum "internet bağlantınızı kontrol edin" diye gösteriliyordu.
 */
function isMissingFirebase(detail: string): boolean {
  return Platform.OS === "android" && /FirebaseApp|fcm-credentials|google-services/i.test(detail);
}

function isExpoGo(): boolean {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Constants = require("expo-constants").default;
    return Constants?.appOwnership === "expo" || Constants?.executionEnvironment === "storeClient";
  } catch {
    return false;
  }
}

/**
 * İzin penceresi ne zaman açılsın?
 *   "always"  kullanıcı bir düğmeye bastı (sihirbaz, Bildirim tercihleri)
 *   "once"    kendiliğinden kayıt (giriş): daha önce hiç sorulmadıysa sor
 *   "never"   kendiliğinden kayıt (ön plana geliş): asla sorma
 *
 * NEDEN: kayıt uygulama her ön plana geldiğinde çalışır. İzni reddetmiş bir
 * kullanıcıya Android'de pencere ikinci kez, yani uygulamaya her dönüşünde
 * yeniden çıkabiliyordu. Kendiliğinden kayıt artık en çok bir kez sorar.
 */
export type PushPrompt = "always" | "once" | "never";

/** Bu çağrıda izin penceresi açılabilir mi? */
export function mayPromptForPush(prompt: PushPrompt, alreadyAsked: boolean): boolean {
  if (prompt === "always") return true;
  if (prompt === "never") return false;
  return !alreadyAsked;
}

/** Bildirim izni iste (kurala göre), kanalları kur, Expo push token'ı al. */
export async function registerForPush(prompt: PushPrompt = "always"): Promise<PushRegistration> {
  try {
    const Notifications = await import("expo-notifications");
    const Device = await import("expo-device");

    if (!Device.isDevice) {
      return {
        state: "simulator",
        token: null,
        message: "Emülatörde push bildirimi çalışmaz. Gerçek bir cihazda deneyin.",
      };
    }

    const { status: existing } = await Notifications.getPermissionsAsync();
    let finalStatus = existing;
    if (existing !== "granted") {
      const alreadyAsked = (await AsyncStorage.getItem(PUSH_ASKED_KEY).catch(() => null)) === "1";
      if (mayPromptForPush(prompt, alreadyAsked)) {
        await AsyncStorage.setItem(PUSH_ASKED_KEY, "1").catch(() => undefined);
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
    }

    if (finalStatus !== "granted") {
      return {
        state: "izin-yok",
        token: null,
        message:
          "Bildirim izni verilmedi. Telefon ayarlarından Elitlig için bildirimlere izin verin.",
      };
    }

    // Android kanal kurulumu. Kimlikler sunucunun gönderdiği channelId ile
    // birebir aynı olmalı; ayrışan bir kimlik expo'nun yedek kanalına düşer ve
    // kullanıcının o kategori için yaptığı ayar hiçbir işe yaramaz.
    if (Platform.OS === "android") {
      await Promise.all(
        Object.values(CHANNELS).map((channel) =>
          Notifications.setNotificationChannelAsync(channel.id, {
            name: channel.name,
            importance: channel.importance as AndroidImportance,
            vibrationPattern: [...channel.vibration],
            /* SES VE TİTREŞİM AÇIKÇA YAZILIR. Kanal oluşturulurken `sound`
               verilmezse expo-notifications `setSound` çağrısını hiç yapmaz
               ve kanal Android'in o sürümdeki varsayılanına bırakılır;
               `enableVibrate` verilmezse titreşim deseni yazılmış olsa bile
               kanal titremeyebilir. İkisini de yazmak, "bildirim geldi ama
               ses yok" durumunu cihaz sürümüne bırakmaz.

               SESSİZ OLANLAR: oyun ve haber. Kural `shouldPlaySoundFor` ile
               birebir aynıdır — kanal (arka plan) ile handler (ön plan) aynı
               şeyi söylemeli.

               ANDROID KANALLARI DEĞİŞMEZ: bir kanal bir kez oluşturulduktan
               sonra uygulama onun sesini/önemini DEĞİŞTİREMEZ; yalnız
               kullanıcı sistem ayarlarından değiştirebilir. Bu yüzden bu
               ayarlar yalnız TEMİZ KURULUMLARDA yürürlüğe girer. Mevcut
               kurulumlarda kanal ayarı bozuksa kullanıcının uygulama
               bildirim ayarlarından düzeltmesi gerekir. */
            sound: channel.silent ? null : "default",
            enableVibrate: true,
          }).catch(() => undefined)
        )
      );
    }

    const Constants = (await import("expo-constants")).default;
    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;

    if (!projectId) {
      return {
        state: "proje-yok",
        token: null,
        message:
          "Uygulama kimliği (EAS projectId) okunamadı; bu derlemede push bildirimi alınamaz.",
      };
    }

    const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });
    return {
      state: "hazir",
      token: tokenData.data,
      message: "Bildirimler açık. Bu cihaz bildirim almaya hazır.",
    };
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    if (isExpoGo()) {
      return {
        state: "expo-go",
        token: null,
        message:
          "Expo Go uygulamasında push bildirimi desteklenmiyor. Bildirimleri görmek için " +
          "uygulamanın kendi derlemesini (APK / TestFlight) yükleyin.",
        detail,
      };
    }
    if (isMissingFirebase(detail)) {
      return {
        state: "fcm-yok",
        token: null,
        message:
          "Bu sürümde Android anlık bildirim altyapısı (Firebase) eksik. Bildirimler yalnız " +
          "uygulama açıkken görünür; uygulamanın güncel sürümünü yükleyin.",
        detail,
      };
    }
    return {
      state: "hata",
      token: null,
      message: "Bildirim kaydı yapılamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.",
      detail,
    };
  }
}

/**
 * Eski imza — yalnızca token döndürür.
 * Yeni kod `registerForPush()` kullanmalı; bu sarmalayıcı çağrı yerlerini kırmamak içindir.
 */
export async function registerForPushNotifications(): Promise<string | null> {
  return (await registerForPush()).token;
}

/** Bildirim handler'larını kur (ön planda iken banner + ses) */
export async function setupNotificationHandlers(): Promise<void> {
  try {
    const Notifications = await import("expo-notifications");

    Notifications.setNotificationHandler({
      handleNotification: async (notif) => {
        const data = notif.request.content.data as Record<string, unknown> | undefined;
        // Ses kararı TEK YERDEN gelir; köprü de aynı fonksiyonu kullanır.
        return {
          shouldShowAlert: true,
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: shouldPlaySoundFor(data),
          shouldSetBadge: true,
        };
      },
    });
  } catch {
    // Expo Go'da sessizce geç
  }
}

/**
 * Bu bildirim UZAK push mı (Expo → FCM/APNs), yoksa yerel köprünün kendi
 * gösterdiği bir bildirim mi?
 *
 * Uzak bildirimin tetikleyicisi `{ type: "push" }`'tur; köprü ise yükünde
 * `source: "bridge"` taşır. İkisi birlikte bakılır: köprü bildirimi hiçbir
 * zaman "push çalışıyor" kanıtı sayılmamalı, yoksa köprü kendi gösterdiğini
 * görüp susar ve push hiç çalışmayan cihazda bildirim tamamen kaybolurdu.
 */
export function isRemoteNotification(notification: {
  request: { trigger?: unknown; content: { data?: unknown } };
} | null | undefined): boolean {
  if (!notification) return false;
  const data = notification.request.content.data as Record<string, unknown> | undefined;
  if (data?.source === "bridge") return false;
  const trigger = notification.request.trigger as { type?: unknown } | null | undefined;
  return trigger?.type === "push";
}
