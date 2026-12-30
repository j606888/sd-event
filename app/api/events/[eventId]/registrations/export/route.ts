import { mergeComboItemsLocalized } from "@/lib/combo-data";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { db } from "@/db";
import {
  events,
  eventRegistrations,
  eventAttendees,
  eventPurchaseItems,
  eventRegistrationPurchaseItems,
} from "@/db/schema";
import { getSession } from "@/lib/auth";
import { requireAuth, requireTeamAdmin } from "@/lib/api-auth";
import { apiError } from "@/lib/api-error";
import { normalizeFlagLabel } from "@/lib/attendee-flag";
import { eq, asc, desc, and, inArray, isNull, isNotNull } from "drizzle-orm";
import { matchesCheckInFilter, type CheckInFilter } from "@/lib/registration-list-filters";
import { parsePurchaseItemIdParam, registrationHasPurchaseItem } from "@/lib/registration-item-filter";
import { registrationMatchesSource } from "@/lib/registration-source-filter";
import { registrationMatchesSearch } from "@/lib/registration-search";

type Params = { params: Promise<{ eventId: string }> };

/** Wrap a value as a CSV field, escaping quotes/commas/newlines. */
function csvCell(value: string | number | null | undefined): string {
  const s = value == null ? "" : String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * 匯出活動報名為 CSV（需為該團隊成員）。
 * 沿用列表頁的搜尋與篩選條件，但不分頁，且一位參加者一列。
 */
export async function GET(request: Request, { params }: Params) {
  const authError = await requireAuth();
  if (authError) return authError;

  const session = await getSession();
  if (!session) return apiError("apiErrors.common.notLoggedIn", 401);

  const eventId = Number((await params).eventId);
  if (!Number.isInteger(eventId)) {
    return apiError("eventApiErrors.invalidEventId", 400);
  }

  const [event] = await db
    .select()
    .from(events)
    .where(eq(events.id, eventId))
    .limit(1);

  if (!event) {
    return apiError("apiErrors.common.eventNotFound", 404);
  }

  const forbidden = await requireTeamAdmin(event.teamId, session.userId);
  if (forbidden) return forbidden;

  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search")?.trim() || "";
  const paymentStatus = searchParams.get("paymentStatus") || "all";
  const hiddenFilter = searchParams.get("hiddenFilter") || "all";
  const checkInFilter = (searchParams.get("checkInFilter") || "all") as CheckInFilter;
  const couponFilter = searchParams.get("couponFilter") || "all";
  const purchaseItemId = parsePurchaseItemIdParam(searchParams.get("purchaseItemId"));

  // 與列表 API 相同的 where 條件（搜尋 / 付款狀態 / 隱藏）
  const whereConditions = [eq(eventRegistrations.eventId, eventId)];

  if (search) {
    whereConditions.push(registrationMatchesSearch(search));
  }

  if (paymentStatus !== "all") {
    whereConditions.push(
      // 被退回的人一樣還沒付款，「未付款」要列得到他們，也才跟統計的筆數一致
      inArray(
        eventRegistrations.paymentStatus,
        paymentStatus === "pending"
          ? ["pending", "rejected"]
          : [paymentStatus as "reported" | "confirmed" | "rejected" | "refunded"]
      )
    );
  }

  if (hiddenFilter === "non_hidden") {
    whereConditions.push(eq(eventRegistrations.hidden, false));
  } else if (hiddenFilter === "hidden") {
    whereConditions.push(eq(eventRegistrations.hidden, true));
  }

  const sourceCondition = registrationMatchesSource(searchParams.get("source"));
  if (sourceCondition) whereConditions.push(sourceCondition);

  if (couponFilter === "used") {
    whereConditions.push(isNotNull(eventRegistrations.couponCode));
  } else if (couponFilter === "not_used") {
    whereConditions.push(isNull(eventRegistrations.couponCode));
  }

  if (purchaseItemId != null) {
    whereConditions.push(registrationHasPurchaseItem(purchaseItemId));
  }

  const registrations = await db
    .select()
    .from(eventRegistrations)
    .where(and(...whereConditions))
    .orderBy(desc(eventRegistrations.createdAt));

  const registrationIds = registrations.map((r) => r.id);

  // 一次撈出所有參加者與報名項目，避免 N+1
  const attendees =
    registrationIds.length > 0
      ? await db
          .select()
          .from(eventAttendees)
          .where(inArray(eventAttendees.registrationId, registrationIds))
          // 固定順序，CSV 每次匯出的參加者列順序才會一致
          .orderBy(asc(eventAttendees.id))
      : [];

  const multiItems =
    registrationIds.length > 0
      ? await db
          .select({
            registrationId: eventRegistrationPurchaseItems.registrationId,
            name: eventPurchaseItems.name,
            comboTitle: eventRegistrationPurchaseItems.comboTitle,
          })
          .from(eventRegistrationPurchaseItems)
          .innerJoin(
            eventPurchaseItems,
            eq(eventRegistrationPurchaseItems.purchaseItemId, eventPurchaseItems.id)
          )
          .where(inArray(eventRegistrationPurchaseItems.registrationId, registrationIds))
          .orderBy(asc(eventRegistrationPurchaseItems.id))
      : [];

  // 舊單選模型 fallback：registration.purchaseItemId
  const singleItemIds = Array.from(
    new Set(
      registrations
        .map((r) => r.purchaseItemId)
        .filter((id): id is number => id != null)
    )
  );
  const singleItemMeta =
    singleItemIds.length > 0
      ? await db
          .select({ id: eventPurchaseItems.id, name: eventPurchaseItems.name })
          .from(eventPurchaseItems)
          .where(inArray(eventPurchaseItems.id, singleItemIds))
      : [];
  const singleItemNameById = new Map(singleItemMeta.map((m) => [m.id, m.name]));

  // 依 registrationId 聚合
  const attendeesByReg = new Map<number, typeof attendees>();
  for (const a of attendees) {
    const list = attendeesByReg.get(a.registrationId) ?? [];
    list.push(a);
    attendeesByReg.set(a.registrationId, list);
  }

  const itemEntriesByReg = new Map<number, { name: string; comboTitle: string | null }[]>();
  for (const row of multiItems) {
    const list = itemEntriesByReg.get(row.registrationId) ?? [];
    list.push({ name: row.name, comboTitle: row.comboTitle });
    itemEntriesByReg.set(row.registrationId, list);
  }
  // 組合價項目合併成「Full Pass（A、B、C）」
  const itemNamesByReg = new Map<number, string[]>();
  for (const [registrationId, entries] of itemEntriesByReg) {
    itemNamesByReg.set(
      registrationId,
      (await mergeComboItemsLocalized(entries)).map((e) => e.name)
    );
  }

  // 欄位標題與狀態文字跟著請求者的介面語言；資料本身照存的值輸出
  const t = await getTranslations("eventApiErrors.export");
  const roleLabels: Record<string, string> = {
    Leader: "Leader",
    Follower: "Follower",
    "Not sure": t("role.notSure"),
  };
  const paymentStatusLabels: Record<string, string> = {
    pending: t("paymentStatus.pending"),
    reported: t("paymentStatus.reported"),
    confirmed: t("paymentStatus.confirmed"),
    rejected: t("paymentStatus.rejected"),
    refunded: t("paymentStatus.refunded"),
  };
  const sourceLabels: Record<string, string> = {
    online: t("source.online"),
    walk_in: t("source.walkIn"),
    offline: t("source.offline"),
  };

  // 活動有設參加者勾選項目時，於「角色」後多一欄（如「參加伸展台比賽」）
  const flagLabel = normalizeFlagLabel(event.attendeeFlagLabel);

  const header = [
    t("header.number"),
    t("header.registrationKey"),
    t("header.contact"),
    t("header.phone"),
    t("header.email"),
    t("header.attendeeName"),
    t("header.role"),
    ...(flagLabel ? [flagLabel] : []),
    t("header.items"),
    t("header.amount"),
    t("header.couponCode"),
    t("header.discount"),
    t("header.paymentMethod"),
    t("header.paymentStatus"),
    t("header.checkIn"),
    t("header.source"),
    t("header.receivedBy"),
    t("header.createdAt"),
  ];

  const lines: string[] = [header.map(csvCell).join(",")];

  for (const reg of registrations) {
    const regAttendees = attendeesByReg.get(reg.id) ?? [];

    // checkInFilter 在 JS 端套用（與列表 API 一致）
    const attendeeCount = regAttendees.length;
    const checkedInCount = regAttendees.filter((a) => a.checkedIn).length;
    if (!matchesCheckInFilter(attendeeCount, checkedInCount, checkInFilter)) {
      continue;
    }

    const itemNames =
      itemNamesByReg.get(reg.id) ??
      (reg.purchaseItemId != null && singleItemNameById.has(reg.purchaseItemId)
        ? [singleItemNameById.get(reg.purchaseItemId)!]
        : []);
    const itemLabel = itemNames.join(" / ");

    const paymentMethodLabel =
      reg.paymentMethod === "Cash" ? t("cash") : reg.paymentMethod || "";
    const paymentStatusLabel =
      paymentStatusLabels[reg.paymentStatus] ?? reg.paymentStatus;
    const sourceLabel = sourceLabels[reg.source] ?? reg.source;
    const createdLabel = reg.createdAt
      ? new Date(reg.createdAt).toLocaleString("zh-TW", {
          timeZone: "Asia/Taipei",
          hourCycle: "h23",
        })
      : "";

    // 一位參加者一列；沒有參加者的報名仍輸出一列（參加者欄留空）
    const rows = attendeeCount > 0 ? regAttendees : [null];
    for (const a of rows) {
      const checkInLabel = a ? (a.checkedIn ? t("checkedIn") : t("notCheckedIn")) : "";
      lines.push(
        [
          reg.number,
          reg.registrationKey,
          reg.contactName,
          reg.contactPhone ?? "",
          reg.contactEmail ?? "",
          a?.name ?? "",
          a ? roleLabels[a.role] ?? a.role : "",
          ...(flagLabel ? [a?.flagged ? t("flagged") : ""] : []),
          itemLabel,
          reg.totalAmount,
          reg.couponCode ?? "",
          reg.discountAmount > 0 ? reg.discountAmount : "",
          paymentMethodLabel,
          paymentStatusLabel,
          checkInLabel,
          sourceLabel,
          reg.receivedBy ?? "",
          createdLabel,
        ]
          .map(csvCell)
          .join(",")
      );
    }
  }

  // 前置 UTF-8 BOM，讓 Excel 正確辨識中文
  const csv = "﻿" + lines.join("\r\n");

  const safeTitle = (event.title || "registrations").replace(/[^\w一-龥-]+/g, "_");
  const datePart = new Date().toISOString().slice(0, 10);
  const filename = `${safeTitle}_${datePart}.csv`;

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
    },
  });
}
