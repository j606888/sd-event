import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { eventGuests } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { requireAuth } from "@/lib/api-auth";
import { apiError } from "@/lib/api-error";
import { requireEventAdmin } from "@/lib/event-access";
import { parseGuestInput } from "@/lib/guest-input";

type Params = { params: Promise<{ eventId: string; guestId: string }> };

async function guardGuest(params: Params["params"]) {
  const authError = await requireAuth();
  if (authError) return { error: authError };
  const session = await getSession();
  if (!session) return { error: await apiError("apiErrors.common.notLoggedIn", 401) };

  const p = await params;
  const eventId = Number(p.eventId);
  const guestId = Number(p.guestId);
  if (!Number.isInteger(eventId) || !Number.isInteger(guestId)) {
    return { error: await apiError("eventApiErrors.invalidParams", 400) };
  }
  const access = await requireEventAdmin(eventId, session.userId);
  if ("error" in access) return { error: access.error };
  return { where: and(eq(eventGuests.id, guestId), eq(eventGuests.eventId, eventId)) };
}

/** 修改受邀的人（需為管理員） */
export async function PATCH(request: Request, { params }: Params) {
  const guard = await guardGuest(params);
  if (guard.error) return guard.error;
  const input = parseGuestInput(await request.json().catch(() => ({})));
  if (!input) return apiError("eventApiErrors.guests.nameRequired", 400);

  const [guest] = await db
    .update(eventGuests)
    .set({ ...input, updatedAt: new Date() })
    .where(guard.where)
    .returning();
  if (!guest) return apiError("eventApiErrors.guests.notFound", 404);
  return NextResponse.json({ guest });
}

/** 從邀請名單移除（需為管理員） */
export async function DELETE(_request: Request, { params }: Params) {
  const guard = await guardGuest(params);
  if (guard.error) return guard.error;
  const [guest] = await db.delete(eventGuests).where(guard.where).returning();
  if (!guest) return apiError("eventApiErrors.guests.notFound", 404);
  return NextResponse.json({ ok: true });
}
