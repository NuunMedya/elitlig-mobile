import { WEB_BASE_URL } from "../../config";
import { del, get, patch, post } from "../../http";

/**
 * İçerik havuzu = Tasarım Stüdyosu — içerik türü kataloğu, stüdyo projeleri ve
 * eski hazır içerik klasörleri.
 *
 * KATALOG: web'deki eski İçerik Havuzu (her türün ayrı düzenleme panelli
 * oluşturucusu) kaldırıldı; bütün türler artık web'de tek ortak editörde
 * (İçerik Stüdyosu, /icerik-havuzu/studyo/tasarim) üretilir. Şablonlar
 * istemcidedir (elitlig-client src/pages/content-pool/studio/core/templates.js);
 * burada o galerinin künyesi tutulur. Kimlikler stüdyo şablon kimlikleridir.
 *
 * `native` alanı olan türler mobilde de ÜRETİLİR: uygulamanın kendi paylaşım
 * stüdyosu (components/share/*) aynı veriyle 1080 px PNG çizer ve paylaşır.
 * Diğerleri web stüdyosunda açılır.
 *
 * ESKİ KİMLİKLER: klasörlerdeki eski hazır içerikler eski şablon kimliğiyle
 * kayıtlıdır (standings, fixtures-results, player-of-week…). `templateById`
 * bunları stüdyodaki karşılığına çözer; web de eski adresleri
 * (/icerik-havuzu/<eski-kimlik>?hazir=) stüdyoya yönlendirir.
 *
 * KLASÖRLER: elitlig-server routes/adminContentPool.js
 *   GET    /api/admin/content-pool/library               klasörler + içerikleri
 *   POST   /api/admin/content-pool/folders               { name, description? }
 *   PATCH  /api/admin/content-pool/folders/:id           { name?, description? }
 *   DELETE /api/admin/content-pool/folders/:id
 *   POST   /api/admin/content-pool/folders/:id/presets   { templateId, title, settings? }
 *   GET    /api/admin/content-pool/presets/:id           ayarlarıyla
 *   PATCH  /api/admin/content-pool/presets/:id           { title?, settings?, folderId? }
 *   DELETE /api/admin/content-pool/presets/:id
 * Görme: content.library.view | content.library.manage; yazma: content.library.manage.
 * Klasörü yalnız sahibi (ya da admin) değiştirir (`canEdit`).
 *
 * PROJELER: elitlig-server routes/adminStudio.js
 *   GET    /api/admin/studio/projects[?mine=1]           ekibin stüdyo projeleri (sahnesiz özet)
 * Yetki: content.pool.
 */

/** "comparison" ve "entity" eski katalogdandır; eski sürümlerle tür uyumu için duruyor. */
export type TemplateCategory = "match" | "rankings" | "player" | "team" | "weekly" | "announcement" | "comparison" | "entity";
export type TemplateSize = "portrait" | "story" | "square" | "youtube" | "youtube-hd";

/** Kategori sırası stüdyodaki (TEMPLATE_CATEGORIES) ile aynı. */
export const TEMPLATE_CATEGORY_LABELS: Record<TemplateCategory, string> = {
  match: "Maç",
  rankings: "Sıralama ve listeler",
  player: "Oyuncu",
  team: "Takım",
  weekly: "Haftanın Enleri",
  announcement: "Duyuru ve Etkileşim",
  comparison: "Karşılaştırmalar",
  entity: "Takım ve Oyuncu",
};

/** Katalogda gösterilen kategoriler (eskiler boş kaldığı için listelenmez). */
export const TEMPLATE_CATEGORY_ORDER: TemplateCategory[] = ["match", "rankings", "player", "team", "weekly", "announcement"];

export const TEMPLATE_SIZE_LABELS: Record<TemplateSize, string> = {
  portrait: "Gönderi",
  story: "Hikâye",
  square: "Kare",
  youtube: "Yatay",
  "youtube-hd": "YouTube HD",
};

/**
 * Mobilde üretim yolu:
 *   match           maç seç → maç günü / maç sonucu tasarımları (MatchShare)
 *   standings       puan durumu (LeagueShare "puan")
 *   players         oyuncu sıralamaları (LeagueShare "oyuncular")
 *   fixtures        sonuçlar / fikstür (LeagueShare "fikstur")
 *   weekly          Haftanın Enleri ekranının paylaşım stüdyosu
 *   player-compare  Oyuncu karşılaştırma ekranının paylaşım stüdyosu
 *   team-compare    Takım H2H ekranının paylaşım stüdyosu
 */
export type NativeKind = "match" | "standings" | "players" | "fixtures" | "weekly" | "player-compare" | "team-compare";

export interface ContentTemplate {
  id: string;
  name: string;
  category: TemplateCategory;
  description: string;
  sizes: TemplateSize[];
  featured?: boolean;
  /** Mobilde de üretilebiliyorsa yolu; yoksa web stüdyosunda açılır. */
  native?: NativeKind;
  /** Eski katalogdan; artık kullanılmıyor (tür uyumu için). */
  route?: string;
}

const SOCIAL: TemplateSize[] = ["portrait", "story", "square"];
const VIDEO: TemplateSize[] = ["youtube"];

/** Tasarım Stüdyosu galerisi (templates.js GALLERY_TEMPLATES, "Boş tuval" hariç). */
export const CONTENT_TEMPLATES: ContentTemplate[] = [
  { id: "match-day", name: "Maç Günü", category: "match", description: "İki logo, VS ve tarih şeridi.", sizes: SOCIAL, featured: true, native: "match" },
  { id: "result", name: "Maç Sonucu", category: "match", description: "Skor paneli, logolar ve golcüler.", sizes: SOCIAL, featured: true, native: "match" },
  { id: "goal", name: "Gol", category: "match", description: "Dev GOL yazısı önünde oyuncu kesimi.", sizes: SOCIAL, native: "match" },
  { id: "match-stats", name: "Maç Raporu", category: "match", description: "İki takımın sayıları karşılıklı çubuklarla.", sizes: SOCIAL, native: "match" },
  { id: "derby", name: "Derbi / Kilit Eşleşme", category: "match", description: "İki taraf karşı karşıya, ortada VS.", sizes: SOCIAL },
  { id: "countdown", name: "Geri Sayım", category: "match", description: "Maça kalan gün, dev rakamla.", sizes: SOCIAL, native: "match" },
  { id: "standings", name: "Puan Durumu", category: "rankings", description: "Tam puan tablosu: O, G, B, M, averaj, puan.", sizes: SOCIAL, featured: true, native: "standings" },
  { id: "top-scorers", name: "Oyuncu Listeleri", category: "rankings", description: "Gol, asist, rating… her sıralama tek şablonda. Ölçüt Veri sekmesinden seçilir; lider büyük, diğerleri liste.", sizes: SOCIAL, featured: true, native: "players" },
  { id: "matches", name: "Sonuçlar / Fikstür", category: "match", description: "Sonuçlar, fikstür ya da ikisi birden; günlere göre gruplu. Veri sekmesinden seçilir.", sizes: SOCIAL, featured: true, native: "fixtures" },
  { id: "mvp", name: "Maçın Oyuncusu", category: "match", description: "Maçın oyuncusu: kesim, puan rozeti ve maç istatistiği.", sizes: SOCIAL, native: "match" },
  { id: "player-card", name: "Oyuncu İstatistikleri", category: "player", description: "Sezon istatistikleri ve oyuncu kesimi.", sizes: SOCIAL },
  { id: "player-compare", name: "Oyuncu Head to Head", category: "player", description: "İki oyuncu, sezon sayıları karşılıklı.", sizes: SOCIAL, native: "player-compare" },
  { id: "welcome", name: "Hoş Geldiniz", category: "announcement", description: "Yeni takıma hoş geldin: logo, takım adı ve el yazısı karşılama.", sizes: SOCIAL },
  { id: "quote", name: "Oyuncu Sözü", category: "announcement", description: "Portre ve büyük alıntı.", sizes: SOCIAL },
  { id: "birthday", name: "Doğum Günü / Yıldönümü", category: "announcement", description: "Nice yıllara: oyuncu, konfeti ve el yazısı.", sizes: SOCIAL },
  { id: "team-card", name: "Takım İstatistikleri", category: "team", description: "Sıra, puan, galibiyet-mağlubiyet ve form.", sizes: SOCIAL },
  { id: "team-compare", name: "Takım Head to Head", category: "team", description: "İki takımın sezon sayıları karşılıklı.", sizes: SOCIAL, native: "team-compare" },
  { id: "team-of-week", name: "Haftanın 7'si", category: "weekly", description: "Saha dizilişinde haftanın karması ve puanları.", sizes: SOCIAL, featured: true, native: "weekly" },
  { id: "weekly-player", name: "Haftanın Oyuncusu", category: "weekly", description: "Yönetimin seçtiği haftanın oyuncusu, puanıyla.", sizes: SOCIAL, native: "weekly" },
  { id: "weekly-positions", name: "Mevkilerin Enleri", category: "weekly", description: "Kaleci, defans, orta saha ve forvetin enleri.", sizes: SOCIAL, native: "weekly" },
  { id: "announcement", name: "Resmî Açıklama", category: "announcement", description: "Büyük başlık bandı ve açıklama.", sizes: SOCIAL },
  { id: "player-stat", name: "Oyuncu Tek İstatistik", category: "player", description: "Tek bir sayıyı öne çıkarır: rekor, dönüm noktası, sezon özeti.", sizes: SOCIAL },
  { id: "transfer", name: "Transfer Duyurusu", category: "announcement", description: "Oyuncu fotoğrafı, transfer oku ve yeni takımın arması.", sizes: SOCIAL },
  { id: "on-this-day", name: "Bugün Tarihte", category: "announcement", description: "Geçmişte bugün: oyuncunun fotoğrafı, adı, olay ve sezon sayıları.", sizes: SOCIAL },
  { id: "guess-player", name: "Oyuncuyu Tahmin Et", category: "announcement", description: "Mozaikli fotoğraf, dev soru işareti ve ipucu kartları.", sizes: SOCIAL },
  { id: "fan-choice", name: "Taraftar Seçimi / A mı B mi?", category: "announcement", description: "İki oyuncu karşı karşıya; taraftar seçsin. Sezon sayıları çubuklarla.", sizes: SOCIAL },
  { id: "dream-seven", name: "Kendi İlk 7'ni Seç", category: "announcement", description: "Boş formalı saha: takipçiler hayalindeki ilk 7'yi yorumlara yazsın.", sizes: SOCIAL },
  { id: "youtube-cover", name: "YouTube Kapağı", category: "match", description: "1920 × 1080 maç kapağı: dev başlık, iki takım logosu, tarih, saat ve saha.", sizes: VIDEO },
  { id: "match-timeline", name: "Maçın Akışı", category: "match", description: "Skor ve dakika dakika goller, kartlar. Maç seçilince Reji verisinden dolar.", sizes: SOCIAL },
  { id: "match-lineups", name: "Maçın Kadroları", category: "match", description: "İki takımın ilk 7'si saha dizilişinde, dizilişleri ve yedekleriyle. Maç seçilince Reji verisinden dolar.", sizes: SOCIAL },
  { id: "team-matches", name: "Takımın Maçları", category: "team", description: "Seçilen takımın son maçları skorlarıyla ve sıradaki maçları. Takım seçilince siteden dolar.", sizes: SOCIAL },
  { id: "player-matches", name: "Oyuncunun Son Maçları", category: "player", description: "Oyuncunun maç maç rakibi, skoru, golleri ve puanı. Oyuncu seçilince siteden dolar.", sizes: SOCIAL },
  { id: "head-to-head-history", name: "Rekabet Geçmişi", category: "team", description: "İki takımın önceki karşılaşmaları: galibiyet / beraberlik sayıları ve maç maç skorlar. Takımlar seçilince siteden dolar.", sizes: SOCIAL, native: "team-compare" },
  { id: "team-ranking", name: "Takım Liderleri", category: "rankings", description: "Takımlar seçilen ölçüte göre: en golcü, en iyi savunma, en çok galibiyet, averaj… Puan tablosundan dolar.", sizes: SOCIAL },
  { id: "goal-vote", name: "Haftanın Golü Oylaması", category: "announcement", description: "Üç gol adayı yan yana (A / B / C); takipçiler yorumlara harf yazar. Adaylar siteden seçilir.", sizes: SOCIAL },
  { id: "weekly-carousel", name: "Haftanın Enleri", category: "weekly", description: "5 sayfalık kaydırmalı seri: Haftanın Oyuncusu, Mevkilerin Enleri, Haftanın Centilmeni, Haftanın Takımı ve Haftanın Karması.", sizes: SOCIAL, featured: true, native: "weekly" },
  { id: "match-news", name: "Maçın Haberi", category: "match", description: "Beş sayfalık kaydırmalı maç haberi: hikâye, maçın oyuncusu, Kare As, saha dizilimi ve istatistikler.", sizes: SOCIAL, featured: true },
  { id: "live-score", name: "Canlı Skor / Devre Arası", category: "match", description: "Devre arası ya da canlı skor güncellemesi: logolar, skor ve durum etiketi.", sizes: SOCIAL, native: "match" },
  { id: "match-poster", name: "Maç Afişi", category: "match", description: "Büyük fotoğraf üstünde başlık, logolar, tarih ve saha.", sizes: SOCIAL, native: "match" },
  { id: "sponsor", name: "Sponsor", category: "announcement", description: "Sponsor tanıtımı ya da teşekkürü: logo, ad ve kısa metin.", sizes: SOCIAL },
];

/** Eski İçerik Havuzu kimliği → stüdyo şablonu (web legacyPool.js MAP ile aynı). */
const LEGACY_TEMPLATE_IDS: Record<string, string> = {
  "fixtures-results": "matches",
  "match-report": "match-stats",
  "key-matchup": "derby",
  "most-valuable": "top-scorers",
  "city-statistics": "team-ranking",
  "weekly-awards": "weekly-carousel",
  "player-head-to-head": "player-compare",
  "team-head-to-head": "team-compare",
  "keeper-comparison": "player-compare",
  "attack-comparison": "team-compare",
  "defense-comparison": "team-compare",
  "last5-comparison": "team-compare",
  "team-statistics": "team-card",
  "team-performance": "team-card",
  "team-intro": "team-card",
  "player-statistics": "player-card",
  "player-intro": "player-card",
  "season-so-far": "player-card",
  "aura-portrait": "player-card",
  "player-performance": "player-stat",
  "record-broken": "player-stat",
  "career-milestone": "player-stat",
  "transfer-announcement": "transfer",
  "official-announcement": "announcement",
  "player-quote": "quote",
  "birthday-anniversary": "birthday",
  "daily-fixtures": "matches",
  "daily-results": "matches",
  "weekly-fixtures": "matches",
  "weekly-results": "matches",
  "assist-kings-auto": "top-scorers",
  "rating-leaders": "top-scorers",
  "statistics-leaders": "top-scorers",
  "best-performances": "top-scorers",
  "team-of-the-week": "team-of-week",
  "team-of-week-card": "team-of-week",
  "team-of-month": "team-of-week",
  "player-of-week": "weekly-player",
  "player-of-month": "weekly-player",
  "single-match-preview": "match-day",
};

/** Stüdyo kimliği ya da eski İçerik Havuzu kimliği → katalog kaydı. */
export const templateById = (id: string): ContentTemplate | null =>
  CONTENT_TEMPLATES.find((t) => t.id === id) ?? CONTENT_TEMPLATES.find((t) => t.id === LEGACY_TEMPLATE_IDS[id]) ?? null;

const STUDIO_PATH = "/icerik-havuzu/studyo/tasarim";

/** İçerik Stüdyosu (web) adresi; parametreler stüdyonun okuduğu sorgu dizesidir (sablon, hazir, project). */
export function studioWebUrl(params: Record<string, string | number | null | undefined> = {}): string {
  const query = Object.entries(params)
    .filter(([, value]) => value != null && value !== "")
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join("&");
  return `${WEB_BASE_URL}${STUDIO_PATH}${query ? `?${query}` : ""}`;
}

/**
 * Bir türün (ya da klasördeki hazır içeriğin) web stüdyosu adresi. Eski
 * kimlik verilirse stüdyodaki karşılığıyla açılır; hazır içerikte stüdyo
 * kayıtlı il, lig, takım ve oyuncu seçimini kendisi yükler (`hazir`).
 */
export function templateWebUrl(templateId: string, presetId?: number | null): string {
  const template = templateById(templateId);
  return studioWebUrl({ sablon: template?.id ?? null, hazir: presetId ?? null });
}

/* ===================== stüdyo projeleri ===================== */

export interface StudioProject {
  id: number;
  name: string;
  sizeId: string;
  city: string;
  folder: string;
  editorPick: boolean;
  isTemplate: boolean;
  thumbnailUrl: string;
  ownerName: string | null;
  canEdit: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

export const getStudioProjects = (mine = false) =>
  get<{ projects: StudioProject[] }>("/api/admin/studio/projects", mine ? { mine: 1 } : undefined, { retry: false }).then((d) => d.projects ?? []);

export const studioProjectWebUrl = (id: number) => studioWebUrl({ project: id });

/* ===================== klasörler ===================== */

export interface ContentPreset {
  id: number;
  folderId: number;
  templateId: string;
  title: string;
  sortOrder: number;
  createdBy: number | null;
  createdByName: string | null;
  updatedBy: number | null;
  updatedByName: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  settings?: Record<string, unknown>;
}

export interface ContentFolder {
  id: number;
  name: string;
  description: string;
  canEdit: boolean;
  ownerName: string | null;
  sortOrder: number;
  createdBy: number | null;
  createdByName: string | null;
  updatedByName: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  presets: ContentPreset[];
}

const BASE = "/api/admin/content-pool";
const enc = (value: number) => encodeURIComponent(String(value));

export const getContentLibrary = () =>
  get<{ folders: ContentFolder[] }>(`${BASE}/library`, undefined, { retry: false }).then((d) =>
    (d.folders ?? []).map((folder) => ({ ...folder, presets: folder.presets ?? [] }))
  );

export const createContentFolder = (body: { name: string; description?: string }) =>
  post<{ folder: ContentFolder }>(`${BASE}/folders`, body).then((d) => d.folder);

export const updateContentFolder = (id: number, body: { name?: string; description?: string }) =>
  patch<{ folder: ContentFolder }>(`${BASE}/folders/${enc(id)}`, body).then((d) => d.folder);

export const deleteContentFolder = (id: number) => del<{ message: string }>(`${BASE}/folders/${enc(id)}`);

export const createContentPreset = (folderId: number, body: { templateId: string; title: string; settings?: Record<string, unknown> }) =>
  post<{ preset: ContentPreset }>(`${BASE}/folders/${enc(folderId)}/presets`, body).then((d) => d.preset);

export const getContentPreset = (id: number) =>
  get<{ preset: ContentPreset }>(`${BASE}/presets/${enc(id)}`).then((d) => d.preset);

export const updateContentPreset = (id: number, body: { title?: string; folderId?: number; settings?: Record<string, unknown> }) =>
  patch<{ preset: ContentPreset }>(`${BASE}/presets/${enc(id)}`, body).then((d) => d.preset);

export const deleteContentPreset = (id: number) => del<{ message: string }>(`${BASE}/presets/${enc(id)}`);

/** Hazır içeriği (ayarlarıyla) başka bir klasöre kopyalar — web copyPreset ile aynı. */
export async function copyContentPreset(preset: ContentPreset, targetFolderId: number) {
  const full = await getContentPreset(preset.id);
  const sameFolder = targetFolderId === preset.folderId;
  return createContentPreset(targetFolderId, {
    templateId: preset.templateId,
    title: sameFolder ? `${preset.title} (kopya)`.slice(0, 160) : preset.title,
    settings: full?.settings ?? {},
  });
}
