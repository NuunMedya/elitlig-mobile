/** Sıralı paylaşım: her menü kapandıktan sonra kullanıcı karar verir (saf işlevler). */

/** Paylaşılacaklar: işaretlenmemişler; hepsi işaretliyse baştan hepsi. */
export const shareQueue = <T extends { key: string }>(items: readonly T[], done: ReadonlySet<string>): T[] => {
  const left = items.filter((item) => !done.has(item.key));
  return left.length ? left : [...items];
};

export interface Turn {
  index: number;
  total: number;
}
/** Sıradaki; son görselden sonra null. */
export const nextTurn = (turn: Turn): Turn | null => (turn.index + 1 < turn.total ? { ...turn, index: turn.index + 1 } : null);
