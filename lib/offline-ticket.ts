import { isItemOnSale } from "@/lib/pricing";
import { seatCountOf } from "@/lib/seat-count";
import type { EventPurchaseItem, PublicEventData } from "@/types/event";

type TicketSource = Pick<PublicEventData, "groups" | "purchaseItems" | "allowMultiplePurchase">;

/** 線下報名可以選的票：現在賣的單人票。一次只登記一個人，套票不列。 */
export function offlineTicketOptions(event: TicketSource): EventPurchaseItem[] {
  const byId = new Map<number, EventPurchaseItem>();
  for (const group of event.groups) for (const item of group.items) byId.set(item.id, item);
  for (const item of event.purchaseItems) if (!byId.has(item.id)) byId.set(item.id, item);
  return [...byId.values()].filter((item) => isItemOnSale(item) && seatCountOf(item) === 1);
}

/** 預設選哪張：必選區塊的第一張，沒有必選就第一張 */
export function defaultOfflineTicketId(event: TicketSource): number | null {
  const options = offlineTicketOptions(event);
  const required = new Set(
    event.groups.filter((g) => g.required).flatMap((g) => g.items.map((item) => item.id))
  );
  return (options.find((item) => required.has(item.id)) ?? options[0])?.id ?? null;
}

/**
 * 按了一張票之後選到哪些票，規則和報名表相同：
 * 同一個單選區塊只留新選的、互斥區塊的票會取消；沒有區塊的活動看有沒有開放多選。
 * 至少留一張，免得門口看不出這個人買了什麼。
 */
export function toggleOfflineTicket(event: TicketSource, selectedIds: number[], id: number): number[] {
  if (selectedIds.includes(id)) {
    return selectedIds.length > 1 ? selectedIds.filter((x) => x !== id) : selectedIds;
  }
  if (event.groups.length === 0) return event.allowMultiplePurchase ? [...selectedIds, id] : [id];

  const groupOf = (itemId: number) => event.groups.find((g) => g.items.some((item) => item.id === itemId));
  const group = groupOf(id);
  const kept = selectedIds.filter((x) => {
    const other = groupOf(x);
    if (!group || !other) return true;
    if (other.id === group.id) return group.selectionMode === "multiple";
    return (
      !(group.excludesGroupIds ?? []).includes(other.id) && !(other.excludesGroupIds ?? []).includes(group.id)
    );
  });
  return [...kept, id];
}
