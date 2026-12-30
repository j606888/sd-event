import { NextResponse } from "next/server";
import { customAlphabet } from "nanoid";
import { and, asc, count, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import {
  eventAttendees,
  eventPriceTiers,
  eventPurchaseItemGroups,
  eventPurchaseItemPrices,
  eventPurchaseItems,
  eventRegistrationPurchaseItems,
  eventRegistrations,
  events,
} from "@/db/schema";
import { getSession } from "@/lib/auth";
import { requireAuth } from "@/lib/api-auth";
import { apiError } from "@/lib/api-error";
import { priceRegistrationLines } from "@/lib/combo-data";
import type { PricedLine } from "@/lib/combo-pricing";
import { requireEventAdmin } from "@/lib/event-access";
import { resolveUnitPrices } from "@/lib/registration-pricing";

type Params = { params: Promise<{ eventId: string }> };

const ROLES = ["Leader", "Follower", "Not sure"];

const generateRegistrationKey = customAlphabet("0123456789abcdefghijklmnopqrstuvwxyz", 12);

/** 「報給誰」選單的選項：團隊以前填過的名字，常用的在前（需為管理員） */
export async function GET(_request: Request, { params }: Params) {
  const authError = await requireAuth();
  if (authError) return authError;
  const session = await getSession();
  if (!session) return apiError("apiErrors.common.notLoggedIn", 401);

  const eventId = Number((await params).eventId);
  if (!Number.isInteger(eventId)) return apiError("eventApiErrors.invalidEventId", 400);
  const access = await requireEventAdmin(eventId, session.userId);
  if ("error" in access) return access.error;

  const rows = await db
    .select({ name: eventRegistrations.receivedBy, used: count() })
    .from(eventRegistrations)
    .innerJoin(events, eq(events.id, eventRegistrations.eventId))
    .where(and(eq(events.teamId, access.event.teamId), isNotNull(eventRegistrations.receivedBy)))
    .groupBy(eventRegistrations.receivedBy)
    .orderBy(desc(count()), asc(eventRegistrations.receivedBy));

  return NextResponse.json({ receivers: rows.map((r) => r.name) });
}

/**
 * 線下報名：認識的人事先跟主辦（或尚恩、丁丁）報名，由管理員補登。
 * 只有名字必填；票券、金額、收錢了沒都由主辦決定，所以不套用票券區塊的必選與互斥規則。
 * 不寄信、沒有 QR 憑證，門口用名字或編號找人。
 */
export async function POST(request: Request, { params }: Params) {
  const authError = await requireAuth();
  if (authError) return authError;
  const session = await getSession();
  if (!session) return apiError("apiErrors.common.notLoggedIn", 401);

  const eventId = Number((await params).eventId);
  if (!Number.isInteger(eventId)) return apiError("eventApiErrors.invalidEventId", 400);
  const access = await requireEventAdmin(eventId, session.userId);
  if ("error" in access) return access.error;

  const body = await request.json().catch(() => ({}));
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) return apiError("eventApiErrors.offline.nameRequired", 400);
  const receivedBy = typeof body.receivedBy === "string" ? body.receivedBy.trim() || null : null;
  const role = ROLES.includes(body.role) ? (body.role as string) : "Not sure";
  const amount = Number(body.totalAmount);
  if (!Number.isInteger(amount) || amount < 0) {
    return apiError("eventApiErrors.offline.invalidAmount", 400);
  }

  // 票券可以選多種；purchaseItemId 是舊版畫面送的單張格式，更新前就開著的分頁還會用到
  const rawIds: unknown[] = Array.isArray(body.purchaseItemIds)
    ? body.purchaseItemIds
    : body.purchaseItemId != null
      ? [body.purchaseItemId]
      : [];
  const itemIds = [...new Set(rawIds.map(Number))];
  if (itemIds.some((id) => !Number.isInteger(id))) {
    return apiError("eventApiErrors.invalidPurchaseItem", 400);
  }

  let pricedLines: PricedLine[] = [];
  let tierName: string | null = null;
  if (itemIds.length > 0) {
    const [items, groups, tiers, prices] = await Promise.all([
      db
        .select({
          id: eventPurchaseItems.id,
          name: eventPurchaseItems.name,
          amount: eventPurchaseItems.amount,
          seatCount: eventPurchaseItems.seatCount,
          groupId: eventPurchaseItems.groupId,
        })
        .from(eventPurchaseItems)
        .where(and(eq(eventPurchaseItems.eventId, eventId), inArray(eventPurchaseItems.id, itemIds))),
      db.select().from(eventPurchaseItemGroups).where(eq(eventPurchaseItemGroups.eventId, eventId)),
      db
        .select()
        .from(eventPriceTiers)
        .where(eq(eventPriceTiers.eventId, eventId))
        .orderBy(asc(eventPriceTiers.sortOrder)),
      db
        .select()
        .from(eventPurchaseItemPrices)
        .where(inArray(eventPurchaseItemPrices.purchaseItemId, itemIds)),
    ]);
    if (items.length !== itemIds.length) return apiError("eventApiErrors.invalidPurchaseItem", 400);

    // 單價快照、組合價與附贈票的算法與公開報名一致；實收金額以主辦填的為準
    const { activeTier, unitPriceById } = resolveUnitPrices(items, tiers, prices, new Date());
    pricedLines = await priceRegistrationLines(groups, items, unitPriceById, activeTier?.id ?? null);
    tierName = activeTier?.name ?? null;
  }

  try {
    const registration = await db.transaction(async (tx) => {
      const [reg] = await tx
        .insert(eventRegistrations)
        .values({
          registrationKey: generateRegistrationKey(),
          eventId,
          contactName: name,
          source: "offline",
          receivedBy,
          totalAmount: amount,
          // 0 元沒有錢要收，不要留在「未付款」裡
          paymentStatus: body.paid === true || amount === 0 ? "confirmed" : "pending",
        })
        .returning();
      if (pricedLines.length > 0) {
        await tx.insert(eventRegistrationPurchaseItems).values(
          pricedLines.map((line) => ({
            registrationId: reg.id,
            purchaseItemId: line.itemId,
            unitAmount: line.unitPrice,
            tierName,
            comboTitle: line.comboTitle,
            isGift: line.isGift,
          }))
        );
      }
      await tx.insert(eventAttendees).values({ registrationId: reg.id, name, role });
      return reg;
    });
    return NextResponse.json({
      registration: {
        id: registration.id,
        number: registration.number,
        contactName: registration.contactName,
      },
    });
  } catch (e) {
    console.error("Offline registration error:", e);
    return apiError("apiErrors.common.serverError", 500);
  }
}
