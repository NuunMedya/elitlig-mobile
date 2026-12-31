/**
 * NOT DEFTERİ ÇEKİRDEĞİ — saf TypeScript (React'a bağlı değil).
 *
 * Web elitlig-client tools/notes/noteCore.js'in mobil karşılığı: akıllı
 * listeler, süzme / sıralama / tam metin arama, defter ağacı, şablonlar,
 * Markdown benzeri ayrıştırma (önizleme), biçim komutları, dışa aktarma ve
 * [[not bağlantıları]]. Kurallar web ile aynıdır; biri değişirse öteki de.
 */

import type Ionicons from "@expo/vector-icons/Ionicons";

import type { ChecklistItem, Notebook, ToolNote } from "@/lib/api/admin/tools";

export type IoName = keyof typeof Ionicons.glyphMap;

const LOCALE = "tr-TR";
export const lowerTr = (value: unknown) => String(value ?? "").toLocaleLowerCase(LOCALE);
const pad = (n: number) => String(n).padStart(2, "0");
const DAY = 86_400_000;


/* ═══════════════════════════ ÖN İZLEME AYRIŞTIRMA ═══════════════════════════ */

export type Inline =
  | { type: "text"; text: string }
  | { type: "code"; text: string }
  | { type: "wiki"; title: string; text: string }
  | { type: "link"; href: string; children: Inline[] }
  | { type: "mark"; color: MarkColor; children: Inline[] }
  | { type: "bold" | "italic" | "strike"; children: Inline[] };

/** Vurgu ==metin== · ==🟩metin== (renk simgesi yoksa sarı). */
export type MarkColor = "y" | "g" | "b" | "p" | "r" | "o";
const MARK_COLORS: Record<string, MarkColor> = { "🟩": "g", "🟦": "b", "🟪": "p", "🟥": "r", "🟧": "o" };

const INLINE_RE =
  /(`[^`\n]+`)|(\[\[[^\]\n]{1,200}\]\])|(\[[^\]\n]+\]\((?:https?:\/\/|mailto:|tel:)[^)\s]+\))|(\*\*[^*\n]+\*\*)|(~~[^~\n]+~~)|(\*[^*\n]+\*|_[^_\n]+_)|((?:https?:\/\/)[^\s<>()]+[^\s<>().,;:!?'"])|(==[^=\n]+==)/g;

export function parseInline(input = ""): Inline[] {
  const out: Inline[] = [];
  const src = String(input);
  let last = 0;
  src.replace(INLINE_RE, (match, code, wiki, link, bold, strike, italic, url, mark, offset: number) => {
    if (offset > last) out.push({ type: "text", text: src.slice(last, offset) });
    if (code) out.push({ type: "code", text: code.slice(1, -1) });
    else if (wiki) {
      const [title, alias] = wiki.slice(2, -2).split("|");
      out.push({ type: "wiki", title: title.trim(), text: (alias || title).trim() });
    } else if (link) {
      const m = link.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (m) out.push({ type: "link", href: m[2], children: parseInline(m[1]) });
    } else if (bold) out.push({ type: "bold", children: parseInline(bold.slice(2, -2)) });
    else if (strike) out.push({ type: "strike", children: parseInline(strike.slice(2, -2)) });
    else if (italic) out.push({ type: "italic", children: parseInline(italic.slice(1, -1)) });
    else if (url) out.push({ type: "link", href: url, children: [{ type: "text", text: url }] });
    else if (mark) {
      const m = mark.slice(2, -2).match(/^(🟩|🟦|🟪|🟥|🟧)?(.*)$/u);
      out.push({ type: "mark", color: MARK_COLORS[m?.[1] ?? ""] ?? "y", children: parseInline(m?.[2] ?? "") });
    }
    last = offset + match.length;
    return match;
  });
  if (last < src.length) out.push({ type: "text", text: src.slice(last) });
  return out;
}

const flatten = (tokens: Inline[]): string => tokens.map((t) => ("children" in t ? flatten(t.children) : t.text)).join("");

const TASK_RE = /^(\s*)[-*+]\s+\[([ xX])\]\s?(.*)$/;
const BULLET_RE = /^(\s*)[-*+]\s+(.*)$/;
const ORDERED_RE = /^(\s*)(\d+)[.)]\s+(.*)$/;
const HEADING_RE = /^\s{0,3}(#{1,6})\s+(.*)$/;
const HR_RE = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;
const FENCE_RE = /^\s*```(.*)$/;
const TABLE_ROW_RE = /^\s*\|.*\|\s*$/;
const TABLE_SEP_RE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
/** Hücreler: [[Not|takma]] ve `a|b` içindeki çizgi ile \\| hücreyi bölmez (web ile aynı). */
export function tableCells(line: string): string[] {
  const out = [""];
  const tokens = line.trim().replace(/^\|/, "").replace(/\|$/, "").match(/\\\||\[\[[^\]\n]*\]\]|`[^`\n]*`|[^]/gu) || [];
  for (const t of tokens) {
    if (t === "|") out.push("");
    else if (t === "\\|") out[out.length - 1] += "│";
    else if (t.length > 2 && /\s\||\|\s/.test(t)) t.split("|").forEach((part, i) => (i ? out.push(part) : (out[out.length - 1] += part)));
    else out[out.length - 1] += t;
  }
  return out.map((c) => c.trim());
}
/** Web blok düzenleyicisinin tek satırlık blokları (içindekiler, çizim): önizlemede yazı olarak görünmez. */
const BLOCK_LINE_RE = /^\s*\[(?:İçindekiler|TOC|Çizim #\d+)\]\s*$/i;
/** Alıntının özel hâlleri: "[!info] metin" kutu, "[+] Başlık" / "[-] Başlık" açılır bölüm. */
const BOX_RE = /^\[(?:!([^\]\n]*)|([+-]))\]\s?(.*)$/;

export type CalloutTone = "info" | "ok" | "warn" | "danger" | "plain";
const TONES: { key: CalloutTone; icon: string; names: string[] }[] = [
  { key: "info", icon: "💡", names: ["info", "note", "bilgi"] },
  { key: "ok", icon: "✅", names: ["ok", "tip", "success", "check"] },
  { key: "warn", icon: "⚠️", names: ["warn", "warning", "caution", "dikkat", "uyarı"] },
  { key: "danger", icon: "🚨", names: ["danger", "important", "error", "bug", "önemli"] },
  { key: "plain", icon: "📌", names: ["plain", "gray"] },
];

export interface ListItem {
  task?: boolean;
  checked?: boolean;
  inline: Inline[];
  text: string;
  line: number;
  depth: number;
  number?: number;
}
export type Block =
  | { type: "code"; lang: string; text: string; line: number }
  | { type: "heading"; level: number; inline: Inline[]; line: number }
  | { type: "hr"; line: number }
  | { type: "table"; header: Inline[][]; rows: Inline[][][]; line: number }
  | { type: "quote"; children: Block[]; line: number }
  | { type: "callout"; tone: CalloutTone; icon: string; title: Inline[]; children: Block[]; line: number }
  | { type: "toggle"; title: Inline[]; label: string; children: Block[]; line: number }
  | { type: "list"; ordered: boolean; items: ListItem[]; line: number }
  | { type: "paragraph"; lines: Inline[][]; line: number };

export function parseBlocks(md = ""): Block[] {
  const lines = String(md || "").replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }
    const fence = line.match(FENCE_RE);
    if (fence) {
      const start = i;
      const body: string[] = [];
      i += 1;
      while (i < lines.length && !FENCE_RE.test(lines[i])) {
        body.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push({ type: "code", lang: fence[1].trim(), text: body.join("\n"), line: start });
      continue;
    }
    if (BLOCK_LINE_RE.test(line)) {
      i += 1;
      continue;
    }
    const heading = line.match(HEADING_RE);
    if (heading) {
      blocks.push({ type: "heading", level: heading[1].length, inline: parseInline(heading[2].trim()), line: i });
      i += 1;
      continue;
    }
    if (HR_RE.test(line)) {
      blocks.push({ type: "hr", line: i });
      i += 1;
      continue;
    }
    if (TABLE_ROW_RE.test(line) && i + 1 < lines.length && TABLE_SEP_RE.test(lines[i + 1])) {
      const start = i;
      const header = tableCells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && TABLE_ROW_RE.test(lines[i])) {
        rows.push(tableCells(lines[i]));
        i += 1;
      }
      blocks.push({ type: "table", header: header.map(parseInline), rows: rows.map((r) => header.map((_, c) => parseInline(r[c] || ""))), line: start });
      continue;
    }
    if (/^\s*>/.test(line)) {
      const start = i;
      const body: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) {
        body.push(lines[i].replace(/^\s*>\s?/, ""));
        i += 1;
      }
      const box = body[0].match(BOX_RE);
      if (box) {
        const children = parseBlocks(body.slice(1).join("\n"));
        const title = parseInline(box[3]);
        if (box[2]) blocks.push({ type: "toggle", title, label: flatten(title), children, line: start });
        else {
          const own = box[1].match(/\p{Extended_Pictographic}\uFE0F?/u)?.[0] || "";
          const name = lowerTr(box[1].replace(own, "").trim());
          const tone = TONES.find((t) => t.names.includes(name) || t.names.includes(name.replace(/ı/g, "i"))) || TONES[0];
          blocks.push({ type: "callout", tone: tone.key, icon: own || tone.icon, title, children, line: start });
        }
        continue;
      }
      blocks.push({ type: "quote", children: parseBlocks(body.join("\n")), line: start });
      continue;
    }
    if (TASK_RE.test(line) || BULLET_RE.test(line) || ORDERED_RE.test(line)) {
      const ordered = !TASK_RE.test(line) && !BULLET_RE.test(line);
      const start = i;
      const items: ListItem[] = [];
      while (i < lines.length) {
        const l = lines[i];
        const task = l.match(TASK_RE);
        const bullet = !task && l.match(BULLET_RE);
        const num = !task && !bullet && l.match(ORDERED_RE);
        if (!task && !bullet && !num) break;
        if (Boolean(num) !== ordered) break;
        const m = (task || bullet || num) as RegExpMatchArray;
        const depth = Math.floor(m[1].replace(/\t/g, "  ").length / 2);
        if (task) items.push({ task: true, checked: task[2].toLowerCase() === "x", inline: parseInline(task[3]), text: task[3], line: i, depth });
        else if (bullet) items.push({ inline: parseInline(bullet[2]), text: bullet[2], line: i, depth });
        else if (num) items.push({ inline: parseInline(num[3]), text: num[3], line: i, depth, number: Number(num[2]) });
        i += 1;
      }
      blocks.push({ type: "list", ordered, items, line: start });
      continue;
    }
    const start = i;
    const body: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !HEADING_RE.test(lines[i]) &&
      !FENCE_RE.test(lines[i]) &&
      !HR_RE.test(lines[i]) &&
      !/^\s*>/.test(lines[i]) &&
      !TASK_RE.test(lines[i]) &&
      !BULLET_RE.test(lines[i]) &&
      !ORDERED_RE.test(lines[i]) &&
      !(TABLE_ROW_RE.test(lines[i]) && TABLE_SEP_RE.test(lines[i + 1] || ""))
    ) {
      body.push(lines[i]);
      i += 1;
    }
    blocks.push({ type: "paragraph", lines: body.map(parseInline), line: start });
  }
  return blocks;
}

/** Metindeki n. satırdaki onay kutusunu çevirir (önizlemeden işaretleme). */
export function toggleTaskLine(md = "", lineIndex: number): string {
  const lines = String(md || "").split("\n");
  const m = lines[lineIndex]?.match(TASK_RE);
  if (!m) return md;
  lines[lineIndex] = lines[lineIndex].replace(/\[([ xX])\]/, m[2] === " " ? "[x]" : "[ ]");
  return lines.join("\n");
}

/** Biçim işaretlerinden arındırılmış düz metin (önizleme ve arama için). */
export function plainText(md = ""): string {
  return String(md || "")
    .split("\n")
    .filter((line) => !TABLE_SEP_RE.test(line) || !line.includes("-"))
    .map((line) => (TABLE_ROW_RE.test(line) ? tableCells(line).filter(Boolean).join(" · ") : line))
    .map((line) =>
      flatten(
        parseInline(
          line
            .replace(/^\s{0,3}#{1,6}\s+/, "")
            .replace(/^\s*>\s?(?:\[(?:![^\]\n]*|[+-])\]\s?)?/, "")
            .replace(BLOCK_LINE_RE, "")
            .replace(/^\s*[-*+]\s+\[[ xX]\]\s+/, "")
            .replace(/^\s*(?:[-*+]|\d+[.)])\s+/, "")
            .replace(/^\s*(?:```.*|---+|\*\*\*+)\s*$/, "")
        )
      )
    )
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Görevler: metindeki `- [ ]` satırları + liste notunun maddeleri. */
export function taskStats(note: Pick<ToolNote, "body" | "checklist">) {
  let open = 0;
  let done = 0;
  for (const line of String(note.body || "").split("\n")) {
    const m = line.match(TASK_RE);
    if (m) {
      if (m[2] === " ") open += 1;
      else done += 1;
    }
  }
  for (const item of note.checklist || []) {
    if (item.done) done += 1;
    else open += 1;
  }
  return { open, done, total: open + done };
}

export function textStats(note: Pick<ToolNote, "title" | "body" | "checklist">) {
  const text = [note.title, plainText(note.body || ""), ...(note.checklist || []).map((c) => c.text)].filter(Boolean).join("\n");
  const words = (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length;
  return { words, chars: text.replace(/\s/g, "").length, minutes: Math.max(1, Math.round(words / 200)) };
}

/* ═══════════════════════════ BİÇİM KOMUTLARI ═══════════════════════════ */

export interface Edit {
  value: string;
  start: number;
  end: number;
}

const lineBounds = (value: string, start: number, end = start) => {
  const from = value.lastIndexOf("\n", start - 1) + 1;
  const nl = value.indexOf("\n", end);
  return { from, to: nl === -1 ? value.length : nl };
};

export type FormatKind = "bold" | "italic" | "strike" | "code" | "link" | "wiki" | "h1" | "h2" | "h3" | "bullet" | "number" | "task" | "quote" | "codeblock";

/** Seçime biçim uygular; dönüş yeni metin ve seçim. */
export function applyFormat(value: string, start: number, end: number, kind: FormatKind): Edit {
  const selected = value.slice(start, end);
  const wrap = (before: string, after = before, placeholder = "metin"): Edit => {
    if (selected.startsWith(before) && selected.endsWith(after) && selected.length >= before.length + after.length) {
      const inner = selected.slice(before.length, selected.length - after.length);
      return { value: value.slice(0, start) + inner + value.slice(end), start, end: start + inner.length };
    }
    if (value.slice(start - before.length, start) === before && value.slice(end, end + after.length) === after) {
      return { value: value.slice(0, start - before.length) + selected + value.slice(end + after.length), start: start - before.length, end: end - before.length };
    }
    const inner = selected || placeholder;
    return { value: value.slice(0, start) + before + inner + after + value.slice(end), start: start + before.length, end: start + before.length + inner.length };
  };
  if (kind === "bold") return wrap("**");
  if (kind === "italic") return wrap("*");
  if (kind === "strike") return wrap("~~");
  if (kind === "code") return wrap("`", "`", "kod");
  if (kind === "wiki") return wrap("[[", "]]", "Not adı");
  if (kind === "link") {
    const label = selected || "bağlantı";
    const isUrl = /^https?:\/\//.test(selected);
    const text = isUrl ? `[bağlantı](${selected})` : `[${label}](https://)`;
    const caret = isUrl ? start + 1 : start + label.length + 3;
    return { value: value.slice(0, start) + text + value.slice(end), start: caret, end: caret + 8 };
  }
  if (kind === "codeblock") {
    const text = `\`\`\`\n${selected}\n\`\`\``;
    return { value: value.slice(0, start) + text + value.slice(end), start: start + 4, end: start + 4 + selected.length };
  }
  const PREFIX: Record<string, string> = { h1: "# ", h2: "## ", h3: "### ", bullet: "- ", task: "- [ ] ", quote: "> " };
  const { from, to } = lineBounds(value, start, end);
  const lines = value.slice(from, to).split("\n");
  const prefixOf = (i: number) => (kind === "number" ? `${i + 1}. ` : PREFIX[kind]);
  const stripRe = /^(\s*)(#{1,6}\s+|[-*+]\s+\[[ xX]\]\s+|[-*+]\s+|\d+[.)]\s+|>\s?)?/;
  const markerOf = (l: string) => ((l.match(stripRe) as RegExpMatchArray)[2] || "").trim();
  const already = lines.every((l, i) => (kind === "number" ? /^\d+[.)]$/.test(markerOf(l)) : markerOf(l) === prefixOf(i).trim()));
  const next = lines
    .map((l, i) => {
      const indent = (l.match(stripRe) as RegExpMatchArray)[1];
      const body = l.replace(stripRe, "");
      return already ? indent + body : indent + prefixOf(i) + body;
    })
    .join("\n");
  const delta = next.length - (to - from);
  return { value: value.slice(0, from) + next + value.slice(to), start: Math.max(from, start + (lines.length === 1 ? delta : 0)), end: end + delta };
}

/** Enter sonrası: liste satırındaysa yeni madde açar; boş maddede listeyi bitirir. */
export function continueList(value: string, caret: number): Edit | null {
  const { from, to } = lineBounds(value, caret);
  if (caret !== to) return null;
  const line = value.slice(from, to);
  const task = line.match(TASK_RE);
  const bullet = !task && line.match(BULLET_RE);
  const num = !task && !bullet && line.match(ORDERED_RE);
  const quote = !task && !bullet && !num && line.match(/^(\s*)>\s?(.*)$/);
  let marker: string | null = null;
  let body = "";
  if (task) {
    marker = `${task[1]}- [ ] `;
    body = task[3];
  } else if (bullet) {
    marker = `${bullet[1]}${line.trim()[0]} `;
    body = bullet[2];
  } else if (num) {
    marker = `${num[1]}${Number(num[2]) + 1}. `;
    body = num[3];
  } else if (quote) {
    marker = `${quote[1]}> `;
    body = quote[2];
  }
  if (!marker) return null;
  if (!body.trim()) return { value: value.slice(0, from) + value.slice(to), start: from, end: from };
  const insert = `\n${marker}`;
  return { value: value.slice(0, caret) + insert + value.slice(caret), start: caret + insert.length, end: caret + insert.length };
}

/** Eski ve yeni metin arasında tek karakterlik "\n" eklenmişse konumunu verir. */
export function insertedNewlineAt(prev: string, next: string): number {
  if (next.length !== prev.length + 1) return -1;
  let i = 0;
  while (i < prev.length && prev[i] === next[i]) i += 1;
  return next[i] === "\n" && next.slice(i + 1) === prev.slice(i) ? i + 1 : -1;
}

/* ═══════════════════════════ BAĞLANTILAR ═══════════════════════════ */

const WIKI_RE = /\[\[([^\]\n|]{1,200})(?:\|[^\]\n]*)?\]\]/g;
const titleKey = (title: unknown) => lowerTr(title).trim().replace(/\s+/g, " ");

export function findByTitle(notes: ToolNote[], title: string): ToolNote | null {
  const key = titleKey(title);
  if (!key) return null;
  return (
    notes
      .filter((n) => !n.deleted_at && titleKey(n.title) === key)
      .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")))[0] || null
  );
}

/** Bu nota [[bağlantı]] veren notlar ve bağlantının geçtiği satır. */
export function backlinks(notes: ToolNote[], note: Pick<ToolNote, "id" | "title">): { note: ToolNote; line: string }[] {
  const key = titleKey(note.title);
  if (!key) return [];
  const out: { note: ToolNote; line: string }[] = [];
  for (const n of notes) {
    if (n.id === note.id || n.deleted_at) continue;
    const line = String(n.body || "")
      .split("\n")
      .find((l) => {
        let hit = false;
        l.replace(WIKI_RE, (m, t) => {
          if (titleKey(t) === key) hit = true;
          return m;
        });
        return hit;
      });
    if (line) out.push({ note: n, line: plainText(line).slice(0, 160) });
  }
  return out;
}

/**
 * Yeniden adlandırma sırası. Otomatik kayıt yazarken ara adları da kaydeder ("Sah", "Saha"…):
 * bağlantılar not bırakılınca, ilk ad ile bir kez sunucuda çevrilir (POST …/relink).
 */
export function createRenameQueue() {
  const waiting = new Map<number, { from: string; to: string }>();
  return {
    saved(id: number, before: string | null | undefined, after: string | null | undefined) {
      const from = waiting.get(id)?.from || String(before || "").trim();
      const to = String(after || "").trim();
      if (!from) return;
      if (from === to) waiting.delete(id);
      else waiting.set(id, { from, to });
    },
    /** Hazır olanlar: açık not beklenir, başlığı boş not yeni ad yazılana dek bekler. */
    take(openId: number | null): { id: number; from: string }[] {
      const out: { id: number; from: string }[] = [];
      for (const [id, { from, to }] of [...waiting]) {
        if (id === openId || !to) continue;
        waiting.delete(id);
        out.push({ id, from });
      }
      return out;
    },
  };
}

/* ═══════════════════════════ AKILLI LİSTELER ═══════════════════════════ */

export type SmartList = "all" | "pinned" | "recent" | "tasks" | "shared" | "archived" | "trash";

export interface SmartListDef {
  key: SmartList;
  label: string;
  hint: string;
  icon: IoName;
}

/** Web SMART_LISTS ile aynı adlar ve sıra (?bolum= değerleri de aynı). */
export const SMART_LISTS: SmartListDef[] = [
  { key: "all", label: "Tüm notlar", hint: "Arşiv ve çöp dışındaki her şey", icon: "documents-outline" },
  { key: "pinned", label: "Sabitlenenler", hint: "Üstte tuttuğun notlar", icon: "pin-outline" },
  { key: "recent", label: "Son düzenlenenler", hint: "Son 7 gün", icon: "time-outline" },
  { key: "tasks", label: "Görev içerenler", hint: "Açık görevi olan notlar", icon: "checkbox-outline" },
  { key: "shared", label: "Benimle paylaşılanlar", hint: "Ekip arkadaşlarının notları", icon: "people-outline" },
  { key: "archived", label: "Arşiv", hint: "Kenara koyduğun notlar", icon: "archive-outline" },
  { key: "trash", label: "Çöp kutusu", hint: "30 gün sonra kalıcı silinir", icon: "trash-outline" },
];

export const isSmartList = (value: unknown): value is SmartList => SMART_LISTS.some((l) => l.key === value);

/** Eski adresler (?liste=): cop, arsiv… → bölüm anahtarı. */
export function listFromSlug(slug: string | undefined | null): SmartList {
  const map: Record<string, SmartList> = { cop: "trash", arsiv: "archived", sabit: "pinned", paylasilan: "shared", son: "recent", gorev: "tasks", liste: "tasks" };
  const key = String(slug || "").toLowerCase();
  return isSmartList(key) ? key : (map[key] ?? "all");
}

export const isMine = (note: ToolNote) => !note.access || note.access === "owner";
export const isShared = (note: ToolNote) => (note.access != null && note.access !== "owner") || (note.share_count ?? 0) > 0;

export function descendantIds(notebooks: Notebook[], id: number): number[] {
  const out: number[] = [];
  const walk = (pid: number) =>
    notebooks
      .filter((nb) => nb.parent_id != null && Number(nb.parent_id) === Number(pid))
      .forEach((nb) => {
        out.push(Number(nb.id));
        walk(nb.id);
      });
  walk(id);
  return out;
}

export interface NoteScope {
  list: SmartList;
  notebookId: number | null;
  tag: string;
}

export function filterNotes(notes: ToolNote[], scope: NoteScope & { notebooks?: Notebook[]; now?: number }): ToolNote[] {
  const { list, notebookId, tag, notebooks = [], now = Date.now() } = scope;
  const ids = notebookId != null ? new Set([Number(notebookId), ...descendantIds(notebooks, notebookId)]) : null;
  return notes.filter((n) => {
    if (list === "trash") return Boolean(n.deleted_at);
    if (n.deleted_at) return false;
    if (list === "archived") return n.archived;
    if (n.archived) return false;
    if (list === "pinned" && !n.pinned) return false;
    if (list === "recent" && !(now - new Date(n.updatedAt || 0).getTime() < 7 * DAY)) return false;
    if (list === "tasks" && taskStats(n).open === 0) return false;
    if (list === "shared" && isMine(n)) return false;
    if (ids && !ids.has(Number(n.notebook_id))) return false;
    if (tag && !(n.tags || []).some((t) => lowerTr(t) === lowerTr(tag))) return false;
    return true;
  });
}

export type Sort = "updated" | "created" | "title";
export const SORTS: { key: Sort; label: string }[] = [
  { key: "updated", label: "Son düzenlenen" },
  { key: "created", label: "Oluşturulma" },
  { key: "title", label: "Başlık (A-Z)" },
];

export function sortNotes(notes: ToolNote[], sort: Sort, pinnedFirst = true): ToolNote[] {
  return [...notes].sort((a, b) => {
    if (pinnedFirst && Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    if (sort === "title") return (a.title || "").localeCompare(b.title || "", "tr");
    const key = sort === "created" ? "createdAt" : "updatedAt";
    return String(b[key] || "").localeCompare(String(a[key] || ""));
  });
}

/* ═══════════════════════════ ARAMA ═══════════════════════════ */

export const noteText = (note: Pick<ToolNote, "title" | "body" | "checklist">): string =>
  [note.title, note.body, ...(note.checklist ?? []).map((item) => `${item.done ? "[x]" : "[ ]"} ${item.text}`)].filter(Boolean).join("\n");

const terms = (query: string) =>
  lowerTr(query)
    .split(/\s+/)
    .map((t) => t.replace(/^#/, ""))
    .filter(Boolean);

export interface SearchHit {
  note: ToolNote;
  snippet: string | null;
}

/** Tam metin arama: tüm kelimeler geçmeli. Başlık / etiket eşleşmesi ve yenilik öne çıkarır. */
export function searchNotes(notes: ToolNote[], query: string): SearchHit[] {
  const words = terms(query);
  if (!words.length) return notes.map((note) => ({ note, snippet: null }));
  const scored: { note: ToolNote; score: number; snippet: string }[] = [];
  for (const note of notes) {
    const title = lowerTr(note.title);
    const body = lowerTr(plainText(note.body || ""));
    const items = lowerTr((note.checklist || []).map((c) => c.text).join("\n"));
    const tags = (note.tags || []).map(lowerTr);
    let score = 0;
    let ok = true;
    for (const w of words) {
      const inTitle = title.includes(w);
      const inTag = tags.some((t) => t === w || t.startsWith(w));
      const inBody = body.includes(w) || items.includes(w);
      if (!inTitle && !inTag && !inBody) {
        ok = false;
        break;
      }
      score += (inTitle ? 10 : 0) + (inTag ? 6 : 0) + (inBody ? 2 : 0) + (title.startsWith(w) ? 4 : 0);
    }
    if (!ok) continue;
    if (note.pinned) score += 1;
    scored.push({ note, score, snippet: snippetOf(note, words) });
  }
  return scored
    .sort((a, b) => b.score - a.score || String(b.note.updatedAt || "").localeCompare(String(a.note.updatedAt || "")))
    .map(({ note, snippet }) => ({ note, snippet }));
}

export function snippetOf(note: ToolNote, words: string[], radius = 60): string {
  const source = [plainText(note.body || ""), ...(note.checklist || []).map((c) => c.text)].join(" · ").replace(/\s+/g, " ");
  const low = lowerTr(source);
  let at = -1;
  for (const w of words) {
    const i = low.indexOf(w);
    if (i >= 0 && (at < 0 || i < at)) at = i;
  }
  if (at < 0) return source.slice(0, radius * 2);
  const from = Math.max(0, at - radius);
  return `${from > 0 ? "…" : ""}${source.slice(from, at + radius * 1.5)}${at + radius * 1.5 < source.length ? "…" : ""}`;
}

/** Metni vurgulanacak parçalara böler. */
export function highlight(text: string, query: string): { text: string; hit: boolean }[] {
  const words = terms(query);
  const src = String(text || "");
  if (!words.length || !src) return [{ text: src, hit: false }];
  const low = lowerTr(src);
  const marks = new Array<boolean>(src.length).fill(false);
  for (const w of words) {
    let i = low.indexOf(w);
    while (i >= 0) {
      for (let k = i; k < i + w.length && k < src.length; k += 1) marks[k] = true;
      i = low.indexOf(w, i + w.length);
    }
  }
  const out: { text: string; hit: boolean }[] = [];
  for (let i = 0; i < src.length; i += 1) {
    const last = out[out.length - 1];
    if (last && last.hit === marks[i]) last.text += src[i];
    else out.push({ text: src[i], hit: marks[i] });
  }
  return out;
}

/* ═══════════════════════════ DEFTERLER ═══════════════════════════ */

export type NotebookNode = Notebook & { depth: number };

export function notebookTree(notebooks: Notebook[]): NotebookNode[] {
  const byParent = new Map<number | null, Notebook[]>();
  const ids = new Set(notebooks.map((nb) => Number(nb.id)));
  for (const nb of notebooks) {
    const key = nb.parent_id != null && ids.has(Number(nb.parent_id)) ? Number(nb.parent_id) : null;
    byParent.set(key, [...(byParent.get(key) || []), nb]);
  }
  const out: NotebookNode[] = [];
  const walk = (pid: number | null, depth: number, seen: Set<number>) => {
    const kids = [...(byParent.get(pid) || [])].sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0) || String(a.name).localeCompare(String(b.name), "tr"));
    for (const nb of kids) {
      if (seen.has(Number(nb.id))) continue;
      out.push({ ...nb, depth });
      walk(Number(nb.id), depth + 1, new Set([...seen, Number(nb.id)]));
    }
  };
  walk(null, 0, new Set());
  return out;
}

export function notebookPath(notebooks: Notebook[], id: number | null | undefined): string {
  if (id == null) return "";
  const byId = new Map(notebooks.map((nb) => [Number(nb.id), nb]));
  const parts: string[] = [];
  let cur = byId.get(Number(id));
  const seen = new Set<number>();
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    parts.unshift(cur.name);
    cur = cur.parent_id == null ? undefined : byId.get(Number(cur.parent_id));
  }
  return parts.join(" › ");
}

/** Kendisi ve alt defterleri üst defter olamaz; en çok 3 düzey. */
export function parentChoices(notebooks: Notebook[], editingId?: number | null): NotebookNode[] {
  const blocked = new Set<number>();
  if (editingId != null) {
    blocked.add(Number(editingId));
    descendantIds(notebooks, editingId).forEach((id) => blocked.add(id));
  }
  return notebookTree(notebooks).filter((nb) => !blocked.has(Number(nb.id)) && nb.depth < 2);
}

/* ═══════════════════════════ ŞABLONLAR ═══════════════════════════ */

const dateLabel = (now: Date) => now.toLocaleDateString(LOCALE, { day: "numeric", month: "long", year: "numeric" });

export interface NoteTemplate {
  key: string;
  label: string;
  icon: IoName;
  description: string;
  build: (now: Date) => { title: string; body: string; tags?: string[] };
}

/** Web TEMPLATES ile aynı içerik (simge Ionicons; web'deki emoji yerine). */
export const TEMPLATES: NoteTemplate[] = [
  { key: "blank", label: "Boş not", icon: "document-outline", description: "Sıfırdan yazın.", build: () => ({ title: "", body: "" }) },
  {
    key: "meeting",
    label: "Toplantı notu",
    icon: "people-outline",
    description: "Katılımcılar, gündem, kararlar ve görevler.",
    build: (now) => ({
      title: `Toplantı — ${dateLabel(now)}`,
      tags: ["toplantı"],
      body: "## Katılımcılar\n- \n\n## Gündem\n1. \n\n## Konuşulanlar\n\n\n## Kararlar\n- \n\n## Görevler\n- [ ] \n\n## Sonraki toplantı\n",
    }),
  },
  {
    key: "match",
    label: "Maç raporu",
    icon: "football-outline",
    description: "Skor, kadro, öne çıkanlar, kartlar ve notlar.",
    build: (now) => ({
      title: `Maç raporu — ${dateLabel(now)}`,
      tags: ["maç"],
      body: "**Maç:** Ev sahibi – Deplasman\n**Saha:** \n**Hakem:** \n\n## Skor\n| Takım | İlk yarı | Maç sonu |\n| --- | --- | --- |\n| Ev sahibi |  |  |\n| Deplasman |  |  |\n\n## Goller\n- \n\n## Kartlar\n- \n\n## Öne çıkanlar\n- \n\n## Saha ve organizasyon notları\n\n\n## Yapılacaklar\n- [ ] Maç sonucunu sisteme gir\n- [ ] Fotoğrafları paylaş\n",
    }),
  },
  {
    key: "site",
    label: "Saha keşif notu",
    icon: "location-outline",
    description: "Saha bilgileri, olanaklar, fiyat ve iletişim.",
    build: (now) => ({
      title: `Saha keşfi — ${dateLabel(now)}`,
      tags: ["saha"],
      body: "**Saha adı:** \n**Adres:** \n**Yetkili:** \n\n## Olanaklar\n- [ ] Soyunma odası\n- [ ] Duş\n- [ ] Aydınlatma\n- [ ] Otopark\n- [ ] Kamera / yayın yeri\n- [ ] Tribün\n\n## Zemin ve ölçüler\n\n\n## Fiyat ve uygun saatler\n| Gün | Saat | Ücret |\n| --- | --- | --- |\n|  |  |  |\n\n## Değerlendirme\n> \n",
    }),
  },
  {
    key: "daily",
    label: "Günlük",
    icon: "book-outline",
    description: "Bugünün öncelikleri, notlar ve yarına kalanlar.",
    build: (now) => ({
      title: now.toLocaleDateString(LOCALE, { day: "numeric", month: "long", year: "numeric", weekday: "long" }),
      tags: ["günlük"],
      body: "## Bugünün öncelikleri\n- [ ] \n- [ ] \n- [ ] \n\n## Notlar\n\n\n## Yarına kalanlar\n- \n",
    }),
  },
  {
    key: "idea",
    label: "Fikir",
    icon: "bulb-outline",
    description: "Fikir, neden önemli, ilk adımlar.",
    build: () => ({
      title: "Yeni fikir",
      tags: ["fikir"],
      body: "## Fikir\n\n\n## Neden?\n- \n\n## Kimler için?\n- \n\n## İlk adımlar\n- [ ] \n\n## Riskler / sorular\n- \n",
    }),
  },
];

export function fromTemplate(key: string, now = new Date()) {
  const tpl = TEMPLATES.find((t) => t.key === key) || TEMPLATES[0];
  const built = tpl.build(now);
  return { kind: "text" as const, title: built.title || "", body: built.body || "", tags: built.tags || [], checklist: [] as ChecklistItem[] };
}

/* ═══════════════════════════ DIŞA AKTARMA ═══════════════════════════ */

export function noteToMarkdown(note: ToolNote, notebooks: Notebook[] = []): string {
  const lines = [`# ${note.emoji ? `${note.emoji} ` : ""}${note.title || "Başlıksız not"}`];
  const meta: string[] = [];
  if (note.notebook_id != null && notebooks.length) meta.push(`Defter: ${notebookPath(notebooks, note.notebook_id)}`);
  if (note.tags?.length) meta.push(note.tags.map((t) => `#${t}`).join(" "));
  if (note.updatedAt) meta.push(`Son düzenleme: ${new Date(note.updatedAt).toLocaleDateString(LOCALE, { day: "numeric", month: "long", year: "numeric" })}`);
  if (meta.length) lines.push("", `_${meta.join(" · ")}_`);
  if (note.body && String(note.body).trim()) lines.push("", String(note.body).trim());
  if (note.checklist?.length) lines.push("", ...note.checklist.map((item) => `- [${item.done ? "x" : " "}] ${item.text}`));
  return lines.join("\n");
}

export const notesToMarkdownFull = (notes: ToolNote[], notebooks: Notebook[] = []) => notes.map((n) => noteToMarkdown(n, notebooks)).join("\n\n---\n\n");

/** Notun kısa önizlemesi (kart / liste). */
export function previewOf(note: ToolNote, max = 160): string {
  const text =
    note.kind === "checklist" && !String(note.body || "").trim()
      ? (note.checklist || []).map((c) => c.text).join(" · ")
      : plainText(note.body || "");
  return text.replace(/\s*\n+\s*/g, " · ").replace(/\s+/g, " ").slice(0, max);
}

/** Hızlı not: ilk satır başlık, geri kalanı metin; #etiketler etiket olur. */
export function quickNote(value: string): { title: string | null; body: string; tags: string[] } {
  const text = String(value || "").trim();
  const tags = [...new Set((text.match(/(?:^|\s)#([\p{L}\p{N}_-]{2,30})/gu) || []).map((m) => m.trim().slice(1)))].slice(0, 12);
  const [first, ...rest] = text.split("\n");
  return rest.length ? { title: first.trim().slice(0, 200), body: rest.join("\n").trim(), tags } : { title: null, body: first, tags };
}

/** Görev başlığı önerisi: ilk anlamlı satır. */
export const firstLine = (text = ""): string =>
  String(text || "")
    .split("\n")
    .map((l) => l.replace(/^\s*(?:[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+|#+\s+|>\s?(?:\[(?:![^\]\n]*|[+-])\]\s?)?)/, "").trim())
    .find(Boolean) || "";

export const lastEdited = (iso: string | undefined | null): string => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const sameYear = d.getFullYear() === now.getFullYear();
  return d.toLocaleDateString(LOCALE, sameYear ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
};
