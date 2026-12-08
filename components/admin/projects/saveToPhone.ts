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

function displayName(lead: PhoneLead): string {
  const name = (lead.name || "").trim();
  const company = (lead.company || "").trim();
  // Tedarikçide kişi adı boşsa firma adıyla kaydedilir.
  return name || company || "ElitLig kişisi";
}

function leadVcard(lead: PhoneLead, phone: string, note: string): string {
  const name = displayName(lead);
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
