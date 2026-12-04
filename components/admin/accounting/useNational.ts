/**
 * TÜRKİYE GENELİ VERİSİ — Özet kartı ve Türkiye ekranı aynı sorguyu paylaşır.
 *
 * Aynı `queryKey` (dönem aralığıyla) kullanıldığı için Özet'te yüklenen il
 * tablosu Türkiye ekranını anında açar; ikisi de tek istekle beslenir.
 */

import { useQuery } from "@tanstack/react-query";

import { naStatement, type NaStatement } from "@/lib/api/admin/accounting";

export const NATIONAL_KEY = ["admin", "national-accounting"] as const;

export const nationalStatementKey = (range: { from: string; to: string }) => [...NATIONAL_KEY, "statement", range.from, range.to] as const;

export function useNationalStatement(range: { from: string; to: string }, enabled: boolean) {
  return useQuery<NaStatement>({
    queryKey: nationalStatementKey(range),
    queryFn: () => naStatement(range),
    enabled,
    placeholderData: (previous) => previous,
  });
}
