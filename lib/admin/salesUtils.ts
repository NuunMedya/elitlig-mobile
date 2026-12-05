/**
 * Teklifler / Sponsorluk: saf yardımcılar. Toplam hesapları sunucudaki
 * lib/proposalCalc.js ile aynıdır (ekranda canlı toplam; kayıtta sunucu hesaplar).
 */

import type { ProposalItem, ProposalStatus, DealStatus, SalesPackage } from "@/lib/api/admin/projectProposals";

type IconName = "create-outline" | "paper-plane-outline" | "eye-outline" | "refresh-outline" | "checkmark-circle-outline" | "close-circle-outline";

export const PROPOSAL_STATUS: Record<ProposalStatus, { label: string; color: string; icon: IconName }> = {
  draft: { label: "Taslak", color: "#64748b", icon: "create-outline" },
  sent: { label: "Gönderildi", color: "#2563eb", icon: "paper-plane-outline" },
  viewed: { label: "Görüldü", color: "#0891b2", icon: "eye-outline" },
  revision: { label: "Revize istendi", color: "#ca8a04", icon: "refresh-outline" },
  accepted: { label: "Kabul edildi", color: "#16a34a", icon: "checkmark-circle-outline" },
  rejected: { label: "Reddedildi", color: "#dc2626", icon: "close-circle-outline" },
};
export const OPEN_PROPOSAL: ProposalStatus[] = ["draft", "sent", "viewed", "revision"];
export const DEAL_STATUS: Record<DealStatus, { label: string; color: string }> = {
  offered: { label: "Teklif edildi", color: "#2563eb" },
  sold: { label: "Satıldı", color: "#16a34a" },
  lost: { label: "Olmadı", color: "#94a3b8" },
};
export const TIERS = [
  { key: "ana", label: "Ana sponsor", color: "#0f172a" },
  { key: "altin", label: "Altın", color: "#c9a227" },
  { key: "gumus", label: "Gümüş", color: "#94a3b8" },
  { key: "bronz", label: "Bronz", color: "#b26b2c" },
  { key: "forma", label: "Forma sponsoru", color: "#2563eb" },
  { key: "yayin", label: "Yayın sponsoru", color: "#dc2626" },
  { key: "dijital", label: "Dijital sponsor", color: "#7c3aed" },
  { key: "ozel", label: "Özel paket", color: "#0d9488" },
];
export const VAT_RATES = [0, 1, 10, 20];

export const round2 = (v: unknown) => {
  const n = Number(v) || 0;
  return (Math.sign(n) * Math.round((Math.abs(n) + Number.EPSILON) * 100)) / 100;
};

/** "12.500,50" / "12500.5" → 12500.5; boş → null. */
export const parseAmount = (value: unknown): number | null => {
  if (value == null || value === "") return null;
  const s = String(value).trim().replace(/\s|₺/g, "");
  const n = Number(s.includes(",") || /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, "").replace(",", ".") : s);
  return Number.isFinite(n) ? n : null;
};
const num = (v: unknown, fallback = 0) => parseAmount(v) ?? fallback;

export function computeTotals(items: Pick<ProposalItem, "quantity" | "unit_price" | "discount" | "vat_rate">[] = []) {
  const lines = items.map((it) => {
    const gross = round2(num(it.quantity, 0) * num(it.unit_price, 0));
    const discount = round2(gross * (num(it.discount, 0) / 100));
    const net = round2(gross - discount);
    const vat = round2(net * (num(it.vat_rate, 0) / 100));
    return { gross, discount, net, vat, total: round2(net + vat) };
  });
  const sum = (k: "gross" | "discount" | "net" | "vat") => round2(lines.reduce((n, l) => n + l[k], 0));
  const net = sum("net");
  const vat = sum("vat");
  return { lines, subtotal: sum("gross"), discount_total: sum("discount"), net_total: net, vat_total: vat, total: round2(net + vat) };
}

/** Paket fiyatı: KDV hariç / KDV / KDV dahil. */
export function packagePrices(pkg: { price?: unknown; vat_rate?: unknown; price_includes_vat?: boolean }) {
  const price = parseAmount(pkg.price);
  if (price == null) return { net: null, vat: null, gross: null };
  const rate = num(pkg.vat_rate ?? 20, 20);
  if (pkg.price_includes_vat) {
    const net = round2(price / (1 + rate / 100));
    return { net, vat: round2(price - net), gross: round2(price) };
  }
  const vat = round2(price * (rate / 100));
  return { net: round2(price), vat, gross: round2(price + vat) };
}

export const packageItem = (pkg: SalesPackage): ProposalItem => ({
  description: `${pkg.name} sponsorluk paketi`,
  details: [pkg.duration, pkg.tagline].filter(Boolean).join(" · "),
  quantity: 1,
  unit: "paket",
  unit_price: packagePrices(pkg).net ?? 0,
  discount: 0,
  vat_rate: Number(pkg.vat_rate ?? 20),
  package_id: pkg.id,
});
export const emptyItem = (): ProposalItem => ({ description: "", details: "", quantity: 1, unit: "adet", unit_price: "", discount: 0, vat_rate: 20, package_id: null });

const moneyFmt = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const moneyFmt0 = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 0 });
export const salesMoney = (v: unknown, { round = false }: { round?: boolean } = {}) =>
  v == null || v === "" || !Number.isFinite(Number(v)) ? "—" : (round ? moneyFmt0 : moneyFmt).format(Number(v));

/** Kalan gün (geçerlilik). Negatif: geçti. */
export const daysLeft = (iso: string | null | undefined, today = new Date()): number | null => {
  if (!iso) return null;
  const a = new Date(`${String(iso).slice(0, 10)}T12:00:00`);
  const b = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  return Math.round((a.getTime() - b.getTime()) / 86400000);
};

export const PLAN_PRESETS: { label: string; plan: { label: string; percent: number }[] }[] = [
  { label: "Peşin", plan: [{ label: "Sözleşmede tamamı", percent: 100 }] },
  { label: "%50 / %50", plan: [{ label: "Sözleşmede peşinat", percent: 50 }, { label: "Organizasyon başlangıcı", percent: 50 }] },
  { label: "%40 / %30 / %30", plan: [{ label: "Sözleşmede peşinat", percent: 40 }, { label: "2. taksit", percent: 30 }, { label: "Son taksit", percent: 30 }] },
];
