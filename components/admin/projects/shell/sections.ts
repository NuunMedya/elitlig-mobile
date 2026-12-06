/**
 * PROJE BÖLÜMLERİ — ayrıntı ekranının menüsü, alt çubuğu ve hızlı eklemesi
 * aynı tanımı okur (web TABS ile aynı anahtarlar).
 */

import type Ionicons from "@expo/vector-icons/Ionicons";

import type { IconTileTone } from "@/components/ui";
import type { ProjectTab } from "@/lib/admin/projectUtils";

type IconName = keyof typeof Ionicons.glyphMap;

export interface SectionDef {
  key: ProjectTab;
  label: string;
  hint: string;
  icon: IconName;
  iconOn: IconName;
  tone: IconTileTone;
}

export const SECTIONS: SectionDef[] = [
  { key: "genel", label: "Genel bakış", hint: "Künye, yaşam döngüsü, göstergeler", icon: "speedometer-outline", iconOn: "speedometer", tone: "violet" },
  { key: "surec", label: "Süreç", hint: "Aşamalar ve adımlar", icon: "git-branch-outline", iconOn: "git-branch", tone: "cyan" },
  { key: "tarihler", label: "Tarihler", hint: "Dönemler, kilometre taşları, takvim", icon: "calendar-outline", iconOn: "calendar", tone: "gold" },
  { key: "kisiler", label: "Kişiler", hint: "Müşteri ve tedarik görüşmeleri", icon: "people-outline", iconOn: "people", tone: "mint" },
  { key: "sorular", label: "Sorular", hint: "Cevap bekleyen soru ve ihtiyaçlar", icon: "help-circle-outline", iconOn: "help-circle", tone: "gold" },
  { key: "butce", label: "Bütçe", hint: "Gelir-gider kayıtları ve hesap", icon: "cash-outline", iconOn: "cash", tone: "mint" },
  { key: "maliyet", label: "Maliyet", hint: "Kalem hesabı, başabaş, senaryo", icon: "calculator-outline", iconOn: "calculator", tone: "gold" },
  { key: "akis", label: "Akış", hint: "Duyuru, güncelleme, yorum", icon: "chatbubbles-outline", iconOn: "chatbubbles", tone: "pink" },
  { key: "iletisim", label: "İletişim", hint: "Arama, görüşme ve not geçmişi", icon: "time-outline", iconOn: "time", tone: "cyan" },
  { key: "portfoy", label: "Portföy", hint: "Kazanılan müşteri kayıtları", icon: "briefcase-outline", iconOn: "briefcase", tone: "violet" },
  { key: "teklifler", label: "Teklifler", hint: "Numaralı teklifler, durum, e-posta", icon: "document-text-outline", iconOn: "document-text", tone: "signature" },
  { key: "sponsorluk", label: "Sponsorluk", hint: "Paketler, haklar, anlaşmalar", icon: "ribbon-outline", iconOn: "ribbon", tone: "red" },
  { key: "ayarlar", label: "Ayarlar", hint: "Ekip, aşamalar, roller, şablon", icon: "options-outline", iconOn: "options", tone: "violet" },
];

export const SECTION_BY_KEY = Object.fromEntries(SECTIONS.map((s) => [s.key, s])) as Record<ProjectTab, SectionDef>;
