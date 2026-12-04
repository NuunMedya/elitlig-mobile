/**
 * Takımı ara / WhatsApp'tan yaz — iletişim takım kartından bir kez okunur.
 * Çağrı merkezi sekmelerinin (Takımlar, Öneriler, Kayıtlar) ortak yardımcısı.
 */

import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import { useToast } from "@/components/ui";
import { useContactActions } from "@/components/admin/contacts/useContactActions";
import { errorText } from "@/lib/admin/errors";
import { callCenterKeys, getTeamContact } from "@/lib/api/admin/callCenter";

export function useReachTeam() {
  const queryClient = useQueryClient();
  const contactActions = useContactActions();
  const toast = useToast();

  return useCallback(
    async (teamId: number, kind: "call" | "wa") => {
      try {
        const contact = await queryClient.fetchQuery({
          queryKey: callCenterKeys.contact(teamId),
          queryFn: () => getTeamContact(teamId),
          staleTime: 5 * 60_000,
        });
        const number = kind === "call" ? contact?.phone || contact?.whatsapp : contact?.whatsapp || contact?.phone;
        if (!number) {
          toast.show({ message: "Bu takımın kayıtlı telefonu yok.", tone: "warn" });
          return false;
        }
        await (kind === "call" ? contactActions.call(number) : contactActions.whatsapp(number));
        return true;
      } catch (error) {
        toast.show({ message: errorText(error, "Takımın iletişim bilgisi alınamadı."), tone: "danger" });
        return false;
      }
    },
    [queryClient, contactActions, toast],
  );
}
