import { ApiError, del, get, patch, post, put } from "../../http";

/**
 * ARAÇLAR — kişisel Not Defteri, Ajanda ve Araçlar Merkezi özeti.
 *
 * Sunucu: elitlig-server routes/tools.js + services/personalTools.js.
 *   GET    /api/tools/overview                 → hub özeti
 *   GET    /api/tools/notes?archived=0|1|all    → { items }
 *   GET    /api/tools/events?from=&to=&todos=0  → { items (açılmış tekrarlar), todos }
 *   POST   /api/tools/:tool                     → { item }
 *   PATCH  /api/tools/:tool/:id                 → { item }
 *   DELETE /api/tools/:tool/:id
 *
 * Kayıtlar yalnız sahibine görünür; ayrı bir yetki gerekmez (yönetim rolü yeter).
 * Muhasebe, rehber ve tablo uçları başka modüllerin dosyalarındadır; burada
 * yalnız hub'ın okuduğu özet sayılar var.
 */

/* ═══════════════════════════ NOT DEFTERİ ═══════════════════════════ */

export type NoteKind = "text" | "checklist";

export interface ChecklistItem {
  text: string;
  done: boolean;
}

export interface ToolNote {
  id: number;
  kind: NoteKind;
  title: string | null;
  body: string | null;
  checklist: ChecklistItem[];
  tags: string[];
  /** "#rrggbb" ya da null (renksiz). */
  color: string | null;
  pinned: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  /** Not Defteri v2 (eski sunucular göndermez). */
  deleted_at?: string | null;
  /** "owner" = kendi notu; "viewer" / "editor" = benimle paylaşılan. */
  access?: "owner" | "viewer" | "editor";
  owner?: { id: number; name: string | null } | null;
  share_count?: number;
  emoji?: string | null;
  /** Not Defteri v2: defter, proje ve rehber bağlantıları. */
  notebook_id?: number | null;
  project_id?: number | null;
  contact_ids?: number[];
  /** Metin sürümü (tür, başlık, gövde, maddeler değişince artar); eski sunucular göndermez. */
  version?: number;
  /** Son yazan başka biriyse adı. */
  updated_by_name?: string | null;
  /** Yalnız tek not okununca (GET /notes/:id) gelir. */
  shares?: NoteShare[];
}

export interface NoteInput {
  kind?: NoteKind;
  title?: string | null;
  body?: string | null;
  checklist?: ChecklistItem[];
  tags?: string[];
  color?: string | null;
  pinned?: boolean;
  archived?: boolean;
  emoji?: string | null;
  notebook_id?: number | null;
  project_id?: number | null;
  contact_ids?: number[];
}

export const listNotes = (archived: "0" | "1" | "all" = "0") =>
  get<{ items: ToolNote[] }>("/api/tools/notes", { archived }).then((d) => d.items ?? []);

export const createNote = (input: NoteInput) =>
  post<{ item: ToolNote }>("/api/tools/notes", input).then((d) => d.item);

/** `base_version`: metin bu sürümün üzerine yazılır; not değişmişse 409 (güncel not `details[0]`). */
export const updateNote = (id: number, input: NoteInput & { base_version?: number }) =>
  patch<{ item: ToolNote }>(`/api/tools/notes/${id}`, input).then((d) => d.item);

/** Adı değişen notun eski adla verilmiş [[bağlantıları]] sunucuda, notların güncel metninde çevrilir. */
export const relinkNote = (id: number, from: string) =>
  post<{ items: ToolNote[] }>(`/api/tools/notes/${id}/relink`, { from }).then((d) => d.items ?? []);

export const deleteNote = (id: number) => del<{ ok: boolean; id: number }>(`/api/tools/notes/${id}`);

/** Not Defteri v2 görünümleri: etkin, arşiv, çöp. */
export type NoteView = "active" | "archived" | "trash";
export const listNotesView = (view: NoteView) =>
  get<{ items: ToolNote[]; trash_count?: number }>("/api/tools/notes", { view }).then((d) => ({ items: d.items ?? [], trashCount: d.trash_count ?? 0 }));
/** Çöpten geri al. */
export const restoreNote = (id: number) => post<{ item: ToolNote }>(`/api/tools/notes/${id}/restore`).then((d) => d.item);
/** Kalıcı sil (yalnız çöpteki not için kullanılır). */
export const destroyNote = (id: number) => del<{ ok: boolean }>(`/api/tools/notes/${id}?permanent=1`);
/** Çöp kutusunu boşalt. */
export const emptyNoteTrash = () => del<{ ok: boolean; count?: number }>("/api/tools/notes/trash");

/** Notun düz metni (kopyalama ve paylaşım için). */
export function noteText(note: Pick<ToolNote, "title" | "body" | "checklist">): string {
  return [note.title, note.body, ...(note.checklist ?? []).map((item) => `${item.done ? "[x]" : "[ ]"} ${item.text}`)]
    .filter(Boolean)
    .join("\n");
}

/** Tüm notlar Markdown olarak (web "Dışa aktar" ile aynı biçim). */
export function notesToMarkdown(notes: ToolNote[]): string {
  return notes
    .map((note) => {
      const lines = [`## ${note.title || "Başlıksız not"}`];
      if (note.tags?.length) lines.push(note.tags.map((tag) => `#${tag}`).join(" "));
      if (note.body) lines.push("", note.body);
      if (note.checklist?.length) lines.push("", ...note.checklist.map((item) => `- [${item.done ? "x" : " "}] ${item.text}`));
      return lines.join("\n");
    })
    .join("\n\n---\n\n");
}

/* ═══════════════════════════ AJANDA ═══════════════════════════ */

export type EventCategory = "general" | "match" | "meeting" | "training" | "deadline" | "personal" | "payment";
export type Recurrence = "none" | "daily" | "weekly" | "monthly" | "yearly";

export interface ToolEvent {
  id: number;
  title: string;
  description: string | null;
  location: string | null;
  category: EventCategory;
  color: string | null;
  all_day: boolean;
  start_at: string;
  end_at: string | null;
  recurrence: Recurrence;
  /** "YYYY-MM-DD" ya da null (süresiz). */
  repeat_until: string | null;
  remind_minutes: number | null;
}

/** Takvimde görünen tek kayıt: etkinliğin bir tekrarı ya da son tarihli Yapılacak kartı. */
export interface AgendaOccurrence extends Partial<ToolEvent> {
  id: number;
  title: string;
  occurrence_key: string;
  occurrence_start: string;
  occurrence_end: string | null;
  all_day: boolean;
  category: EventCategory;
  source: "event" | "todo" | "project";
  /** Yalnız Yapılacak kartlarında. */
  priority?: string;
  status?: string;
  /** Yalnız proje öğelerinde (source "project"). */
  kind?: AgendaProjectKind;
  phase_name?: string | null;
  project?: { id: number; name: string; color?: string | null } | null;
  /** Projenin ilgili sekmesine derin bağlantı. */
  link?: { project_id?: number; tab?: string; step_id?: number; question_id?: number; lead_id?: number } | null;
  multi_day?: boolean;
  start_date?: string;
  end_date?: string;
}

/** Ajandadaki proje öğesi türleri (web agendaProjects.js PROJECT_KINDS). */
export type AgendaProjectKind = "project_start" | "project_end" | "step" | "deadline" | "question" | "lead";

export interface EventInput {
  title: string;
  description: string | null;
  location: string | null;
  category: EventCategory;
  color: string | null;
  all_day: boolean;
  start_at: string;
  end_at: string | null;
  recurrence: Recurrence;
  repeat_until: string | null;
  remind_minutes: number | null;
}

export interface EventsResponse {
  from: string;
  to: string;
  items: AgendaOccurrence[];
  todos: AgendaOccurrence[];
  /** Projelerdeki tarihler (başlangıç, bitiş, adım, soru, görüşme takibi). */
  projects: AgendaOccurrence[];
  /** Proje dönemleri ve kilometre taşları (takvimde bant). */
  project_periods?: AgendaPeriodBand[];
}

export interface AgendaPeriodBand {
  id: number;
  project_id: number;
  kind: "period" | "milestone";
  name: string;
  preset?: string | null;
  color: string;
  start_date: string;
  end_date: string;
  title: string;
  occurrence_key: string;
  project: { id: number; name: string; color?: string | null };
}

/** Aralık en fazla 400 gün (sunucu sınırı). */
export const listEvents = (from: Date, to: Date, withTodos = true) =>
  get<EventsResponse>("/api/tools/events", {
    from: from.toISOString(),
    to: to.toISOString(),
    todos: withTodos ? undefined : "0",
  }).then((d) => ({ ...d, items: d.items ?? [], todos: d.todos ?? [], projects: d.projects ?? [], project_periods: d.project_periods ?? [] }));

export const createEvent = (input: EventInput) =>
  post<{ item: ToolEvent }>("/api/tools/events", input).then((d) => d.item);

export const updateEvent = (id: number, input: Partial<EventInput>) =>
  patch<{ item: ToolEvent }>(`/api/tools/events/${id}`, input).then((d) => d.item);

export const deleteEvent = (id: number) => del<{ ok: boolean; id: number }>(`/api/tools/events/${id}`);

export const EVENT_CATEGORY_LABELS: Record<EventCategory, string> = {
  general: "Genel",
  match: "Maç",
  meeting: "Toplantı",
  training: "Antrenman",
  deadline: "Son tarih",
  payment: "Ödeme",
  personal: "Kişisel",
};

/** Web'deki sıra (Genel, Maç, Toplantı, Antrenman, Son tarih, Ödeme, Kişisel). */
export const EVENT_CATEGORIES: EventCategory[] = ["general", "match", "meeting", "training", "deadline", "payment", "personal"];

export const RECURRENCE_LABELS: Record<Recurrence, string> = {
  none: "Tekrarlanmaz",
  daily: "Her gün",
  weekly: "Her hafta",
  monthly: "Her ay",
  yearly: "Her yıl",
};

export const RECURRENCES: Recurrence[] = ["none", "daily", "weekly", "monthly", "yearly"];

/** Hatırlatma seçenekleri (dakika; "" = yok). */
export const REMINDER_OPTIONS: { key: string; label: string }[] = [
  { key: "", label: "Hatırlatma yok" },
  { key: "0", label: "Başladığında" },
  { key: "10", label: "10 dk önce" },
  { key: "30", label: "30 dk önce" },
  { key: "60", label: "1 saat önce" },
  { key: "1440", label: "1 gün önce" },
];

/* ═══════════════════════════ ARAÇLAR MERKEZİ ═══════════════════════════ */

export interface ToolsOverview {
  upcoming: AgendaOccurrence[];
  notes: ToolNote[];
  counts: { notes: number; contacts: number; sheets: number };
  ledger: { income: number; expense: number; net: number; receivable: number; payable: number; overdue: number };
  /** Önümüzdeki 7 günün proje öğeleri (ajanda ile birleşik akış). */
  upcoming_projects?: AgendaOccurrence[];
  /** Düzenli ödeme özeti (geciken ve 7 gün içinde gelen). */
  recurring?: { count: number; overdue: number; due_week: number; due_week_amount: number; next: { name: string; due_date: string; amount: number } | null } | null;
}

export const getToolsOverview = () => get<ToolsOverview>("/api/tools/overview");

/** Hub kartı için proje özetleri (GET /api/tools/projects, istatistikli). */
export interface ProjectSummary {
  id: number;
  name: string;
  stats?: { steps?: { overdue?: number }; leads?: { due?: number } };
}

export const getProjectSummaries = () =>
  get<{ items: ProjectSummary[] }>("/api/tools/projects", { archived: "0" }).then((d) => d.items ?? []);

/** React Query anahtarları — hepsi "admin" altında. */
export const toolKeys = {
  all: ["admin", "tools"] as const,
  overview: () => ["admin", "tools", "overview"] as const,
  projects: () => ["admin", "tools", "projects-summary"] as const,
  notes: (archived: boolean) => ["admin", "tools", "notes", archived ? "1" : "0"] as const,
  notesAll: () => ["admin", "tools", "notes"] as const,
  notesFull: () => ["admin", "tools", "notes", "full"] as const,
  notesView: (view: "active" | "archived" | "trash") => ["admin", "tools", "notes", "view", view] as const,
  noteDrawings: (noteId: number) => ["admin", "tools", "note-drawings", noteId] as const,
  noteDrawingPreviews: () => ["admin", "tools", "note-drawings", "previews"] as const,
  noteDrawingsAll: () => ["admin", "tools", "note-drawings"] as const,
  events: (from: string, to: string) => ["admin", "tools", "events", from, to] as const,
  eventsAll: () => ["admin", "tools", "events"] as const,
};


/* ═════════════ NOT DEFTERİ v2: defterler, paylaşım, sürümler ═════════════ */

export interface Notebook {
  id: number;
  name: string;
  emoji: string | null;
  color: string | null;
  parent_id: number | null;
  sort_order?: number;
}

export interface NotebookInput {
  name: string;
  emoji?: string | null;
  color?: string | null;
  parent_id?: number | null;
}

export interface NoteShare {
  user_id: number;
  name: string | null;
  role: "viewer" | "editor";
  email?: string | null;
}

export interface NoteShareCandidate {
  id: number;
  name: string | null;
  email?: string | null;
  role?: string | null;
}

export interface NoteVersion {
  id: number;
  title: string | null;
  body: string | null;
  checklist: ChecklistItem[];
  createdAt: string;
  user_name?: string | null;
}

/** Bütün notlar (etkin + arşiv) ve defterler tek istekte (web: notesList view=all). */
export const listNotesFull = () =>
  get<{ items: ToolNote[]; notebooks?: Notebook[]; trash_count?: number }>("/api/tools/notes", { view: "all" }).then((d) => ({
    items: d.items ?? [],
    notebooks: d.notebooks ?? [],
    trashCount: d.trash_count ?? 0,
  }));

export const getNote = (id: number) => get<{ item: ToolNote }>(`/api/tools/notes/${id}`).then((d) => d.item);

export const createNotebook = (input: NotebookInput) => post<{ item: Notebook }>("/api/tools/notes/notebooks", input).then((d) => d.item);
export const updateNotebook = (id: number, input: Partial<NotebookInput>) =>
  patch<{ item: Notebook }>(`/api/tools/notes/notebooks/${id}`, input).then((d) => d.item);
export const removeNotebook = (id: number) => del<{ ok: boolean }>(`/api/tools/notes/notebooks/${id}`);

export const listNoteVersions = (id: number) => get<{ items: NoteVersion[] }>(`/api/tools/notes/${id}/versions`).then((d) => d.items ?? []);
export const restoreNoteVersion = (id: number, versionId: number) =>
  post<{ item: ToolNote }>(`/api/tools/notes/${id}/versions/${versionId}/restore`).then((d) => d.item);

export const setNoteShares = (id: number, shares: { user_id: number; role: "viewer" | "editor" }[]) =>
  put<{ shares?: NoteShare[] }>(`/api/tools/notes/${id}/shares`, { shares }).then((d) => d.shares ?? []);
export const leaveNote = (id: number) => del<{ ok: boolean }>(`/api/tools/notes/${id}/shares/me`);
export const listNoteShareCandidates = (q: string) =>
  get<{ items: NoteShareCandidate[] }>("/api/tools/notes/share-candidates", { q }).then((d) => d.items ?? []);

/* ═════════════ NOT DEFTERİ: tablet kalemiyle çizim sayfaları ═════════════ */

export interface NoteDrawing {
  id: number;
  note_id: number;
  /** JPEG/PNG data URL; kart ve bölüm küçük resmi. */
  preview: string | null;
  /** Kayıtta geri gönderilir; eskiyse sunucu 409 döner. */
  version: number;
  sort_order: number;
  updatedAt: string;
}

export interface NoteDrawingPreview {
  note_id: number;
  id: number;
  count: number;
  preview: string | null;
}

/** Vuruş verisi 1,5 MB'a çıkabilir; zayıf bağlantıda varsayılan süre yetmez. */
const DRAWING_TIMEOUT = 45_000;
const drawingsUrl = (noteId: number) => `/api/tools/notes/${noteId}/drawings`;

/** Eski sunucuda uç yoktur (404) → null: çizim özelliği gizlenir. */
export const listDrawingPreviews = (): Promise<NoteDrawingPreview[] | null> =>
  get<{ items: NoteDrawingPreview[] }>("/api/tools/notes/drawings/previews")
    .then((d) => d.items ?? [])
    .catch((error) => {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    });

export const listDrawings = (noteId: number) => get<{ items: NoteDrawing[] }>(drawingsUrl(noteId)).then((d) => d.items ?? []);

export const getDrawing = (noteId: number, id: number) =>
  get<{ item: NoteDrawing & { data: string } }>(`${drawingsUrl(noteId)}/${id}`).then((d) => d.item);

export const createDrawing = (noteId: number, input: { data: string; preview: string | null }) =>
  post<{ item: NoteDrawing }>(drawingsUrl(noteId), input, { timeout: DRAWING_TIMEOUT }).then((d) => d.item);

export const updateDrawing = (noteId: number, id: number, input: { data: string; preview: string | null; base_version: number }) =>
  patch<{ item: NoteDrawing }>(`${drawingsUrl(noteId)}/${id}`, input, { timeout: DRAWING_TIMEOUT }).then((d) => d.item);

export const deleteDrawing = (noteId: number, id: number) => del<{ ok: boolean }>(`${drawingsUrl(noteId)}/${id}`);

/** Not çoğaltılırken çizimleri de taşır. */
export const copyDrawings = (noteId: number, fromId: number) => post<{ ok: boolean; copied: number }>(`${drawingsUrl(noteId)}/copy`, { from_note_id: fromId });
