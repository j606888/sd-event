import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { events, eventRegistrations } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { requireAuth, requireTeamAdmin } from "@/lib/api-auth";
import { apiError } from "@/lib/api-error";
import { statusAfterUndoReject } from "@/lib/undo-reject";

type Params = {
  params: Promise<{ eventId: string; registrationId: string }>;
};

/**
 * 取消「已拒絕」：按錯時的復原（需為團隊管理員）。
 * 狀態由 statusAfterUndoReject 推回，並一併取消隱藏，否則這個人仍不會出現在預設名單與統計。
 * 不寄信。
 */
export async function POST(_request: Request, { params }: Params) {
  const authError = await requireAuth();
  if (authError) return authError;

  const session = await getSession();
  if (!session) return apiError("apiErrors.common.notLoggedIn", 401);

  const eventId = Number((await params).eventId);
  const registrationId = Number((await params).registrationId);
  if (!Number.isInteger(eventId) || !Number.isInteger(registrationId)) {
    return apiError("eventApiErrors.invalidRegistrationParams", 400);
  }

  const [event] = await db
    .select({ teamId: events.teamId })
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);
  if (!event) return apiError("apiErrors.common.eventNotFound", 404);

  const forbidden = await requireTeamAdmin(event.teamId, session.userId);
  if (forbidden) return forbidden;

  const [registration] = await db
    .select()
    .from(eventRegistrations)
    .where(
      and(eq(eventRegistrations.id, registrationId), eq(eventRegistrations.eventId, eventId))
    )
    .limit(1);
  if (!registration) return apiError("eventApiErrors.registrationNotFound", 404);

  // 條件帶上 rejected：報名者可能剛好重新回報付款，不要蓋掉新的狀態
  const [updated] = await db
    .update(eventRegistrations)
    .set({
      paymentStatus: statusAfterUndoReject(registration),
      hidden: false,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(eventRegistrations.id, registrationId),
        eq(eventRegistrations.paymentStatus, "rejected")
      )
    )
    .returning();
  if (!updated) return apiError("eventApiErrors.notRejected", 409);

  return NextResponse.json({ registration: updated });
}
