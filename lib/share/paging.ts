/** Listeyi görsellere böler: hiçbir satır dışarıda kalmaz, sayfalar dengeli dolar (7 → 4 + 3). */
export const pageCount = (total: number, perPage: number): number => Math.max(1, Math.ceil(total / Math.max(1, perPage)));

export function pageOf<T>(items: readonly T[], perPage: number, page: number): T[] {
  const pages = pageCount(items.length, perPage);
  const size = Math.floor(items.length / pages);
  const extra = items.length % pages;
  const at = Math.min(Math.max(0, page), pages - 1);
  const start = at * size + Math.min(at, extra);
  return items.slice(start, start + size + (at < extra ? 1 : 0));
}
