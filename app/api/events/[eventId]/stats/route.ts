import { NextResponse } from "next/server";
import { db } from "@/db";
import {
  events,
  eventRegistrations,
  eventAttendees,
  eventPurchaseItems,
  eventPurchaseItemPrices,
  eventPriceTiers,
  eventRegistrationPurchaseItems,
} from "@/db/schema";
import { getSession } from "@/lib/auth";
import { getTeamRole, requireAuth, requireTeamMember } from "@/lib/api-auth";
import { apiError } from "@/lib/api-error";
import { isTeamAdmin } from "@/lib/team-roles";
import { eq, ne, inArray, and, asc, count, sql } from "drizzle-orm";
import type { RoleCounts, SourceStats } from "@/lib/event-stats-summary";
import { OFFLINE_SOURCES } from "@/lib/registration-list-filters";
import { priceUnitsFor } from "@/lib/seat-count";
import {
  createHistoricalPriceResolver,
  distributeAmount,
} from "@/lib/registration-pricing";

const emptyRoleCounts = (): RoleCounts => ({ Leader: 0, Follower: 0, "Not sure": 0 });

/** 不認得的角色不計入，與既有的角色統計一致 */
function addToRole(counts: RoleCounts, role: string, n: number) {
  if (role in counts) counts[role as keyof RoleCounts] += n;
}

const emptySourceStats = (): SourceStats => ({
  registrations: 0,
  attendees: 0,
  checkedIn: 0,
  payments: { confirmed: 0, reported: 0, pending: 0 },
});

/** 付款狀態歸到三類：pending／rejected／不認得的都算「未付款」 */
const paymentBucket = (status: string) =>
  status === "confirmed" || status === "reported" ? status : "pending";

type Params = { params: Promise<{ eventId: string }> };

/**
 * GET event stats: attendee counts by role (Leader, Follower, Not sure) and check-in totals.
 */
export async function GET(_request: Request, { params }: Params) {
  const authError = await requireAuth();
  if (authError) return authError;

  const session = await getSession();
  if (!session) return apiError("apiErrors.common.notLoggedIn", 401);

  const eventId = Number((await params).eventId);
  if (!Number.isInteger(eventId)) {
    return apiError("eventApiErrors.invalidEventId", 400);
  }

  const [event] = await db
    .select({ id: events.id, teamId: events.teamId })
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);

  if (!event) {
    return apiError("apiErrors.common.eventNotFound", 404);
  }

  const forbidden = await requireTeamMember(event.teamId, session.userId);
  if (forbidden) return forbidden;

  // 驗票人員只拿得到人數與入場數（門口的數字列要用），金額與項目收入一律不回
  const canSeeMoney = isTeamAdmin(await getTeamRole(event.teamId, session.userId));

  // 已退款的報名不算人數、L/F、入場與收入，只另外回報筆數與金額
  const [refunded] = await db
    .select({
      count: count(),
      amount: sql<number>`cast(coalesce(sum(${eventRegistrations.totalAmount}), 0) as int)`,
    })
    .from(eventRegistrations)
    .where(
      and(
        eq(eventRegistrations.eventId, eventId),
        eq(eventRegistrations.hidden, false),
        eq(eventRegistrations.paymentStatus, "refunded")
      )
    );
  const refundedCount = Number(refunded?.count ?? 0);
  const refundedAmount = Number(refunded?.amount ?? 0);

  // Get non-hidden, non-refunded registrations — only id and purchaseItemId needed now.
  const regs = await db
    .select({
      id: eventRegistrations.id,
      purchaseItemId: eventRegistrations.purchaseItemId,
      createdAt: eventRegistrations.createdAt,
      totalAmount: eventRegistrations.totalAmount,
      discountAmount: eventRegistrations.discountAmount,
      source: eventRegistrations.source,
      paymentStatus: eventRegistrations.paymentStatus,
    })
    .from(eventRegistrations)
    .where(
      and(
        eq(eventRegistrations.eventId, eventId),
        eq(eventRegistrations.hidden, false),
        ne(eventRegistrations.paymentStatus, "refunded")
      )
    );
  const registrationIds = regs.map((r) => r.id);

  // 線上／線下各有幾筆、幾人、進來幾個：名單上方的來源切換要用，驗票人員也看得到
  const bySource = { online: emptySourceStats(), offline: emptySourceStats() };
  const sourceOf = (source: string) => (OFFLINE_SOURCES.includes(source) ? "offline" : "online");
  const sourceByRegistrationId = new Map(regs.map((r) => [r.id, sourceOf(r.source)] as const));
  for (const reg of regs) {
    const stats = bySource[sourceOf(reg.source)];
    stats.registrations += 1;
    if (canSeeMoney && stats.payments) stats.payments[paymentBucket(reg.paymentStatus)] += 1;
  }
  if (!canSeeMoney) {
    delete bySource.online.payments;
    delete bySource.offline.payments;
  }

  if (registrationIds.length === 0) {
    const empty = {
      roleCounts: emptyRoleCounts(),
      checkedInRoleCounts: emptyRoleCounts(),
      totalAttendees: 0,
      checkedInCount: 0,
      refundedCount,
      bySource,
    };
    if (!canSeeMoney) return NextResponse.json(empty);
    return NextResponse.json({
      ...empty,
      refundedAmount,
      paymentAmountTotals: {
        confirmed: 0,
        reported: 0,
        pending: 0,
      },
      paymentCounts: {
        confirmed: 0,
        reported: 0,
        pending: 0,
      },
      purchaseItemSummary: [],
      discountTotal: 0,
    });
  }

  // Query 1: Role counts + total attendees + checked-in count via DB aggregation.
  const attendeeStats = await db
    .select({
      role: eventAttendees.role,
      total: count(),
      checkedInCount: sql<number>`cast(count(case when ${eventAttendees.checkedIn} then 1 end) as int)`,
    })
    .from(eventAttendees)
    .where(inArray(eventAttendees.registrationId, registrationIds))
    .groupBy(eventAttendees.role);

  const totalAttendees = attendeeStats.reduce((s, r) => s + Number(r.total), 0);
  const checkedInCount = attendeeStats.reduce((s, r) => s + Number(r.checkedInCount), 0);
  const roleCounts = emptyRoleCounts();
  const checkedInRoleCounts = emptyRoleCounts();
  for (const row of attendeeStats) {
    addToRole(roleCounts, row.role, Number(row.total));
    addToRole(checkedInRoleCounts, row.role, Number(row.checkedInCount));
  }

  const checkInRows = await db
    .select({
      registrationId: eventAttendees.registrationId,
      total: count(),
      checkedIn: sql<number>`cast(count(case when ${eventAttendees.checkedIn} then 1 end) as int)`,
    })
    .from(eventAttendees)
    .where(inArray(eventAttendees.registrationId, registrationIds))
    .groupBy(eventAttendees.registrationId);
  for (const row of checkInRows) {
    const stats = bySource[sourceByRegistrationId.get(row.registrationId) ?? "online"];
    stats.attendees += Number(row.total);
    stats.checkedIn += Number(row.checkedIn);
  }

  if (!canSeeMoney) {
    return NextResponse.json({
      bySource,
      roleCounts,
      checkedInRoleCounts,
      totalAttendees,
      checkedInCount,
      refundedCount,
    });
  }

  // Query 2: Payment amount totals + registration counts via GROUP BY.
  // 筆數是「報名筆」而非人數 —— 付款狀態掛在 registration 上。
  const paymentStats = await db
    .select({
      paymentStatus: eventRegistrations.paymentStatus,
      total: sql<number>`cast(sum(${eventRegistrations.totalAmount}) as int)`,
      count: count(),
    })
    .from(eventRegistrations)
    .where(
      and(
        eq(eventRegistrations.eventId, eventId),
        eq(eventRegistrations.hidden, false),
        ne(eventRegistrations.paymentStatus, "refunded")
      )
    )
    .groupBy(eventRegistrations.paymentStatus);

  const paymentAmountTotals = { confirmed: 0, reported: 0, pending: 0 };
  const paymentCounts = { confirmed: 0, reported: 0, pending: 0 };
  for (const row of paymentStats) {
    if (row.paymentStatus === "confirmed") {
      paymentAmountTotals.confirmed = Number(row.total);
      paymentCounts.confirmed = Number(row.count);
    } else if (row.paymentStatus === "reported") {
      paymentAmountTotals.reported = Number(row.total);
      paymentCounts.reported = Number(row.count);
    } else {
      // Treat pending/rejected/unknown as receivable-uncollected bucket.
      // 被退回（rejected）的人會被引導「重新回報」，所以仍算應收，不是壞帳。
      paymentAmountTotals.pending += Number(row.total);
      paymentCounts.pending += Number(row.count);
    }
  }

  // Query 3: 報名項目統計。
  //
  // 逐筆報名計算，最後讓每筆的項目金額加總 == 該筆實際成交價（totalAmount + 折抵），
  // 這樣本區塊的總計必定與上方「款項」對得起來。單價來源依序：
  //   1. eventRegistrationPurchaseItems.unitAmount（報名當下的時段價快照）
  //   2. 舊資料沒有快照時，用 createdAt 回推當時生效的時段價
  //   3. 都拿不到才退回項目定價
  // 現場報名若由主辦覆寫金額（walk-in 的 totalAmount），差額會按各項目定價比例攤回，
  // 因此覆寫後的收入也會反映在這裡。
  const [regItemRows, allItems, tiers, priceRows, perRegCounts] = await Promise.all([
    db
      .select({
        registrationId: eventRegistrationPurchaseItems.registrationId,
        purchaseItemId: eventRegistrationPurchaseItems.purchaseItemId,
        quantity: eventRegistrationPurchaseItems.quantity,
        unitAmount: eventRegistrationPurchaseItems.unitAmount,
      })
      .from(eventRegistrationPurchaseItems)
      .where(inArray(eventRegistrationPurchaseItems.registrationId, registrationIds)),
    db
      .select({
        id: eventPurchaseItems.id,
        name: eventPurchaseItems.name,
        amount: eventPurchaseItems.amount,
        seatCount: eventPurchaseItems.seatCount,
      })
      .from(eventPurchaseItems)
      .where(eq(eventPurchaseItems.eventId, eventId)),
    db
      .select()
      .from(eventPriceTiers)
      .where(eq(eventPriceTiers.eventId, eventId))
      .orderBy(asc(eventPriceTiers.sortOrder)),
    db
      .select({
        purchaseItemId: eventPurchaseItemPrices.purchaseItemId,
        tierId: eventPurchaseItemPrices.tierId,
        amount: eventPurchaseItemPrices.amount,
      })
      .from(eventPurchaseItemPrices)
      .innerJoin(
        eventPurchaseItems,
        eq(eventPurchaseItemPrices.purchaseItemId, eventPurchaseItems.id)
      )
      .where(eq(eventPurchaseItems.eventId, eventId)),
    db
      .select({
        registrationId: eventAttendees.registrationId,
        role: eventAttendees.role,
        cnt: sql<number>`cast(count(*) as int)`.as("cnt"),
      })
      .from(eventAttendees)
      .where(inArray(eventAttendees.registrationId, registrationIds))
      .groupBy(eventAttendees.registrationId, eventAttendees.role),
  ]);

  const itemMetaById = new Map(allItems.map((i) => [i.id, i] as const));
  const attendeeCountByRegistrationId = new Map<number, number>();
  const roleCountsByRegistrationId = new Map<number, RoleCounts>();
  for (const row of perRegCounts) {
    const id = row.registrationId;
    const cnt = Number(row.cnt);
    attendeeCountByRegistrationId.set(id, (attendeeCountByRegistrationId.get(id) ?? 0) + cnt);
    const roles = roleCountsByRegistrationId.get(id) ?? emptyRoleCounts();
    addToRole(roles, row.role, cnt);
    roleCountsByRegistrationId.set(id, roles);
  }
  const resolveHistoricalPrice = createHistoricalPriceResolver(tiers, priceRows);

  const regItemsByRegistrationId = new Map<
    number,
    { purchaseItemId: number; quantity: number; unitAmount: number | null }[]
  >();
  for (const row of regItemRows) {
    const list = regItemsByRegistrationId.get(row.registrationId) ?? [];
    list.push({
      purchaseItemId: row.purchaseItemId,
      quantity: row.quantity,
      unitAmount: row.unitAmount,
    });
    regItemsByRegistrationId.set(row.registrationId, list);
  }

  const summaryMap = new Map<
    number,
    {
      id: number;
      name: string;
      amount: number;
      attendeeCount: number;
      roleCounts: RoleCounts;
      revenue: number;
    }
  >();

  for (const reg of regs) {
    const attendeeCount = attendeeCountByRegistrationId.get(reg.id) ?? 0;

    // 新制走 join table；舊制單選報名沒有 join 列，退回 registration.purchaseItemId
    const items =
      regItemsByRegistrationId.get(reg.id) ??
      (reg.purchaseItemId != null
        ? [{ purchaseItemId: reg.purchaseItemId, quantity: 1, unitAmount: null }]
        : []);

    const lines = items.flatMap((item) => {
      const meta = itemMetaById.get(item.purchaseItemId);
      if (!meta) return [];
      const unitAmount =
        item.unitAmount ??
        resolveHistoricalPrice(meta.id, meta.amount, reg.createdAt).amount;
      // units 為人數（顯示「N 人」）；套票的收費份數為 1 組，不乘人數
      const units = attendeeCount * item.quantity;
      const priceUnits = priceUnitsFor(meta, attendeeCount) * item.quantity;
      return [{ meta, units, quantity: item.quantity, listSubtotal: priceUnits * unitAmount }];
    });

    // 各筆的實際成交價（加回折扣碼折抵，與本區塊標題一致）
    const charged = reg.totalAmount + reg.discountAmount;
    const revenues = distributeAmount(
      charged,
      lines.map((l) => l.listSubtotal)
    );

    // 票掛在整筆報名上，不分是誰的：一筆兩人加購一張，兩人的角色都算進去（與人數同一算法）
    const regRoles = roleCountsByRegistrationId.get(reg.id) ?? emptyRoleCounts();
    lines.forEach((line, index) => {
      const current = summaryMap.get(line.meta.id) ?? {
        id: line.meta.id,
        name: line.meta.name,
        amount: line.meta.amount,
        attendeeCount: 0,
        roleCounts: emptyRoleCounts(),
        revenue: 0,
      };
      current.attendeeCount += line.units;
      current.revenue += revenues[index];
      for (const [role, cnt] of Object.entries(regRoles)) {
        addToRole(current.roleCounts, role, cnt * line.quantity);
      }
      summaryMap.set(line.meta.id, current);
    });
  }

  // 折扣碼折抵總額：讓前端能把「項目統計（折扣前）」和「全部付款可收（折扣後）」對起來。
  const discountTotal = regs.reduce((sum, r) => sum + r.discountAmount, 0);

  const purchaseItemSummary = Array.from(summaryMap.values()).sort(
    (a, b) => b.attendeeCount - a.attendeeCount || a.amount - b.amount
  );

  return NextResponse.json({
    bySource,
    roleCounts,
    checkedInRoleCounts,
    totalAttendees,
    checkedInCount,
    refundedCount,
    paymentAmountTotals,
    paymentCounts,
    refundedAmount,
    purchaseItemSummary,
    discountTotal,
  });
}
