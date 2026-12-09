/**
 * TİPİM sunucu uçları (elitlig-server services/look):
 *   GET /api/puzzle/look        → { look | null, catalog, updated_at }
 *   PUT /api/puzzle/look {look} → { look, updated_at }
 *   GET /api/puzzle/look/:id    → { user_id, look | null }
 */
import { useQuery } from "@tanstack/react-query";

import { get, put } from "@/lib/http";
import { useAuth } from "@/providers/AuthProvider";

import { normalizeLook, randomLook, type Look } from "./look";

export type LookResponse = { look: Partial<Look> | null; updated_at: string | null };

export const lookKeys = {
  me: () => ["look", "me"] as const,
  of: (userId: number) => ["look", "user", userId] as const,
};

export const getMyLook = () => get<LookResponse>("/api/puzzle/look", undefined, { retry: false });
export const saveMyLook = (look: Look) => put<LookResponse>("/api/puzzle/look", { look }, { retry: false });
export const getLookOf = (userId: number) => get<{ user_id: number; look: Partial<Look> | null }>(`/api/puzzle/look/${userId}`);

/**
 * Kendi tipin. `saved` false ise henüz oluşturulmamıştır; `look` o zaman
 * üye kimliğinden türeyen (her açılışta aynı) bir öneridir.
 */
export function useMyLook() {
  const auth = useAuth();
  const userId = auth.user?.id ?? null;
  const query = useQuery({
    queryKey: lookKeys.me(),
    queryFn: getMyLook,
    enabled: Boolean(userId),
    staleTime: 5 * 60_000,
  });
  const stored = query.data?.look ?? null;
  const look: Look = stored ? normalizeLook(stored) : randomLook(`uye:${userId ?? "misafir"}`);
  return { ...query, look, saved: Boolean(stored) };
}
