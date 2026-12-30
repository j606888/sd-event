import { NextResponse } from "next/server";
import { asc, eq, max } from "drizzle-orm";
import { db } from "@/db";
import { eventGuests, events } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { requireAuth } from "@/lib/api-auth";
import { apiError } from "@/lib/api-error";
import { requireEventAdmin, requireEventMember } from "@/lib/event-access";
import { parseGuestInput } from "@/lib/guest-input";

type Params = { params: Promise<{ eventId: string }> };

/** 邀請名單（團隊成員都看得到，驗票人員要在門口對名單） */
export async function GET(_request: Request, { params }: Params) {
  const authError = await requireAuth();
  if (authError) return authError;
  const session = await getSession();
  if (!session) return apiError("apiErrors.common.notLoggedIn", 401);

  const eventId = Number((await params).eventId);
  if (!Number.isInteger(eventId)) return apiError("eventApiErrors.invalidEventId", 400);
  const access = await requireEventMember(eventId, session.userId);
  if ("error" in access) return access.error;

  const guests = await db
    .select()
    .from(eventGuests)
    .where(eq(eventGuests.eventId, eventId))
    .orderBy(asc(eventGuests.number));
  return NextResponse.json({ guests });
}

/** 加入一位受邀的人（需為管理員） */
export async function POST(request: Request, { params }: Params) {
  const authError = await requireAuth();
  if (authError) return authError;
  const session = await getSession();
  if (!session) return apiError("apiErrors.common.notLoggedIn", 401);

  const eventId = Number((await params).eventId);
  if (!Number.isInteger(eventId)) return apiError("eventApiErrors.invalidEventId", 400);
  const access = await requireEventAdmin(eventId, session.userId);
  if ("error" in access) return access.error;

  const input = parseGuestInput(await request.json().catch(() => ({})));
  if (!input) return apiError("eventApiErrors.guests.nameRequired", 400);

  const guest = await db.transaction(async (tx) => {
    // 鎖住活動那一列，兩個人同時新增也不會拿到同一號
    await tx.select({ id: events.id }).from(events).where(eq(events.id, eventId)).for("update");
    const [{ last }] = await tx
      .select({ last: max(eventGuests.number) })
      .from(eventGuests)
      .where(eq(eventGuests.eventId, eventId));
    const [row] = await tx
      .insert(eventGuests)
      .values({ eventId, number: (last ?? 0) + 1, ...input })
      .returning();
    return row;
  });
  return NextResponse.json({ guest });
}
