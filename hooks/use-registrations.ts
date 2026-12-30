"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import type { PaymentFilter, HiddenFilter, CheckInFilter, CouponFilter, PurchaseItemFilter } from "@/lib/registration-list-filters";
import type { Registration, RegistrationDetailData } from "@/types/registration";
import {
  createWalkInRegistration,
  type CreateWalkInBody,
} from "@/lib/api/create-walk-in";

export type { Registration, RegistrationDetailData };

export type RegistrationsParams = {
  search: string;
  page: number;
  pageSize: number;
  paymentStatus: PaymentFilter;
  hiddenFilter: HiddenFilter;
  checkInFilter: CheckInFilter;
  couponFilter: CouponFilter;
  purchaseItemFilter: PurchaseItemFilter;
};

export type PurchaseItemOption = { id: number; name: string };

type RegistrationsResponse = {
  registrations: Registration[];
  pagination: { total: number; page: number; pageSize: number };
  purchaseItemOptions: PurchaseItemOption[];
};

export function useRegistrations(eventId: string, params: RegistrationsParams) {
  const t = useTranslations("events.errors");
  return useQuery({
    queryKey: ["registrations", eventId, params],
    queryFn: async () => {
      const qs = new URLSearchParams({
        ...(params.search && { search: params.search }),
        page: String(params.page),
        pageSize: String(params.pageSize),
        paymentStatus: params.paymentStatus,
        hiddenFilter: params.hiddenFilter,
        checkInFilter: params.checkInFilter,
        couponFilter: params.couponFilter,
        ...(params.purchaseItemFilter !== "all" && {
          purchaseItemId: String(params.purchaseItemFilter),
        }),
      });
      const res = await fetch(`/api/events/${eventId}/registrations?${qs}`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error(t("loadRegistrations"));
      return res.json() as Promise<RegistrationsResponse>;
    },
    enabled: !!eventId,
    staleTime: 10_000,
    placeholderData: (prev: unknown) => prev as RegistrationsResponse | undefined,
  });
}

export function useRegistrationDetail(
  eventId: string,
  registrationId: number | null
) {
  const t = useTranslations("events.errors");
  return useQuery({
    queryKey: ["registration", eventId, registrationId],
    queryFn: async () => {
      const res = await fetch(
        `/api/events/${eventId}/registrations/${registrationId}`,
        { credentials: "include" }
      );
      if (!res.ok) throw new Error(t("loadRegistrationDetail"));
      const data = await res.json();
      return data.registration as RegistrationDetailData;
    },
    enabled: !!eventId && registrationId !== null,
    staleTime: 10_000,
  });
}

export function useUpdateRegistration(eventId: string) {
  const queryClient = useQueryClient();
  const t = useTranslations("events.errors");
  return useMutation({
    mutationFn: async ({
      registrationId,
      patch,
    }: {
      registrationId: number;
      patch: Record<string, unknown>;
    }) => {
      const res = await fetch(
        `/api/events/${eventId}/registrations/${registrationId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(patch),
        }
      );
      if (!res.ok) throw new Error(t("updateFailed"));
      return res.json();
    },
    onSuccess: (
      _data: unknown,
      { registrationId }: { registrationId: number; patch: Record<string, unknown> }
    ) => {
      queryClient.invalidateQueries({ queryKey: ["registrations", eventId] });
      queryClient.invalidateQueries({
        queryKey: ["registration", eventId, registrationId],
      });
      // 編輯可能變更角色/人數/付款狀態，連動統計
      queryClient.invalidateQueries({ queryKey: ["eventStats", eventId] });
    },
  });
}

export function useCreateWalkIn(eventId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateWalkInBody) =>
      createWalkInRegistration(Number(eventId), body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["registrations", eventId] });
      queryClient.invalidateQueries({ queryKey: ["eventStats", eventId] });
    },
  });
}

/** 入場／取消入場後要重抓的查詢：明細、名單、統計三處都顯示入場數 */
function invalidateCheckInQueries(
  queryClient: ReturnType<typeof useQueryClient>,
  eventId: string
) {
  queryClient.invalidateQueries({ queryKey: ["registration", eventId] });
  queryClient.invalidateQueries({ queryKey: ["registrations", eventId] });
  queryClient.invalidateQueries({ queryKey: ["eventStats", eventId] });
}

/** 取消入場：門口按錯人時的復原 */
export function useUndoCheckIn(eventId: string) {
  const queryClient = useQueryClient();
  const t = useTranslations("events.errors");
  return useMutation({
    mutationFn: async (attendeeId: number) => {
      const res = await fetch(`/api/attendees/${attendeeId}/check-in`, {
        method: "DELETE",
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as { error?: string }).error || t("undoCheckInFailed"));
      return data;
    },
    onSuccess: () => invalidateCheckInQueries(queryClient, eventId),
  });
}

export function useCheckIn(eventId: string) {
  const queryClient = useQueryClient();
  const t = useTranslations("events.errors");
  return useMutation({
    mutationFn: async (attendeeId: number) => {
      const res = await fetch(`/api/attendees/${attendeeId}/check-in`, {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as { error?: string }).error || t("checkInFailed"));
      return data;
    },
    onSuccess: () => invalidateCheckInQueries(queryClient, eventId),
  });
}

/** 重寄收款確認信。只寄信、不改狀態，所以不需要 invalidate 任何查詢。 */
export function useResendConfirmationEmail(eventId: string) {
  const t = useTranslations("events.errors");
  return useMutation({
    mutationFn: async (registrationId: number) => {
      const res = await fetch(
        `/api/events/${eventId}/registrations/${registrationId}/resend-confirmation`,
        { method: "POST", credentials: "include" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || t("resendFailed"));
      }
      return data as { ok: true; sentTo: string };
    },
  });
}

/** 取消「已拒絕」：回到原本的付款狀態並取消隱藏 */
export function useUndoReject(eventId: string) {
  const queryClient = useQueryClient();
  const t = useTranslations("events.errors");
  return useMutation({
    mutationFn: async (registrationId: number) => {
      const res = await fetch(
        `/api/events/${eventId}/registrations/${registrationId}/undo-reject`,
        { method: "POST", credentials: "include" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || t("updateFailed"));
      }
      return data;
    },
    onSuccess: (_data, registrationId) => {
      queryClient.invalidateQueries({ queryKey: ["registrations", eventId] });
      queryClient.invalidateQueries({
        queryKey: ["registration", eventId, registrationId],
      });
      queryClient.invalidateQueries({ queryKey: ["eventStats", eventId] });
    },
  });
}

/** 標記為已退款（refund 不為 null）或撤銷退款（refund 為 null） */
export function useRefundRegistration(eventId: string) {
  const queryClient = useQueryClient();
  const t = useTranslations("events.errors");
  return useMutation({
    mutationFn: async ({
      registrationId,
      refund,
    }: {
      registrationId: number;
      refund: { method: string; note: string; notify: boolean } | null;
    }) => {
      const res = await fetch(
        `/api/events/${eventId}/registrations/${registrationId}/refund`,
        refund
          ? {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(refund),
            }
          : { method: "DELETE", credentials: "include" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || t("refundFailed"));
      }
      return data;
    },
    onSuccess: (_data, { registrationId }) => {
      queryClient.invalidateQueries({ queryKey: ["registrations", eventId] });
      queryClient.invalidateQueries({
        queryKey: ["registration", eventId, registrationId],
      });
      queryClient.invalidateQueries({ queryKey: ["eventStats", eventId] });
    },
  });
}
