import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { eventGuests } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { requireAuth } from "@/lib/api-auth";
import { apiError } from "@/lib/api-error";
import { requireEventMember } from "@/lib/event-access";

type Params = { params: Promise<{ eventId: string; guestId: string }> };

async function setCheckedIn(params: Params["params"], checkedIn: boolean) {
  const authError = await requireAuth();
  if (authError) return authError;
  const session = await getSession();
  if (!session) return apiError("apiErrors.common.notLoggedIn", 401);

  const p = await params;
  const eventId = Number(p.eventId);
  const guestId = Number(p.guestId);
  if (!Number.isInteger(eventId) || !Number.isInteger(guestId)) {
    return apiError("eventApiErrors.invalidParams", 400);
  }
  const access = await requireEventMember(eventId, session.userId);
  if ("error" in access) return access.error;

  const mine = and(eq(eventGuests.id, guestId), eq(eventGuests.eventId, eventId));
  const now = new Date();
  // 已經入場的人再按一次不改時間：兩支手機同時開著名單時，保留第一次的入場時間
  await db
    .update(eventGuests)
    .set({ checkedIn, checkedInAt: checkedIn ? now : null, updatedAt: now })
    .where(and(mine, eq(eventGuests.checkedIn, !checkedIn)));
  const [guest] = await db.select().from(eventGuests).where(mine).limit(1);
  if (!guest) return apiError("eventApiErrors.guests.notFound", 404);
  return NextResponse.json({ guest });
}

/** 受邀的人入場（團隊成員都能用，驗票人員也可以） */
export async function POST(_request: Request, { params }: Params) {
  return setCheckedIn(params, true);
}

/** 取消入場：門口按錯人時的復原 */
export async function DELETE(_request: Request, { params }: Params) {
  return setCheckedIn(params, false);
}
