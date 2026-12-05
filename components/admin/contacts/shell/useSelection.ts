/**
 * Rehber çoklu seçimi: satıra basılı tutunca açılır. Seçilen kişiler kaydın
 * kendisiyle saklanır; böylece sayfalı listede başka sayfalara geçilse de
 * toplu işlem (mesaj, CSV, kitle) hepsine uygulanır.
 */

import { useCallback, useMemo, useState } from "react";

import type { Person } from "../person";

export interface Selection {
  active: boolean;
  size: number;
  people: Person[];
  has: (id: string) => boolean;
  toggle: (p: Person) => void;
  start: (p: Person) => void;
  addAll: (list: Person[]) => void;
  clear: () => void;
}

export function useSelection(): Selection {
  const [map, setMap] = useState<Map<string, Person>>(() => new Map());
  const toggle = useCallback((p: Person) => {
    setMap((prev) => {
      const next = new Map(prev);
      if (next.has(p.id)) next.delete(p.id);
      else next.set(p.id, p);
      return next;
    });
  }, []);
  const start = useCallback((p: Person) => setMap((prev) => new Map(prev).set(p.id, p)), []);
  const addAll = useCallback((list: Person[]) => setMap((prev) => new Map([...prev, ...list.map((p): [string, Person] => [p.id, p])])), []);
  const clear = useCallback(() => setMap(new Map()), []);
  return useMemo(
    () => ({ active: map.size > 0, size: map.size, people: [...map.values()], has: (id: string) => map.has(id), toggle, start, addAll, clear }),
    [map, toggle, start, addAll, clear]
  );
}
