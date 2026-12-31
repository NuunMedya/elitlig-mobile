/**
 * NOT KAYIT SIRASI — saf TypeScript (React'a bağlı değil).
 *
 * Telefon, bilgisayarda yazılanı ezmesin diye metin (tür, başlık, gövde, maddeler)
 * son bilinen sürümle (`base_version`) gönderilir. Notun başına tek istek gider;
 * o sürerken yazılanlar bitince gönderilir. Yalnız kullanıcının değiştirdiği
 * alanlar gider: dokunulmayan etiket ya da renk eski değeriyle geri yazılmaz.
 *
 * ÇAKIŞMA (409): not başka yerde değişmiş. Otomatik kayıt, kullanıcı seçene kadar
 * durur; yazdıkları bellekte ve cihazda (`store`) kalır. Sunucudaki metin zaten
 * bizimkiyle aynıysa çakışma sayılmaz.
 * SÜRÜM NE ZAMAN İLERLER: metni gönderen kendi kaydımız bitince ya da ekran yeni metni
 * gösterirken (`track`). Başka yoldan duyulan sürüm yazılmaz; yoksa eski metin üstüne yazardı.
 * ESKİ SUNUCU: notta `version` yoksa sürüm gönderilmez, son yazan kazanır.
 */
import type { NoteInput, ToolNote } from "@/lib/api/admin/tools";

type Key = keyof NoteInput;
export const CONTENT: Key[] = ["kind", "title", "body", "checklist"];
const isContent = (key: string) => (CONTENT as string[]).includes(key);
const keysOf = (o: NoteInput | null) => Object.keys(o ?? {}) as Key[];
const pick = (o: NoteInput, keep: (k: Key) => boolean): NoteInput => Object.fromEntries(Object.entries(o).filter(([k]) => keep(k as Key)));

/** Sunucu başlığın ve maddelerin kenar boşluğunu atar, boş değeri null yapar: bunlar fark sayılmaz. */
export function sameValue(key: Key, a: unknown, b: unknown): boolean {
  const plain = (v: unknown): string => {
    if (key === "title") return String(v ?? "").trim();
    if (key === "body") return String(v ?? "");
    if (key === "checklist") return JSON.stringify(((v ?? []) as { text: string; done: boolean }[]).map((c) => [c.text.trim(), Boolean(c.done)]).filter(([t]) => t));
    return JSON.stringify(v == null || v === "" ? null : v);
  };
  return plain(a) === plain(b);
}

export type NoteSaveStatus =
  | { kind: "saved" | "dirty" | "saving" }
  | { kind: "error"; error: unknown }
  | { kind: "conflict"; theirs: ToolNote };

/** Cihazda duran, henüz kaydedilememiş metin. */
export interface UnsavedNote {
  id: number;
  version: number;
  changes: NoteInput;
}

export interface NoteSaveDeps {
  send: (id: number, input: NoteInput & { base_version?: number }) => Promise<ToolNote>;
  /** 409 ise sunucudaki not, değilse null. */
  conflictOf: (error: unknown) => ToolNote | null;
  /** Kaydedilemeyen metinleri cihaza yazar (tüm liste). */
  store?: (list: UnsavedNote[]) => void;
  delay?: number;
}

interface Entry {
  server: ToolNote;
  version: number | undefined;
  pending: NoteInput;
  flying: NoteInput | null;
  status: NoteSaveStatus;
  /** Karttan işaretlenen görev: çakışırsa sorulmaz, yenisi alınır. */
  soft: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  run: Promise<void> | null;
}

export function createNoteSaver(deps: NoteSaveDeps) {
  const entries = new Map<number, Entry>();
  const restored = new Map<number, UnsavedNote>();
  const listeners = new Set<() => void>();
  let stopped = false;
  let known: ToolNote[] = [];
  const saver = {
    /** İstek gidiyor: liste yazılanı hemen göstersin. */
    onSending: undefined as undefined | ((id: number, changes: NoteInput) => void),
    /** Kayıt bitti: `before` kayıttan önceki sunucu hâli, `shown` bekleyen yazıyla birlikte gösterilecek hâl. */
    onSaved: undefined as undefined | ((shown: ToolNote, before: ToolNote) => void),
    /** Karttan yapılan değişiklik bayat metne denk geldi; güncel hâl alındı. */
    onStale: undefined as undefined | ((theirs: ToolNote) => void),
    /** Kayıt başarısız oldu ya da çakıştı. */
    onFailed: undefined as undefined | ((id: number, status: NoteSaveStatus) => void),
    subscribe,
    status: (id: number): NoteSaveStatus => entries.get(id)?.status ?? SAVED,
    track,
    sync,
    latest,
    unsaved: (id: number): NoteInput => ({ ...entries.get(id)?.flying, ...entries.get(id)?.pending }),
    edit,
    flush,
    flushAll,
    keepMine,
    takeTheirs,
    drop,
    restore,
    stop,
  };

  function subscribe(fn: () => void) {
    listeners.add(fn);
    return () => void listeners.delete(fn);
  }
  const set = (e: Entry, status: NoteSaveStatus) => {
    e.status = status;
    listeners.forEach((fn) => fn());
  };
  const idle = (e: Entry) => !e.flying && !keysOf(e.pending).length;

  /** Yalnız sürümlü ve kaydedilememiş metin saklanır; etiket gibi alanlar sonradan yeni değeri ezmesin. */
  function persist() {
    if (stopped || !deps.store) return;
    const list: UnsavedNote[] = [...restored.values()];
    entries.forEach((e, id) => {
      const changes = pick({ ...e.flying, ...e.pending }, isContent);
      if (e.version != null && !e.soft && keysOf(changes).length) list.push({ id, version: e.version, changes });
    });
    deps.store(list);
  }

  /** Gösterilen not. Bekleyen yazı yoksa daha yeni sürüm alınır ve true döner: ekran metni yenilemelidir. */
  function track(note: ToolNote): boolean {
    const e = entries.get(note.id);
    if (e) {
      if (!idle(e)) return false;
      if (e.version == null || note.version == null) {
        e.server = note;
        e.version = note.version;
        return false;
      }
      if (note.version <= e.version) return false;
      e.server = note;
      e.version = note.version;
      return true;
    }
    const entry: Entry = { server: note, version: note.version, pending: {}, flying: null, status: SAVED, soft: false, timer: null, run: null };
    entries.set(note.id, entry);
    const kept = restored.get(note.id);
    if (!kept) return false;
    restored.delete(note.id);
    if (note.version != null && !note.deleted_at && note.access !== "viewer") entry.pending = pick(kept.changes, (k) => isContent(k) && !sameValue(k, kept.changes[k], note[k as keyof ToolNote]));
    if (keysOf(entry.pending).length) {
      entry.version = kept.version;
      if (kept.version === note.version) {
        set(entry, { kind: "dirty" });
        schedule(note.id, entry);
      } else {
        set(entry, { kind: "conflict", theirs: note });
        saver.onFailed?.(note.id, entry.status);
      }
    }
    persist();
    return false;
  }

  /** Liste yenilendi: izlenen ve cihazda metni kalan notlar eşlenir. */
  function sync(notes: ToolNote[]) {
    known = notes;
    notes.forEach((n) => {
      const e = entries.get(n.id);
      if (e && restored.has(n.id) && idle(e)) entries.delete(n.id);
      if (entries.has(n.id) || restored.has(n.id)) track(n);
    });
  }

  /** Notun bilinen en yeni hâli: geç gelen liste eskiyse son kayıt, üstüne kaydedilmemiş yazı. */
  function latest(note: ToolNote): ToolNote {
    const e = entries.get(note.id);
    if (!e) return note;
    const base = e.version != null && note.version != null && note.version < e.version ? e.server : note;
    return { ...base, ...e.flying, ...e.pending } as ToolNote;
  }

  function schedule(id: number, e: Entry) {
    if (e.timer) clearTimeout(e.timer);
    e.timer = setTimeout(() => void flush(id), deps.delay ?? 700);
  }

  function edit(note: ToolNote, changes: NoteInput, { soft = false } = {}) {
    // Kart her zaman gösterdiği notu değiştirir; düzenleyicide sürüm yalnız metin yenilenince ilerler.
    if (soft || !entries.has(note.id)) track(note);
    const e = entries.get(note.id) as Entry;
    e.soft = soft && (idle(e) || e.soft);
    e.pending = { ...e.pending, ...changes };
    persist();
    if (e.status.kind === "conflict") return;
    set(e, { kind: e.flying ? "saving" : "dirty" });
    schedule(note.id, e);
  }

  /** Bekleyeni hemen gönderir; süren istek varsa ondan sonra. */
  function flush(id: number): Promise<void> {
    const e = entries.get(id);
    if (!e || stopped) return Promise.resolve();
    if (e.timer) clearTimeout(e.timer);
    e.timer = null;
    if (!e.run) e.run = drain(id, e).finally(() => (e.run = null));
    return e.run;
  }

  function flushAll() {
    entries.forEach((e, id) => !idle(e) && void flush(id));
  }

  async function drain(id: number, e: Entry) {
    while (keysOf(e.pending).length && e.status.kind !== "conflict" && !stopped) {
      const changes = e.pending;
      e.pending = {};
      e.flying = changes;
      if (e.timer) clearTimeout(e.timer);
      e.timer = null;
      set(e, { kind: "saving" });
      saver.onSending?.(id, changes);
      const versioned = e.version != null && keysOf(changes).some(isContent);
      try {
        const saved = await deps.send(id, versioned ? { ...changes, base_version: e.version } : changes);
        if (stopped) return;
        done(e, saved, versioned || saved.version == null);
      } catch (error) {
        if (stopped) return;
        e.flying = null;
        e.pending = { ...changes, ...e.pending };
        const theirs = deps.conflictOf(error);
        if (!theirs) {
          persist();
          set(e, { kind: "error", error });
          saver.onFailed?.(id, e.status);
          return;
        }
        if (e.soft || !keysOf(e.pending).some((k) => isContent(k) && !sameValue(k, e.pending[k], theirs[k]))) {
          // Yanıtı kaybolan kayıt (sunucudaki metin zaten bizimki) ya da karttaki işaret.
          const soft = e.soft;
          accept(e, theirs);
          if (soft) saver.onStale?.(theirs);
          continue;
        }
        persist();
        set(e, { kind: "conflict", theirs });
        saver.onFailed?.(id, e.status);
      }
    }
  }

  function done(e: Entry, saved: ToolNote, advance: boolean) {
    const before = e.server;
    e.flying = null;
    if (advance) {
      e.server = saved;
      e.version = saved.version;
    }
    if (!keysOf(e.pending).length) e.soft = false;
    persist();
    set(e, { kind: keysOf(e.pending).length ? "dirty" : "saved" });
    saver.onSaved?.({ ...saved, ...e.pending } as ToolNote, advance ? before : saved);
  }

  /** Sunucudaki metin alınır (ekran `track` ile yeniler); bekleyen etiket / renk gibi alanlar durur. */
  function accept(e: Entry, theirs: ToolNote) {
    e.pending = pick(e.pending, (k) => !isContent(k));
    e.soft = false;
    done(e, theirs, false);
  }

  /** "Benimkini kaydet": görülen sürümün üstüne `mine` yazılır; o arada yine değiştiyse yeniden sorulur. */
  function keepMine(id: number, mine: NoteInput): Promise<void> {
    const e = entries.get(id);
    if (!e || e.status.kind !== "conflict") return Promise.resolve();
    e.pending = { ...pick(mine, isContent), ...e.pending };
    e.server = e.status.theirs;
    e.version = e.status.theirs.version;
    set(e, { kind: "dirty" });
    return flush(id);
  }

  /** "Yenisini al". Alınan metin saklandıktan sonra yazılmaya devam edildiyse (`seen` tutmaz) false döner, hiçbir şey atılmaz. */
  function takeTheirs(id: number, seen: NoteInput): boolean {
    const e = entries.get(id);
    if (!e || e.status.kind !== "conflict") return false;
    if (keysOf(e.pending).some((k) => isContent(k) && !sameValue(k, e.pending[k], seen[k]))) return false;
    accept(e, e.status.theirs);
    void flush(id);
    return true;
  }

  /** Not silindi. */
  function drop(id: number) {
    const e = entries.get(id);
    if (e?.timer) clearTimeout(e.timer);
    if (e) e.pending = {};
    entries.delete(id);
    restored.delete(id);
    persist();
  }

  /** Uygulama kapanmadan önce kaydedilememiş metinler; liste gelince yerine konur. */
  function restore(list: UnsavedNote[]) {
    list.forEach((u) => restored.set(u.id, u));
    sync(known);
  }

  /** Hesap değişti: bekleyen hiçbir şey yeni hesabın adına gönderilmez. */
  function stop() {
    stopped = true;
    entries.forEach((e) => e.timer && clearTimeout(e.timer));
  }

  return saver;
}

const SAVED: NoteSaveStatus = { kind: "saved" };
export type NoteSaver = ReturnType<typeof createNoteSaver>;
