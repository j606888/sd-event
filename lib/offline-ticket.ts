import { isItemOnSale } from "@/lib/pricing";
import { seatCountOf } from "@/lib/seat-count";
import type { EventPurchaseItem, PublicEventData } from "@/types/event";

type TicketSource = Pick<PublicEventData, "groups" | "purchaseItems">;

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
