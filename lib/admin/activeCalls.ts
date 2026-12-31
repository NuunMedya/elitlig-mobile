/**
 * SONUCU BEKLEYEN ARAMALAR — saf mantık (testi scripts/check-call-desk.mjs;
 * telefona bağlanışı components/admin/callCenter/desk/useCallReturn.ts).
 *
 * Her arama kendi kimliğini taşır: yeni arama eskisini silmez, sonuç sayfası
 * bir arama için bir kez kendiliğinden açılır, süre ilk dönüşte sabitlenir.
 * Cihaza yalnız tür, kimlik, ad ve kampanya / liste yazılır; telefon yazılmaz.
 */

/** Dokunuştan bu kadar sonra başlayan ayrılış aramaya sayılmaz. */
const LEAVE_WINDOW = 25_000;
/** Bundan kısa ayrılış arama değildir (vazgeçildi). */
const MIN_AWAY = 2_500;
/** Sonucu yazılmayan arama bu kadar bekler. */
const KEEP = 24 * 3_600_000;
const MAX_CALLS = 20;

/** Bundan uzun uzaklaşma aramaya sayılmaz: görevli başka işe geçmiştir. */
const MAX_GUESS = 30 * 60;

/**
 * Uygulamadan ayrılma ile dönüş arasından yaklaşık görüşme süresi (sn).
 * Telefonun gerçek arama kaydı okunmaz; çalma süresi de içindedir. 30
 * dakikadan uzunsa tahmin yapılmaz (0 = bilinmiyor).
 */
export function guessDuration(leftAt: number, backAt: number): number {
  const seconds = Math.round((backAt - leftAt) / 1000);
  if (seconds <= 0 || seconds > MAX_GUESS) return 0;
  return seconds < 60 ? Math.max(5, Math.round(seconds / 5) * 5) : Math.round(seconds / 30) * 30;
}

export interface CallPerson {
  kind: "team" | "prospect";
  id: number;
  name: string;
  campaignId: number | null;
  listId: string;
}
export interface CallMatch {
  teamId: number;
  name: string;
  venueId: string;
  venueName: string;
  date: string;
  hour: number;
  minute: number;
  night: boolean;
  canCancel: boolean;
}
export interface ActiveCall {
  id: string;
  at: number;
  left: number | null;
  /** İlk dönüşte yazılan yaklaşık süre (sn); null = henüz dönülmedi. */
  seconds: number | null;
  /** Arama anındaki sunucu biçimi; sonuç hep bununla yazılır. */
  sales: boolean;
  cityId: number | null;
  person: CallPerson | null;
  match: CallMatch | null;
}

const keyOf = (c: ActiveCall) => (c.person ? `${c.person.kind}:${c.person.id}` : c.match ? `m:${c.match.teamId}|${c.match.venueId}|${c.match.date}|${c.match.hour}|${c.match.minute}` : c.id);

/** Yeni arama. Aynı kişinin eskisi ile hiç çıkılmamış aramalar düşer, ötekiler bekler. */
export const beginCall = (list: ActiveCall[], call: Pick<ActiveCall, "sales" | "cityId" | "person" | "match">, now: number, id = `${now}`): ActiveCall[] => {
  const next: ActiveCall = { ...call, id, at: now, left: null, seconds: null };
  return [...list.filter((c) => c.left != null && keyOf(c) !== keyOf(next)), next].slice(-MAX_CALLS);
};

export const leaveApp = (list: ActiveCall[], now: number): ActiveCall[] =>
  list.map((c, i) => (i === list.length - 1 && c.left == null && now - c.at <= LEAVE_WINDOW ? { ...c, left: now } : c));

/** Uygulamaya dönüş: ilk kez dönülen arama verilir; daha önce dönülmüşse null. */
export function backToApp(list: ActiveCall[], now: number): { list: ActiveCall[]; returned: ActiveCall | null } {
  const call = list.find((c) => c.left != null && c.seconds == null);
  if (!call || call.left == null) return { list, returned: null };
  if (now - call.left < MIN_AWAY) return { list: list.map((c) => (c.id === call.id ? { ...c, left: null } : c)), returned: null };
  const returned = { ...call, seconds: guessDuration(call.left, now) };
  return { list: list.map((c) => (c.id === call.id ? returned : c)), returned };
}

export const endCall = (list: ActiveCall[], id: string) => list.filter((c) => c.id !== id);

/** Sonucu yazılabilir aramalar, yenisi önce. */
export const openCalls = (list: ActiveCall[]) => list.filter((c) => c.seconds != null).reverse();

/** Cihazdaki kayıt: arama sırasında kapanan uygulamada süre bilinmez (0). */
export function readCalls(raw: string | null, now: number): { list: ActiveCall[]; returned: ActiveCall | null } {
  let list: ActiveCall[] = [];
  try {
    const value = JSON.parse(raw || "[]") as ActiveCall[];
    list = Array.isArray(value) ? value.filter((c) => c && typeof c.id === "string" && c.left != null && (c.person || c.match) && typeof c.sales === "boolean" && now - c.at < KEEP) : [];
  } catch {
    list = [];
  }
  const fresh = list.find((c) => c.seconds == null);
  list = list.map((c) => (c.seconds == null ? { ...c, seconds: 0 } : c));
  return { list, returned: fresh ? { ...fresh, seconds: 0 } : null };
}
