import { useQuery } from "@tanstack/react-query";

import { getNewYearAccess } from "@/lib/api/newYear";
import { newYearPhase } from "@/lib/newYear";
import { useAuth } from "@/providers/AuthProvider";

/** Kampanya bu ziyaretçiye görünür mü? Yanıt gelmeden "görünür" sayılmaz. */
export function useNewYearAccess() {
  const auth = useAuth();
  return useQuery({
    queryKey: ["new-year", "access", auth.user?.id ?? 0, auth.user?.role ?? null],
    queryFn: getNewYearAccess,
    enabled: !auth.initializing && newYearPhase() !== "hidden",
    staleTime: 5 * 60_000,
  });
}
