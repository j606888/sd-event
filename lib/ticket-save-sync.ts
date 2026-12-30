/** 把整份票券設定寫進資料庫（server only）。檢查規則在 lib/ticket-save.ts。 */
import { createHash } from "node:crypto";
import { db } from "@/db";
import {
  eventCoupons,
  eventGroupComboPrices,
  eventGroupCombos,
  eventGroupExclusions,
  eventPriceTiers,
  eventPurchaseItemGroups,
  eventPurchaseItemPrices,
  eventPurchaseItems,
  events,
} from "@/db/schema";
import { validateComboConfig } from "@/lib/combo-pricing";
import { endOfDayFromDateInput } from "@/lib/pricing";
import { activeRegistrationCounts, computeTicketFingerprint } from "@/lib/ticket-plan-sync";
import type { TicketSave, TicketSaveError } from "@/lib/ticket-save";
import { asc, eq, inArray } from "drizzle-orm";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Conn = typeof db | Tx;

/** 不能存：整個 transaction 退回，什麼都不會改到 */
class TicketSaveRejected extends Error {
  constructor(
    readonly detail: TicketSaveError,
    readonly status: number
  ) {
    super(detail.key);
  }
}

/**
 * 目前票券設定的版本。編輯畫面打開時拿到一份，儲存時帶回來比對：
 * 不一樣就是別人剛改過，擋下來，免得用舊畫面蓋掉別人的修改（或把別人新增的票刪掉）。
 */
export async function computeTicketRevision(conn: Conn, eventId: number): Promise<string> {
  const [event] = await conn
    .select({ autoCalcAmount: events.autoCalcAmount, attendeeFlagLabel: events.attendeeFlagLabel })
    .from(events)
    .where(eq(events.id, eventId));
  const schedules = await conn
    .select({
      id: eventPurchaseItems.id,
      startAt: eventPurchaseItems.startAt,
      endAt: eventPurchaseItems.endAt,
      locationId: eventPurchaseItems.locationId,
    })
    .from(eventPurchaseItems)
    .where(eq(eventPurchaseItems.eventId, eventId))
    .orderBy(asc(eventPurchaseItems.id));
  const combos = await conn
    .select({
      groupId: eventPurchaseItemGroups.id,
      comboPricing: eventPurchaseItemGroups.comboPricing,
      count: eventGroupCombos.count,
      title: eventGroupCombos.title,
      amount: eventGroupCombos.amount,
      giftItemId: eventGroupCombos.giftItemId,
      tierId: eventGroupComboPrices.tierId,
      tierAmount: eventGroupComboPrices.amount,
    })
    .from(eventPurchaseItemGroups)
    .leftJoin(eventGroupCombos, eq(eventGroupCombos.groupId, eventPurchaseItemGroups.id))
    .leftJoin(eventGroupComboPrices, eq(eventGroupComboPrices.comboId, eventGroupCombos.id))
    .where(eq(eventPurchaseItemGroups.eventId, eventId))
    .orderBy(asc(eventPurchaseItemGroups.id), asc(eventGroupCombos.count), asc(eventGroupComboPrices.tierId));
  const fingerprint = await computeTicketFingerprint(conn, eventId);
  return createHash("sha256")
    .update(JSON.stringify({ fingerprint, event, schedules, combos }))
    .digest("hex");
}

/** 套用整份票券設定。成功回 null；不能存就回原因，資料維持原樣 */
export async function applyTicketSave(
  eventId: number,
  input: TicketSave,
  baseRevision: string
): Promise<{ error: TicketSaveError; status: number } | null> {
  try {
    await db.transaction((tx) => write(tx, eventId, input, baseRevision));
    return null;
  } catch (e) {
    if (e instanceof TicketSaveRejected) return { error: e.detail, status: e.status };
    throw e;
  }
}

async function write(tx: Tx, eventId: number, input: TicketSave, baseRevision: string) {
  const reject = (key: string, values?: TicketSaveError["values"], status = 400): never => {
    throw new TicketSaveRejected({ key, values }, status);
  };
  const now = new Date();

  // 鎖住活動列：兩個人同時儲存時，後到的會等前一次完成，再發現版本不同而被擋下
  await tx.select({ id: events.id }).from(events).where(eq(events.id, eventId)).for("update");
  if ((await computeTicketRevision(tx, eventId)) !== baseRevision) reject("ticketSave.conflict", undefined, 409);

  const oldTiers = await tx
    .select({ id: eventPriceTiers.id })
    .from(eventPriceTiers)
    .where(eq(eventPriceTiers.eventId, eventId));
  const oldGroups = await tx
    .select({ id: eventPurchaseItemGroups.id })
    .from(eventPurchaseItemGroups)
    .where(eq(eventPurchaseItemGroups.eventId, eventId));
  const oldItems = await tx
    .select({ id: eventPurchaseItems.id, name: eventPurchaseItems.name, seatCount: eventPurchaseItems.seatCount })
    .from(eventPurchaseItems)
    .where(eq(eventPurchaseItems.eventId, eventId));
  // 折扣碼的已用次數會被報名同時加一，先鎖住再比對使用上限
  const oldCoupons = await tx
    .select({ id: eventCoupons.id, code: eventCoupons.code, usedCount: eventCoupons.usedCount })
    .from(eventCoupons)
    .where(eq(eventCoupons.eventId, eventId))
    .for("update");

  /** 帶來的 id 都要是這個活動的、而且不重複；回傳這次被拿掉的 id */
  const removedIds = (old: { id: number }[], next: { id: number | null }[]) => {
    const known = new Set(old.map((r) => r.id));
    const kept = new Set<number>();
    for (const { id } of next) {
      if (id == null) continue;
      if (!known.has(id) || kept.has(id)) reject("ticketSave.conflict", undefined, 409);
      kept.add(id);
    }
    return [...known].filter((id) => !kept.has(id));
  };
  const removedTiers = removedIds(oldTiers, input.tiers);
  const removedGroups = removedIds(oldGroups, input.groups);
  const removedItems = removedIds(oldItems, input.items);
  const removedCoupons = removedIds(oldCoupons, input.coupons);

  // ---- 已經有人買的票：不能刪，也不能改每張票人數 ----
  const oldItemById = new Map(oldItems.map((i) => [i.id, i]));
  const reseated = input.items.filter((i) => i.id != null && oldItemById.get(i.id)!.seatCount !== i.seatCount);
  const sold = await activeRegistrationCounts(tx, eventId, [...removedItems, ...reseated.map((i) => i.id!)]);
  for (const id of removedItems) {
    if ((sold.get(id) ?? 0) > 0) reject("ticketSave.itemInUse", { item: oldItemById.get(id)!.name }, 409);
  }
  for (const item of reseated) {
    if ((sold.get(item.id!) ?? 0) > 0) reject("ticketSave.seatCountLocked", { item: item.name }, 409);
  }

  // ---- 時段 ----
  const tierIds: number[] = [];
  for (const [sortOrder, tier] of input.tiers.entries()) {
    const values = { name: tier.name, endsAt: endOfDayFromDateInput(tier.endsAt), sortOrder, updatedAt: now };
    if (tier.id != null) {
      await tx.update(eventPriceTiers).set(values).where(eq(eventPriceTiers.id, tier.id));
      tierIds.push(tier.id);
    } else {
      const [row] = await tx
        .insert(eventPriceTiers)
        .values({ eventId, ...values })
        .returning({ id: eventPriceTiers.id });
      tierIds.push(row.id);
    }
  }
  if (removedTiers.length > 0) await tx.delete(eventPriceTiers).where(inArray(eventPriceTiers.id, removedTiers));

  // ---- 區塊 ----
  const groupIds: number[] = [];
  for (const [sortOrder, group] of input.groups.entries()) {
    const values = {
      title: group.title,
      selectionMode: group.selectionMode,
      required: group.required,
      comboPricing: group.comboPricing,
      sortOrder,
      updatedAt: now,
    };
    if (group.id != null) {
      await tx.update(eventPurchaseItemGroups).set(values).where(eq(eventPurchaseItemGroups.id, group.id));
      groupIds.push(group.id);
    } else {
      const [row] = await tx
        .insert(eventPurchaseItemGroups)
        .values({ eventId, ...values })
        .returning({ id: eventPurchaseItemGroups.id });
      groupIds.push(row.id);
    }
  }

  // ---- 票券與各時段價 ----
  if (removedItems.length > 0) {
    await tx.delete(eventPurchaseItems).where(inArray(eventPurchaseItems.id, removedItems));
  }
  const savedItems: { id: number; name: string; seatCount: number; group: number | null; hidden: boolean }[] = [];
  for (const [sortOrder, item] of input.items.entries()) {
    const { id: existingId, group, prices, ...fields } = item;
    const values = {
      ...fields,
      groupId: group != null ? groupIds[group] : null,
      sortOrder,
      updatedAt: now,
    };
    let itemId = existingId;
    if (itemId != null) {
      await tx.update(eventPurchaseItems).set(values).where(eq(eventPurchaseItems.id, itemId));
      await tx.delete(eventPurchaseItemPrices).where(eq(eventPurchaseItemPrices.purchaseItemId, itemId));
    } else {
      const [row] = await tx
        .insert(eventPurchaseItems)
        .values({ eventId, ...values })
        .returning({ id: eventPurchaseItems.id });
      itemId = row.id;
    }
    if (prices.length > 0) {
      await tx.insert(eventPurchaseItemPrices).values(
        prices.map((p) => ({
          purchaseItemId: itemId,
          tierId: tierIds[p.tier],
          amount: p.amount,
          available: p.available,
        }))
      );
    }
    savedItems.push({ id: itemId, name: item.name, seatCount: item.seatCount, group, hidden: item.hidden });
  }
  if (removedGroups.length > 0) {
    await tx.delete(eventPurchaseItemGroups).where(inArray(eventPurchaseItemGroups.id, removedGroups));
  }

  // ---- 不能一起買 ----
  await tx.delete(eventGroupExclusions).where(eq(eventGroupExclusions.eventId, eventId));
  if (input.exclusions.length > 0) {
    await tx.insert(eventGroupExclusions).values(
      input.exclusions.map(([a, b]) => ({
        eventId,
        groupAId: Math.min(groupIds[a], groupIds[b]),
        groupBId: Math.max(groupIds[a], groupIds[b]),
      }))
    );
  }

  // ---- 組合價（關掉時保留原本的價目表，重新打開可以沿用） ----
  for (const [index, group] of input.groups.entries()) {
    if (!group.comboPricing) continue;
    const groupItems = savedItems.filter((i) => i.group === index && !i.hidden);
    const combos = group.combos
      .filter((c) => c.count >= 1 && c.count <= groupItems.length)
      .map((c) => ({ ...c, prices: c.prices.map((p) => ({ tierId: tierIds[p.tier], amount: p.amount })) }));
    const problem = validateComboConfig({
      selectionMode: group.selectionMode,
      items: groupItems,
      combos,
      giftableItemIds: new Set(savedItems.filter((i) => i.group !== index).map((i) => i.id)),
    });
    if (problem) reject(`combos.${problem.code}`, "values" in problem ? problem.values : undefined);
    await tx.delete(eventGroupCombos).where(eq(eventGroupCombos.groupId, groupIds[index]));
    for (const { prices, ...combo } of combos) {
      const [row] = await tx
        .insert(eventGroupCombos)
        .values({ groupId: groupIds[index], ...combo })
        .returning({ id: eventGroupCombos.id });
      if (prices.length > 0) {
        await tx.insert(eventGroupComboPrices).values(prices.map((p) => ({ comboId: row.id, ...p })));
      }
    }
  }

  // ---- 折扣碼 ----
  if (removedCoupons.length > 0) await tx.delete(eventCoupons).where(inArray(eventCoupons.id, removedCoupons));
  const oldCouponById = new Map(oldCoupons.map((c) => [c.id, c]));
  // 兩張折扣碼互換代碼時，直接改會撞到「同活動代碼不重複」，先讓開
  for (const coupon of input.coupons) {
    if (coupon.id != null && oldCouponById.get(coupon.id)!.code !== coupon.code) {
      await tx.update(eventCoupons).set({ code: `#${coupon.id}#` }).where(eq(eventCoupons.id, coupon.id));
    }
  }
  for (const { id, ...values } of input.coupons) {
    if (id != null) {
      if (values.usageLimit != null && values.usageLimit < oldCouponById.get(id)!.usedCount) {
        reject("coupons.usageLimitBelowUsed");
      }
      await tx.update(eventCoupons).set({ ...values, updatedAt: now }).where(eq(eventCoupons.id, id));
    } else {
      await tx.insert(eventCoupons).values({ eventId, ...values });
    }
  }

  await tx
    .update(events)
    .set({ autoCalcAmount: input.autoCalcAmount, attendeeFlagLabel: input.attendeeFlagLabel, updatedAt: now })
    .where(eq(events.id, eventId));
}
