"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import type { EventGuest } from "@/types/guest";

export type GuestBody = { name: string; studio: string; note: string };

/** 失敗時丟出伺服器翻好的訊息，沒有就用 fallback */
async function send<T>(url: string, method: string, fallback: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    credentials: "include",
    ...(body !== undefined && {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || fallback);
  return data as T;
}

export function useGuests(eventId: string) {
  const t = useTranslations("events.guests");
  return useQuery({
    queryKey: ["guests", eventId],
    queryFn: async () =>
      (await send<{ guests: EventGuest[] }>(`/api/events/${eventId}/guests`, "GET", t("loadFailed")))
        .guests,
    enabled: !!eventId,
    staleTime: 10_000,
  });
}

/** 新增（沒有 guestId）或修改一位受邀的人 */
export function useSaveGuest(eventId: string) {
  const queryClient = useQueryClient();
  const t = useTranslations("events.guests");
  return useMutation({
    mutationFn: ({ guestId, body }: { guestId?: number; body: GuestBody }) =>
      send<{ guest: EventGuest }>(
        `/api/events/${eventId}/guests${guestId ? `/${guestId}` : ""}`,
        guestId ? "PATCH" : "POST",
        t("saveFailed"),
        body
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["guests", eventId] }),
  });
}

export function useRemoveGuest(eventId: string) {
  const queryClient = useQueryClient();
  const t = useTranslations("events.guests");
  return useMutation({
    mutationFn: (guestId: number) =>
      send(`/api/events/${eventId}/guests/${guestId}`, "DELETE", t("removeFailed")),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["guests", eventId] }),
  });
}

export function useGuestCheckIn(eventId: string) {
  const queryClient = useQueryClient();
  const t = useTranslations("events.guests");
  return useMutation({
    mutationFn: ({ guestId, checkedIn }: { guestId: number; checkedIn: boolean }) =>
      send<{ guest: EventGuest }>(
        `/api/events/${eventId}/guests/${guestId}/check-in`,
        checkedIn ? "POST" : "DELETE",
        checkedIn ? t("checkInFailed") : t("undoFailed")
      ),
    onSuccess: ({ guest }) => {
      // 先把這一位換成新狀態，名單不用等重抓就會更新
      queryClient.setQueryData<EventGuest[]>(["guests", eventId], (prev) =>
        prev?.map((g) => (g.id === guest.id ? guest : g))
      );
      queryClient.invalidateQueries({ queryKey: ["guests", eventId] });
    },
  });
}
