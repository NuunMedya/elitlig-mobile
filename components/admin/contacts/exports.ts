/**
 * Rehber dışa aktarımı ve toplu iletişim: CSV, vCard, telefon / e-posta
 * kopyalama. Liste (Kişilerim, Üyeler, seçim) ve ayrıntı aynı yolu kullanır.
 */

import {
  contactsCsv,
  contactsVcard,
  exportFileName,
  prettyPhone,
  type ExportRow,
} from "@/lib/api/admin/contacts";

import { shareCsv, shareVcard } from "../sheets/shareFile";
import type { Person } from "./person";
import type { ContactActions } from "./useContactActions";

export type ExportKind = "csv" | "vcf" | "phones" | "emails";

export const personToExport = (p: Person): ExportRow => ({
  name: p.name,
  username: p.member?.username ?? null,
  categories: p.categories,
  phone: p.phone,
  email: p.email,
  city: p.city,
  org: p.team?.name || p.member?.player?.team || p.contact?.company || null,
  status: p.status,
  createdAt: p.createdAt,
  note: p.note,
});

export async function exportRows(kind: ExportKind, rows: ExportRow[], base: string, actions: ContactActions) {
  const name = `${exportFileName(base)}-${new Date().toISOString().slice(0, 10)}`;
  if (kind === "csv") await shareCsv(name, contactsCsv(rows));
  if (kind === "vcf") await shareVcard(name, contactsVcard(rows));
  if (kind === "phones") {
    const phones = [...new Set(rows.map((r) => prettyPhone(r.phone)).filter(Boolean))];
    await actions.copy(phones.join("\n"), `${phones.length} telefon numarası kopyalandı.`);
  }
  if (kind === "emails") {
    const emails = [...new Set(rows.map((r) => r.email).filter(Boolean))] as string[];
    await actions.copy(emails.join(", "), `${emails.length} e-posta adresi kopyalandı.`);
  }
}

export const EXPORT_ACTIONS: { kind: ExportKind; label: string; icon: "document-text-outline" | "id-card-outline" | "call-outline" | "mail-outline"; hint?: string }[] = [
  { kind: "csv", label: "CSV olarak paylaş", icon: "document-text-outline", hint: "Excel ile açılır" },
  { kind: "vcf", label: "Telefon rehberi (vCard)", icon: "id-card-outline" },
  { kind: "phones", label: "Telefonları kopyala", icon: "call-outline" },
  { kind: "emails", label: "E-postaları kopyala", icon: "mail-outline" },
];
