import { NextResponse } from "next/server";
import { db } from "@/db";
import { getSession } from "@/lib/auth";
import { requireAuth } from "@/lib/api-auth";
import { requireEventAdmin } from "@/lib/event-access";
import { apiError, type ApiMessageKey } from "@/lib/api-error";
import { teamLocationIds } from "@/lib/item-schedule-data";
import { parseTicketSave, type TicketSaveError } from "@/lib/ticket-save";
import { applyTicketSave, computeTicketRevision } from "@/lib/ticket-save-sync";

type Params = { params: Promise<{ eventId: string }> };

async function authorize(params: Params["params"]) {
  const authError = await requireAuth();
  if (authError) return { error: authError };

  const session = await getSession();
  if (!session) return { error: await apiError("apiErrors.common.notLoggedIn", 401) };

  const eventId = Number((await params).eventId);
  if (!Number.isInteger(eventId)) return { error: await apiError("eventApiErrors.invalidEventId", 400) };

  const access = await requireEventAdmin(eventId, session.userId);
  if ("error" in access) return { error: access.error };
  return { eventId, event: access.event };
}

const saveError = (error: TicketSaveError, status: number) =>
  apiError(`eventApiErrors.${error.key}` as ApiMessageKey, status, error.values);

/** 票券編輯畫面打開時要的：目前版本，以及不屬於任何一張票的設定 */
export async function GET(_request: Request, { params }: Params) {
  const auth = await authorize(params);
  if ("error" in auth) return auth.error;
  return NextResponse.json({
    revision: await computeTicketRevision(db, auth.eventId),
    autoCalcAmount: auth.event.autoCalcAmount === true,
    attendeeFlagLabel: auth.event.attendeeFlagLabel,
  });
}

/** 儲存整份票券設定：全部一起生效，有一處不對就全部不動 */
export async function PUT(request: Request, { params }: Params) {
  const auth = await authorize(params);
  if ("error" in auth) return auth.error;

  const body = await request.json().catch(() => ({}));
  const parsed = parseTicketSave(body ?? {}, await teamLocationIds(auth.event.teamId));
  if ("error" in parsed) return saveError(parsed.error, 400);

  const failed = await applyTicketSave(auth.eventId, parsed.value, String(body.revision ?? ""));
  if (failed) return saveError(failed.error, failed.status);
  return NextResponse.json({ ok: true });
}
