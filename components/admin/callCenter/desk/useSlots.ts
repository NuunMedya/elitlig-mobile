import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

import { addDaysISO, fromFreeSlots, fromInventory, isoOf, liveHolds, nextHoldEnd } from "@/lib/admin/callDesk";
import { deskKeys, getFreeSlots } from "@/lib/api/admin/callDesk";
import { getInventory, salesKeys } from "@/lib/api/admin/sales";

/** Vitrin ve sonuç sayfasının ortak saat listesi: önümüzdeki 10 gün. */
export const SLOT_DAYS = 10;

export const loadSlots = async (sales: boolean, city?: number) => {
  if (!sales) return fromFreeSlots((await getFreeSlots(SLOT_DAYS)).items);
  const today = isoOf(new Date());
  return fromInventory((await getInventory(today, addDaysISO(today, SLOT_DAYS - 1), city)).items);
};

export function useSlots(sales: boolean, city: number | undefined, enabled = true) {
  const query = useQuery({ queryKey: sales ? salesKeys.inventory(city) : deskKeys.free(), queryFn: () => loadSlots(sales, city), enabled, staleTime: 30_000 });
  const { data, refetch } = query;
  // Tutma süresi dolduğu anda saat serbest görünür ve liste yenilenir.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const end = enabled && data ? nextHoldEnd(data) : null;
    if (end == null) return undefined;
    const timer = setTimeout(() => {
      setNow(Date.now());
      void refetch();
    }, Math.min(end - Date.now() + 500, 2 ** 31 - 1));
    return () => clearTimeout(timer);
  }, [data, enabled, refetch, now]);
  const slots = useMemo(() => liveHolds(data ?? [], Math.max(now, Date.now())), [data, now]);
  return { query, slots };
}
