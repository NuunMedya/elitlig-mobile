/**
 * ARANACAK NUMARA — tel: ve sms: bağlantısına yazılan biçim (saf; testi
 * scripts/check-call-desk.mjs).
 *
 *   0532… · 532… · 90532… · +90 532…   → +90532…  (yurt dışından da çalışır)
 *   +49… · 0049…                        → +49…     (ülke kodu korunur)
 *   0850… · 0800…                       → 0850…    (+90 ile her hattan aranmaz)
 *   444 1 234 · 155                     → olduğu gibi
 */
export function dialNumber(phone: string | null | undefined): string {
  const raw = String(phone ?? "").trim();
  let digits = raw.replace(/\D/g, "");
  let international = raw.startsWith("+");
  if (!international && digits.startsWith("00")) {
    international = true;
    digits = digits.slice(2);
  }
  if (!digits) return "";
  // "+90 (0532) …" yazımı ve 90'lı bütün biçimler yurt içi 10 haneye iner.
  const local = /^900?\d{10}$/.test(digits) ? digits.slice(-10) : !international && /^0\d{10}$/.test(digits) ? digits.slice(1) : !international && digits.length === 10 ? digits : "";
  if (local) return /^8[05]0/.test(local) ? `0${local}` : `+90${local}`;
  if (international) return `+${digits}`;
  return digits.length > 10 && !digits.startsWith("0") ? `+${digits}` : digits;
}
