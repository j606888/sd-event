/** 票券場地的 DB 查詢（server only）。整理邏輯見 lib/item-schedule.ts。 */
import { db } from "@/db";
import { eventLocations, eventPurchaseItems, eventRegistrationPurchaseItems } from "@/db/schema";
import { and, asc, eq, inArray } from "drizzle-orm";
import { resolveRegistrationSchedule, type SchedulableItem, type ScheduleLocation } from "./item-schedule";

/** 團隊的場地 id（票券只能選自己團隊的場地） */
export async function teamLocationIds(teamId: number): Promise<Set<number>> {
  const rows = await db
    .select({ id: eventLocations.id })
    .from(eventLocations)
    .where(eq(eventLocations.teamId, teamId));
  return new Set(rows.map((r) => r.id));
}

/** 依 id 載入場地（公開資訊：名稱、地址、地圖連結） */
export async function loadLocationsById(ids: (number | null | undefined)[]): Promise<Map<number, ScheduleLocation>> {
  const unique = Array.from(new Set(ids.filter((id): id is number => id != null)));
  if (unique.length === 0) return new Map();
  const rows = await db
    .select({
      id: eventLocations.id,
      name: eventLocations.name,
      address: eventLocations.address,
      googleMapUrl: eventLocations.googleMapUrl,
    })
    .from(eventLocations)
    .where(inArray(eventLocations.id, unique));
  return new Map(rows.map((r) => [r.id, r]));
}

const scheduleColumns = {
  id: eventPurchaseItems.id,
  name: eventPurchaseItems.name,
  startAt: eventPurchaseItems.startAt,
  endAt: eventPurchaseItems.endAt,
  locationId: eventPurchaseItems.locationId,
};

/**
 * 一筆報名要顯示的課表（憑證、報名成功頁、確認信共用），以及買到的票名。
 * 買到通票（沒設時間場地）時會展開成整個活動的課表，見 resolveRegistrationSchedule。
 */
export async function loadRegistrationSchedule(registration: {
  id: number;
  eventId: number;
  /** 舊資料的單選票（沒有 event_registration_purchase_items 列時用） */
  purchaseItemId: number | null;
}): Promise<{ items: SchedulableItem[]; ticketNames: string[] }> {
  const [boughtRows, eventRows] = await Promise.all([
    db
      .select({ ...scheduleColumns, isGift: eventRegistrationPurchaseItems.isGift })
      .from(eventRegistrationPurchaseItems)
      .innerJoin(
        eventPurchaseItems,
        eq(eventRegistrationPurchaseItems.purchaseItemId, eventPurchaseItems.id)
      )
      .where(eq(eventRegistrationPurchaseItems.registrationId, registration.id))
      .orderBy(asc(eventRegistrationPurchaseItems.id)),
    db
      .select(scheduleColumns)
      .from(eventPurchaseItems)
      .where(and(eq(eventPurchaseItems.eventId, registration.eventId), eq(eventPurchaseItems.hidden, false)))
      .orderBy(asc(eventPurchaseItems.sortOrder), asc(eventPurchaseItems.id)),
  ]);

  let bought: ((typeof boughtRows)[number])[] = boughtRows;
  if (bought.length === 0 && registration.purchaseItemId != null) {
    const [legacy] = await db
      .select(scheduleColumns)
      .from(eventPurchaseItems)
      .where(eq(eventPurchaseItems.id, registration.purchaseItemId))
      .limit(1);
    if (legacy) bought = [{ ...legacy, isGift: false }];
  }

  const locations = await loadLocationsById([...bought, ...eventRows].map((r) => r.locationId));
  const toItem = (r: (typeof eventRows)[number], gift = false): SchedulableItem => ({
    id: r.id,
    name: r.name,
    startAt: r.startAt,
    endAt: r.endAt,
    location: r.locationId != null ? locations.get(r.locationId) ?? null : null,
    gift,
  });

  return {
    items: resolveRegistrationSchedule(
      bought.map((r) => toItem(r, r.isGift)),
      eventRows.map((r) => toItem(r))
    ),
    ticketNames: bought.filter((r) => !r.isGift).map((r) => r.name),
  };
}
