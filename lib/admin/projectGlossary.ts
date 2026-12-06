/**
 * PROJELER SÖZLÜĞÜ ("?" yardım balonlarının metinleri).
 *
 * Web ile AYNI metinler kullanılır (PROJE_TASARIM_BRIEF ortak sözlüğü); biri
 * değişirse ikisi birlikte değişir. `abbr` kısaltmanın açılımıdır, `example`
 * kısa örnektir. Anahtarlar `HelpTip term="..."` ve `FieldDef.help` ile
 * kullanılır.
 */

export interface GlossaryEntry {
  /** Etikette görünen terim ("… nedir?" erişilebilirlik etiketi buradan gelir). */
  term: string;
  /** Kısaltmanın açılımı (yalnız KPI gibi kısaltmalarda). */
  abbr?: string;
  body: string;
  example?: string;
}

export const GLOSSARY = {
  summary: { term: "Amaç / özet", body: "Projenin neden yapıldığını 1–2 cümleyle anlatır. Ekibin herkesin aynı hedefi görmesi içindir." },
  organizer: { term: "Organizatör / marka", body: 'Projeyi düzenleyen marka veya kurum (ör. "ElitLig"). Proje takviminde proje adının altında "ElitLig · Ankara" olarak görünür.' },
  period_dates: { term: "Başlangıç / bitiş tarihi", body: "Projenin tüm sürecinin ilk ve son günü. Tarihler sekmesine dönem girdiysen otomatik dolar." },
  event_date: { term: "Etkinlik / ana gün", body: "Projenin asıl gerçekleştiği gün (turnuva açılışı, final, lansman). Boşsa Organizasyon döneminin başlangıcı kullanılır." },
  key_dates: { term: "Önemli tarihler", body: 'Süreçteki kritik günler (kayıt kapanışı, kura çekimi…). Tarihler sekmesindeki dönemler buraya "Tarihler\'den" olarak gelir.' },
  venue: { term: "Mekân", body: 'Etkinliğin yapılacağı tesis veya saha (ör. "ODTÜ Halı Saha").' },
  city: { term: "Şehir", body: "Etkinliğin yapılacağı şehir; takvimde organizatörün yanında görünür." },
  audience: { term: "Hedef kitle", body: 'Projeyle kime ulaşmak istediğinin genel tarifi (ör. "Ankara\'daki üniversite öğrencileri").' },
  segments: {
    term: "Kitle segmentleri",
    body: "Hedef kitlenin daha küçük, ayrı ayrı ele alınacak grupları. Her segmente farklı duyuru, fiyat ya da kanal planlanabilir.",
    example: '"Kurumsal şirket takımları", "Üniversite takımları", "Lise öğrencileri". "Segment ekle" ile her grubu ayrı bir satır olarak yazarsın.',
  },
  age: { term: "Yaş aralığı", body: "Hedeflenen katılımcıların yaş sınırları (ör. 18–35)." },
  expected: { term: "Beklenen katılımcı / takım", body: "Kaç kişi ya da takım katılmasını beklediğin. Sonradan gerçekleşenle karşılaştırılır." },
  kpi: {
    term: "KPI",
    body: 'KPI (Key Performance Indicator, Temel Performans Göstergesi): Projenin başarısını sayıyla ölçtüğün hedeflerdir. Her KPI\'nın bir adı, hedef değeri ve birimi vardır; proje bitince "gerçekleşen" değer girilir ve hedefle karşılaştırılır.',
    example: '"Kayıtlı takım: 32 takım", "Instagram erişimi: 50.000 kişi", "Sponsor geliri: 200.000 ₺". "KPI ekle" ile yeni bir ölçülebilir hedef eklersin.',
  },
  success: { term: "Başarı ölçütleri", body: 'Sayıyla ölçülmesi zor ama projenin başarılı sayılması için gereken koşullar (ör. "Tüm maçlar zamanında başladı", "Sponsor memnun kaldı").' },
  budget_limit: { term: "Bütçe tavanı", body: "Bu proje için harcanabilecek en yüksek tutar. Maliyetler bunu aşarsa uyarı görürsün." },
  revenue_target: { term: "Gelir hedefi", body: "Projeden elde edilmesi hedeflenen toplam gelir (kayıt ücretleri, bilet, sponsorluk dahil)." },
  sponsorship_target: { term: "Sponsorluk hedefi", body: "Gelir hedefinin sponsorlardan gelmesi beklenen kısmı." },
  stakeholders: { term: "Paydaşlar", body: 'Projede rolü olan kişi ve kurumlar (sponsor, belediye, tesis, partner). "Ad – rol" biçiminde yazılır.' },
  risks: { term: "Riskler", body: 'Projeyi aksatabilecek durumlar. Her riskin olasılığı, etkisi ve önlemi yazılır (ör. "Yağmur – maçlar ertelenir – kapalı saha yedekte").' },
  review: { term: "Değerlendirme", body: "Proje bittikten sonra nasıl geçtiği ve öğrenilenler. Sonraki projelerde tekrar etmemek için yazılır." },
  completeness: { term: "Doluluk", body: "Künyede doldurulmuş zorunlu alanların oranı. %100 olunca künye tamamdır." },
  stage: { term: "Evre (aşama)", body: "Projenin yaşam döngüsünde nerede olduğu: Fikir → Planlama → Hazırlık → Yürütme → Kapanış." },
  timeline: {
    term: "Proje takvimi",
    body: "Bütün projelerin dönemlerini tek bir zaman çizgisinde gösterir; her proje tek satırdır. Hangi projenin ne zaman yoğun olduğunu, nerede çakıştığını bir bakışta görürsün. Kırmızı çizgi bugündür.",
    example: 'Bir dönemin parçasına dokunursan ayrıntısı açılır; üstteki "Hafta / Ay / Çeyrek / Yıl" ile yakınlaşır, "Bugün" ile bugüne dönersin.',
  },
  period: { term: "Dönem", body: "Tarihler sekmesinde başlangıcı ve bitişi olan süreç parçası (Hazırlık, Kayıt, Play-Off…)." },
  milestone: { term: "Kilometre taşı", body: "Tek bir güne bağlı önemli olay (Final, Kura çekimi). Takvimde elmas olarak görünür." },
  dashed: { term: "Kesikli çizgi", body: "Proje takviminde aynı projenin iki dönemi aynı tarihlere denk geliyorsa çakışan aralık kesikli gösterilir." },
  lead: { term: "Aday (lead)", body: "Projeye katılma ihtimali olan kişi ya da kurum (sponsor, takım, tesis…). Aday olarak kaydedilir, görüşmeler takip edilir, anlaşılınca projeye dahil edilir." },
  portfolio: { term: "Portföy", body: "Tüm projelerinin tek bakışta özeti: hangi projede ne kadar iş bitti, kaç adım gecikti, bütçe nerede." },
  followup: { term: "Takip", body: "Tüm projelerinde bugün yapman gereken aramalar, sana atanan adımlar ve cevap bekleyen sorular tek yerde toplanır." },
  contact: { term: "Aranacak kişi", body: "Bugün aranması gereken aday. Görüşme sonucunu girdikçe bir sonraki arama günü kendiliğinden ayarlanır; tarihi gelenler Takip ekranında görünür." },
  step: { term: "Adım", body: 'Projede yapılması gereken tek bir iş (ör. "Hakem listesini kesinleştir"). Sorumlusu ve son tarihi olur; bitince işaretlenir.' },
  owner: { term: "Sorumlu", body: "Bir adımı ya da riski takip etmekten sorumlu kişi. Sorumlu kişinin Takip ekranında görünür." },
  cost_items: { term: "Maliyet kalemleri", body: "Projenin harcama ve gelir satırları (saha kirası, hakem ücreti, kayıt geliri…). Birim fiyat ve miktardan toplam hesaplanır; katılımcı ya da takım başı kalemler beklenen sayıyla çarpılır." },
  proposal: { term: "Teklif", body: "Bir tedarikçiden ya da sponsordan alınan fiyat önerisi. Teklifleri karşılaştırıp uygun olanı maliyete işleyebilirsin." },
} satisfies Record<string, GlossaryEntry>;

export type GlossaryKey = keyof typeof GLOSSARY;
