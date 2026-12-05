/**
 * HESAP ARAÇLARI — saf hesaplar. Web elitlig-client tools/calcUtils.js'in
 * birebir TS karşılığı (aynı yuvarlama ve aynı Türkçe sayı okuma kuralı).
 */

const r2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

/** "1.250,50" / "1250.5" / "1250" → sayı; boş ya da hatalıysa 0. */
export function num(value: unknown): number {
  if (typeof value === "number") return value;
  const raw = String(value ?? "").trim().replace(/\s/g, "");
  if (!raw) return 0;
  // "1.500" / "-1.500,75" Türkçe binlik ayraçlı yazımdır (işaretli de olabilir).
  const thousands = /^[+-]?[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(raw);
  const normalized = raw.includes(",") || thousands ? raw.replace(/\./g, "").replace(",", ".") : raw;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : 0;
}

/** KDV: mode "include" → tutar KDV dahil, "exclude" → tutar KDV hariç. */
export function vat(amount: unknown, rate: unknown, mode: "include" | "exclude" = "exclude") {
  const a = num(amount);
  const k = num(rate) / 100;
  if (mode === "include") {
    const net = a / (1 + k);
    return { net: r2(net), vat: r2(a - net), gross: r2(a) };
  }
  return { net: r2(a), vat: r2(a * k), gross: r2(a * (1 + k)) };
}

export const percentOf = (percent: unknown, base: unknown) => r2((num(percent) / 100) * num(base));
export const ratioPercent = (part: unknown, whole: unknown) => (num(whole) ? r2((num(part) / num(whole)) * 100) : 0);
export const percentChange = (from: unknown, to: unknown) =>
  num(from) ? r2(((num(to) - num(from)) / Math.abs(num(from))) * 100) : 0;

/** Art arda iskontolar (ör. %10 + %5) ya da zam (mode "markup"). */
export function discountChain(price: unknown, rates: unknown[] = [], mode: "discount" | "markup" = "discount") {
  let value = num(price);
  for (const rate of rates) {
    const k = num(rate) / 100;
    value = mode === "markup" ? value * (1 + k) : value * (1 - k);
  }
  const total = num(price);
  return { final: r2(value), difference: r2(value - total), effectiveRate: total ? r2(((total - value) / total) * 100) : 0 };
}

/**
 * Masraf bölüştürme: toplam tutar, kişi sayısı, isteğe bağlı yukarı yuvarlama
 * adımı (ör. 5 TL). Fazla toplanan tutar "surplus" olarak döner.
 */
export function splitCost(total: unknown, people: unknown, roundStep: unknown = 0) {
  const t = num(total);
  const p = Math.max(0, Math.floor(num(people)));
  if (!p) return { perPerson: 0, collected: 0, surplus: 0, exact: null as number | null };
  const exact = t / p;
  const step = num(roundStep);
  const perPerson = step > 0 ? Math.ceil(exact / step - 1e-9) * step : r2(exact);
  const collected = r2(perPerson * p);
  return { perPerson: r2(perPerson), collected, surplus: r2(collected - t), exact: r2(exact) as number | null };
}

/** Eşit taksit (anüite). Aylık faiz yüzde olarak; 0 ise faizsiz. */
export function installment(principal: unknown, months: unknown, monthlyRate: unknown = 0) {
  const P = num(principal);
  const n = Math.max(0, Math.floor(num(months)));
  const i = num(monthlyRate) / 100;
  if (!n) return { monthly: 0, total: 0, interest: 0 };
  const monthly = i ? (P * i) / (1 - (1 + i) ** -n) : P / n;
  return { monthly: r2(monthly), total: r2(monthly * n), interest: r2(monthly * n - P) };
}

/**
 * Taksit ödeme planı (web installmentPlan ile aynı): her ay için taksit, faiz,
 * anapara ve kalan borç. Son taksit kuruş farkını kapatır (kalan tam sıfır).
 * En çok 360 satır.
 */
export interface InstallmentRow {
  n: number;
  payment: number;
  interest: number;
  principal: number;
  balance: number;
}
export function installmentPlan(principal: unknown, months: unknown, monthlyRate: unknown = 0): InstallmentRow[] {
  const P = num(principal);
  const n = Math.min(360, Math.max(0, Math.floor(num(months))));
  const i = num(monthlyRate) / 100;
  if (!n || P <= 0) return [];
  const { monthly } = installment(P, n, monthlyRate);
  const rows: InstallmentRow[] = [];
  let balance = P;
  for (let k = 1; k <= n; k += 1) {
    const interest = r2(balance * i);
    let principalPart = r2(monthly - interest);
    let payment = monthly;
    if (k === n) {
      principalPart = r2(balance);
      payment = r2(principalPart + interest);
    }
    balance = r2(balance - principalPart);
    rows.push({ n: k, payment, interest, principal: principalPart, balance: Math.max(0, balance) });
  }
  return rows;
}

const dayMs = 86400000;
const parseDay = (iso: string | null | undefined) => {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
};

/** İki tarih arası gün, hafta ve iş günü (hafta sonu hariç). */
export function dateDiff(fromIso: string, toIso: string) {
  const a = parseDay(fromIso);
  const b = parseDay(toIso);
  if (!a || !b || Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;
  const sign = b >= a ? 1 : -1;
  const [start, end] = sign > 0 ? [a, b] : [b, a];
  const days = Math.round((end.getTime() - start.getTime()) / dayMs);
  let workdays = 0;
  for (let d = new Date(start); d < end; d = new Date(d.getTime() + dayMs)) {
    const wd = d.getDay();
    if (wd !== 0 && wd !== 6) workdays += 1;
  }
  return { days: sign * days, weeks: r2((sign * days) / 7), workdays: sign * workdays };
}

export function addDaysIso(iso: string, days: unknown): string {
  const d = parseDay(iso);
  if (!d) return "";
  const out = new Date(d.getTime() + Math.round(num(days)) * dayMs);
  return `${out.getFullYear()}-${String(out.getMonth() + 1).padStart(2, "0")}-${String(out.getDate()).padStart(2, "0")}`;
}

/* ─────────────────────── güvenli hesap makinesi ─────────────────────── */

/**
 * + − × ÷ % ve parantez içeren ifadeyi eval kullanmadan hesaplar.
 * "%" bir önceki sayıyı yüzdeye çevirir (50% → 0.5, 200×15% → 30); toplama /
 * çıkarmada hesap makinesi gibi davranır: 200+18% → 236, 200−10% → 180
 * (web calcUtils.js ile aynı). Hatalıysa null.
 */
export function evaluate(expression: string): number | null {
  const src = String(expression)
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/,/g, ".")
    .replace(/\s/g, "");
  if (!src) return null;
  let pos = 0;
  const eat = (ch: string) => {
    if (src[pos] === ch) {
      pos += 1;
      return true;
    }
    return false;
  };

  function number(): number {
    const start = pos;
    while (/[0-9.]/.test(src[pos] || "")) pos += 1;
    if (start === pos) throw new Error("sayı bekleniyordu");
    const value = Number(src.slice(start, pos));
    if (!Number.isFinite(value)) throw new Error("geçersiz sayı");
    return value;
  }
  // factor / term: { v: değer, pct: yalın yüzde mi (ör. "18%") }.
  function factor(): { v: number; pct: boolean } {
    if (eat("-")) {
      const f = factor();
      return { v: -f.v, pct: f.pct };
    }
    if (eat("+")) return factor();
    let value: number;
    if (eat("(")) {
      value = expr();
      if (!eat(")")) throw new Error("parantez kapanmadı");
    } else {
      value = number();
    }
    let pct = false;
    while (eat("%")) {
      value /= 100;
      pct = true;
    }
    return { v: value, pct };
  }
  function term(): { v: number; pct: boolean } {
    const first = factor();
    let value = first.v;
    let pct = first.pct;
    for (;;) {
      if (eat("*")) {
        value *= factor().v;
        pct = false;
      } else if (eat("/")) {
        const d = factor().v;
        if (d === 0) throw new Error("sıfıra bölme");
        value /= d;
        pct = false;
      } else return { v: value, pct };
    }
  }
  function expr(): number {
    let value = term().v;
    for (;;) {
      if (eat("+")) {
        const t = term();
        value += t.pct ? value * t.v : t.v;
      } else if (eat("-")) {
        const t = term();
        value -= t.pct ? value * t.v : t.v;
      } else return value;
    }
  }
  try {
    const value = expr();
    if (pos !== src.length) return null;
    return Math.round(value * 1e10) / 1e10;
  } catch {
    return null;
  }
}
