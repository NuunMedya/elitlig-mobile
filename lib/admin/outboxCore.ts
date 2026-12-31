/**
 * GÖRÜŞME GİDEN KUTUSU — çekirdek (ağ, depo ve React dışarıdan verilir;
 * testi: scripts/check-call-desk.mjs. Uygulamadaki kurulumu: callOutbox.ts).
 *
 * KURAL: her sonuç GÖNDERİLMEDEN ÖNCE cihaza yazılır. Yanıt gelirse silinir;
 * bağlantı yoksa kalır ve bağlantı gelince bir kez gönderilir.
 *
 * ÇİFT KAYIT: yanıtı yolda kaybolan istek sunucuda işlenmiş olabilir
 * (`uncertain`). Sunucu `client_id` tanıyorsa aynı kimlikle yinelemek
 * güvenlidir; tanımıyorsa göndermeden önce `already` ile kayda bakılır.
 *
 * SIRA: aynı kişinin (itemKey) kayıtları yazıldığı sırayla gider. Teyitte son
 * yanıt geçerlidir; eskisi `superseded` olur ve yeniden gönderilmez.
 *
 * GERİ ALMA: gönderilmemiş kayıt doğrudan silinir. Sunucuya ulaşıp ulaşmadığı
 * bilinmiyorsa `cancelled` işaretlenir; bağlantı gelince önce kesinleşir,
 * sonra sunucudaki kayıt geri alınır. Sunucu geri almayı reddederse kayıt
 * nedeniyle kutuda kalır (`undoFailed`).
 *
 * SAHİP: her kutu bir kullanıcınındır; yoldaki istek sürerken hesap değişirse
 * sonuç yine sahibinin kutusuna yazılır, başkasının oturumuyla bir şey gönderilmez.
 */

export interface OutboxEntry {
  /** Sunucuya `client_id` olarak da giden kimlik. */
  id: string;
  type: "sales" | "desk" | "confirm";
  /** Sıradaki hangi kaydın sonucu ("team:12"). */
  itemKey: string;
  title: string;
  label: string;
  body: Record<string, unknown>;
  createdAt: number;
  /** Sunucu client_id tanıyor: yinelemek güvenli. */
  idempotent: boolean;
  /** İstek yola çıktı, sonucu bilinmiyor. */
  uncertain: boolean;
  cancelled?: boolean;
  /** Gönderilemedi, bekliyor. Yolda olan kayıtta boştur: ekranda şerit açılıp düğmeler kaymasın. */
  parked?: boolean;
  /** Teyit: aynı takıma yeni yanıt yazıldı, bu bir daha gönderilmez. */
  superseded?: boolean;
  /** Teyit: "Geri al" bu duruma döner. */
  before?: { status: string; note?: string };
  state: "waiting" | "failed";
  /** Kayıt sunucuda duruyor, yalnız geri alınamadı. */
  undoFailed?: boolean;
  /** 7 günde gönderilemediği için içeriği silindi; sahibi görünce kalkar. */
  expired?: boolean;
  error?: string;
  code?: string;
  details?: unknown[];
  attempts: number;
}

/** offline: yanıt yok · later: sunucu meşgul · retry: beklenmeyen hata, sınırlı dene · reject: kesin ret */
export type SendFailure = { kind: "offline" | "later" | "retry" | "reject"; message: string; ambiguous: boolean; code?: string; details?: unknown[] };

export interface OutboxDeps {
  read: (userId: number) => Promise<string | null>;
  write: (userId: number, value: string) => Promise<void>;
  send: (entry: OutboxEntry) => Promise<unknown>;
  /** Kayıt sunucuda zaten var mı (yalnız client_id tanımayan sunucu)? */
  already: (entry: OutboxEntry) => Promise<{ found: boolean; data?: unknown }>;
  undo: (entry: OutboxEntry, data: unknown) => Promise<void>;
  classify: (error: unknown) => SendFailure;
}

export type NewEntry = Omit<OutboxEntry, "state" | "attempts" | "uncertain" | "createdAt"> & { createdAt?: number };
export type SubmitResult<T> = { status: "saved"; data: T } | { status: "queued" };

const MAX_ATTEMPTS = 5;
export const KEEP_MS = 7 * 86_400_000;
const EMPTY: OutboxEntry[] = [];

export function parseEntries(raw: string | null, now = Date.now()): OutboxEntry[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as OutboxEntry[];
    if (!Array.isArray(list)) return [];
    return list
      .filter((e) => e && typeof e.id === "string" && e.body && ["sales", "desk", "confirm"].includes(e.type) && !e.superseded)
      .flatMap((e): OutboxEntry[] => {
        if (e.expired || now - Number(e.createdAt || now) < KEEP_MS) return [{ ...e, parked: true }];
        // Geri alınmak istenen eski kayıt için söylenecek bir şey yok.
        return e.cancelled || e.undoFailed ? [] : [{ ...e, body: {}, before: undefined, details: undefined, state: "failed" as const, expired: true, uncertain: false, error: undefined }];
      });
  } catch {
    return [];
  }
}

/** Çevrimdışı beklerken geçmişte kalan arama zamanı, gönderilirken "2 dakika sonra" olur. */
export function freshBody(body: Record<string, unknown>, now = Date.now()): Record<string, unknown> {
  const next = { ...body };
  for (const key of ["next_call_at", "callbackAt"]) {
    const at = typeof next[key] === "string" ? new Date(next[key] as string).getTime() : NaN;
    if (at < now + 60_000) next[key] = new Date(now + 2 * 60_000).toISOString();
  }
  return next;
}

/** Yanıtın anlamı. Kodsuz 502/503/504 aradaki sunucudandır: istek işlenmiş olabilir. */
export function readStatus(status: number, code?: string): Pick<SendFailure, "kind" | "ambiguous"> {
  if (status === 0) return { kind: "offline", ambiguous: true };
  if (status === 502 || status === 504 || (status === 503 && !code)) return { kind: "later", ambiguous: true };
  if (status === 503 || status === 429 || status === 401 || code === "IN_PROGRESS" || code === "SLOT_BUSY") return { kind: "later", ambiguous: false };
  if (status >= 500) return { kind: "retry", ambiguous: true };
  return { kind: "reject", ambiguous: false };
}

export function createOutbox(deps: OutboxDeps) {
  let user: number | null = null;
  const boxes = new Map<number, OutboxEntry[]>();
  let loading: Promise<void> = Promise.resolve();
  let flushing: Promise<number> | null = null;
  /** Bu anda işlenen kimlikler: aynı kayıt iki koldan gönderilmez. */
  const sending = new Set<string>();
  /** Beklemeden arka plana bırakılanlar: ret gelirse kutuda nedeniyle durur. */
  const detached = new Set<string>();
  /** Bu oturumda sunucuya ulaşanların yanıtı ("Geri al" için). */
  const saved = new Map<string, unknown>();
  const listeners = new Set<() => void>();
  /** Aynı kişinin kayıtları sıraya girer. */
  const lanes = new Map<string, Promise<unknown>>();

  const boxOf = (owner: number | null) => (owner == null ? EMPTY : (boxes.get(owner) ?? EMPTY));
  let writes: Promise<void> = Promise.resolve();
  /** Son yazması başarısız olan kutular (depo dolu): kayıtları yalnız bellekte. */
  const unsaved = new Set<number>();
  const commit = (owner: number, next: OutboxEntry[]): Promise<void> => {
    boxes.set(owner, next.length ? next : EMPTY);
    if (owner === user) listeners.forEach((fn) => fn());
    const value = JSON.stringify(next);
    writes = writes
      .then(() => deps.write(owner, value))
      .then(
        () => void unsaved.delete(owner),
        () => void unsaved.add(owner)
      );
    return writes;
  };
  const patch = (owner: number, id: string, changes: Partial<OutboxEntry>) => commit(owner, boxOf(owner).map((e) => (e.id === id ? { ...e, ...changes } : e)));
  const drop = (owner: number, id: string) => commit(owner, boxOf(owner).filter((e) => e.id !== id));
  const find = (owner: number | null, id: string) => boxOf(owner).find((e) => e.id === id);

  function inLane<T>(owner: number, key: string, fn: () => Promise<T>): Promise<T> {
    const lane = `${owner}|${key}`;
    const run = (lanes.get(lane) ?? Promise.resolve()).then(fn, fn);
    const tail = run.catch(() => undefined).then(() => {
      if (lanes.get(lane) === tail) lanes.delete(lane);
    });
    lanes.set(lane, tail);
    return run;
  }

  /** Aynı kişinin bu kayıttan önce yazılmış, hâlâ bekleyen kaydı. */
  function earlier(owner: number, entry: OutboxEntry): OutboxEntry | undefined {
    const list = boxOf(owner);
    const at = list.findIndex((e) => e.id === entry.id);
    return list.slice(0, Math.max(0, at)).find((e) => e.itemKey === entry.itemKey && e.state === "waiting" && !e.superseded);
  }

  /** Oturum değişince o kullanıcının kutusu yüklenir. */
  function open(userId: number | null): Promise<void> {
    if (userId === user) return loading;
    user = userId;
    listeners.forEach((fn) => fn());
    if (userId == null || boxes.has(userId)) return (loading = Promise.resolve());
    loading = deps
      .read(userId)
      .then((raw) => {
        const list = parseEntries(raw);
        const known = new Set(boxOf(userId).map((e) => e.id));
        const next = [...list.filter((e) => !known.has(e.id)), ...boxOf(userId)];
        if (list.some((e) => e.expired)) return commit(userId, next);
        boxes.set(userId, next.length ? next : EMPTY);
        listeners.forEach((fn) => fn());
        return undefined;
      })
      .catch(() => undefined);
    return loading;
  }

  type Outcome<T = unknown> = { done: true; data: T } | { done: false; failure: SendFailure | null; error: unknown };

  /** Sunucuya ulaşan kaydı kapatır; bu arada geri alınmışsa sunucudan da siler. */
  async function close(owner: number, entry: OutboxEntry, data: unknown): Promise<"closed" | "wait"> {
    saved.set(`${owner}|${entry.id}`, data);
    if (!find(owner, entry.id)?.cancelled) {
      await drop(owner, entry.id);
      return "closed";
    }
    if (user !== owner) {
      await patch(owner, entry.id, { uncertain: true });
      return "wait";
    }
    try {
      await deps.undo(entry, data);
      saved.delete(`${owner}|${entry.id}`);
      await drop(owner, entry.id);
      return "closed";
    } catch (error) {
      const failure = deps.classify(error);
      if (failure.kind === "offline" || failure.kind === "later") {
        await patch(owner, entry.id, { uncertain: true });
        return "wait";
      }
      await patch(owner, entry.id, { state: "failed", cancelled: false, undoFailed: true, uncertain: false, error: failure.message, code: failure.code, details: undefined });
      return "closed";
    }
  }

  /** Tek gönderim. Hata kaydın durumuna yazılmaz; çağıran karar verir. */
  async function attempt(owner: number, id: string): Promise<Outcome> {
    const entry = find(owner, id);
    if (!entry || user !== owner) return { done: false, failure: null, error: null };
    try {
      let data: unknown;
      let exists = false;
      if (entry.uncertain && !entry.idempotent) {
        const check = await deps.already(entry);
        exists = check.found;
        data = check.data;
      }
      const now = find(owner, id);
      if (!now || user !== owner) return { done: false, failure: null, error: null };
      if (now.cancelled && !exists && (!entry.uncertain || !entry.idempotent)) {
        await drop(owner, id);
        return { done: true, data: undefined };
      }
      if (!exists) {
        await patch(owner, id, { uncertain: true });
        // Yazma sürerken hesap değişmiş olabilir: kayıt yeni kişinin oturumuyla gitmez.
        if (user !== owner) {
          await patch(owner, id, { uncertain: entry.uncertain, parked: true });
          return { done: false, failure: null, error: null };
        }
        data = await deps.send({ ...entry, uncertain: true, body: freshBody(entry.body) });
      }
      await close(owner, entry, data);
      return { done: true, data };
    } catch (error) {
      const failure = deps.classify(error);
      // Kesin ret, daha önce yolda kalan isteğin de işlenmediğini gösterir.
      await patch(owner, id, { uncertain: failure.kind === "reject" ? false : entry.uncertain || failure.ambiguous, parked: true });
      return { done: false, failure, error };
    }
  }

  async function settle(owner: number, id: string): Promise<"done" | "stop" | "next"> {
    const entry = find(owner, id);
    if (!entry || entry.state !== "waiting") return "next";
    if (earlier(owner, entry)) return "next";
    const result = await attempt(owner, id);
    if (result.done) {
      const left = find(owner, id);
      // Geri alma reddi de kapanmış iştir: yeniden gönderilmez, ekran yenilenir.
      return !left || left.undoFailed ? "done" : "next";
    }
    const { failure } = result;
    if (!failure) return "stop";
    const now = find(owner, id);
    if (!now) return "next";
    // Yerine yenisi yazılan teyit yeniden gönderilmez.
    if (now.superseded) {
      await drop(owner, id);
      return "next";
    }
    if (failure.kind === "offline" || failure.kind === "later") return "stop";
    // Geri alınmak istenen kayıt reddedildiyse yapılacak bir şey kalmamıştır.
    if (failure.kind === "reject" && now.cancelled) {
      await drop(owner, id);
      return "done";
    }
    const attempts = now.attempts + 1;
    const failed = failure.kind === "reject" || attempts >= MAX_ATTEMPTS;
    await patch(owner, id, { attempts, ...(failed ? { state: "failed" as const, error: failure.message, code: failure.code, details: failure.details } : {}) });
    return "next";
  }

  /** `replace`: düzeltilen eski (reddedilmiş) kayıt; yenisi kabul edilince silinir. */
  async function submit<T>(entry: NewEntry, options: { replace?: string } = {}): Promise<SubmitResult<T>> {
    // Aday sonucu takım ucuna yazılamaz: aynı numaralı takımın geçmişine düşerdi.
    if (entry.type === "desk" && !entry.itemKey.startsWith("team:")) throw new Error("Aday sonucu bu bağlantıyla kaydedilemez. Sayfayı yenileyip yeniden deneyin.");
    await loading;
    const owner = user;
    if (owner == null) throw new Error("Oturum kapalı. Yeniden giriş yapın.");
    const full: OutboxEntry = { ...entry, createdAt: entry.createdAt ?? Date.now(), state: "waiting", attempts: 0, uncertain: false };
    const { id } = full;
    let base = boxOf(owner);
    if (full.type === "confirm") {
      const old = (e: OutboxEntry) => e.type === "confirm" && e.itemKey === full.itemKey && !e.undoFailed;
      base = base.filter((e) => !old(e) || sending.has(e.id)).map((e) => (old(e) ? { ...e, superseded: true } : e));
    }
    sending.add(id);
    try {
      await commit(owner, [...base, full]);
      return await inLane(owner, full.itemKey, async (): Promise<SubmitResult<T>> => {
        // Aynı kişinin bekleyen eski sonucu önce gider; gidemiyorsa bu da bekler.
        for (let old = earlier(owner, full); old; old = earlier(owner, full)) {
          if (sending.has(old.id) || (await settle(owner, old.id)) !== "done") {
            if (earlier(owner, full)?.id !== old.id) continue;
            await patch(owner, id, { parked: true });
            return { status: "queued" };
          }
        }
        const result = await attempt(owner, id);
        if (result.done) return { status: "saved", data: result.data as T };
        const { failure } = result;
        const now = find(owner, id);
        if (now?.superseded) {
          await drop(owner, id);
          return { status: "queued" };
        }
        if (failure && (failure.kind === "reject" || failure.kind === "retry")) {
          if (now?.cancelled && failure.kind === "reject") {
            await drop(owner, id);
            return { status: "queued" };
          }
          if (detached.has(id) || user !== owner) {
            await patch(owner, id, { state: "failed", error: failure.message, code: failure.code, details: failure.details });
            return { status: "queued" };
          }
          // Kullanıcı ekranda: nedeni görür ve düzeltir.
          await drop(owner, id);
          throw result.error;
        }
        return { status: "queued" };
      }).then(async (result) => {
        if (options.replace) await drop(owner, options.replace);
        // Telefona yazılamadıysa bir kez daha denenir; olmazsa ekran doğrusunu söyler.
        if (result.status === "queued" && unsaved.has(owner)) await commit(owner, boxOf(owner));
        return result;
      });
    } finally {
      sending.delete(id);
      detached.delete(id);
    }
  }

  /** Bekleyenleri sırayla gönderir; gönderilen sayısı döner. Aynı anda tek gönderim. */
  function flush(): Promise<number> {
    if (flushing) return flushing;
    flushing = (async () => {
      await loading;
      const owner = user;
      if (owner == null) return 0;
      let sent = 0;
      for (const { id } of [...boxOf(owner)]) {
        const entry = find(owner, id);
        if (!entry || entry.state !== "waiting" || entry.superseded || sending.has(id)) continue;
        if (user !== owner) break;
        sending.add(id);
        const result = await inLane(owner, entry.itemKey, () => settle(owner, id)).finally(() => sending.delete(id));
        if (result === "done") sent += 1;
        if (result === "stop") break;
      }
      return sent;
    })().finally(() => {
      flushing = null;
    });
    return flushing;
  }

  const own = <T>(fn: (owner: number) => Promise<T>) => (user == null ? Promise.resolve(undefined) : fn(user));

  return {
    /** Açık kutu telefona yazılabildi mi? Hayırsa bekleyenler uygulama kapanınca kaybolur. */
    stored: () => user == null || !unsaved.has(user),
    open,
    submit,
    flush,
    /** Zayıf bağlantı: kullanıcı beklemeden sıradakine geçti. */
    detach(id: string) {
      if (sending.has(id)) detached.add(id);
    },
    /** Kaydı geri al: kutudaysa oradan, sunucuya ulaştıysa sunucudan. */
    async cancel(entryOrId: string | OutboxEntry) {
      const id = typeof entryOrId === "string" ? entryOrId : entryOrId.id;
      const owner = user;
      const entry = find(owner, id);
      if (owner == null) return;
      if (!entry) {
        const key = `${owner}|${id}`;
        if (typeof entryOrId !== "string" && saved.has(key)) {
          await deps.undo(entryOrId, saved.get(key));
          saved.delete(key);
        }
        return;
      }
      if (entry.uncertain || sending.has(id)) await patch(owner, id, { cancelled: true });
      else await drop(owner, id);
    },
    retry: (id: string) => own((owner) => patch(owner, id, { state: "waiting", attempts: 0, error: undefined, code: undefined, details: undefined })),
    remove: (id: string) => own((owner) => drop(owner, id)),
    get: () => boxOf(user),
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
}
