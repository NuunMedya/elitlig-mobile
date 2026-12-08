/**
 * Projeler → kişiyi telefon rehberine kaydet.
 *
 * WhatsApp kişileri telefonun rehberinden okur; numarayı rehbere yazınca
 * kişi WhatsApp'ta (ve WhatsApp Web'de) adıyla görünür.
 *
 * Yol: telefonun kendi "Yeni kişi" ekranı ad, telefon, e-posta, firma ve
 * unvan dolu açılır (expo-contacts presentFormAsync); kullanıcı yalnız
 * "Kaydet"e basar. Yerel modül yoksa (OTA ile güncellenmiş eski derleme)
 * kişi vCard olarak paylaşılır: "Kişilere ekle" ile aynı sonuca varılır.
 *
 * Numara +90… biçimine çevrilir ki WhatsApp kişiyi kesin eşlesin.
 *
 * Toplu kayıt (saveLeadsToPhone): listedeki telefonu dolu herkes, adının
 * başında bir önek ("CCLCUP Ali Yılmaz") ile rehbere doğrudan yazılır;
 * numarası rehberde zaten olanlar ve listede tekrar edenler atlanır.
 * Yerel modül yoksa tek bir çok kişilik vCard paylaşılır (atlama yapılamaz).
 */

import { requireOptionalNativeModule } from "expo-modules-core";
import { Platform } from "react-native";

import type { Lead } from "@/lib/api/admin/projects";

import { shareVcard } from "../sheets/shareFile";

export type SaveToPhoneResult = "opened" | "vcard" | "denied" | "nophone" | "error";

type PhoneLead = Pick<Lead, "name" | "phone"> & Partial<Pick<Lead, "company" | "title" | "email" | "city" | "kind">>;

/** "0532 111 22 33" → "+905321112233" (WhatsApp'ın eşleştirdiği biçim). */
export function e164(phone: string | null | undefined): string | null {
  const raw = String(phone ?? "").trim();
  let d = raw.replace(/\D/g, "");
  if (!d) return null;
  if (raw.startsWith("+")) return `+${d}`;
  if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = `9${d}`;
  else if (d.length === 10) d = `90${d}`;
  return `+${d}`;
}

const vcf = (v: unknown) => String(v ?? "").replace(/\n/g, "\\n").replace(/[,;]/g, (m) => `\\${m}`);

/** Ad soyadı ilk ad / soyad olarak böler ("Ali Can Yılmaz" → "Ali Can" + "Yılmaz"). */
function splitName(full: string): { first: string; last: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return { first: parts[0] || "", last: "" };
  return { first: parts.slice(0, -1).join(" "), last: parts[parts.length - 1] };
}

/** Öneki adın başına ekler; ad zaten önekle başlıyorsa tekrar etmez. */
function withPrefix(prefix: string, name: string): string {
  const p = prefix.trim();
  if (!p) return name;
  return name.toLocaleUpperCase("tr").startsWith(`${p.toLocaleUpperCase("tr")} `) ? name : `${p} ${name}`;
}

/** Rehber eşleştirme anahtarı: numaranın son 10 hanesi (0532…, +90532…, 90532… aynı). */
const phoneKey = (phone: string | null | undefined) => {
  const d = String(phone ?? "").replace(/\D/g, "");
  return d.length >= 7 ? d.slice(-10) : "";
};

function displayName(lead: PhoneLead): string {
  const name = (lead.name || "").trim();
  const company = (lead.company || "").trim();
  // Tedarikçide kişi adı boşsa firma adıyla kaydedilir.
  return name || company || "ElitLig kişisi";
}

function leadVcard(lead: PhoneLead, phone: string, note: string, prefix = ""): string {
  const name = withPrefix(prefix, displayName(lead));
  const { first, last } = splitName(name);
  return [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${vcf(last)};${vcf(first)};;;`,
    `FN:${vcf(name)}`,
    lead.company && `ORG:${vcf(lead.company)}`,
    lead.title && `TITLE:${vcf(lead.title)}`,
    `TEL;TYPE=CELL:${phone}`,
    lead.email && `EMAIL:${lead.email.trim()}`,
    lead.city && `ADR;TYPE=WORK:;;;${vcf(lead.city)};;;`,
    note && `NOTE:${vcf(note)}`,
    "END:VCARD",
  ]
    .filter(Boolean)
    .join("\r\n");
}

/**
 * Kişiyi telefon rehberine kaydetme ekranını açar.
 * @param note Rehberdeki kişinin notu (ör. "ElitLig · Proje adı").
 */
export async function saveLeadToPhone(lead: PhoneLead, note = ""): Promise<SaveToPhoneResult> {
  const phone = e164(lead.phone);
  if (!phone) return "nophone";

  const native = Platform.OS !== "web" && requireOptionalNativeModule("ExpoContacts");
  if (!native) {
    try {
      await shareVcard(displayName(lead), leadVcard(lead, phone, note));
      return "vcard";
    } catch {
      return "error";
    }
  }

  // Modül varken yüklenir; yoksa içe aktarma eski derlemede çökerdi.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Contacts = require("expo-contacts") as typeof import("expo-contacts");

  // Android'de form READ_CONTACTS izni ister; iOS'ta "Yeni kişi" ekranı izinsiz açılır.
  if (Platform.OS === "android") {
    const { status } = await Contacts.requestPermissionsAsync();
    if (status !== "granted") return "denied";
  }

  const name = displayName(lead);
  const { first, last } = splitName(name);
  const contact: import("expo-contacts").Contact = {
    contactType: lead.kind === "supplier" && !(lead.name || "").trim() ? Contacts.ContactTypes.Company : Contacts.ContactTypes.Person,
    name,
    firstName: first,
    lastName: last || undefined,
    company: lead.company || undefined,
    jobTitle: lead.title || undefined,
    phoneNumbers: [{ label: "mobile", number: phone, isPrimary: true }],
    emails: lead.email ? [{ label: "work", email: lead.email.trim(), isPrimary: true }] : undefined,
    note: note || undefined,
  };

  try {
    await Contacts.presentFormAsync(null, contact, { isNew: true, cancelButtonTitle: "Vazgeç" });
    return "opened";
  } catch {
    // Form açılamazsa vCard paylaşımıyla aynı sonuca varılır.
    try {
      await shareVcard(name, leadVcard(lead, phone, note));
      return "vcard";
    } catch {
      return "error";
    }
  }
}

/* ------------------------------ toplu kayıt ------------------------------ */

export interface BulkSaveResult {
  mode: "native" | "vcard";
  saved: number;
  /** Numarası telefon rehberinde zaten kayıtlı olanlar. */
  existing: number;
  /** Listede aynı numarayla birden çok kez geçenler. */
  duplicate: number;
  failed: number;
  /** iOS "sınırlı erişim": yalnız izin verilen kişiler görülebildi. */
  limited: boolean;
}

export type BulkSaveOutcome = BulkSaveResult | "denied" | "nophone" | "error";

/** Toplu kayıtta kaç kişinin geçerli (ve listede tekil) telefonu olduğu. */
export function phoneLeads<T extends PhoneLead>(leads: T[]): { list: T[]; duplicate: number } {
  const seen = new Set<string>();
  const list: T[] = [];
  let duplicate = 0;
  for (const l of leads) {
    const key = phoneKey(l.phone);
    if (!key || !e164(l.phone)) continue;
    if (seen.has(key)) {
      duplicate++;
      continue;
    }
    seen.add(key);
    list.push(l);
  }
  return { list, duplicate };
}

/** Toplu kayıt telefonda doğrudan yapılabiliyor mu (yeni derleme)? */
export const canBulkSaveNatively = () => Platform.OS !== "web" && Boolean(requireOptionalNativeModule("ExpoContacts"));

/**
 * Listedeki telefonu dolu herkesi, adının başında `prefix` ile rehbere kaydeder.
 * @param onProgress (yapılan, toplam) — ilerleme çubuğu için.
 */
export async function saveLeadsToPhone(
  leads: PhoneLead[],
  { prefix, note = "", fileName = "Kişiler", onProgress }: { prefix: string; note?: string; fileName?: string; onProgress?: (done: number, total: number) => void }
): Promise<BulkSaveOutcome> {
  const { list, duplicate } = phoneLeads(leads);
  if (!list.length) return "nophone";

  if (!canBulkSaveNatively()) {
    try {
      await shareVcard(fileName, list.map((l) => leadVcard(l, e164(l.phone)!, note, prefix)).join("\r\n"));
      return { mode: "vcard", saved: list.length, existing: 0, duplicate, failed: 0, limited: false };
    } catch {
      return "error";
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Contacts = require("expo-contacts") as typeof import("expo-contacts");
  const perm = await Contacts.requestPermissionsAsync();
  if (perm.status !== "granted") return "denied";
  const limited = perm.accessPrivileges === "limited";

  // Rehberdeki tüm numaralar (sayfa sayfa) → eşleştirme kümesi.
  const existingKeys = new Set<string>();
  try {
    let pageOffset = 0;
    for (;;) {
      const page = await Contacts.getContactsAsync({ fields: [Contacts.Fields.PhoneNumbers], pageSize: 500, pageOffset });
      for (const c of page.data) for (const n of c.phoneNumbers ?? []) {
        const k = phoneKey(n.number || n.digits);
        if (k) existingKeys.add(k);
      }
      if (!page.hasNextPage || !page.data.length) break;
      pageOffset += page.data.length;
    }
  } catch {
    return "error";
  }

  const todo = list.filter((l) => !existingKeys.has(phoneKey(l.phone)));
  const existing = list.length - todo.length;
  let saved = 0;
  let failed = 0;
  onProgress?.(0, todo.length);
  for (const [i, lead] of todo.entries()) {
    const base = displayName(lead);
    const { first, last } = splitName(base);
    const company = lead.kind === "supplier" && !(lead.name || "").trim();
    try {
      await Contacts.addContactAsync({
        contactType: company ? Contacts.ContactTypes.Company : Contacts.ContactTypes.Person,
        name: withPrefix(prefix, base),
        // Önek ilk adın başına: rehber ve WhatsApp "CCLCUP Ali Yılmaz" gösterir.
        firstName: withPrefix(prefix, first),
        lastName: last || undefined,
        company: lead.company || undefined,
        jobTitle: lead.title || undefined,
        phoneNumbers: [{ label: "mobile", number: e164(lead.phone)!, isPrimary: true }],
        emails: lead.email ? [{ label: "work", email: lead.email.trim(), isPrimary: true }] : undefined,
        note: note || undefined,
      });
      saved++;
    } catch {
      failed++;
    }
    onProgress?.(i + 1, todo.length);
  }
  return { mode: "native", saved, existing, duplicate, failed, limited };
}
