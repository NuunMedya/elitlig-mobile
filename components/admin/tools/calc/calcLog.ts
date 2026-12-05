/**
 * HESAP ARAÇLARI GEÇMİŞİ — kopyalanan ya da "Kaydet" ile saklanan sonuçlar.
 *
 * Tek liste (en yeni başta, en çok 40 kayıt) cihazda durur. Aynı hesap
 * (tür + özet + sonuç) tekrar kaydedilirse yeni kayıt açılmaz, mevcut olan
 * başa taşınır. Saf yardımcılar burada; depolama ekranda.
 */

export type CalcKind = "calc" | "vat" | "split" | "percent" | "discount" | "installment" | "date";

export interface CalcLogEntry {
  id: string;
  kind: CalcKind;
  /** Hesaplayıcının adı ("KDV"). */
  title: string;
  /** Girdilerin özeti ("1.000 ₺ + %20 KDV"). */
  summary: string;
  /** Sonuç ("1.200 ₺"). */
  result: string;
  at: number;
}

export const CALC_LOG_KEY = "tools:calc:log";
export const CALC_LOG_LIMIT = 40;

const TITLES: Record<CalcKind, string> = {
  calc: "Hesap makinesi",
  vat: "KDV",
  split: "Bölüştürme",
  percent: "Yüzde",
  discount: "İskonto / zam",
  installment: "Taksit",
  date: "Tarih",
};
export const logTitle = (kind: CalcKind) => TITLES[kind];

/** Yeni kaydı başa ekler; aynısı varsa tekrarlamaz; sınırı aşanı budar. */
export function pushLog(list: CalcLogEntry[], entry: Omit<CalcLogEntry, "id" | "at">, at = Date.now()): CalcLogEntry[] {
  const rest = list.filter((e) => !(e.kind === entry.kind && e.summary === entry.summary && e.result === entry.result));
  return [{ ...entry, id: `${at}-${Math.random().toString(36).slice(2, 7)}`, at }, ...rest].slice(0, CALC_LOG_LIMIT);
}

/** Depodan okunan veriyi süzer (bozuk kayıtlar atılır). */
export function cleanLog(raw: unknown): CalcLogEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (e): e is CalcLogEntry =>
        !!e && typeof e.id === "string" && typeof e.summary === "string" && typeof e.result === "string" && typeof e.at === "number" && e.kind in TITLES
    )
    .slice(0, CALC_LOG_LIMIT);
}
